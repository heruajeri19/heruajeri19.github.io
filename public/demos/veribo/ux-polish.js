// public/ux-polish.js  (v1)  -  small UI polish. Loaded AFTER script.js / methods.js / feedback-board.js. script.js is not modified.
//   1. Send-feedback dialog: opens big, can be DRAGGED by its title bar, RESIZED from the bottom-right corner, MAXIMISED,
//      and the screenshot has Fit / 100% zoom buttons (so there is no need to zoom the browser to draw a box).
//      Size and position are remembered. The admin feedback pop-up (kanban) can be dragged by its title bar too.
//   2. Switching menus: the new page fades in. If its data takes more than ~0.3 s, the PRISM cube is shown while waiting
//      (it only appears when something is really loading, and never for the background refresh / sync status).
//      The loader is the PRISM cube bouncing (smiling, with a shadow).
(function () {
  "use strict";
  if (window.UXP) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (_) {} return null; }

  // ------------------------------------------------------------------------------------------------ the cube (Bounce)
  var FACE =
    '<path d="M70,62 q4,-5 8,0" fill="none" stroke="#1b2a5e" stroke-width="2.4" stroke-linecap="round"/>' +      // happy closed eyes
    '<path d="M84,59 q4,-5 8,0" fill="none" stroke="#1b2a5e" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M76,69 q6,7 12,0 z" fill="#ff7a93" stroke="#1b2a5e" stroke-width="1.6" stroke-linejoin="round"/>' +     // smile
    '<ellipse cx="68" cy="68" rx="3.2" ry="2" fill="#ff9db4" opacity=".85"/><ellipse cx="94" cy="64" rx="3.2" ry="2" fill="#ff9db4" opacity=".85"/>';
  var CUBE =
    '<polygon points="60,18 96,38 60,58 24,38" fill="#6aa5ff"/>' +
    '<polygon points="24,38 60,58 60,100 24,80" fill="#3f7cf0"/>' +
    '<polygon points="60,58 96,38 96,80 60,100" fill="#2d63d8"/>' +
    '<path d="M24,38 L60,58 L96,38 M60,58 L60,100" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>' +
    '<polygon points="60,18 96,38 96,80 60,100 24,80 24,38" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>' +
    '<g transform="translate(-4,6)">' + FACE + "</g>";
  var SIDE =
    '<g class="uxl-side" fill="none" stroke="#6f8fe0" stroke-width="2.4" stroke-linecap="round">' +
    '<path d="M14,48 q-8,14 -2,30"/><path d="M22,44 q-6,15 -1,34" opacity=".6"/>' +
    '<path d="M106,44 q6,15 1,34" opacity=".6"/><path d="M114,48 q8,14 2,30"/></g>';
  var SVG = '<svg viewBox="0 -18 128 168" width="116" height="152" aria-hidden="true" focusable="false" style="overflow:visible">' +
    '<ellipse class="uxl-shadow" cx="60" cy="132" rx="36" ry="7" fill="#c8d4f2"/>' +
    '<g class="uxl-air"><g class="uxl-cube">' + SIDE + CUBE +
    '<g class="uxl-drops" fill="none" stroke="#6f8fe0" stroke-width="2.4" stroke-linecap="round"><path d="M50,108 v6"/><path d="M60,108 v9"/><path d="M70,108 v6"/></g>' +
    "</g></g></svg>";

  var CSS = [
    /* ---- loader (cube bounce) ---- */
    ".ux-loader{position:fixed;z-index:40;display:flex;align-items:center;justify-content:center;background:rgba(246,247,251,.82);opacity:0;transition:opacity .16s ease;cursor:progress}",
    ".ux-loader.on{opacity:1}.ux-loader[hidden]{display:none}",
    ".ux-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}",
    ".uxl-cube{transform-box:fill-box;transform-origin:50% 100%;animation:uxlHop 1s cubic-bezier(.3,0,.4,1) infinite}",
    ".uxl-shadow{transform-box:fill-box;transform-origin:50% 50%;animation:uxlShadow 1s cubic-bezier(.3,0,.4,1) infinite}",
    ".uxl-side,.uxl-drops{animation:uxlFlick 1s ease-in-out infinite}",
    "@keyframes uxlHop{0%{transform:translateY(0) scale(1.07,.9)}18%{transform:translateY(-8px) scale(.97,1.04)}50%{transform:translateY(-22px) scale(1,1)}82%{transform:translateY(-6px) scale(.98,1.03)}100%{transform:translateY(0) scale(1.07,.9)}}",
    "@keyframes uxlShadow{0%,100%{transform:scale(1.04);opacity:.95}50%{transform:scale(.66);opacity:.5}}",
    "@keyframes uxlFlick{0%,100%{opacity:.2}45%,55%{opacity:1}}",
    /* ---- page fade ---- */
    ".ux-in{animation:uxIn .16s ease-out both}@keyframes uxIn{from{opacity:0}to{opacity:1}}",
    "@media (prefers-reduced-motion:reduce){.ux-loader,.ux-loader *{animation:none!important;transition:none!important}.ux-in{animation:none!important}}",
    /* ---- send-feedback dialog ---- */
    "#fbOverlay .fb-modal{display:flex;flex-direction:column;max-width:none;max-height:calc(100vh - 16px);min-width:min(480px,96vw);min-height:300px;resize:both;overflow:hidden}",
    "#fbOverlay .fb-modal.fbx-maxed{resize:none;max-height:none}",
    "#fbOverlay .fb-modal .modal-head{cursor:move;user-select:none;-webkit-user-select:none;touch-action:none;flex:none}",
    "#fbOverlay .fb-modal .modal-head button{cursor:pointer}",
    "#fbOverlay .fb-modal .fb-tabs{flex:none}",
    "#fbOverlay .fb-modal .fb-body{flex:1 1 auto;min-height:0;max-height:none;overflow:auto}",
    "#fbOverlay .fb-modal .fb-canvas-wrap{max-height:none}",
    "#fbOverlay .fb-modal .fb-foot{position:sticky;bottom:-14px;background:#fff;padding:8px 0 2px;z-index:1}",
    "#fbOverlay .fbx-max{background:none;border:none;font-size:17px;color:#5f656d;cursor:pointer;line-height:1;margin-left:auto;margin-right:6px;padding:2px 6px;border-radius:6px}",
    "#fbOverlay .fbx-max:hover{background:#eef0f3;color:#30304b}",
    "#fbOverlay .fbx-btn{border:1px solid #e3e5ea;background:#fff;border-radius:7px;padding:5px 10px;font-size:12px;cursor:pointer;font-family:inherit;color:#4a4f5a}",
    "#fbOverlay .fbx-btn:hover{background:#eef2ff;border-color:#3f7cf0;color:#3f7cf0}",
    "#fbOverlay .fbx-btn.on{background:#30304b;border-color:#30304b;color:#fff}",
    /* ---- admin kanban pop-up: draggable title bar ---- */
    ".kb-modal .kb-m-h{cursor:move;user-select:none;-webkit-user-select:none}",
    ".kb-modal .kb-m-h button,.kb-modal .kb-m-h select{cursor:pointer}"
  ].join("\n");
  function injectCss() {
    if (document.getElementById("uxCss")) return;
    var st = document.createElement("style"); st.id = "uxCss"; st.textContent = CSS; (document.head || document.body).appendChild(st);
  }

  // ------------------------------------------------------------------------------------------------ 1. loader + fade
  var L = { active: 0, shown: false, shownAt: 0, tShow: null, tHide: null, tFail: null, navUntil: 0, el: null };
  var SKIP = /\/api\/(sync|online|notif|health|feedback\/(count|seen))/i;
  function container() { var v = $("#view-dashboard"); return (v && v.parentElement) || document.body; }
  function el() {
    if (L.el) return L.el;
    var d = document.createElement("div"); d.id = "uxLoader"; d.className = "ux-loader"; d.hidden = true;
    d.setAttribute("role", "status"); d.setAttribute("aria-live", "polite");
    d.innerHTML = '<div class="uxl">' + SVG + '<span class="ux-sr">Loading</span></div>';
    d.addEventListener("click", function () { doHide(); });                      // never trap the user
    document.body.appendChild(d); L.el = d; return d;
  }
  function show() {
    if (L.shown) return;
    var d = el(), r = container().getBoundingClientRect();
    d.style.left = Math.max(0, r.left) + "px"; d.style.top = Math.max(0, r.top) + "px"; d.style.right = Math.max(0, innerWidth - r.right) + "px"; d.style.bottom = "0px";
    d.hidden = false; void d.offsetWidth; d.classList.add("on");
    L.shown = true; L.shownAt = Date.now();
    clearTimeout(L.tFail); L.tFail = setTimeout(doHide, 45000);                  // failsafe
  }
  function doHide(force) {
    if (L.firstPagePending && force !== true) return;
    clearTimeout(L.tShow); L.tShow = null; clearTimeout(L.tFail); clearTimeout(L.tHide); L.tHide = null;
    if (!L.shown) return;
    L.shown = false; var d = L.el; d.classList.remove("on");
    setTimeout(function () { if (!L.shown) d.hidden = true; }, 180);
  }
  function hideSoon() {
    if (!L.shown) { clearTimeout(L.tShow); L.tShow = null; return; }
    var wait = Math.max(0, 450 - (Date.now() - L.shownAt));                     // never just a blink
    setTimeout(function () { if (L.active === 0) doHide(); }, wait);
  }
  function onStart() {
    L.active++; clearTimeout(L.tHide); L.tHide = null;
    if (!L.shown && !L.tShow) L.tShow = setTimeout(function () { L.tShow = null; if (L.active > 0) show(); }, 300);
  }
  function onEnd() {
    L.active = Math.max(0, L.active - 1); L.navUntil = Date.now() + 400;       // a chained request may follow
    if (L.active === 0) { clearTimeout(L.tHide); L.tHide = setTimeout(function () { L.tHide = null; if (L.active === 0) hideSoon(); }, 350); }
  }
  // ---- v3.66: the cube covers every GET the user starts ----
    // A load is tracked when the user just did something (click / change / Enter, see installIntent) or one is already running.
    // Only GET is tracked: saving a remark, Record, Pull BOM ... never block the screen. The request counts as finished
    // only when its BODY has been read, so a big list is not "done" while it is still arriving / being parsed.
    function installFetch() {
      var of = window.fetch; if (typeof of !== "function" || of.__ux) return;
      var f = function (input, init) {
        var p = of.apply(this, arguments), track = false;
        try {
          var url = typeof input === "string" ? input : (input && input.url) || "";
          var method = String((init && init.method) || (input && typeof input === "object" && input.method) || "GET").toUpperCase();
          track = method === "GET" && (Date.now() < L.navUntil || L.active > 0) && /\/api\//.test(url) && !SKIP.test(url);
        } catch (_) {}
        if (!track || !p || typeof p.then !== "function") return p;
        onStart();
        var released = false, timer = null;
        function release() { if (released) return; released = true; clearTimeout(timer); onEnd(); }
        return p.then(function (res) {
          try {
            ["json", "text", "blob", "arrayBuffer"].forEach(function (k) {
              var o = res[k]; if (typeof o !== "function") return;
              res[k] = function () {
                return o.apply(res, arguments).then(function (v) { release(); return v; }, function (e) { release(); throw e; });
              };
            });
            timer = setTimeout(release, 2500);                                     // body never read: do not hold the cube forever
          } catch (_) { release(); }
          return res;
        }, function (err) { release(); throw err; });
      };
      f.__ux = true; window.fetch = f;
    }
    // Keep the cube up for a multi-step load started by script.js (team / stage switch). Call the returned function when done.
    function hold() {
      var done = false; onStart();
      return function () { if (done) return; done = true; onEnd(); };
    }
    // Any click / change / Enter means "the user asked for something": loads started in the next 1.5 s get the cube.
    // Background timers (live refresh, sync, online) do not click, so they stay silent.
    function installIntent() {
      var bump = function (e) {
        var t = e.target;
        if (t && t.closest && t.closest("#uxLoader")) return;
        if (e.type === "keydown" && e.key !== "Enter") return;
        L.navUntil = Math.max(L.navUntil, Date.now() + 1500);
      };
      ["click", "change", "keydown"].forEach(function (n) { document.addEventListener(n, bump, true); });
    }
    function installNav() {
    document.addEventListener("click", function (e) {
      var t = e.target; if (!t || !t.closest) return;
      var n = t.closest(".nav-item"); if (!n || !n.getAttribute("data-view") || n.getAttribute("data-action")) return;
      L.navUntil = Date.now() + 1500;
    }, true);
    if (typeof MutationObserver !== "function") return;
    var mo = new MutationObserver(function (list) {
      list.forEach(function (r) {
        var v = r.target;
        if (r.oldValue !== null && !v.hidden && v.classList && v.classList.contains("view")) {
          v.classList.remove("ux-in"); void v.offsetWidth; v.classList.add("ux-in");
          v.addEventListener("animationend", function a() { v.classList.remove("ux-in"); v.removeEventListener("animationend", a); });
        }
      });
    });
    $$("section.view").forEach(function (v) { mo.observe(v, { attributes: true, attributeFilter: ["hidden"], attributeOldValue: true }); });
  }

  // ---- PRISM first-page cube hold v3.67 ----
  // v3.66 deliberately waits before showing the cube for ordinary actions.
  // The first Dashboard load is different: cover the empty card shells at once.
  function finishFirstPage(force) {
    if (!L.firstPagePending) return;
    L.firstPagePending = false;
    clearTimeout(L.firstPageFail); L.firstPageFail = null;
    if (L.firstPageObserver) { L.firstPageObserver.disconnect(); L.firstPageObserver = null; }
    var finish = function () {
      if (force) doHide(true);
      else if (L.active === 0) hideSoon();
    };
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(function () { requestAnimationFrame(finish); });
    } else setTimeout(finish, 0);
  }
  function installFirstPage() {
    if (L.firstPageStarted) return;
    L.firstPageStarted = true;
    L.firstPagePending = true;
    L.firstPageSawLoading = false;
    injectCss();
    show();

    // Keep the original "never trap the user" behaviour on the initial overlay.
    var loader = el();
    if (!loader.__uxFirstDismiss) {
      loader.__uxFirstDismiss = true;
      loader.addEventListener("click", function () { finishFirstPage(true); }, true);
    }

    function inspectDashboard() {
      if (!L.firstPagePending) return;
      var updated = $("#dashUpdated");
      var text = updated ? String(updated.textContent || "") : "";
      if (/loading/i.test(text)) L.firstPageSawLoading = true;
      var stages = $("#dpStages");
      var unavailable = stages && stages.querySelector && stages.querySelector(".dp-empty");
      if (unavailable || (L.firstPageSawLoading && !/loading/i.test(text))) finishFirstPage(false);
    }

    // script.js emits this only after the Dashboard and its trend are rendered.
    window.addEventListener("prism:dashboard-ready", function () { finishFirstPage(false); }, { once: true });
    if (typeof MutationObserver === "function") {
      var target = $("#view-dashboard") || document.body;
      L.firstPageObserver = new MutationObserver(inspectDashboard);
      L.firstPageObserver.observe(target, { childList: true, subtree: true, characterData: true });
    }
    inspectDashboard();
    L.firstPageFail = setTimeout(function () { finishFirstPage(true); }, 45000);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", installFirstPage, { once: true });
  } else installFirstPage();
  // ------------------------------------------------------------------------------------------------ 2. send-feedback dialog
  var FB = { max: false, prev: null, tSave: null };
  var ov = function () { return $("#fbOverlay"); };
  var modal = function () { return $("#fbOverlay .fb-modal"); };
  function loadBox() { try { return JSON.parse(store("pmFbBox") || "{}") || {}; } catch (_) { return {}; } }
  function saveBox() {
    var m = modal(); if (!m || FB.max || ov().hidden) return;
    var r = m.getBoundingClientRect(), o = { w: Math.round(r.width), l: Math.round(r.left), t: Math.round(r.top) };
    if (m.style.height) o.h = Math.round(r.height);
    store("pmFbBox", JSON.stringify(o));
  }
  function fitTop() {
    var m = modal(); if (!m || FB.max) return;
    var r = m.getBoundingClientRect(), vh = innerHeight;
    if (r.height && r.bottom > vh - 8) m.style.top = Math.max(8, vh - 8 - r.height) + "px";
  }
  function setMaxBtn() { var b = $("#fbxMax"); if (b) { b.title = FB.max ? "Restore size" : "Make it as big as the window"; b.setAttribute("aria-pressed", String(FB.max)); } }
  function place() {
    var m = modal(); if (!m) return;
    var vw = innerWidth, vh = innerHeight, s = loadBox();
    FB.max = false; m.classList.remove("fbx-maxed"); setMaxBtn();
    var w = clamp(s.w || Math.min(1120, vw - 32), Math.min(480, vw - 16), vw - 16);
    m.style.position = "fixed"; m.style.margin = "0"; m.style.width = w + "px";
    m.style.height = s.h ? clamp(s.h, 300, vh - 16) + "px" : "";
    m.style.left = clamp(s.l != null ? s.l : Math.round((vw - w) / 2), 8, Math.max(8, vw - w - 8)) + "px";
    m.style.top = (s.t != null ? clamp(s.t, 0, vh - 48) : 24) + "px";
    requestAnimationFrame(function () {
      if (s.t == null) { var r = m.getBoundingClientRect(); m.style.top = Math.max(8, Math.round((vh - r.height) / 2)) + "px"; }
      fitTop();
    });
  }
  function toggleMax() {
    var m = modal(); if (!m) return;
    FB.max = !FB.max;
    if (FB.max) {
      FB.prev = { l: m.style.left, t: m.style.top, w: m.style.width, h: m.style.height };
      m.classList.add("fbx-maxed"); m.style.left = "8px"; m.style.top = "8px"; m.style.width = "calc(100vw - 16px)"; m.style.height = "calc(100vh - 16px)";
    } else {
      m.classList.remove("fbx-maxed"); var p = FB.prev || {};
      m.style.left = p.l || "8px"; m.style.top = p.t || "8px"; m.style.width = p.w || ""; m.style.height = p.h || "";
      fitTop();
    }
    setMaxBtn();
  }
  function zoom(mode) {
    var c = $("#fbCanvas"); if (!c) return;
    if (mode === "full") { c.style.maxWidth = "none"; c.style.width = c.width + "px"; } else { c.style.maxWidth = ""; c.style.width = ""; }
    var a = $("#fbxFit"), b = $("#fbx100"); if (a) a.classList.toggle("on", mode !== "full"); if (b) b.classList.toggle("on", mode === "full");
  }
  function buildDialog() {
    var m = modal(); if (!m || $("#fbxMax")) return;
    var head = $(".modal-head", m), close = $("#fbClose", m);
    if (head && close) {
      var b = document.createElement("button"); b.type = "button"; b.id = "fbxMax"; b.className = "fbx-max"; b.textContent = "\u2922";
      b.setAttribute("aria-label", "Maximize or restore"); head.insertBefore(b, close);
    }
    var tools = $(".fb-tools", m);
    if (tools) {
      var sp = document.createElement("span"); sp.className = "fb-sep";
      var z1 = document.createElement("button"); z1.type = "button"; z1.id = "fbxFit"; z1.className = "fbx-btn on"; z1.textContent = "Fit"; z1.title = "Fit the screenshot to the window";
      var z2 = document.createElement("button"); z2.type = "button"; z2.id = "fbx100"; z2.className = "fbx-btn"; z2.textContent = "100%"; z2.title = "Show at full size (scroll to move around)";
      tools.appendChild(sp); tools.appendChild(z1); tools.appendChild(z2);
    }
    m.addEventListener("click", function (e) {
      var t = e.target; if (!t || !t.closest) return;
      if (t.closest("#fbxMax")) toggleMax();
      else if (t.closest("#fbxFit")) zoom("fit");
      else if (t.closest("#fbx100")) zoom("full");
    });
    var cv = $("#fbCanvas"); if (cv && typeof MutationObserver === "function") new MutationObserver(function () { zoom("fit"); }).observe(cv, { attributes: true, attributeFilter: ["width", "height"] });
    if (typeof ResizeObserver === "function") new ResizeObserver(function () { fitTop(); clearTimeout(FB.tSave); FB.tSave = setTimeout(saveBox, 250); }).observe(m);
    var o = ov();
    if (o && typeof MutationObserver === "function") new MutationObserver(function () { if (!o.hidden) place(); }).observe(o, { attributes: true, attributeFilter: ["hidden"] });
    if (o && !o.hidden) place();
    window.addEventListener("resize", function () { if (ov() && !ov().hidden && !FB.max) { place(); } });
  }

  // ---- dragging (send-feedback dialog: left/top ; admin kanban pop-up: a translate)
  var KB = { dx: 0, dy: 0 };
  function startDrag(e) {
    if (e.button != null && e.button !== 0) return;
    var t = e.target; if (!t || !t.closest) return;
    var h = t.closest("#fbOverlay .fb-modal .modal-head"), kb = !h && t.closest("#kbModal .kb-m-h");
    if (!h && !kb) return;
    if (t.closest("button,select,input,textarea,a,.kb-menu")) return;
    if (h && FB.max) return;
    var m = h ? modal() : $("#kbModal"); if (!m) return;
    var r = m.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, l0 = r.left, t0 = r.top, k0 = { x: KB.dx, y: KB.dy };
    function mv(ev) {
      var vw = innerWidth, vh = innerHeight;
      if (h) {
        m.style.left = clamp(l0 + ev.clientX - sx, 120 - r.width, vw - 120) + "px";
        m.style.top = clamp(t0 + ev.clientY - sy, 0, vh - 48) + "px";
      } else {
        var nl = clamp(l0 + ev.clientX - sx, 120 - r.width, vw - 120), nt = clamp(t0 + ev.clientY - sy, 0, vh - 48);
        KB.dx = k0.x + (nl - l0); KB.dy = k0.y + (nt - t0);
        m.style.transform = "translate(" + KB.dx + "px," + KB.dy + "px)";
      }
    }
    function up() { document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up); if (h) saveBox(); }
    document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
    e.preventDefault();
  }
  function resetKb() { KB.dx = 0; KB.dy = 0; var m = $("#kbModal"); if (m) m.style.transform = ""; }

  // ------------------------------------------------------------------------------------------------ start
  function start() {
    injectCss(); installFetch(); installNav(); installIntent(); buildDialog();
    document.addEventListener("pointerdown", startDrag);
    document.addEventListener("click", function (e) { var t = e.target; if (t && t.closest && t.closest(".kb-card")) resetKb(); }, true);   // a card opens centred
    document.addEventListener("keydown", function (e) { var t = e.target; if (e.key === "Enter" && t && t.getAttribute && t.getAttribute("data-kb") === "card") resetKb(); }, true);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.UXP = { ver: "bounce-3", hold: hold, _L: L, _FB: FB, _KB: KB, place: place, toggleMax: toggleMax, zoom: zoom, show: show, hide: doHide };
})();
