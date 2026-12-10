// ============================================================================
//  sidebar.js — Navigasi sidebar PRMS.
//  Menu: Dashboard · Data Visualize · Model Drawing Status · QSG Verification · PIC
//
//  - Sidebar bisa di-COLLAPSE jadi ikon saja (tetap terlihat, tidak hilang).
//    Hover ikon menampilkan nama menu. Pilihan diingat lewat localStorage.
//  - Transisi halus antar menu (fade + slide ~200ms), otomatis dimatikan
//    bila user mengaktifkan "reduce motion".
//  - Default landing page = "dashboard".
// ============================================================================
(function () {
  const LS_KEY = "prms.sidebar.collapsed";
  const FADE_MS = 130;
  let current = null;
  let switching = false;

  function prefersReducedMotion() {
    try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
    catch (e) { return false; }
  }
  function setActiveNav(page) {
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.page === page));
  }
  function showSection(page) {
    document.querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === "page-" + page));
  }
  function finishSwitch(page) {
    showSection(page);
    const el = document.getElementById("page-" + page);
    if (el) {
      el.classList.remove("page-enter");
      void el.offsetWidth;
      el.classList.add("page-enter");
    }
    current = page;
    switching = false;
    document.dispatchEvent(new CustomEvent("prms:page-changed", { detail: { page } }));
  }
  function switchTo(page) {
    if (switching || current === page) return;
    setActiveNav(page);
    const prev = document.querySelector(".page.active");
    if (!prev || prefersReducedMotion()) { finishSwitch(page); return; }
    switching = true;
    prev.classList.add("page-leave");
    setTimeout(() => { prev.classList.remove("page-leave"); finishSwitch(page); }, FADE_MS);
  }
  function applyCollapsed(collapsed) {
    const sb = document.getElementById("sidebar");
    if (!sb) return;
    sb.classList.toggle("collapsed", !!collapsed);
    try { localStorage.setItem(LS_KEY, collapsed ? "1" : "0"); } catch (e) {}
  }
  function init() {
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchTo(btn.dataset.page));
    });
    const toggle = document.getElementById("sidebarToggle");
    const sb = document.getElementById("sidebar");
    if (toggle && sb) toggle.addEventListener("click", () => applyCollapsed(!sb.classList.contains("collapsed")));
    let saved = "0";
    try { saved = localStorage.getItem(LS_KEY) || "0"; } catch (e) {}
    applyCollapsed(saved === "1");
    switchTo("work");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

