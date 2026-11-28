# DW2O Captures

Web estática (GitHub Pages) para consultar la amistad necesaria para capturar Digimon en Digimon World 2 Online, por nivel de dominio. Incluye cálculo automático de la mejor combinación de items de captura (A–E) y un panel de administración (Supabase).

## Estructura

- `index.html`, `style.css`, `app.js` — sitio (sin build).
- `config.js` — URL y anon key de Supabase (rellenar).
- `supabase-schema.sql` — esquema + RLS.
- `supabase-seed.sql` — datos iniciales (72 entradas).
- `data/` — datos extraídos del Google Sheet.
- `scripts/` — utilidades de migración.

## Configuración

1. **Supabase**
   - Crear proyecto (gratis) y ejecutar `supabase-schema.sql` en el SQL Editor.
   - Ejecutar `supabase-seed.sql` para cargar datos iniciales.
   - Crear usuario admin en Authentication → Users (email: jordidan_4@hotmail.com).
   - Marcarlo como admin:
     ```sql
     insert into public.profiles (user_id, is_admin)
     values ('<UUID_DEL_USUARIO>', true)
     on conflict (user_id) do update set is_admin = true;
     ```
2. **Configurar `config.js`** con `SUPABASE_URL` y `SUPABASE_ANON_KEY`.
3. **GitHub Pages**
   - Subir el repo a GitHub (usuario `limonada43`, repo `DW2O-Captures`).
   - Settings → Pages → Source: GitHub Actions.
   - Añadir secrets del repo: `SUPABASE_URL`, `SUPABASE_ANON_KEY`.
4. **Mantener vivo Supabase**: el workflow `keepalive.yml` hace ping cada 5 días.

## Desarrollo local

Abrir `index.html` en el navegador (o servir con `python3 -m http.server`). Rellenar `config.js` con las claves reales.

## Algoritmo de mejor combinación

Minimiza el número de items (A=160, B=80, C=40, D=20, E=10) cuya suma ≥ amistad total (3 corazones). En empate, minimiza el sobrante. Si requiere más de 9 items, se marca como mala combinación.
