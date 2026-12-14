#!/usr/bin/env python3
"""How accurate is the paper autopilot's rule? A forward-style replay over the last sessions in the 5-minute shards.

For each symbol in the set (today's radar lists plus the most traded, at most 40) and each session, apply the chain
exactly as the page does: first 5-minute close above the 15-minute opening range (bars 3..71), stop at the range
midpoint, target at 2R, then the time-machine gate at the entry bar (1,500 replays drawn from the sessions before that
day; enter only when the target's share beats break-even), outcome by stop, target or the close. Daily caps: 3 entries
a day in time order, 2 open at once. Writes public/data/accuracy.json. R-based, so the page can price it at any max loss.
"""
import base64, datetime, json, math, os, random, struct, sys

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "public", "data")
SESSION_BARS, OR_BARS, LAST_ENTRY, LAST_BAR, TARGET_R = 78, 3, 71, 77, 2.0
REPLAYS, WINDOW, SEED = 1500, 2, 19

def load_shard_symbol(entry):
    bp = struct.unpack(f"<{len(base64.b64decode(entry['bars'])) // 2}h", base64.b64decode(entry["bars"]))
    out, p = [], 0
    for s, day in enumerate(entry["dates"]):
        prev = entry["open"][s]; bars = []
        for _ in range(SESSION_BARS):
            o = prev * math.exp(bp[p] / 1e4); h = prev * math.exp(bp[p + 1] / 1e4); l = prev * math.exp(bp[p + 2] / 1e4); c = prev * math.exp(bp[p + 3] / 1e4); p += 4
            bars.append((o, h, l, c)); prev = c
        out.append((day, bars))
    return out

def pool_of(sessions):
    pool = [[] for _ in range(SESSION_BARS)]
    for _, D in sessions:
        for i in range(1, SESSION_BARS):
            pc = D[i - 1][3]
            pool[i].append((D[i][0] / pc, D[i][1] / pc, D[i][2] / pc, D[i][3] / pc))
    return pool

def gate(pool, entry, stop, target, k, rng):
    """Share of replays where the target comes before the stop, against break-even at 2R."""
    t = s = 0
    for _ in range(REPLAYS):
        p = entry; oc = 0
        for i in range(k + 1, LAST_BAR + 1):
            j = min(SESSION_BARS - 1, max(1, i + rng.randint(-WINDOW, WINDOW)))
            o, h, l, c = rng.choice(pool[j])
            if not oc:
                if p * l <= stop: oc = 2
                elif p * h >= target: oc = 1
            p *= c
        if oc == 1: t += 1
        elif oc == 2: s += 1
    share = t / (t + s) if t + s else 0.0
    return share, share > 1 / (1 + TARGET_R), t / REPLAYS, s / REPLAYS

def replay_symbol(sym, sessions, rng):
    trades = []
    for idx in range(20, len(sessions)):
        day, D = sessions[idx]
        oh = max(b[1] for b in D[:OR_BARS]); ol = min(b[2] for b in D[:OR_BARS])
        kk = next((i for i in range(OR_BARS, LAST_ENTRY + 1) if D[i][3] > oh), None)
        if kk is None: continue
        e = round(D[kk][3], 2); st = math.floor((oh + ol) / 2 * 100) / 100; risk = e - st
        if risk <= 0 or risk < e * 0.0005: continue
        t = round(e + TARGET_R * risk, 2)
        share, ok, pt, ps = gate(pool_of(sessions[max(0, idx - 58):idx]), e, st, t, kk, rng)
        oc = "close"
        for b in D[kk + 1:LAST_BAR + 1]:
            if b[2] <= st: oc = "stop"; break
            if b[1] >= t: oc = "target"; break
        R = TARGET_R if oc == "target" else -1.0 if oc == "stop" else (D[LAST_BAR][3] - e) / risk
        trades.append({"s": sym, "day": day, "bar": kk, "time": f"{(575 + 5 * kk) // 60}:{(575 + 5 * kk) % 60:02d}", "entry": e, "stop": st, "target": t, "outcome": oc, "R": round(R, 2), "gate": ok, "p_target": round(pt, 3), "p_stop": round(ps, 3)})
    return trades

def main():
    uni = json.load(open(os.path.join(DATA, "universe.json")))["stocks"]
    dv = {s["s"]: s["dv"] for s in uni}
    syms = []
    try:
        r = json.load(open(os.path.join(DATA, "radar.json")))
        for k in ("open", "pre"):
            for row in ((r.get(k) or {}).get("rows") or []):
                if row["s"] not in syms: syms.append(row["s"])
    except Exception:
        pass
    for s in sorted(dv, key=lambda x: -dv[x]):
        if len(syms) >= 40: break
        if s not in syms: syms.append(s)
    idx = json.load(open(os.path.join(DATA, "intraday", "index.json")))
    shards = {}
    rng = random.Random(SEED)
    all_trades = []
    for sym in syms:
        k = idx["symbols"].get(sym)
        if k is None: continue
        if k not in shards:
            shards[k] = json.load(open(os.path.join(DATA, "intraday", f"shard-{k}.json")))
        if sym not in shards[k]: continue
        all_trades += replay_symbol(sym, load_shard_symbol(shards[k][sym]), rng)
        print(sym, len(all_trades), file=sys.stderr)
    # daily caps in time order: 3 entries a day, 2 open at once (an open trade blocks until its outcome bar; approximate: cap by count)
    by_day = {}
    for t in sorted(all_trades, key=lambda x: (x["day"], x["bar"])):
        by_day.setdefault(t["day"], []).append(t)
    taken, days = [], []
    for day in sorted(by_day):
        n = 0; day_trades = []
        for t in by_day[day]:
            t["taken"] = bool(t["gate"]) and n < 3
            if t["taken"]: n += 1; day_trades.append(t)
            taken.append(t)
        days.append({"day": day, "taken": len(day_trades), "sumR": round(sum(x["R"] for x in day_trades), 2), "signals": len(by_day[day])})
    def summary(ts):
        w = [x for x in ts if x["R"] > 0]
        return {"trades": len(ts), "wins": len(w), "win_rate": round(len(w) / len(ts), 3) if ts else None, "avg_R": round(sum(x["R"] for x in ts) / len(ts), 3) if ts else None, "sum_R": round(sum(x["R"] for x in ts), 2), "target": sum(1 for x in ts if x["outcome"] == "target"), "stop": sum(1 for x in ts if x["outcome"] == "stop"), "close": sum(1 for x in ts if x["outcome"] == "close")}
    gated = [t for t in taken if t["taken"]]
    ungated = [t for t in taken]
    cum, eq, dd, peak = 0.0, [], 0.0, 0.0
    for d in days:
        cum += d["sumR"]; peak = max(peak, cum); dd = min(dd, cum - peak); eq.append({"day": d["day"], "cumR": round(cum, 2)})
    out = {"built_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), "symbols": syms, "rule": {"or_minutes": 15, "stop": "or_mid", "target_r": TARGET_R, "gate": "time machine share above break-even at the entry bar", "caps": "3 a day"},
           "with_gate": summary(gated), "without_gate": summary(ungated), "max_drawdown_R": round(dd, 2), "days": days[-60:], "equity": eq[-60:], "trades": [t for t in gated][-200:]}
    json.dump(out, open(os.path.join(DATA, "accuracy.json"), "w"), separators=(",", ":"), ensure_ascii=False)
    print(f"accuracy: {len(syms)} symbols, gated {out['with_gate']}, all signals {out['without_gate']}", file=sys.stderr)

if __name__ == "__main__":
    main()
