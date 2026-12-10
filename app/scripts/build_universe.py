#!/usr/bin/env python3
"""Build the stock universe for the trading room page.

Reads the SEC's company list (roughly ordered by market cap) and Nasdaq Trader's
listed-symbol directories, keeps the first N US common stocks, fetches six
months of daily bars from Yahoo's free chart endpoint for each, computes the
technical summary the page shows, and writes:
  public/data/universe.json   one record per symbol: metrics and setups
  public/data/bars.json       the last 65 daily bars per symbol
Standard library only. Yahoo data is delayed and unofficial.
"""
import argparse, datetime, gzip, io, json, os, sys, time, urllib.request

UA = os.environ.get("SEC_USER_AGENT", "TradingRoomDashboard admin@trading-room.local")

def get(url, headers=None, retries=3):
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept-Encoding": "gzip", **(headers or {})})
            with urllib.request.urlopen(req, timeout=20) as r:
                raw = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    raw = gzip.GzipFile(fileobj=io.BytesIO(raw)).read()
                return raw
        except Exception as e:  # noqa
            if i == retries - 1:
                return None
            time.sleep(1.5 * (i + 1))

def listed_symbols():
    ok = {}
    for name in ("nasdaqlisted.txt", "otherlisted.txt"):
        raw = get(f"https://www.nasdaqtrader.com/dynamic/SymDir/{name}")
        if not raw:
            continue
        lines = raw.decode("utf-8", "replace").splitlines()
        head = lines[0].split("|")
        sym_i = 0
        name_i = 1
        etf_i = head.index("ETF") if "ETF" in head else None
        test_i = head.index("Test Issue") if "Test Issue" in head else None
        for ln in lines[1:]:
            p = ln.split("|")
            if len(p) < len(head) or ln.startswith("File Creation"):
                continue
            s = p[sym_i]
            if etf_i is not None and p[etf_i] == "Y":
                continue
            if test_i is not None and p[test_i] == "Y":
                continue
            if any(ch in s for ch in "$.^") or len(s) > 5:
                continue
            nm = p[name_i]
            low = nm.lower()
            if any(w in low for w in ("warrant", " rights", " unit", "preferred", "depositary", "% notes", "due 20", "etf", "trust", "fund", "acquisition corp", "spac")):
                continue
            ok[s] = nm.split(" - ")[0].strip()
    return ok

def sec_companies():
    raw = get("https://www.sec.gov/files/company_tickers.json", {"User-Agent": UA})
    if not raw:
        return []
    d = json.loads(raw)
    return [(v["ticker"], v["title"]) for _, v in sorted(d.items(), key=lambda kv: int(kv[0]))]

def rsi(c, n=14):
    if len(c) < n + 1:
        return None
    g = [c[i] - c[i - 1] for i in range(len(c) - n, len(c))]
    up = sum(x for x in g if x > 0) / n
    dn = -sum(x for x in g if x < 0) / n
    return 100.0 if dn == 0 else round(100 - 100 / (1 + up / dn), 1)

def atr(h, l, c, n=14):
    if len(c) < n + 1:
        return None
    return round(sum(max(h[i] - l[i], abs(h[i] - c[i - 1]), abs(l[i] - c[i - 1])) for i in range(len(c) - n, len(c))) / n, 2)

