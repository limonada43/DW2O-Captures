import json, os

ITEMS = [("A",160),("B",80),("C",40),("D",20),("E",10)]

def best_combination(target):
    if target <= 0:
        return None
    maxsum = target + 160
    INF = 10**9
    dp = [INF]*(maxsum+1)
    parent = [None]*(maxsum+1)
    dp[0] = 0
    for amt in range(1, maxsum+1):
        for cls, val in ITEMS:
            if amt >= val and dp[amt-val]+1 < dp[amt]:
                dp[amt] = dp[amt-val]+1
                parent[amt] = (cls, amt-val)
    # choose min count, then min overkill
    best_amt = None
    for amt in range(target, maxsum+1):
        if dp[amt] < INF:
            if best_amt is None or dp[amt] < dp[best_amt] or (dp[amt]==dp[best_amt] and amt < best_amt):
                best_amt = amt
    if best_amt is None:
        return None
    # reconstruct
    combo = {}
    amt = best_amt
    while amt > 0:
        cls, prev = parent[amt]
        combo[cls] = combo.get(cls,0)+1
        amt = prev
    # format "2A + 1B"
    parts = []
    for cls,_ in ITEMS:
        if combo.get(cls):
            parts.append(f"{combo[cls]}{cls}")
    text = " + ".join(parts)
    return {"texto": text, "suma": best_amt, "sobrante": best_amt-target, "items": dp[best_amt], "mala": dp[best_amt] > 9}

if __name__ == "__main__":
    data = json.load(open(os.path.join(os.path.dirname(__file__),'..','data','digimon.json'),encoding='utf-8'))
    for e in data[:8]:
        bc = best_combination(e['felicidad_total'])
        print(e['nombre'], e['nivel'], e['felicidad_total'], "->", bc['texto'], f"(suma {bc['suma']}, sobrante {bc['sobrante']}, items {bc['items']})")
    # save enriched
    for e in data:
        bc = best_combination(e['felicidad_total'])
        e['mejor_combinacion'] = bc['texto']
        e['mejor_suma'] = bc['suma']
        e['mejor_sobrante'] = bc['sobrante']
        e['mejor_items'] = bc['items']
    json.dump(data, open(os.path.join(os.path.dirname(__file__),'..','data','digimon_enriched.json'),'w',encoding='utf-8'), ensure_ascii=False, indent=2)
    print("saved enriched")
