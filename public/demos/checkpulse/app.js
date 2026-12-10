// ============================================================================
//  app.js — BCPRC (browser): halaman tabel MP BOM / Dev BOM + modal Data Sync.
//
//  ======================= PEROMBAKAN BESAR ===================================
//  - Kolom TEAM sekarang 1 tingkat, dibangun dari daftar team yang ditemukan
//    otomatis dari NPDM Lifecycle (routeInstructions). Setiap team punya
//    "key" (identitas asli, tidak berubah) dan "label" (nama tampilan, bisa
//    di-rename admin lewat menu Teams). Header tabel & kartu Dashboard selalu
//    memakai label terbaru.
//  - Tab 4 opsi (B2B HQ / B2C HQ / B2B RC / B2C RC) langsung memakai nilai
//    scope dari Business Mapping (dropdown per Change Creator) — bukan lagi
//    gabungan dua sumber terpisah.
//  - Data Sync sekarang OTOMATIS lanjut ke Team/Status Sync (dari Lifecycle)
//    begitu daftar model selesai ditarik — tanpa klik tambahan. Tombol
//    terpisah "Update Sync" tetap ada untuk menyegarkan status kapan saja
//    tanpa menarik ulang daftar model.
// ============================================================================

const $ = (s, r = document) => r.querySelector(s);
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const BLANK = "__BLANK__";

const SCOPE_TABS = [
  { v: "B2B_HQ", t: "B2B HQ" },
  { v: "B2C_HQ", t: "B2C HQ" },
  { v: "B2B_RC", t: "B2B RC" },
  { v: "B2C_RC", t: "B2C RC" },
];
const DEFAULT_SCOPE = "B2C_RC";

const state = {
  page: "mp",
  scope: DEFAULT_SCOPE,
  n: 1, pages: 1, size: 50,
  sortBy: "due_date_bom", sortDir: "desc",
  f: {},
  teams: [],          // [{key,label,color,sort_order}] — sumber kolom tabel
  syncTimer: null,
  lcTimer: null,
};

const BASE_COLS = [
  { key: "suffix",   label: "Model Suffix",     ctrl: "search",   dbKey: "model_suffix",     ph: "Search model... (min. 2 chars)" },
  { key: "changeNo", label: "Change No",        ctrl: "search",   dbKey: "change_no",        ph: "Search change no... (min. 2 chars)" },
  { key: "myear", label: "Year", ctrl: "multi", dbKey: "model_year" },   /* RCX3-a1 */
  { key: "state",    label: "Change State",     ctrl: "multi",    dbKey: "change_state" },
  { key: "release",  label: "Release Date BOM", ctrl: "datetree", dbKey: "release_date_bom" },
  { key: "due",      label: "Due Date BOM",     ctrl: "datetree", dbKey: "due_date_bom" },
];

function allCols() {
  return BASE_COLS.concat(
    state.teams.map((t, i) => ({ key: "fTeam" + i, label: t.label, ctrl: "team", teamKey: t.key, color: t.color }))
  );
}

const IC_SEARCH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg>`;
const IC_FUNNEL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 5h18l-7 8v5l-4 2v-7z"/></svg>`;
const IC_CAL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>`;
const IC_DL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></svg>`;