def analyse(sym, name, raw):
    try:
        d = json.loads(raw)["chart"]["result"][0]
    except Exception:
        return None, None
    m = d.get("meta", {})
    q = d["indicators"]["quote"][0]
    rows = [(t, o, h, l, c, v) for t, o, h, l, c, v in zip(d.get("timestamp", []), q["open"], q["high"], q["low"], q["close"], q["volume"]) if c and o and h and l]
    if len(rows) < 60:
        return None, None
    c = [r[4] for r in rows]; h = [r[2] for r in rows]; l = [r[3] for r in rows]; v = [r[5] or 0 for r in rows]
    last, prev = c[-1], c[-2]
    ma20 = sum(c[-20:]) / 20; ma50 = sum(c[-50:]) / 50
    prev_ma20 = sum(c[-21:-1]) / 20
    hi20_prior = max(h[-21:-1]); lo20 = min(l[-20:])
    hi3m = max(h[-63:]); lo3m = min(l[-63:])
    r = rsi(c); r_prev = rsi(c[:-1]); a = atr(h, l, c)
    avgv = sum(v[-20:]) / 20
    gain20 = c[-1] / c[-21] - 1 if len(c) > 21 else 0
    recent_range = max(h[-5:]) - min(l[-5:])
    setups = []
    if last > hi20_prior: setups.append("breakout20")
    if prev < prev_ma20 and last >= ma20: setups.append("reclaim20")
    if r is not None and r < 30: setups.append("oversold")
    if r_prev is not None and r_prev < 30 and last > prev and r >= 30: setups.append("oversold_bounce")
    if gain20 > 0.12 and a and recent_range < 2.5 * a and last > ma20: setups.append("bull_flag")
    rec = {
        "s": sym, "n": name, "px": round(last, 2), "pc": round(prev, 2), "chg": round((last / prev - 1) * 100, 2),
        "ma20": round(ma20, 2), "ma50": round(ma50, 2), "rsi": r, "atr": a,
        "hi52": m.get("fiftyTwoWeekHigh"), "lo52": m.get("fiftyTwoWeekLow"), "hi3m": round(hi3m, 2), "lo3m": round(lo3m, 2),
        "from3m": round((last / hi3m - 1) * 100, 1), "avgv": round(avgv / 1e6, 1), "dv": round(avgv * last / 1e6),
        "lo20": round(lo20, 2), "hi20": round(hi20_prior, 2), "setups": setups, "cur": m.get("currency", "USD"),
    }
    bars = [{"d": datetime.datetime.fromtimestamp(t, datetime.timezone.utc).date().isoformat(), "o": round(o, 2), "h": round(hh, 2), "l": round(ll, 2), "c": round(cc, 2), "v": round((vv or 0) / 1e6, 1)} for t, o, hh, ll, cc, vv in rows[-65:]]
    return rec, bars

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--top", type=int, default=500)
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "public", "data"))
    ap.add_argument("--pause", type=float, default=0.25)
    args = ap.parse_args()
    listed = listed_symbols()
    sec = sec_companies()
    print(f"listed {len(listed)} symbols, sec {len(sec)} companies", file=sys.stderr)
    picks = []
    seen = set()
    for t, title in sec:
        if t in listed and t not in seen:
            seen.add(t); picks.append((t, listed[t] or title))
        if len(picks) >= args.top:
            break
    universe, bars = [], {}
    for i, (sym, name) in enumerate(picks, 1):
        raw = get(f"https://query2.finance.yahoo.com/v8/finance/chart/{sym}?range=6mo&interval=1d")
        rec, b = analyse(sym, name, raw) if raw else (None, None)
        if rec and rec["px"] >= 3 and rec["dv"] >= 5:
            universe.append(rec); bars[sym] = b
        if i % 50 == 0:
            print(f"{i}/{len(picks)} fetched, {len(universe)} kept", file=sys.stderr)
        time.sleep(args.pause)
    universe.sort(key=lambda r: -r["dv"])
    os.makedirs(args.out, exist_ok=True)
    meta = {"built_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), "count": len(universe), "source": "Yahoo Finance chart API (delayed, unofficial); symbols from SEC and Nasdaq Trader"}
    with open(os.path.join(args.out, "universe.json"), "w") as f:
        json.dump({"meta": meta, "stocks": universe}, f, separators=(",", ":"))
    with open(os.path.join(args.out, "bars.json"), "w") as f:
        json.dump(bars, f, separators=(",", ":"))
    print(f"wrote {len(universe)} stocks", file=sys.stderr)

if __name__ == "__main__":
    main()
