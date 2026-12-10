// ============================================================================
//  qsg-ui.js — Halaman "QSG Verification".
//
//  Status "Release" pada P/N QSG tidak membuktikan model yang akan diproduksi
//  sudah tercantum di dalam drawing-nya. Satu P/N QSG dipakai banyak model, dan
//  menambah model ke drawing memerlukan ECO. Daftar model di dalam drawing
//  tidak tersedia di API NPDM, jadi PIC Manual memverifikasinya di sini.
//
//  ========================= PERUBAHAN v5 ===================================
//  (1) Mencentang satu model tidak lagi membuat layar "loading" dan melompat
//      ke atas. Perbaikannya tiga lapis: OPTIMISTIC UPDATE, SILENT REFRESH,
//      SCROLL PRESERVE.
//  (2) Alur Download -> Check -> Upload berbasis file Excel.
//
//  ========================= PERUBAHAN v6 ===================================
//  Kolom "Verified By" kini TERISI OTOMATIS dari window.__prmsUser (lihat
//  user-identity.js), dikirim pada SEMUA jalur verifikasi.
//
//  ========================= PERUBAHAN v8 (2026-10) =========================
//  (1) "Search P/N (bulk)" — paste banyak P/N sekaligus dari Excel (dipisah
//      baris baru ATAUPUN koma) untuk MEMFILTER daftar P/N yang cocok.
//      Tidak ada yang auto-expand; PIC tetap klik P/N mana yang mau dibuka.
//  (2) Search + filter (All/Verified/Partial/Pending) DI DALAM satu P/N yang
//      sedang di-expand — murni di sisi klien, tidak ada panggilan server.
//  (3) Wildcard "*" pada Model Suffix (mis. "43QNED70*") sekarang didukung di
//      "Add Model Manually" maupun "Mass Upload" (paste/Excel). Baris yang
//      cocok dengan pattern tersebut tercentang otomatis dan checkbox-nya
//      dikunci (tidak bisa di-uncheck satu-satu) — untuk mengubahnya, edit
//      atau hapus pattern-nya lewat chip "Pattern" di atas tabel.
//  (4) "Check all" sekarang HANYA memverifikasi baris yang BELUM tercentang;
//      baris yang sudah terverifikasi (verified_by/at/source/note lama) tidak
//      pernah ditimpa ulang.
// ============================================================================
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const state = {
    page: 1, pageSize: 25, totalPages: 1, totalGroups: 0,
    q: "", filter: "all", onlyReleased: false,
    pnList: [],               // v8 — hasil "Search P/N (bulk)"
    open: new Set(),          // P/N yang sedang dibuka (accordion)
    loadedOnce: false,
    busy: false,              // mencegah refresh saling tumpang tindih
  };
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function nf(n) { return Number(n || 0).toLocaleString("en-US"); }
  function fmtDate(v) {
    if (!v) return "-";
    const d = new Date(v);
    return isNaN(d) ? "-" : d.toLocaleDateString("id-ID");
  }
  function whoAmI() {
    try {
      return (window.__prmsUser && window.__prmsUser.get && window.__prmsUser.get()) || "";
    } catch (e) { return ""; }
  }
  async function postJSON(url, body) {
    const payload = Object.assign({ by: whoAmI() }, body || {});
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || "Unknown error");
    return j;
  }
  // v8 — pisahkan input paste (newline ATAU koma) jadi daftar P/N bersih.
  function parsePnInput(text) {
    return String(text || "")
      .split(/[\n,]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
  }
  // ---------------- shell ----------------
  function buildShell() {
    const root = $("#qsgRoot");
    if (!root) return;
    root.innerHTML = `
      <div class="qsg-head">
        <div>
          <h2>QSG Verification</h2>
          <div class="sub">
            A released QSG P/N does <b>not</b> prove that the model going into production is already drawn in it.
            One QSG P/N is shared by many models, and adding a model to the drawing requires an ECO.
            Tick a model here once you have confirmed it appears in the drawing &mdash; until then its QSG status
            shows as <span class="status needeco">Need ECO</span> on Model Drawing Status.
          </div>
        </div>
      </div>
      <div class="qsg-stats" id="qsgStats"></div>
      <div class="card qsg-card">
        <div class="qsg-tools">
          <div class="search-wrap">
            <input id="qsgSearch" type="text" placeholder="Search P/N, model, or market..." />
            <button id="qsgSearchClear" title="Clear">×</button>
          </div>
          <div class="qsg-pnbulk-wrap" style="position:relative">
            <button class="pic-mini" id="qsgPnBulkBtn" title="Paste many P/N at once from Excel to filter the list">&#128203; Search P/N (bulk)</button>
            <div class="qsg-pnbulk-pop" id="qsgPnBulkPop" style="display:none">
              <div class="qsg-pnbulk-head">Paste P/N list (one per line, or comma-separated)</div>
              <textarea id="qsgPnBulkText" class="qsg-textarea" style="min-height:110px" placeholder="MFL12345678
MFL87654321, MFL11112222"></textarea>
              <div class="qsg-pnbulk-foot">
                <button class="pic-mini" id="qsgPnBulkClear">Clear filter</button>
                <button class="pic-save" id="qsgPnBulkApply">Apply</button>
              </div>
            </div>
          </div>
          <div class="seg seg-light tone-violet" id="qsgFilterSeg">
            <button data-v="all">All</button>
            <button data-v="pending" class="on">Need verification</button>
            <button data-v="done">Fully verified</button>
          </div>
          <label class="qsg-check"><input type="checkbox" id="qsgOnlyReleased"/> Released P/N only</label>
          <span class="spacer"></span>
          <button class="pic-mini" id="qsgDownloadBtn" title="Download every row that still needs verification">&#11015; Download Pending List</button>
          <button class="pic-mini" id="qsgBulkBtn">&#128203; Mass Upload</button>
          <button class="pic-mini" id="qsgAddBtn">+ Add Model Manually</button>
          <button class="pic-mini warn" id="qsgMigrateBtn">&#9889; Mark all Released as verified</button>
        </div>
        <div class="qsg-pnbulk-chip" id="qsgPnBulkChip" style="display:none"></div>
        <div id="qsgList" class="qsg-list"><div class="qsg-loading">Loading…</div></div>
        <div class="table-foot qsg-foot">
          <div class="rows-count" id="qsgCount">0 P/N</div>
          <div class="pager">
            <button id="qsgPrev">&lsaquo;</button>
            <span id="qsgPageInfo">Page 1 of 1</span>
            <button id="qsgNext">&rsaquo;</button>
          </div>
          <div class="records">
            <select id="qsgPageSize">
              <option value="10">10</option><option value="25" selected>25</option>
              <option value="50">50</option><option value="100">100</option>
            </select> P/N / page
          </div>
        </div>
      </div>
      <div class="qsg-ov" id="qsgOv"><div class="qsg-modal" id="qsgModal"></div></div>
    `;
    let t;
    $("#qsgSearch").addEventListener("input", (e) => {
      clearTimeout(t);
      const v = e.target.value.trim();
      t = setTimeout(() => { state.q = v; state.page = 1; load(); }, 300);
    });
    $("#qsgSearchClear").addEventListener("click", () => {
      $("#qsgSearch").value = ""; state.q = ""; state.page = 1; load();
    });
    root.querySelectorAll("#qsgFilterSeg button").forEach((b) => {
      b.addEventListener("click", () => {
        root.querySelectorAll("#qsgFilterSeg button").forEach((x) => x.classList.toggle("on", x === b));
        state.filter = b.dataset.v; state.page = 1; load();
      });
    });
    $("#qsgOnlyReleased").addEventListener("change", (e) => {
      state.onlyReleased = e.target.checked; state.page = 1; load();
    });
    $("#qsgPageSize").addEventListener("change", (e) => {
      state.pageSize = parseInt(e.target.value, 10); state.page = 1; load();
    });
    $("#qsgPrev").addEventListener("click", () => { if (state.page > 1) { state.page--; load(); } });
    $("#qsgNext").addEventListener("click", () => { if (state.page < state.totalPages) { state.page++; load(); } });
    $("#qsgDownloadBtn").addEventListener("click", downloadPending);
    $("#qsgBulkBtn").addEventListener("click", openBulkModal);
    $("#qsgAddBtn").addEventListener("click", openAddModal);
    $("#qsgMigrateBtn").addEventListener("click", doMigrate);
    $("#qsgOv").addEventListener("click", (e) => { if (e.target.id === "qsgOv") closeModal(); });
    // v8 — Search P/N (bulk) popover
    const pnBtn = $("#qsgPnBulkBtn"), pnPop = $("#qsgPnBulkPop");
    pnBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      pnPop.style.display = pnPop.style.display === "none" ? "block" : "none";
    });
    document.addEventListener("click", (e) => {
      if (pnPop.style.display !== "none" && !pnPop.contains(e.target) && e.target !== pnBtn) {
        pnPop.style.display = "none";
      }
    });
    $("#qsgPnBulkApply").addEventListener("click", () => {
      const list = parsePnInput($("#qsgPnBulkText").value);
      state.pnList = list;
      state.page = 1;
      pnPop.style.display = "none";
      renderPnBulkChip();
      load();
    });
    $("#qsgPnBulkClear").addEventListener("click", () => {
      state.pnList = [];
      $("#qsgPnBulkText").value = "";
      state.page = 1;
      pnPop.style.display = "none";
      renderPnBulkChip();
      load();
    });
  }
  function renderPnBulkChip() {
    const chip = $("#qsgPnBulkChip");
    if (!chip) return;
    if (!state.pnList.length) { chip.style.display = "none"; chip.innerHTML = ""; return; }
    chip.style.display = "flex";
    chip.innerHTML = `
      <span>&#128203; Filtering by <b>${state.pnList.length}</b> pasted P/N</span>
      <button id="qsgPnBulkChipClear" title="Clear">×</button>`;
    $("#qsgPnBulkChipClear").addEventListener("click", () => {
      state.pnList = []; const ta = $("#qsgPnBulkText"); if (ta) ta.value = "";
      state.page = 1; renderPnBulkChip(); load();
    });
  }
  // ---------------- stats ----------------
  async function loadStats() {
    const el = $("#qsgStats");
    if (!el) return;
    try {
      const d = await fetch("api/qsg/stats").then((r) => r.json());
      if (!d.ok) throw new Error(d.error);
      const pctDone = d.releasedPairs ? Math.round(((d.releasedPairs - d.needEco) / d.releasedPairs) * 100) : 0;
      el.innerHTML = `
        <div class="stat-card"><div class="stat-ic ic-blue">&#9635;</div>
          <div class="stat-val">${nf(d.totalPn)}</div>
          <div class="stat-lbl">QSG P/N in production plan<br/>(${nf(d.releasedPn)} released)</div></div>
        <div class="stat-card"><div class="stat-ic ic-violet">&#9888;</div>
          <div class="stat-val" style="color:var(--violet)">${nf(d.needEco)}</div>
          <div class="stat-lbl">Rows still <b>Need ECO</b><br/>(as counted on Model Drawing Status)</div></div>
        <div class="stat-card"><div class="stat-ic ic-green">&#10004;</div>
          <div class="stat-val">${nf(d.verifiedPairs)}</div>
          <div class="stat-lbl">Verified rows<br/>(model suffix &times; P/N)</div></div>
        <div class="stat-card"><div class="stat-ic ic-blue">&#128200;</div>
          <div class="stat-val">${pctDone}%</div>
          <div class="stat-lbl">Released rows verified<br/>(${nf(d.releasedPairs - d.needEco)} of ${nf(d.releasedPairs)})</div></div>`;
    } catch (e) {
      el.innerHTML = `<div class="qsg-loading">Failed to load stats: ${esc(e.message)}</div>`;
    }
  }
  // ---------------- list ----------------
  function patternChipsHtml(g) {
    if (!g.patterns || !g.patterns.length) return "";
    const chips = g.patterns.map((p) => `
      <span class="qsg-pattern-chip" title="Added by ${esc(p.verifiedBy || "-")} · ${fmtDate(p.verifiedAt)}">
        &#10022; ${esc(p.pattern)}
        <button data-del-pattern="${esc(g.partNo)}|||${esc(p.pattern)}" title="Remove this pattern">×</button>
      </span>`).join("");
    return `<div class="qsg-pattern-row"><b>Pattern rule(s):</b> ${chips}</div>`;
  }
  function groupHtml(g) {
    const open = state.open.has(g.partNo);
    const pctVal = g.total ? Math.round((g.verified / g.total) * 100) : 0;
    const badge = g.released
      ? `<span class="qsg-badge rel">Released</span>`
      : `<span class="qsg-badge notrel">${esc(g.state || "Not released")}</span>`;
    const pendBadge = g.pending > 0 && g.released
      ? `<span class="qsg-badge eco">${nf(g.pending)} Need ECO</span>` : "";
    const rows = g.models.map((m) => {
      const many = m.suffixCount > 1
        ? ` <span class="qsg-tag-count" title="${esc(m.suffixes.join(", "))}">${m.suffixCount} suffix</span>` : "";
      const manualTag = m.inPlan ? "" : ` <span class="qsg-tag-manual" title="Not in the production plan yet">manual</span>`;
      const lockedAttrs = (m.verified && m.viaPattern) ? "disabled" : "";
      const status = m.verified ? "verified" : (m.partial ? "partial" : "pending");
      return `
      <tr class="${m.verified ? "" : "pending"}" data-model="${esc(m.modelName.toLowerCase())}" data-market="${esc(String(m.market || "").toLowerCase())}" data-status="${status}">
        <td style="width:34px;text-align:center">
          <input type="checkbox" class="qsg-cb" data-pn="${esc(g.partNo)}"
                 data-sfx="${esc(m.suffixes.join("|"))}"
                 ${m.verified ? "checked" : ""} ${m.partial ? 'data-partial="1"' : ""} ${lockedAttrs}
                 title="${lockedAttrs ? "Verified automatically via a pattern rule — edit/remove the pattern above to change this." : ""}"/>
        </td>
        <td><b>${esc(m.modelName)}</b>${many}${manualTag}</td>
        <td>${esc(m.market || "-")}</td>
        <td>${esc(m.manualPic || "-")}</td>
        <td class="qsg-meta">${verifyCellHtml(m)}</td>
      </tr>`;
    }).join("");
    return `
      <div class="qsg-group ${open ? "open" : ""}" data-pn="${esc(g.partNo)}">
        <div class="qsg-group-head" data-toggle="${esc(g.partNo)}">
          <button class="qsg-caret">${open ? "&minus;" : "+"}</button>
          <div class="qsg-pn">${esc(g.partNo)}</div>
          <div class="qsg-rev">Rev ${esc(g.revision || "-")}</div>
          ${badge}${pendBadge}
          <span class="spacer"></span>
          <div class="qsg-prog" title="${g.verified} of ${g.total} verified">
            <div class="qsg-prog-bar"><i style="width:${pctVal}%"></i></div>
            <span>${nf(g.verified)} / ${nf(g.total)}</span>
          </div>
        </div>
        <div class="qsg-group-body" ${open ? "" : 'style="display:none"'}>
          ${patternChipsHtml(g)}
          <div class="qsg-group-tools">
            <button class="pic-mini" data-checkall="${esc(g.partNo)}">Check all</button>
            <button class="pic-mini" data-uncheckall="${esc(g.partNo)}">Uncheck all</button>
            <span class="qsg-hint">Tick a model/market once you have confirmed it is drawn in this QSG P/N.</span>
          </div>
          <div class="qsg-inner-tools">
            <input type="text" class="qsg-inner-search" placeholder="Filter model or market in this P/N..."/>
            <select class="qsg-inner-filter">
              <option value="all">All</option>
              <option value="verified">Verified</option>
              <option value="partial">Partially verified</option>
              <option value="pending">Not verified</option>
            </select>
          </div>
          <table class="qsg-table">
            <thead><tr>
              <th></th><th>Model</th><th>Market</th><th>Manual PIC</th><th>Verification</th>
            </tr></thead>
            <tbody>${rows || `<tr><td colspan="5" class="qsg-loading">No model.</td></tr>`}</tbody>
          </table>
        </div>
      </div>`;
  }
  function verifyCellHtml(m) {
    if (m.verified) {
      const patternBadge = m.viaPattern
        ? ` <span class="qsg-tag-pattern" title="${esc(m.source || "")}">&#10022; pattern</span>`
        : "";
      return `${esc(m.verifiedBy || "-")} · ${fmtDate(m.verifiedAt)}${patternBadge}`;
    }
    return m.partial
      ? `<span class="partial">partially verified</span>`
      : `<span class="needeco">not verified</span>`;
  }
  // ---------------------------------------------------------------------------
  //  load(opts)
  //    opts.silent = true  -> tanpa "Loading…", posisi scroll dipertahankan.
  //    opts.silent = false -> perilaku lama, dipakai saat isi layar berganti total.
  // ---------------------------------------------------------------------------
  async function load(opts) {
    const silent = !!(opts && opts.silent);
    const list = $("#qsgList");
    if (!list) return;
    const keepListScroll = list.scrollTop;
    const keepWinScroll = window.scrollY;
    if (!silent) list.innerHTML = `<div class="qsg-loading">Loading…</div>`;
    try {
      const p = new URLSearchParams({
        q: state.q, filter: state.filter, page: state.page, pageSize: state.pageSize,
      });
      if (state.onlyReleased) p.set("onlyReleased", "1");
      if (state.pnList.length) p.set("pns", state.pnList.join(","));
      const d = await fetch("api/qsg/list?" + p).then((r) => r.json());
      if (!d.ok) throw new Error(d.error);
      state.totalPages = d.totalPages;
      state.totalGroups = d.totalGroups;
      let infoBar = "";
      if (state.pnList.length) {
        const unmatched = d.unmatchedPns || [];
        infoBar = `<div class="qsg-pnbulk-info">Matched <b>${d.matchedPnCount ?? d.totalGroups}</b> of ${state.pnList.length} pasted P/N.` +
          (unmatched.length ? ` Not found: <code>${unmatched.slice(0, 15).map(esc).join(", ")}</code>${unmatched.length > 15 ? "…" : ""}` : "") +
          `</div>`;
      }
      list.innerHTML = infoBar + (d.groups.length
        ? d.groups.map(groupHtml).join("")
        : `<div class="qsg-loading">No QSG P/N matches this filter.</div>`);
      $("#qsgCount").textContent = `${nf(d.totalGroups)} P/N`;
      $("#qsgPageInfo").textContent = `Page ${d.page} of ${d.totalPages}`;
      $("#qsgPrev").disabled = d.page <= 1;
      $("#qsgNext").disabled = d.page >= d.totalPages;
      bindList();
      if (silent) {
        list.scrollTop = keepListScroll;
        window.scrollTo({ top: keepWinScroll, behavior: "auto" });
      }
    } catch (e) {
      list.innerHTML = `<div class="qsg-loading">Failed to load: ${esc(e.message)}</div>`;
    }
    loadStats();
  }
  function silentReload() { return load({ silent: true }); }
  function bindList() {
    document.querySelectorAll("#qsgList [data-toggle]").forEach((h) => {
      h.addEventListener("click", (e) => {
        if (e.target.closest("input,button.pic-mini")) return;
        const pn = h.dataset.toggle;
        if (state.open.has(pn)) state.open.delete(pn); else state.open.add(pn);
        const grp = h.closest(".qsg-group");
        const body = grp.querySelector(".qsg-group-body");
        const open = state.open.has(pn);
        body.style.display = open ? "" : "none";
        grp.classList.toggle("open", open);
        grp.querySelector(".qsg-caret").innerHTML = open ? "&minus;" : "+";
      });
    });
    document.querySelectorAll("#qsgList .qsg-cb").forEach((cb) => {
      if (cb.dataset.partial === "1") cb.indeterminate = true;
      cb.addEventListener("change", () => onToggleRow(cb));
    });
    document.querySelectorAll("#qsgList [data-checkall]").forEach((b) => {
      b.addEventListener("click", () => bulkSet(b.dataset.checkall, true, b));
    });
    document.querySelectorAll("#qsgList [data-uncheckall]").forEach((b) => {
      b.addEventListener("click", () => bulkSet(b.dataset.uncheckall, false, b));
    });
    // v8 — hapus satu pattern
    document.querySelectorAll("#qsgList [data-del-pattern]").forEach((b) => {
      b.addEventListener("click", async () => {
        const [partNo, pattern] = String(b.dataset.delPattern || "").split("|||");
        if (!partNo || !pattern) return;
        if (!confirm(`Remove pattern "${pattern}" from ${partNo}?\n\nModels that were auto-verified only because of this pattern will go back to "not verified".`)) return;
        try {
          await postJSON("api/qsg/unverify", { partNo, modelSuffix: pattern });
          await silentReload();
          refreshOtherPages();
        } catch (e) { alert("Failed: " + e.message); }
      });
    });
    // v8 — search & filter DI DALAM setiap grup (client-side saja)
    document.querySelectorAll("#qsgList .qsg-group").forEach((grp) => {
      const input = grp.querySelector(".qsg-inner-search");
      const sel = grp.querySelector(".qsg-inner-filter");
      if (!input || !sel) return;
      const applyInnerFilter = () => {
        const term = input.value.trim().toLowerCase();
        const want = sel.value;
        grp.querySelectorAll(".qsg-table tbody tr[data-model]").forEach((tr) => {
          const matchText = !term || tr.dataset.model.includes(term) || tr.dataset.market.includes(term);
          const matchStatus = want === "all" || tr.dataset.status === want;
          tr.style.display = (matchText && matchStatus) ? "" : "none";
        });
      };
      input.addEventListener("input", applyInnerFilter);
      sel.addEventListener("change", applyInnerFilter);
    });
  }
  async function onToggleRow(cb) {
    if (state.busy) return;
    const partNo = cb.dataset.pn;
    const modelSuffixes = String(cb.dataset.sfx || "").split("|").filter(Boolean);
    if (!partNo || !modelSuffixes.length) return;
    const verified = cb.checked;
    const tr = cb.closest("tr");
    const grp = cb.closest(".qsg-group");
    const wasPartial = cb.dataset.partial === "1";
    state.busy = true;
    cb.indeterminate = false;
    cb.dataset.partial = "";
    if (tr) {
      tr.classList.toggle("pending", !verified);
      tr.classList.add("saving");
      const cell = tr.querySelector(".qsg-meta");
      if (cell) cell.innerHTML = verified ? `<span style="opacity:.7">saving…</span>` : `<span class="needeco">not verified</span>`;
    }
    bumpGroupProgress(grp, verified ? +1 : -1, wasPartial);
    try {
      await postJSON("api/qsg/set-many", { partNo, modelSuffixes, verified });
      if (tr) {
        tr.classList.remove("saving");
        tr.classList.add("just-saved");
        setTimeout(() => tr.classList.remove("just-saved"), 1000);
      }
      await silentReload();
      refreshOtherPages();
    } catch (e) {
      cb.checked = !verified;
      if (wasPartial) { cb.indeterminate = true; cb.dataset.partial = "1"; }
      if (tr) {
        tr.classList.remove("saving");
        tr.classList.toggle("pending", !cb.checked);
      }
      bumpGroupProgress(grp, verified ? -1 : +1, wasPartial);
      alert("Failed: " + e.message);
    } finally {
      state.busy = false;
    }
  }
  function bumpGroupProgress(grp, delta, wasPartial) {
    if (!grp || !delta) return;
    const span = grp.querySelector(".qsg-prog span");
    const bar = grp.querySelector(".qsg-prog-bar > i");
    if (!span) return;
    const m = String(span.textContent || "").replace(/,/g, "").match(/(\d+)\s*\/\s*(\d+)/);
    if (!m) return;
    const total = parseInt(m[2], 10) || 0;
    let verified = parseInt(m[1], 10) || 0;
    if (delta < 0 && wasPartial) delta = 0;
    verified = Math.max(0, Math.min(total, verified + delta));
    span.textContent = `${nf(verified)} / ${nf(total)}`;
    if (bar) bar.style.width = (total ? Math.round((verified / total) * 100) : 0) + "%";
    const head = grp.querySelector(".qsg-prog");
    if (head) head.title = `${verified} of ${total} verified`;
  }
  // ---------------------------------------------------------------------------
  //  v8 — "Check all" kini hanya mengirim suffix yang BELUM tercentang, dan
  //  mengirim onlyMissing:true sebagai pengaman kedua di server (lihat
  //  qsg.setMany di qsg-verify.js). "Uncheck all" tetap memproses semuanya
  //  (aksi ini memang bermaksud menghapus, sudah ada dialog konfirmasi).
  // ---------------------------------------------------------------------------
  async function bulkSet(partNo, verified, btn) {
    const grp = document.querySelector(`.qsg-group[data-pn="${CSS.escape(partNo)}"]`);
    if (!grp) return;
    const checkboxes = [...grp.querySelectorAll(".qsg-cb")];
    const targetBoxes = verified ? checkboxes.filter((c) => !c.checked) : checkboxes;
    const list = targetBoxes.flatMap((c) => String(c.dataset.sfx || "").split("|").filter(Boolean));
    if (!list.length) {
      if (verified) alert("Every model under this P/N is already verified.");
      return;
    }
    const rowCount = checkboxes.length;
    if (!verified && !confirm(`Remove verification for all ${rowCount} model/market row(s) under ${partNo}?`)) return;
    const orig = btn.textContent;
    btn.disabled = true; btn.textContent = "Saving…";
    try {
      await postJSON("api/qsg/set-many", { partNo, modelSuffixes: list, verified, onlyMissing: verified });
      await silentReload();
      refreshOtherPages();
    } catch (e) {
      alert("Failed: " + e.message);
    } finally { btn.disabled = false; btn.textContent = orig; }
  }
  function refreshOtherPages() {
    if (typeof window.loadDashboard === "function") { try { window.loadDashboard(); } catch (_) {} }
    if (typeof window.__prmsVisualizeRefresh === "function") { try { window.__prmsVisualizeRefresh(); } catch (_) {} }
  }
  function downloadPending() {
    const btn = $("#qsgDownloadBtn");
    const orig = btn.innerHTML;
    btn.disabled = true; btn.textContent = "Preparing…";
    try {
      const p = new URLSearchParams({ q: state.q });
      if (state.onlyReleased) p.set("onlyReleased", "1");
      window.location = "api/qsg/pending-export?" + p.toString();
    } finally {
      setTimeout(() => { btn.disabled = false; btn.innerHTML = orig; }, 1200);
    }
  }
  // ---------------- modal ----------------
  function openModal(html) {
    $("#qsgModal").innerHTML = html;
    $("#qsgOv").classList.add("show");
  }
  function closeModal() { $("#qsgOv").classList.remove("show"); }
  function openBulkModal() {
    openModal(`
      <div class="qsg-modal-head">
        <div><h3>Mass Upload</h3>
          <div class="sub">Two ways to verify many rows at once. The recommended flow is
          <b>Download Pending List &rarr; check the drawings &rarr; upload the same file back</b>.</div></div>
        <button class="qsg-x" id="qsgClose1">&times;</button>
      </div>
      <div class="qsg-modal-body">
        <div class="qsg-example">
          <b>Recommended &mdash; upload the checked Excel file</b><br/>
          Download the pending list first, mark the <code>Verified (Y/N)</code> column with
          <code>Y</code> for every row you have confirmed in the drawing, then upload the file here.<br/>
          Rows left blank or marked <code>N</code> are simply <u>skipped</u> &mdash; they never remove an
          existing verification.
        </div>
        <div class="qsg-drop" id="qsgDrop">
          <b>Click to choose an Excel file</b>
          <span>or drag &amp; drop the .xlsx here</span>
          <div class="fname" id="qsgFileName"></div>
        </div>
        <input type="file" id="qsgFile" accept=".xlsx,.xls" style="display:none"/>
        <div class="qsg-or">OR</div>
        <div class="qsg-example">
          <b>Paste two columns from Excel</b> &mdash; <b>Model Name</b> (without the market suffix) and <b>QSG P/N</b>.
          Every pasted line is verified.<br/>
          <code>55QNED79CUA&nbsp;&nbsp;&nbsp;&nbsp;MFL12345678<br/>65QNED80CUA&nbsp;&nbsp;&nbsp;&nbsp;MFL12345678<br/>43LB650BUA&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;MFL87654321</code><br/><br/>
          <b>Wildcard / commonized models:</b> write <code>*</code> in the Model Name column to cover a whole family
          for one P/N, including models that have not appeared yet.<br/>
          <code>43QNED70*&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;MFL12345678</code>
        </div>
        <textarea id="qsgPaste" class="qsg-textarea" placeholder="Paste two columns from Excel here..."></textarea>
        <div id="qsgBulkResult"></div>
      </div>
      <div class="qsg-modal-foot">
        <button class="pic-mini" id="qsgClose2">Close</button>
        <button class="pic-mini" id="qsgDlInModal">&#11015; Download Pending List</button>
        <button class="pic-save" id="qsgBulkGo">Verify pasted rows</button>
      </div>`);
    $("#qsgClose1").addEventListener("click", closeModal);
    $("#qsgClose2").addEventListener("click", closeModal);
    $("#qsgDlInModal").addEventListener("click", downloadPending);
    $("#qsgBulkGo").addEventListener("click", doBulkUpload);
    const drop = $("#qsgDrop"), file = $("#qsgFile");
    drop.addEventListener("click", () => file.click());
    file.addEventListener("change", () => {
      if (file.files && file.files[0]) doExcelUpload(file.files[0]);
    });
    ["dragenter", "dragover"].forEach((ev) =>
      drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("drag"); }));
    ["dragleave", "drop"].forEach((ev) =>
      drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("drag"); }));
    drop.addEventListener("drop", (e) => {
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) doExcelUpload(f);
    });
  }
  function readBase64(file) {
    return new Promise((ok, no) => {
      const fr = new FileReader();
      fr.onload = () => ok(String(fr.result).split(",").pop());
      fr.onerror = () => no(new Error("Could not read the file."));
      fr.readAsDataURL(file);
    });
  }
  async function doExcelUpload(file) {
    const nameEl = $("#qsgFileName");
    const res = $("#qsgBulkResult");
    if (nameEl) nameEl.textContent = file.name;
    if (res) res.innerHTML = `<div class="qsg-res ok">Reading <b>${esc(file.name)}</b>…</div>`;
    try {
      const dataBase64 = await readBase64(file);
      const d = await postJSON("api/qsg/excel-upload", { fileName: file.name, dataBase64 });
      renderBulkResult(d, true);
      await silentReload();
      refreshOtherPages();
    } catch (e) {
      if (res) res.innerHTML = `<div class="qsg-res bad"><b>Failed:</b> ${esc(e.message)}</div>`;
    } finally {
      const f = $("#qsgFile");
      if (f) f.value = "";
    }
  }
  async function doBulkUpload() {
    const text = $("#qsgPaste").value;
    if (!text.trim()) return alert("Nothing pasted yet.");
    const btn = $("#qsgBulkGo");
    btn.disabled = true; btn.textContent = "Processing…";
    try {
      const d = await postJSON("api/qsg/bulk-upload", { text });
      renderBulkResult(d, false);
      await silentReload();
      refreshOtherPages();
    } catch (e) {
      $("#qsgBulkResult").innerHTML = `<div class="qsg-res bad"><b>Failed:</b> ${esc(e.message)}</div>`;
    } finally {
      btn.disabled = false; btn.textContent = "Verify pasted rows";
    }
  }
  function renderBulkResult(d, fromFile) {
    const skipNote = (fromFile && d.skippedLines)
      ? `<div class="qsg-hint" style="margin-top:8px">${nf(d.skippedLines)} row(s) skipped &mdash; the
         <code>Verified (Y/N)</code> column was blank or set to N. Nothing was removed.</div>` : "";
    const okHtml = d.accepted && d.accepted.length
      ? `<div class="qsg-res ok"><b>${nf(d.acceptedLines)} row(s) accepted</b> &rarr; ${nf(d.savedSuffixes)} model suffix verified.
           <ul>${d.accepted.slice(0, 50).map((a) => `<li>${esc(a.modelName)} + ${esc(a.partNo)} &rarr; ${a.pattern ? "registered as <b>pattern</b>" : `${a.matched.length} suffix: ${esc(a.matched.slice(0, 6).join(", "))}${a.matched.length > 6 ? ", …" : ""}`}</li>`).join("")}</ul>
           ${d.accepted.length > 50 ? `<div class="qsg-hint">(showing first 50)</div>` : ""}
           ${skipNote}
         </div>` : (skipNote ? `<div class="qsg-res ok">${skipNote}</div>` : "");
    const badHtml = d.rejected && d.rejected.length
      ? `<div class="qsg-res bad"><b>${nf(d.rejectedLines)} row(s) rejected</b> (not saved):
           <ul>${d.rejected.slice(0, 50).map((r) => `<li>Line ${r.lineNo}: <code>${esc(r.raw)}</code><br/><span>${esc(r.reason)}</span></li>`).join("")}</ul>
           ${d.rejected.length > 50 ? `<div class="qsg-hint">(showing first 50)</div>` : ""}
         </div>` : "";
    $("#qsgBulkResult").innerHTML = (okHtml + badHtml) ||
      `<div class="qsg-res ok">Nothing to verify in this file.</div>`;
  }
  function openAddModal() {
    openModal(`
      <div class="qsg-modal-head">
        <div><h3>Add Model Manually</h3>
          <div class="sub">Use this when a model is <b>not in the production plan yet</b> but the drawing already
          covers it, OR to register a <b>wildcard pattern</b> that covers a whole model family for one P/N
          (existing models AND models that will appear later).</div></div>
        <button class="qsg-x" id="qsgClose1">&times;</button>
      </div>
      <div class="qsg-modal-body">
        <div class="qsg-field"><label>QSG P/N</label><input type="text" id="qsgAddPn" placeholder="e.g. MFL12345678"/></div>
        <div class="qsg-field">
          <label>Model Suffix</label>
          <input type="text" id="qsgAddMs" placeholder="e.g. 55QNED79CUA.AEUFLJP  —  or a pattern like 43QNED70* / *NU8*"/>
          <div class="qsg-hint" style="margin-top:4px">
            Use the <b>full suffix</b> (11 digits + market code) for one exact model, or use <code>*</code> to cover a
            whole family for this P/N (mis. <code>43QNED70*</code> covers every 43QNED70xxx model).
          </div>
        </div>
        <div class="qsg-field"><label>Note (optional)</label><input type="text" id="qsgAddNote" placeholder="e.g. covered by ECO #1234"/></div>
        <div id="qsgAddResult"></div>
      </div>
      <div class="qsg-modal-foot">
        <button class="pic-mini" id="qsgClose2">Close</button>
        <button class="pic-save" id="qsgAddGo">Add &amp; verify</button>
      </div>`);
    $("#qsgClose1").addEventListener("click", closeModal);
    $("#qsgClose2").addEventListener("click", closeModal);
    $("#qsgAddGo").addEventListener("click", async () => {
      const partNo = $("#qsgAddPn").value.trim();
      const modelSuffix = $("#qsgAddMs").value.trim();
      const note = $("#qsgAddNote").value.trim();
      if (!partNo || !modelSuffix) return alert("QSG P/N and Model Suffix are both required.");
      const btn = $("#qsgAddGo");
      btn.disabled = true; btn.textContent = "Saving…";
      try {
        const r = await postJSON("api/qsg/add-manual", { partNo, modelSuffix, note });
        $("#qsgAddResult").innerHTML = r.isPattern
          ? `<div class="qsg-res ok"><b>Saved.</b> Pattern ${esc(modelSuffix)} now auto-verifies every matching model for ${esc(partNo)}.</div>`
          : `<div class="qsg-res ok"><b>Saved.</b> ${esc(modelSuffix)} is now verified for ${esc(partNo)}.</div>`;
        $("#qsgAddMs").value = ""; $("#qsgAddNote").value = "";
        await silentReload();
        refreshOtherPages();
      } catch (e) {
        $("#qsgAddResult").innerHTML = `<div class="qsg-res bad"><b>Failed:</b> ${esc(e.message)}</div>`;
      } finally { btn.disabled = false; btn.textContent = "Add & verify"; }
    });
    $("#qsgAddPn").focus();
  }
  async function doMigrate() {
    const ok = confirm(
      "Mark every QSG model/P/N pair that is CURRENTLY Released as verified?\n\n" +
      "Use this once, at the very beginning, if your team decides the existing data is already correct " +
      "and you only want to correct the exceptions afterwards.\n\n" +
      "Already-verified pairs are left untouched. Nothing is deleted."
    );
    if (!ok) return;
    const btn = $("#qsgMigrateBtn");
    const orig = btn.innerHTML;
    btn.disabled = true; btn.textContent = "Working…";
    try {
      const d = await postJSON("api/qsg/migrate-released", {});
      alert(`Done.\n\nCandidates: ${d.candidates}\nNewly marked: ${d.inserted}\nAlready verified (skipped): ${d.skipped}`);
      await silentReload();
      refreshOtherPages();
    } catch (e) {
      alert("Failed: " + e.message);
    } finally { btn.disabled = false; btn.innerHTML = orig; }
  }
  window.__prmsQsgRefresh = function () { if (state.loadedOnce) silentReload(); };
  window.__qsgTestHooks = { onToggleRow, bumpGroupProgress, load, silentReload, whoAmI, postJSON };
  // ---------------- init ----------------
  document.addEventListener("prms:page-changed", (e) => {
    if (!e.detail || e.detail.page !== "qsg") return;
    if (!state.loadedOnce) {
      state.loadedOnce = true;
      buildShell();
      load();
    } else {
      load({ silent: true });
    }
  });
})();

