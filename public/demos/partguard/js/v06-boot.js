/* G-MATE v0.6: apply the saved look before the page paints (no white flash). Full logic is in v06.js. */
(function () {
  try {
    var p = JSON.parse(localStorage.getItem("gm_prefs") || "{}"), h = document.documentElement;
    var m = p.mode === "auto" ? (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : (p.mode || localStorage.getItem("gm_theme") || "light");
    h.setAttribute("data-theme", m);
    h.setAttribute("data-style", p.style || "classic");
    h.setAttribute("data-density", p.density || "comfortable");
    h.setAttribute("data-font", p.font || "m");
    h.setAttribute("data-sidebar", p.sidebar || "expanded");
  } catch (e) { /* ignore */ }
})();

