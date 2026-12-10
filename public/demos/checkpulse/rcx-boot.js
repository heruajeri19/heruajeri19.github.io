/* rcx-boot.js — [BCPRC v2] Pasang preferensi Personalize + tahun default SEDINI MUNGKIN
 * (dimuat di <head> setelah theme.js) supaya tidak ada kedipan tampilan dan supaya request
 * pertama ke server sudah membawa tahun yang benar (cookie bcprc_year).
 * Sumber: cache localStorage "bcprc.prefs" (diisi rcx.js). Aman: cache kosong/rusak -> tidak
 * melakukan apa pun selain mengisi tahun berjalan. */
(function () {
  "use strict";
  var h = document.documentElement;
  function set(name, val, def) { if (val && val !== def) h.setAttribute(name, String(val)); else h.removeAttribute(name); }
  var p = null;
  try { p = JSON.parse(localStorage.getItem("bcprc.prefs") || "null"); } catch (e) { p = null; }
  try {
    if (p && typeof p === "object") {
      set("data-style", p.style, "classic");
      set("data-accent", p.accent, "default");
      set("data-density", p.density, "comfortable");
      set("data-font", p.font, "normal");
      if (p.reduce) h.setAttribute("data-reduce", "1");
      if (p.tint === "clear") h.setAttribute("data-tint", "clear");
      var dark = null;
      if (p.mode === "dark") dark = true;
      else if (p.mode === "light") dark = false;
      else if (p.mode === "auto") dark = !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      if (dark === true) h.removeAttribute("data-theme");          // BCPRC: gelap = tanpa atribut
      else if (dark === false) h.setAttribute("data-theme", "light");
      if (p.sidebar) localStorage.setItem("bcprc.sidebar.collapsed", p.sidebar === "icons" ? "1" : "0");
    }
  } catch (e) { /* abaikan */ }
  try {
    var cy = new Date(Date.now() + 7 * 3600 * 1000).getUTCFullYear();
    var y = p && p.year ? String(p.year) : "cur";
    var v = y === "all" ? "all" : (/^\d{4}$/.test(y) ? y : String(cy));
    document.cookie = "bcprc_year=" + v + "; path=/; max-age=31536000; SameSite=Lax";
  } catch (e) { /* abaikan */ }
})();
