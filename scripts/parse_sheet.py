import csv, re, json, os

CSV_PATH = os.path.join(os.path.dirname(__file__), '..', 'data', 'sheet.csv')
OUT_PATH = os.path.join(os.path.dirname(__file__), '..', 'data', 'digimon.json')
ITEMS_PATH = os.path.join(os.path.dirname(__file__), '..', 'data', 'items.json')

# Items de captura (columna derecha) - valores fijos segun la hoja
items = [
    {"clase": "E", "valor": 10, "nombre": "E"},
    {"clase": "D", "valor": 20, "nombre": "D"},
    {"clase": "C", "valor": 40, "nombre": "C"},
    {"clase": "B", "valor": 80, "nombre": "B"},
    {"clase": "A", "valor": 160, "nombre": "A"},
]

entries = []
with open(CSV_PATH, newline='', encoding='utf-8') as f:
    reader = csv.reader(f)
    rows = list(reader)

# header row 0
header = rows[0]
# find index of 'Nivel'
idx_nivel = header.index('Nivel')
digimon_cols = ['Digimon 1','Digimon 2','Digimon 3','Digimon 4']
digimon_idx = [header.index(c) for c in digimon_cols]

for r in rows[1:]:
    if not r or len(r) <= idx_nivel:
        continue
    nivel_raw = r[idx_nivel].strip()
    if not nivel_raw:
        continue
    try:
        nivel = int(float(nivel_raw))
    except ValueError:
        continue
    for ci in digimon_idx:
        if ci >= len(r):
            continue
        cell = r[ci].strip()
        if not cell:
            continue
        # each line: "Name (N❤)" or "Name (N hearts)" etc
        for line in cell.splitlines():
            line = line.strip()
            if not line:
                continue
            m = re.search(r'^(.+?)\s*\((\d+)\s*🩷?\)?', line)
            if m:
                name = m.group(1).strip()
                per_heart = int(m.group(2))
            else:
                # fallback: maybe "Rookie" stage marker rows
                name = line
                per_heart = None
            # skip stage markers like Rookie/Champion without numbers
            if per_heart is None:
                continue
            entries.append({
                "nivel": nivel,
                "nombre": name,
                "felicidad_por_corazon": per_heart,
                "felicidad_total": per_heart * 3,
                "nivel_maximo": None,
            })

# dedup exact duplicates
seen = set()
uniq = []
for e in entries:
    key = (e['nivel'], e['nombre'], e['felicidad_por_corazon'])
    if key in seen:
        continue
    seen.add(key)
    uniq.append(e)

with open(OUT_PATH, 'w', encoding='utf-8') as f:
    json.dump(uniq, f, ensure_ascii=False, indent=2)
with open(ITEMS_PATH, 'w', encoding='utf-8') as f:
    json.dump(items, f, ensure_ascii=False, indent=2)

print("entries:", len(uniq))
print("items:", len(items))
print("niveles:", sorted(set(e['nivel'] for e in uniq)))
