#!/usr/bin/env bash
# Rebuild public/data/news.json (headlines + sentiment) for every universe symbol, keeping existing Arabic titles.
# Run from the repository root. Prints the number of headlines that still need an Arabic title.
set -euo pipefail
cd "$(dirname "$0")/.."
cp public/data/news.json /tmp/news_prev.json 2>/dev/null || echo '{"symbols":{}}' > /tmp/news_prev.json
python3 scripts/build_news.py
python3 - <<'PY'
import json, hashlib
prev = json.load(open('/tmp/news_prev.json'))
ar = {}
for v in prev.get('symbols', {}).values():
    for it in v.get('items', []):
        if it.get('ar'):
            ar[hashlib.sha1(it['title'].encode()).hexdigest()[:10]] = it['ar']
json.dump(ar, open('/tmp/news_ar_prev.json', 'w'), ensure_ascii=False)
PY
python3 scripts/merge_translations.py public/data/news.json /tmp/news_ar_prev.json
python3 - "${TODO_LIMIT:-150}" <<'PY'
import json, hashlib, sys, os
limit = int(sys.argv[1])
n = json.load(open('public/data/news.json'))
try:
    uni = {s['s']: s['dv'] for s in json.load(open('public/data/universe.json'))['stocks']}
except Exception:
    uni = {}
radar = set()
if os.path.exists('public/data/radar.json'):
    try:
        r = json.load(open('public/data/radar.json'))
        for k in ('pre', 'open'):
            for row in ((r.get(k) or {}).get('rows') or []):
                radar.add(row['s'])
    except Exception:
        pass
# radar symbols first, then the most traded; within a symbol the newest headlines first
order = sorted(n['symbols'].items(), key=lambda kv: (0 if kv[0] in radar else 1, -uni.get(kv[0], 0)))
todo, total = {}, 0
for sym, v in order:
    for it in v['items'][:6]:
        if not it.get('ar'):
            total += 1
            if len(todo) < limit:
                todo[hashlib.sha1(it['title'].encode()).hexdigest()[:10]] = it['title']
json.dump(todo, open('/tmp/news_todo.json', 'w'), ensure_ascii=False, indent=0)
print(f"{total} headlines lack an Arabic title; {len(todo)} queued for this run (limit {limit}, radar and most-traded first): /tmp/news_todo.json")
PY