function escHtml(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function escAttr(s) { return String(s ?? "").replace(/"/g, "&quot;"); }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
const scopeLabel = () => (SCOPE_TABS.find((x) => x.v === state.scope) || SCOPE_TABS[3]).t;

// ---------------- tab scope ----------------
function mountScopeTabs() {
  if ($("#scopeTabs")) return;
  const head = $("#theadRow");
  if (!head) return;
  const table = head.closest("table");
  const holder = (table && table.parentElement) || null;
  if (!holder || !holder.parentElement) return;

  const bar = document.createElement("div");
  bar.className = "scope-tabbar";
  bar.style.cssText = "display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 10px";
  bar.innerHTML = `
    <div class="seg seg-light" id="scopeTabs">
      ${SCOPE_TABS.map((o) => `<button data-v="${o.v}" class="${state.scope === o.v ? "on" : ""}">${o.t}</button>`).join("")}
    </div>
    <span id="scopeHint" style="font-size:12px;color:var(--text-mute)"></span>`;
  holder.parentElement.insertBefore(bar, holder);

  bar.querySelectorAll("#scopeTabs button").forEach((b) =>
    b.addEventListener("click", () => {
      if (state.scope === b.dataset.v) return;
      state.scope = b.dataset.v;
      bar.querySelectorAll("#scopeTabs button").forEach((x) => x.classList.toggle("on", x === b));
      state.n = 1;
      buildHeader();
      load();
    })
  );
  updateScopeHint();
}
function updateScopeHint() {
  const el = $("#scopeHint");
  if (el) el.textContent = `Showing ${scopeLabel()} only`;
}

// ---------------- header ----------------
function buildHeader() {
  const tr = $("#theadRow");
  if (!tr) return;
  tr.innerHTML = allCols().map((col) => {
    const sorted = col.dbKey && state.sortBy === col.dbKey;
    const glyph = sorted ? (state.sortDir === "asc" ? "&#9650;" : "&#9660;") : "&#8597;";
    const active = isColFiltered(col);
    let icon = "";
    if (col.ctrl === "search") icon = `<span class="th-ic ${active ? "active" : ""}">${IC_SEARCH}</span>`;
    else if (col.ctrl === "multi" || col.ctrl === "team") icon = `<span class="th-ic ${active ? "active" : ""}">${IC_FUNNEL}</span>`;
    else if (col.ctrl === "datetree") icon = `<span class="th-ic ${active ? "active" : ""}">${IC_CAL}</span>`;
    const sortEl = col.dbKey ? `<span class="th-sort ${sorted ? "on" : ""}" data-sort>${glyph}</span>` : "";
    const dot = col.ctrl === "team" ? `<i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${col.color};margin-right:2px"></i>` : "";
    return `<th data-col="${col.key}" title="${col.ctrl === "team" ? escAttr(col.teamKey) : ""}"><span class="th-in">${dot}<span class="th-label">${escHtml(col.label)}</span>${sortEl}${icon}</span></th>`;
  }).join("");

  [...tr.querySelectorAll("th")].forEach((th) => {
    const col = allCols().find((c) => c.key === th.dataset.col);
    if (!col) return;
    if (col.dbKey) {
      const lab = th.querySelector(".th-label");
      if (lab) lab.addEventListener("click", () => toggleSort(col));
      const si = th.querySelector("[data-sort]");
      if (si) si.addEventListener("click", (e) => { e.stopPropagation(); toggleSort(col); });
    }
    const ic = th.querySelector(".th-ic");
    if (ic) ic.addEventListener("click", (e) => { e.stopPropagation(); openColPop(ic, col); });
  });
}
function isColFiltered(col) {
  if (col.ctrl === "search") return !!state.f["f" + cap(col.key)];
  if (col.ctrl === "multi") return !!state.f["f" + cap(col.key)];
  if (col.ctrl === "datetree") {
    const pre = col.key === "release" ? "fRelease" : "fDue";
    return !!(state.f[pre + "Days"] || state.f[pre + "Delayed"]);
  }
  if (col.ctrl === "team") return !!(state.f[col.key] || (state.f[col.key + "Status"] && state.f[col.key + "Status"] !== "all"));
  return false;
}
function toggleSort(col) {
  if (state.sortBy === col.dbKey) state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
  else { state.sortBy = col.dbKey; state.sortDir = "asc"; }
  state.n = 1; buildHeader(); load();
}

// ---------------- popover ----------------
const popEl = () => $("#pop");
function closePop() { popEl().classList.remove("show"); popEl().innerHTML = ""; }
document.addEventListener("click", (e) => {
  if (popEl().classList.contains("show") && !popEl().contains(e.target) && !e.target.closest(".th-ic")) closePop();
});
function placePop(iconEl) {
  const p = popEl();
  p.classList.add("show");
  const r = iconEl.getBoundingClientRect();
  p.style.visibility = "hidden";
  requestAnimationFrame(() => {
    let left = r.left + window.scrollX;
    const pw = p.offsetWidth;
    if (left + pw > window.scrollX + window.innerWidth - 12) left = window.scrollX + window.innerWidth - pw - 12;
    p.style.left = Math.max(10, left) + "px";
    p.style.top = r.bottom + window.scrollY + 7 + "px";
    p.style.visibility = "visible";
  });
}
async function openColPop(iconEl, col) {
  closePop();
  if (col.ctrl === "search") return openSearchPop(iconEl, col);
  if (col.ctrl === "multi") return openMultiPop(iconEl, col);
  if (col.ctrl === "datetree") return openDateTreePop(iconEl, col);
  if (col.ctrl === "team") return openTeamPop(iconEl, col);
}
function openSearchPop(iconEl, col) {
  const key = "f" + cap(col.key);
  popEl().innerHTML = `
    <input type="text" id="popIn" placeholder="${escAttr(col.ph)}" value="${escAttr(state.f[key] || "")}"/>
    <div class="hint">Wildcard: * (any), _ (one char)</div>
    <div class="foot"><button class="clr" id="popClr">Clear</button></div>`;
  placePop(iconEl);
  const inp = $("#popIn"); inp.focus();
  let t;
  inp.addEventListener("input", () => {
    clearTimeout(t);
    const v = inp.value.trim();
    t = setTimeout(() => {
      if (v.length === 0 || v.length >= 2 || /[*_]/.test(v)) { state.f[key] = v; state.n = 1; buildHeader(); load(); }
    }, 300);
  });
  $("#popClr").addEventListener("click", () => { delete state.f[key]; state.n = 1; closePop(); buildHeader(); load(); });
}
async function openMultiPop(iconEl, col) {
  const key = "f" + cap(col.key);
  const p = new URLSearchParams({ pageType: state.page, facetFor: col.key, fScope: state.scope, ...cleanFilters() });
  const d = await fetch("api/facets?" + p).then((r) => r.json());
  const sel = new Set((state.f[key] || "").split(",").filter(Boolean));
  popEl().innerHTML = `
    <div class="lbl">${escHtml(col.label)}</div>
    <div class="list">${(d.values || []).map((v) => `<label class="opt"><input type="checkbox" value="${escAttr(v)}" ${sel.has(v) ? "checked" : ""}/> ${escHtml(v)}</label>`).join("") || '<div class="hint">No values</div>'}</div>
    <div class="foot"><button class="clr" id="popClr">Clear</button><button class="apply" id="popApply">Apply</button></div>`;
  placePop(iconEl);
  $("#popApply").addEventListener("click", () => {
    const picked = [...popEl().querySelectorAll("input:checked")].map((i) => i.value);
    if (picked.length) state.f[key] = picked.join(","); else delete state.f[key];
    state.n = 1; closePop(); buildHeader(); load();
  });
  $("#popClr").addEventListener("click", () => { delete state.f[key]; state.n = 1; closePop(); buildHeader(); load(); });
}
async function openTeamPop(iconEl, col) {
  const p = new URLSearchParams({ pageType: state.page, facetFor: col.key, fScope: state.scope, ...cleanFilters() });
  const d = await fetch("api/facets?" + p).then((r) => r.json());
  const selNames = new Set((state.f[col.key] || "").split(",").filter(Boolean));
  const st = state.f[col.key + "Status"] || "all";
  popEl().innerHTML = `
    <div class="lbl">Status</div>
    <div class="radio-row">
      ${["all", "complete", "working", "delayed"].map((v) => `<label><input type="radio" name="st" value="${v}" ${st === v ? "checked" : ""}/> ${cap(v)}</label>`).join("")}
    </div>
    <div class="lbl">PIC — ${escHtml(col.label)}</div>
    <div class="list">${(d.values || []).map((v) => `<label class="opt"><input type="checkbox" value="${escAttr(v)}" ${selNames.has(v) ? "checked" : ""}/> ${escHtml(v)}</label>`).join("") || '<div class="hint">No PIC on this team</div>'}</div>
    <div class="foot"><button class="clr" id="popClr">Clear</button><button class="apply" id="popApply">Apply</button></div>`;
  placePop(iconEl);
  $("#popApply").addEventListener("click", () => {
    const picked = [...popEl().querySelectorAll(".list input:checked")].map((i) => i.value);
    const s = popEl().querySelector('input[name="st"]:checked').value;
    if (picked.length) state.f[col.key] = picked.join(","); else delete state.f[col.key];
    if (s !== "all") state.f[col.key + "Status"] = s; else delete state.f[col.key + "Status"];
    state.n = 1; closePop(); buildHeader(); load();
  });
  $("#popClr").addEventListener("click", () => {
    delete state.f[col.key]; delete state.f[col.key + "Status"];
    state.n = 1; closePop(); buildHeader(); load();
  });
}

// ---- Excel-style date tree ----
function buildDateTree(values) {
  const years = new Map();
  for (const iso of values) {
    const [y, m] = iso.split("-");
    if (!years.has(y)) years.set(y, new Map());
    if (!years.get(y).has(m)) years.get(y).set(m, []);
    years.get(y).get(m).push(iso);
  }
  return [...years.keys()].sort().map((y) => ({
    year: y,
    months: [...years.get(y).keys()].sort().map((m) => ({
      month: m, monthName: MONTHS[parseInt(m, 10) - 1] || m, days: years.get(y).get(m).sort(),
    })),
  }));
}
async function openDateTreePop(iconEl, col) {
  const pre = col.key === "release" ? "fRelease" : "fDue";
  const p = new URLSearchParams({ pageType: state.page, facetFor: col.key, fScope: state.scope, ...cleanFilters() });
  const d = await fetch("api/facets?" + p).then((r) => r.json());
  const values = d.values || [];
  const hasBlank = !!d.hasBlank;
  const tree = buildDateTree(values);

  let selected;
  if (state.f[pre + "Days"]) selected = new Set(String(state.f[pre + "Days"]).split(",").filter(Boolean));
  else { selected = new Set(values); if (hasBlank) selected.add(BLANK); }

  let html = `<input type="text" id="dtSearch" placeholder="Search date..."/>
    <div class="dt-bulk"><button type="button" class="dt-mini" id="dtExp">Expand all</button><button type="button" class="dt-mini" id="dtCol">Collapse all</button></div>
    <div class="tree-wrap">
    <div class="tree-node tree-root"><input type="checkbox" id="dtAll"/> <label for="dtAll">(Select All)</label></div>`;
  for (const y of tree) {
    const yk = y.months.flatMap((m) => m.days);
    html += `<div class="tree-branch" data-year="${y.year}">
      <div class="tree-node"><button type="button" class="tn-toggle" data-tg="y-${y.year}">+</button>
      <input type="checkbox" class="dt-year" data-year="${y.year}" ${yk.every((k) => selected.has(k)) && yk.length ? "checked" : ""}/>
      <label>${y.year}</label></div>
      <div class="tree-children" data-yc="${y.year}" style="display:none">`;
    for (const m of y.months) {
      html += `<div class="tree-branch" data-year="${y.year}" data-month="${m.month}">
        <div class="tree-node"><button type="button" class="tn-toggle" data-tg="m-${y.year}-${m.month}">+</button>
        <input type="checkbox" class="dt-month" data-year="${y.year}" data-month="${m.month}" ${m.days.every((k) => selected.has(k)) && m.days.length ? "checked" : ""}/>
        <label>${m.monthName}</label></div>
        <div class="tree-children" data-mc="${y.year}-${m.month}" style="display:none">`;
      for (const iso of m.days) {
        html += `<div class="tree-node tree-day"><input type="checkbox" class="dt-day" data-iso="${iso}" ${selected.has(iso) ? "checked" : ""}/><label>${iso.split("-")[2]}</label></div>`;
      }
      html += `</div></div>`;
    }
    html += `</div></div>`;
  }
  if (hasBlank) html += `<div class="tree-node"><input type="checkbox" class="dt-blank" ${selected.has(BLANK) ? "checked" : ""}/><label>(Blanks)</label></div>`;
  html += `</div>
    <label class="delayed-row"><input type="checkbox" id="dtDelayed"/> Delayed only (past due &amp; someone not finished)</label>
    <div class="foot"><button class="clr" id="popClr">Clear</button><button class="apply" id="popApply">Apply</button></div>`;

  popEl().innerHTML = html;
  $("#dtDelayed").checked = state.f[pre + "Delayed"] === "1";
  placePop(iconEl);

  const allLeaf = () => { const k = values.slice(); if (hasBlank) k.push(BLANK); return k; };
  const yearKeys = (y) => { const n = tree.find((x) => x.year === y); return n ? n.months.flatMap((m) => m.days) : []; };
  const monthKeys = (y, m) => { const n = tree.find((x) => x.year === y); const mm = n && n.months.find((z) => z.month === m); return mm ? mm.days : []; };
  function refresh() {
    popEl().querySelectorAll(".dt-year").forEach((cb) => {
      const k = yearKeys(cb.dataset.year), n = k.filter((x) => selected.has(x)).length;
      cb.checked = n === k.length && k.length > 0; cb.indeterminate = n > 0 && n < k.length;
    });
    popEl().querySelectorAll(".dt-month").forEach((cb) => {
      const k = monthKeys(cb.dataset.year, cb.dataset.month), n = k.filter((x) => selected.has(x)).length;
      cb.checked = n === k.length && k.length > 0; cb.indeterminate = n > 0 && n < k.length;
    });
    const a = allLeaf(), na = a.filter((x) => selected.has(x)).length, ac = $("#dtAll");
    if (ac) { ac.checked = na === a.length && a.length > 0; ac.indeterminate = na > 0 && na < a.length; }
  }
  refresh();
  const setOpen = (el, open) => { if (el) el.style.display = open ? "" : "none"; };
  popEl().querySelectorAll(".tn-toggle").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.tg;
    const t = k.startsWith("y-") ? popEl().querySelector(`[data-yc="${k.slice(2)}"]`) : popEl().querySelector(`[data-mc="${k.slice(2)}"]`);
    if (!t) return;
    const open = t.style.display === "none";
    setOpen(t, open); b.innerHTML = open ? "&minus;" : "+";
  }));
  $("#dtExp").addEventListener("click", () => {
    popEl().querySelectorAll(".tree-children").forEach((c) => setOpen(c, true));
    popEl().querySelectorAll(".tn-toggle").forEach((b) => (b.innerHTML = "&minus;"));
  });
  $("#dtCol").addEventListener("click", () => {
    popEl().querySelectorAll(".tree-children").forEach((c) => setOpen(c, false));
    popEl().querySelectorAll(".tn-toggle").forEach((b) => (b.innerHTML = "+"));
  });
  $("#dtSearch").addEventListener("input", (e) => {
    const term = e.target.value.trim().toLowerCase();
    popEl().querySelectorAll(".tree-day").forEach((row) => {
      const iso = row.querySelector(".dt-day").dataset.iso.toLowerCase();
      row.style.display = !term || iso.includes(term) ? "" : "none";
    });
    popEl().querySelectorAll(".tree-children").forEach((c) => setOpen(c, !!term));
    popEl().querySelectorAll(".tn-toggle").forEach((b) => (b.innerHTML = term ? "&minus;" : "+"));
  });
  popEl().querySelectorAll(".dt-day").forEach((cb) => cb.addEventListener("change", () => {
    if (cb.checked) selected.add(cb.dataset.iso); else selected.delete(cb.dataset.iso);
    refresh();
  }));
  popEl().querySelectorAll(".dt-month").forEach((cb) => cb.addEventListener("change", () => {
    const k = monthKeys(cb.dataset.year, cb.dataset.month);
    k.forEach((x) => (cb.checked ? selected.add(x) : selected.delete(x)));
    popEl().querySelectorAll(".dt-day").forEach((d2) => { if (k.includes(d2.dataset.iso)) d2.checked = cb.checked; });
    refresh();
  }));
  popEl().querySelectorAll(".dt-year").forEach((cb) => cb.addEventListener("change", () => {
    const k = yearKeys(cb.dataset.year);
    k.forEach((x) => (cb.checked ? selected.add(x) : selected.delete(x)));
    popEl().querySelectorAll(".dt-day").forEach((d2) => { if (k.includes(d2.dataset.iso)) d2.checked = cb.checked; });
    popEl().querySelectorAll(".dt-month").forEach((m2) => { if (m2.dataset.year === cb.dataset.year) m2.checked = cb.checked; });
    refresh();
  }));
  const blank = popEl().querySelector(".dt-blank");
  if (blank) blank.addEventListener("change", () => { if (blank.checked) selected.add(BLANK); else selected.delete(BLANK); refresh(); });
  $("#dtAll").addEventListener("change", (e) => {
    const on = e.target.checked;
    allLeaf().forEach((x) => (on ? selected.add(x) : selected.delete(x)));
    popEl().querySelectorAll(".dt-day,.dt-month,.dt-year").forEach((c) => (c.checked = on));
    if (blank) blank.checked = on;
    refresh();
  });
  $("#popApply").addEventListener("click", () => {
    if (selected.size >= allLeaf().length) delete state.f[pre + "Days"];
    else state.f[pre + "Days"] = [...selected].join(",");
    if ($("#dtDelayed").checked) state.f[pre + "Delayed"] = "1"; else delete state.f[pre + "Delayed"];
    state.n = 1; closePop(); buildHeader(); load();
  });
  $("#popClr").addEventListener("click", () => {
    delete state.f[pre + "Days"]; delete state.f[pre + "Delayed"];
    state.n = 1; closePop(); buildHeader(); load();
  });
}

