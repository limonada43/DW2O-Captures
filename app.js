import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabase = createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

// ---------- Mejor combinacion (min items, luego min sobrante) ----------
const ITEM_ORDER = [["A",160],["B",80],["C",40],["D",20],["E",10]];
function bestCombo(target) {
  if (!target || target <= 0) return null;
  const maxSum = target + 160;
  const INF = 1e9;
  const dp = new Array(maxSum+1).fill(INF);
  const parent = new Array(maxSum+1).fill(null);
  dp[0] = 0;
  for (let amt = 1; amt <= maxSum; amt++) {
    for (const [cls, val] of ITEM_ORDER) {
      if (amt >= val && dp[amt-val]+1 < dp[amt]) {
        dp[amt] = dp[amt-val]+1;
        parent[amt] = [cls, amt-val];
      }
    }
  }
  let bestAmt = null;
  for (let amt = target; amt <= maxSum; amt++) {
    if (dp[amt] < INF) {
      if (bestAmt === null || dp[amt] < dp[bestAmt] || (dp[amt] === dp[bestAmt] && amt < bestAmt)) {
        bestAmt = amt;
      }
    }
  }
  if (bestAmt === null) return null;
  const combo = {};
  let amt = bestAmt;
  while (amt > 0) {
    const [cls, prev] = parent[amt];
    combo[cls] = (combo[cls]||0) + 1;
    amt = prev;
  }
  const parts = ITEM_ORDER.map(([cls]) => combo[cls] ? `${combo[cls]}${cls}` : null).filter(Boolean);
  return { texto: parts.join(" + "), suma: bestAmt, sobrante: bestAmt-target, items: dp[bestAmt], mala: dp[bestAmt] > 9 };
}

// ---------- Sprites ----------
function canonicalName(name) {
  if (!name) return name;
  const lower = name.toLowerCase();
  const found = allNameCandidates.find(n => n.toLowerCase() === lower);
  return found || name;
}
function spriteUrl(e) {
  if (e && e.sprite_url) return e.sprite_url;
  const raw = (e && e.nombre) ? e.nombre : e;
  const nombre = canonicalName(raw);
  const gl = guideSpritesLower[nombre.toLowerCase()];
  if (gl) return gl;
  if (guideSprites && guideSprites[nombre]) return guideSprites[nombre];
  // DAPI: https://digi-api.com/images/digimon/w/{Nombre}.png
  return `https://digi-api.com/images/digimon/w/${encodeURIComponent(nombre)}.png`;
}

// ---------- Estado ----------
let allEntries = [];
let items = [];
let isAdmin = false;
let guideSprites = {};
let guideSpritesLower = {};
let allNameCandidates = [];
let digimonNames = [];

// Alias para nombres cuya capitalizacion difiere de la guia
const SPRITE_ALIASES = {
  "blackgatomon": "BlackGatomon",
  "mudfrigimon": "MudFrigimon",
  "morishellmon": "MoriShellmon",
};

function buildNameCandidates() {
  const set = new Set();
  Object.keys(guideSprites).forEach(n => set.add(n));
  allEntries.forEach(e => { if (e.nombre) set.add(e.nombre); });
  digimonNames.forEach(n => set.add(n));
  allNameCandidates = [...set].sort((a,b) => a.localeCompare(b));
}

async function loadGuideSprites() {
  try {
    const res = await fetch("data/sprites_guide.json");
    if (res.ok) {
      guideSprites = await res.json();
      for (const k of Object.keys(guideSprites)) guideSpritesLower[k.toLowerCase()] = guideSprites[k];
    }
  } catch (e) { /* ignore */ }
  try {
    const res2 = await fetch("data/digimon_names.json");
    if (res2.ok) digimonNames = await res2.json();
  } catch (e) { /* ignore */ }
  buildNameCandidates();
}

