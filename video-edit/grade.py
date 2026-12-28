"""Shot-balanced grade: per-frame exposure + white balance measured from the white
thobe and the face, smoothed over time, then one constant look on top.
usage: grade.py SRC OUT START DUR [key=value ...]"""
import sys, subprocess, json
import numpy as np, cv2
src, out, t0, dur = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
P = dict(wb=.6, resid=14, ymax=.5, face=.36, expo=.75, gmin=.62, gmax=2.6, sigma=4., contrast=.12, sat=1.05,
         warm=.012, window=.22, shadow=.012, sharp=.25, fadeout=.6, fadein=.03, measure=0, dehaze=.6, crf=15)
P.update({k: float(v) for k, v in (a.split('=') for a in sys.argv[5:])})
W, H, FPS = 720, 1280, 30
N = round(dur * FPS)
dec = ['ffmpeg', '-v', 'error', '-ss', str(t0), '-i', src, '-t', str(dur + .2), '-an', '-vf',
       f'fps={FPS},scale=in_color_matrix=bt709:in_range=full:flags=accurate_rnd+full_chroma_int,format=rgb24',
       '-frames:v', str(N), '-f', 'rawvideo', '-']
raw = subprocess.run(dec, capture_output=True, check=True).stdout
F = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3); N = len(F)
lin = lambda x: np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
LUT = lin(np.arange(256) / 255.).astype(np.float32)
enc = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
ENC = enc(np.arange(65537) / 65536.).astype(np.float32)
cv2.setNumThreads(1)
Yw = np.array([.2126, .7152, .0722], np.float32)

def measure(f):
    l = LUT[f]; Y = l @ Yw
    refs = []
    for y0, y1, x0, x1 in ((640, 780, 200, 300), (760, 1140, 400, 600)):   # collar/chest, sleeve
        p, y = l[y0:y1, x0:x1].reshape(-1, 3), Y[y0:y1, x0:x1].ravel()
        k = (y > np.percentile(y, 60)) & (p.max(1) < .97)
        if k.sum() > 300: refs.append(np.median(p[k], 0))
    r = np.mean(refs, 0) if refs else np.ones(3)
    c = l[480:640, 160:320].reshape(-1, 3); cy = c @ Yw
    k = (cy > np.percentile(cy, 35)) & (cy < np.percentile(cy, 90))
    haze = np.percentile(l[::4, ::4], 1, axis=(0, 1))
    return r, np.median(cy[k]), haze, (max(refs, key=lambda c: c[0] / (c[2] + .01)) if refs else r)
ms = [measure(f) for f in F]
ref = np.array([m[0] for m in ms]); face = np.array([m[1] for m in ms]); haze = np.array([m[2] for m in ms])

# hard light changes (entering/leaving shade): never smooth across them
df = np.abs(np.diff(np.log(face + .01))); dr = np.abs(np.diff(np.log(ref @ Yw + .01)))
cuts = [i + 1 for i in range(N - 1) if df[i] > .2 and dr[i] > .1]
seg = [0] + cuts + [N]
print('light steps at', [round(t0 + c / FPS, 2) for c in cuts], file=sys.stderr)
def smooth(x, sigma=None):
    sigma = sigma or P['sigma']; x = x.reshape(N, -1); o = np.empty_like(x, dtype=float)
    r = int(sigma * 3); k = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum()
    for p, q in zip(seg, seg[1:]):
        o[p:q] = np.stack([np.convolve(np.pad(c, r, mode='edge'), k, 'valid') for c in x[p:q].T], 1)
    return o
step = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# 1) calm white balance, measured only on frames whose cast is ordinary daylight
lab = lambda c: cv2.cvtColor(ENC[(np.clip(c, 0, 1) * 65536).astype(np.int32)].reshape(1, -1, 3).astype(np.float32), cv2.COLOR_RGB2LAB)[0]
bref = lab(ref)[:, 2]
ok = np.abs(bref) < 14
lg = np.log((ref @ Yw)[:, None] / ref)
yref = lab(np.array([m[3] for m in ms]))[:, 2]      # the yellower of collar / sleeve
idx = np.where(ok)[0]
slow = np.stack([np.median(lg[idx[np.argsort(np.abs(idx - i))[:75]]], 0) for i in range(N)])
_seg, seg = seg, [0, N]; slow = smooth(slow, 15); seg = _seg
g = np.exp(slow * P['wb'])
# 2) yellow shade cast: compress only the yellow side of each pixel's b*. Pointwise,
#    so it cannot make halos, and a neutral or blue pixel can never turn violet.
yel = smooth(np.clip(1 - P['resid'] / np.maximum(yref, P['resid']), 0, P['ymax']))[:, 0]
# exposure: only follow a change that face AND thobe agree on, so a hand or
# sunglasses crossing the face cannot pump the picture.
rel = lambda v: smooth(np.log(np.median(v) / v))[:, 0]
ef, es = rel(face), rel(ref @ Yw)
agree = np.where(ef * es > 0, np.sign(ef) * np.sqrt(np.abs(ef * es)), 0)
agree = np.sign(agree) * np.maximum(np.abs(agree) - .06, 0)
base = np.log(P['face'] / np.median(face))
e = np.exp(np.clip(base + smooth(agree, 2)[:, 0] * P['expo'], np.log(P['gmin']), np.log(P['gmax'])))
hz = smooth(np.minimum(haze, .06)) * P['dehaze']
if P['measure']:
    for i in range(0, N, 15): print('face median', np.median(face).round(3)) if i == 0 else None; print(round(t0 + i / FPS, 1), 'gain', g[i].round(2), 'yel', yel[i].round(2), 'exp', e[i].round(2), 'haze', hz[i].round(3))

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
win = np.exp(-((((xx - 265) / 150) ** 2 + ((yy - 530) / 190) ** 2)) ** 1.5)[..., None]   # soft face window
enc_cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb48le', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
    '-ss', str(t0), '-t', str(N / FPS), '-i', src, '-map', '0:v', '-map', '1:a',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int:sws_dither=ed,format=yuv420p',
    '-af', f"volume=-1dB,afade=t=in:d={P['fadein']},afade=t=out:st={N/FPS-P['fadeout']}:d={P['fadeout']}",
    '-c:v', 'libx264', '-preset', 'medium', '-crf', str(int(P['crf'])), '-profile:v', 'high', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-colorspace', 'bt709', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', out]
p = subprocess.Popen(enc_cmd, stdin=subprocess.PIPE)

def grade(i):
    x = LUT[F[i]]
    x = np.maximum(x - hz[i].astype(np.float32), 0) / (1 - hz[i].astype(np.float32))
    x = x * g[i].astype(np.float32) * np.float32(e[i]) * (1 + P['window'] * win)
    # filmic shoulder on the max channel keeps hue in the highlights
    m = x.max(2, keepdims=True); k = .62
    mc = np.where(m > k, k + (1 - k) * (1 - np.exp(-(m - k) / (1 - k))), m)
    x = x * (mc / np.maximum(m, 1e-6))
    v = ENC[(np.clip(x, 0, 1) * 65536).astype(np.int32)]
    if yel[i] > .01:
        q = cv2.cvtColor(v, cv2.COLOR_RGB2LAB); B = q[..., 2]
        q[..., 2] = np.where(B > 0, B * (1 - np.float32(yel[i])), B)
        A = q[..., 1]; q[..., 1] = np.where(A > 0, A * (1 - np.float32(.4 * yel[i])), A)   # keep skin hue, not pink
        v = np.clip(cv2.cvtColor(q, cv2.COLOR_LAB2RGB), 0, 1)
    Y = v @ Yw; Yn = Y + P['contrast'] * (Y - .5) * Y * (1 - Y) * 4 * .5 + P['shadow'] * (1 - Y) ** 4
    if P['sharp']: Yn = Yn + P['sharp'] * np.clip(Yn - cv2.GaussianBlur(Yn, (0, 0), 1.2), -.03, .03)
    c = v - Y[..., None]; mid = (4 * Y * (1 - Y))[..., None]
    v = Yn[..., None] + c * P['sat'] + P['warm'] * mid * np.array([1, .1, -1], np.float32)
    return (np.clip(v, 0, 1) * 65535 + .5).astype('<u2').tobytes()
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(4) as ex:
    for a in range(0, N, 32):
        for b in ex.map(grade, range(a, min(a + 32, N))): p.stdin.write(b)
p.stdin.close(); sys.exit(p.wait())
