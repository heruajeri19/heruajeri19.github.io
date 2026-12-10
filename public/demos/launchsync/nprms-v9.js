/* ============================================================================
 *  nprms-v9.js — NPRMS v9 client (feature parity with G-Mate v0.6.0)
 *   - Personalize page (per SSO account + localStorage)
 *   - Topbar: sidebar toggle, live users chip, auto sync chip
 *   - Heartbeat every 15 s (page, item, Active/Idle, held locks)
 *   - Lock display: QSG per P/N, PIC per row (🔒 + name, controls disabled)
 *   - SSO identity banner (K1/K2)
 *  Loaded at the end of <body>; adds its nav item before sidebar.js init runs.
 * ========================================================================== */
(function () {
  "use strict";
  var P = window.__nprmsPrefs;
  if (!P) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var TZ = "Asia/Jakarta";
  var HB_MS = 15000, IDLE_MS = 180000;
  var SID = P.sid;

  var ME = null;            // usable identity or null
  var IDSTATE = "loading";  // ok | none | expired
  var ENFORCE = true;
  var currentPage = "dashboard";
  var lastInput = Date.now();
  var lastLocks = [];
  var lastSync = null;
  var lastQsgPn = "", lastPicRow = "";
  var qsgEdited = new Map();   // PN upper -> original PN
  var picEdited = new Set();   // "pic:XX" / "box:YY"

  var PAGE_LABEL = { dashboard: "Dashboard", visualize: "Data Visualize", drawing: "Model Drawing Status",
    qsg: "QSG Verification", pic: "PIC", personalize: "Personalize" };

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtTime(iso) {
    if (!iso) return "-";
    var d = new Date(iso); if (isNaN(d)) return "-";
    return d.toLocaleString("en-GB", { timeZone: TZ, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) + " WIB";
  }
  function fmtHm(iso) {
    if (!iso) return "-";
    var d = new Date(iso); if (isNaN(d)) return "-";
    return d.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  }
  function rel(iso) {
    if (!iso) return "";
    var s = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
    var a = Math.abs(s), t;
    if (a < 60) t = a + "s"; else if (a < 3600) t = Math.round(a / 60) + "m"; else t = Math.floor(a / 3600) + "h " + Math.round((a % 3600) / 60) + "m";
    return s >= 0 ? "in " + t : t + " ago";
  }
  // v9.1: display names in Title Case (DB keeps the exact SSO value)
  function v9Pretty(n) {
    try { if (window.__prmsUser && window.__prmsUser.pretty) return window.__prmsUser.pretty(n); } catch (e) {}
    return String(n || "");
  }
  function initials(name) {
    var p = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!p.length) return "?";
    return (p.length === 1 ? p[0].slice(0, 2) : p[0][0] + p[p.length - 1][0]).toUpperCase();
  }
  function api(url, body) {
    return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().then(function (j) { j.__status = r.status; return j; }); });
  }

  // ======================================================== nav + page (sync)
  (function injectNav() {
    var nav = $(".sidebar-nav");
    if (nav && !nav.querySelector('[data-page="personalize"]')) {
      var b = document.createElement("button");
      b.className = "nav-item";
      b.setAttribute("data-page", "personalize");
      b.setAttribute("data-tip", "Personalize");
      b.innerHTML = '<span class="nav-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3"/><path d="M1 14h6M9 8h6M17 16h6"/></svg></span><span class="nav-text">Personalize</span>';
      nav.appendChild(b);
    }
    var main = $(".page-content");
    if (main && !$("#page-personalize")) {
      var s = document.createElement("section");
      s.id = "page-personalize"; s.className = "page";
      s.innerHTML = '<div class="container" id="v9PersRoot"></div>';
      main.appendChild(s);
    }
  })();

  // ================================================================ topbar
  function mountTopbar() {
    var bar = $(".topbar"), act = $(".topbar-actions");
    if (!bar || !act) { setTimeout(mountTopbar, 300); return; }
    if ($("#v9Live")) return;

    var tg = document.createElement("button");
    tg.id = "v9SideToggle"; tg.type = "button"; tg.className = "v9-icon-btn";
    tg.title = "Toggle sidebar (icons only)";
    tg.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>';
    tg.addEventListener("click", function () { var t = $("#sidebarToggle"); if (t) t.click(); });
    bar.insertBefore(tg, bar.firstChild);

    var live = document.createElement("div");
    live.id = "v9Live"; live.className = "v9-chip";
    live.innerHTML = '<span class="v9-dot on"></span><b id="v9LiveCount">–</b><span class="v9-chip-lbl">online</span><div class="v9-pop" id="v9LivePop"><div class="v9-pop-empty">Loading…</div></div>';
    act.insertBefore(live, act.firstChild);

    var sy = document.createElement("div");
    sy.id = "autosyncBadge"; sy.className = "v9-chip";
    sy.innerHTML = '<span class="v9-sync-ic" id="v9SyncIc"></span><span class="v9-chip-lbl" id="v9SyncLbl">Sync</span><div class="v9-pop v9-pop-wide" id="v9SyncPop"><div class="v9-pop-empty">Loading…</div></div>';
    act.insertBefore(sy, live.nextSibling);

    [live, sy].forEach(function (chip) {
      chip.addEventListener("click", function (e) {
        if (e.target.closest(".v9-pop")) return;
        var open = !chip.classList.contains("open");
        $$(".v9-chip.open").forEach(function (c) { c.classList.remove("open"); });
        chip.classList.toggle("open", open);
        if (open && chip === sy) refreshSync();
      });
    });
    document.addEventListener("click", function (e) {
      if (!e.target.closest(".v9-chip")) $$(".v9-chip.open").forEach(function (c) { c.classList.remove("open"); });
    });
  }

  // ============================================================ identity
  function showBanner() {
    var old = $("#v9Banner"); if (old) old.remove();
    if (IDSTATE === "ok" || IDSTATE === "loading" || !ENFORCE) return;
    var bar = $(".topbar"); if (!bar) return;
    var div = document.createElement("div");
    div.id = "v9Banner"; div.className = "v9-banner";
    div.innerHTML = IDSTATE === "expired"
      ? '<b>Session expired.</b> Refresh the page to sign in again. Viewing still works; editing is disabled until then. <button type="button" id="v9BannerBtn">Refresh</button>'
      : '<b>SSO identity not found.</b> Sign in via the published app to edit data. Viewing still works.';
    bar.insertAdjacentElement("afterend", div);
    var btn = $("#v9BannerBtn"); if (btn) btn.addEventListener("click", function () { location.reload(); });
  }

  function setUserName(name) {
    var tries = 0;
    (function go() {
      if (window.__prmsUser && window.__prmsUser.set) { window.__prmsUser.set(name); return; }
      if (++tries < 20) setTimeout(go, 300);
    })();
  }

  function loadMe() {
    return fetch("api/me").then(function (r) { return r.json(); }).then(function (d) {
      ENFORCE = d.enforce !== false;
      var i = d.identity;
      if (!d.found || !i) { ME = null; IDSTATE = "none"; }
      else if (i.expired) { ME = null; IDSTATE = "expired"; }
      else { ME = i; IDSTATE = "ok"; }
      showBanner();
    }).catch(function () { IDSTATE = "none"; });
  }

  // =========================================================== preferences
  var saveTimer = null;
  function savePrefs(p) {
    P.write(p); P.apply(p); applyRuntime(false);
    renderPersonalize();
    if (!ME) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { api("api/v9/prefs", { prefs: p }).catch(function () {}); }, 500);
  }
  function loadServerPrefs() {
    if (!ME) return Promise.resolve();
    return fetch("api/v9/prefs").then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok) return;
      if (d.prefs && Object.keys(d.prefs).length) {
        var p = Object.assign(P.read(), d.prefs);
        P.write(p); P.apply(p); applyRuntime(false); renderPersonalize();
      } else if (P.hasSaved()) {
        api("api/v9/prefs", { prefs: P.read() }).catch(function () {});
      }
    }).catch(function () {});
  }
  document.addEventListener("nprms:prefs-changed", function (e) {
    if (e.detail && e.detail.source === "theme-button") savePrefs(e.detail.prefs);
  });

  var qsgRowsApplied = null;
  function applyRuntime(first) {
    var p = P.read();
    // Sidebar
    var sb = $("#sidebar");
    if (sb && !first) {
      var want = p.sidebar === "icons";
      if (sb.classList.contains("collapsed") !== want) { var t = $("#sidebarToggle"); if (t) t.click(); }
    }
    // Rows per page — Model Drawing Status (app.js global `state`)
    try {
      if (typeof state !== "undefined" && state && state.pageSize !== p.rowsDrawing) {
        state.pageSize = p.rowsDrawing; state.page = 1;
        var sel = $("#pageSizeSel");
        if (sel) {
          if (!sel.querySelector('option[value="' + p.rowsDrawing + '"]')) {
            var o = document.createElement("option"); o.value = String(p.rowsDrawing); o.textContent = String(p.rowsDrawing); sel.appendChild(o);
          }
          sel.value = String(p.rowsDrawing);
        }
        if (typeof window.loadDashboard === "function") window.loadDashboard();
      }
    } catch (e) {}
    // Rows per page — QSG (only once the page shell exists)
    var qs = $("#qsgPageSize");
    if (qs && qsgRowsApplied !== p.rowsQsg) {
      qsgRowsApplied = p.rowsQsg;
      if (qs.value !== String(p.rowsQsg)) { qs.value = String(p.rowsQsg); qs.dispatchEvent(new Event("change")); }
    }
  }

  // Persist the sidebar state when the user uses either toggle.
  function watchSidebar() {
    var sb = $("#sidebar"); if (!sb) return;
    new MutationObserver(function () {
      var p = P.read();
      var now = sb.classList.contains("collapsed") ? "icons" : "full";
      if (p.sidebar !== now) { p.sidebar = now; P.write(p); renderPersonalize(); if (ME) { clearTimeout(saveTimer); saveTimer = setTimeout(function () { api("api/v9/prefs", { prefs: p }).catch(function () {}); }, 500); } }
    }).observe(sb, { attributes: true, attributeFilter: ["class"] });
  }

  var OPTS = {
    style: [["classic", "Classic", "Current look (default)"], ["glass", "Glass", "Frosted panels over a soft backdrop"], ["gradient", "Gradient", "Subtle accent gradients"]],
    mode: [["light", "Light"], ["dark", "Dark"], ["auto", "Auto (follow OS)"]],
    accent: [["maroon", "LG Maroon", "#a6192e"], ["lgred", "LG Red", "#a50034"], ["crimson", "Crimson", "#b91c1c"], ["rose", "Rose", "#be185d"],
      ["orange", "Orange", "#c2410c"], ["teal", "Teal", "#0f766e"], ["blue", "Blue", "#1d4ed8"], ["slate", "Slate", "#475569"]],
    density: [["comfortable", "Comfortable"], ["compact", "Compact"]],
    fontSize: [["small", "Small"], ["normal", "Normal"], ["large", "Large"]],
    sidebar: [["full", "Full"], ["icons", "Icons only"]],
    rowsDrawing: [[20, "20"], [50, "50"], [100, "100"], [500, "500"], [1000, "1000"]],
    rowsQsg: [[10, "10"], [25, "25"], [50, "50"], [100, "100"]],
    startPage: [["dashboard", "Dashboard"], ["visualize", "Data Visualize"], ["drawing", "Model Drawing Status"], ["qsg", "QSG Verification"], ["pic", "PIC"]],
  };

  function seg(key, p) {
    return '<div class="v9-seg">' + OPTS[key].map(function (o) {
      return '<button type="button" class="' + (String(p[key]) === String(o[0]) ? "on" : "") + '" data-k="' + key + '" data-v="' + o[0] + '">' + esc(o[1]) + "</button>";
    }).join("") + "</div>";
  }

  function renderPersonalize() {
    var root = $("#v9PersRoot");
    if (!root || currentPage !== "personalize") return;
    var p = P.read();
    var where = ME
      ? 'Saved to your SSO account <b>' + esc(ME.sso) + "</b> and this browser."
      : "Saved in this browser only (no SSO identity).";
    root.innerHTML =
      '<div class="v9-pers-head"><div><h2>Personalize</h2><div class="sub">Display settings apply only to you. ' + where + "</div></div>" +
      '<button type="button" class="pic-mini" id="v9Reset">Reset to default</button></div>' +
      '<div class="v9-pers-grid">' +
        '<div class="v9-card v9-span2"><h3>Style</h3><div class="v9-styles">' + OPTS.style.map(function (o) {
          return '<button type="button" class="v9-style ' + (p.style === o[0] ? "on" : "") + '" data-k="style" data-v="' + o[0] + '"><span class="v9-prev v9-prev-' + o[0] + '"><i></i><i></i><i></i></span><b>' + o[1] + "</b><small>" + o[2] + "</small></button>";
        }).join("") + "</div></div>" +
        '<div class="v9-card"><h3>Mode</h3>' + seg("mode", p) + "</div>" +
        '<div class="v9-card"><h3>Accent color</h3><div class="v9-swatches">' + OPTS.accent.map(function (o) {
          return '<button type="button" class="v9-sw ' + (p.accent === o[0] ? "on" : "") + '" data-k="accent" data-v="' + o[0] + '" title="' + o[1] + '"><i style="background:' + o[2] + '"></i><span>' + o[1] + "</span></button>";
        }).join("") + '</div><div class="v9-note">Status colors (Released, Working, Processing, Need ECO, Delayed) never change.</div></div>' +
        '<div class="v9-card"><h3>Density</h3>' + seg("density", p) + "</div>" +
        '<div class="v9-card"><h3>Text size</h3>' + seg("fontSize", p) + "</div>" +
        '<div class="v9-card"><h3>Sidebar</h3>' + seg("sidebar", p) + '<div class="v9-note">Also available from the button at the top-left.</div></div>' +
        '<div class="v9-card"><h3>Start page</h3>' + seg("startPage", p) + "</div>" +
        '<div class="v9-card"><h3>Rows per page — Model Drawing Status</h3>' + seg("rowsDrawing", p) + "</div>" +
        '<div class="v9-card"><h3>P/N per page — QSG Verification</h3>' + seg("rowsQsg", p) + "</div>" +
      "</div>";
    $$("[data-k]", root).forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-k"), v = b.getAttribute("data-v");
        var cur = P.read();
        cur[k] = (k === "rowsDrawing" || k === "rowsQsg") ? parseInt(v, 10) : v;
        savePrefs(cur);
      });
    });
    $("#v9Reset").addEventListener("click", function () {
      if (!confirm("Reset all display settings to default?")) return;
      var d = Object.assign({}, P.DEFAULTS, { mode: "light", sidebar: "full" });
      savePrefs(d);
    });
  }

  // ============================================================ live users
  function renderLive(d) {
    var users = d.users || [];
    var cnt = $("#v9LiveCount"); if (cnt) cnt.textContent = String(users.length);
    var pop = $("#v9LivePop"); if (!pop) return;
    var pods = {};
    users.forEach(function (u) { (u.pods || []).forEach(function (x) { if (x) pods[x] = 1; }); });
    var podList = Object.keys(pods);
    pop.innerHTML = '<div class="v9-pop-head">Online now <span>' + users.length + "</span></div>" +
      (users.length ? users.map(function (u) {
        var you = ME && u.sso === ME.sso ? ' <span class="v9-you">you</span>' : "";
        return '<div class="v9-user"><div class="v9-av">' + esc(initials(u.name)) + "</div><div class=\"v9-ui\">" +
          '<div class="v9-un">' + esc(v9Pretty(u.name)) + you + '</div>' +
          (u.dept ? '<div class="v9-ud">' + esc(u.dept) + "</div>" : "") +
          '<div class="v9-up">' + esc(PAGE_LABEL[u.page] || u.page || "-") + (u.item ? " · <b>" + esc(u.item) + "</b>" : "") + "</div>" +
          '<div class="v9-us"><span class="v9-st ' + (u.active ? "act" : "idle") + '">' + (u.active ? "Active" : "Idle") + "</span> online since " + esc(fmtHm(u.since)) + " WIB" + (u.tabs > 1 ? " · " + u.tabs + " tabs" : "") + "</div>" +
          "</div></div>";
      }).join("") : '<div class="v9-pop-empty">Nobody else is online.</div>') +
      '<div class="v9-pop-foot">Heartbeat 15 s · offline after 45 s · Idle after 3 min without input' +
      (podList.length ? "<br/>Pods: " + esc(podList.join(", ")) : "") + "</div>";
  }

  // =============================================================== auto sync
  // v9.2: models that failed to sync (name + reason) with a "Retry failed" button
  function failBlock(s) {
    var f = s.failures || {};
    if (!f.count) return "";
    var can = !!s.canEdit || !!ME;
    var items = (f.items || []).slice(0, 12).map(function (x) {
      return '<div class="v9-fail' + (x.persistent ? " pers" : "") + '"><b>' + esc(x.model) + "</b>" +
        (x.persistent ? '<span class="v9-pill-red">persistent</span>' : "") +
        "<small>" + esc(x.error || "unknown error") + " · " + x.runs + " run(s) · " + esc(fmtTime(x.at)) + "</small></div>";
    }).join("");
    return '<div class="v9-failbox"><div class="v9-pop-head">⚠ Models that failed to sync <span>' + f.count +
      (f.persistent ? " · " + f.persistent + " persistent" : "") + "</span></div>" + items +
      (f.count > 12 ? '<div class="v9-muted">+' + (f.count - 12) + " more</div>" : "") +
      '<button type="button" class="pic-save" id="v9RetryFail"' + (can && !s.running ? "" : " disabled") + ">Retry failed</button></div>";
  }
  // ==========================================================================
  //  v9.3 — GMES 2.0 (INC / RS / AZ / MA): block inside the Data Sync dialog +
  //  per-site rows in the Sync popover. The dialog markup is injected here, so
  //  data-sync-ui.js is not modified.
  // ==========================================================================
  var G2_HTML =
    '<div class="ds-g2" id="dsG2Box">' +
      '<div class="ds-g2-head"><span class="tag tag-gmes">GMES 2.0</span> Subsidiary plans &middot; INC &middot; RS &middot; AZ &middot; MA</div>' +
      '<div class="desc">Pull model + production date from the 4 GMES 2.0 servers (read-only). Range: today &minus;14 days &rarr; +3 months (WIB).</div>' +
      '<div class="ds-row2">' +
        '<button class="ds-go gmes" id="dsG2Go">Start GMES 2.0</button>' +
        '<button class="ds-go ds-g2-check" id="dsG2Check">Check connection</button>' +
        '<button class="ds-go cancel" id="dsG2Cancel" style="display:none">Cancel</button>' +
      '</div>' +
      '<div class="ds-hint"><b>Check connection</b> reads the 4 sites and shows a report. It saves nothing.</div>' +
      '<div class="ds-prog" id="dsG2Prog">' +
        '<div class="ds-bar gmes"><i id="dsG2Bar"></i></div>' +
        '<div class="ds-pline"><span id="dsG2Pct">0%</span><span id="dsG2Cnt"></span></div>' +
      '</div>' +
      '<div id="dsG2Sites"></div>' +
      '<div id="dsG2Report"></div>' +
      '<div class="ds-status"><span class="ds-dot" id="dsG2Dot"></span><span id="dsG2Status">Idle.</span></div>' +
    '</div>';

  function g2Mount() {
    if ($("#dsG2Box")) return true;
    var dot = $("#dsGmesDot");
    if (!dot || !dot.parentNode) return false;
    dot.parentNode.insertAdjacentHTML("afterend", G2_HTML);
    return true;
  }
  try {
    new MutationObserver(function () { g2Mount(); }).observe(document.body, { childList: true });
  } catch (e) { /* no observer: the poll below mounts it */ }
  g2Mount();

  function g2Status(kind, text, spin) {
    var d = $("#dsG2Dot"), t = $("#dsG2Status");
    if (!d || !t) return;
    d.className = "ds-dot" + (kind ? " " + kind : "");
    t.innerHTML = (spin ? '<span class="ds-spin"></span> ' : "") + esc(text);
  }

  var g2Prev = "idle";
  function g2Poll() {
    var ov = $("#dsOv");
    if (!ov || !ov.classList.contains("show")) return;
    if (!g2Mount()) return;
    fetch("api/gmes2/progress").then(function (r) { return r.json(); }).then(g2Render).catch(function () {});
  }
  function g2SiteRows(list, showSaved) {
    return (list || []).map(function (x) {
      var known = showSaved ? x.known : true;
      if (!known) return '<div class="v9-g2site">' + esc(x.sub) + ' &middot; <span class="v9-muted">no run yet</span></div>';
      var txt = x.ok
        ? "OK &middot; " + (x.models || 0) + " models" + (showSaved && x.lastOkAt ? " &middot; " + esc(fmtTime(x.lastOkAt)) : "") + (x.warn ? ' <span class="v9-muted">(' + esc(x.warn) + ")</span>" : "")
        : "FAILED &middot; " + esc(x.error || "") + (showSaved && x.lastOkAt ? " &middot; last OK " + esc(fmtTime(x.lastOkAt)) : "");
      return '<div class="v9-g2site ' + (x.ok ? "ok" : "bad") + '"><b>' + esc(x.sub) + "</b> " + txt + "</div>";
    }).join("");
  }
  function g2ReportHtml(rep) {
    if (!rep) return "";
    var rows = (rep.sites || []).map(function (s) {
      return "<tr><td><b>" + esc(s.sub) + "</b></td><td>" + s.models + "</td><td>" + s.rowsTotal + "</td><td>" + s.noDot + "</td><td>" + s.badDate +
        "</td><td>" + s.outOfWindow + "</td><td>" + s.newVsGmes + "</td><td>" + (s.hidden == null ? "-" : s.hidden) + "</td></tr>";
    }).join("");
    var samples = (rep.sites || []).map(function (s) {
      var bits = [];
      if (s.sample && s.sample.length) bits.push("sample: " + s.sample.join(" · "));
      if (s.noDotSamples && s.noDotSamples.length) bits.push('without ".SUFFIX": ' + s.noDotSamples.join(" · "));
      return bits.length ? "<small><b>" + esc(s.sub) + "</b> " + esc(bits.join(" | ")) + "</small>" : "";
    }).join("");
    return '<div class="v9-g2report"><div class="v9-pop-head">Check report <span>nothing was saved</span></div>' +
      '<div class="v9-g2sum"><span>Models found <b>' + rep.totalModels + "</b></span><span>New vs GMES <b>" + rep.newVsGmes +
      "</b></span><span>Earlier date <b>" + rep.earlier + "</b></span><span>Later date <b>" + rep.later + "</b></span><span>Same <b>" + rep.same +
      "</b></span><span>In 2+ sites <b>" + rep.merged + "</b></span><span>Hidden by Box/PIC rules <b>" + (rep.hidden == null ? "-" : rep.hidden) + "</b></span></div>" +
      '<table class="v9-g2tbl"><thead><tr><th>Site</th><th>Models</th><th>Rows</th><th>No suffix</th><th>Bad date</th><th>Out of range</th><th>New</th><th>Hidden</th></tr></thead><tbody>' +
      rows + "</tbody></table>" + samples + "</div>";
  }
  function g2Render(d) {
    if (!d || d.ok === false) return;
    var running = d.state === "running" || d.state === "stopping";
    var prog = $("#dsG2Prog"); if (prog) prog.classList.toggle("show", running || ((d.state === "done" || d.state === "error") && d.mode));
    var bar = $("#dsG2Bar"); if (bar) bar.style.width = (d.percent || 0) + "%";
    var pct = $("#dsG2Pct"); if (pct) pct.textContent = (d.percent || 0) + "%";
    var cnt = $("#dsG2Cnt"); if (cnt) cnt.textContent = (d.sites || []).length + "/4 sites" + (d.range ? " · " + d.range : "");
    var go = $("#dsG2Go"), ck = $("#dsG2Check"), cn = $("#dsG2Cancel");
    var cfg = d.config || {};
    if (go) { go.style.display = running ? "none" : "inline-block"; go.disabled = cfg.configured === false; }
    if (ck) { ck.style.display = running ? "none" : "inline-block"; ck.disabled = cfg.configured === false; }
    if (cn) cn.style.display = running ? "inline-block" : "none";
    var sitesEl = $("#dsG2Sites");
    if (sitesEl) {
      var live = (d.sites || []).length > 0 && d.state !== "idle";
      sitesEl.innerHTML = live ? g2SiteRows(d.sites, false) : g2SiteRows(d.saved, true);
    }
    var rep = $("#dsG2Report"); if (rep) rep.innerHTML = d.mode === "check" ? g2ReportHtml(d.report) : "";
    if (cfg.configured === false) g2Status("warn", "Not configured. Missing: " + (cfg.missing || []).join(", ") + ". Set them as Workspace Variables and restart.");
    else if (d.state === "running") g2Status("ok", "Reading GMES 2.0 sites...", true);
    else if (d.state === "stopping") g2Status("warn", "Cancelling...", true);
    else if (d.state === "done") g2Status("ok", d.message || "Done.");
    else if (d.state === "error") g2Status("err", d.message || "Error.");
    if (g2Prev === "running" && d.state === "done" && d.mode === "sync" && typeof window.loadDashboard === "function") { try { window.loadDashboard(); } catch (e) {} }
    g2Prev = d.state;
  }
  function g2Call(url, btn, label) {
    var orig = btn.textContent; btn.disabled = true; btn.textContent = label;
    g2Status("warn", "Connecting via your session...", true);
    return api(url, {}).then(function (d) {
      if (d.__status >= 400 || d.ok === false) { g2Status("err", "Failed: " + (d.error || d.__status)); if (d.error) alert("GMES 2.0: " + d.error); }
      else g2Status("ok", "Started. Reading the 4 sites...");
      g2Poll();
    }).catch(function (e) { g2Status("err", "Failed: " + e.message); })
      .then(function () { btn.disabled = false; btn.textContent = orig; });
  }
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("#dsG2Go,#dsG2Check,#dsG2Cancel") : null;
    if (!t) return;
    if (t.id === "dsG2Go") g2Call("api/gmes2/sync/start", t, "Starting...");
    else if (t.id === "dsG2Check") g2Call("api/gmes2/check", t, "Checking...");
    else if (t.id === "dsG2Cancel") api("api/gmes2/sync/stop", {}).then(function () { g2Poll(); });
  });
  setInterval(g2Poll, 1500);

  // GMES 2.0 rows in the Sync popover (per-site result of the last run + stored status)
  function g2Block(s) {
    var g = s.gmes2 || {};
    if (g.configured === false) {
      return '<div class="v9-src warnx"><b>GMES 2.0</b><span>NOT CONFIGURED</span><small>Missing: ' + esc((g.missing || []).join(", ")) + "</small></div>";
    }
    var lr = (s.lastResult || {}).gmes2;
    var state = !lr ? "no run yet" : (lr.skipped ? "skipped" : (lr.ok ? "OK" : "FAILED"));
    var cls = !lr || lr.skipped ? "" : (lr.ok ? "ok" : "bad");
    var chips = (g.sites || []).map(function (x) {
      if (!x.known) return '<span class="v9-g2chip">' + esc(x.sub) + " &ndash;</span>";
      return '<span class="v9-g2chip ' + (x.ok ? "ok" : "bad") + '">' + esc(x.sub) + (x.ok ? " &#10003; " + (x.models || 0) : " &#10007;") + "</span>";
    }).join("");
    var bad = (g.sites || []).filter(function (x) { return x.known && !x.ok; }).map(function (x) {
      return "<small>" + esc(x.sub) + ": " + esc(x.error || "failed") + (x.lastOkAt ? " · last OK " + esc(fmtTime(x.lastOkAt)) : " · never succeeded") + "</small>";
    }).join("");
    return '<div class="v9-src ' + cls + '"><b>GMES 2.0</b><span>' + state + '</span><div class="v9-g2row">' + chips + "</div>" + bad + "</div>";
  }
  function renderSync(s) {
    if (!s) return;
    lastSync = s;
    var ic = $("#v9SyncIc"), lbl = $("#v9SyncLbl"), chip = $("#autosyncBadge");
    if (!ic || !chip) return;
    var running = !!s.running;
    var cls = running ? "run" : (!s.enabled ? "off" : (s.phase === "error" ? "err" : ((s.failures && s.failures.count) ? "warn" : (s.phase === "done" ? "ok" : "idle"))));
    ic.className = "v9-sync-ic " + cls;
    lbl.textContent = running ? ("Sync " + (s.percent || 0) + "%") : (!s.enabled ? "Sync off" : (s.nextRunAt ? "Sync " + rel(s.nextRunAt) : "Sync"));
    chip.title = s.message || "";
    if (s.failures && s.failures.count) { lbl.textContent += " ⚠ " + s.failures.count; chip.title = (chip.title ? chip.title + " — " : "") + s.failures.count + " model(s) failed to sync"; }
    var pop = $("#v9SyncPop"); if (!pop) return;
    if (pop.contains(document.activeElement)) return; // do not re-render while the user interacts
    var lr = s.lastResult || {};
    var src = function (x, name) {
      if (!x) return '<div class="v9-src"><b>' + name + '</b><span class="v9-muted">no run yet</span></div>';
      return '<div class="v9-src ' + (x.ok ? "ok" : "bad") + '"><b>' + name + "</b><span>" + (x.ok ? "OK" : "FAILED") + (x.failed ? " (" + x.failed + " model(s) failed)" : "") + (x.mode ? " · mode " + esc(x.mode) : "") + (x.range ? " · " + esc(x.range) : "") + "</span><small>" + esc(x.message || "") + "</small></div>";
    };
    var can = !!s.canEdit || !!ME;
    var ivl = (s.intervals || [30, 60, 120, 180, 240]).map(function (m) {
      return '<option value="' + m + '"' + (m === s.intervalMin ? " selected" : "") + ">" + (m < 60 ? m + " min" : (m / 60) + (m === 60 ? " hour" : " hours")) + "</option>";
    }).join("");
    pop.innerHTML =
      '<div class="v9-pop-head">Auto sync <span class="v9-muted">read-only · GMES + GMES 2.0 + NPDM</span></div>' +
      '<div class="v9-kv"><span>Status</span><b>' + (running ? "Running " + (s.percent || 0) + "% — " + esc(s.message || "") : esc(s.enabled ? "ON" : "OFF")) + "</b></div>" +
      '<div class="v9-kv"><span>Last run</span><b>' + fmtTime(s.lastRunAt) + (s.startedBy ? " · by " + esc(s.startedBy) : "") + "</b></div>" +
      '<div class="v9-kv"><span>Next run</span><b>' + (s.enabled ? fmtTime(s.nextRunAt) + " (" + rel(s.nextRunAt) + ")" : "-") + "</b></div>" +
      '<div class="v9-kv"><span>Last success</span><b>' + fmtTime(s.lastSuccessAt) + "</b></div>" +
      src(lr.gmes, "GMES") + g2Block(s) + src(lr.npdm, "NPDM") + failBlock(s) +
      '<div class="v9-sync-ctl">' +
        '<label class="v9-switch"><input type="checkbox" id="v9SyncOn"' + (s.enabled ? " checked" : "") + (can ? "" : " disabled") + '/><span></span> Auto sync</label>' +
        '<select id="v9SyncIvl"' + (can ? "" : " disabled") + ">" + ivl + "</select>" +
        '<button type="button" class="pic-save" id="v9SyncRun"' + (can && !running ? "" : " disabled") + ">Run now</button>" +
      "</div>" +
      '<div class="v9-pop-foot">Runs with the SSO session of a user who has NPRMS open. Never writes to GMES/NPDM.' +
      (s.updatedBy ? "<br/>Settings changed by " + esc(s.updatedBy) + " · " + fmtTime(s.updatedAt) : "") +
      (can ? "" : "<br/><b>Sign in via the published app to change these settings.</b>") + '<span id="v9SyncMsg"></span></div>';
    var on = $("#v9SyncOn"), iv = $("#v9SyncIvl"), run = $("#v9SyncRun");
    var rf = $("#v9RetryFail");
    if (rf) rf.addEventListener("click", function () {
      rf.disabled = true; rf.textContent = "Starting…";
      api("api/v9/autosync/retry-failed", {}).then(function (d) {
        if (d.__status >= 400 || d.ok === false) { alert("Could not retry: " + (d.error || d.__status)); }
        else if (!d.started && d.reason) { alert("Not started: " + d.reason); }
        if (d.phase) { renderSyncSafe(d); }
        pollSyncFast();
      }).catch(function (e) { alert("Could not retry: " + e.message); });
    });
    if (on) on.addEventListener("change", function () { saveSync({ enabled: on.checked }); });
    if (iv) iv.addEventListener("change", function () { saveSync({ intervalMin: parseInt(iv.value, 10) }); });
    if (run) run.addEventListener("click", function () {
      run.disabled = true; run.textContent = "Starting…";
      api("api/v9/autosync/run", {}).then(function (d) {
        if (d.__status >= 400 || d.ok === false) { alert("Run now failed: " + (d.error || d.__status)); }
        else if (!d.started && d.reason) { alert("Not started: " + d.reason); }
        if (d.phase) { renderSyncSafe(d); }
        pollSyncFast();
      }).catch(function (e) { alert("Run now failed: " + e.message); });
    });
  }
  function renderSyncSafe(s) { var a = document.activeElement; if (a && a.blur && $("#v9SyncPop") && $("#v9SyncPop").contains(a)) a.blur(); renderSync(s); }
  function saveSync(body) {
    api("api/v9/autosync/settings", body).then(function (d) {
      if (d.__status >= 400 || d.ok === false) alert("Could not save: " + (d.error || d.__status));
      renderSyncSafe(d.phase ? d : lastSync);
      if (!d.phase) refreshSync();
    }).catch(function (e) { alert("Could not save: " + e.message); });
  }
  function refreshSync() {
    return fetch("api/autosync/status").then(function (r) { return r.json(); }).then(renderSync).catch(function () {});
  }
  var fastTimer = null;
  function pollSyncFast() {
    clearInterval(fastTimer);
    var n = 0;
    fastTimer = setInterval(function () {
      refreshSync().then(function () { if (++n > 400 || (lastSync && !lastSync.running && n > 3)) clearInterval(fastTimer); });
    }, 3000);
  }

  // ================================================================== locks
  function lockMap() {
    var m = {};
    lastLocks.forEach(function (l) { m[l.key] = l; });
    return m;
  }
  function othersLock(m, key) {
    var l = m[key];
    if (!l) return null;
    if (ME && l.sso === ME.sso) return null;
    return l;
  }
  function setDisabled(el, on) {
    if (!el) return;
    if (on) { if (!el.disabled) { el.disabled = true; el.setAttribute("data-v9dis", "1"); } }
    else if (el.getAttribute("data-v9dis") === "1") { el.disabled = false; el.removeAttribute("data-v9dis"); }
  }
  function applyQsgLocks() {
    var m = lockMap();
    $$("#qsgList .qsg-group").forEach(function (g) {
      var pn = String(g.getAttribute("data-pn") || "").trim().toUpperCase();
      var l = othersLock(m, "qsg:" + pn);
      g.classList.toggle("v9-locked", !!l);
      var head = $(".qsg-group-head", g);
      var badge = head ? $(".v9-lockbadge", head) : null;
      if (l) {
        var txt = "🔒 " + v9Pretty(l.name);
        if (!badge && head) { badge = document.createElement("span"); badge.className = "v9-lockbadge"; var sp = $(".spacer", head); head.insertBefore(badge, sp || null); }
        if (badge && badge.textContent !== txt) { badge.textContent = txt; badge.title = l.name + " is editing this P/N"; }
      } else if (badge) badge.remove();
      $$(".qsg-cb, [data-checkall], [data-uncheckall], [data-del-pattern]", g).forEach(function (el) { setDisabled(el, !!l); });
    });
  }
  function picKeyOf(tr) {
    var tab = $("#page-pic .pic-tab.active");
    var t = tab ? tab.getAttribute("data-tab") : "suffix";
    var first = tr ? $(".pic-in", tr) : null;
    if (!first) return "";
    var id = String(first.value || "").trim().toUpperCase();
    if (!id) return "";
    return (t === "box" ? "box:" : "pic:") + id;
  }
  function applyPicLocks() {
    var m = lockMap();
    $$("#picTbody tr").forEach(function (tr) {
      var key = picKeyOf(tr);
      var l = key ? othersLock(m, key) : null;
      tr.classList.toggle("v9-locked", !!l);
      $$("input, select, button", tr).forEach(function (el) { setDisabled(el, !!l); });
      var last = tr.lastElementChild;
      var badge = last ? $(".v9-lockbadge", last) : null;
      if (l) {
        var txt = "🔒 " + v9Pretty(l.name);
        if (!badge && last) { badge = document.createElement("span"); badge.className = "v9-lockbadge"; last.insertBefore(badge, last.firstChild); }
        if (badge && badge.textContent !== txt) badge.textContent = txt;
        tr.title = l.name + " is editing this row";
      } else { if (badge) badge.remove(); if (tr.title) tr.title = ""; }
    });
  }
  function applyLocks() { applyQsgLocks(); applyPicLocks(); }

  var obsTimer = null;
  function observe(sel) {
    var el = $(sel);
    if (!el) return false;
    if (el.__v9obs) return true;
    el.__v9obs = true;
    new MutationObserver(function () { clearTimeout(obsTimer); obsTimer = setTimeout(applyLocks, 60); }).observe(el, { childList: true, subtree: true });
    return true;
  }

  // QSG: what the user is editing
  function findGroup(pnU) {
    var gs = $$("#qsgList .qsg-group");
    for (var i = 0; i < gs.length; i++) if (String(gs[i].getAttribute("data-pn") || "").trim().toUpperCase() === pnU) return gs[i];
    return null;
  }
  function markQsg(pn) {
    var u = String(pn || "").trim().toUpperCase();
    if (!u) return;
    qsgEdited.set(u, pn); lastQsgPn = pn;
  }
  document.addEventListener("change", function (e) {
    var cb = e.target && e.target.closest ? e.target.closest(".qsg-cb") : null;
    if (cb) markQsg(cb.getAttribute("data-pn"));
  }, true);
  document.addEventListener("click", function (e) {
    if (!e.target || !e.target.closest) return;
    var b = e.target.closest("[data-checkall],[data-uncheckall],[data-del-pattern]");
    if (b) markQsg(b.getAttribute("data-checkall") || b.getAttribute("data-uncheckall") || String(b.getAttribute("data-del-pattern") || "").split("|||")[0]);
    var g = e.target.closest("#qsgList .qsg-group");
    if (g) lastQsgPn = g.getAttribute("data-pn") || lastQsgPn;
    if (e.target.closest("#picSave")) setTimeout(function () { picEdited.clear(); }, 4000);
  }, true);

  // PIC: lock a row as soon as the user starts editing an existing row
  function onPicEdit(e) {
    var tr = e.target && e.target.closest ? e.target.closest("#picTbody tr") : null;
    if (!tr) return;
    var first = $(".pic-in", tr);
    if (!first || !first.readOnly) return; // new rows: checked on save
    var key = picKeyOf(tr);
    if (!key) return;
    lastPicRow = key.slice(4);
    if (picEdited.has(key)) return;
    picEdited.add(key);
    if (!ME) return;
    api("api/v9/lock", { key: key }).then(function (d) {
      if (d.__status === 423) {
        picEdited.delete(key);
        alert((d.error || "This row is locked.") + "\nYour change will be rejected when you save.");
      }
    }).catch(function () {});
  }
  document.addEventListener("input", onPicEdit, true);
  document.addEventListener("change", onPicEdit, true);

  function currentHolds() {
    var out = [];
    qsgEdited.forEach(function (orig, u) {
      var g = findGroup(u);
      if (currentPage === "qsg" && g && g.classList.contains("open")) out.push("qsg:" + u);
      else qsgEdited.delete(u);
    });
    picEdited.forEach(function (k) { out.push(k); });
    return out;
  }
  function currentItem() {
    if (currentPage === "drawing") {
      var tr = $("#tableBody tr.active");
      if (tr) { try { return decodeURIComponent(tr.getAttribute("data-suffix") || ""); } catch (e) { return ""; } }
      return "";
    }
    if (currentPage === "qsg") return lastQsgPn ? "P/N " + lastQsgPn : "";
    if (currentPage === "pic") {
      var t = $("#page-pic .pic-tab.active");
      return (t ? t.textContent.trim() : "") + (lastPicRow ? " · " + lastPicRow : "");
    }
    return "";
  }

  // ============================================================= heartbeat
  ["mousemove", "mousedown", "keydown", "wheel", "touchstart", "scroll"].forEach(function (ev) {
    window.addEventListener(ev, function () { lastInput = Date.now(); }, { passive: true, capture: true });
  });
  var beating = false;
  function beat() {
    if (beating) return;
    beating = true;
    api("api/v9/heartbeat", {
      sid: SID, page: currentPage, item: currentItem(),
      active: Date.now() - lastInput < IDLE_MS, holds: currentHolds(),
    }).then(function (d) {
      if (!d || !d.ok) return;
      lastLocks = d.locks || [];
      renderLive(d);
      applyLocks();
      if (d.sync) renderSync(Object.assign({ canEdit: !!ME }, d.sync));
    }).catch(function () {}).then(function () { beating = false; });
  }

  // ================================================================ events
  document.addEventListener("prms:page-changed", function (e) {
    currentPage = (e.detail && e.detail.page) || currentPage;
    if (currentPage === "personalize") renderPersonalize();
    if (currentPage === "qsg") setTimeout(function () { observe("#qsgList"); applyRuntime(false); applyLocks(); }, 0);
    if (currentPage === "pic") setTimeout(function () { observe("#picTbody"); applyLocks(); }, 0);
    setTimeout(beat, 50);
  });

  function start() {
    mountTopbar();
    watchSidebar();
    // Start page (sidebar.js has already opened "dashboard" at this point).
    setTimeout(function () {
      var sp = P.read().startPage;
      if (sp && sp !== "dashboard") { var b = $('.nav-item[data-page="' + sp + '"]'); if (b) b.click(); }
    }, 0);
    applyRuntime(true);
    loadMe().then(loadServerPrefs).then(function () { beat(); setInterval(beat, HB_MS); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();

