/* G-MATE v0.6.0 front-end add-on (loaded last, after v05.js).
   - Personalize page: theme style (Classic = the original look, Glass, Gradient), Light / Dark / Auto, LG accent colour,
     density, text size, sidebar, rows per page, start page. Saved per SSO user (server) and on this PC (instant).
   - Live users in the top bar. Ticking items of a model (or editing its value) locks that model for the others.
   - Auto sync (read-only) status in the top bar + admin settings / Run now.
   - Run Write: selects every Ready item (value from the rules) and opens the normal dry-run / confirm screen.
   - All times shown in WIB (UTC+7). */
(function () {
  "use strict";
  var G = window.GM;
  if (!G) return;
  var P = G.PAGES, ACT = G.ACT, BIND = G.BIND, S = G.S, T = S.tbl;
  var api = G.api, esc = G.esc, toast = G.toast, setHtml = G.setHtml;
  function $(id) { return document.getElementById(id); }

  /* ================= WIB time ================= */
  var WIB = 7 * 3600000;
  function fmtWib(s) {
    if (!s) return "";
    var str = String(s);
    if (/(Z|[+-]\d\d:?\d\d)$/.test(str)) { var t = Date.parse(str); if (!isNaN(t)) return new Date(t + WIB).toISOString().replace("T", " ").slice(0, 16); }
    return str.replace("T", " ").slice(0, 16);
  }
  function hm(s) { var f = fmtWib(s); return f ? f.slice(11, 16) : ""; }
  function todayWib() { return new Date(Date.now() + WIB).toISOString().slice(0, 10); }
  G.fmtTime = fmtWib; G.fmtWib = fmtWib;
  S.today = todayWib();
  setInterval(function () { S.today = todayWib(); }, 60000);

  /* ================= preferences ================= */
  var DEF = { style: "classic", mode: "light", accent: "maroon", density: "comfortable", font: "m", sidebar: "expanded", rows: 100, start: "dashboard" };
  var ACCENTS = {   // [label, light colour, dark shade, colour used in dark mode]
    maroon: ["LG Maroon (original)", "#a6192e", "#7d1222", "#e0364f"],
    lgred: ["LG Red", "#a50034", "#780026", "#e2336f"],
    wine: ["Wine", "#7b1e3a", "#561327", "#d0587c"],
    crimson: ["Crimson", "#c8102e", "#930b21", "#f0485f"],
    rose: ["Rose", "#b0305a", "#822141", "#e66b92"],
  };
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  var hadLocal = false;
  function merge(p) {
    var o = {}, k;
    for (k in DEF) o[k] = DEF[k];
    if (p) for (k in DEF) if (p[k] != null && p[k] !== "") o[k] = k === "rows" ? Number(p[k]) || DEF.rows : p[k];
    return o;
  }
  var PR = (function () {
    try {
      var s = localStorage.getItem("gm_prefs");
      if (s) { hadLocal = true; return merge(JSON.parse(s)); }
      var th = localStorage.getItem("gm_theme");
      return merge(th ? { mode: th } : null);
    } catch (e) { return merge(null); }
  })();
  function effMode() { return PR.mode === "auto" ? (mq && mq.matches ? "dark" : "light") : PR.mode; }
  function apply() {
    var h = document.documentElement, mode = effMode(), a = ACCENTS[PR.accent] || ACCENTS.maroon;
    h.setAttribute("data-theme", mode); h.setAttribute("data-style", PR.style); h.setAttribute("data-density", PR.density);
    h.setAttribute("data-font", PR.font); h.setAttribute("data-sidebar", PR.sidebar);
    if (PR.accent === "maroon") ["--lg-red", "--lg-red-dark", "--lg-red-soft"].forEach(function (v) { h.style.removeProperty(v); });
    else {
      var c = mode === "dark" ? a[3] : a[1];
      h.style.setProperty("--lg-red", c); h.style.setProperty("--lg-red-dark", a[2]);
      h.style.setProperty("--lg-red-soft", mode === "dark" ? "color-mix(in srgb, " + c + " 18%, #171d2b)" : "color-mix(in srgb, " + c + " 10%, #ffffff)");
    }
    var b = $("themeBtn"); if (b) b.textContent = mode === "dark" ? "Light" : "Dark";
    try { localStorage.setItem("gm_theme", mode); } catch (e) { /* ignore */ }
  }
  var saveT = null;
  function save() {
    try { localStorage.setItem("gm_prefs", JSON.stringify(PR)); } catch (e) { /* ignore */ }
    clearTimeout(saveT);
    saveT = setTimeout(function () {
      if (S.me) api("PUT", "api/prefs", { prefs: PR }).then(function (r) { if (!r.ok) toast("Saved on this PC only: " + G.errMsg(r), true); });
    }, 500);
  }
  if (mq && mq.addEventListener) mq.addEventListener("change", function () { if (PR.mode === "auto") apply(); });
  apply();
  T.size = PR.rows;

  ACT.theme = function () { PR.mode = effMode() === "dark" ? "light" : "dark"; apply(); save(); if (S.page === "personalize") P.personalize.render(); };

  /* ================= top bar: sidebar toggle + live bar ================= */
  var topbar = document.querySelector(".topbar"), ta = $("topActions");
  if (topbar && !$("sbToggle")) topbar.insertAdjacentHTML("afterbegin", '<button class="btn sm" id="sbToggle" data-act="sbtoggle" title="Collapse / expand the sidebar">&#9776;</button>');
  if (ta && !$("liveBar")) ta.insertAdjacentHTML("beforebegin", '<div id="liveBar"></div>');
  ACT.sbtoggle = function () { PR.sidebar = PR.sidebar === "collapsed" ? "expanded" : "collapsed"; apply(); save(); if (S.page === "personalize") P.personalize.render(); };
  // tooltips on nav items (useful when the sidebar shows icons only)
  var nav = $("nav");
  function navTitles() {
    var a = nav ? nav.querySelectorAll("a") : [];
    for (var i = 0; i < a.length; i++) { var t = a[i].lastChild; if (t && !a[i].title) a[i].title = String(t.textContent || "").trim(); }
  }
  if (nav && window.MutationObserver) new MutationObserver(navTitles).observe(nav, { childList: true });
  navTitles();

  /* ================= Personalize page ================= */
  var PAGE_NAMES = { dashboard: "Dashboard & Input", manual: "Add Manual", models: "GV Item by Model", registered: "Registered Model", flow: "Item Flow", essential: "Essential Item", database: "Database", settings: "Settings", personalize: "Personalize" };
  var STARTS = ["dashboard", "manual", "models", "registered", "flow", "essential", "database", "personalize"];
  var STYLES = [
    ["classic", "Classic", "The current G-Mate look: white cards, maroon accents."],
    ["glass", "Glass", "Frosted see-through cards over a soft maroon background."],
    ["gradient", "Gradient", "Maroon gradient sidebar and top bar, accent strip on the cards."],
  ];
  function seg(k, opts) {
    return '<div class="seg">' + opts.map(function (o) {
      return '<button data-act="pset" data-k="' + k + '" data-v="' + esc(o[0]) + '" class="' + (String(PR[k]) === String(o[0]) ? "on" : "") + '">' + esc(o[1]) + "</button>";
    }).join("") + "</div>";
  }
  function prow(label, inner, hint) { return '<div class="prow"><label>' + esc(label) + "</label><div>" + inner + (hint ? '<div class="muted" style="margin-top:5px">' + hint + "</div>" : "") + "</div></div>"; }
  P.personalize = {
    title: "Personalize",
    render: function () {
      var tiles = STYLES.map(function (s) {
        return '<button class="ptile' + (PR.style === s[0] ? " on" : "") + '" data-act="pset" data-k="style" data-v="' + s[0] + '"><span class="pv pv-' + s[0] + '"><i></i><b></b></span><b>' + esc(s[1]) + (s[0] === "classic" ? ' <span class="chip">original</span>' : "") + "</b><small>" + esc(s[2]) + "</small></button>";
      }).join("");
      var acc = '<div class="flex" style="flex-wrap:wrap;gap:8px">' + Object.keys(ACCENTS).map(function (k) {
        var a = ACCENTS[k];
        return '<button class="acc' + (PR.accent === k ? " on" : "") + '" data-act="pset" data-k="accent" data-v="' + k + '"><span class="swatch" style="background:' + a[1] + '"></span>' + esc(a[0]) + "</button>";
      }).join("") + "</div>";
      var start = '<select data-bind="pstart" style="max-width:260px">' + STARTS.map(function (k) { return '<option value="' + k + '"' + (PR.start === k ? " selected" : "") + ">" + esc(PAGE_NAMES[k]) + "</option>"; }).join("") + "</select>";
      setHtml("view",
        '<div class="card"><h3>Theme</h3><p class="muted">Saved to your SSO account, so it follows you to any PC. It only changes what <b>you</b> see.</p><div class="pgrid">' + tiles + "</div></div>" +
        '<div class="card"><h3>Appearance</h3>' +
        prow("Mode", seg("mode", [["light", "Light"], ["dark", "Dark"], ["auto", "Auto (follow Windows)"]])) +
        prow("Accent colour", acc, "All options stay in the LG maroon / red family.") +
        prow("Density", seg("density", [["comfortable", "Comfortable"], ["compact", "Compact"]]), "Compact shows more rows on the screen.") +
        prow("Text size", seg("font", [["s", "Small"], ["m", "Normal"], ["l", "Large"]])) +
        prow("Sidebar", seg("sidebar", [["expanded", "Expanded"], ["collapsed", "Icons only"]]), "Also with the &#9776; button at the top left.") + "</div>" +
        '<div class="card"><h3>Work</h3>' +
        prow("Rows per page", seg("rows", [[20, "20"], [50, "50"], [100, "100"], [200, "200"], [500, "500"]]), "Long lists scroll inside the table; the column titles and filters stay visible.") +
        prow("Start page", start, "The page G-Mate opens with.") + "</div>" +
        '<div class="card"><div class="flex-between"><span class="muted">All times in G-Mate are shown in <b>WIB (UTC+7)</b>.</span><button class="btn" data-act="preset">Reset to default</button></div></div>');
    },
  };
  ACT.pset = function (el) {
    var k = el.getAttribute("data-k"), v = el.getAttribute("data-v");
    PR[k] = k === "rows" ? Number(v) : v;
    if (k === "rows") { T.size = PR.rows; T.page = 1; }
    apply(); save(); P.personalize.render();
  };
  BIND.pstart = function (el, ev) { if (ev.type !== "change") return; PR.start = el.value; save(); toast("Start page: " + (PAGE_NAMES[el.value] || el.value)); };
  ACT.preset = function () { PR = merge(null); T.size = PR.rows; apply(); save(); P.personalize.render(); toast("Back to the default look"); };

  /* ================= live users + model locks ================= */
  var LV = { online: [], locks: {}, auto: null, input: Date.now(), busy: false, again: false, viewing: "", edit: "", t: null };
  ["mousemove", "keydown", "click", "wheel", "touchstart"].forEach(function (ev) { document.addEventListener(ev, function () { LV.input = Date.now(); }, { passive: true }); });
  function lockedBy(model) { var l = (LV.locks || {})[String(model || "").toUpperCase()]; return l && S.me && l.sso !== S.me.sso ? l : null; }
  function byId() {
    var d = S.data; if (!d || !d.rows) return {};
    if (!d.byId) { d.byId = {}; d.rows.forEach(function (r) { d.byId[r.id] = r; }); }
    return d.byId;
  }
  function modelOf(id) { var r = byId()[id]; return r ? String(r.model || "").toUpperCase() : ""; }
  function myModels() {
    var m = {}, b = byId();
    Object.keys(T.sel).forEach(function (id) { var r = b[id]; if (r && r.model) m[String(r.model).toUpperCase()] = 1; });
    if (LV.edit) { if ($("f_val")) m[LV.edit] = 1; else LV.edit = ""; }
    return Object.keys(m);
  }
  function initials(n) { var w = String(n || "?").trim().split(/\s+/); return ((w[0] || "?").charAt(0) + (w[1] ? w[1].charAt(0) : "")).toUpperCase(); }
  function short(n) { var w = String(n || "").trim().split(/\s+/)[0] || ""; return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }
  function rerender() { if (S.page === "dashboard" && $("tblBody") && ACT.prev) { T.page++; ACT.prev(); } }

  function beat() {
    if (!S.me) return;
    if (LV.busy) { LV.again = true; return; }
    LV.busy = true;
    var viewing = S.page === "dashboard" && LV.viewing && T.open && T.open[LV.viewing] ? LV.viewing : "";
    api("POST", "api/live/beat", { page: S.page, viewing: viewing, idle: Date.now() - LV.input > 180000, models: myModels() }).then(function (r) {
      LV.busy = false;
      if (LV.again) { LV.again = false; soon(); }
      if (!r || !r.ok) return;
      LV.online = r.online || []; LV.locks = r.locks || {}; LV.auto = r.autosync || null;
      if (r.denied && r.denied.length) handleDenied(r.denied);
      if ((r.jobRunning || r.autoStarted) && !S.poll && G.startPolling) G.startPolling();
      renderLive(); decorate();
    });
  }
  function soon() { clearTimeout(LV.t); LV.t = setTimeout(beat, 300); }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) soon(); });

  function handleDenied(list) {
    var bad = {}, b = byId(), n = 0;
    list.forEach(function (d) { bad[d.model] = d.by; });
    Object.keys(T.sel).forEach(function (id) { var r = b[id]; if (r && bad[String(r.model).toUpperCase()]) { delete T.sel[id]; n++; } });
    if (LV.edit && bad[LV.edit]) toast("\uD83D\uDD12 " + LV.edit + " is being worked on by " + bad[LV.edit] + ": your value will not be saved.", true);
    if (n) { toast("\uD83D\uDD12 " + list.map(function (d) { return d.model + " (" + d.by + ")"; }).join(", ") + " is already being worked on: " + n + " item(s) were unticked.", true); rerender(); }
  }

  function renderLive() {
    var bar = $("liveBar"); if (!bar) return;
    var a = LV.auto, h = "";
    if (a) {
      var cls = a.running ? "as-run" : !a.enabled ? "" : a.last.state === "error" ? "warn" : "as-on";
      var txt = a.running ? "\u27F3 Auto sync running\u2026" : !a.enabled ? "\u27F3 Auto sync OFF" : "\u27F3 Auto sync \u00B7 last " + (hm(a.last.end || a.last.start) || "\u2014") + " \u00B7 next " + (hm(a.next) || "\u2014") + " WIB";
      h += '<span class="chip btn-chip ' + cls + '" data-act="asopen" title="' + esc(a.last.msg || "Read-only sync of GMES + NPDM") + '">' + esc(txt) + "</span>";
    }
    var on = LV.online || [];
    h += '<span class="chip btn-chip" data-act="liveopen" title="' + esc(on.map(function (o) { return o.name + (o.idle ? " (idle)" : ""); }).join(", ")) + '"><span class="avs">' +
      on.slice(0, 4).map(function (o) { return '<span class="av' + (o.idle ? " idle" : "") + '">' + esc(initials(o.name)) + "</span>"; }).join("") + '</span><i class="dot"></i>' + on.length + " online</span>";
    if (bar.getAttribute("data-h") !== h) { bar.innerHTML = h; bar.setAttribute("data-h", h); }
  }

  // Marks locked / viewed model.suffix rows on the dashboard and disables their checkboxes; adds the Run Write button.
  function setLock(el, l) {
    if (!el) return;
    if (l) { if (!el.disabled || el.getAttribute("data-lkd")) { el.disabled = true; el.setAttribute("data-lkd", "1"); el.title = "Locked: " + l.name + " is working on this model"; } }
    else if (el.getAttribute("data-lkd")) { el.disabled = false; el.removeAttribute("data-lkd"); el.title = ""; }
  }
  function decorate() {
    if (S.page !== "dashboard") return;
    var rb = $("runBtn");
    if (rb && !$("runWriteBtn")) rb.insertAdjacentHTML("beforebegin", '<button class="btn outline" data-act="runwrite" id="runWriteBtn" title="Selects every Ready item (value from the rules) of the listed model.suffix, earliest production date first, up to ' + (S.maxBatch || 20) + ' models, then opens the same dry-run / confirm screen as Run Registration.">\u26A1 Run Write (auto)</button>');
    var body = $("tblBody"); if (!body || !S.me) return;
    var trs = body.querySelectorAll("tr.grp"), me = S.me.sso;
    for (var i = 0; i < trs.length; i++) {
      var tr = trs[i], ob = tr.querySelector('[data-act="gopen"]'); if (!ob) continue;
      var ms = ob.getAttribute("data-k"), model = String(ms).split(".")[0].toUpperCase(), l = lockedBy(model);
      var viewers = (LV.online || []).filter(function (o) { return o.sso !== me && o.viewing === ms; }).map(function (o) { return o.name; });
      var html = l ? '<span class="chip lk" title="Locked: ' + esc(l.name) + ' has items of this model ticked or is editing a value">\uD83D\uDD12 ' + esc(short(l.name)) + "</span>" :
        viewers.length ? '<span class="chip vw" title="Opened by: ' + esc(viewers.join(", ")) + '">\uD83D\uDC41 ' + esc(short(viewers[0])) + (viewers.length > 1 ? " +" + (viewers.length - 1) : "") + "</span>" : "";
      var cell = tr.children[2], holder = cell ? cell.querySelector(".lvtag") : null;
      if (cell) {
        if (!html) { if (holder) holder.parentNode.removeChild(holder); }
        else {
          if (!holder) { holder = document.createElement("span"); holder.className = "lvtag"; cell.appendChild(holder); }
          if (holder.getAttribute("data-h") !== html) { holder.innerHTML = html; holder.setAttribute("data-h", html); }
        }
      }
      if (tr.classList) { if (l) tr.classList.add("locked"); else tr.classList.remove("locked"); }
      setLock(tr.querySelector('input[data-act="gsel"]'), l);
      var nx = tr.nextElementSibling;
      if (nx && nx.classList && nx.classList.contains("sub-row")) {
        var els = nx.querySelectorAll('input[data-act="isel"],button[data-act="editval"],button[data-act="gready"]');
        for (var k = 0; k < els.length; k++) setLock(els[k], l);
      }
    }
  }
  var vw = $("view"), pend = false;
  if (vw && window.MutationObserver) new MutationObserver(function () {
    if (pend) return; pend = true;
    (window.requestAnimationFrame || setTimeout)(function () { pend = false; decorate(); });
  }).observe(vw, { childList: true, subtree: true });

  function guardModel(model) {
    var l = lockedBy(model);
    if (l) { toast("\uD83D\uDD12 " + model + " is being worked on by " + l.name + ". Try again when they are done.", true); return false; }
    return true;
  }
  function grpModel(el) { var g = T.groupMap && T.groupMap[el.getAttribute("data-k")]; return g && g.rows[0] ? String(g.rows[0].model).toUpperCase() : ""; }
  var oIsel = ACT.isel;
  ACT.isel = function (el, ev) { var id = el.getAttribute("data-id"); if (!T.sel[id] && !guardModel(modelOf(id))) { el.checked = false; return; } oIsel(el, ev); soon(); };
  ACT.sel = ACT.isel;
  var oGsel = ACT.gsel;
  ACT.gsel = function (el, ev) { if (!guardModel(grpModel(el))) { el.checked = false; return; } oGsel(el, ev); soon(); };
  var oGready = ACT.gready;
  ACT.gready = function (el, ev) { if (!guardModel(grpModel(el))) return; oGready(el, ev); soon(); };
  var oGclear = ACT.gclear;
  ACT.gclear = function (el, ev) { oGclear(el, ev); soon(); };
  var oSelall = ACT.selallg;
  ACT.selallg = function (el, ev) {
    var keep = T.flat || [], free = keep.filter(function (r) { return !lockedBy(r.model); });
    T.flat = free; oSelall(el, ev); soon();
    if (free.length < keep.length) toast("Rows of models locked by others were not selected.", true);
  };
  var oEdit = ACT.editval;
  ACT.editval = function (el, ev) {
    var m = modelOf(el.getAttribute("data-id"));
    if (m && !guardModel(m)) return;
    LV.edit = m; oEdit(el, ev); soon();
  };
  var oOpen = ACT.gopen;
  ACT.gopen = function (el, ev) { var k = el.getAttribute("data-k"); oOpen(el, ev); LV.viewing = T.open[k] ? k : ""; soon(); };
  var oClear = ACT.clearfilters;
  if (oClear) ACT.clearfilters = function (el, ev) { oClear(el, ev); soon(); };

  /* ================= Run Write: auto-select every Ready item, then the normal dry-run ================= */
  ACT.runwrite = function () {
    var groups = T.groups || [], max = S.maxBatch || 20, models = {}, sel = {}, n = 0, locked = 0, more = 0;
    for (var i = 0; i < groups.length; i++) {
      var rd = groups[i].rows.filter(function (r) { return r.state === "ready"; });
      if (!rd.length) continue;
      var m = String(rd[0].model).toUpperCase();
      if (lockedBy(m)) { locked++; continue; }
      if (!models[m] && Object.keys(models).length >= max) { more++; continue; }
      models[m] = 1;
      rd.forEach(function (r) { sel[r.id] = 1; n++; });
    }
    if (!n) return toast("No Ready item in the current list" + (locked ? " (" + locked + " model.suffix locked by others)" : "") + ".", true);
    T.sel = sel; rerender(); soon();
    toast(n + " Ready item(s) in " + Object.keys(models).length + " model(s) selected" + (more ? "; " + more + " more model.suffix wait for the next run (max " + max + " models per run)" : "") + (locked ? "; " + locked + " locked by others skipped" : "") + ".");
    ACT.run();
  };

  /* ================= online list ================= */
  ACT.liveopen = function () {
    var on = LV.online || [], me = S.me ? S.me.sso : "", lkKeys = Object.keys(LV.locks || {}).sort();
    var rows = on.map(function (o) {
      return '<tr><td><i class="dot' + (o.idle ? " idle" : "") + '"></i> <b>' + esc(o.name) + "</b>" + (o.sso === me ? ' <span class="chip">you</span>' : "") + (o.admin ? ' <span class="chip">admin</span>' : "") +
        '</td><td class="mono">' + esc(o.sso) + "</td><td>" + esc(PAGE_NAMES[o.page] || o.page || "\u2014") + '</td><td class="mono">' + esc(o.viewing || "\u2014") + "</td><td>" + (o.idle ? "Idle" : "Active") + "</td><td>" + esc(hm(o.since)) + " WIB</td></tr>";
    }).join("");
    var lk = lkKeys.map(function (m) { var l = LV.locks[m]; return '<tr><td class="mono">' + esc(m) + "</td><td>" + esc(l.name) + "</td><td>" + esc(hm(l.since)) + " WIB</td></tr>"; }).join("");
    G.openModal("<h3>Online now (" + on.length + ")</h3>" + G.table(["Name", "SSO", "Page", "Opened model.suffix", "Status", "Online since"], rows) +
      '<h3 style="margin-top:18px">Locked models (' + lkKeys.length + ')</h3><p class="muted">A model is locked while someone has its items ticked or is editing its value. Others cannot tick, edit or register it until the lock is released (automatically within 45 s after they untick, close G-Mate or go offline). Idle = no mouse / keyboard for 3 minutes.</p>' +
      G.table(["Model", "Locked by", "Since"], lk) + '<div class="foot"><button class="btn" data-act="closemodal">Close</button></div>', true);
  };

  /* ================= auto sync dialog ================= */
  var INTV = [[30, "30 minutes"], [60, "1 hour (default)"], [120, "2 hours"], [180, "3 hours"], [240, "4 hours"]];
  ACT.asopen = function () {
    G.openModal(G.loading("Loading auto sync\u2026"));
    api("GET", "api/autosync").then(function (r) {
      if (!r.ok) return G.openModal(G.errorCard(r) + '<div class="foot"><button class="btn" data-act="closemodal">Close</button></div>');
      var a = r.autosync, ad = S.isAdmin, dis = ad ? "" : " disabled";
      var st = a.running ? G.pill("running", "Running now") : !a.enabled ? G.pill("skipped", "OFF") : a.last.state === "error" ? G.pill("failed", "ON \u00B7 last run had errors") : G.pill("done", "ON");
      var cb = function (id, on, label) { return '<label class="check-inline"><input type="checkbox" id="' + id + '"' + (on ? " checked" : "") + dis + "> " + label + "</label>"; };
      G.openModal("<h3>Auto sync (read-only)</h3>" +
        '<p class="muted">Every <b>' + esc(a.interval) + " minutes</b> G-Mate reads the <b>GMES Daily Missing Item List</b> (today, WIB) and the <b>NPDM released models</b>, then refreshes the list. It runs on the SSO session of someone who has G-Mate open at that moment (used only for that run, never stored). It <b>never writes to GMES</b>: registration still goes through Run Registration / Run Write with dry-run and confirmation.</p>" +
        '<dl class="kv"><dt>Status</dt><dd>' + st + "</dd><dt>Last run</dt><dd>" + (a.last.start ? esc(fmtWib(a.last.start)) + " WIB" + (a.last.end ? " \u2192 " + esc(hm(a.last.end)) + " WIB" : "") + " \u00B7 session of " + esc(a.last.by || "?") : "never") +
        '</dd><dt>Result</dt><dd class="muted" style="white-space:pre-wrap">' + esc(a.last.msg || "\u2014") + "</dd><dt>Next run</dt><dd>" + (a.enabled && a.next ? esc(fmtWib(a.next)) + " WIB (when someone has G-Mate open)" : "\u2014") + "</dd></dl>" +
        '<h3 style="margin-top:16px">Settings' + (ad ? "" : ' <span class="muted">(admins only)</span>') + "</h3>" +
        '<div class="row2"><div class="field">' + cb("as_en", a.enabled, "<b>Auto sync ON</b>") + '</div><div class="field"><label>Interval</label><select id="as_int"' + dis + ">" +
        INTV.map(function (x) { return '<option value="' + x[0] + '"' + (Number(a.interval) === x[0] ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select></div></div>" +
        '<div class="row2"><div class="field">' + cb("as_gm", a.gmes, "GMES Daily Missing Item List") + '</div><div class="field">' + cb("as_np", a.npdm, "NPDM released models (BOM scan)") + "</div></div>" +
        '<div class="field"><label>NPDM release-date window (days back, 7 - 365)</label><input type="number" id="as_days" min="7" max="365" value="' + esc(a.days) + '" style="max-width:120px"' + dis + "></div>" +
        '<div class="foot"><button class="btn" data-act="closemodal">Close</button>' + (ad ? '<button class="btn outline" data-act="asrun"' + (a.running ? " disabled" : "") + '>\u27F3 Run now</button><button class="btn primary" data-act="assave">Save</button>' : "") + "</div>");
    });
  };
  ACT.assave = function () {
    api("PUT", "api/autosync", { enabled: G.chk("as_en"), interval: Number(G.val("as_int")), gmes: G.chk("as_gm"), npdm: G.chk("as_np"), days: Number(G.val("as_days")) }).then(function (r) {
      if (!r.ok) return toast(G.errMsg(r), true);
      LV.auto = r.autosync; renderLive(); G.closeModal(); toast("Auto sync settings saved");
    });
  };
  ACT.asrun = function () {
    api("POST", "api/autosync/run", {}).then(function (r) {
      if (!r.ok) return toast(G.errMsg(r), true);
      G.closeModal(); S.jobNote = null; toast("Auto sync started (read-only)"); G.startPolling(); soon();
    });
  };

  /* ================= start ================= */
  function afterLogin() {
    if (!S.me) return;
    api("GET", "api/prefs").then(function (r) {
      if (r.ok && r.prefs && Object.keys(r.prefs).length) {
        var size = PR.rows;
        PR = merge(r.prefs); apply();
        try { localStorage.setItem("gm_prefs", JSON.stringify(PR)); } catch (e) { /* ignore */ }
        if (PR.rows !== size) { T.size = PR.rows; T.page = 1; rerender(); }
      } else if (r.ok && hadLocal) save();
      if (PR.start && PR.start !== "dashboard" && S.page === "dashboard" && P[PR.start]) G.go(PR.start);
    });
    beat();
    setInterval(beat, 15000);
  }
  if (G.init) G.init().then(afterLogin, function () { /* boot failed: nothing to do */ });
})();