// ---------- Render items ----------
async function loadItems() {
  const { data, error } = await supabase.from("items_captura").select("*").order("clase", { ascending: false });
  if (error) { console.error(error); return; }
  items = data || [];
  const tbody = document.querySelector("#items-table tbody");
  tbody.innerHTML = items.map(it => `<tr><td>${it.clase}</td><td>${it.valor}</td></tr>`).join("");
  // admin edit
  const box = document.getElementById("items-edit");
  if (box) {
    box.innerHTML = items.map(it => `
      <div>
        <strong>${it.clase}</strong>
        <input type="number" data-clase="${it.clase}" value="${it.valor}" min="1" style="width:80px" />
        <button data-save="${it.clase}">Guardar</button>
      </div>`).join("");
    box.querySelectorAll("button[data-save]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const clase = btn.dataset.save;
        const input = box.querySelector(`input[data-clase="${clase}"]`);
        const val = parseInt(input.value, 10);
        const { error } = await supabase.from("items_captura").update({ valor: val }).eq("clase", clase);
        if (error) alert("Error: " + error.message); else { alert("Guardado"); loadItems(); loadEntries(); }
      });
    });
  }
}

// ---------- Render entries ----------
async function loadEntries() {
  const { data, error } = await supabase.from("digimon_entries").select("*").order("nivel").order("nombre");
  if (error) { console.error(error); return; }
  allEntries = data || [];
  buildNameCandidates();
  const ec = document.getElementById("entry-count");
  if (ec) ec.textContent = "Total de entradas: " + allEntries.length;
  renderResults();
  renderAdminEntries();
  populateLevelFilter();
}

function populateLevelFilter() {
  const sel = document.getElementById("level-filter");
  const levels = [...new Set(allEntries.map(e => e.nivel))].sort((a,b)=>a-b);
  const current = sel.value;
  sel.innerHTML = '<option value="">Todos</option>' + levels.map(l => `<option value="${l}">${l}</option>`).join("");
  sel.value = current;
}

// ---------- Estado de ordenacion y filtros de tabla ----------
let sortCol = null;
let sortDir = "asc";
let filters = {};
let pendingFilters = {};
let openFilterCol = null;

function colValue(e, key) {
  if (key === "nivel_maximo") return e.nivel_maximo == null ? null : e.nivel_maximo;
  return e[key];
}

function distinctValues(key) {
  const vals = new Set();
  allEntries.forEach(e => {
    const v = colValue(e, key);
    vals.add(v == null ? "—" : String(v));
  });
  return [...vals].sort((a, b) => {
    const na = Number(a), nb = Number(b);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });
}

function applyFiltersAndSort(list) {
  const q = document.getElementById("search").value.trim().toLowerCase();
  const lvl = document.getElementById("level-filter").value;
  let out = list;
  if (q) out = out.filter(e => e.nombre.toLowerCase().includes(q));
  if (lvl) out = out.filter(e => String(e.nivel) === lvl);
  for (const key of Object.keys(filters)) {
    const sel = filters[key];
    if (!sel) continue;
    out = out.filter(e => {
      const v = colValue(e, key);
      const str = v == null ? "—" : String(v);
      return sel.has(str);
    });
  }
  if (sortCol) {
    out = [...out].sort((a, b) => {
      const va = colValue(a, sortCol), vb = colValue(b, sortCol);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      let cmp;
      if (typeof va === "number" && typeof vb === "number") cmp = va - vb;
      else cmp = String(va).localeCompare(String(vb));
      return sortDir === "asc" ? cmp : -cmp;
    });
  }
  return out;
}

function toggleSort(col) {
  if (sortCol === col) sortDir = sortDir === "asc" ? "desc" : "asc";
  else { sortCol = col; sortDir = "asc"; }
  renderResults();
}

function toggleFilter(col) {
  if (openFilterCol === col) {
    openFilterCol = null;
    pendingFilters = {};
    renderResults();
    return;
  }
  openFilterCol = col;
  const cur = filters[col];
  const all = distinctValues(col);
  pendingFilters[col] = cur ? new Set(cur) : new Set(all);
  renderResults();
}

function applyFilter(col) {
  const sel = pendingFilters[col];
  const all = distinctValues(col);
  if (!sel || sel.size === all.length) filters[col] = null;
  else filters[col] = new Set(sel);
  openFilterCol = null;
  pendingFilters = {};
  renderResults();
}

function cancelFilter(col) {
  openFilterCol = null;
  pendingFilters = {};
  renderResults();
}

function loadStateFromUrl() {
  const p = new URLSearchParams(window.location.search);
  const q = p.get("q");
  if (q != null) document.getElementById("search").value = q;
  const lvl = p.get("level");
  if (lvl != null) document.getElementById("level-filter").value = lvl;
  const sort = p.get("sort");
  if (sort) { sortCol = sort; sortDir = p.get("dir") === "desc" ? "desc" : "asc"; }
  for (const key of ["nombre", "nivel", "felicidad_por_corazon", "felicidad_total", "nivel_maximo"]) {
    const v = p.get("f_" + key);
    if (v != null) {
      const vals = v.split(",").map(s => s.trim()).filter(Boolean);
      filters[key] = new Set(vals);
    }
  }
}

