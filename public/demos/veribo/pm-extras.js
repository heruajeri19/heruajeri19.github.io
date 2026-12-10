// public/pm-extras.js  -  (1) KPI "Count by" modes   (2) Year + Main Dev COLUMNS in the Model List (sort / filter / search) + Model Year, Main Dev and PIC blocks in the detail header.
// Loaded after script.js and methods.js. Nothing in those files is edited: functions are wrapped, DOM is added.
(function () {
  "use strict";
  if (window.PMX) return;
  const PMX = (window.PMX = {});
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const h = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const stageKey = () => { try { return currentStage === "compose" ? "compose" : "crosscheck"; } catch (_) { return "crosscheck"; } };
  const apiGet = (url) => { try { return Promise.resolve(api("GET", url)); } catch (_) { return Promise.resolve(null); } };

  // =========================================================================
  // 1. KPI: Count by  All | Self Check | Automation | Validation (coming soon)
  // =========================================================================
  const MODES = [["all", "All", "Status from all the methods counted in Settings (as before)"], ["self", "Self Check", "Count by the Self Check (Record) result only"],
                 ["auto", "Automation", "Count by the Automation result only"], ["validation", "Validation", "Count by the Validation result (NPDM rules on the full BOM): OK = every rule passes, NG = a rule failed, Pending = not checked yet or a rule needs a manual check"]];
  const MODE_NAME = { self: "Self Check", auto: "Automation", validation: "Validation" };
  const lsKey = () => "pmKpiMode." + stageKey();
  PMX.mode = () => { let v = "all"; try { v = localStorage.getItem(lsKey()) || "all"; } catch (_) {} return v === "self" || v === "auto" || v === "validation" ? v : "all"; };
  const unitOf = (m) => (typeof mlUnit === "function" ? mlUnit(m) : (m && m.method) || null);
  const todayYmd = () => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

  // ok | ng | pending | delayed | null (= not counted)
  function cat(m, mode) {
      if (mode === "validation") return window.NpdmIval && window.NpdmIval.catOf ? window.NpdmIval.catOf(m) : null;   // NPDM Integrated Validation
    const u = unitOf(m);
    if (!u) return null;
    let done, res;
    if (mode === "self") { done = u.rule === "ok" || u.rule === "ng"; res = u.rule === "ok" ? "ok" : "ng"; }
    else { done = u.sim === "match" || u.sim === "issue" || u.sim === "na"; res = u.sim === "issue" ? "ng" : "ok"; }   // na = Automation not required = fine
    if (done) return res;
    if (String(m.status || "").toLowerCase().indexOf("waiting") >= 0) return null;                                  // not released yet: not Pending, not Delayed
    const due = String(m.due_date || "").slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(due) && todayYmd() > due ? "delayed" : "pending";
  }
  PMX.cat = cat;

  // v3.62: Self Check / Automation progress inside COUNT BY.
  // Uses cat() = the SAME classification as the KPI cards: done = OK + NG, total = OK + NG + Pending + Delayed,
  // so this percentage and the KPI numbers cannot disagree. 100% is shown only when really everything is done.
  function progOf(mode) {
    let ok = 0, ng = 0, pen = 0, del = 0;
    ((typeof MODELS !== "undefined" && MODELS) || []).forEach((m) => { const c = cat(m, mode); if (c === "ok") ok++; else if (c === "ng") ng++; else if (c === "pending") pen++; else if (c === "delayed") del++; });
    const done = ok + ng, total = done + pen + del;
    return { done: done, total: total, pct: !total ? 0 : (done === total ? 100 : Math.min(99, Math.floor(done * 100 / total))) };
  }
  PMX.progress = progOf;
  function paintProg(bar) {
    $$("button[data-km]", bar).forEach((b) => {
      const k = b.getAttribute("data-km");
      if (k !== "self" && k !== "auto") return;
      const p = progOf(k), pe = $(".pmx-kb-p", b), fe = $(".pmx-kb-fill", b), tip = MODE_NAME[k] + ": " + p.done + " / " + p.total + " done";
      if (pe) pe.textContent = p.pct + "%";
      if (fe) fe.style.width = p.pct + "%";
      b.title = tip; b.setAttribute("aria-label", tip + " (" + p.pct + "%)");
    });
  }
  function paintBar() {
    const bar = $("#pmxKpiBar"); if (!bar) return;
    const mode = PMX.mode();
    $$("button[data-km]", bar).forEach((b) => b.classList.toggle("on", b.getAttribute("data-km") === mode));
    paintProg(bar);
    $$("#view-crosscheck .kpi-card").forEach((c) => { if (mode === "all") c.removeAttribute("data-kpimode"); else c.setAttribute("data-kpimode", MODE_NAME[mode]); });
  }
  function setMode(k) {
    if (k === "valid") return;
    try { localStorage.setItem(lsKey(), k); } catch (_) {}
    try { activeKpiFilter = "all"; currentPage = 1; } catch (_) {}
    $$("#view-crosscheck .kpi-card").forEach((c) => c.classList.remove("active-filter"));
    const tag = $("#filterTag"); if (tag) tag.hidden = true;
    paintBar();
    try { buildModelTable(); } catch (e) { console.error("[PMX]", e); }
  }
  function mountBar() {
    const row = $("#view-crosscheck .kpi-row");
    if (!row) return false;
    if ($("#pmxKpiBar")) return true;
    const bar = document.createElement("div");
    bar.id = "pmxKpiBar"; bar.className = "pmx-kpibar";
    bar.innerHTML = '<span class="pmx-kb-l">Count by</span>' + MODES.map(([k, t, tip]) => {
      if (k === "valid") return '<button type="button" class="pmx-kb off" data-km="valid" disabled title="' + h(tip) + '">' + t + '<i>soon</i></button>';
      if (k === "all") return '<button type="button" class="pmx-kb pmx-kb-all" data-km="all" title="' + h(tip) + '">' + t + '</button>';
      return '<button type="button" class="pmx-kb pmx-kb-prog" data-km="' + k + '" title="' + h(tip) + '"><span class="pmx-kb-top"><b>' + t + '</b><em class="pmx-kb-p">0%</em></span><span class="pmx-kb-line"><span class="pmx-kb-fill"></span></span></button>';
    }).join("");
    row.insertBefore(bar, row.firstChild); row.classList.add("pmx-kpirow");
    $$("button[data-km]", bar).forEach((b) => b.addEventListener("click", () => setMode(b.getAttribute("data-km"))));
    paintBar();
    return true;
  }
  const filterWord = (mode, f) => ({ ok: "OK", ng: mode === "auto" ? "Issues" : "NG", pending: "Pending", delayed: "Delayed" }[f] || f);

  function patchKpi() {
    const oU = window.updateKPIs, oP = window.passesKpi, oA = window.applyKpiFilter;
    if (typeof oU === "function" && !oU.__pmx) {
      const f = function () {
        const mode = PMX.mode();
        if (mode === "all") return oU.apply(this, arguments);
        const c = { ok: 0, ng: 0, pending: 0, delayed: 0 };
        (MODELS || []).forEach((m) => { const k = cat(m, mode); if (k) c[k]++; });
        const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
        set("kpiTotal", MODELS.length); set("kpiOk", c.ok); set("kpiNg", c.ng); set("kpiPending", c.pending); set("kpiDelayed", c.delayed);
      };
      f.__pmx = true; window.updateKPIs = f;
    }
    if (typeof oP === "function" && !oP.__pmx) {
      const f = function (m) {
        const mode = PMX.mode();
        if (mode === "all") return oP.apply(this, arguments);
        const fl = (typeof activeKpiFilter !== "undefined") ? activeKpiFilter : "all";
        return fl === "all" ? true : cat(m, mode) === fl;
      };
      f.__pmx = true; window.passesKpi = f;
    }
    if (typeof oA === "function" && !oA.__pmx) {
      const f = function () {
        const out = oA.apply(this, arguments);
        try {
          const mode = PMX.mode(), tag = $("#filterTag"), fl = activeKpiFilter;
          if (mode !== "all" && tag && !tag.hidden && fl !== "all") tag.textContent = "Filtered: " + MODE_NAME[mode] + " \u00B7 " + filterWord(mode, fl);
        } catch (_) {}
        return out;
      };
      f.__pmx = true; window.applyKpiFilter = f;
    }
  }

  // =========================================================================
  // 2. Model Year chip (list + detail) and PIC blocks (detail)
  // =========================================================================
  const Y = { map: null, dev: null, at: 0, p: null };
  function loadYears() {
    if (Y.map && Date.now() - Y.at < 300000) return Promise.resolve(Y.map);
    if (Y.p) return Y.p;
    Y.p = apiGet("/api/pm/model-years").then((r) => { Y.map = (r && r.ok && r.years) || {}; Y.dev = (r && r.ok && r.devs) || {}; Y.at = Date.now(); Y.p = null; return Y.map; });
    return Y.p;
  }
  function yearOf(m) {
    if (!Y.map || !m) return "";
    const s = String(m.model_suffix || "");
    for (const k of [s, s.split(".")[0], s.split("@")[0].split(".")[0]]) if (k && Y.map[k]) return Y.map[k];
    return "";
  }
  PMX.yearOf = yearOf;
  // ---- Year + Main Dev: two own columns right after Model Suffix (plain text like Buyer, no colour) -------------------
  // Header: the title (click = sort asc / desc / off) + the same filter caret as the other columns (PRISM's checklist popup, with search).
  // Own class names on purpose (not .th-ic / data-fic): the app's refreshFilterIcons() must never meet an unknown column.
  // Main Dev (HQ / RC / ODM) of a model = every value found in its Model Master rows ("HQ, RC" when it is both); the filter matches ANY of them.
  const BLANK = "\u2013";
  const devOf = (m) => {
    const mp = Y.dev; if (!mp || !m) return "";
    const s = String(m.model_suffix || "");
    for (const k of [s, s.split(".")[0], s.split("@")[0].split(".")[0]]) if (k && mp[k]) return mp[k];
    return "";
  };
  PMX.devOf = devOf;
  const devTokens = (m) => { const v = devOf(m); return v ? v.split(",").map((t) => t.trim()).filter(Boolean) : []; };
  const COLS = [
    { k: "year", title: "Year", tip: "year", filt: "myear", cell: "pmx-ycell", get: (m) => yearOf(m), tokens: (m) => { const y = yearOf(m); return y ? [y] : []; } },
    { k: "dev", title: "Main Dev", tip: "Main Dev (HQ / RC / ODM)", filt: "mdev", cell: "pmx-dcell", get: devOf, tokens: devTokens }
  ];
  const cmpCol = (c, a, b, dir) => {
    const x = c.get(a), y = c.get(b);
    if (x === y) return 0;
    if (!x) return 1;                                  // models without a value are always last
    if (!y) return -1;
    return dir === "desc" ? y.localeCompare(x) : x.localeCompare(y);
  };
  const passCol = (c, m) => {
    const f = (typeof filters !== "undefined") ? filters[c.filt] : null;
    if (!f || !f.size) return true;
    const t = c.tokens(m);
    return t.length ? t.some((v) => f.has(v)) : f.has("");
  };
  function paintHeads() {
    const f = (typeof filters !== "undefined") ? filters : {}, key = f.mykey || "year";
    COLS.forEach((c) => {
      const th = $("#view-crosscheck .model-table thead .pmx-h-" + c.k); if (!th) return;
      const ar = $(".pmx-arrow", th); if (ar) ar.innerHTML = (f.mysort && key === c.k) ? (f.mysort === "asc" ? "&#9650;" : "&#9660;") : "";
      const ic = $(".pmx-fic", th); if (ic) ic.classList.toggle("active", !!(f[c.filt] && f[c.filt].size));
    });
  }
  function sortBy(k) {
    const cur = filters.mykey || "year";
    if (!filters.mysort || cur !== k) { filters.mykey = k; filters.mysort = "asc"; }
    else if (filters.mysort === "asc") filters.mysort = "desc";
    else { delete filters.mysort; delete filters.mykey; }
    try { currentPage = 1; } catch (_) {}
    buildModelTable();
  }
  function openColPop(c, icon) {
    if (typeof openChecklistFilter !== "function") return;
    const lab = (v) => v || "(blank)";
    const all = new Set();
    MODELS.forEach((m) => { const t = c.tokens(m); if (t.length) t.forEach((v) => all.add(v)); else all.add(""); });
    const vals = [...all].sort((a, b) => (!a ? 1 : !b ? -1 : a.localeCompare(b))).map(lab);
    const cur = new Set([...(filters[c.filt] || [])].map(lab));
    openChecklistFilter(icon, c.k === "dev" ? "main dev" : "year", vals, cur, (set) => {
      const next = new Set([...set].map((v) => (v === "(blank)" ? "" : v)));
      if (next.size) filters[c.filt] = next; else delete filters[c.filt];
      try { currentPage = 1; } catch (_) {}
      buildModelTable();
    });
  }
  function ensureHeads() {
    const hr = $("#view-crosscheck .model-table thead tr");
    if (!hr) return;
    const table = hr.closest("table"); if (table) table.classList.add("pmx-c8");
    let prev = hr.cells[0];
    COLS.forEach((c) => {
      let th = $(".pmx-h-" + c.k, hr);
      if (!th && prev) {
        th = document.createElement("th");
        th.className = "pmx-h pmx-h-" + c.k;
        th.innerHTML = `<span class="th-in"><span class="pmx-cth" data-pc="${c.k}" title="Click to sort by ${h(c.tip)}">${c.title}</span><span class="pmx-arrow"></span><span class="pmx-fic" data-pc="${c.k}" title="Filter / search ${h(c.tip)}">&#9662;</span></span>`;
        prev.after(th);
        $(".pmx-cth", th).addEventListener("click", () => sortBy(c.k));
        $(".pmx-fic", th).addEventListener("click", (e) => { e.stopPropagation(); openColPop(c, e.currentTarget); });
      }
      if (th) prev = th;
    });
  }
  function fillCell(td, c, m) { const v = c.get(m); td.textContent = v || BLANK; td.title = v || ""; }
  function decorateRows() {
    const tb = $("#modelTableBody"); if (!tb || typeof MODELS === "undefined") return;
    ensureHeads();
    const hr = $("#view-crosscheck .model-table thead tr"), n = hr ? hr.cells.length : 0;
    const idx = new Map(MODELS.map((m) => [m.model_suffix, m]));
    $$("tr[data-suffix]", tb).forEach((tr) => {
      const first = tr.cells[0]; if (!first) return;
      const m = idx.get(tr.getAttribute("data-suffix"));
      let prev = first;
      COLS.forEach((c) => {
        let td = $("." + c.cell, tr);
        if (!td) { td = document.createElement("td"); td.className = c.cell; fillCell(td, c, m); prev.after(td); }
        prev = td;
      });
    });
    const empty = $("tr.empty-row td", tb); if (empty && n) empty.colSpan = n;
    paintHeads();
  }
  function patchList() {
    const oV = window.visibleRows, oS = window.mainSearchMatch, oR = window.resetFilterState;
    if (typeof oV === "function" && !oV.__pmxy) {
      const f = function () {
        let rows = oV.apply(this, arguments);
        if (!Y.map || typeof filters === "undefined") return rows;                     // years not loaded yet: nothing to filter by
        rows = rows.filter((m) => COLS.every((c) => passCol(c, m)));
        const dir = filters.mysort;
        if (dir) { const c = COLS.find((x) => x.k === (filters.mykey || "year")) || COLS[0]; rows = rows.slice().sort((a, b) => cmpCol(c, a, b, dir)); }   // stable: the previous order stays inside one value
        return rows;
      };
      f.__pmxy = true; window.visibleRows = f;
    }
    if (typeof oS === "function" && !oS.__pmxy) {                                       // the search box above the list also finds "27Y" / "27" and "HQ" / "RC" / "ODM"
      const f = function (m, term) {
        if (oS.apply(this, arguments)) return true;
        const t = String(term || "").trim().toLowerCase();
        if (/^\d{2}y?$/.test(t) && yearOf(m) && yearOf(m).toLowerCase().indexOf(t) === 0) return true;
        return t.length >= 2 && devTokens(m).some((tok) => tok.toLowerCase().indexOf(t) === 0);
      };
      f.__pmxy = true; window.mainSearchMatch = f;
    }
    if (typeof oR === "function" && !oR.__pmxy) {                                       // "Clear All Filters" also clears Year and Main Dev
      const f = function () { const r = oR.apply(this, arguments); try { delete filters.myear; delete filters.mdev; delete filters.mysort; delete filters.mykey; } catch (_) {} return r; };
      f.__pmxy = true; window.resetFilterState = f;
    }
  }

  // ---- PIC of the OTHER stage: read from PIC & Region by the server (same rules as the PIC column of the Model List) ----
  // A Crosscheck model is not in the Compose list any more, so it must not depend on that list.
  const P = new Map();                                              // "model|type|team" -> { at, v } | { p }
  function teamNow() { try { return (typeof isBP === "function" && isBP()) ? bpPill : currentTeam; } catch (_) { return ""; } }
  function loadOtherPic(m, type, team) {
    const k = [m.model_suffix, type, team].join("|"), c = P.get(k);
    if (c && c.v && Date.now() - c.at < 60000) return Promise.resolve(c.v);
    if (c && c.p) return c.p;
    const url = "/api/pm/pic-other?model=" + encodeURIComponent(m.model_suffix) + "&team=" + encodeURIComponent(team) + "&type=" + type + "&buyer=" + encodeURIComponent(m.buyer_suffix || "");
    const p = apiGet(url).then((r) => { const v = r && r.ok ? r : null; if (v) P.set(k, { at: Date.now(), v }); else P.delete(k); return v; });
    P.set(k, { p });
    return p;
  }
  function picHtml(r) {
    if (!r) return '<span class="pmx-grey">&ndash;</span>';
    if (r.state === "not_in_mm") return '<span class="pmx-grey" title="Box / Packing PIC is found by Device + Tool, and this model is not in the Model Master.">Not in Model Master</span>';
    if (!r.names || !r.names.length) return '<span class="pmx-grey">Unassigned</span>';
    return h(r.names.join(", "));
  }
  const sameModel = (a, b) => !!(a && b && a.model_suffix === b.model_suffix);

  function decorateMeta() {
    const ml = $("#metaLine");
    const m = (typeof selectedModel !== "undefined") ? selectedModel : null;
    if (!ml || !m || $(".pmx-meta", ml)) return;
    const pb = $$(".meta-block", ml).find((b) => /PIC/i.test(((b.querySelector(".meta-label") || {}).textContent) || ""));
    if (!pb) return;
    const stage = stageKey(), bp = (typeof isBP === "function" && isBP());
    const prefix = bp && typeof TEAM_TITLE !== "undefined" ? (TEAM_TITLE[bpPill] || "") + " " : "";
    const mk = (label, html, cls) => { const d = document.createElement("div"); d.className = "meta-block pmx-meta " + cls; d.innerHTML = `<span class="meta-label">${h(label)}</span><span class="meta-value">${html}</span>`; return d; };
    const otherType = stage === "crosscheck" ? "compose" : "crosscheck";
    const other = mk(prefix + (otherType === "compose" ? "Compose PIC" : "Crosscheck PIC"), '<span class="pmx-grey">&hellip;</span>', "pmx-other");
    const yv = yearOf(m);
    const year = mk("Model Year", yv ? h(yv) : '<span class="pmx-grey">&ndash;</span>', "pmx-year");
    const dvv = devOf(m);
    const dev = mk("Main Dev", dvv ? h(dvv) : '<span class="pmx-grey">&ndash;</span>', "pmx-dev");
    if (stage === "crosscheck") { pb.before(other); pb.after(year); } else { pb.after(other); other.after(year); }   // [model's own PIC] [other stage's PIC] ... [Model Year] [Main Dev]
    year.after(dev);
    loadOtherPic(m, otherType, teamNow()).then((r) => {
      if (!sameModel(m, typeof selectedModel !== "undefined" ? selectedModel : null)) return;
      const el = other.querySelector(".meta-value");
      if (el) el.innerHTML = picHtml(r);
    });
    if (!Y.map) loadYears().then(() => {
      if (!sameModel(m, typeof selectedModel !== "undefined" ? selectedModel : null)) return;
      const y2 = yearOf(m), d2 = devOf(m), ey = year.querySelector(".meta-value"), ed = dev.querySelector(".meta-value");
      if (y2 && ey) ey.textContent = y2;
      if (d2 && ed) ed.textContent = d2;
    });
  }

  // =========================================================================
  // wiring
  // =========================================================================
  function wrap(name, after) {
    const orig = window[name];
    if (typeof orig !== "function" || orig.__pmx2) return;
    const w = function () {
      const args = arguments, out = orig.apply(this, args);
      const run = () => { try { after.apply(null, args); } catch (e) { console.error("[PMX]", name, e); } };
      if (out && typeof out.then === "function") return out.then((v) => { run(); return v; });
      run(); return out;
    };
    w.__pmx2 = true; window[name] = w;
  }
  patchKpi(); patchList();
  // v3.64: one full filter/sort pass per redraw (plus one alternate pass when the
  // Due-through-Sunday chip asks for its off-state count).
  (function memoVisibleRowsPerPaint(){
    const ov=window.visibleRows, ob=window.buildModelTable;
    if(typeof ov!=="function"||typeof ob!=="function"||ov.__pmxMemo) return;
    let memo=null;
    const vf=function(){
      if(!memo) return ov.apply(this,arguments);
      const key=(window.PM&&window.PM.quickWeek)?"week:on":"week:off";
      if(memo.has(key)) return memo.get(key);
      const rows=ov.apply(this,arguments); memo.set(key,rows); return rows;
    };
    vf.__pmxMemo=true; window.visibleRows=vf;
    const bf=function(){ const parent=memo; memo=new Map(); try{return ob.apply(this,arguments);}finally{memo=parent;} };
    bf.__pmxMemo=true; window.buildModelTable=bf;
  })();
  const rebuildWhenYearsArrive = () => {
    const f = (typeof filters !== "undefined") ? filters : {};
    if ((f.myear && f.myear.size) || (f.mdev && f.mdev.size) || f.mysort) buildModelTable();   // a year / Main Dev filter or sort was waiting for the data
    else $$("#modelTableBody tr[data-suffix]").forEach((tr) => { const m = MODELS.find((x) => x.model_suffix === tr.getAttribute("data-suffix")); if (!m) return; COLS.forEach((c) => { const td = $("." + c.cell, tr); if (td) fillCell(td, c, m); }); });
  };
  wrap("buildModelTable", () => { mountBar(); paintBar(); decorateRows(); if (!Y.map) loadYears().then(rebuildWhenYearsArrive); });
  wrap("selectModel", () => { decorateMeta(); });
  const boot = () => {
    patchKpi(); patchList(); mountBar(); paintBar(); ensureHeads(); loadYears().then(rebuildWhenYearsArrive);
    const ml = $("#metaLine");
    if (ml && window.MutationObserver) new MutationObserver(() => requestAnimationFrame(decorateMeta)).observe(ml, { childList: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
