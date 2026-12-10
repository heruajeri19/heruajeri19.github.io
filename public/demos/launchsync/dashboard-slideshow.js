// ============================================================================
//  dashboard-slideshow.js — Halaman "Dashboard" (landing page).
//   - Slide berganti otomatis tiap 30 DETIK: BOX -> MANUAL -> LABEL -> (ulang)
//   - Panah kiri/kanan untuk pindah manual (me-reset timer)
//   - Kolom per PIC, compact, wrap ke bawah (tanpa scroll ke samping)
//   - P/N ditampilkan di samping status (hitam = Working, merah = Delayed)
//
//  ======================== PERUBAHAN v4 =====================================
//   Slide MANUAL kini juga menampilkan item berstatus "Need ECO" (ungu) —
//   yaitu P/N QSG yang sudah Released tapi modelnya belum diverifikasi ada di
//   dalam drawing (lihat menu "QSG Verification"). Urutan dalam kolom:
//   Delayed -> Need ECO -> Working, lalu berdasarkan Release Target.
// ============================================================================
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const PARTS = [
    { key: "box", label: "BOX" },
    { key: "manual", label: "MANUAL" },
    { key: "label", label: "LABEL" },
  ];
  const ROTATE_MS = 30000;
  const STATUS_LABEL = { delayed: "Delayed", working: "Working", needeco: "Need ECO" };

  let data = null;
  let idx = 0;
  let rotateTimer = null;
  let mounted = false;

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function renderColumns(bucket) {
    const names = Object.keys(bucket || {}).sort((a, b) => a.localeCompare(b));
    if (!names.length) {
      return `<div class="slide-empty-hint">Belum ada PIC terdaftar untuk part ini. Lengkapi dulu di menu <b>PIC</b>.</div>`;
    }
    return (
      `<div class="pic-columns">` +
      names
        .map((name) => {
          const items = bucket[name] || [];
          if (!items.length) {
            return `<div class="pic-col empty">
              <div class="pic-col-head"><span>${esc(name)}</span><span class="cnt">0</span></div>
              <div class="pic-strip">— tidak ada item —</div>
            </div>`;
          }
          return `<div class="pic-col">
            <div class="pic-col-head"><span>${esc(name)}</span><span class="cnt">${items.length}</span></div>
            <div class="pic-col-body">
              ${items
                .map(
                  (it) => `
                <div class="pic-item">
                  <div class="pi-model">${esc(it.modelSuffix)}</div>
                  <div class="pi-meta"><span>Prod: ${esc(it.productionDate || "-")}</span><span>Tgt: ${esc(it.releaseTarget || "-")}</span></div>
                  <div class="pi-line">
                    <span class="pi-status ${esc(it.status)}">${STATUS_LABEL[it.status] || esc(it.status)}</span>
                    <span class="pi-pn ${esc(it.status)}">${esc(it.partNo || "-")}</span>
                  </div>
                </div>`
                )
                .join("")}
            </div>
          </div>`;
        })
        .join("") +
      `</div>`
    );
  }

  function renderSlide() {
    const wrap = $("#slideBody");
    if (!wrap || !data) return;
    const part = PARTS[idx];
    const titleEl = $("#slideTitle");
    if (titleEl) titleEl.textContent = part.label;
    wrap.innerHTML = renderColumns(data[part.key]);
    document.querySelectorAll(".slide-dots span").forEach((d, i) => d.classList.toggle("on", i === idx));
  }

  function startProgress() {
    const bar = $("#slideProgressBar");
    if (!bar) return;
    bar.style.transition = "none";
    bar.style.width = "0%";
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        bar.style.transition = `width ${ROTATE_MS}ms linear`;
        bar.style.width = "100%";
      });
    });
  }

  function goTo(i, userTriggered) {
    idx = (i + PARTS.length) % PARTS.length;
    renderSlide();
    startProgress();
    if (userTriggered) restartRotation();
  }
  function next(u) { goTo(idx + 1, u); }
  function prev(u) { goTo(idx - 1, u); }

  function restartRotation() {
    if (rotateTimer) clearInterval(rotateTimer);
    rotateTimer = setInterval(() => next(false), ROTATE_MS);
  }
  function stopRotation() {
    if (rotateTimer) { clearInterval(rotateTimer); rotateTimer = null; }
  }

  async function load() {
    try {
      const res = await fetch("api/dashboard/slideshow");
      data = await res.json();
      renderSlide();
    } catch (e) {
      const wrap = $("#slideBody");
      if (wrap) wrap.innerHTML = `<div class="slide-empty-hint">Gagal memuat data dashboard.</div>`;
    }
  }

  function mount() {
    if (mounted) return;
    const page = $("#page-dashboard");
    if (!page) return;
    page.innerHTML = `
      <div class="container">
        <div class="section-label center">DASHBOARD SUMMARY — PENDING ITEMS PER PIC</div>
        <div class="slideshow-wrap">
          <div class="slide-arrow left" id="slidePrev" title="Slide sebelumnya">&lsaquo;</div>
          <div class="slide-arrow right" id="slideNext" title="Slide berikutnya">&rsaquo;</div>
          <div class="slide-progress"><i id="slideProgressBar"></i></div>
          <div class="slide-head">
            <h2 id="slideTitle">BOX</h2>
            <div class="slide-dots">
              ${PARTS.map((_, i) => `<span data-i="${i}"></span>`).join("")}
            </div>
          </div>
          <div id="slideBody"></div>
        </div>
        <div class="legend" style="margin:0 22px;">
          <span><i class="lg" style="background:#d33a2c"></i>Delayed</span>
          <span><i class="lg" style="background:#7c3aed"></i>Need ECO (QSG)</span>
          <span><i class="lg" style="background:#1f1f1f"></i>Working</span>
          <span style="color:#8a919e">P/N ditampilkan di samping status</span>
        </div>
      </div>`;
    $("#slidePrev").addEventListener("click", () => prev(true));
    $("#slideNext").addEventListener("click", () => next(true));
    document.querySelectorAll(".slide-dots span").forEach((d) => {
      d.addEventListener("click", () => goTo(parseInt(d.dataset.i, 10), true));
    });
    mounted = true;
  }

  function show() { mount(); load(); startProgress(); restartRotation(); }
  function hide() { stopRotation(); }

  document.addEventListener("prms:page-changed", (e) => {
    if (e.detail && e.detail.page === "dashboard") show();
    else hide();
  });
})();

