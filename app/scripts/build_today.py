#!/usr/bin/env python3
"""Today's 5-minute bars (regular session, completed bars only) for every universe symbol, so the page can run the
time machine on the session in progress. One small Yahoo request per symbol. Writes public/data/intraday/today.json:
{"day": "YYYY-MM-DD", "asof": "HH:MM", "bars": {"AAPL": [[o,h,l,c], ...]}}  (bars start at 9:30, one per 5 minutes)
"""
import datetime, gzip, io, json, os, sys, time, urllib.request, zoneinfo

NY = zoneinfo.ZoneInfo("America/New_York")
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "public", "data")

def get(url, retries=2):
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept-Encoding": "gzip"})
            with urllib.request.urlopen(req, timeout=20) as r:
                raw = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    raw = gzip.GzipFile(fileobj=io.BytesIO(raw)).read()
                return raw
        except Exception:
            time.sleep(1.5)
    return None

def main():
    now = datetime.datetime.now(NY)
    day = now.date()
    uni = json.load(open(os.path.join(DATA, "universe.json")))["stocks"]
    out = {"day": day.isoformat(), "asof": now.strftime("%H:%M"), "built_at": now.astimezone(datetime.timezone.utc).isoformat(timespec="minutes"), "bars": {}}
    cutoff = now.timestamp() - 5 * 60  # a bar is complete when its start is at least 5 minutes ago
    for i, s in enumerate(uni, 1):
        raw = get(f"https://query2.finance.yahoo.com/v8/finance/chart/{s['s']}?range=1d&interval=5m")
        if raw:
            try:
                d = json.loads(raw)["chart"]["result"][0]
                q = d["indicators"]["quote"][0]
                bars = []
                for t, o, h, l, c in zip(d.get("timestamp", []), q["open"], q["high"], q["low"], q["close"]):
                    if not (o and h and l and c) or t > cutoff:
                        continue
                    dt = datetime.datetime.fromtimestamp(t, NY)
                    if dt.date() != day:
                        continue
                    m = dt.hour * 60 + dt.minute
                    if m < 570 or m >= 960:
                        continue
                    idx = (m - 570) // 5
                    while len(bars) < idx:
                        bars.append(None)  # a missing bar keeps the slots aligned to the clock
                    bars.append([round(o, 4), round(h, 4), round(l, 4), round(c, 4)])
                if bars and bars[0] is not None:
                    out["bars"][s["s"]] = bars
            except Exception:
                pass
        if i % 100 == 0:
            print(f"{i}/{len(uni)}", file=sys.stderr)
        time.sleep(0.2)
    os.makedirs(os.path.join(DATA, "intraday"), exist_ok=True)
    json.dump(out, open(os.path.join(DATA, "intraday", "today.json"), "w"), separators=(",", ":"))
    print(f"today: {len(out['bars'])} symbols, {day} as of {out['asof']} NY", file=sys.stderr)

if __name__ == "__main__":
    main()
