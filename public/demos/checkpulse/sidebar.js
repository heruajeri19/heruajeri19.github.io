// ============================================================================
//  sidebar.js — Navigasi sidebar BCPRC.
//  Menu: Dashboard · MP BOM · Dev BOM · Business Mapping
//
//  BARU: label halaman "pic" diubah dari "PIC Setting" menjadi
//  "Business Mapping" — isinya sudah dirombak total (lihat public/pic.js).
// ============================================================================
(function () {
  const LS = "bcprc.sidebar.collapsed";
  const FADE = 120;
  const TITLES = { dashboard: "Dashboard", mp: "MP BOM", development: "Dev BOM", pic: "Business Mapping", personalize: "Personalize", rcx3: "Report Center", admins: "Admin Settings" };   /* RCX3-s1 */
  const SECTION = { dashboard: "page-dashboard", mp: "page-work", development: "page-work", pic: "page-pic", personalize: "page-personalize", rcx3: "page-rcx3", admins: "page-admins" };   /* RCX3-s2 */
  let current = null, switching = false, workLoaded = false;
  const reduced = () => {
    try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
    catch (e) { return false; }
  };
  function setActive(page) {
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.page === page));
  }
  function show(id) {
    document.querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === id));
  }
  function work(page) {
    if (page === "mp" || page === "development") {
      if (typeof window.__bcprcSetPage === "function") window.__bcprcSetPage(page);
      if (!workLoaded) { workLoaded = true; if (typeof window.__bcprcWorkInit === "function") window.__bcprcWorkInit(); }
    } else if (page === "dashboard") {
      if (typeof window.__bcprcDashboardShow === "function") window.__bcprcDashboardShow();
    }
    document.dispatchEvent(new CustomEvent("bcprc:page-changed", { detail: { page } }));
  }
  function finish(page) {
    const id = SECTION[page];
    show(id);
    const el = document.getElementById(id);
    if (el) { el.classList.remove("page-enter"); void el.offsetWidth; el.classList.add("page-enter"); }
    const t = document.getElementById("pageTitle");
    if (t) t.textContent = TITLES[page];
    const sb = document.getElementById("syncBtn");
    if (sb) sb.style.display = (page === "mp" || page === "development") ? "inline-flex" : "none";
    work(page);
    current = page; switching = false;
  }
  function switchTo(page) {
    if (!SECTION[page] || switching || current === page) return;
    setActive(page);
    const prev = document.querySelector(".page.active");
    const same = prev && prev.id === SECTION[page];
    if (same || !prev || reduced()) { finish(page); return; }
    switching = true;
    setTimeout(() => finish(page), FADE);
  }
  window.__bcprcSwitchTo = switchTo;   /* ADM-6 */
  function applyCollapsed(c) {
    const sb = document.getElementById("sidebar");
    if (!sb) return;
    sb.classList.toggle("collapsed", !!c);
    try { localStorage.setItem(LS, c ? "1" : "0"); } catch (e) {}
  }
  function init() {
    document.querySelectorAll(".nav-item").forEach((b) => b.addEventListener("click", () => switchTo(b.dataset.page)));
    const tg = document.getElementById("sidebarToggle"), sb = document.getElementById("sidebar");
    if (tg && sb) tg.addEventListener("click", () => applyCollapsed(!sb.classList.contains("collapsed")));
    let saved = "0";
    try { saved = localStorage.getItem(LS) || "0"; } catch (e) {}
    applyCollapsed(saved === "1");
    switchTo("dashboard");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
