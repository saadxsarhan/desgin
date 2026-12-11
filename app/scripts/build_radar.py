#!/usr/bin/env python3
"""Opening radar: which stocks are gapping on volume with a news catalyst, before the open and in the first 25 minutes.

One Yahoo chart request per universe symbol (one month of 5-minute bars with pre/post sessions). Yahoo reports no
volume for extended hours, so pre-market participation is proxied by how many 5-minute bars printed a trade today
versus the same window on earlier days. Regular-session volume is real: the first 25 minutes (five bars) today
against the average of the same five bars over the earlier sessions. News comes from public/data/news.json.
Writes public/data/radar.json with a "pre" list and an "open" list, keeping the other list from the previous file.
"""
import datetime, gzip, io, json, os, sys, time, urllib.request, zoneinfo

NY = zoneinfo.ZoneInfo("America/New_York")
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "public", "data")
OPEN_MIN, OPEN25, CLOSE_MIN = 9 * 60 + 30, 9 * 60 + 55, 16 * 60

def get(url, retries=2):
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept-Encoding": "gzip"})
            with urllib.request.urlopen(req, timeout=25) as r:
                raw = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    raw = gzip.GzipFile(fileobj=io.BytesIO(raw)).read()
                return raw
        except Exception:
            time.sleep(1.5)
    return None

def by_day(raw):
    d = json.loads(raw)["chart"]["result"][0]
    q = d["indicators"]["quote"][0]
    days = {}
    for t, o, h, l, c, v in zip(d.get("timestamp", []), q["open"], q["high"], q["low"], q["close"], q["volume"]):
        if c is None:
            continue
        dt = datetime.datetime.fromtimestamp(t, NY)
        days.setdefault(dt.date(), []).append((dt.hour * 60 + dt.minute, o or c, h or c, l or c, c, v or 0))
    return days

def analyse(sym, days, now, news):
    today = now.date()
    past = [d for d in sorted(days) if d < today][-20:]
    if len(past) < 5:
        return None
    def reg(bars): return [b for b in bars if OPEN_MIN <= b[0] < CLOSE_MIN]
    def pre(bars, upto=OPEN_MIN): return [b for b in bars if b[0] < min(upto, OPEN_MIN)]
    last_reg = reg(days[past[-1]])
    if not last_reg:
        return None
    prev_close = last_reg[-1][4]
    now_min = now.hour * 60 + now.minute
    out = {"s": sym, "prev_close": round(prev_close, 2)}
    tb = days.get(today, [])
    # pre-market: price gap and participation proxy
    p_today = pre(tb)
    if p_today:
        last = p_today[-1][4]
        hi = max(b[2] for b in p_today); lo = min(b[3] for b in p_today)
        cut = min(now_min, OPEN_MIN)
        avg_bars = sum(len(pre(days[d], cut)) for d in past) / len(past)
        out["pre"] = {"last": round(last, 2), "gap": round((last / prev_close - 1) * 100, 2), "bars": len(p_today), "activity": round(len(p_today) / avg_bars, 2) if avg_bars > 0 else None, "range": round((hi - lo) / prev_close * 100, 2), "asof": f"{p_today[-1][0] // 60:02d}:{p_today[-1][0] % 60:02d}"}
    # first 25 minutes: real volume against the same five bars on earlier sessions
    r_today = reg(tb)
    if r_today:
        first = [b for b in r_today if b[0] < OPEN25]
        n = len(first)
        if n:
            avg = sum(sum(b[5] for b in reg(days[d])[:n]) for d in past) / len(past)
            vol = sum(b[5] for b in first)
            orb = first[:3]
            oh = max(b[2] for b in orb); ol = min(b[3] for b in orb)
            last = r_today[-1][4]
            out["open"] = {"open": round(first[0][1], 2), "gap": round((first[0][1] / prev_close - 1) * 100, 2), "vol": round(vol / 1e6, 2), "rvol": round(vol / avg, 2) if avg > 0 else None, "bars": n, "or_high": round(oh, 2), "or_low": round(ol, 2), "last": round(last, 2), "held": last >= (oh + ol) / 2, "above_or": last > oh, "chg": round((last / prev_close - 1) * 100, 2), "asof": f"{r_today[-1][0] // 60:02d}:{r_today[-1][0] % 60:02d}", "complete": n >= 5}
    # news catalyst: headlines in the last 18 hours
    nw = news.get(sym)
    if nw:
        recent = [it for it in nw["items"] if (now - datetime.datetime.fromisoformat(it["t"])).total_seconds() < 18 * 3600]
        tags = []
        for it in recent:
            for t in it["tags"]:
                if t not in tags: tags.append(t)
        out["news"] = {"n": len(recent), "tags": tags[:3], "index": (nw.get("sentiment") or {}).get("index"), "top": (recent[0].get("ar") or recent[0]["title"]) if recent else None, "link": recent[0]["link"] if recent else None}
    return out

