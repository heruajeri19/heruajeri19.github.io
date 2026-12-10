/* ============================================================================
 *  rcx.js — [BCPRC v2] Inti UI fitur tambahan (bagian 1).
 *    - Prefs/Personalize (mesin penerapan; halamannya ada di rcx-ui2.js)
 *    - Year (Default Year, U4)               - Donut KPI per team (U8)
 *    - Comment per baris + Bulk Comment (U7) - Blok "Last sync" di Data Sync (U3)
 *  Kaitan ke kode lama hanya lewat: window.fetch (membaca respons api/dashboard),
 *  MutationObserver pada #body, variabel global app.js (state, load, cleanFilters)
 *  dan event "bcprc:page-changed" dari sidebar.js. app.js TIDAK diubah.
 *  Bagian 2 (rcx-ui2.js): Online, Auto sync, Feedback, halaman Personalize.
 * ========================================================================== */
(function () {
  "use strict";
  var WIB = "Asia/Jakarta";
  var LS_PREFS = "bcprc.prefs", LS_THEME = "bcprc.theme";

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function nf(n) { return Number(n || 0).toLocaleString("en-US"); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function api(path, opt) {
    opt = opt || {};
    var init = { method: opt.method || "GET", credentials: "include", headers: { "X-RCX": "1" } };
    if (opt.body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(opt.body); }
    return fetch("api/rcx/" + path, init)
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; }); })
      .catch(function (e) { return { ok: false, error: e.message }; });
  }

  var fmtT = new Intl.DateTimeFormat("en-GB", { timeZone: WIB, hour: "2-digit", minute: "2-digit", hour12: false });
  var fmtD = new Intl.DateTimeFormat("en-CA", { timeZone: WIB, year: "numeric", month: "2-digit", day: "2-digit" });
  function hhmm(v) { return v ? fmtT.format(new Date(v)) : "--:--"; }
  function dt(v) { return v ? fmtD.format(new Date(v)) + " " + hhmm(v) + " WIB" : "-"; }
  function initials(name) {
    var p = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!p.length) return "--";
    return p.slice(0, 2).map(function (w) { return w[0]; }).join("").toUpperCase();
  }
  function curPage() { var b = $(".nav-item.active"); return b ? b.getAttribute("data-page") : ""; }
  function curYearWib() { return new Date(Date.now() + 7 * 3600 * 1000).getUTCFullYear(); }

  // ------------------------------------------------------------------ toast + modal
  var toastTimer;
  function toast(msg, bad) {
    var t = $("#rcxToast");
    if (!t) { t = document.createElement("div"); t.id = "rcxToast"; document.body.appendChild(t); }
    t.className = "rcx-toast show" + (bad ? " bad" : "");
    t.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, bad ? 6000 : 3000);
  }
  function closeModal() { var o = $("#rcxModal"); if (o) o.remove(); }
  function modal(html, cls) {
    closeModal();
    var o = document.createElement("div");
    o.id = "rcxModal"; o.className = "rcx-overlay";
    o.innerHTML = '<div class="rcx-modal ' + (cls || "") + '"><button type="button" class="rcx-x" aria-label="Close">&times;</button>' + html + "</div>";
    document.body.appendChild(o);
    o.addEventListener("mousedown", function (e) {
      if (e.target !== o) return;
      var ta = $("textarea", o);
      if (ta && ta.value.trim()) return;           // jangan buang teks yang sudah diketik karena salah klik
      closeModal();
    });
    $(".rcx-x", o).addEventListener("click", closeModal);
    return o.firstChild;
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeModal(); });

  // ================================================================== PREFS (mesin)
  var DEFAULTS = {
    style: "classic", mode: "dark", accent: "default", density: "comfortable", font: "normal",
    sidebar: "expanded", rows: 50, start: "dashboard", reduce: false, tint: "frosted", year: "cur",
  };
  var prefs = clone(DEFAULTS);
  var internalMode = false, saveTimer = null, startApplied = false;

  function loadLocal() {
    var p = null;
    try { p = JSON.parse(localStorage.getItem(LS_PREFS) || "null"); } catch (e) { p = null; }
    prefs = clone(DEFAULTS);
    var theme = null;
    try { theme = localStorage.getItem(LS_THEME); } catch (e) { /* abaikan */ }
    if (theme === "light") prefs.mode = "light";                 // pertahankan pilihan lama (tombol tema)
    if (p && typeof p === "object") Object.keys(DEFAULTS).forEach(function (k) { if (p[k] !== undefined) prefs[k] = p[k]; });
  }
  function writeLocal() { try { localStorage.setItem(LS_PREFS, JSON.stringify(prefs)); } catch (e) { /* abaikan */ } }
  function savePrefs() {
    writeLocal();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      api("prefs", { method: "PUT", body: { prefs: prefs } }).then(function (d) {
        if (d && !d.ok && d.error && !/SSO/i.test(d.error)) toast(d.error, true);
      });
    }, 500);
  }
  function setAttr(name, val, def) {
    var h = document.documentElement;
    if (val && val !== def) h.setAttribute(name, String(val)); else h.removeAttribute(name);
  }
  function applyAttrs() {
    var h = document.documentElement;
    setAttr("data-style", prefs.style, "classic");
    setAttr("data-accent", prefs.accent, "default");
    setAttr("data-density", prefs.density, "comfortable");
    setAttr("data-font", prefs.font, "normal");
    if (prefs.reduce) h.setAttribute("data-reduce", "1"); else h.removeAttribute("data-reduce");
    if (prefs.tint === "clear") h.setAttribute("data-tint", "clear"); else h.removeAttribute("data-tint");
  }
  function systemDark() { return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches); }
  function applyMode() {
    var m = prefs.mode;
    var theme = m === "auto" ? (systemDark() ? "dark" : "light") : (m === "light" ? "light" : "dark");
    internalMode = true;
    try {
      if (window.__bcprcTheme && window.__bcprcTheme.set) window.__bcprcTheme.set(theme);
      else if (theme === "light") document.documentElement.setAttribute("data-theme", "light");
      else document.documentElement.removeAttribute("data-theme");
    } finally { internalMode = false; }
    try { localStorage.setItem(LS_THEME, theme); } catch (e) { /* abaikan */ }
  }
  function applySidebar() {
    var sb = $("#sidebar"), t = $("#sidebarToggle");
    if (!sb || !t) return;
    if (sb.classList.contains("collapsed") !== (prefs.sidebar === "icons")) t.click();
  }
  function applyRows(reload) {
    var n = +prefs.rows;
    if (typeof state === "undefined" || !n) return;
    state.size = n;
    var sel = $("#size");
    if (sel) {
      var has = $$("option", sel).some(function (o) { return +o.value === n; });
      if (!has) {
        var o = document.createElement("option"); o.textContent = String(n); o.value = String(n);
        var next = $$("option", sel).filter(function (x) { return +x.value > n; })[0];
        sel.insertBefore(o, next || null);
      }
      sel.value = String(n);
    }
    if (reload && $("#body") && $("#body").children.length && typeof load === "function") { state.n = 1; load(); }
  }
  function applyAll() { applyAttrs(); applyMode(); applyRows(false); }
  function applyStartOnce() {
    if (startApplied) return;
    startApplied = true;
    var p = prefs.start;
    if (!p || p === "dashboard" || curPage() !== "dashboard") return;
    var b = $('.nav-item[data-page="' + p + '"]');
    if (b) b.click();
  }
  function setPref(k, v) {
    prefs[k] = v;
    if (k === "mode") applyMode();
    else if (k === "sidebar") applySidebar();
    else if (k === "rows") applyRows(true);
    else if (k === "year") { /* ditangani Year */ }
    else if (k !== "start") applyAttrs();
    savePrefs();
    if (typeof window.__rcxRenderPersonalize === "function") window.__rcxRenderPersonalize();
  }
  function resetPrefs() {
    var keepYear = prefs.year;
    prefs = clone(DEFAULTS);
    prefs.year = keepYear;
    applyAll(); applySidebar(); applyRows(true);
    savePrefs();
    if (typeof window.__rcxRenderPersonalize === "function") window.__rcxRenderPersonalize();
    toast("Personalization reset to default.");
  }

  // ================================================================== YEAR (U4)
  function getCookie(n) {
    var m = document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : "";
  }
  function setYearCookie(v) { document.cookie = "bcprc_year=" + v + "; path=/; max-age=31536000; SameSite=Lax"; }
  function yearValue() {
    var c = getCookie("bcprc_year");
    return c === "all" || /^\d{4}$/.test(c) ? c : String(curYearWib());
  }
  function reloadData() {
    var p = curPage();
    if (p === "dashboard" && typeof window.__bcprcDashboardShow === "function") window.__bcprcDashboardShow();
    else if ((p === "mp" || p === "development") && typeof load === "function" && typeof state !== "undefined") { state.n = 1; load(); }
  }
  var years = [];
  function paintYear() {
    var sel = $("#rcxYearSel"); if (!sel) return;
    var cur = yearValue();
    var list = years.slice();
    if (cur !== "all" && list.indexOf(+cur) < 0) list.push(+cur);
    list.sort(function (a, b) { return b - a; });
    sel.innerHTML = '<option value="all">All</option>' + list.map(function (y) { return '<option value="' + y + '">' + y + "</option>"; }).join("");
    sel.value = cur;
  }
  function paintYearVisibility() {
    var el = $("#rcxYear"); if (!el) return;
    var p = curPage();
    el.classList.toggle("hidden", !(p === "dashboard" || p === "mp" || p === "development"));
  }
  function mountYear(tries) {
    if ($("#rcxYear")) return;
    var host = $(".header-actions");
    if (!host) { if (tries < 40) setTimeout(function () { mountYear(tries + 1); }, 300); return; }
    var el = document.createElement("label");
    el.id = "rcxYear"; el.className = "rcx-year";
    el.title = "Show only BOM with Due Date in this year (applies to Dashboard, MP BOM, Dev BOM and Excel export)";
    el.innerHTML = '<span>Year</span><select id="rcxYearSel"></select>';
    host.insertBefore(el, host.firstChild);
    paintYear();
    $("#rcxYearSel").addEventListener("change", function (e) {
      var v = e.target.value;
      setYearCookie(v);
      prefs.year = v === String(curYearWib()) ? "cur" : v;
      savePrefs();
      reloadData();
    });
    paintYearVisibility();
    api("years").then(function (d) { if (d && d.ok) { years = d.years || []; paintYear(); } });
  }
  document.addEventListener("bcprc:page-changed", paintYearVisibility);

  // ================================================================== INIT PREFS (sinkron dengan server)
  function initPrefs() {
    loadLocal();
    applyAll();
    document.addEventListener("bcprc:theme-changed", function (e) {         // tombol tema di header
      if (internalMode) return;
      var t = e.detail && e.detail.theme;
      if (t && prefs.mode !== t) { prefs.mode = t; savePrefs(); if (typeof window.__rcxRenderPersonalize === "function") window.__rcxRenderPersonalize(); }
    });
    var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    if (mq && mq.addEventListener) mq.addEventListener("change", function () { if (prefs.mode === "auto") applyMode(); });
    var tg = $("#sidebarToggle");
    if (tg) tg.addEventListener("click", function () {                        // tombol ☰ di sidebar
      setTimeout(function () {
        var sb = $("#sidebar"); if (!sb) return;
        var v = sb.classList.contains("collapsed") ? "icons" : "expanded";
        if (prefs.sidebar !== v) { prefs.sidebar = v; savePrefs(); if (typeof window.__rcxRenderPersonalize === "function") window.__rcxRenderPersonalize(); }
      }, 60);
    });
    var sel = $("#size");
    if (sel) sel.addEventListener("change", function () {                     // pilihan rows di bawah tabel
      var n = parseInt(sel.value, 10);
      if ([20, 50, 100, 200, 500].indexOf(n) >= 0 && prefs.rows !== n) { prefs.rows = n; savePrefs(); if (typeof window.__rcxRenderPersonalize === "function") window.__rcxRenderPersonalize(); }
    });
    applySidebar();
    api("prefs").then(function (d) {
      if (d && d.ok && d.prefs && Object.keys(d.prefs).length) {
        Object.keys(DEFAULTS).forEach(function (k) { if (d.prefs[k] !== undefined) prefs[k] = d.prefs[k]; });
        writeLocal();
        applyAll(); applySidebar();
        var want = prefs.year === "all" ? "all" : (/^\d{4}$/.test(String(prefs.year)) ? String(prefs.year) : String(curYearWib()));
        if (getCookie("bcprc_year") !== want) { setYearCookie(want); paintYear(); reloadData(); }
      }
      applyStartOnce();
      if (typeof window.__rcxRenderPersonalize === "function") window.__rcxRenderPersonalize();
    });
  }

  // ================================================================== DONUT KPI PER TEAM (U8) + COMMENT BADGE (U7)
  var lastDash = null;
  var _fetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var p = _fetch(input, init);
    try {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      if (/(^|\/)api\/dashboard\?/.test(url)) {
        p.then(function (res) {
          res.clone().json().then(onDashboard).catch(function () { /* abaikan */ });
        }).catch(function () { /* abaikan */ });
      }
    } catch (e) { /* jangan ganggu request */ }
    return p;
  };

  function onDashboard(d) {
    if (!d || !d.ok) return;
    lastDash = d;
    renderKpi(d.kpi || {});
    scheduleDecorate();
  }

  function ensureKpiHost() {
    var h = $("#rcxKpi"); if (h) return h;
    var card = $("#page-work .table-card");
    if (!card || !card.parentNode) return null;
    h = document.createElement("div");
    h.id = "rcxKpi"; h.className = "rcx-kpi";
    card.parentNode.insertBefore(h, card);
    h.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("#rcxKpiToggle")) {
        var c = !h.classList.contains("collapsed");
        h.classList.toggle("collapsed", c);
        try { localStorage.setItem("bcprc.kpi.collapsed", c ? "1" : "0"); } catch (x) { /* abaikan */ }
        var b = $("#rcxKpiToggle"); if (b) b.textContent = c ? "Show" : "Hide";
      }
    });
    return h;
  }
  function donutBg(c, w, d) {
    var t = c + w + d;
    if (!t) return "var(--surface-3)";
    var pc = (c / t) * 100, pw = (w / t) * 100;
    return "conic-gradient(var(--ok) 0 " + pc + "%, var(--idle) " + pc + "% " + (pc + pw) + "%, var(--bad) " + (pc + pw) + "% 100%)";
  }
  function renderKpi(k) {
    var host = ensureKpiHost(); if (!host) return;
    var teams = (typeof state !== "undefined" && state.teams) ? state.teams : [];
    var items = [];
    teams.forEach(function (t) { if (k[t.key]) items.push({ t: t, z: k[t.key] }); });
    if (!items.length) { host.style.display = "none"; host.innerHTML = ""; return; }
    host.style.display = "";
    var collapsed = false;
    try { collapsed = localStorage.getItem("bcprc.kpi.collapsed") === "1"; } catch (e) { /* abaikan */ }
    host.classList.toggle("collapsed", collapsed);
    host.innerHTML =
      '<div class="rcx-kpi-head"><span class="rcx-kpi-title">Team progress &middot; follows the filters below</span>' +
      '<button type="button" class="rcx-link" id="rcxKpiToggle">' + (collapsed ? "Show" : "Hide") + "</button></div>" +
      '<div class="rcx-kpi-grid">' + items.map(function (it) {
        var z = it.z, tot = z.complete + z.working + z.delayed, pct = tot ? Math.round((z.complete / tot) * 100) : 0;
        return '<div class="rcx-kcard" style="--tc:' + esc(it.t.color || "var(--accent)") + '" title="' + esc(it.t.key) + '">' +
          "<div><div class=\"rcx-kname\">" + esc(it.t.label) + '</div><div class="rcx-klegend">' +
          '<span><i style="background:var(--ok)"></i><b>' + nf(z.complete) + "</b> Complete</span>" +
          '<span><i style="background:var(--idle)"></i><b>' + nf(z.working) + "</b> Working</span>" +
          '<span><i style="background:var(--bad)"></i><b>' + nf(z.delayed) + "</b> Delayed</span></div></div>" +
          '<div class="rcx-donut" style="background:' + donutBg(z.complete, z.working, z.delayed) + '"><b>' + pct + "%</b></div></div>";
      }).join("") + "</div>";
  }

  // ---- badge comment pada kolom Model Suffix
  var SVG_BUBBLE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/></svg>';
  var decTimer;
  function scheduleDecorate() { clearTimeout(decTimer); decTimer = setTimeout(decorate, 30); }
  function decorate() {
    if (!lastDash || !lastDash.rows) return;
    var trs = $$("#body > tr"), rows = lastDash.rows, cm = lastDash.cm || {};
    if (!trs.length || trs.length !== rows.length) return;
    for (var i = 0; i < trs.length; i++) {
      var tr = trs[i], r = rows[i], td = tr.children[0];
      if (!td || !r || !r.npdm_obid) continue;
      var first = td.childNodes[0];
      var suffix = first && first.nodeType === 3 ? first.nodeValue.trim() : "";
      var chg = tr.children[1] ? tr.children[1].textContent.trim() : "";
      if (suffix !== String(r.model_suffix || "").trim() || chg !== String(r.change_no || "-").trim()) continue;   // data basi
      var n = cm[r.npdm_obid] || 0, b = td.querySelector(".rcx-cm");
      if (!b) {
        b = document.createElement("button");
        b.type = "button"; b.className = "rcx-cm";
        b.setAttribute("data-obid", r.npdm_obid);
        b.setAttribute("data-suffix", r.model_suffix || "");
        b.setAttribute("data-change", r.change_no || "");
        td.appendChild(b);
      }
      b.classList.toggle("has", n > 0);
      b.title = n ? n + " comment(s) — click to read / add" : "Add a comment";
      b.innerHTML = SVG_BUBBLE + (n ? "<span>" + n + "</span>" : "");
    }
  }
  function mountBodyObserver(tries) {
    var body = $("#body");
    if (!body) { if (tries < 40) setTimeout(function () { mountBodyObserver(tries + 1); }, 300); return; }
    new MutationObserver(scheduleDecorate).observe(body, { childList: true });
    body.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".rcx-cm");
      if (!b) return;
      e.stopPropagation();
      openThread(b.getAttribute("data-obid"), b.getAttribute("data-suffix"), b.getAttribute("data-change"));
    });
  }
  function setCount(obid, n) {
    if (lastDash) { lastDash.cm = lastDash.cm || {}; lastDash.cm[obid] = n; }
    scheduleDecorate();
  }

  // ---- thread comment per baris (model + change)
  function openThread(obid, suffix, change) {
    var m = modal(
      '<h3 class="rcx-h">Comments</h3><div class="rcx-sub"><b>' + esc(suffix) + "</b> &middot; " + esc(change || "-") + "</div>" +
      '<div id="rcxCmList" class="rcx-cm-list"><div class="rcx-muted">Loading&hellip;</div></div>' +
      '<label class="rcx-lbl">Add a comment</label>' +
      '<textarea id="rcxCmTxt" rows="3" maxlength="500" placeholder="e.g. Waiting for HQ approval"></textarea>' +
      '<div class="rcx-cnt" id="rcxCmCnt">0/500</div>' +
      '<div class="rcx-foot"><span class="rcx-muted">Visible to everyone. You can delete only your own comment.</span>' +
      '<button type="button" class="rcx-btn primary" id="rcxCmAdd">Add</button></div>'
    );
    var items = [];
    function paint() {
      var box = $("#rcxCmList", m); if (!box) return;
      box.innerHTML = items.length ? items.map(function (x) {
        return '<div class="rcx-cm-item"><div class="rcx-cm-h"><b>' + esc(x.by) + "</b><span>" + esc(dt(x.at)) + '</span><span class="sp"></span>' +
          (x.mine ? '<button type="button" class="rcx-link bad" data-del="' + x.id + '">Delete</button>' : "") + '</div><div class="rcx-cm-t">' + esc(x.text) + "</div></div>";
      }).join("") : '<div class="rcx-muted">No comment yet.</div>';
      $$("[data-del]", box).forEach(function (b) {
        b.addEventListener("click", function () {
          if (!confirm("Delete this comment?")) return;
          api("comments/" + encodeURIComponent(b.getAttribute("data-del")), { method: "DELETE" }).then(function (d) {
            if (!d.ok) return toast(d.error || "Failed to delete.", true);
            items = items.filter(function (x) { return String(x.id) !== b.getAttribute("data-del"); });
            paint(); setCount(obid, items.length);
          });
        });
      });
      box.scrollTop = box.scrollHeight;
    }
    api("comments?obid=" + encodeURIComponent(obid)).then(function (d) {
      if (!$("#rcxCmList", m)) return;
      if (!d.ok) { $("#rcxCmList", m).innerHTML = '<div class="rcx-muted">' + esc(d.error || "Failed to load.") + "</div>"; return; }
      items = d.items || []; paint();
    });
    var ta = $("#rcxCmTxt", m);
    ta.addEventListener("input", function () { $("#rcxCmCnt", m).textContent = ta.value.length + "/500"; });
    ta.focus();
    function add() {
      var text = ta.value.trim(); if (!text) return;
      var btn = $("#rcxCmAdd", m); btn.disabled = true;
      api("comments", { method: "POST", body: { obid: obid, text: text } }).then(function (d) {
        btn.disabled = false;
        if (!d.ok) return toast(d.error || "Failed to add.", true);
        items.push(d.item); ta.value = ""; $("#rcxCmCnt", m).textContent = "0/500";
        paint(); setCount(obid, items.length);
      });
    }
    $("#rcxCmAdd", m).addEventListener("click", add);
    ta.addEventListener("keydown", function (e) { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") add(); });
  }

  // ---- Bulk Comment: semua baris hasil filter aktif (semua halaman)
  function filterQS() {
    var base = {};
    if (typeof state !== "undefined") { base.pageType = state.page; base.fScope = state.scope; }
    var f = (typeof cleanFilters === "function") ? cleanFilters() : {};
    return new URLSearchParams(Object.assign(base, f)).toString();
  }
  var bc = { seq: 0, timer: null, prev: null };
  function openBulk() {
    var scopeTxt = (typeof scopeLabel === "function") ? scopeLabel() : "";
    var yr = yearValue() === "all" ? "all years" : yearValue();
    var m = modal(
      '<h3 class="rcx-h">Bulk comment</h3>' +
      '<div class="rcx-sub">Writes the same comment to <b>every row in the current filter</b> (all pages): <b>' + esc(scopeTxt) + "</b> &middot; Year <b>" + esc(yr) + "</b> &middot; " +
      (typeof state !== "undefined" && state.page === "development" ? "Dev BOM" : "MP BOM") + ".</div>" +
      '<label class="rcx-lbl">Comment</label><textarea id="rcxBcTxt" rows="3" maxlength="500" placeholder="e.g. Waiting for HQ approval"></textarea>' +
      '<div class="rcx-cnt" id="rcxBcCnt">0/500</div>' +
      '<label class="rcx-ck" style="margin-top:8px"><input type="checkbox" id="rcxBcSkip" checked/> Skip rows where I already wrote this exact comment</label>' +
      '<div class="rcx-prev" id="rcxBcPrev"><span class="rcx-muted">Type a comment to see what will be written.</span></div>' +
      '<div id="rcxBcLast"></div>' +
      '<div class="rcx-foot"><span></span><span><button type="button" class="rcx-btn" id="rcxBcCancel">Cancel</button> ' +
      '<button type="button" class="rcx-btn primary" id="rcxBcGo" disabled>Apply</button></span></div>'
    );
    var ta = $("#rcxBcTxt", m);
    ta.addEventListener("input", function () { $("#rcxBcCnt", m).textContent = ta.value.length + "/500"; queuePreview(); });
    $("#rcxBcSkip", m).addEventListener("change", queuePreview);
    $("#rcxBcCancel", m).addEventListener("click", closeModal);
    $("#rcxBcGo", m).addEventListener("click", applyBulk);
    ta.focus();
    loadLast();
    function queuePreview() {
      clearTimeout(bc.timer);
      var go = $("#rcxBcGo", m); if (go) go.disabled = true;
      bc.timer = setTimeout(doPreview, 300);
    }
    function doPreview() {
      var box = $("#rcxBcPrev", m); if (!box) return;
      var my = ++bc.seq;
      api("comments/bulk/preview?" + filterQS(), { method: "POST", body: { text: ta.value, skipSame: $("#rcxBcSkip", m).checked } }).then(function (d) {
        if (my !== bc.seq || !$("#rcxBcPrev", m)) return;
        var go = $("#rcxBcGo", m);
        if (!d.ok) { box.innerHTML = '<div class="rcx-warnbox">' + esc(d.error || "Failed.") + "</div>"; if (go) go.disabled = true; return; }
        bc.prev = d;
        var h = "<b>" + nf(d.rows) + "</b> row(s) in the current filter";
        if (!d.hasText) h += '<br/><span class="rcx-muted">Type a comment to see what will be written.</span>';
        else {
          h += '<br/>Will write <b class="rcx-ok">' + nf(d.willWrite) + "</b> comment(s)";
          if (d.skipSame) h += " &middot; skipped " + nf(d.skipSame) + " (already have this comment from you)";
          if (d.overLimit) h += '<div class="rcx-warnbox">This would write more than ' + nf(d.limit) + " comments in one action. Narrow the filter first.</div>";
        }
        box.innerHTML = h;
        if (go) go.disabled = !(d.hasText && d.willWrite > 0 && !d.overLimit);
      });
    }
    function applyBulk() {
      var d = bc.prev; if (!d || !d.hasText || !d.willWrite) return;
      if (!confirm("Write this comment to " + d.willWrite + " row(s)?\n\n\"" + ta.value.trim() + "\"\n\nYou can undo it afterwards (your last bulk comment, within 24 hours).")) return;
      var go = $("#rcxBcGo", m); go.disabled = true; go.textContent = "Saving…";
      api("comments/bulk/apply?" + filterQS(), { method: "POST", body: { text: ta.value, skipSame: $("#rcxBcSkip", m).checked } }).then(function (r) {
        if (!r.ok) { toast(r.error || "Failed to save.", true); go.textContent = "Apply"; queuePreview(); return; }
        closeModal();
        toast("Bulk comment saved: " + r.written + " comment(s).");
        reloadData();
      });
    }
    function loadLast() {
      api("comments/bulk/last").then(function (d) {
        var box = $("#rcxBcLast", m); if (!box) return;
        var l = d && d.ok ? d.last : null;
        if (!l) { box.innerHTML = ""; return; }
        var t = String(l.text || ""); if (t.length > 70) t = t.slice(0, 70) + "…";
        box.innerHTML = '<div class="rcx-note" style="display:flex;justify-content:space-between;gap:10px;align-items:center"><span>Your last bulk comment: &ldquo;<b>' + esc(t) + "</b>&rdquo; &middot; " + nf(l.written) +
          " comment(s) &middot; " + esc(dt(l.at)) + '</span><button type="button" class="rcx-btn" id="rcxBcUndo">Undo</button></div>';
        $("#rcxBcUndo", m).addEventListener("click", function () {
          if (!confirm("Undo your last bulk comment (" + l.written + " comment(s))? They will be deleted.")) return;
          api("comments/bulk/undo", { method: "POST", body: {} }).then(function (r) {
            if (!r.ok) return toast(r.error || "Undo failed.", true);
            toast("Undone: " + r.removed + " comment(s) removed.");
            reloadData(); loadLast(); queuePreview();
          });
        });
      });
    }
  }
  function mountBulkBtn(tries) {
    if ($("#rcxBulkBtn")) return;
    var tools = $("#page-work .table-tools"), ex = $("#exportBtn");
    if (!tools || !ex) { if (tries < 40) setTimeout(function () { mountBulkBtn(tries + 1); }, 300); return; }
    var b = document.createElement("button");
    b.type = "button"; b.id = "rcxBulkBtn"; b.className = "btn-ghost rcx-bulk-btn";
    b.textContent = "Bulk Comment";
    b.title = "Write one comment on every row in the current filter";
    ex.parentNode.insertBefore(b, ex.nextSibling);
    b.addEventListener("click", openBulk);
  }

  // ================================================================== LAST SYNC di dialog Data Sync (U3)
  function lastLine(x, kind) {
    if (!x) return "<span class=\"rcx-muted\">never</span>";
    var how = x.trigger === "auto" ? "auto" : x.trigger === "run-now" ? "run now" : "manual";
    var by = x.by ? " &middot; " + esc(x.by) : "";
    if (kind === "model") {
      return "<b>" + esc(dt(x.at)) + "</b>" + by + " &middot; " + how + " &middot; " + esc(x.mode || "") + " " + esc(x.from || "") + " &rarr; " + esc(x.to || "") +
        " &middot; inserted " + nf(x.inserted) + ", updated " + nf(x.updated) + ", failed " + nf(x.failed);
    }
    return "<b>" + esc(dt(x.at)) + "</b>" + by + " &middot; " + how + (x.incremental ? " &middot; incremental" : " &middot; full") +
      " &middot; scanned " + nf(x.processed) + "/" + nf(x.total) + ", failed " + nf(x.failed);
  }
  function paintLastSync(box) {
    api("lastsync").then(function (d) {
      if (!d || !d.ok || !box.isConnected) return;
      var pg = (typeof state !== "undefined" && state.page) || "mp";
      var name = pg === "development" ? "Dev BOM" : "MP BOM";
      box.innerHTML = '<div class="t">Last sync &middot; ' + name + "</div>" +
        "Model list: " + lastLine(d.last.model[pg], "model") + "<br/>" +
        "Lifecycle (team / assignee / status): " + lastLine(d.last.lifecycle[pg], "lc");
    });
  }
  function mountDialogObserver() {
    var body = $("#dlgBody");
    if (!body) return;
    new MutationObserver(function () {
      if (!$("#goAll", body) || $("#rcxLastSync", body)) return;
      var anchor = $(".sync-block", body);
      if (!anchor) return;
      var box = document.createElement("div");
      box.id = "rcxLastSync"; box.className = "rcx-lastsync";
      box.innerHTML = '<div class="t">Last sync</div><span class="rcx-muted">Loading&hellip;</span>';
      anchor.parentNode.insertBefore(box, anchor);
      paintLastSync(box);
      var iv = setInterval(function () { if (!box.isConnected) { clearInterval(iv); return; } paintLastSync(box); }, 8000);
    }).observe(body, { childList: true });
  }

  // ================================================================== export shared helpers + init
  window.__rcx = {
    api: api, toast: toast, modal: modal, closeModal: closeModal, esc: esc, nf: nf, $: $, $$: $$,
    hhmm: hhmm, dt: dt, initials: initials, curPage: curPage, reloadData: reloadData, lastLine: lastLine,
    getPrefs: function () { return prefs; }, setPref: setPref, resetPrefs: resetPrefs, DEFAULTS: DEFAULTS,
  };

  function init() {
    initPrefs();
    mountYear(0);
    mountBodyObserver(0);
    mountBulkBtn(0);
    mountDialogObserver();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