function syncUrl() {
  const p = new URLSearchParams();
  const q = document.getElementById("search").value.trim();
  if (q) p.set("q", q);
  const lvl = document.getElementById("level-filter").value;
  if (lvl) p.set("level", lvl);
  if (sortCol) {
    p.set("sort", sortCol);
    if (sortDir !== "asc") p.set("dir", "desc");
  }
  for (const key of Object.keys(filters)) {
    const sel = filters[key];
    if (sel && sel.size) {
      const all = distinctValues(key);
      if (sel.size !== all.length) p.set("f_" + key, [...sel].join(","));
    }
  }
  const newUrl = window.location.pathname + (p.toString() ? "?" + p.toString() : "");
  window.history.replaceState(null, "", newUrl);
}

function renderResults() {
  const filtered = applyFiltersAndSort(allEntries);
  const container = document.getElementById("results");
  if (filtered.length === 0) { container.innerHTML = "<p>Sin resultados.</p>"; return; }

  const filterableCols = ["nombre", "nivel", "felicidad_por_corazon", "felicidad_total", "nivel_maximo"];

  function headerCell(label, key, sortable) {
    if (!sortable && !filterableCols.includes(key)) {
      return `<th>${label}</th>`;
    }
    const sortIcon = sortCol === key ? (sortDir === "asc" ? " ▲" : " ▼") : "";
    const filterBtn = filterableCols.includes(key) ? `<button class="filter-btn" data-col="${key}">▾</button>` : "";
    let dropdown = "";
    if (filterableCols.includes(key) && openFilterCol === key) {
      const sel = pendingFilters[key] || new Set(distinctValues(key));
      const all = distinctValues(key);
      const checks = all.map(v => {
        const checked = sel.has(v) ? "checked" : "";
        return `<label><input type="checkbox" data-col="${key}" value="${v}" ${checked} /> ${v}</label>`;
      }).join("");
      dropdown = `
        <div class="filter-dropdown" data-col="${key}">
          <div class="fd-actions">
            <button data-selall="${key}">Todo</button>
            <button data-clear="${key}">Ninguno</button>
          </div>
          <div class="fd-list">${checks}</div>
          <div class="fd-actions">
            <button data-apply="${key}">Aplicar</button>
            <button data-cancel="${key}">Cancelar</button>
          </div>
        </div>`;
    }
    const sortAttr = sortable ? `data-sort="${key}"` : "";
    return `<th>
      <span class="th-label" ${sortAttr}>${label}${sortIcon}</span>
      ${filterBtn}
      ${dropdown}
    </th>`;
  }

  const rows = filtered.map(e => {
    const bc = bestCombo(e.felicidad_total);
    const comboHtml = bc ? `<span class="combo">${bc.texto}</span><br><small>suma ${bc.suma}, sobrante ${bc.sobrante}, items ${bc.items}${bc.mala ? ' <span class="bad">(mala)</span>' : ''}</small>` : "-";
    const nm = e.nivel_maximo == null ? "—" : e.nivel_maximo;
    const adminActions = isAdmin ? `<button data-edit="${e.id}">✏️</button> <button data-del="${e.id}" class="danger">🗑</button>` : "";
    return `<tr>
      <td><img class="sprite" src="${spriteUrl(e)}" alt="${e.nombre}" onerror="this.style.display='none'" /></td>
      <td>${e.nombre}</td>
      <td>${e.nivel}</td>
      <td>${e.felicidad_por_corazon}</td>
      <td>${e.felicidad_total}</td>
      <td>${comboHtml}</td>
      <td>${nm}</td>
      <td>${adminActions}</td>
    </tr>`;
  }).join("");

  container.innerHTML = `
    <table>
      <thead><tr>
        ${headerCell("", "sprite", false)}
        ${headerCell("Digimon", "nombre", true)}
        ${headerCell("Nivel", "nivel", true)}
        ${headerCell("Felicidad/corazón", "felicidad_por_corazon", true)}
        ${headerCell("Total (3 corazones)", "felicidad_total", true)}
        ${headerCell("Mejor combinación", "combo", false)}
        ${headerCell("Nivel máximo", "nivel_maximo", true)}
        ${headerCell("", "actions", false)}
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;

  // sort handlers
  container.querySelectorAll("span[data-sort]").forEach(el => {
    el.style.cursor = "pointer";
    el.addEventListener("click", () => toggleSort(el.dataset.sort));
  });
  // filter buttons
  container.querySelectorAll("button.filter-btn").forEach(btn => {
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      toggleFilter(btn.dataset.col);
    });
  });
  // filter dropdown checkboxes
  container.querySelectorAll(".filter-dropdown input[type=checkbox]").forEach(cb => {
    cb.addEventListener("change", () => {
      const col = cb.dataset.col;
      if (!pendingFilters[col]) pendingFilters[col] = new Set(distinctValues(col));
      if (cb.checked) pendingFilters[col].add(cb.value);
      else pendingFilters[col].delete(cb.value);
    });
  });
  container.querySelectorAll("button[data-selall]").forEach(btn => {
    btn.addEventListener("click", () => {
      const col = btn.dataset.selall;
      pendingFilters[col] = new Set(distinctValues(col));
      renderResults();
    });
  });
  container.querySelectorAll("button[data-clear]").forEach(btn => {
    btn.addEventListener("click", () => {
      const col = btn.dataset.clear;
      pendingFilters[col] = new Set();
      renderResults();
    });
  });
  container.querySelectorAll("button[data-apply]").forEach(btn => {
    btn.addEventListener("click", () => applyFilter(btn.dataset.apply));
  });
  container.querySelectorAll("button[data-cancel]").forEach(btn => {
    btn.addEventListener("click", () => cancelFilter(btn.dataset.cancel));
  });

  // admin action handlers
  container.querySelectorAll("button[data-edit]").forEach(btn => {
    btn.addEventListener("click", () => {
      const e = allEntries.find(x => x.id === btn.dataset.edit);
      if (!e) return;
      document.getElementById("entry-id").value = e.id;
      document.getElementById("entry-nivel").value = e.nivel;
      document.getElementById("entry-nombre").value = e.nombre;
      document.getElementById("entry-felicidad").value = e.felicidad_por_corazon;
      document.getElementById("entry-nivelmax").value = e.nivel_maximo ?? "";
      document.getElementById("entry-sprite").value = e.sprite_url ?? "";
      document.getElementById("entry-notas").value = e.notas ?? "";
      updateSpritePreview();
      window.scrollTo({top: document.getElementById("admin-section").offsetTop, behavior:"smooth"});
    });
  });
  container.querySelectorAll("button[data-del]").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!confirm("¿Borrar esta entrada?")) return;
      const { error } = await supabase.from("digimon_entries").delete().eq("id", btn.dataset.del);
      if (error) alert("Error: " + error.message); else loadEntries();
    });
  });
  syncUrl();
}

// ---------- Admin auth ----------
async function checkSession() {
  const { data } = await supabase.auth.getSession();
  const user = data?.session?.user;
  if (user) {
    // check admin
    const { data: prof } = await supabase.from("profiles").select("is_admin").eq("user_id", user.id).maybeSingle();
    isAdmin = !!prof?.is_admin;
    document.getElementById("auth-logged-out").style.display = "none";
    document.getElementById("auth-logged-in").style.display = "flex";
    document.getElementById("admin-user").textContent = user.email + (isAdmin ? " (admin)" : " (sin permisos)");
    document.getElementById("admin-panel").style.display = isAdmin ? "block" : "none";
  } else {
    isAdmin = false;
    document.getElementById("auth-logged-out").style.display = "flex";
    document.getElementById("auth-logged-in").style.display = "none";
    document.getElementById("admin-panel").style.display = "none";
  }
  renderResults();
}

document.getElementById("btn-login").addEventListener("click", async () => {
  const email = document.getElementById("admin-email").value.trim();
  const password = document.getElementById("admin-password").value;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) alert("Error login: " + error.message); else checkSession();
});
document.getElementById("btn-logout").addEventListener("click", async () => {
  await supabase.auth.signOut();
  checkSession();
});

// ---------- Entry form ----------
document.getElementById("entry-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const id = document.getElementById("entry-id").value;
  const nivel = parseInt(document.getElementById("entry-nivel").value, 10);
  const nombre = document.getElementById("entry-nombre").value.trim();
  const dup = allEntries.find(e => e.nivel === nivel && e.nombre.toLowerCase() === nombre.toLowerCase() && e.id !== id);
  if (dup) {
    alert("Ya existe un Digimon con ese nombre en el nivel " + nivel + ". No se permiten duplicados.");
    return;
  }
  const payload = {
    nivel: nivel,
    nombre: nombre,
    felicidad_por_corazon: parseInt(document.getElementById("entry-felicidad").value, 10),
    nivel_maximo: document.getElementById("entry-nivelmax").value ? parseInt(document.getElementById("entry-nivelmax").value, 10) : null,
    sprite_url: document.getElementById("entry-sprite").value.trim() || null,
    notas: document.getElementById("entry-notas").value.trim() || null,
  };
  let error;
  if (id) {
    ({ error } = await supabase.from("digimon_entries").update(payload).eq("id", id));
  } else {
    ({ error } = await supabase.from("digimon_entries").insert(payload));
  }
  if (error) alert("Error: " + error.message);
  else {
    document.getElementById("entry-form").reset();
    document.getElementById("entry-id").value = "";
    updateSpritePreview();
    loadEntries();
  }
});
document.getElementById("btn-cancel-edit").addEventListener("click", () => {
  document.getElementById("entry-form").reset();
  document.getElementById("entry-id").value = "";
  updateSpritePreview();
});

// ---------- Import CSV ----------
document.getElementById("btn-import").addEventListener("click", async () => {
  const text = document.getElementById("import-text").value.trim();
  if (!text) return;
  const lines = text.split(/\n/).map(l => l.trim()).filter(Boolean);
  const rows = [];
  for (const line of lines) {
    const parts = line.split(",").map(s => s.trim());
    if (parts.length < 3) continue;
    rows.push({
      nivel: parseInt(parts[0], 10),
      nombre: parts[1],
      felicidad_por_corazon: parseInt(parts[2], 10),
      nivel_maximo: parts[3] ? parseInt(parts[3], 10) : null,
      sprite_url: parts[4] || null,
    });
  }
  const { error } = await supabase.from("digimon_entries").insert(rows);
  const status = document.getElementById("import-status");
  if (error) status.textContent = "Error: " + error.message;
  else { status.textContent = `Importadas ${rows.length} filas.`; document.getElementById("import-text").value = ""; loadEntries(); }
});

// ---------- Import desde archivo ----------
document.getElementById("import-file").addEventListener("change", (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => { document.getElementById("import-text").value = reader.result; };
  reader.readAsText(file);
});

// ---------- Exportar CSV ----------
function csvEscape(v) {
  if (v == null) return "";
  const s = String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}
function downloadCsv(filename, rows) {
  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

document.getElementById("btn-export").addEventListener("click", async () => {
  const { data, error } = await supabase.from("digimon_entries").select("*").order("nivel").order("nombre");
  if (error) { alert("Error: " + error.message); return; }
  const lines = ["nivel,nombre,felicidad_por_corazon,nivel_maximo,sprite_url"];
  for (const e of data || []) {
    lines.push([e.nivel, e.nombre, e.felicidad_por_corazon, e.nivel_maximo, e.sprite_url].map(csvEscape).join(","));
  }
  downloadCsv("dw2o_digimon.csv", lines);
});

document.getElementById("btn-export-items").addEventListener("click", async () => {
  const { data, error } = await supabase.from("items_captura").select("*").order("clase", { ascending: false });
  if (error) { alert("Error: " + error.message); return; }
  const lines = ["clase,valor,nombre"];
  for (const it of data || []) {
    lines.push([it.clase, it.valor, it.nombre].map(csvEscape).join(","));
  }
  downloadCsv("dw2o_items.csv", lines);
});

// ---------- Sprite preview + sugerencias en admin ----------
function updateSpritePreview() {
  const name = document.getElementById("entry-nombre").value.trim();
  const urlField = document.getElementById("entry-sprite").value.trim();
  const img = document.getElementById("sprite-preview");
  if (!name && !urlField) { img.style.display = "none"; return; }
  img.style.display = "";
  img.src = urlField || spriteUrl({ nombre: name });
  img.onerror = () => { img.style.display = "none"; };
}

function showNameSuggestions() {
  const input = document.getElementById("entry-nombre");
  const box = document.getElementById("name-suggestions");
  const q = input.value.trim().toLowerCase();
  if (!q) { box.style.display = "none"; box.innerHTML = ""; return; }
  const matches = allNameCandidates.filter(n => n.toLowerCase().includes(q)).slice(0, 8);
  if (matches.length === 0) { box.style.display = "none"; box.innerHTML = ""; return; }
  box.innerHTML = matches.map(n => `
    <div data-name="${n}">
      <img src="${spriteUrl({ nombre: n })}" alt="" onerror="this.style.display='none'" />
      <span>${n}</span>
    </div>`).join("");
  box.style.display = "block";
  box.querySelectorAll("div[data-name]").forEach(div => {
    div.addEventListener("click", () => {
      input.value = div.dataset.name;
      box.style.display = "none";
      updateSpritePreview();
    });
  });
}

document.getElementById("entry-nombre").addEventListener("input", () => {
  updateSpritePreview();
  showNameSuggestions();
});
document.getElementById("entry-sprite").addEventListener("input", updateSpritePreview);

// Ocultar sugerencias al hacer clic fuera
document.addEventListener("click", (ev) => {
  const box = document.getElementById("name-suggestions");
  if (!ev.target.closest(".name-sug")) box.style.display = "none";
  if (!ev.target.closest("th") && openFilterCol) {
    // keep pending; close by cancelling
    cancelFilter(openFilterCol);
  }
});

// ---------- Panel admin: listado de entradas ----------
function renderAdminEntries() {
  const container = document.getElementById("admin-entries");
  if (!container) return;
  const q = (document.getElementById("admin-search").value || "").trim().toLowerCase();
  let list = [...allEntries].sort((a,b) => a.nivel - b.nivel || a.nombre.localeCompare(b.nombre));
  if (q) list = list.filter(e => e.nombre.toLowerCase().includes(q) || String(e.nivel).includes(q));
  if (list.length === 0) { container.innerHTML = "<p>Sin entradas.</p>"; return; }
  const rows = list.map(e => `
    <tr>
      <td>${e.nivel}</td>
      <td>${e.nombre}</td>
      <td>${e.felicidad_por_corazon}</td>
      <td>${e.nivel_maximo == null ? "—" : e.nivel_maximo}</td>
      <td>
        <button data-aedit="${e.id}">✏️</button>
        <button data-adel="${e.id}" class="danger">🗑</button>
      </td>
    </tr>`).join("");
  container.innerHTML = `
    <table style="font-size:13px">
      <thead><tr><th>Nivel</th><th>Digimon</th><th>Fel/cor</th><th>Niv.máx</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  container.querySelectorAll("button[data-aedit]").forEach(btn => {
    btn.addEventListener("click", () => {
      const e = allEntries.find(x => x.id === btn.dataset.aedit);
      if (!e) return;
      document.getElementById("entry-id").value = e.id;
      document.getElementById("entry-nivel").value = e.nivel;
      document.getElementById("entry-nombre").value = e.nombre;
      document.getElementById("entry-felicidad").value = e.felicidad_por_corazon;
      document.getElementById("entry-nivelmax").value = e.nivel_maximo ?? "";
      document.getElementById("entry-sprite").value = e.sprite_url ?? "";
      document.getElementById("entry-notas").value = e.notas ?? "";
      updateSpritePreview();
      window.scrollTo({top: document.getElementById("admin-section").offsetTop, behavior:"smooth"});
    });
  });
  container.querySelectorAll("button[data-adel]").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!confirm("¿Borrar esta entrada?")) return;
      const { error } = await supabase.from("digimon_entries").delete().eq("id", btn.dataset.adel);
      if (error) alert("Error: " + error.message); else loadEntries();
    });
  });
}

document.getElementById("admin-search").addEventListener("input", renderAdminEntries);

// ---------- Init ----------
document.getElementById("search").addEventListener("input", renderResults);
document.getElementById("level-filter").addEventListener("change", renderResults);
document.getElementById("btn-clear-filters").addEventListener("click", () => {
  document.getElementById("search").value = "";
  document.getElementById("level-filter").value = "";
  sortCol = null;
  sortDir = "asc";
  filters = {};
  pendingFilters = {};
  openFilterCol = null;
  renderResults();
});

loadGuideSprites().then(() => { loadItems(); loadEntries().then(() => { loadStateFromUrl(); renderResults(); checkSession(); }); });
supabase.auth.onAuthStateChange(() => checkSession());
