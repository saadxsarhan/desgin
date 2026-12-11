#!/usr/bin/env python3
"""Attach Arabic titles to public/data/news.json from id -> Arabic maps (id = first 10 hex of sha1 of the English title)."""
import hashlib, json, sys
path = sys.argv[1]; maps = sys.argv[2:]
ar = {}
for m in maps:
    try:
        ar.update(json.load(open(m)))
    except Exception as e:
        print("skip", m, e, file=sys.stderr)
n = json.load(open(path))
hit = miss = 0
for v in n["symbols"].values():
    for it in v["items"]:
        h = hashlib.sha1(it["title"].encode()).hexdigest()[:10]
        t = ar.get(h)
        if isinstance(t, str) and t.strip():
            it["ar"] = t.strip(); hit += 1
        else:
            it.pop("ar", None); miss += 1
json.dump(n, open(path, "w"), separators=(",", ":"), ensure_ascii=False)
print(f"arabic titles: {hit} attached, {miss} without", file=sys.stderr)
