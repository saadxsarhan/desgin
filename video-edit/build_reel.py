#!/usr/bin/env python3
"""Re-edit the glute-workout reel: frost the burned-in captions, redraw them with a
consistent design system, grade the footage, add a progress bar, export 1080x1920.

Edit the CAPTIONS list to change any text, then run:  python3 build_reel.py <source.mov> <out.mp4>
"""
import os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

SRC = sys.argv[1]
OUT = sys.argv[2]
WORK = os.path.join(os.path.dirname(os.path.abspath(OUT)), "_cards")
os.makedirs(WORK, exist_ok=True)

W, H = 1080, 1920
TOTAL = 26.3167
FONT_DIR = "/usr/share/fonts/opentype/inter"
F_DISPLAY = os.path.join(FONT_DIR, "InterDisplay-Bold.otf")
F_KICKER = os.path.join(FONT_DIR, "Inter-SemiBold.otf")
F_BODY = os.path.join(FONT_DIR, "Inter-Medium.otf")

ACCENT = (244, 184, 96, 255)         # warm amber, sits well with the maroon/black outfits
WHITE = (255, 255, 255, 255)
MUTED = (255, 255, 255, 205)
FILL = (12, 12, 16, 188)             # translucent ink over the frosted region
BORDER = (255, 255, 255, 42)
RADIUS = 28
PAD_X = 56

# Each caption: time window, card rectangle (covers the old burned-in text), copy.
CAPTIONS = [
    dict(start=0.0,     end=2.8667,  rect=(48, 770, 1032, 1150), kind="title",
         kicker="GLUTE TRAINING  ·  4 MOVEMENT PATTERNS",
         title="How to structure your glute workout for best results"),
    dict(start=2.8667,  end=6.9,     rect=(48, 500, 1032, 890), kind="step",
         kicker="EXERCISE 01 / 04", title="Thrust / Bridge pattern",
         sub="Trains the glutes in the shortened position"),
    dict(start=6.9,     end=15.6333, rect=(48, 1545, 1032, 1875), kind="step",
         kicker="EXERCISE 02 / 04", title="Squat / Lunge pattern",
         sub="Trains the glutes through a deep range of motion"),
    dict(start=15.6333, end=22.6667, rect=(48, 265, 1060, 605), kind="step",
         kicker="EXERCISE 03 / 04", title="Hinge variation",
         sub="Trains the glutes in the lengthened position"),
    dict(start=22.6667, end=26.3167, rect=(48, 695, 1032, 1005), kind="step",
         kicker="EXERCISE 04 / 04", title="Abduction / Isolation",
         sub="Isolates the side glutes to finish the session"),
]


def spaced(draw, xy, text, font, fill, tracking):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += font.getlength(ch) + tracking
    return x - tracking


def spaced_width(text, font, tracking):
    return sum(font.getlength(c) for c in text) + tracking * (len(text) - 1)


def wrap(text, font, max_w):
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if font.getlength(trial) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur); cur = w
    if cur:
        lines.append(cur)
    return lines


