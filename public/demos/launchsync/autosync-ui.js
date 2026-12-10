// ============================================================================
//  autosync-ui.js — Indikator auto-sync harian (poin 5) di pojok kanan topbar,
//  di sebelah avatar "PD".
//   - idle       : titik abu-abu kecil (belum waktunya / sudah selesai lama)
//   - gmes/npdm  : ring loading berputar (sebenarnya animasi progress) +
//                  persentase, disatukan: GMES = 0-50%, NPDM = 50-100%
//   - done       : berubah jadi centang hijau
//   - hover      : popup kecil menampilkan waktu update terakhir / status
//   Polling ke GET /api/autosync/status setiap 3 detik.
// ============================================================================
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  let mounted = false;
  let timer = null;

  function fmtDate(iso) {
    if (!iso) return "-";
    const d = new Date(iso);
    if (isNaN(d)) return "-";
    return d.toLocaleString("id-ID");
  }

  function mount() {
    if (mounted) return;
    const userBox = document.querySelector(".topbar .user");
    if (!userBox) {
      setTimeout(mount, 300);
      return;
    }
    const wrap = document.createElement("div");
    wrap.className = "autosync-badge";
    wrap.id = "autosyncBadge";
    wrap.innerHTML = `
      <span class="autosync-dot" id="asyncDot"></span>
      <svg class="autosync-ring" id="asyncRing" viewBox="0 0 36 36" style="display:none">
        <circle cx="18" cy="18" r="15" fill="none" stroke="#eef0f3" stroke-width="4"/>
        <circle id="asyncRingFg" cx="18" cy="18" r="15" fill="none" stroke="#1f6f8f" stroke-width="4" stroke-linecap="round" stroke-dasharray="94.2" stroke-dashoffset="94.2" transform="rotate(-90 18 18)" style="transition:stroke-dashoffset .4s"/>
      </svg>
      <svg id="asyncCheck" class="autosync-check" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" style="display:none">
        <path d="M20 6L9 17l-5-5"/>
      </svg>
      <div class="autosync-tooltip" id="asyncTooltip">Menunggu jadwal auto-sync (07:15).</div>`;
    userBox.parentNode.insertBefore(wrap, userBox);
    mounted = true;
  }

  async function poll() {
    try {
      const d = await fetch("api/autosync/status").then((r) => r.json());
      const dot = $("#asyncDot"),
        ring = $("#asyncRing"),
        ringFg = $("#asyncRingFg"),
        check = $("#asyncCheck"),
        tip = $("#asyncTooltip");
      if (!dot) return;
      dot.classList.remove("err");
      if (d.phase === "gmes" || d.phase === "npdm") {
        dot.style.display = "none";
        ring.style.display = "block";
        check.style.display = "none";
        const pct = d.percent || 0;
        ringFg.setAttribute("stroke-dashoffset", (94.2 * (1 - pct / 100)).toFixed(1));
        tip.textContent = (d.phase === "gmes" ? "Auto-sync GMES: " : "Auto-sync NPDM: ") + pct + "%";
      } else if (d.phase === "done") {
        dot.style.display = "none";
        ring.style.display = "none";
        check.style.display = "block";
        tip.textContent = "Auto-sync terakhir: " + fmtDate(d.lastSuccessAt);
      } else if (d.phase === "error") {
        dot.style.display = "block";
        dot.classList.add("err");
        ring.style.display = "none";
        check.style.display = "none";
        tip.textContent = "Auto-sync gagal: " + (d.message || "-");
      } else {
        dot.style.display = "block";
        ring.style.display = "none";
        check.style.display = "none";
        tip.textContent = d.lastSuccessAt ? "Auto-sync terakhir: " + fmtDate(d.lastSuccessAt) : "Menunggu jadwal auto-sync (07:15).";
      }
    } catch (e) {}
  }

  function start() {
    mount();
    if (timer) return;
    timer = setInterval(poll, 3000);
    poll();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();

