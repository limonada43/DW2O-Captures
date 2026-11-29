import json, urllib.request, time

names = []
page = 0
while True:
    url = f"https://digi-api.com/api/v1/digimon?pageSize=50&page={page}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req) as r:
        d = json.load(r)
    content = d.get("content", [])
    if isinstance(content, dict):
        items = content.get("digimon", [])
    else:
        items = content if isinstance(content, list) else []
    for it in items:
        if isinstance(it, dict) and "name" in it:
            names.append(it["name"])
    pag = d.get("pageable", {})
    if page + 1 >= pag.get("totalPages", 1):
        break
    page += 1
    time.sleep(0.2)

names = sorted(set(names))
with open("data/digimon_names.json", "w", encoding="utf-8") as f:
    json.dump(names, f, ensure_ascii=False)
print("total:", len(names))