def render(cap, idx):
    x0, y0, x1, y1 = cap["rect"]
    cw = x1 - x0
    # mask: white rounded rect = region that gets frosted
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).rounded_rectangle(cap["rect"], RADIUS, fill=255)
    mask_path = os.path.join(WORK, f"mask{idx}.png"); mask.save(mask_path)

    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    d.rounded_rectangle(cap["rect"], RADIUS, fill=FILL, outline=BORDER, width=2)

    if cap["kind"] == "title":
        f_k = ImageFont.truetype(F_KICKER, 24); f_t = ImageFont.truetype(F_DISPLAY, 66)
        lines = wrap(cap["title"], f_t, cw - 2 * PAD_X)
        lh = 76
        block = 24 + 26 + 16 + lh * len(lines)
        y = y0 + (y1 - y0 - block) // 2
        spaced(d, (x0 + PAD_X, y), cap["kicker"], f_k, ACCENT, 3.5)
        y += 24 + 16
        d.rounded_rectangle((x0 + PAD_X, y, x0 + PAD_X + 64, y + 5), 3, fill=ACCENT)
        y += 26
        for ln in lines:
            d.text((x0 + PAD_X - 3, y), ln, font=f_t, fill=WHITE); y += lh
    else:
        f_k = ImageFont.truetype(F_KICKER, 26); f_t = ImageFont.truetype(F_DISPLAY, 60)
        f_s = ImageFont.truetype(F_BODY, 33)
        t_lines = wrap(cap["title"], f_t, cw - 2 * PAD_X)
        s_lines = wrap(cap["sub"], f_s, cw - 2 * PAD_X)
        th, sh = 68, 44
        block = 26 + 22 + th * len(t_lines) + 14 + sh * len(s_lines)
        y = y0 + (y1 - y0 - block) // 2
        # kicker: number in accent, divider dot
        kx = spaced(d, (x0 + PAD_X, y), cap["kicker"], f_k, ACCENT, 3.0)
        y += 26 + 22
        for ln in t_lines:
            d.text((x0 + PAD_X - 3, y), ln, font=f_t, fill=WHITE); y += th
        y += 14
        for ln in s_lines:
            d.text((x0 + PAD_X, y), ln, font=f_s, fill=MUTED); y += sh
    card_path = os.path.join(WORK, f"card{idx}.png"); card.save(card_path)
    return mask_path, card_path


inputs = ["-i", SRC]
graph = []
seg_labels = []
for i, cap in enumerate(CAPTIONS):
    mask_path, card_path = render(cap, i)
    dur = cap["end"] - cap["start"]
    mi = 1 + 2 * i; ci = 2 + 2 * i
    inputs += ["-loop", "1", "-framerate", "60", "-t", f"{dur + 1:.3f}", "-i", mask_path,
               "-loop", "1", "-framerate", "60", "-t", f"{dur + 1:.3f}", "-i", card_path]
    grade = "eq=contrast=1.05:saturation=1.10:gamma=1.06:brightness=0.015,unsharp=5:5:0.35"
    textmask = os.path.join(WORK, f"textmask{i}.png")
    graph.append(
        f"[0:v]trim=start={cap['start']}:end={cap['end']},setpts=PTS-STARTPTS,split[src{i}][tx{i}];"
        f"[src{i}]scale={W}:{H}:flags=lanczos,{grade},format=gbrp[b{i}];"
        f"[tx{i}]removelogo=filename={textmask},scale={W}:{H}:flags=bicubic,{grade},gblur=sigma=38,format=gbrp[bl{i}];"
        f"[{mi}:v]format=gbrp[m{i}];"
        f"[b{i}][bl{i}][m{i}]maskedmerge[fr{i}];"
        f"[{ci}:v]format=rgba,fade=t=in:st=0.05:d=0.35:alpha=1[cd{i}];"
        f"[fr{i}][cd{i}]overlay=0:0:format=auto,trim=duration={dur:.4f},setpts=PTS-STARTPTS[seg{i}]"
    )
    seg_labels.append(f"[seg{i}]")

graph.append(
    "".join(seg_labels) + f"concat=n={len(CAPTIONS)}:v=1:a=0,"
    f"drawbox=x=0:y=0:w='iw*t/{TOTAL}':h=7:color=white@0.9:t=fill,"
    f"vignette=angle=PI/7:mode=forward,"
    f"fade=t=in:st=0:d=0.3,fade=t=out:st={TOTAL - 0.45}:d=0.45,format=yuv420p[v]"
)

cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-stats"] + inputs + [
    "-f", "lavfi", "-t", f"{TOTAL}", "-i", "anullsrc=r=48000:cl=stereo",
    "-filter_complex", ";".join(graph), "-map", "[v]", "-map", f"{1 + 2 * len(CAPTIONS)}:a",
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-r", "60", "-profile:v", "high",
    "-c:a", "aac", "-b:a", "96k", "-shortest", "-movflags", "+faststart", OUT]
print(" ".join(cmd)[:400], "...")
subprocess.run(cmd, check=True)
print("wrote", OUT)