def score(row, kind):
    news = row.get("news", {}).get("n", 0)
    boost = 1.5 if news else 1.0
    if kind == "pre":
        p = row.get("pre")
        if not p or p.get("activity") is None: return 0
        if p["bars"] < 6: return 0                      # a handful of odd-lot prints is not participation
        act = min(p["activity"], 5.0)                   # the proxy explodes early in the morning; cap it
        if abs(p["gap"]) < 1.0 and not (news and act >= 1.3): return 0
        return abs(p["gap"]) * max(act, 0.3) * boost
    o = row.get("open")
    if not o or o.get("rvol") is None: return 0
    if o["rvol"] < 1.3: return 0
    return o["rvol"] * (1 + abs(o["gap"]) / 2) * (1.2 if o["held"] else 0.8) * boost

def main():
    uni = json.load(open(os.path.join(DATA, "universe.json")))["stocks"]
    names = {s["s"]: s for s in uni}
    try:
        news = json.load(open(os.path.join(DATA, "news.json")))["symbols"]
    except Exception:
        news = {}
    path = os.path.join(DATA, "radar.json")
    try:
        prev = json.load(open(path))
    except Exception:
        prev = {}
    now = datetime.datetime.now(NY)
    rows = []
    for i, s in enumerate(uni, 1):
        if s["px"] < 5 or s["dv"] < 20:
            continue
        raw = get(f"https://query2.finance.yahoo.com/v8/finance/chart/{s['s']}?range=1mo&interval=5m&includePrePost=true")
        if raw:
            try:
                r = analyse(s["s"], by_day(raw), now, news)
            except Exception:
                r = None
            if r:
                r["n"] = s["n"]; r["dv"] = s["dv"]; r["atr"] = s["atr"]
                rows.append(r)
        if i % 50 == 0:
            print(f"{i}/{len(uni)}", file=sys.stderr)
        time.sleep(0.25)
    out = {"built_at": now.astimezone(datetime.timezone.utc).isoformat(timespec="minutes"), "ny": now.strftime("%Y-%m-%d %H:%M"), "day": now.date().isoformat(), "pre": prev.get("pre"), "open": prev.get("open")}
    now_min = now.hour * 60 + now.minute
    for kind in ("pre", "open"):
        ranked = sorted(((score(r, kind), r) for r in rows), key=lambda x: -x[0])
        top = [dict(r, score=round(sc, 2)) for sc, r in ranked if sc > 0][:30]
        have = any(r.get(kind) for r in rows)
        if have and (kind == "pre" or now_min >= OPEN_MIN):
            asof = "09:29" if (kind == "pre" and now_min >= OPEN_MIN) else now.strftime("%H:%M")
            out[kind] = {"asof": asof, "day": now.date().isoformat(), "rows": top, "scanned": len(rows), "complete": kind == "pre" and now_min >= OPEN_MIN or kind == "open" and now_min >= OPEN25}
    json.dump(out, open(path, "w"), separators=(",", ":"), ensure_ascii=False)
    print(f"radar: {len(rows)} scanned, pre {len((out.get('pre') or {}).get('rows', []))}, open {len((out.get('open') or {}).get('rows', []))}", file=sys.stderr)

if __name__ == "__main__":
    main()
