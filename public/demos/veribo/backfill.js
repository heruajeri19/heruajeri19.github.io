// public/backfill.js  -  Sync by model year + Daily | Audit list.                         (v3)
// Loaded AFTER script.js and methods.js. Adds DOM and wraps a few existing functions; script.js is not modified.
(function () {
  "use strict";
  if (window.BFX) return;
  var BFX = window.BFX = { batch: localStorage.getItem("bfBatch") === "audit" ? "audit" : "daily", years: null, sel: {}, mode: "date", sum: null, sumAt: 0, cfg: null };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var h = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var toast = function (m, ok) { try { showToast(m, ok); } catch (_) { alert(m); } };
  var isAdm = function () { try { return isAdminUser(); } catch (_) { return false; } };
  var canSync = function () { try { return hasPerm("sync_edit"); } catch (_) { return false; } };   // v3.69: Sync edit tick (isAdm stays for admin-only settings)
  var fmt = function (n) { return Number(n || 0).toLocaleString("en-US"); };

  // ---- the model list asks for the Audit batch when that chip is on -------------------------------------------------
  (function () {
    var o = window.modelsUrl;
    if (typeof o !== "function" || o.__bf) return;
    var f = function (s, t) { return o(s, t) + (BFX.batch === "audit" ? "&batch=audit" : ""); };
    f.__bf = true; window.modelsUrl = f;
  })();

  var css = document.createElement("style");
  // Light PRISM look only (no prefers-color-scheme).
  css.textContent =
    ".bf-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:0 0 10px;padding:10px 12px;border:1px solid var(--border,#e3e5ea);border-radius:12px;background:var(--card,#fff);color:var(--text,#30304b);font-size:12px;box-shadow:0 1px 2px rgba(20,24,50,.04)}" +
    ".bf-pills{display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:#eef0f6}" +
    ".bf-chip{font:inherit;font-size:12px;font-weight:600;border:0;background:transparent;color:#4b5266;border-radius:999px;padding:5px 14px;cursor:pointer;transition:background .15s,color .15s}" +
    ".bf-chip:hover{color:#30304b}.bf-chip:focus-visible,.bf-y:focus-visible,.bf-btn:focus-visible{outline:2px solid #3f7cf0;outline-offset:2px}" +
    ".bf-chip.on{background:#30304b;color:#fff;box-shadow:0 1px 3px rgba(20,24,50,.25)}.bf-chip em{font-style:normal;opacity:.7;margin-left:6px;font-weight:500}" +
    ".bf-stats{display:flex;flex-wrap:wrap;gap:6px}.bf-stat{padding:3px 10px;border-radius:8px;background:#f4f5f9;color:#5f656d;white-space:nowrap}" +
    ".bf-stat b{color:#30304b;margin-left:4px}.bf-stat.ok b{color:#15803d}.bf-stat.ng b{color:#dc2626}.bf-stat.pe b{color:#b45309}.bf-stat.dl b{color:#c2410c}" +
    ".bf-switch{display:inline-flex;align-items:center;gap:6px;color:#4b5266;cursor:pointer}" +
    ".bf-note{flex-basis:100%;border-left:3px solid #8b5cf6;background:#f7f4ff;padding:6px 10px;border-radius:0 8px 8px 0;color:#4b5266;font-size:11px;line-height:1.5}" +
    ".bf-tag.bf-day{background:#e7f0ff;color:#2f66d4}.bf-tag{display:inline-block;margin-left:6px;padding:0 6px;border-radius:6px;background:#ede4ff;color:#6b3fc7;font-size:10px;font-weight:600;vertical-align:middle}" +
    ".bf-sync{margin:4px 20px 12px;padding:14px;border:1px solid #e3e5ea;border-radius:14px;background:#fafbfe;color:#30304b}" +
    ".bf-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}" +
    ".bf-sub{font-size:12px;color:#5f656d;line-height:1.55;margin:10px 0 0}.bf-sub b{color:#30304b}" +
    ".bf-label{font-size:11px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;color:#5f656d;margin:14px 0 6px}" +
    ".bf-years{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}" +
    ".bf-y{position:relative;text-align:left;font:inherit;border:1.5px solid #dfe2ec;background:#fff;border-radius:12px;padding:9px 12px;cursor:pointer;color:#30304b;transition:border-color .15s,background .15s,box-shadow .15s}" +
    ".bf-y:hover{border-color:#b7c3ee}.bf-y b{display:block;font-size:15px}.bf-y em{font-style:normal;font-size:11px;color:#5f656d}" +
    ".bf-y.on{border-color:#3f7cf0;background:#eef3ff;box-shadow:0 0 0 3px rgba(63,124,240,.12)}.bf-y.on::after{content:'\\2713';position:absolute;right:10px;top:7px;color:#3f7cf0;font-weight:800;font-size:13px}" +
    ".bf-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}" +
    ".bf-f label{display:block;font-size:11px;font-weight:600;color:#5f656d;margin-bottom:4px}" +
    ".bf-f select{width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid #d5d9e6;border-radius:8px;font:inherit;font-size:12px;background:#fff;color:#30304b}" +
    ".bf-f select:focus{outline:2px solid rgba(63,124,240,.35);border-color:#3f7cf0}" +
    ".bf-hint{font-size:11px;color:#5f656d;line-height:1.5;margin-top:6px}" +
    ".bf-sum2{margin-top:12px;padding:8px 12px;border-radius:10px;background:#eef3ff;color:#2a3a78;font-size:12px}.bf-sum2.empty{background:#f4f5f9;color:#5f656d}" +
    ".bf-act{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}" +
    ".bf-btn{font:inherit;font-size:13px;font-weight:600;border-radius:7px;padding:8px 16px;cursor:pointer;border:1px solid #cfd4e4;background:#fff;color:#30304b}" +
    ".bf-btn:hover{background:#f4f5f9}.bf-btn.pri{background:#3f7cf0;border-color:#3f7cf0;color:#fff}.bf-btn.pri:hover{background:#2f66d4}.bf-btn:disabled{opacity:.5;cursor:not-allowed}";
  document.head.appendChild(css);

  // =========================================================================
  // 1. Daily | Audit chips above the model list
  // =========================================================================
  function counts() {
    var c = { total: 0, OK: 0, NG: 0, Pending: 0, Delayed: 0, Waiting: 0, notRun: 0 };
    (typeof MODELS !== "undefined" ? MODELS : []).forEach(function (m) {
      c.total++;
      var s = String(m.status || "");
      if (s === "OK") c.OK++; else if (s === "NG") c.NG++; else if (s === "Delayed") c.Delayed++;
      else if (s === "Pending") c.Pending++; else if (/waiting/i.test(s)) c.Waiting++;
      if (m.method && m.method.sim === "none") c.notRun++;
    });
    return c;
  }
  async function loadSummary(force) {
    if (!force && Date.now() - BFX.sumAt < 20000) return;
    BFX.sumAt = Date.now();
    var r = await api("GET", "/api/models/batch/summary");
    if (r && r.ok) { BFX.sum = r; paintBar(); }
  }
  async function loadCfg() {
    var r = await api("GET", "/api/models/batch/cfg");
    if (r && r.ok) { BFX.cfg = r; paintBar(); var p = $("#bfPar"); if (p && !localStorage.getItem("bfPar")) p.value = String(r.parallelMonths); }
  }
  function paintBar() {
    var panel = $("#view-crosscheck .panel-left"); if (!panel) return;
    var el = $("#bfBar");
    if (!el) {
      el = document.createElement("div"); el.id = "bfBar"; el.className = "bf-bar";
      el.addEventListener("click", function (e) { var b = e.target.closest("[data-bfb]"); if (b) setBatch(b.getAttribute("data-bfb")); });
      el.addEventListener("change", function (e) { if (e.target && e.target.id === "bfAuto") saveAuto(e.target.checked); });
      var anchor = $("#mCheckBar", panel) || $(".model-scroll", panel);
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(el, anchor); else panel.appendChild(el);
    }
    var n = BFX.sum ? BFX.sum.total : 0, aud = BFX.batch === "audit", html =
      '<div class="bf-pills" role="group" aria-label="Model list">' +
      '<button type="button" class="bf-chip' + (aud ? "" : " on") + '" data-bfb="daily">Daily</button>' +
      '<button type="button" class="bf-chip' + (aud ? " on" : "") + '" data-bfb="audit">Audit<em>' + fmt(n) + "</em></button></div>";
    if (aud) {
      var c = counts();
      html += '<div class="bf-stats" aria-live="polite">' +
        '<span class="bf-stat">Total<b>' + fmt(c.total) + "</b></span>" +
        '<span class="bf-stat ok">OK<b>' + fmt(c.OK) + "</b></span>" +
        '<span class="bf-stat ng">NG<b>' + fmt(c.NG) + "</b></span>" +
        '<span class="bf-stat pe">Pending<b>' + fmt(c.Pending) + "</b></span>" +
        '<span class="bf-stat dl">Delayed<b>' + fmt(c.Delayed) + "</b></span>" +
        '<span class="bf-stat">Automation not run<b>' + fmt(c.notRun) + "</b></span></div>";
      if (isAdm()) html += '<label class="bf-switch"><input type="checkbox" id="bfAuto"' + (!BFX.cfg || BFX.cfg.autoAutomation ? " checked" : "") + "> Auto-run Automation for Audit models</label>";
      html += '<div class="bf-note">Audit = every packaging model found by <b>Sync by model year</b>. A model marked <span class="bf-tag bf-day">Daily</span> is the same row as in the Daily list: its judgment is shared (OK here = OK in Daily). Models without that mark are Audit only and not in the Daily KPI. Due date: Working = Request BOM Open, Release = release date of rev 1.0. A <span class="bf-tag">Backfill</span> model was already past its due date when added: it stays Pending, never Delayed.</div>';
    }
    if (el.__html !== html) { el.innerHTML = html; el.__html = html; }
  }
  async function saveAuto(on) {
    var r = await api("PUT", "/api/models/batch/cfg", { autoAutomation: !!on });
    if (!r || r.ok !== true) { toast((r && r.error) || "Could not save.", false); BFX.cfg = null; paintBar(); return; }
    BFX.cfg = r; toast(on ? "Auto sync will run Automation for Audit models." : "Auto sync will skip Audit models.", true);
  }
  async function setBatch(b) {
    if (b === BFX.batch) return;
    BFX.batch = b; localStorage.setItem("bfBatch", b);
    try { Object.keys(PM.sel).forEach(function (k) { PM.sel[k] = new Set(); }); } catch (_) {}
    try { if (typeof filters !== "undefined" && filters) filters.dash = null; } catch (_) {}
    try { clearViewCache(); } catch (_) {}
    paintBar();
    try { await PM.afterPull(); } catch (e) { console.error("[bf] reload", e); }
    paintBar();
    if (b === "audit" && isAdm() && !BFX.cfg) loadCfg();
  }
  function tagRows() {
    var tbody = $("#modelTableBody"); if (!tbody || typeof MODELS === "undefined") return;
    var idx = {}; MODELS.forEach(function (m) { idx[m.model_suffix] = m; });
    $$("tr[data-suffix]", tbody).forEach(function (tr) {
      var m = idx[tr.getAttribute("data-suffix")], td = tr.cells[3];
      if (!m || !td || $(".bf-tag", td)) return;
      if (m.also_daily) { var dd = document.createElement("span"); dd.className = "bf-tag bf-day"; dd.textContent = "Daily"; dd.title = "Also in the Daily list. Same row, same judgment."; td.appendChild(dd); }
      if (!m.backfill) return;
      var s = document.createElement("span"); s.className = "bf-tag"; s.textContent = "Backfill";
      s.title = "Added by Sync by model year. The due date is the real one, but this model is never counted as Delayed.";
      td.appendChild(s);
    });
  }
  if (window.PM && typeof PM.decorateList === "function") {
    var prev = PM.decorateList;
    PM.decorateList = function () {
      var r = prev.apply(this, arguments);
      try { paintBar(); tagRows(); loadSummary(false); } catch (e) { console.error("[bf]", e); }
      return r;
    };
  }

  // =========================================================================
  // 2. Sync window: By date | By model year
  // =========================================================================
  async function loadYears() {
    var r = await api("GET", "/api/models/batch/years");
    BFX.years = (r && r.ok) ? (r.years || []) : [];
    paintYears();
  }
  function parVal() { var v = parseInt(($("#bfPar") || {}).value, 10); return v >= 1 && v <= 16 ? v : 8; }
  function paintYears() {
    var box = $("#bfYears"); if (!box) return;
    if (BFX.years === null) { box.innerHTML = '<span class="bf-hint">Loading years...</span>'; return; }
    if (!BFX.years.length) { box.innerHTML = '<span class="bf-hint">No model year found in the Model Master. Pull a year from HEROS first (Rule &gt; Model Master).</span>'; return; }
    box.innerHTML = BFX.years.map(function (y) {
      var on = !!BFX.sel[y.code];
      return '<button type="button" class="bf-y' + (on ? " on" : "") + '" data-y="' + h(y.code) + '" aria-pressed="' + (on ? "true" : "false") + '"><b>' + h(y.code) + "</b><em>" + fmt(y.models) + " models</em></button>";
    }).join("");
    paintSum();
  }
  function paintSum() {
    var s = $("#bfSel"); if (!s) return;
    var sel = Object.keys(BFX.sel).filter(function (k) { return BFX.sel[k]; });
    if (!sel.length) { s.className = "bf-sum2 empty"; s.textContent = "Choose one or more model years."; return; }
    var names = 0; (BFX.years || []).forEach(function (y) { if (BFX.sel[y.code]) names += y.models; });
    s.className = "bf-sum2";
    s.textContent = sel.join(" + ") + "  \u00B7  " + fmt(names) + " model names  \u00B7  one NPDM query per name, " + Math.min(parVal(), Math.max(names, 1)) + " at a time";
  }
  function setMode(m) {
    BFX.mode = m;
    var ov = $("#syncOverlay"); if (!ov) return;
    var year = m === "year";
    $$("[data-bfm]", ov).forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-bfm") === m); });
    var p = $("#bfYearPanel", ov); if (p) p.hidden = !year;
    $$(".sync-dates", ov).forEach(function (e) { e.style.display = year ? "none" : ""; });
    var eh = $("#syncErpHint", ov); if (eh) eh.style.display = year ? "none" : "";
    ["syncApprovalBtn", "syncStartBtn"].forEach(function (id) { var e = document.getElementById(id); if (e) e.style.display = year ? "none" : ""; });
    if (year && BFX.years === null) loadYears();
  }
  function injectSync() {
    var modal = $("#syncOverlay .modal"); if (!modal) return;
    if (!$("#bfSync", modal)) {
      var par0 = parseInt(localStorage.getItem("bfPar"), 10) || (BFX.cfg && BFX.cfg.parallelMonths) || 8, opts = "";
      for (var i = 1; i <= 16; i++) opts += '<option value="' + i + '"' + (i === par0 ? " selected" : "") + ">" + i + (i === 1 ? " (one by one)" : "") + (i === 8 ? " (default)" : "") + "</option>";
      var wrap = document.createElement("div"); wrap.id = "bfSync"; wrap.className = "bf-sync";
      wrap.innerHTML =
        '<div class="bf-head"><div class="bf-pills" role="group" aria-label="Sync mode"><button type="button" class="bf-chip on" data-bfm="date">By date</button><button type="button" class="bf-chip" data-bfm="year">By model year</button></div></div>' +
        '<div id="bfYearPanel" hidden>' +
          '<p class="bf-sub">Finds <b>every model</b> of the chosen model years in NPDM, however old it is: one search per Model Name (the same way BOM Check works), no date limit. Years come from the Model Master (HEROS). Models new to PRISM go to the <b>Audit</b> list; the ones already past their due date stay <b>Pending (Backfill)</b>, not Delayed.</p>' +
          '<div class="bf-label">1. Model years</div><div class="bf-years" id="bfYears" role="group" aria-label="Model years"></div>' +
          '<div class="bf-label">2. Speed</div>' +
          '<div class="bf-grid"><div class="bf-f"><label for="bfPar">Parallel NPDM queries</label><select id="bfPar">' + opts + "</select></div></div>" +
          '<div class="bf-hint">Higher is faster but heavier on NPDM. BOM Check uses 8.</div>' +
          '<div class="bf-sum2 empty" id="bfSel" aria-live="polite"></div>' +
          '<div class="bf-act"><button type="button" class="bf-btn" id="bfPreview">Preview (nothing is saved)</button><button type="button" class="bf-btn pri" id="bfRun">Sync years</button></div>' +
        "</div>";
      var first = $(".sync-dates", modal);
      if (first && first.parentNode) first.parentNode.insertBefore(wrap, first); else modal.appendChild(wrap);
      wrap.addEventListener("click", function (e) {
        var m = e.target.closest("[data-bfm]"); if (m) { setMode(m.getAttribute("data-bfm")); return; }
        var y = e.target.closest("[data-y]"); if (y) { var c = y.getAttribute("data-y"); BFX.sel[c] = !BFX.sel[c]; paintYears(); return; }
        if (e.target.id === "bfPreview") startYear(true);
        if (e.target.id === "bfRun") startYear(false);
      });
      wrap.addEventListener("change", function (e) {
        if (e.target.id === "bfPar") {
          localStorage.setItem("bfPar", String(parVal()));
          if (isAdm()) api("PUT", "/api/models/batch/cfg", { parallelMonths: parVal() }).then(function (r) { if (r && r.ok) BFX.cfg = r; });
        }
        paintSum();
      });
    }
    setMode(BFX.mode);
    var locked = !canSync();
    ["bfPreview", "bfRun"].forEach(function (id) { var b = document.getElementById(id); if (b) b.disabled = locked; });
    paintSum();
  }
  async function startYear(dry) {
    if (!canSync()) { toast("You do not have permission to run Sync.", false); return; }
    var years = Object.keys(BFX.sel).filter(function (k) { return BFX.sel[k]; });
    if (!years.length) { toast("Choose at least one model year.", false); return; }
    if (!dry && !confirm("Find every model of " + years.join(", ") + " in NPDM?\nNew models go to the Audit list. Keep this window open until it is done.")) return;
    var filters_ = { years: years, dryRun: !!dry, parallel: parVal() };
    setSyncBusy(true); setSyncBadge("running", "Connecting"); setConn("Connecting via your session...");
    async function callStart(bearer) {
      try {
        var r = await fetch(API_BASE + "api/sync/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "year", filters: filters_, bearer: bearer || "" }) });
        var d = {}; try { d = await r.json(); } catch (_) { d = {}; }
        if (!d.error && !r.ok) d.error = "HTTP " + r.status;
        return d;
      } catch (e) { return { ok: false, error: "Network error: " + e.message }; }
    }
    var d = await callStart("");
    if (!d || d.ok !== true) { setConn("Getting a token from your browser session..."); var tok = await browserToken(); if (tok) d = await callStart(tok); }
    if (!d || d.ok !== true) { setSyncBadge("error", "Error"); setConn((d && d.error) ? d.error : "Could not start sync. Make sure you are logged into internal.example.local in this browser."); setSyncBusy(false); return; }
    setSyncBadge("running", "Running"); startElapsed();
    if (syncPoll) clearInterval(syncPoll);
    syncPoll = setInterval(pollSync, 1000);
    BFX.sumAt = 0;
  }
  (function () {
    var o = window.openSync;
    if (typeof o !== "function" || o.__bf) return;
    var w = function () { var r = o.apply(this, arguments); try { injectSync(); } catch (e) { console.error("[bf] sync ui", e); } return r; };
    w.__bf = true; window.openSync = w;
  })();

  function boot() { paintBar(); loadSummary(true); loadCfg(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