function cleanFilters() {
  const out = {};
  for (const [k, v] of Object.entries(state.f)) if (v) out[k] = v;
  const s = $("#search");
  if (s && s.value) out.gsearch = s.value;
  return out;
}
function params() {
  return new URLSearchParams({
    pageType: state.page, page: state.n, pageSize: state.size,
    sortBy: state.sortBy, sortDir: state.sortDir,
    fScope: state.scope,
    ...cleanFilters(),
  });
}

// ---------------- render ----------------
function dt2(v) {
  if (!v) return '<span class="empty-cell">-</span>';
  const d = new Date(v);
  return `<div class="dt-stack"><span class="d1">${d.toLocaleDateString("en-CA")}</span><span class="d2">${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span></div>`;
}
function teamCell(row, col, delayed) {
  const items = (row.assignments || []).filter((a) => a.teamKey === col.teamKey);
  if (!items.length) return '<span class="empty-cell">-</span>';
  return `<div class="names">${items.map((a) => {
    const cls = a.completed ? "done" : (delayed ? "late" : "pending");
    const title = `${a.fullName || a.name} — ${a.completed ? "Complete" : (delayed ? "Delayed" : "Working")}`;
    return `<span class="pic-badge ${cls}" title="${escAttr(title)}"><i class="dot" style="background:${col.color || "#94a3b8"}"></i>${escHtml(a.name)}</span>`;
  }).join("")}</div>`;
}
function renderRows(rows) {
  const teamCols = allCols().filter((c) => c.ctrl === "team");
  $("#body").innerHTML = rows.length
    ? rows.map((r) => `<tr>
        <td class="col-model">${escHtml(r.model_suffix)}</td>
        <td class="col-nowrap">${escHtml(r.change_no || "-")}</td>
          <td class="col-nowrap">${escHtml(r.model_year || "-")}</td>${/* RCX3-a2 */""}
        <td><span class="state-chip">${escHtml(r.change_state || "-")}</span></td>
        <td>${dt2(r.release_date_bom)}</td>
        <td class="col-nowrap ${r.delayed ? "due-late" : ""}">${r.due_date_bom ? new Date(r.due_date_bom).toLocaleDateString("en-CA") : "-"}</td>
        ${teamCols.map((c) => `<td data-x3-obid="${escAttr(r.npdm_obid)}" data-x3-team="${escAttr(c.teamKey)}">${teamCell(r, c, r.delayed)}</td>${/* RCX3-a3 */""}`).join("")}
      </tr>`).join("")
    : `<tr><td colspan="${BASE_COLS.length + teamCols.length}" style="text-align:center;color:var(--text-mute);padding:40px">
         No data for <b>${escHtml(scopeLabel())}</b>.<br/>
         Run <b>Data Sync</b> (it auto-continues into Team/Status Sync), and make sure every Change Creator is mapped in <b>Business Mapping</b>.
       </td></tr>`;
}
async function load() {
  const d = await fetch("api/dashboard?" + params()).then((r) => r.json());
  if (!d.ok) return alert(d.error);
  state.pages = d.pages;
  $("#last").textContent = d.last ? new Date(d.last.finished_at).toLocaleString("en-GB") + " · " + d.last.mode : "-";
  renderRows(d.rows);
  updateScopeHint();
  $("#rowsShown").textContent = d.rows.length;
  $("#recordsInfo").textContent = d.total ? `${(d.page - 1) * state.size + 1} - ${(d.page - 1) * state.size + d.rows.length} of ${d.total} records` : "0 records";
  $("#pageInfo").textContent = `Page ${d.page} of ${d.pages}`;
  $("#prev").disabled = d.page <= 1;
  $("#next").disabled = d.page >= d.pages;
}
async function loadTeams() {
  try {
    const d = await fetch("api/teams").then((r) => r.json());
    if (d.ok && Array.isArray(d.teams)) state.teams = d.teams;
  } catch (e) {}
}
window.__bcprcReloadTeams = async function () { await loadTeams(); buildHeader(); load(); };

window.__bcprcSetPage = function (page) {
  if (page !== "mp" && page !== "development") return;
  if (state.page === page) return;
  state.page = page; state.n = 1; state.f = {};
  const s = $("#search"); if (s) s.value = "";
  $("#title").textContent = page === "mp" ? "MP BOM" : "Dev BOM";
  $("#siteText").textContent = page === "mp" ? "KR Site BOM" : "RC Site BOM · CX";
  buildHeader(); load();
};
window.__bcprcWorkInit = async function () {
  await loadTeams();
  mountScopeTabs();
  buildHeader(); load();
};

// ---------------- toolbar ----------------
let searchTimer;
$("#search").addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { state.n = 1; load(); }, 300); });
$("#clearSearch").addEventListener("click", () => { $("#search").value = ""; state.n = 1; load(); });
$("#clearAll").addEventListener("click", () => {
  $("#search").value = ""; state.f = {}; state.n = 1;
  state.sortBy = "due_date_bom"; state.sortDir = "desc";
  buildHeader(); load();
});
$("#size").addEventListener("change", (e) => { state.size = +e.target.value; state.n = 1; load(); });
$("#prev").addEventListener("click", () => { if (state.n > 1) { state.n--; load(); } });
$("#next").addEventListener("click", () => { if (state.n < state.pages) { state.n++; load(); } });
$("#exportBtn").addEventListener("click", () => { window.location = "api/export?" + params(); });

function openDlg(html, wide) {
  const dlg = $("#dlg");
  $("#dlgBody").innerHTML = html;
  dlg.classList.toggle("wide", !!wide);
  dlg.style.left = ""; dlg.style.top = ""; dlg.style.margin = ""; dlg.style.transform = "";
  dlg.showModal();
}
window.__bcprcOpenDlg = openDlg;
window.__bcprcCloseDlg = () => $("#dlg").close();
window.__bcprcIcons = { download: IC_DL };
$("#dlgClose").addEventListener("click", () => $("#dlg").close());
$("#dlg").addEventListener("click", (e) => { if (e.target.id === "dlg") $("#dlg").close(); });
(function enableDrag() {
  const dlg = $("#dlg"), h = $("#dlgDrag");
  if (!dlg || !h) return;
  let on = false, sx = 0, sy = 0, sl = 0, st = 0;
  h.addEventListener("mousedown", (e) => {
    on = true;
    const r = dlg.getBoundingClientRect();
    dlg.style.margin = "0"; dlg.style.transform = "none";
    dlg.style.left = r.left + "px"; dlg.style.top = r.top + "px";
    sx = e.clientX; sy = e.clientY; sl = r.left; st = r.top;
    document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
    e.preventDefault();
  });
  function mv(e) {
    if (!on) return;
    let nl = sl + (e.clientX - sx), nt = st + (e.clientY - sy);
    nl = Math.max(-dlg.offsetWidth + 140, Math.min(window.innerWidth - 140, nl));
    nt = Math.max(0, Math.min(window.innerHeight - 50, nt));
    dlg.style.left = nl + "px"; dlg.style.top = nt + "px";
  }
  function up() { on = false; document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); }
})();

// ---------------- DATA SYNC (model, lalu OTOMATIS lanjut Team/Status) ------
async function browserToken() {
  const r = await fetch("https://internal.example.local/api/foundation/user/login/sso?ssoRedirect=none", {
    method: "POST", credentials: "include",
    headers: { "Content-Type": "application/json", BusinessUnit: "HE" },
    body: JSON.stringify({ omfAuthenticationVO: { expiredHoursAfter: 18 } }),
  });
  let j = {}; try { j = await r.json(); } catch (_) {}
  const t = r.headers.get("authorization") || j?.data?.omfAuthenticationVO?.token || j?.data?.token || j?.token || "";
  return String(t).replace(/^Bearer\s+/i, "");
}
const MODE_LABEL = { all: "Sync All", update: "Update Model List", new: "Sync New" };

$("#syncBtn").addEventListener("click", async () => {
  const pg = state.page === "development" ? "Dev BOM · RC Site" : "MP BOM · KR Site";
  openDlg(`
    <div class="dlg-title">Data Synchronization</div>
    <div class="dlg-sub">Target: <b>${pg}</b> &mdash; uses your NPDM SSO session automatically, no manual token needed.</div>

    <div class="sync-block">
      <div class="sync-block-title">Step 1 &middot; Model list &mdash; requires a date range</div>
      <div class="sync-grid">
        <div><label>Due Date BOM — From</label><input id="sFrom" type="date"/></div>
        <div><label>Due Date BOM — To</label><input id="sTo" type="date"/></div>
      </div>
      <div class="sync-actions">
        <button class="btn-all" id="goAll">Sync All &middot; Include Models</button>
        <button class="btn-update" id="goUpdate">Update Model List</button>
      </div>
      <div class="sync-note">
        <b>Sync All</b> pulls the selected range and <u>resets</u> it: models inside this range that no longer exist in NPDM are removed.<br/>
        <b>Update Model List</b> only adds new models and updates existing ones &mdash; <u>nothing is ever deleted</u>.<br/>
        Either one <b>automatically continues</b> into Step 2 below once the model list is done — no extra click needed.
      </div>
    </div>

    <div class="progress-track"><div class="progress-bar" id="pBar"></div></div>
    <div class="progress-text" id="pText">Idle.</div>
    <div class="sync-stats" id="pStats"></div>
    <div style="margin:8px 0"><button class="btn-ghost" id="stopBtn" style="display:none">&#9632; Stop</button></div>
    <div class="sync-log" id="pLog"></div>

    <div class="sync-block">
      <div class="sync-block-title">Step 2 &middot; Team + Assignee + Status &mdash; from NPDM Lifecycle</div>
      <div class="sync-note" id="lcNote">Checking the stored scan data&hellip;</div>
      <div class="sync-actions"><button class="btn-update" id="goLc">&#8635; Update Sync &middot; Refresh Status Only</button></div>
      <div class="progress-track"><div class="progress-bar" id="lcBar"></div></div>
      <div class="progress-text" id="lcText">Idle.</div>
      <div class="sync-stats" id="lcStats"></div>
      <div style="margin:8px 0"><button class="btn-ghost" id="lcStopBtn" style="display:none">&#9632; Stop</button></div>
      <div class="sync-log" id="lcLog"></div>
    </div>
  `);

  $("#goAll").addEventListener("click", () => startSync("all"));
  $("#goUpdate").addEventListener("click", () => startSync("update"));
  $("#stopBtn").addEventListener("click", async () => {
    $("#stopBtn").disabled = true;
    await fetch("api/sync/stop", { method: "POST" });
  });

  $("#goLc").addEventListener("click", startLifecycleSync);
  $("#lcStopBtn").addEventListener("click", async () => {
    $("#lcStopBtn").disabled = true;
    await fetch("api/lifecycle-sync/stop", { method: "POST" });
  });

  loadLcNote();
  resumeIfRunning();
});

// ---------------- Step 2: Team/Status Sync (lifecycle) ----------------
async function loadLcNote() {
  const el = $("#lcNote");
  if (!el) return;
  try {
    const d = await fetch("api/lifecycle-sync/summary?page=" + encodeURIComponent(state.page)).then((r) => r.json());
    if (!d.ok) throw new Error(d.error);
    if (!d.total) {
      el.innerHTML = `<b>No stored model yet for this page.</b> Run Step 1 first — Step 2 then starts by itself.`;
      const b = $("#goLc"); if (b) b.disabled = true;
      return;
    }
    const mins = Math.max(1, Math.round((d.total / 8) * 0.35 / 60));
    el.innerHTML = `
      Reads every model's Lifecycle in NPDM: Task Title becomes the Team, the assignee becomes the PIC,
      and "Approved" becomes Complete. <b>${d.teamCount}</b> distinct team discovered so far.<br/>
      Stored now: <b>${d.total}</b> model(s) &mdash; <b>${d.scanned}</b> already scanned${d.lastScan ? `, last scan <b>${escHtml(d.lastScan)}</b>` : ""}.<br/>
      Runs automatically right after Step 1. Use the button below only to refresh status without re-pulling the model list &mdash; roughly <b>${mins} minute(s)</b> for all stored models.`;
  } catch (e) { el.textContent = "Could not read the scan summary: " + e.message; }
}
async function startLifecycleSync() {
  const btn = $("#goLc");
  btn.disabled = true;
  try {
    const payload = { page: state.page };
    let d = await fetch("api/lifecycle-sync/start", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    }).then((r) => r.json());
    if (!d.ok && !/sedang berjalan|already running/i.test(d.error || "")) {
      try {
        payload.bearer = await browserToken();
        d = await fetch("api/lifecycle-sync/start", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
        }).then((r) => r.json());
      } catch (e) { d = { ok: false, error: (d.error || "") + " | " + e.message }; }
    }
    if (!d.ok) return alert(d.error);
    clearInterval(state.lcTimer);
    state.lcTimer = setInterval(pollLifecycleSync, 800);
    pollLifecycleSync();
  } finally {
    btn.disabled = false;
  }
}
async function pollLifecycleSync() {
  const d = await fetch("api/lifecycle-sync/progress").then((r) => r.json());
  const bar = $("#lcBar");
  if (!bar) { clearInterval(state.lcTimer); return; }
  bar.style.width = d.percent + "%";
  $("#lcText").textContent = `Team/Status Sync · ${d.percent}% · ${d.processed}/${d.total} models · ${d.current || d.state}`;
  $("#lcStats").innerHTML = `
    <span>Teams found<b>${d.teamsFound}</b></span><span>Assignments<b>${d.assignmentsSaved}</b></span>
    <span>Processed<b>${d.processed}</b></span><span>Failed<b>${d.failed}</b></span>
    <span>ETA<b>${d.etaSec != null ? d.etaSec + "s" : "-"}</b></span>`;
  const sb = $("#lcStopBtn");
  if (sb) { sb.style.display = d.state === "running" ? "inline-block" : "none"; sb.disabled = false; }
  const lg = $("#lcLog");
  if (lg) { lg.textContent = (d.logs || []).join("\n"); lg.scrollTop = lg.scrollHeight; }
  if (d.state === "done" || d.state === "failed" || d.state === "idle") {
    clearInterval(state.lcTimer); state.lcTimer = null;
    loadLcNote();
    window.__bcprcReloadTeams ? window.__bcprcReloadTeams() : load();
    if (window.__bcprcDashboardRefresh) { try { window.__bcprcDashboardRefresh(); } catch (_) {} }
  }
}
async function resumeIfRunning() {
  try {
    const d = await fetch("api/sync/progress").then((r) => r.json());
    if (d && d.state === "running") {
      clearInterval(state.syncTimer);
      state.syncTimer = setInterval(pollSync, 800);
      pollSync();
    }
  } catch (e) {}
  try {
    const h = await fetch("api/lifecycle-sync/progress").then((r) => r.json());
    if (h && h.state === "running") {
      clearInterval(state.lcTimer);
      state.lcTimer = setInterval(pollLifecycleSync, 800);
      pollLifecycleSync();
    }
  } catch (e) {}
}
async function startSync(mode) {
  const payload = { page: state.page, mode };
  const from = $("#sFrom").value, to = $("#sTo").value;
  if (!from || !to) return alert("From and To dates are required for " + MODE_LABEL[mode] + ".");
  payload.from = from; payload.to = to;
  if (mode === "all") {
    const ok = confirm(
      `Sync All will RESET the selected range.\n\n` +
      `Models with Due Date BOM between ${from} and ${to} that no longer exist in NPDM will be DELETED.\n` +
      `Models outside this range are not affected.\n\nContinue?`
    );
    if (!ok) return;
  }
  const btns = ["#goAll", "#goUpdate"].map((s) => $(s)).filter(Boolean);
  btns.forEach((b) => (b.disabled = true));
  try {
    let d = await fetch("api/sync/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }).then((r) => r.json());
    if (!d.ok && !/sedang berjalan|already running/i.test(d.error || "")) {
      try {
        payload.bearer = await browserToken();
        d = await fetch("api/sync/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }).then((r) => r.json());
      } catch (e) { d = { ok: false, error: (d.error || "") + " | " + e.message }; }
    }
    if (!d.ok) return alert(d.error);
    clearInterval(state.syncTimer);
    state.syncTimer = setInterval(pollSync, 800);
    pollSync();
  } finally {
    btns.forEach((b) => (b.disabled = false));
  }
}
async function pollSync() {
  const d = await fetch("api/sync/progress").then((r) => r.json());
  const bar = $("#pBar");
  if (!bar) { clearInterval(state.syncTimer); return; }
  bar.style.width = d.percent + "%";
  $("#pText").textContent = `${MODE_LABEL[d.mode] || d.mode} · ${d.percent}% · ${d.processed}/${d.total} models · ${d.current || d.state}`;
  $("#pStats").innerHTML = `
    <span>Received<b>${d.received}</b></span><span>Accepted<b>${d.accepted}</b></span>
    <span>Inserted<b>${d.inserted}</b></span><span>Updated<b>${d.updated}</b></span>
    <span>Skipped<b>${d.skipped}</b></span><span>Removed<b>${d.removed ?? 0}</b></span>
    <span>Failed<b>${d.failed}</b></span>
    <span>ETA<b>${d.etaSec != null ? d.etaSec + "s" : "-"}</b></span>`;
  const sb = $("#stopBtn");
  if (sb) { sb.style.display = d.state === "running" ? "inline-block" : "none"; sb.disabled = false; }
  const lg = $("#pLog");
  lg.textContent = (d.logs || []).join("\n");
  lg.scrollTop = lg.scrollHeight;
  if (d.state === "done" || d.state === "failed" || d.state === "idle") {
    clearInterval(state.syncTimer); state.syncTimer = null;
    load();
    // Server sudah otomatis melanjutkan ke lifecycle-sync di titik ini —
    // mulai poll agar progress Step 2 langsung terlihat tanpa klik apa pun.
    clearInterval(state.lcTimer);
    state.lcTimer = setInterval(pollLifecycleSync, 800);
    pollLifecycleSync();
  }
}
