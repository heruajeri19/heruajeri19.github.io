/* rcx6-ui.js - [BCPRC v6]
   (1) Dialog Data Sync: dropdown "Year (quick-fill)" + tanggal From/To terisi default 1 Jan - 31 Des tahun berjalan.
   (2) Dashboard: bar "Dashboard filter" (Year quick-fill + From/To Due Date BOM) di ATAS dashboard, berlaku untuk semua info dashboard.
   Menempel tanpa mengubah app.js / dashboard.js / rcx.js. Pilihan dashboard disimpan di cookie bcprc_drange (dibaca server: rcx6.js). */
(function () {
  "use strict";
  if (window.__x6) return;
  var DR = "bcprc_drange", S = { years: [], range: null, loaded: false };

  /* ---------------- util ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function pad(n) { return String(n).padStart(2, "0"); }
  function curYear() { return new Date(Date.now() + 7 * 3600e3).getUTCFullYear(); }   // tahun WIB, sama dengan server
  function yr(y) { return { from: y + "-01-01", to: y + "-12-31" }; }
  function getCookie(n) { var m = document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)")); try { return m ? decodeURIComponent(m[1]) : ""; } catch (e) { return ""; } }
  function setCookie(n, v) { document.cookie = n + "=" + encodeURIComponent(v) + "; path=/; max-age=31536000; SameSite=Lax"; }
  function validDay(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); if (!m) return false; var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]; }
  function parse(v) {
    if (v === "all") return { all: true };
    var m = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/.exec(v || "");
    return m && validDay(m[1]) && validDay(m[2]) && m[1] <= m[2] ? { from: m[1], to: m[2] } : null;
  }
  function token(r) { return r.all ? "all" : r.from + ".." + r.to; }
  function fullYearOf(r) { if (!r || r.all) return ""; var y = r.from.slice(0, 4); return r.from === y + "-01-01" && r.to === y + "-12-31" ? y : ""; }
  function el(tag, props) {
    var n = document.createElement(tag), kids = Array.prototype.slice.call(arguments, 2);
    if (props) for (var k in props) { var v = props[k]; if (v == null || v === false) continue; if (k === "class") n.className = v; else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), v); else if (k === "value" || k === "selected" || k === "checked" || k === "disabled") n[k] = v; else n.setAttribute(k, v === true ? "" : v); }
    (function add(l) { l.forEach(function (c) { if (c == null || c === false) return; if (Array.isArray(c)) return add(c); n.appendChild(c && c.nodeType ? c : document.createTextNode(String(c))); }); })(kids);
    return n;
  }
  function yearList(extra) {
    var set = {}, cy = curYear(); [cy - 1, cy, cy + 1].concat(S.years || [], extra || []).forEach(function (y) { y = +y; if (y >= 2000 && y <= 2100) set[y] = 1; });
    return Object.keys(set).map(Number).sort(function (a, b) { return b - a; });
  }
  function loadYears() {
    if (S.loaded) return Promise.resolve();
    return fetch("api/rcx/years", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (d) { S.years = (d && d.years) || []; S.loaded = true; }).catch(function () { S.loaded = true; });
  }

  var css = ".x6-wrap{padding-bottom:0!important}.x6-bar{display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px 14px;padding:10px 14px;margin:0 0 12px;border:1px solid var(--line,#26324f);border-radius:12px;background:var(--surface-2,var(--card,#1d222b));color:var(--text,#e6e9ef);font-size:var(--fs-sm,12px)}" +
    ".x6-t{font-weight:800;font-size:var(--fs-xs,11px);letter-spacing:.05em;text-transform:uppercase;color:var(--text-mute,var(--muted,#8a93a3));align-self:center;margin-right:2px}" +
    ".x6-f{display:flex;flex-direction:column;gap:3px}.x6-f>span{font-size:var(--fs-xs,11px);font-weight:700;color:var(--text-mute,var(--muted,#8a93a3))}" +
    ".x6-bar select,.x6-bar input[type=date]{font:inherit;padding:6px 9px;border:1px solid var(--line,#26324f);border-radius:8px;background:var(--surface,var(--card,#171b22));color:var(--text,#e6e9ef);min-width:120px}" +
    ".x6-btn{font:inherit;font-weight:700;padding:6px 12px;border:1px solid var(--line,#26324f);border-radius:8px;background:var(--surface,var(--card,#171b22));color:var(--text,#e6e9ef);cursor:pointer}.x6-btn:hover{border-color:var(--accent,#4f8cff);color:var(--accent,#4f8cff)}" +
    ".x6-sum{flex:1;min-width:200px;color:var(--text-mute,var(--muted,#8a93a3));font-size:var(--fs-xs,11px);align-self:center}.x6-sum b{color:var(--text,#e6e9ef)}.x6-err{color:var(--red,#ef4444);font-weight:700}" +
    "html[data-x6-page=\"dashboard\"] #rcxYear{display:none!important}" +
    ".x6-sync-note{font-size:var(--fs-xs,11px);color:var(--text-mute,var(--muted,#8a93a3));margin-top:6px}";
  (function () { var s = document.createElement("style"); s.id = "x6Css"; s.textContent = css; document.head.appendChild(s); })();

  /* ================= (2) DASHBOARD FILTER ================= */
  function initRange() {
    var r = parse(getCookie(DR));
    if (!r) {   // pertama kali: ikuti Year di header (bila ada), selain itu tahun berjalan penuh
      var y = getCookie("bcprc_year");
      r = y === "all" ? { all: true } : /^\d{4}$/.test(y) ? yr(y) : yr(String(curYear()));
      setCookie(DR, token(r));
    }
    S.range = r;
  }
  function labelOf(r) { return r.all ? "all time" : r.from + " \u2192 " + r.to; }
  function paintBar() {
    var bar = $("#x6Bar"); if (!bar) return;
    var r = S.range, ys = yearList(r.all ? [] : [r.from.slice(0, 4), r.to.slice(0, 4)]), cur = r.all ? "all" : (fullYearOf(r) || "custom");
    var sel = $("#x6Year"), opts = [el("option", { value: "all", selected: cur === "all" }, "All time")].concat(ys.map(function (y) { return el("option", { value: String(y), selected: cur === String(y) }, String(y)); }));
    if (cur === "custom") opts.push(el("option", { value: "custom", selected: true }, "Custom"));
    sel.textContent = ""; opts.forEach(function (o) { sel.appendChild(o); });
    $("#x6From").value = r.all ? "" : r.from; $("#x6To").value = r.all ? "" : r.to;
    var sum = $("#x6Sum"); sum.className = "x6-sum"; sum.textContent = ""; sum.appendChild(document.createTextNode("Due Date BOM: ")); sum.appendChild(el("b", null, labelOf(r))); sum.appendChild(document.createTextNode(" \u00b7 applies to every card and chart below"));
    patchLabels();
  }
  function apply(r) {
    S.range = r; setCookie(DR, token(r)); paintBar();
    if (typeof window.__bcprcDashboardShow === "function") window.__bcprcDashboardShow();
  }
  function err(msg) { var sum = $("#x6Sum"); if (!sum) return; sum.className = "x6-sum x6-err"; sum.textContent = msg; }
  function onDates() {
    var f = $("#x6From").value, t = $("#x6To").value;
    if (!f && !t) return;                       // belum lengkap
    if (!validDay(f) || !validDay(t)) return err("Fill both dates (From and To).");
    if (f > t) return err("From must be on or before To.");
    apply({ from: f, to: t });
  }
  function mountBar(tries) {
    if ($("#x6Bar")) return;
    var root = document.getElementById("dashRoot");
    if (!root || !root.parentNode) { if (tries < 60) setTimeout(function () { mountBar(tries + 1); }, 250); return; }
    var wrap = el("div", { class: "wrap x6-wrap", id: "x6Wrap" }, el("div", { class: "x6-bar", id: "x6Bar" },
      el("span", { class: "x6-t" }, "Dashboard filter"),
      el("label", { class: "x6-f" }, el("span", null, "Year (quick-fill)"), el("select", { id: "x6Year", onchange: function (e) { var v = e.target.value; if (v === "all") apply({ all: true }); else if (/^\d{4}$/.test(v)) apply(yr(v)); } })),
      el("label", { class: "x6-f" }, el("span", null, "Due Date BOM \u2014 From"), el("input", { type: "date", id: "x6From", onchange: onDates })),
      el("label", { class: "x6-f" }, el("span", null, "To"), el("input", { type: "date", id: "x6To", onchange: onDates })),
      el("button", { type: "button", class: "x6-btn", id: "x6ThisYear", title: "Full current year", onclick: function () { apply(yr(String(curYear()))); } }, "This year"),
      el("button", { type: "button", class: "x6-btn", id: "x6AllTime", onclick: function () { apply({ all: true }); } }, "All time"),
      el("span", { class: "x6-sum", id: "x6Sum" })));
    root.parentNode.insertBefore(wrap, root);
    paintBar(); loadYears().then(paintBar);
  }
  /* label statistik "Delayed models (all time)" ikut rentang (dashboard.js merender ulang seluruh dashRoot tiap refresh) */
  function patchLabels() {
    var root = document.getElementById("dashRoot"); if (!root || !S.range) return;
    var txt = "Delayed models (" + (S.range.all ? "all time" : "in range") + ")";
    [].slice.call(root.querySelectorAll(".stat-lbl")).forEach(function (l) { if (/^Delayed models \((all time|in range)\)$/.test((l.textContent || "").trim()) && l.textContent !== txt) l.textContent = txt; });
  }
  function watchDash(tries) {
    var root = document.getElementById("dashRoot");
    if (!root) { if (tries < 60) setTimeout(function () { watchDash(tries + 1); }, 250); return; }
    new MutationObserver(patchLabels).observe(root, { childList: true, subtree: true });
  }

  /* ================= (1) DIALOG DATA SYNC: quick-fill Year ================= */
  function fillSync(body) {
    var from = $("#sFrom", body), to = $("#sTo", body); if (!from || !to || $("#x6SyncYear", body)) return;
    var cell = from.parentNode, grid = cell && cell.parentNode; if (!grid) return;
    var cy = curYear(), sel = el("select", { id: "x6SyncYear" });
    function paintOpts(pick) {
      sel.textContent = "";
      yearList().forEach(function (y) { sel.appendChild(el("option", { value: String(y), selected: String(y) === pick }, String(y))); });
      sel.appendChild(el("option", { value: "custom", selected: pick === "custom" }, "Custom"));
    }
    function sync() { var f = from.value, t = to.value, y = f && f.slice(0, 4); paintOpts(f && t && f === y + "-01-01" && t === y + "-12-31" ? y : "custom"); }
    var label = el("label", null, "Year (quick-fill)");
    grid.insertBefore(el("div", null, label, sel), grid.firstChild);
    try { grid.style.gridTemplateColumns = "minmax(120px,.8fr) 1fr 1fr"; } catch (e) { /* abaikan */ }
    var r0 = yr(String(cy)); from.value = r0.from; to.value = r0.to; paintOpts(String(cy));
    sel.addEventListener("change", function () { if (/^\d{4}$/.test(sel.value)) { var r = yr(sel.value); from.value = r.from; to.value = r.to; } });
    from.addEventListener("change", sync); to.addEventListener("change", sync);
    var note = el("div", { class: "x6-sync-note", id: "x6SyncNote" }, "Default = the full year (1 Jan \u2013 31 Dec). Pick another year to refill both dates, or edit the dates for a custom range.");
    if (grid.nextSibling) grid.parentNode.insertBefore(note, grid.nextSibling); else grid.parentNode.appendChild(note);
    loadYears().then(function () { var cur = sel.value; paintOpts(cur); });
  }
  function watchDialog(tries) {
    var body = document.getElementById("dlgBody");
    if (!body) { if (tries < 60) setTimeout(function () { watchDialog(tries + 1); }, 250); return; }
    new MutationObserver(function () { try { fillSync(body); } catch (e) { /* jangan ganggu dialog */ } }).observe(body, { childList: true });
    fillSync(body);
  }

  /* ---------------- init ---------------- */
  document.addEventListener("bcprc:page-changed", function (e) { var p = e && e.detail && e.detail.page; if (p) document.documentElement.setAttribute("data-x6-page", p); });
  initRange();                               // sinkron, sebelum init sidebar -> request dashboard pertama sudah membawa cookie
  function boot() { mountBar(0); watchDash(0); watchDialog(0); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.__x6 = { S: S, apply: apply, parse: parse, token: token };
})();
