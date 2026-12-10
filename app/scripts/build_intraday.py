#!/usr/bin/env python3
"""Fetch 60 days of 5-minute bars for every symbol in universe.json and pack them for the page.

Output, under public/data/intraday/:
  index.json          {"shards": N, "symbols": {"AAPL": shard}, "built_at": ...}
  shard-<k>.json      {"AAPL": {"dates": [...], "open": [first open per session], "bars": "<base64 Int16 bp>"}}
Each bar is four Int16 values: open, high, low, close as basis points of log-return
from the previous bar's close (the session's first bar from its own open).
Only full regular sessions (78 five-minute bars, 9:30 to 15:55 New York) are kept.
"""
import base64, datetime, gzip, io, json, math, os, struct, sys, time, urllib.request, zoneinfo

NY = zoneinfo.ZoneInfo("America/New_York")
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "public", "data")

def get(url, retries=3):
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept-Encoding": "gzip"})
            with urllib.request.urlopen(req, timeout=25) as r:
                raw = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    raw = gzip.GzipFile(fileobj=io.BytesIO(raw)).read()
                return raw
        except Exception:
            if i == retries - 1:
                return None
            time.sleep(2 * (i + 1))

def sessions_of(raw):
    d = json.loads(raw)["chart"]["result"][0]
    q = d["indicators"]["quote"][0]
    by = {}
    for t, o, h, l, c in zip(d.get("timestamp", []), q["open"], q["high"], q["low"], q["close"]):
        if not (o and h and l and c):
            continue
        dt = datetime.datetime.fromtimestamp(t, NY)
        mins = dt.hour * 60 + dt.minute
        if mins < 9 * 60 + 30 or mins >= 16 * 60:
            continue
        by.setdefault(dt.date().isoformat(), {})[mins] = (o, h, l, c)
    out = []
    for day in sorted(by):
        bars = by[day]
        if len(bars) != 78 or min(bars) != 570 or max(bars) != 955:
            continue
        out.append((day, [bars[m] for m in sorted(bars)]))
    return out

def pack(sessions):
    vals = []
    opens = []
    for _, bars in sessions:
        prev = bars[0][0]
        opens.append(round(prev, 4))
        for o, h, l, c in bars:
            for x in (o, h, l, c):
                bp = int(round(math.log(x / prev) * 10000))
                vals.append(max(-32767, min(32767, bp)))
            prev = c
    return opens, base64.b64encode(struct.pack(f"<{len(vals)}h", *vals)).decode("ascii")

def main():
    uni = json.load(open(os.path.join(DATA, "universe.json")))["stocks"]
    syms = [s["s"] for s in uni]
    per_shard = 26
    index = {"shards": 0, "symbols": {}, "built_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes")}
    out_dir = os.path.join(DATA, "intraday")
    os.makedirs(out_dir, exist_ok=True)
    shard, k = {}, 0
    def flush():
        nonlocal shard, k
        if not shard:
            return
        with open(os.path.join(out_dir, f"shard-{k}.json"), "w") as f:
            json.dump(shard, f, separators=(",", ":"))
        k += 1; shard = {}
    for i, sym in enumerate(syms, 1):
        raw = get(f"https://query2.finance.yahoo.com/v8/finance/chart/{sym}?range=60d&interval=5m")
        if raw:
            try:
                ses = sessions_of(raw)
            except Exception:
                ses = []
            if len(ses) >= 20:
                opens, b64 = pack(ses)
                shard[sym] = {"dates": [d for d, _ in ses], "open": opens, "bars": b64}
                index["symbols"][sym] = k
        if len(shard) >= per_shard:
            flush()
        if i % 50 == 0:
            print(f"{i}/{len(syms)} fetched, {len(index['symbols'])} kept", file=sys.stderr)
        time.sleep(0.3)
    flush()
    index["shards"] = k
    with open(os.path.join(out_dir, "index.json"), "w") as f:
        json.dump(index, f, separators=(",", ":"))
    print(f"wrote {len(index['symbols'])} symbols in {k} shards", file=sys.stderr)

if __name__ == "__main__":
    main()
