import json, os

DATA = os.path.join(os.path.dirname(__file__), '..', 'data', 'digimon_enriched.json')
ITEMS = os.path.join(os.path.dirname(__file__), '..', 'data', 'items.json')
OUT = os.path.join(os.path.dirname(__file__), '..', 'supabase-seed.sql')

entries = json.load(open(DATA, encoding='utf-8'))
items = json.load(open(ITEMS, encoding='utf-8'))

lines = []
lines.append("-- Seed data para DW2O Captures")
lines.append("")

# items
lines.append("-- Items de captura")
for it in items:
    lines.append(f"insert into public.items_captura (clase, valor, nombre) values ('{it['clase']}', {it['valor']}, '{it['nombre']}') on conflict (clase) do update set valor = excluded.valor, nombre = excluded.nombre;")
lines.append("")

# digimon (dedup by nivel+nombre+felicidad)
seen = set()
lines.append("-- Entradas de Digimon")
for e in entries:
    key = (e['nivel'], e['nombre'], e['felicidad_por_corazon'])
    if key in seen:
        continue
    seen.add(key)
    name = e['nombre'].replace("'", "''")
    nm = e.get('nivel_maximo')
    nm_sql = 'null' if nm is None else str(nm)
    lines.append(f"insert into public.digimon_entries (nivel, nombre, felicidad_por_corazon, nivel_maximo) values ({e['nivel']}, '{name}', {e['felicidad_por_corazon']}, {nm_sql});")

with open(OUT, 'w', encoding='utf-8') as f:
    f.write("\n".join(lines) + "\n")
print("wrote", OUT)
print("entries:", len(seen))
