// ============================================================================
//  kpi-modal.js — Modal breakdown per PIC saat kartu Global Overview diklik.
//   - Dari halaman "Model Drawing Status" -> mengikuti filter aktif tabel.
//   - Dari halaman "Data Visualize"       -> seluruh data B2C (tanpa filter).
//  Dipakai lewat window.__prmsOpenKpiModal(type, title, useTableFilters).
//
//  ======================== PERUBAHAN v4 =====================================
//   Kolom baru "Need ECO" (ungu) — jumlah part yang P/N-nya sudah Released
//   tapi modelnya belum diverifikasi ada di dalam drawing QSG.
// ============================================================================
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  let ov;
  let ctx = { type: "overall", useFilters: true };

  function build() {
    ov = document.createElement("div");
    ov.className = "kpi-ov";
    ov.id = "kpiOv";
    ov.innerHTML = `
      <div class="kpi-modal">
        <div class="kpi-modal-head">
          <div>
            <h2 id="kpiModalTitle">Breakdown</h2>
            <div class="sub" id="kpiModalSub">Mengikuti filter yang sedang aktif pada tabel Model Drawing Status.</div>
          </div>
          <button class="kpi-modal-close" id="kpiModalClose">&times;</button>
        </div>
        <div class="kpi-modal-body">
          <table class="kpi-table">
            <thead>
              <tr><th>PIC</th><th>Complete</th><th>Working</th><th>Processing</th><th>Need ECO</th><th>Delayed</th><th>Download</th></tr>
            </thead>
            <tbody id="kpiModalBody"></tbody>
          </table>
        </div>
      </div>`;
    document.body.appendChild(ov);
    $("#kpiModalClose").addEventListener("click", close);
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
  }
  function close() { if (ov) ov.classList.remove("show"); }

  function currentFilterParams(useFilters) {
    if (useFilters && typeof window.__prmsBuildParams === "function") {
      try { return window.__prmsBuildParams(); } catch (e) {}
    }
    return new URLSearchParams();
  }

  async function open(type, title, useFilters) {
    if (useFilters === undefined) useFilters = true;
    ctx = { type, useFilters };
    if (!ov) build();
    ov.classList.add("show");
    $("#kpiModalTitle").textContent = title + " — Breakdown per PIC";
    $("#kpiModalSub").textContent = useFilters
      ? "Mengikuti filter yang sedang aktif pada tabel Model Drawing Status."
      : "Menampilkan seluruh data B2C (tanpa filter tabel).";
    $("#kpiModalBody").innerHTML = `<tr><td colspan="7" style="text-align:center;color:#8a919e;padding:20px;">Memuat...</td></tr>`;
    const params = currentFilterParams(useFilters);
    params.set("type", type);
    let d;
    try {
      d = await fetch("api/kpi-breakdown?" + params.toString()).then((r) => r.json());
    } catch (e) {
      $("#kpiModalBody").innerHTML = `<tr><td colspan="7" style="text-align:center;color:#d33a2c;padding:20px;">Gagal memuat data.</td></tr>`;
      return;
    }
    if (!d.rows || !d.rows.length) {
      $("#kpiModalBody").innerHTML = `<tr><td colspan="7" style="text-align:center;color:#8a919e;padding:20px;">Tidak ada data untuk filter saat ini.</td></tr>`;
      return;
    }
    $("#kpiModalBody").innerHTML = d.rows
      .map((r) => `
      <tr>
        <td style="font-weight:600;">${r.pic}</td>
        <td style="color:#1a7f4b;font-weight:700;">${r.complete}</td>
        <td style="color:#1f1f1f;font-weight:700;">${r.working}</td>
        <td style="color:#e6a500;font-weight:700;">${r.processing}</td>
        <td style="color:#7c3aed;font-weight:700;">${r.needeco || 0}</td>
        <td style="color:#d33a2c;font-weight:700;">${r.delayed}</td>
        <td>
          <button class="kpi-dl-btn" data-pic="${encodeURIComponent(r.pic)}" title="Download Excel untuk PIC ini">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></svg>
          </button>
        </td>
      </tr>`)
      .join("");
    $("#kpiModalBody").querySelectorAll(".kpi-dl-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = currentFilterParams(ctx.useFilters);
        p.set("type", ctx.type);
        p.set("pic", decodeURIComponent(btn.dataset.pic));
        window.location = "api/kpi-breakdown/export?" + p.toString();
      });
    });
  }

  window.__prmsOpenKpiModal = open;

  function attach() {
    const grid = document.getElementById("kpiGrid");
    if (!grid) { setTimeout(attach, 400); return; }
    grid.addEventListener("click", (e) => {
      const card = e.target.closest(".kpi");
      if (!card) return;
      const type = card.dataset.type;
      const h4 = card.querySelector("h4");
      const title = h4 ? h4.textContent : "Overview";
      if (type) open(type, title, true);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", attach);
  else attach();
})();

