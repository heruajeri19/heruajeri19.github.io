/* ============================================================================
 *  nprms-v9-boot.js — loaded in <head> right after theme.js.
 *   1. Adds "X-GMate: 1" (+ tab session id) to every same-origin mutating
 *      fetch() — CSRF protection required by the server. Cross-origin calls
 *      (e.g. NPDM SSO login) are left untouched.
 *   2. Displays real timestamps in WIB (Asia/Jakarta) by default.
 *   3. Applies the saved Personalize preferences before the body renders
 *      (no flicker). Classic + Maroon = no attributes = original look.
 * ========================================================================== */
(function () {
  "use strict";
  var LS_PREFS = "nprms.prefs.v1";
  var TZ = "Asia/Jakarta";
  var DEFAULTS = {
    style: "classic", mode: null, accent: "maroon", density: "comfortable", fontSize: "normal",
    sidebar: null, rowsDrawing: 20, rowsQsg: 25, startPage: "dashboard",
  };

  // ---------------------------------------------------------------- tab id
  var sid = "";
  try {
    sid = sessionStorage.getItem("nprms.sid") || "";
    if (!sid) {
      sid = "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem("nprms.sid", sid);
    }
  } catch (e) { sid = "t" + Date.now().toString(36); }

  // ------------------------------------------------------- 1. CSRF header
  var origFetch = window.fetch;
  if (origFetch && !origFetch.__nprmsV9) {
    var wrapped = function (input, init) {
      try {
        var isReq = typeof Request !== "undefined" && input instanceof Request;
        var method = String((init && init.method) || (isReq ? input.method : "GET") || "GET").toUpperCase();
        if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS" && !isReq) {
          var url = new URL(String(input), location.href);
          if (url.origin === location.origin) {
            init = Object.assign({}, init || {});
            var h = new Headers(init.headers || {});
            h.set("X-GMate", "1");
            h.set("X-NPRMS-SID", sid);
            init.headers = h;
          }
        }
      } catch (e) { /* never block the request */ }
      return origFetch.call(this, input, init);
    };
    wrapped.__nprmsV9 = true;
    window.fetch = wrapped;
  }

  // ------------------------------------------------- 2. WIB for timestamps
  (function () {
    if (Date.prototype.__nprmsWib) return;
    ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"].forEach(function (fn) {
      var orig = Date.prototype[fn];
      Date.prototype[fn] = function (locales, options) {
        try {
          var midnight = this.getHours() === 0 && this.getMinutes() === 0 &&
            this.getSeconds() === 0 && this.getMilliseconds() === 0;
          // Date-only values are built at local midnight: leave them alone so
          // they never shift by a day. Real timestamps are shown in WIB.
          if (!(options && options.timeZone) && !midnight) {
            return orig.call(this, locales, Object.assign({}, options || {}, { timeZone: TZ }));
          }
        } catch (e) {}
        return orig.call(this, locales, options);
      };
    });
    try { Object.defineProperty(Date.prototype, "__nprmsWib", { value: true }); } catch (e) {}
  })();

  // ------------------------------------------------------ 3. preferences
  function read() {
    var p = {};
    try { p = JSON.parse(localStorage.getItem(LS_PREFS) || "{}") || {}; } catch (e) { p = {}; }
    var out = {};
    for (var k in DEFAULTS) out[k] = Object.prototype.hasOwnProperty.call(p, k) ? p[k] : DEFAULTS[k];
    // First run: inherit the existing theme / sidebar choice.
    if (!out.mode) { var t = null; try { t = localStorage.getItem("prms.theme"); } catch (e) {} out.mode = t === "dark" ? "dark" : "light"; }
    if (!out.sidebar) { var c = null; try { c = localStorage.getItem("prms.sidebar.collapsed"); } catch (e) {} out.sidebar = c === "1" ? "icons" : "full"; }
    return out;
  }
  function hasSaved() { try { return !!localStorage.getItem(LS_PREFS); } catch (e) { return false; } }
  function write(p) { try { localStorage.setItem(LS_PREFS, JSON.stringify(p)); } catch (e) {} }

  var applying = false;
  function isDark(mode) {
    if (mode === "dark") return true;
    if (mode === "auto") { try { return window.matchMedia("(prefers-color-scheme: dark)").matches; } catch (e) { return false; } }
    return false;
  }
  function setAttr(name, value, neutral) {
    var el = document.documentElement;
    if (!value || value === neutral) el.removeAttribute(name); else el.setAttribute(name, value);
  }
  function apply(p) {
    p = p || read();
    var el = document.documentElement;
    el.classList.add("v9-fit");
    setAttr("data-style", p.style, "classic");
    setAttr("data-accent", p.accent, "maroon");
    setAttr("data-density", p.density, "comfortable");
    setAttr("data-fs", p.fontSize, "normal");
    var dark = isDark(p.mode);
    try { localStorage.setItem("prms.theme", dark ? "dark" : "light"); } catch (e) {}
    try { localStorage.setItem("prms.sidebar.collapsed", p.sidebar === "icons" ? "1" : "0"); } catch (e) {}
    applying = true;
    try {
      if (window.__prmsTheme && window.__prmsTheme.set) window.__prmsTheme.set(dark ? "dark" : "light");
      else if (dark) el.setAttribute("data-theme", "dark"); else el.removeAttribute("data-theme");
    } finally { applying = false; }
  }

  // The existing sun/moon button sets an explicit mode.
  document.addEventListener("prms:theme-changed", function (e) {
    if (applying || !e || !e.detail) return;
    var p = read();
    p.mode = e.detail.theme === "dark" ? "dark" : "light";
    write(p);
    try { document.dispatchEvent(new CustomEvent("nprms:prefs-changed", { detail: { prefs: p, source: "theme-button" } })); } catch (x) {}
  });
  try {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
      if (read().mode === "auto") apply();
    });
  } catch (e) {}

  window.__nprmsPrefs = { DEFAULTS: DEFAULTS, read: read, write: write, apply: apply, hasSaved: hasSaved, sid: sid };
  apply(read());
})();

