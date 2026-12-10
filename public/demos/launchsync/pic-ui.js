// ============================================================================
//  pic-ui.js — Halaman "PIC" (halaman tersendiri di sidebar).
//   - Tab 1: Label & Manual  (by KODE SUFFIX; kolom Code READONLY)
//   - Tab 2: Box             (by MODEL TYPE; deteksi model type otomatis)
//   - Header tiap kolom: SORT (klik label) + FILTER (ikon corong, popover).
//
//  ======================= PERUBAHAN v2 (2026-09) ============================
//   KOLOM BARU di tab Box: "Classification" (dropdown B2C / B2B / kosong).
//     - B2C  -> model dengan type ini DITAMPILKAN & DIHITUNG di NPRMS.
//     - B2B  -> DISEMBUNYIKAN TOTAL dari NPRMS (Box, Label, Manual).
//     - ""   -> belum diklasifikasi -> DISEMBUNYIKAN dulu (safe default).
//   Baris yang belum diklasifikasi diberi highlight kuning + ikon peringatan
//   pada badge status di bawah, supaya mudah terlihat mana yang masih perlu
//   ditentukan.
//
//   Tombol "Deteksi Model" sekarang mendeteksi MODEL TYPE baru berdasarkan
//   pola generik baru (mis. NU, QNED, MRGB, LX, LB, UJ, OLED, MTV, ART).
//  ===========================================================================
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const IC_FUNNEL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 5h18l-7 8v5l-4 2v-7z"/></svg>`;
  const CLASS_OPTIONS = ["", "B2C", "B2B"];

  const TABS = {
    suffix: {
      key: "suffix", title: "Label & Manual", idKey: "code",
      api: "api/pic", saveApi: "api/pic/save", delApi: "api/pic/delete", unknownApi: "api/pic/unknown",
      detectLabel: "&#9888; Deteksi Suffix Baru",
      cols: [
        { key: "code", label: "Code", ro: true, cls: "code" },
        { key: "region", label: "Region" },
        { key: "buyer", label: "Buyer" },
        { key: "desk_market", label: "Desk Market" },
        { key: "label_pic", label: "Label PIC", cls: "pic-lab" },
        { key: "manual_pic", label: "Manual PIC", cls: "pic-man" },
      ],
      newRow: () => ({ code: "", region: "", buyer: "", desk_market: "", label_pic: "", manual_pic: "", _new: true }),
      mapUnknown: (d) => (d.codes || []).map((code) => ({ code, region: "", buyer: "", desk_market: "", label_pic: "", manual_pic: "", _new: true })),
      cleanRow: (r) => ({ code: (r.code || "").toUpperCase(), region: r.region || "", buyer: r.buyer || "", desk_market: r.desk_market || "", label_pic: r.label_pic || "", manual_pic: r.manual_pic || "" }),
      rows: [], sortBy: "code", sortDir: "asc", filters: {}, deleted: new Set(),
    },
    box: {
      key: "box", title: "Box", idKey: "model_type",
      api: "api/pic/box", saveApi: "api/pic/box/save", delApi: "api/pic/box/delete", unknownApi: "api/pic/box/unknown",
      detectLabel: "&#9888; Deteksi Model Type Baru",
      cols: [
        { key: "model_type", label: "Model Type", roIfExisting: true, cls: "code" },
        { key: "box_pic", label: "Box PIC", cls: "pic-lab" },
        { key: "classification", label: "Classification", type: "select", options: CLASS_OPTIONS, cls: "cls" },
      ],
      newRow: () => ({ model_type: "", box_pic: "", classification: "", _new: true }),
      mapUnknown: (d) => (d.types || []).map((t) => ({ model_type: t, box_pic: "", classification: "", _new: true })),
      cleanRow: (r) => ({ model_type: (r.model_type || "").trim(), box_pic: r.box_pic || "", classification: (r.classification || "").trim().toUpperCase() }),
      rows: [], sortBy: "model_type", sortDir: "asc", filters: {}, deleted: new Set(),
    },
  };
  const SUB = {
    suffix: `Kode suffix = 2 huruf mulai karakter ke-2 setelah titik. Contoh: <b>43QNED75CUA.<u>A</u>US&hellip;</b> &rarr; kode <b>US</b>. Kolom <b>Code</b> tidak bisa diubah.`,
    box: `Box PIC berdasarkan <b>model type</b> (huruf di antara angka, mis. 55<b>NU</b>850 &rarr; <b>NU</b>, 55<b>QNED</b>79 &rarr; <b>QNED</b>). ` +
         `Kolom <b>Classification</b>: <b>B2C</b> = ditampilkan &amp; dihitung di NPRMS; <b>B2B</b> = disembunyikan total; ` +
         `<b>kosong</b> = belum diklasifikasi, <u>juga disembunyikan</u> sampai diisi.`,
  };

  let active = "suffix";
  function T() { return TABS[active]; }

  let built = false;
  let thead, tbody, statusEl, saveBtn, searchEl, detectBtn, popEl;

  function buildPage() {
    const root = document.querySelector("#page-pic .container");
    if (!root) return;
    root.innerHTML = `
      <div class="pic-page-head">
        <div>
          <h2>PIC Settings</h2>
          <div class="sub" id="picSub"></div>
        </div>
      </div>
      <div class="pic-tabs">
        <button class="pic-tab active" data-tab="suffix">Label &amp; Manual</button>
        <button class="pic-tab" data-tab="box">Box</button>
      </div>
      <div class="pic-card">
        <div class="pic-tools">
          <input type="text" class="search" id="picSearch" placeholder="Cari di semua kolom..." />
          <span class="spacer"></span>
          <button class="pic-mini warn" id="picDetect"></button>
          <button class="pic-mini" id="picAdd">+ Tambah Baris</button>
        </div>
        <div class="pic-body">
          <table class="pic-table">
            <thead id="picThead"></thead>
            <tbody id="picTbody"></tbody>
          </table>
          <div class="pic-empty" id="picEmpty" style="display:none">Tidak ada data.</div>
        </div>
        <div class="pic-foot">
          <div class="pic-status" id="picStatus">Memuat&hellip;</div>
          <div class="pic-actions">
            <button class="pic-save" id="picSave" disabled>Simpan Perubahan</button>
          </div>
        </div>
      </div>`;
    thead = $("#picThead"); tbody = $("#picTbody"); statusEl = $("#picStatus");
    saveBtn = $("#picSave"); searchEl = $("#picSearch"); detectBtn = $("#picDetect");
    popEl = document.createElement("div"); popEl.className = "pic-pop"; document.body.appendChild(popEl);
    document.addEventListener("click", (e) => { if (popEl.classList.contains("show") && !popEl.contains(e.target) && !e.target.closest(".th-f")) closePop(); });
    $("#picAdd").addEventListener("click", addRow);
    detectBtn.addEventListener("click", detectUnknown);
    saveBtn.addEventListener("click", saveAll);
    searchEl.addEventListener("input", render);
    root.querySelectorAll(".pic-tab").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
    built = true;
  }

  function switchTab(key) {
    if (!TABS[key]) return;
    active = key;
    document.querySelectorAll("#page-pic .pic-tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === key));
    $("#picSub").innerHTML = SUB[key];
    detectBtn.innerHTML = T().detectLabel;
    searchEl.value = "";
    buildHeader();
    render();
  }

  async function loadTab(key) {
    const t = TABS[key];
    t.deleted.clear();
    try {
      const rows = await fetch(t.api).then((r) => r.json());
      t.rows = (Array.isArray(rows) ? rows : []).map((r) => ({ ...r }));
    } catch (e) {
      t.rows = [];
    }
  }
  async function reloadAll() {
    if (statusEl) statusEl.textContent = "Memuat…";
    if (saveBtn) saveBtn.disabled = true;
    await Promise.all([loadTab("suffix"), loadTab("box")]);
  }

  function buildHeader() {
    const t = T();
    const tr = document.createElement("tr");
    t.cols.forEach((col) => {
      const th = document.createElement("th");
      const sorted = t.sortBy === col.key;
      const glyph = sorted ? (t.sortDir === "asc" ? "\u25B2" : "\u25BC") : "\u2195";
      const fon = t.filters[col.key] ? "on" : "";
      th.innerHTML = `<span class="th-in"><span class="th-lab">${col.label}</span>` +
        `<span class="th-sort ${sorted ? "on" : ""}">${glyph}</span>` +
        `<span class="th-f ${fon}">${IC_FUNNEL}</span></span>`;
      th.querySelector(".th-lab").addEventListener("click", () => toggleSort(col.key));
      th.querySelector(".th-sort").addEventListener("click", (e) => { e.stopPropagation(); toggleSort(col.key); });
      th.querySelector(".th-f").addEventListener("click", (e) => { e.stopPropagation(); openFilterPop(e.currentTarget, col); });
      tr.appendChild(th);
    });
    tr.appendChild(document.createElement("th")); // kolom hapus
    thead.innerHTML = ""; thead.appendChild(tr);
  }
  function toggleSort(key) {
    const t = T();
    if (t.sortBy === key) t.sortDir = t.sortDir === "asc" ? "desc" : "asc";
    else { t.sortBy = key; t.sortDir = "asc"; }
    buildHeader(); render();
  }
  function openFilterPop(iconEl, col) {
    const t = T();
    const cur = t.filters[col.key] || "";
    popEl.innerHTML = `<input type="text" id="pfIn" placeholder="Filter ${col.label}..." value="${escAttr(cur)}"/>
      <div class="pf"><button class="pclr" id="pfClr">Clear</button><button class="pok" id="pfOk">Tutup</button></div>`;
    popEl.classList.add("show");
    const r = iconEl.getBoundingClientRect();
    popEl.style.visibility = "hidden";
    requestAnimationFrame(() => {
      let left = r.left + window.scrollX; const pw = popEl.offsetWidth;
      if (left + pw > window.scrollX + window.innerWidth - 10) left = window.scrollX + window.innerWidth - pw - 10;
      popEl.style.left = Math.max(8, left) + "px"; popEl.style.top = (r.bottom + window.scrollY + 6) + "px";
      popEl.style.visibility = "visible";
    });
    const inp = $("#pfIn"); inp.focus();
    inp.addEventListener("input", () => { t.filters[col.key] = inp.value.trim(); buildHeader(); render(true); setTimeout(() => $("#pfIn") && $("#pfIn").focus(), 0); });
    $("#pfClr").addEventListener("click", () => { delete t.filters[col.key]; buildHeader(); closePop(); render(); });
    $("#pfOk").addEventListener("click", closePop);
  }
  function closePop() { if (popEl) popEl.classList.remove("show"); }

  function passFilters(t, row) {
    const gq = searchEl.value.trim().toLowerCase();
    if (gq) {
      const all = t.cols.map((c) => String(row[c.key] || "").toLowerCase()).join(" ");
      if (!all.includes(gq)) return false;
    }
    for (const [k, v] of Object.entries(t.filters)) {
      if (!v) continue;
      if (!String(row[k] || "").toLowerCase().includes(String(v).toLowerCase())) return false;
    }
    return true;
  }
  function sortRows(t, rows) {
    if (!t.sortBy) return rows;
    const d = t.sortDir === "desc" ? -1 : 1;
    return [...rows].sort((a, b) => String(a[t.sortBy] || "").localeCompare(String(b[t.sortBy] || ""), undefined, { numeric: true }) * d);
  }
  function render() {
    const t = T();
    let rows = t.rows.filter((r) => passFilters(t, r));
    rows = sortRows(t, rows);
    tbody.innerHTML = "";
    if (!rows.length) { $("#picEmpty").style.display = "block"; }
    else { $("#picEmpty").style.display = "none"; rows.forEach((r) => tbody.appendChild(rowEl(t, r))); }
    refreshStatus();
  }
  // v2: mendukung kolom bertipe "select" (Classification) + highlight baris
  // yang belum diklasifikasi.
  function rowEl(t, row) {
    const tr = document.createElement("tr");
    if (row._new) tr.classList.add("newrow");
    if (row._dirty) tr.classList.add("dirty");
    const markUnclassified = () => {
      if (t.key !== "box") return;
      const c = String(row.classification || "").trim().toUpperCase();
      tr.classList.toggle("unclassified", !c);
    };
    t.cols.forEach((col) => {
      const td = document.createElement("td");
      if (col.type === "select") {
        const sel = document.createElement("select");
        sel.className = "pic-in pic-sel " + (col.cls || "");
        col.options.forEach((opt) => {
          const o = document.createElement("option");
          o.value = opt;
          o.textContent = opt === "" ? "— belum diklasifikasi —" : opt;
          sel.appendChild(o);
        });
        sel.value = String(row[col.key] || "").trim().toUpperCase();
        sel.addEventListener("change", () => {
          row[col.key] = sel.value;
          row._dirty = true; tr.classList.add("dirty"); markUnclassified(); refreshStatus();
        });
        td.appendChild(sel);
      } else {
        const ro = col.ro || (col.roIfExisting && !row._new);
        const inp = document.createElement("input");
        inp.className = "pic-in " + (col.cls || "") + (ro ? " ro" : "");
        inp.value = row[col.key] == null ? "" : row[col.key];
        if (ro) inp.readOnly = true;
        inp.addEventListener("input", () => {
          row[col.key] = (col.cls && col.cls.indexOf("code") >= 0) ? inp.value.toUpperCase() : inp.value;
          row._dirty = true; tr.classList.add("dirty"); refreshStatus();
        });
        td.appendChild(inp);
      }
      tr.appendChild(td);
    });
    const tdd = document.createElement("td"); tdd.style.textAlign = "center";
    const del = document.createElement("button"); del.className = "pic-del"; del.title = "Hapus"; del.innerHTML = "&times;";
    del.addEventListener("click", () => deleteRow(t, row, tr));
    tdd.appendChild(del); tr.appendChild(tdd);
    markUnclassified();
    return tr;
  }
  function deleteRow(t, row, tr) {
    const id = String(row[t.idKey] || "").trim();
    if (id && !row._new) t.deleted.add(t.key === "suffix" ? id.toUpperCase() : id);
    const i = t.rows.indexOf(row); if (i >= 0) t.rows.splice(i, 1);
    tr.remove(); refreshStatus();
    if (!tbody.querySelector("tr")) $("#picEmpty").style.display = "block";
  }
  function addRow() {
    const t = T(); const row = t.newRow();
    t.rows.unshift(row); row._dirty = true;
    $("#picEmpty").style.display = "none";
    render();
    const first = tbody.querySelector("tr .pic-in:not(.ro)"); if (first) first.focus();
  }
  async function detectUnknown() {
    const t = T(); const btn = detectBtn; btn.disabled = true; const old = btn.innerHTML; btn.textContent = "Mendeteksi…";
    try {
      const d = await fetch(t.unknownApi).then((r) => r.json());
      const newRows = t.mapUnknown(d);
      if (!newRows.length) { alert("Semua sudah terdaftar. ✅"); return; }
      newRows.forEach((r) => { r._dirty = true; t.rows.unshift(r); });
      render();
      const ids = newRows.map((r) => r[t.idKey]).join(", ");
      const extra = t.key === "box"
        ? "\n\nJangan lupa isi PIC DAN Classification (B2C/B2B).\nSelama Classification masih kosong, model type ini TIDAK akan tampil di NPRMS."
        : "\n\nLengkapi PIC-nya lalu Simpan.";
      alert(`${newRows.length} baru ditemukan & ditambahkan di atas:\n${ids}${extra}`);
    } catch (e) { alert("Gagal deteksi: " + e.message); }
    finally { btn.disabled = false; btn.innerHTML = old; }
  }
  function dirtyTotal() { return TABS.suffix.rows.filter((r) => r._dirty).length + TABS.box.rows.filter((r) => r._dirty).length + TABS.suffix.deleted.size + TABS.box.deleted.size; }
  function refreshStatus() {
    const t = T();
    const shown = tbody.querySelectorAll("tr").length;
    const total = t.rows.length;
    const dch = dirtyTotal();
    let extra = "";
    if (t.key === "box") {
      const unclassified = t.rows.filter((r) => !String(r.classification || "").trim()).length;
      const b2b = t.rows.filter((r) => String(r.classification || "").trim().toUpperCase() === "B2B").length;
      extra = ` &middot; <span style="color:#a56d00">${unclassified} belum diklasifikasi</span> &middot; ${b2b} B2B (disembunyikan)`;
    }
    statusEl.innerHTML = `Tab <b>${t.title}</b>: ${shown}/${total} baris` + extra + (dch ? ` &middot; ${dch} perubahan (semua tab)` : "");
    saveBtn.disabled = !dch;
  }
  async function saveAll() {
    for (const key of ["suffix", "box"]) {
      const t = TABS[key]; const ids = new Set();
      for (const r of t.rows) {
        const id = String(r[t.idKey] || "").trim();
        if (key === "suffix") {
          if (!id) { alert("Ada baris Label/Manual tanpa Code."); switchTab("suffix"); return; }
          if (id.length !== 2) { alert(`Code "${id}" harus tepat 2 huruf.`); switchTab("suffix"); return; }
        } else {
          if (!id) { alert("Ada baris Box tanpa Model Type."); switchTab("box"); return; }
        }
        const idU = id.toUpperCase();
        if (ids.has(idU)) { alert(`"${id}" duplikat pada tab ${t.title}.`); switchTab(key); return; }
        ids.add(idU);
      }
    }
    saveBtn.disabled = true; saveBtn.textContent = "Menyimpan…";
    try {
      for (const key of ["suffix", "box"]) {
        const t = TABS[key];
        const dirtyRows = t.rows.filter((r) => r._dirty).map(t.cleanRow);
        if (dirtyRows.length) await postJSON(t.saveApi, { rows: dirtyRows });
        for (const id of t.deleted) await postJSON(t.delApi, key === "suffix" ? { code: id } : { model_type: id });
      }
      saveBtn.textContent = "Tersimpan ✓";
      if (typeof window.loadDashboard === "function") { try { window.loadDashboard(); } catch (_) {} }
      setTimeout(async () => { await reloadAll(); switchTab(active); saveBtn.textContent = "Simpan Perubahan"; }, 700);
    } catch (e) { alert("Gagal menyimpan: " + e.message); saveBtn.disabled = false; saveBtn.textContent = "Simpan Perubahan"; }
  }
  function escAttr(v) { return String(v == null ? "" : v).replace(/"/g, "&quot;"); }
  async function postJSON(url, body) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json(); if (!j.ok) throw new Error(j.error || "unknown"); return j;
  }

  async function initPage() {
    if (!built) buildPage();
    switchTab(active);
    await reloadAll();
    switchTab(active);
  }

  let loadedOnce = false;
  document.addEventListener("prms:page-changed", (e) => {
    if (e.detail && e.detail.page === "pic" && !loadedOnce) {
      loadedOnce = true;
      initPage();
    }
  });
})();

