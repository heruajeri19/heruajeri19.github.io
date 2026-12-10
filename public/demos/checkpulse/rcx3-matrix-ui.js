/* rcx3-matrix-ui.js - [BCPRC v5] Report Center: tab "View" (semua user) + tab "Builder" (admin: susun Model x Region lewat drag).
   Menempel ke #rcx3Root buatan rcx3-ui.js (v3) tanpa mengubahnya: tab "Report" lama disembunyikan dan digantikan View/Builder.
   Juga menghapus blok "Dari PRISM" di tab Model Year. Teks data disisipkan lewat node teks / escape, bukan HTML mentah. */
(function () {
  "use strict";
  if (window.__x3m) return;
  var BASE = (function () { var p = location.pathname; if (!/\/$/.test(p) && !/\.[a-z0-9]+$/i.test(p)) p += "/"; return p.replace(/[^/]*$/, ""); })();
  var NONE = "__NONE__";
  var SCOPES = [["B2B_HQ", "B2B HQ"], ["B2C_HQ", "B2C HQ"], ["B2B_RC", "B2B RC"], ["B2C_RC", "B2C RC"]];
  var BLOCK_LABEL = { kpi: "KPI Summary (This Week)", matrix: "Weekly Matrix (Model x Region x Minggu)", remain: "Remain Unfinished per Team + Diff", issue: "This Week Issue", comments: "Comment per Tim", detail: "Detail List (sheet Detail)" };
  var BLOCK_ORDER = ["kpi", "matrix", "remain", "issue", "comments", "detail"];
  var M = { mode: null, seq: 0, admin: false, layout: { rows: [], showUnassigned: true }, saved: "", meta: {}, palette: null, pscope: "B2C_RC", pwarn: "", settings: null, tpl: null, tplSaved: "", active: null, drag: null, loading: false,
    R: { page: "mp", scope: "B2C_RC", year: "", myear: [], inited: false }, opts: { years: [], myears: [] }, rep: null };

  /* ---------------- util ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function num(n) { return Number(n || 0).toLocaleString("en-US"); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid() { return "r" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); }
  function clear(n) { n.textContent = ""; return n; }
  function el(tag, props) {
    var n = document.createElement(tag), kids = Array.prototype.slice.call(arguments, 2);
    if (props) for (var k in props) {
      var v = props[k]; if (v == null || v === false) continue;
      if (k === "class") n.className = v; else if (k === "style") n.setAttribute("style", v);
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), v);
      else if (k === "value" || k === "checked" || k === "disabled" || k === "selected") n[k] = v;
      else n.setAttribute(k, v === true ? "" : v);
    }
    (function add(l) { l.forEach(function (c) { if (c == null || c === false) return; if (Array.isArray(c)) return add(c); n.appendChild(c && c.nodeType ? c : document.createTextNode(String(c))); }); })(kids);
    return n;
  }
  var toastT;
  function toast(msg, bad) {
    var t = document.getElementById("x3Toast"); if (!t) { t = document.createElement("div"); t.id = "x3Toast"; document.body.appendChild(t); }
    t.className = "x3-toast" + (bad ? " bad" : ""); t.textContent = msg; t.style.display = "";
    clearTimeout(toastT); toastT = setTimeout(function () { t.style.display = "none"; }, bad ? 7000 : 3000);
  }
  function api(path, opt) {
    opt = opt || {};
    var init = { method: opt.method || "GET", credentials: "same-origin", cache: "no-store", headers: { "X-RCX": "1" } };
    if (opt.body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(opt.body); }
    return fetch(BASE + "api/" + path, init).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = JSON.parse(t); } catch (_) { /* bukan JSON */ }
        if (!j) throw new Error("Respons bukan JSON (HTTP " + r.status + ")");
        if (!r.ok || j.ok === false) throw new Error(j.error || ("HTTP " + r.status));
        return j;
      });
    });
  }
  function cookie(n) { var m = document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)")); return m ? decodeURIComponent(m[1]) : ""; }

  var css = ".x3m-grid{display:grid;grid-template-columns:270px 1fr;gap:14px}@media(max-width:900px){.x3m-grid{grid-template-columns:1fr}}" +
    ".x3m-pal{border:1px solid var(--line,#2a3140);border-radius:12px;padding:10px 12px;background:var(--surface-2,#1d222b);align-self:start}" +
    ".x3m-palh{font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--text-mute,#8a93a3);margin:10px 0 6px}.x3m-palh:first-child{margin-top:0}" +
    ".x3m-chips{display:flex;flex-wrap:wrap;gap:6px;max-height:30vh;overflow:auto}" +
    ".x3m-chip{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;border:1px solid var(--line,#2a3140);background:var(--surface,#171b22);font-size:12px;font-weight:700;user-select:none}" +
    ".x3m-chip[draggable=true]{cursor:grab}.x3m-chip i{font-style:normal;font-weight:600;color:var(--text-mute,#8a93a3);font-size:11px}" +
    ".x3m-chip.m{border-color:color-mix(in srgb,var(--accent,#4f8cff) 65%,transparent);background:color-mix(in srgb,var(--accent,#4f8cff) 14%,transparent)}" +
    ".x3m-chip.r{border-color:color-mix(in srgb,var(--x3-release,#2e9d5b) 65%,transparent);background:color-mix(in srgb,var(--x3-release,#2e9d5b) 14%,transparent)}" +
    ".x3m-chip button{border:0;background:none;color:inherit;cursor:pointer;padding:0 0 0 2px;font-size:15px;line-height:1;opacity:.7}.x3m-chip button:hover{opacity:1}" +
    ".x3m-canvas{display:flex;flex-direction:column;gap:6px}" +
    ".x3m-head,.x3m-row{display:grid;grid-template-columns:24px minmax(140px,1fr) 18px minmax(200px,2.2fr) 84px 24px;gap:8px;align-items:center}" +
    ".x3m-head{font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--text-mute,#8a93a3);padding:0 8px}" +
    ".x3m-row{border:1px solid var(--line,#2a3140);border-radius:10px;padding:6px 8px;background:var(--surface,#171b22)}" +
    ".x3m-row.active{outline:2px solid var(--accent,#4f8cff)}.x3m-row.over{background:color-mix(in srgb,var(--accent,#4f8cff) 12%,var(--surface,#171b22))}" +
    ".x3m-handle{cursor:grab;color:var(--text-mute,#8a93a3);text-align:center;user-select:none}" +
    ".x3m-slot{min-height:36px;border:2px dashed var(--line,#2a3140);border-radius:9px;padding:3px 6px;display:flex;flex-wrap:wrap;gap:5px;align-items:center}" +
    ".x3m-slot.model{border-color:color-mix(in srgb,var(--accent,#4f8cff) 45%,transparent)}.x3m-slot.region{border-color:color-mix(in srgb,var(--x3-release,#2e9d5b) 45%,transparent)}" +
    ".x3m-ph{color:var(--text-mute,#8a93a3);font-size:11px}.x3m-arrow{text-align:center;color:var(--text-mute,#8a93a3)}" +
    ".x3m-qty{text-align:right;font-weight:800;font-variant-numeric:tabular-nums}.x3m-qty small{display:block;font-weight:600;color:var(--text-mute,#8a93a3);font-size:10px}" +
    ".x3m-rowwarn{grid-column:2 / span 4;color:var(--x3-working,#d19a00);font-size:11px;margin-top:-2px}" +
    ".x3m-new{border:2px dashed var(--line,#2a3140);border-radius:10px;padding:10px;text-align:center;color:var(--text-mute,#8a93a3);font-size:12px}.x3m-new.over{border-color:var(--accent,#4f8cff);color:var(--text,#e6e9ef)}" +
    ".x3m-sum{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center;margin-top:10px;padding:8px 12px;border:1px solid var(--line,#2a3140);border-radius:10px;background:var(--surface-2,#1d222b)}" +
    ".x3m-sum b{font-variant-numeric:tabular-nums}.x3m-bad{color:var(--x3-delay,#e5484d)}.x3m-good{color:var(--x3-release,#2e9d5b)}" +
    ".x3m-blk{display:flex;align-items:center;gap:8px;padding:6px 10px;margin:5px 0;border:1px solid var(--line,#2a3140);border-radius:9px;background:var(--surface-2,#1d222b)}.x3m-blk.off{opacity:.55}.x3m-blk span.l{flex:1}" +
    ".x3m-un{font-size:11px;color:var(--text-mute,#8a93a3)}.x3m-un span{display:inline-block;margin:2px 8px 2px 0}";
  (function () { var s = document.createElement("style"); s.id = "x3mCss"; s.textContent = css; document.head.appendChild(s); })();

  /* ---------------- pemasangan ke Report Center ---------------- */
  var panels = ["mapping", "year", "settings"];
  function root() { return document.getElementById("rcx3Root"); }
  function p3(k) { return document.getElementById("x3-t-" + k); }
  function ensureShell() {
    var tabs = document.getElementById("x3Tabs"), rep = p3("report");
    if (!tabs || !rep || !rep.parentNode) return false;
    if (document.getElementById("x3m-view")) return true;
    var bv = el("button", { type: "button", "data-m": "view" }, "View"), bb = el("button", { type: "button", "data-m": "build" }, "Builder");
    tabs.insertBefore(bb, tabs.firstChild); tabs.insertBefore(bv, bb);
    var old = tabs.querySelector("button[data-t=report]"); if (old) old.style.display = "none";
    rep.parentNode.insertBefore(el("div", { id: "x3m-view", hidden: true }), rep);
    rep.parentNode.insertBefore(el("div", { id: "x3m-build", hidden: true }), rep);
    tabs.addEventListener("click", function (e) { var b = e.target.closest ? e.target.closest("button[data-m]") : null; if (b) show(b.getAttribute("data-m")); });
    watchTabs();
    return true;
  }
  function paintTabs() {   /* idempotent: showTab() v3 mematikan class 'on' pada SEMUA tombol, termasuk milik v5 -> dipulihkan di sini */
    var tabs = document.getElementById("x3Tabs"); if (!tabs) return;
    [].slice.call(tabs.querySelectorAll("button[data-m]")).forEach(function (b) { var want = b.getAttribute("data-m") === M.mode; if (b.classList.contains("on") !== want) b.classList.toggle("on", want); });
  }
  var tabObs = null;
  function watchTabs() {
    var tabs = document.getElementById("x3Tabs"); if (!tabs || tabs.getAttribute("data-x3mw")) return;
    tabs.setAttribute("data-x3mw", "1"); tabObs = new MutationObserver(function () { paintTabs(); }); tabObs.observe(tabs, { attributes: true, subtree: true, attributeFilter: ["class"] });
  }
  function hideMine() { ["view", "build"].forEach(function (k) { var e = document.getElementById("x3m-" + k); if (e && !e.hidden) e.hidden = true; }); paintTabs(); }
  function show(mode) {
    M.mode = mode;
    panels.concat(["report"]).forEach(function (k) { var p = p3(k); if (p && !p.hidden) p.hidden = true; });
    ["view", "build"].forEach(function (k) { var e = document.getElementById("x3m-" + k); if (e) e.hidden = k !== mode; });
    [].slice.call(document.querySelectorAll("#x3Tabs button[data-t].on")).forEach(function (b) { b.classList.remove("on"); });   /* hanya saat user memilih tab v5 */
    paintTabs();
    if (mode === "view") openView(); else openBuild();
  }
  function sync() {
    if (!root() || !ensureShell()) return;
    var vis = panels.some(function (k) { var p = p3(k); return p && !p.hidden; });
    var rp = p3("report");
    if (vis) { if (M.mode) { M.mode = null; hideMine(); } }
    else { if (rp && !rp.hidden) rp.hidden = true; if (!M.mode) show("view"); }
    fixYear();
  }
  /* tab Model Year: blok "Dari PRISM" dihapus; kartu 'Ambil data' menjadi 'Isi manual (paste)' */
  function fixYear() {
    var host = p3("year"); if (!host) return;
    [].slice.call(host.querySelectorAll("b")).forEach(function (b) {
      if (!/^1\)\s*Dari PRISM/i.test((b.textContent || "").trim())) return;
      var d = b.parentElement; if (d && d.style.display !== "none") d.style.display = "none";
      var g = d && d.parentElement; if (g && g.classList.contains("x3-two") && [].every.call(g.children, function (c) { return c.style.display === "none"; })) g.style.display = "none";
    });
    [].slice.call(host.querySelectorAll(".x3-card h3")).forEach(function (h) { if (!h.getAttribute("data-x3m") && /^Ambil data\s*$/i.test((h.textContent || "").trim())) { h.setAttribute("data-x3m", "1"); h.textContent = "Isi manual (paste dari Excel)"; } });
    [].slice.call(host.querySelectorAll("h4")).forEach(function (h) { var f = h.firstChild; if (f && f.nodeType === 3 && /^\s*3\)\s*/.test(f.nodeValue)) f.nodeValue = f.nodeValue.replace(/^\s*3\)\s*/, ""); });
  }
  var pend = false;
  function schedule() { if (pend) return; pend = true; (window.requestAnimationFrame || setTimeout)(function () { pend = false; try { sync(); } catch (e) { /* jangan ganggu halaman */ } }); }
  new MutationObserver(schedule).observe(document.body || document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });

  /* ================= VIEW ================= */
  function openView() {
    var host = document.getElementById("x3m-view"); if (!host) return;
    if (!host.getAttribute("data-built")) {
      host.setAttribute("data-built", "1");
      host.appendChild(el("div", { class: "x3-card x3-form" }, el("h3", null, "View report ", el("span", { class: "x3-mute", style: "font-weight:400" }, "(hasil akhir, sama dengan Excel)")), el("div", { class: "x3-row", id: "x3mFilters" }),
        el("div", { class: "x3-note" }, "Weekly matrix memakai ", el("b", null, "Due Date BOM"), ". Header minggu ", el("b", null, "11/2W"), " = tanggal Senin minggu itu. Susunan Model × Region diatur admin di tab ", el("b", null, "Builder"), ".")));
      host.appendChild(el("div", { class: "x3-card" }, el("div", { class: "x3-row" }, el("button", { type: "button", class: "x3-btn", onclick: function () { runView(); } }, "Refresh"), el("button", { type: "button", class: "x3-btn pri", onclick: exportXlsx }, "Export Excel"), el("span", { class: "x3-mute", id: "x3mVmsg" })), el("div", { id: "x3mOut", style: "margin-top:12px" })));
    }
    loadOpts().then(function () { drawFilters(); runView(); });
  }
  function loadOpts() {
    if (!M.R.inited) { M.R.inited = true; var c = cookie("bcprc_year"); M.R.year = c === "all" ? "" : /^\d{4}$/.test(c) ? c : String(new Date().getFullYear()); }
    var p1 = api("rcx3/model-year").then(function (d) { return (d.byYear || []).map(function (y) { return y.year; }); }).catch(function () { return []; });
    var p2 = fetch(BASE + "api/rcx/years", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (d) { return d.years || []; }).catch(function () { return []; });
    return Promise.all([p1, p2]).then(function (z) { var cy = new Date().getFullYear(); M.opts.myears = z[0].concat(["-"]); M.opts.years = z[1].length ? z[1] : [cy - 1, cy, cy + 1]; });
  }
  function sel(label, key, items) {
    var s = el("select", { onchange: function () { M.R[key] = s.value; runView(); } }, items.map(function (it) { return el("option", { value: it[0], selected: String(it[0]) === String(M.R[key]) }, it[1]); }));
    return el("div", null, el("label", null, label), s);
  }
  function drawFilters() {
    var f = clear(document.getElementById("x3mFilters")), my = M.opts.myears;
    f.appendChild(sel("Page", "page", [["mp", "MP BOM"], ["development", "Dev BOM"]])); f.appendChild(sel("Scope", "scope", SCOPES));
    f.appendChild(sel("Due Date BOM year", "year", [["", "All years"]].concat(M.opts.years.map(function (y) { return [String(y), String(y)]; }))));
    f.appendChild(el("div", null, el("label", null, "Model Year (HEROS)"), el("span", { class: "x3-chips" }, my.map(function (y) {
      var b = el("button", { type: "button", class: "x3-chip" + (M.R.myear.indexOf(y) >= 0 ? " on" : ""), "data-x3mmy": y, onclick: function () { var i = M.R.myear.indexOf(y); if (i >= 0) M.R.myear.splice(i, 1); else M.R.myear.push(y); b.classList.toggle("on"); runView(); } }, y === "-" ? "(tanpa year)" : y);
      return b;
    }))));
  }
  function reqBody() { return { page: M.R.page, scope: M.R.scope, year: M.R.year, myear: M.R.myear }; }
  function runView() {
    var out = document.getElementById("x3mOut"), msg = document.getElementById("x3mVmsg"); if (!out) return;
    var seq = ++M.seq; if (msg) msg.textContent = "Memuat…";
    api("rcx3m/view", { method: "POST", body: reqBody() }).then(function (d) { if (seq !== M.seq) return; if (msg) msg.textContent = ""; M.rep = d; out.innerHTML = renderReport(d); })
      .catch(function (e) { if (seq !== M.seq) return; if (msg) msg.textContent = ""; clear(out).appendChild(el("div", { class: "x3-warn" }, e.message)); });
  }
  function exportXlsx() {
    var msg = document.getElementById("x3mVmsg"); if (msg) msg.textContent = "Membuat Excel…";
    fetch(BASE + "api/rcx3m/export", { method: "POST", credentials: "same-origin", headers: { "X-RCX": "1", "Content-Type": "application/json" }, body: JSON.stringify(reqBody()) })
      .then(function (r) { if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(j.error || "HTTP " + r.status); }); return r.blob(); })
      .then(function (b) { var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "BCPRC_Report_" + new Date().toISOString().slice(0, 10) + ".xlsx"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); if (msg) msg.textContent = ""; toast("Excel dibuat."); })
      .catch(function (e) { if (msg) msg.textContent = ""; toast(e.message, true); });
  }
  function pct(n, t) { return t ? (100 * n / t).toFixed(1) + "%" : "0%"; }
  function stamp(t) { return t ? String(t).slice(0, 16).replace("T", " ") : ""; }
  function renderReport(d) {
    var rep = d.report, mm = rep.matrixMeta || {}, h = "";
    var applyCol = d.settings && d.settings.colors;
    if (applyCol) { var r = document.documentElement; r.style.setProperty("--x3-working", applyCol.working); r.style.setProperty("--x3-release", applyCol.release); r.style.setProperty("--x3-delay", applyCol.delay); }
    h += '<div class="x3-note"><b>' + esc(d.page) + "</b> &middot; " + esc(d.scope) + " &middot; " + esc(rep.today) + " (" + esc(rep.weekHeaderToday) + ") &middot; " + num(rep.count) + " record</div>";
    if (mm.mode === "layout") {
      h += '<div class="x3-note">Susunan Model × Region oleh <b>admin</b>' + (d.by ? " (" + esc(d.by) + (d.at ? ", " + esc(stamp(d.at)) : "") + ")" : "") + ": <b>" + mm.rows + "</b> baris &middot; <b>" + num(mm.included) + "</b> record dihitung" + (mm.unassignedCount ? ' &middot; <b class="x3m-bad">' + num(mm.unassignedCount) + "</b> record belum masuk susunan" + (mm.showUnassigned ? " (baris “(belum disusun)”)" : " (disembunyikan, tidak ikut hitungan)") : ' &middot; <span class="x3m-good">semua record sudah tercakup</span>') + "</div>";
      if (mm.unassignedCount) h += '<details class="x3m-un"><summary>Lihat record yang belum disusun</summary>' + mm.unassigned.map(function (u) { return "<span>" + esc(u.group) + " · " + esc(u.region) + " <b>" + u.count + "</b></span>"; }).join("") + (mm.unassignedRest ? "<span>+ " + num(mm.unassignedRest) + " lainnya</span>" : "") + "</details>";
    } else h += '<div class="x3-warn">Admin belum menyusun Model × Region, jadi matriks di bawah dibentuk otomatis dari data (satu baris per kombinasi region tiap model). Admin: buka tab <b>Builder</b>.</div>';
    rep.template.blocks.forEach(function (b) {
      if (b.enabled === false) return;
      if (b.type === "kpi") h += "<h4>" + BLOCK_LABEL.kpi + "</h4>" + kpiHtml(rep.kpi);
      if (b.type === "matrix") h += "<h4>" + BLOCK_LABEL.matrix + "</h4>" + matrixHtml(rep);
      if (b.type === "remain") h += "<h4>" + BLOCK_LABEL.remain + "</h4>" + remainHtml(rep.remain);
      if (b.type === "issue") h += "<h4>" + BLOCK_LABEL.issue + "</h4><div>" + (esc(rep.issueText) || '<span class="x3-mute">-</span>') + "</div>";
      if (b.type === "comments") h += "<h4>" + BLOCK_LABEL.comments + " (" + rep.commentsTotal + ")</h4>" + commentsHtml(rep.comments);
      if (b.type === "detail") h += "<h4>" + BLOCK_LABEL.detail + "</h4>" + detailHtml(rep);
    });
    return h;
  }
  function kpiHtml(k) {
    function c(l, n, cls) { return '<div class="x3-kpi ' + cls + '"><b>' + num(n) + "</b><span>" + l + (cls !== "x3-d" && l !== "Total" ? " &middot; " + pct(n, k.total) : "") + "</span></div>"; }
    return '<div class="x3-kpis">' + c("Working", k.working, "x3-w") + c("Processing", k.processing, "x3-w") + c("Complete", k.complete, "x3-r") + c("Total", k.total, "") + c("Delay", k.delay, "x3-d") + "</div>";
  }
  function matrixHtml(rep) {
    if (!rep.matrix.length) return '<div class="x3-mute">Tidak ada data pada filter ini.</div>';
    var h = '<div class="x3-scroll"><table class="x3-t" id="x3mMatrix"><thead><tr><th rowspan="2">Model</th><th rowspan="2">Region</th>' + rep.cols.map(function (c) { return '<th colspan="3" class="' + (c.current ? "x3-cur" : "") + '">' + esc(c.label) + "</th>"; }).join("") + "</tr><tr>" + rep.cols.map(function () { return '<th class="x3-w">Working</th><th class="x3-w">Process</th><th class="x3-r">Complete</th>'; }).join("") + "</tr></thead><tbody>";
    rep.matrix.forEach(function (m) { h += '<tr><td class="l">' + esc(m.group) + '</td><td class="l">' + esc(m.region) + "</td>" + rep.cols.map(function (c) { var x = m.cells[c.key] || {}; return '<td class="x3-w">' + (x.working || "") + '</td><td class="x3-w">' + (x.processing || "") + '</td><td class="x3-r">' + (x.complete || "") + "</td>"; }).join("") + "</tr>"; });
    h += '<tr><th colspan="2">Total</th>' + rep.cols.map(function (c) { var t = rep.totals[c.key]; return "<th>" + t.working + "</th><th>" + t.processing + "</th><th>" + t.complete + "</th>"; }).join("") + '</tr><tr><th colspan="2">%</th>' + rep.cols.map(function (c) { var t = rep.totals[c.key], s = t.working + t.processing + t.complete; return "<th>" + pct(t.working, s) + "</th><th></th><th>" + pct(t.complete, s) + "</th>"; }).join("") + "</tr></tbody></table></div>";
    return h;
  }
  function remainHtml(rm) {
    var dl = function (d) { return d ? d.slice(5).replace("-", "/") : "-"; };
    return '<div class="x3-scroll"><table class="x3-t"><thead><tr><th>Teams</th><th>Remain Unfinished Role ' + dl(rm.prevDay) + "</th><th>Remain Unfinished Role " + dl(rm.today) + '</th><th class="x3-cur">Diff.</th></tr></thead><tbody>' + rm.rows.map(function (t) {
      var d = t.prev == null ? null : t.now - t.prev;
      return '<tr><td class="l">' + esc(t.label) + "</td><td>" + (t.prev == null ? "-" : t.prev) + "</td><td>" + t.now + '</td><td class="' + (d > 0 ? "x3-up" : d < 0 ? "x3-down" : "") + '">' + (d == null ? "-" : d) + "</td></tr>";
    }).join("") + "</tbody></table></div>" + (rm.rows.some(function (t) { return t.prev == null; }) ? '<div class="x3-note">Snapshot hari sebelumnya belum ada; Diff muncul mulai hari berikutnya.</div>' : "");
  }
  function commentsHtml(list) {
    return list.length ? '<div class="x3-scroll" style="max-height:300px"><table class="x3-t"><thead><tr><th>Model</th><th>Role</th><th>Team (Department)</th><th>Comment</th><th>Oleh</th></tr></thead><tbody>' + list.map(function (c) { return '<tr><td class="l">' + esc(c.model) + '</td><td class="l">' + esc(c.teamLabel) + '</td><td class="l">' + esc(c.deptLabel) + '</td><td class="l" style="white-space:normal">' + esc(c.text) + "</td><td>" + esc(c.by) + "</td></tr>"; }).join("") + "</tbody></table></div>" : '<div class="x3-mute">Belum ada comment pada model di filter ini.</div>';
  }
  function detailHtml(rep) {
    var cls = { complete: "x3-r", working: "x3-w", processing: "x3-w" };
    return '<div class="x3-scroll" style="max-height:420px"><table class="x3-t"><thead><tr><th>MP Model Suffix</th><th>Group</th><th>Region</th><th>Year</th><th>Due</th><th>Week</th><th>Delay days</th><th>Status</th><th>Change No</th><th>Remain roles</th></tr></thead><tbody>' + rep.detail.map(function (x) {
      return '<tr><td class="l">' + esc(x.suffix) + "</td><td>" + esc(x.group) + "</td><td>" + esc(x.region) + "</td><td>" + esc(x.year || "-") + "</td><td>" + esc(x.due) + "</td><td>" + esc(x.week) + '</td><td class="' + (x.delay ? "x3-d" : "") + '">' + (x.delayDays || "") + '</td><td class="' + (x.delay ? "x3-d" : cls[x.status]) + '">' + esc(x.status) + (x.delay ? " (delay)" : "") + "</td><td>" + esc(x.changeNo) + "</td><td>" + x.remainRoles + "</td></tr>";
    }).join("") + "</tbody></table></div>" + '<div class="x3-note">Tampil ' + rep.detail.length + " dari " + rep.detailTotal + " baris (Excel memuat semua).</div>";
  }

  /* ================= BUILDER ================= */
  var snapOf = function (L) { return JSON.stringify({ r: L.rows.map(function (r) { return [r.model, r.regions]; }), u: L.showUnassigned !== false }); };
  var tplSnap = function (t) { return JSON.stringify(t); };
  function normTpl(t) {
    var by = {}; (t.blocks || []).forEach(function (b) { by[b.type] = b; });
    var blocks = (t.blocks || []).filter(function (b) { return BLOCK_LABEL[b.type]; }).map(function (b) { return { type: b.type, enabled: b.enabled !== false }; });
    BLOCK_ORDER.forEach(function (k) { if (!by[k]) blocks.push({ type: k, enabled: false }); });
    return { blocks: blocks, weeksBack: t.weeksBack, weeksFwd: t.weeksFwd, kpiScope: t.kpiScope === "all" ? "all" : "thisWeek", hideWorkingPast: false };
  }
  function openBuild() {
    var host = document.getElementById("x3m-build"); if (!host) return;
    if (!M.palette && !host.getAttribute("data-built")) clear(host).appendChild(el("div", { class: "x3-mute" }, "Memuat Builder…"));
    Promise.all([api("rcx3m/layout"), api("rcx3m/palette?scope=" + M.pscope).catch(function (e) { M.pwarn = e.message; return null; }), api("rcx3/settings").catch(function () { return null; })]).then(function (z) {
      if (M.mode !== "build") return;
      M.admin = !!z[0].isAdmin; M.layout = clone(z[0].layout); M.layout.rows.forEach(function (r) { r.id = r.id || uid(); }); M.saved = snapOf(M.layout); M.meta = { by: z[0].by, at: z[0].at };
      if (z[1]) { M.palette = z[1]; M.pwarn = ""; }
      if (z[2]) { M.settings = z[2].settings; M.tpl = normTpl(clone(z[2].settings.template)); M.tplSaved = tplSnap(M.tpl); }
      M.active = null; drawBuilder();
    }).catch(function (e) { if (M.mode === "build") clear(host).appendChild(el("div", { class: "x3-warn" }, "Builder gagal dimuat: " + e.message)); });
  }
  function reloadPalette() {   /* ganti scope palette: susunan yang belum disimpan TIDAK ikut dimuat ulang */
    api("rcx3m/palette?scope=" + M.pscope).then(function (p) { M.palette = p; M.pwarn = ""; drawBuilder(); }).catch(function (e) { M.pwarn = e.message; drawBuilder(); });
  }
  function chip(kind, key, label, count) {
    var c = el("span", { class: "x3m-chip " + kind, draggable: M.admin ? "true" : null, "data-x3mk": key, title: M.admin ? "Seret ke susunan di kanan (atau klik)" : label }, label, count != null ? el("i", null, num(count)) : null);
    if (M.admin) {
      c.addEventListener("dragstart", function (e) { M.drag = kind + ":" + key; try { e.dataTransfer.setData("text/plain", M.drag); e.dataTransfer.effectAllowed = "copyMove"; } catch (_) { /* IE */ } });
      c.addEventListener("dragend", function () { M.drag = null; clearOver(); });
      c.addEventListener("click", function () { onChip(kind, key); });
    }
    return c;
  }
  function drawBuilder() {
    var host = clear(document.getElementById("x3m-build")), a = M.admin, pal = M.palette;
    host.setAttribute("data-built", "1");
    if (!a) host.appendChild(el("div", { class: "x3-warn" }, "Anda bukan admin: susunan hanya bisa dilihat. Minta admin (env BCPRC_ADMINS) untuk mengubahnya."));
    var left = el("div", { class: "x3m-pal" });
    left.appendChild(el("div", { class: "x3m-palh" }, "Sumber palette"));
    var ps = el("select", { onchange: function () { M.pscope = ps.value; reloadPalette(); } }, SCOPES.map(function (s) { return el("option", { value: s[0], selected: s[0] === M.pscope }, s[1]); })); left.appendChild(ps);
    left.appendChild(el("div", { class: "x3m-palh" }, "Model"));
    left.appendChild(el("div", { class: "x3m-chips", id: "x3mPalM" }, pal ? pal.groups.map(function (g) { return chip("m", g.key, g.key, g.count); }) : el("span", { class: "x3-mute" }, "palette belum tersedia")));
    left.appendChild(el("div", { class: "x3m-palh" }, "Region"));
    left.appendChild(el("div", { class: "x3m-chips", id: "x3mPalR" }, pal ? pal.regions.map(function (r) { return chip("r", r.key, r.label, r.count); }) : null));
    left.appendChild(el("div", { class: "x3-note" }, "Angka = jumlah record (MP + Dev BOM, scope terpilih). Seret chip, atau klik: Model = baris baru, Region = ditambahkan ke baris yang disorot."));
    if (M.pwarn) left.appendChild(el("div", { class: "x3-warn" }, "Palette gagal dimuat: " + M.pwarn));
    var canvas = el("div", { class: "x3m-canvas", id: "x3mCanvas" });
    canvas.addEventListener("dragover", function (e) { if (!M.drag || !M.admin) return; e.preventDefault(); markOver(e); });
    canvas.addEventListener("dragleave", function (e) { if (!e.relatedTarget || !canvas.contains(e.relatedTarget)) clearOver(); });
    canvas.addEventListener("drop", function (e) { e.preventDefault(); clearOver(); var d = M.drag; M.drag = null; if (d) onDrop(d, e); });
    canvas.addEventListener("click", function (e) {
      var rm = e.target.closest && e.target.closest("[data-x3mrm]"), row = e.target.closest && e.target.closest(".x3m-row");
      if (rm && M.admin) { removeFrom(row.getAttribute("data-id"), rm.getAttribute("data-x3mrm"), rm.getAttribute("data-k")); return; }
      if (row) { M.active = row.getAttribute("data-id"); [].forEach.call(canvas.querySelectorAll(".x3m-row"), function (r) { r.classList.toggle("active", r === row); }); }
    });
    var right = el("div", null, el("div", { class: "x3-note", style: "margin:0 0 8px" }, "Satu baris = ", el("b", null, "Model"), " (kiri) × ", el("b", null, "Region"), " (kanan, boleh lebih dari satu; kosong = semua region). Qty report dihitung dari baris-baris ini. Tiap record masuk ke baris ", el("b", null, "pertama"), " yang cocok, jadi taruh baris yang lebih spesifik di atas."), canvas, el("div", { id: "x3mSum" }), el("div", { class: "x3-row", id: "x3mAct", style: "margin-top:10px" }));
    var card = el("div", { class: "x3-card x3-form" }, el("h3", null, "Susunan Model × Region ", el("span", { class: "x3-mute", style: "font-weight:400" }, M.meta.at ? "(terakhir disimpan " + stamp(M.meta.at) + (M.meta.by ? " oleh " + M.meta.by : "") + ")" : "(belum pernah disimpan)")), el("div", { class: "x3m-grid" }, left, right));
    host.appendChild(card);
    host.appendChild(tplCard());
    refreshRows();
  }
  /* --- hitung qty per baris dari palette.cross (aturan sama dengan server: baris pertama yang cocok) --- */
  function assign() {
    if (!M.palette) return null;
    var rows = M.layout.rows, cnt = rows.map(function () { return 0; }), un = 0, total = 0;
    Object.keys(M.palette.cross).forEach(function (g) { var o = M.palette.cross[g]; Object.keys(o).forEach(function (rg) { var k = o[rg], at = -1; total += k; for (var i = 0; i < rows.length; i++) { var r = rows[i]; if (r.model === g && (!r.regions.length || r.regions.indexOf(rg) >= 0)) { at = i; break; } } if (at < 0) un += k; else cnt[at] += k; }); });
    return { cnt: cnt, un: un, total: total };
  }
  function regLabel(key) { var r = M.palette && M.palette.regions.filter(function (x) { return x.key === key; })[0]; return r ? r.label : key === NONE ? "(tanpa region)" : key; }
  function rowEl(r, i, as) {
    var row = el("div", { class: "x3m-row" + (M.active === r.id ? " active" : ""), "data-id": r.id });
    var handle = el("span", { class: "x3m-handle", draggable: M.admin ? "true" : null, title: "Seret untuk mengurutkan" }, "⋮⋮");
    if (M.admin) {
      handle.addEventListener("dragstart", function (e) { M.drag = "row:" + r.id; try { e.dataTransfer.setData("text/plain", M.drag); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setDragImage(row, 10, 10); } catch (_) { /* IE */ } });
      handle.addEventListener("dragend", function () { M.drag = null; clearOver(); });
    }
    var ms = el("div", { class: "x3m-slot model", "data-slot": "model" }, r.model ? el("span", { class: "x3m-chip m" }, r.model, M.admin ? el("button", { type: "button", "data-x3mrm": "m", "data-k": r.model, title: "Kosongkan model" }, "×") : null) : el("span", { class: "x3m-ph" }, "Seret Model ke sini"));
    var rs = el("div", { class: "x3m-slot region", "data-slot": "region" }, r.regions.length ? r.regions.map(function (k) { return el("span", { class: "x3m-chip r" }, regLabel(k), M.admin ? el("button", { type: "button", "data-x3mrm": "r", "data-k": k, title: "Hapus region" }, "×") : null); }) : el("span", { class: "x3m-ph" }, r.model ? "Semua region (seret Region ke sini untuk membatasi)" : "Seret Region ke sini"));
    var q = as ? as.cnt[i] : null;
    row.appendChild(handle); row.appendChild(ms); row.appendChild(el("span", { class: "x3m-arrow" }, "→")); row.appendChild(rs);
    row.appendChild(el("span", { class: "x3m-qty" }, q == null ? "–" : num(q), el("small", null, "record")));
    row.appendChild(M.admin ? el("button", { type: "button", class: "x3-link bad", title: "Hapus baris", onclick: function () { M.layout.rows.splice(i, 1); refreshRows(); } }, "×") : el("span"));
    if (!r.model) row.appendChild(el("div", { class: "x3m-rowwarn" }, "⚠ Belum ada Model: baris ini tidak ikut disimpan."));
    else if (M.palette && !M.palette.groups.some(function (g) { return g.key === r.model; })) row.appendChild(el("div", { class: "x3m-rowwarn" }, "⚠ Model “" + r.model + "” tidak ada di data scope ini (qty 0). Cek Settings › Group model."));
    return row;
  }
  function refreshRows() {
    var canvas = document.getElementById("x3mCanvas"); if (!canvas) return;
    var as = assign(), rows = M.layout.rows;
    clear(canvas); canvas.appendChild(el("div", { class: "x3m-head" }, el("span"), el("span", null, "Model"), el("span"), el("span", null, "Region"), el("span", { style: "text-align:right" }, "Qty"), el("span")));
    rows.forEach(function (r, i) { canvas.appendChild(rowEl(r, i, as)); });
    if (M.admin) canvas.appendChild(el("div", { class: "x3m-new", "data-zone": "new" }, "Seret Model ke sini untuk menambah baris baru"));
    var sum = clear(document.getElementById("x3mSum")), dirty = snapOf(M.layout) !== M.saved;
    if (as) sum.appendChild(el("div", { class: "x3m-sum" }, el("span", null, "Tercakup susunan: ", el("b", null, num(as.total - as.un)), " dari ", el("b", null, num(as.total)), " record"), el("span", { class: as.un ? "x3m-bad" : "x3m-good" }, as.un ? "Belum disusun: " + num(as.un) + " record" : "Semua record tercakup"), dirty ? el("span", { class: "x3-mute" }, "● ada perubahan belum disimpan") : null));
    var act = clear(document.getElementById("x3mAct")), d = !M.admin;
    var un = el("input", { type: "checkbox", checked: M.layout.showUnassigned !== false, disabled: d, onchange: function () { M.layout.showUnassigned = un.checked; refreshRows(); } });
    act.appendChild(el("button", { type: "button", class: "x3-btn", disabled: d, onclick: function () { var r = { id: uid(), model: "", regions: [] }; M.layout.rows.push(r); M.active = r.id; refreshRows(); } }, "+ Tambah baris"));
    act.appendChild(el("button", { type: "button", class: "x3-btn", disabled: d || !M.palette, onclick: seedFromData }, "Isi awal dari data"));
    act.appendChild(el("button", { type: "button", class: "x3-btn", disabled: d || !rows.length, onclick: function () { if (window.confirm && !window.confirm("Kosongkan semua baris susunan?")) return; M.layout.rows = []; M.active = null; refreshRows(); } }, "Kosongkan"));
    act.appendChild(el("label", { style: "text-transform:none;letter-spacing:0;margin:0" }, un, " Tampilkan baris “(belum disusun)” di report"));
    act.appendChild(el("span", { class: "x3-sp", style: "flex:1" }));
    act.appendChild(el("button", { type: "button", class: "x3-btn", disabled: d || !dirty, onclick: function () { openBuild(); } }, "Batalkan perubahan"));
    act.appendChild(el("button", { type: "button", class: "x3-btn pri", "data-x3m": "save", disabled: d || !dirty, onclick: saveLayout }, "Simpan susunan"));
  }
  function onChip(kind, key) {
    if (kind === "m") { var r = { id: uid(), model: key, regions: [] }; M.layout.rows.push(r); M.active = r.id; refreshRows(); return; }
    var rows = M.layout.rows, t = rows.filter(function (x) { return x.id === M.active; })[0] || rows[rows.length - 1];
    if (!t) { toast("Buat baris dulu: klik/seret Model, atau “+ Tambah baris”.", true); return; }
    addRegion(t.id, key);
  }
  function rowById(id) { return M.layout.rows.filter(function (r) { return r.id === id; })[0]; }
  function addRegion(id, key) { var r = rowById(id); if (!r) return; if (r.regions.indexOf(key) < 0) r.regions.push(key); M.active = id; refreshRows(); }
  function removeFrom(id, what, key) { var r = rowById(id); if (!r) return; if (what === "m") r.model = ""; else r.regions = r.regions.filter(function (k) { return k !== key; }); refreshRows(); }
  function markOver(e) {
    clearOver(); var row = e.target.closest(".x3m-row"), zone = e.target.closest(".x3m-new");
    if (row) row.classList.add("over"); else if (zone) zone.classList.add("over");
  }
  function clearOver() { [].forEach.call(document.querySelectorAll("#x3mCanvas .over"), function (n) { n.classList.remove("over"); }); }
  function onDrop(d, e) {
    var i = d.indexOf(":"), kind = d.slice(0, i), key = d.slice(i + 1), row = e.target.closest(".x3m-row"), rid = row ? row.getAttribute("data-id") : null;
    if (kind === "m") { if (rid) { var r = rowById(rid); if (r) { r.model = key; M.active = rid; } } else { var nr = { id: uid(), model: key, regions: [] }; M.layout.rows.push(nr); M.active = nr.id; } refreshRows(); }
    else if (kind === "r") { if (rid) addRegion(rid, key); else toast("Seret Region ke salah satu baris (kotak kanan).", true); }
    else if (kind === "row") {
      var rows = M.layout.rows, from = -1; rows.forEach(function (x, k) { if (x.id === key) from = k; }); if (from < 0) return;
      var it = rows.splice(from, 1)[0], at = rows.length;
      if (rid && rid !== key) { var idx = -1; rows.forEach(function (x, k) { if (x.id === rid) idx = k; }); var rc = row.getBoundingClientRect(); at = idx + (e.clientY < rc.top + rc.height / 2 ? 0 : 1); }
      else if (rid === key) at = from;
      rows.splice(at, 0, it); refreshRows();
    }
  }
  function seedFromData() {
    if (!M.palette) return;
    if (M.layout.rows.length && window.confirm && !window.confirm("Ganti susunan saat ini dengan 1 baris per Model (semua region)?")) return;
    M.layout.rows = M.palette.groups.map(function (g) { return { id: uid(), model: g.key, regions: [] }; }); M.active = null; refreshRows();
    toast("Baris awal dibuat dari data. Batasi Region per baris lalu simpan.");
  }
  function saveLayout() {
    api("rcx3m/layout", { method: "PUT", body: { layout: M.layout } }).then(function (d) {
      M.layout = clone(d.layout); M.saved = snapOf(M.layout); M.meta = { by: "Anda", at: d.at }; M.active = null;
      toast("Susunan disimpan (" + d.layout.rows.length + " baris)" + (d.dropped ? ", " + d.dropped + " baris tanpa Model dibuang" : "") + "."); drawBuilder();
    }).catch(function (e) { toast(e.message, true); });
  }

  /* --- blok report & minggu (template) --- */
  function tplCard() {
    var a = M.admin, t = M.tpl;
    if (!t) return el("div", { class: "x3-card x3-form" }, el("h3", null, "Blok report & kolom minggu"), el("div", { class: "x3-warn" }, "Pengaturan template gagal dimuat."));
    var list = el("div");
    t.blocks.forEach(function (b, i) {
      list.appendChild(el("div", { class: "x3m-blk" + (b.enabled ? "" : " off") },
        el("button", { type: "button", class: "x3-link", disabled: !a || i === 0, onclick: function () { t.blocks.splice(i - 1, 0, t.blocks.splice(i, 1)[0]); redrawTpl(); } }, "▲"),
        el("button", { type: "button", class: "x3-link", disabled: !a || i === t.blocks.length - 1, onclick: function () { t.blocks.splice(i + 1, 0, t.blocks.splice(i, 1)[0]); redrawTpl(); } }, "▼"),
        el("span", { class: "l" }, BLOCK_LABEL[b.type]),
        el("label", { style: "text-transform:none;letter-spacing:0;margin:0" }, el("input", { type: "checkbox", checked: b.enabled, disabled: !a, onchange: function (e) { b.enabled = e.target.checked; redrawTpl(); } }), " aktif")));
    });
    var wb = el("input", { type: "number", min: "0", max: "8", value: String(t.weeksBack), disabled: !a, onchange: function () { t.weeksBack = Math.max(0, Math.min(8, parseInt(wb.value, 10) || 0)); refreshTplSave(); } });
    var wf = el("input", { type: "number", min: "0", max: "12", value: String(t.weeksFwd), disabled: !a, onchange: function () { t.weeksFwd = Math.max(0, Math.min(12, parseInt(wf.value, 10) || 0)); refreshTplSave(); } });
    var ks = el("select", { disabled: !a, onchange: function () { t.kpiScope = ks.value; refreshTplSave(); } }, el("option", { value: "thisWeek", selected: t.kpiScope !== "all" }, "Minggu ini"), el("option", { value: "all", selected: t.kpiScope === "all" }, "Semua baris di susunan"));
    var dirty = tplSnap(t) !== M.tplSaved;
    return el("div", { class: "x3-card x3-form", id: "x3mTpl" }, el("h3", null, "Blok report & kolom minggu ", el("span", { class: "x3-mute", style: "font-weight:400" }, "(urutan blok = urutan di View & Excel)")),
      list, el("div", { class: "x3-row", style: "margin-top:8px" }, el("div", null, el("label", null, "Minggu ke belakang"), wb), el("div", null, el("label", null, "Minggu ke depan"), wf), el("div", null, el("label", null, "Scope KPI"), ks),
        el("button", { type: "button", class: "x3-btn pri", id: "x3mTplSave", disabled: !a || !dirty, onclick: saveTpl }, "Simpan blok & minggu")));
  }
  var tplBusy = false;
  function redrawTpl() { var o = document.getElementById("x3mTpl"); if (!o || !o.parentNode || tplBusy) return; tplBusy = true; try { o.parentNode.replaceChild(tplCard(), o); } finally { tplBusy = false; } }
  function refreshTplSave() { var b = document.getElementById("x3mTplSave"); if (b && M.tpl) b.disabled = !M.admin || tplSnap(M.tpl) === M.tplSaved; }
  function saveTpl() {
    api("rcx3/settings", { method: "PUT", body: { template: M.tpl } }).then(function (d) { M.settings = d.settings; M.tpl = normTpl(clone(d.settings.template)); M.tplSaved = tplSnap(M.tpl); redrawTpl(); toast("Blok & minggu disimpan untuk semua user."); }).catch(function (e) { toast(e.message, true); });
  }

  /* ---------------- init ---------------- */
  document.addEventListener("bcprc:page-changed", function (e) { if (e.detail && e.detail.page === "rcx3") { schedule(); if (M.mode === "view") runView(); } });
  window.__x3m = { M: M, sync: sync, assign: assign };
  schedule();
})();
