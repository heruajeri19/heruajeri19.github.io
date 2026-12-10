/* ============================================================================
 *  theme.js — Pengalih tema Dark / Light BCPRC.
 *
 *  - Pilihan disimpan di localStorage ("bcprc.theme"), pola yang sama dengan
 *    "bcprc.sidebar.collapsed" pada sidebar.js.
 *  - Default tetap DARK, sehingga pengguna lama tidak merasakan perubahan
 *    apa pun sampai mereka menekan tombolnya sendiri.
 *  - Tema diterapkan sedini mungkin (script ini dimuat sebelum body dirender
 *    selesai) agar tidak ada kedipan putih/gelap saat halaman dibuka.
 *  - Tombolnya disuntikkan ke .header-actions, di sebelah kiri tombol
 *    Data Sync, sehingga index.html hanya perlu menambahkan <script>.
 * ========================================================================== */
(function () {
  "use strict";

  var LS = "bcprc.theme";
  var DARK = "dark", LIGHT = "light";

  var IC_MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
    '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  var IC_SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
    '<circle cx="12" cy="12" r="4"/>' +
    '<path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>';

  function saved() {
    try { return localStorage.getItem(LS); } catch (e) { return null; }
  }
  function store(v) {
    try { localStorage.setItem(LS, v); } catch (e) { /* mode privat: abaikan */ }
  }

  function current() {
    return document.documentElement.getAttribute("data-theme") === LIGHT ? LIGHT : DARK;
  }

  function apply(theme) {
    if (theme === LIGHT) document.documentElement.setAttribute("data-theme", LIGHT);
    else document.documentElement.removeAttribute("data-theme");
    paint();
    // Beri tahu modul lain (mis. chart) kalau suatu saat perlu digambar ulang.
    try {
      document.dispatchEvent(new CustomEvent("bcprc:theme-changed", { detail: { theme: theme } }));
    } catch (e) { /* browser lama: abaikan */ }
  }

  function paint() {
    var btn = document.getElementById("themeToggle");
    if (!btn) return;
    var isLight = current() === LIGHT;
    // Ikon menunjukkan tema yang AKAN dipilih bila tombol ditekan.
    btn.innerHTML = isLight ? IC_MOON : IC_SUN;
    btn.title = isLight ? "Switch to dark mode" : "Switch to light mode";
    btn.setAttribute("aria-label", btn.title);
  }

  function toggle() {
    var next = current() === LIGHT ? DARK : LIGHT;
    store(next);
    apply(next);
  }

  // ---- Terapkan tema SEDINI MUNGKIN (sebelum DOM selesai) agar tidak flicker.
  if (saved() === LIGHT) document.documentElement.setAttribute("data-theme", LIGHT);

  function mount() {
    var host = document.querySelector(".header-actions");
    if (!host || document.getElementById("themeToggle")) { paint(); return; }
    var btn = document.createElement("button");
    btn.id = "themeToggle";
    btn.className = "theme-toggle";
    btn.type = "button";
    // Diletakkan paling depan supaya tombol Data Sync tetap di posisi semula.
    host.insertBefore(btn, host.firstChild);
    btn.addEventListener("click", toggle);
    paint();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();

  // Dibuka ke global kalau nanti perlu dipanggil dari modul lain.
  window.__bcprcTheme = { get: current, set: apply, toggle: toggle };
})();
