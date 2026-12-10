/* ============================================================================
 *  theme.js — Pengalih tema Light / Dark PRMS.
 *
 *  - Pilihan disimpan di localStorage ("prms.theme").
 *  - Default tetap LIGHT (tampilan PRMS yang sudah ada), sehingga pengguna
 *    lama tidak merasakan perubahan apa pun sampai mereka menekan tombolnya.
 *  - Tema diterapkan sedini mungkin (script ini dimuat di <head>) agar tidak
 *    ada kedipan terang/gelap saat halaman dibuka atau di-refresh.
 *
 *  ========================== PERBAIKAN v6 =================================
 *  Tombol kini disisipkan RELATIF TERHADAP INDUK .user, bukan langsung ke
 *  .topbar.
 *
 *  Versi sebelumnya memakai bar.insertBefore(btn, user). Sejak .user
 *  dibungkus .topbar-actions, `user` bukan lagi anak langsung `.topbar`,
 *  sehingga pemanggilan itu akan melempar DOMException dan tombol tidak
 *  pernah muncul. Memakai user.parentNode.insertBefore() membuatnya benar
 *  pada struktur baru MAUPUN struktur lama.
 *
 *  Urutan tampil (badge auto-sync -> tombol tema -> avatar) dikunci lewat
 *  properti CSS `order` di style.css, jadi tidak bergantung pada modul mana
 *  yang selesai memuat lebih dulu.
 * ========================================================================== */
(function () {
  "use strict";

  var LS = "prms.theme";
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
    return document.documentElement.getAttribute("data-theme") === DARK ? DARK : LIGHT;
  }

  function apply(theme) {
    if (theme === DARK) document.documentElement.setAttribute("data-theme", DARK);
    else document.documentElement.removeAttribute("data-theme");
    paint();
    try {
      document.dispatchEvent(new CustomEvent("prms:theme-changed", { detail: { theme: theme } }));
    } catch (e) { /* browser lama: abaikan */ }
  }

  function paint() {
    var btn = document.getElementById("themeToggle");
    if (!btn) return;
    var isDark = current() === DARK;
    // Ikon menunjukkan tema yang AKAN dipilih bila tombol ditekan.
    btn.innerHTML = isDark ? IC_SUN : IC_MOON;
    btn.title = isDark ? "Switch to light mode" : "Switch to dark mode";
    btn.setAttribute("aria-label", btn.title);
  }

  function toggle() {
    var next = current() === DARK ? LIGHT : DARK;
    store(next);
    apply(next);
  }

  // Terapkan SEDINI MUNGKIN (sebelum body selesai dirender) agar tidak flicker.
  if (saved() === DARK) document.documentElement.setAttribute("data-theme", DARK);

  function mount() {
    if (document.getElementById("themeToggle")) { paint(); return; }
    var host = document.querySelector(".topbar-actions") || document.querySelector(".topbar");
    if (!host) { setTimeout(mount, 300); return; }

    var btn = document.createElement("button");
    btn.id = "themeToggle";
    btn.className = "theme-toggle";
    btn.type = "button";

    // Sisipkan relatif terhadap INDUK .user — aman untuk struktur lama
    // maupun baru. Bila .user tidak ada, cukup ditambahkan di akhir.
    var user = host.querySelector(".user") || document.querySelector(".topbar .user");
    if (user && user.parentNode) user.parentNode.insertBefore(btn, user);
    else host.appendChild(btn);

    btn.addEventListener("click", toggle);
    paint();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();

  window.__prmsTheme = { get: current, set: apply, toggle: toggle };
})();

