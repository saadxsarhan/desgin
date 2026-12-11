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
python3 - <<'PY'
import json, hashlib
n = json.load(open('public/data/news.json'))
todo = {}
for v in n['symbols'].values():
    for it in v['items'][:6]:
        if not it.get('ar'):
            todo[hashlib.sha1(it['title'].encode()).hexdigest()[:10]] = it['title']
json.dump(todo, open('/tmp/news_todo.json', 'w'), ensure_ascii=False, indent=0)
print(f"{len(todo)} headlines need an Arabic title: /tmp/news_todo.json")
PY
