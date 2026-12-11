#!/usr/bin/env python3
"""Headlines and a normalized sentiment score for every symbol in universe.json.

Reads each symbol's Yahoo Finance headline feed (the same feed the trader-news skill
reads), tags each item with the skill's keyword table, scores it with a small finance
lexicon, and writes public/data/news.json. Headlines are leads, not facts: the score is
a count of loaded words, normalized to [-1, 1], never an opinion about the company.
"""
import datetime, gzip, html, io, json, math, os, re, sys, time, urllib.request, xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "public", "data")

# The trader-news skill's tags, verbatim.
KEYWORDS = [
    ("earnings", r"\bearnings\b|\bresults\b|\bEPS\b|\bguidance\b|\bforecast\b"),
    ("analyst", r"\bupgrade[sd]?\b|\bdowngrade[sd]?\b|price target|\boutperform\b|\bunderperform\b"),
    ("legal", r"\blawsuit\b|\bsued\b|\bprobe\b|\binvestigation\b|\bSEC charges\b|\bantitrust\b|\bjudge\b|\bcourt\b"),
    ("deal", r"\bacqui(?:re|res|red|sition)\b|\bmerger\b|\bbuyout\b|\btakeover\b|\bdeal\b"),
    ("capital", r"\bdividend\b|\bbuyback\b|\brepurchase\b|\bstock split\b|\boffering\b"),
    ("people", r"\bCEO\b|\bCFO\b|\bresign|\bsteps down\b|\bappoint"),
    ("risk", r"\brecall\b|\bbankrupt|\bdefault\b|\bdelist|\bhack|\bbreach\b|\boutage\b"),
    ("halt", r"\bhalt(?:s|ed)?\b|\btrading (?:pause|suspen)"),
    ("regulatory", r"\bFDA\b|\bapproval\b|\bapproves\b|\bclinical\b|\bFTC\b|\bDOJ\b"),
    ("macro", r"\bFed\b|\bFOMC\b|\bCPI\b|\binflation\b|\bjobs report\b|\bpayrolls\b|\btariffs?\b|\bfutures\b"),
]
POS = r"\b(beats?|beat|surge[sd]?|soar(?:s|ed)?|rall(?:y|ies|ied)|jumps?|gains?|climbs?|rises?|record|upgrade[sd]?|raises?|outperform|buy|bullish|strong|growth|wins?|approv(?:al|es|ed)|boost(?:s|ed)?|tops?|exceeds?|profit|rebound(?:s|ed)?|higher|best|breakout|momentum|optimis\w*)\b"
NEG = r"\b(miss(?:es|ed)?|falls?|fell|sinks?|sank|plunge[sd]?|drops?|slides?|slumps?|tumbles?|cuts?|downgrade[sd]?|lowers?|underperform|sell|bearish|weak|loss(?:es)?|lost|lawsuit|probe|investigation|recall|delay(?:s|ed)?|fears?|worr(?:y|ies)|risks?|warning|warns?|halt(?:s|ed)?|bankrupt\w*|fine[sd]?|crisis|concerns?|pressure|worst|lower|decline[sd]?|pause[sd]?|layoffs?|short(?:s|ing)?)\b"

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

def score(text):
    p = len(re.findall(POS, text, re.I)); n = len(re.findall(NEG, text, re.I))
    if p + n == 0:
        return 0.0, 0, 0
    return round((p - n) / (p + n), 3), p, n

def items_of(raw, sym):
    root = ET.fromstring(raw)
    out = []
    for it in root.iter("item"):
        title = html.unescape((it.findtext("title") or "").strip())
        link = (it.findtext("link") or "").strip()
        pub = it.findtext("pubDate") or ""
        try:
            ts = parsedate_to_datetime(pub).astimezone(datetime.timezone.utc)
        except Exception:
            continue
        if not title or not link.startswith("https://"):
            continue
        hay = title
        tags = [label for label, rx in KEYWORDS if re.search(rx, hay, re.I)]
        sc, p, n = score(hay)
        src = re.sub(r"^https?://(www\.)?", "", link).split("/")[0]
        out.append({"t": ts.isoformat(timespec="minutes"), "title": title[:200], "link": link, "src": src, "tags": tags, "score": sc, "mentions": bool(re.search(r"\b%s\b" % re.escape(sym), hay))})
    out.sort(key=lambda x: x["t"], reverse=True)
    return out[:15]

def aggregate(items, now):
    # recency-weighted mean of per-headline scores (half-life 24 h), then squashed to [-1, 1]
    if not items:
        return None
    num = den = 0.0
    pos = neg = neu = 0
    for it in items:
        age_h = max(0.0, (now - datetime.datetime.fromisoformat(it["t"])).total_seconds() / 3600)
        w = 0.5 ** (age_h / 24.0) * (1.5 if it["mentions"] else 1.0)
        num += w * it["score"]; den += w
        if it["score"] > 0: pos += 1
        elif it["score"] < 0: neg += 1
        else: neu += 1
    mean = num / den if den else 0.0
    n = pos + neg
    # confidence grows with the number of loaded headlines; 0 with none, ~0.9 with 10
    conf = 1 - math.exp(-n / 4.0)
    return {"index": round(100 * math.tanh(1.5 * mean), 1), "mean": round(mean, 3), "pos": pos, "neg": neg, "neu": neu, "confidence": round(conf, 2)}

def main():
    uni = json.load(open(os.path.join(DATA, "universe.json")))["stocks"]
    now = datetime.datetime.now(datetime.timezone.utc)
    out = {"built_at": now.isoformat(timespec="minutes"), "symbols": {}}
    for i, s in enumerate(uni, 1):
        sym = s["s"]
        raw = get(f"https://feeds.finance.yahoo.com/rss/2.0/headline?s={sym}&region=US&lang=en-US")
        if raw:
            try:
                items = items_of(raw, sym)
            except Exception:
                items = []
            out["symbols"][sym] = {"items": items, "sentiment": aggregate(items, now)}
        if i % 50 == 0:
            print(f"{i}/{len(uni)}", file=sys.stderr)
        time.sleep(0.25)
    with open(os.path.join(DATA, "news.json"), "w") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
    print(f"wrote news for {len(out['symbols'])} symbols", file=sys.stderr)

if __name__ == "__main__":
    main()
