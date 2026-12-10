// ============================================================================
//  pic.js — Halaman "Business Mapping" BCPRC.
//
//  Isi utama: 1 dropdown per Change Creator -> B2B HQ / B2C HQ / B2B RC /
//  B2C RC. Ini SATU-SATUNYA sumber kebenaran tab 4 opsi di MP BOM, Dev BOM,
//  dan Dashboard.
//
//  Dua tombol pengelolaan label (tidak bisa tambah/hapus, hanya rename &
//  ubah warna — key asli selalu dari NPDM):
//    - "Teams"       -> kolom HEADER tabel MP BOM/Dev BOM (dari Task Title).
//    - "Departments" -> BARU, kartu "Team Progress" di Dashboard (dari
//                        field Department). Dua hal ini SEPENUHNYA terpisah:
//                        rename Team tidak memengaruhi Department, begitu
//                        juga sebaliknya.
// ============================================================================

(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = (n) => Number(n || 0).toLocaleString("en-US");

  const SCOPES = ["B2B_HQ", "B2C_HQ", "B2B_RC", "B2C_RC"];
  const SCOPE_LABEL = { B2B_HQ: "B2B HQ", B2C_HQ: "B2C HQ", B2B_RC: "B2B RC", B2C_RC: "B2C RC" };

  let rows = [], q = "", filter = "all", loadedOnce = false;
  let sortKey = null, sortDir = 0;

  async function api(url, body, method) {
    const r = await fetch(url, {
      method: method || "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || "Unknown error");
    return j;
  }

  // ---------------- shell ----------------
  function buildShell() {
    const root = $("#picRoot");
    if (!root) return;
    root.innerHTML = `
      <div class="pic-head">
        <div>
          <h2>Business Mapping</h2>
          <div class="sub">Map every NPDM <b>Change Creator</b> (planning team) to one of four categories.
          This is the <b>only</b> thing that decides the B2B HQ / B2C HQ / B2B RC / B2C RC tabs on MP BOM,
          Dev BOM, and the Dashboard. A creator left <b>Unclassified</b> makes all of their models disappear
          from every tab.</div>
        </div>
        <div class="pic-actions-top">
          <button class="btn-ghost" id="btnTeams">&#9881; Teams</button>
          <button class="btn-ghost" id="btnDepartments">&#127970; Departments</button>
          <button class="btn-ghost" id="btnDownloadAll">&#11015; Download All</button>
          <button class="btn-ghost" id="btnDownloadFiltered">&#11015; Download Filtered</button>
          <button class="btn-ghost" id="btnUpload">&#11014; Upload Excel</button>
          <input type="file" id="mapFile" accept=".xlsx,.xls" style="display:none"/>
        </div>
      </div>

      <div class="card">
        <div class="pic-tools">
          <div class="search-wrap">
            <input id="mapSearch" type="text" placeholder="Search creator name or id..." />
            <button id="mapSearchClr" title="Clear">×</button>
          </div>
          <div class="seg seg-light" id="mapFilter">
            <button data-v="all" class="on">All</button>
            <button data-v="unset">Unclassified</button>
            <button data-v="B2B_HQ">B2B HQ</button>
            <button data-v="B2C_HQ">B2C HQ</button>
            <button data-v="B2B_RC">B2B RC</button>
            <button data-v="B2C_RC">B2C RC</button>
          </div>
          <span class="spacer"></span>
          <span class="pic-status" id="mapCount"></span>
        </div>

        <div class="bulk-bar hidden" id="bulkBar">
          <b id="bulkCount">0 selected</b>
          <select class="pic-select" id="bulkScope" style="width:auto;min-width:160px">
            ${SCOPES.map((s) => `<option value="${s}">${SCOPE_LABEL[s]}</option>`).join("")}
          </select>
          <button class="btn-primary" id="bulkApply">Apply to selected</button>
          <button class="btn-ghost" id="bulkClear">Clear selection</button>
        </div>

        <div class="pic-body">
          <table class="pic-table">
            <thead>
              <tr>
                <th style="width:38px"><input type="checkbox" class="chk" id="chkAll"/></th>
                <th class="pic-th" data-sort="creator_name" style="cursor:pointer">Change Creator <span class="sortArrow" data-arrow="creator_name"></span></th>
                <th class="pic-th" data-sort="creator_id" style="width:200px;cursor:pointer">Creator ID <span class="sortArrow" data-arrow="creator_id"></span></th>
                <th class="pic-th" data-sort="hits" style="width:110px;cursor:pointer">Records <span class="sortArrow" data-arrow="hits"></span></th>
                <th style="width:180px">Scope</th>
                <th style="width:70px">Reset</th>
              </tr>
            </thead>
            <tbody id="mapBody"><tr><td colspan="6" class="loading">Loading…</td></tr></tbody>
          </table>
        </div>

        <div class="pic-foot">
          <div class="pic-status" id="mapFoot"></div>
        </div>
      </div>`;

    let t;
    $("#mapSearch").addEventListener("input", (e) => {
      clearTimeout(t); const v = e.target.value.trim();
      t = setTimeout(() => { q = v; renderRows(); }, 250);
    });
    $("#mapSearchClr").addEventListener("click", () => { $("#mapSearch").value = ""; q = ""; renderRows(); });

    root.querySelectorAll("#mapFilter button").forEach((b) => b.addEventListener("click", () => {
      root.querySelectorAll("#mapFilter button").forEach((x) => x.classList.toggle("on", x === b));
      filter = b.dataset.v; renderRows();
    }));

    $("#btnTeams").addEventListener("click", () => openLabelModal({
      title: "Teams",
      hint: `Teams are discovered automatically from each model's NPDM Lifecycle <b>Task Title</b> (used as the
        HEADER columns on MP BOM &amp; Dev BOM). They cannot be added or removed here. You can only <b>rename the
        display label</b> and <b>change the colour</b>; the original NPDM value is kept internally so future
        syncs keep matching correctly.`,
      listUrl: "api/teams", listKey: "teams",
      relabelUrl: "api/teams/relabel",
    }));
    $("#btnDepartments").addEventListener("click", () => openLabelModal({
      title: "Departments",
      hint: `Departments are discovered automatically from each model's NPDM Lifecycle <b>Department</b> field —
        used ONLY to group the "Team Progress" cards on the <b>Dashboard</b>. Completely separate from Teams
        above (header columns are unaffected). You can only <b>rename the display label</b> and <b>change the
        colour</b>; the original NPDM value is kept internally.`,
      listUrl: "api/departments", listKey: "departments",
      relabelUrl: "api/departments/relabel",
    }));

    $("#chkAll").addEventListener("change", (e) => {
      document.querySelectorAll("#mapBody .row-chk").forEach((c) => (c.checked = e.target.checked));
      refreshBulk();
    });
    $("#bulkApply").addEventListener("click", applyBulk);
    $("#bulkClear").addEventListener("click", () => {
      document.querySelectorAll("#mapBody .row-chk").forEach((c) => (c.checked = false));
      $("#chkAll").checked = false; refreshBulk();
    });

    root.querySelectorAll(".pic-th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const k = th.dataset.sort;
        if (sortKey !== k) { sortKey = k; sortDir = 1; }
        else if (sortDir === 1) sortDir = -1;
        else { sortKey = null; sortDir = 0; }
        updateSortArrows();
        renderRows();
      });
    });

    $("#btnDownloadAll").addEventListener("click", () => downloadExcel([]));
    $("#btnDownloadFiltered").addEventListener("click", () => downloadExcel(visibleRows().map((r) => r.creator_id)));
    $("#btnUpload").addEventListener("click", () => $("#mapFile").click());
    $("#mapFile").addEventListener("change", () => {
      const f = $("#mapFile").files[0];
      if (f) uploadExcel(f);
      $("#mapFile").value = "";
    });
  }

  function updateSortArrows() {
    document.querySelectorAll(".sortArrow").forEach((el) => {
      el.textContent = el.dataset.arrow === sortKey ? (sortDir === 1 ? "▲" : "▼") : "⇅";
    });
  }

  // ---------------- data ----------------
  async function loadAll() {
    try {
      const d = await fetch("api/creator-scope").then((r) => r.json());
      if (!d.ok) throw new Error(d.error);
      rows = d.rows || [];
      renderRows();
    } catch (e) {
      $("#mapBody").innerHTML = `<tr><td colspan="6" class="loading">Failed to load: ${esc(e.message)}</td></tr>`;
    }
  }

  function visibleRows() {
    const ql = q.toLowerCase();
    let list = rows.filter((r) => {
      if (filter === "unset" && r.scope_value) return false;
      if (filter !== "all" && filter !== "unset" && r.scope_value !== filter) return false;
      if (ql && ![r.creator_name, r.creator_id].some((x) => String(x || "").toLowerCase().includes(ql))) return false;
      return true;
    });
    if (sortKey) {
      list = list.slice().sort((a, b) => {
        let av = a[sortKey], bv = b[sortKey];
        av = av == null ? "" : av; bv = bv == null ? "" : bv;
        if (typeof av === "number" && typeof bv === "number") return (av - bv) * sortDir;
        const as = String(av).toLowerCase(), bs = String(bv).toLowerCase();
        if (as === bs) return 0;
        if (as === "") return 1;
        if (bs === "") return -1;
        return as < bs ? -sortDir : sortDir;
      });
    }
    return list;
  }

  function renderRows() {
    const list = visibleRows();
    const body = $("#mapBody");
    if (!body) return;

    body.innerHTML = list.length ? list.map((r) => `
      <tr data-cid="${esc(r.creator_id)}" class="${r.scope_value ? "" : "unassigned"}">
        <td><input type="checkbox" class="chk row-chk" data-id="${esc(r.creator_id)}"/></td>
        <td><b>${esc(r.creator_name || r.creator_id)}</b></td>
        <td style="color:var(--text-mute)">${esc(r.creator_id)}</td>
        <td>${nf(r.hits)}</td>
        <td>
          <select class="pic-select row-scope" data-cid="${esc(r.creator_id)}" data-name="${esc(r.creator_name || "")}">
            <option value="" ${!r.scope_value ? "selected" : ""}>— not set —</option>
            ${SCOPES.map((s) => `<option value="${s}" ${r.scope_value === s ? "selected" : ""}>${SCOPE_LABEL[s]}</option>`).join("")}
          </select>
        </td>
        <td>${r.map_id ? `<button class="pic-del row-del" data-id="${r.map_id}" title="Reset to Unclassified">&times;</button>` : `<span class="empty-cell">—</span>`}</td>
      </tr>`).join("") : `<tr><td colspan="6" class="loading">No creator matches this filter.</td></tr>`;

    body.querySelectorAll(".row-chk").forEach((c) => c.addEventListener("change", refreshBulk));

    body.querySelectorAll(".row-scope").forEach((sel) => sel.addEventListener("change", async () => {
      const cid = sel.dataset.cid, name = sel.dataset.name, val = sel.value;
      sel.disabled = true;
      try {
        if (!val) {
          const row = rows.find((r) => String(r.creator_id) === String(cid));
          if (row && row.map_id) await api("api/creator-scope/" + row.map_id, null, "DELETE");
        } else {
          await api("api/creator-scope/save", { creator_id: cid, creator_name: name, scope_value: val });
        }
        await loadAll();
        if (window.__bcprcDashboardRefresh) try { window.__bcprcDashboardRefresh(); } catch (_) {}
      } catch (e) {
        alert("Failed: " + e.message);
        sel.disabled = false;
      }
    }));

    body.querySelectorAll(".row-del").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("Reset this creator to Unclassified?\n\nTheir models will disappear from every tab until mapped again.")) return;
      try {
        await api("api/creator-scope/" + b.dataset.id, null, "DELETE");
        await loadAll();
        if (window.__bcprcDashboardRefresh) try { window.__bcprcDashboardRefresh(); } catch (_) {}
      } catch (e) { alert("Failed: " + e.message); }
    }));

    refreshFoot();
    refreshBulk();
  }

  function refreshFoot() {
    const total = rows.length;
    const unset = rows.filter((r) => !r.scope_value).length;
    const shown = visibleRows().length;
    $("#mapCount").innerHTML = `${nf(shown)} / ${nf(total)} creator`;
    $("#mapFoot").innerHTML = `<b>${nf(total)}</b> creator total` +
      (unset ? ` · <span style="color:var(--warn)"><b>${nf(unset)}</b> Unclassified — hidden from every tab</span>` : ` · <span style="color:var(--ok)">All mapped</span>`);
  }

  function refreshBulk() {
    const sel = [...document.querySelectorAll("#mapBody .row-chk")].filter((c) => c.checked);
    const bar = $("#bulkBar");
    if (!bar) return;
    bar.classList.toggle("hidden", sel.length === 0);
    $("#bulkCount").textContent = `${sel.length} selected`;
  }

  async function applyBulk() {
    const ids = [...document.querySelectorAll("#mapBody .row-chk")].filter((c) => c.checked).map((c) => c.dataset.id);
    if (!ids.length) return;
    const val = $("#bulkScope").value;
    const list = ids.map((id) => {
      const row = rows.find((r) => String(r.creator_id) === String(id));
      return { creator_id: id, creator_name: row ? row.creator_name : "" };
    });
    const b = $("#bulkApply"); b.disabled = true; b.textContent = "Applying…";
    try {
      const r = await api("api/creator-scope/bulk", { rows: list, scope_value: val });
      await loadAll();
      if (window.__bcprcDashboardRefresh) try { window.__bcprcDashboardRefresh(); } catch (_) {}
      alert(`${r.updated} creator updated to ${SCOPE_LABEL[val]}.`);
    } catch (e) { alert("Failed: " + e.message); }
    finally { b.disabled = false; b.textContent = "Apply to selected"; }
  }

  // ---------------- download / upload excel ----------------
  async function downloadExcel(creatorIds) {
    try {
      const res = await fetch("api/creator-scope/export", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ creatorIds: creatorIds || [] }),
      });
      if (!res.ok) throw new Error(await res.text());
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const m = cd.match(/filename="?([^"]+)"?/);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = m ? m[1] : "BCPRC_Business_Mapping.xlsx";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { alert("Gagal download: " + e.message); }
  }
  function readBase64(file) {
    return new Promise((ok, no) => {
      const fr = new FileReader();
      fr.onload = () => ok(String(fr.result).split(",").pop());
      fr.onerror = () => no(new Error("Gagal membaca file."));
      fr.readAsDataURL(file);
    });
  }
  async function uploadExcel(file) {
    try {
      const dataBase64 = await readBase64(file);
      const j = await api("api/creator-scope/import/preview", { fileName: file.name, dataBase64 });
      showImportPreview(file.name, j);
    } catch (e) { alert("Upload gagal: " + e.message); }
  }
  function showImportPreview(fileName, p) {
    const s = p.summary;
    const list = p.rows.filter((r) => r.status !== "same");
    const rowsHtml = list.length ? list.map((r) => {
      const detail = r.status === "invalid"
        ? `<span style="color:var(--bad)">${esc(r.errors.join("; "))}</span>`
        : r.changes.map((c) => `${esc(c.label)}: <i>${esc(c.from || "(kosong)")}</i> → <b>${esc(c.to || "(kosong)")}</b>`).join("<br/>");
      const color = r.status === "create" ? "var(--ok)" : r.status === "update" ? "var(--warn)" : "var(--text-mute)";
      return `<tr>
        <td>${r.rowNo}</td><td>${esc(r.creatorName)}</td><td>${esc(r.creatorId)}</td>
        <td style="color:${color};font-weight:700">${r.status.toUpperCase()}</td>
        <td style="white-space:normal">${detail}</td></tr>`;
    }).join("") : `<tr><td colspan="5" class="loading">Tidak ada perubahan pada file ini.</td></tr>`;

    window.__bcprcOpenDlg(`
      <div class="dlg-title">Preview Import — ${esc(fileName)}</div>
      <div class="dlg-sub">
        Total ${s.total} baris · <b style="color:var(--ok)">${s.create} baru</b> ·
        <b style="color:var(--warn)">${s.update} update</b> ·
        ${s.same} tidak berubah · <b style="color:var(--bad)">${s.invalid} invalid</b>
      </div>
      <div style="max-height:48vh;overflow:auto;border:1px solid var(--line);border-radius:8px">
        <table class="pic-table" style="table-layout:auto">
          <thead><tr><th>Row</th><th>Change Creator</th><th>Creator ID</th><th>Status</th><th>Perubahan</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${s.invalid ? `<div class="res-box bad" style="margin-top:10px">Baris invalid tidak akan disimpan. Perbaiki file lalu upload ulang.</div>` : ""}
      <div style="display:flex;justify-content:flex-end;gap:9px;margin-top:14px">
        <button class="btn-ghost" id="impCancel">Cancel</button>
        <button class="btn-primary" id="impConfirm" ${s.create + s.update ? "" : "disabled"}>
          Confirm Import (${s.create + s.update})
        </button>
      </div>`, true);

    $("#impCancel").addEventListener("click", window.__bcprcCloseDlg);
    $("#impConfirm").addEventListener("click", async () => {
      const btn = $("#impConfirm");
      btn.disabled = true; btn.textContent = "Menyimpan…";
      try {
        const toCommit = p.rows.filter((r) => r.status === "create" || r.status === "update");
        const r = await api("api/creator-scope/import/commit", { rows: toCommit });
        window.__bcprcCloseDlg();
        alert(`Import selesai.\nInserted: ${r.inserted}\nUpdated: ${r.updated}\nCleared: ${r.cleared || 0}\nFailed: ${r.failed}`);
        await loadAll();
        if (window.__bcprcDashboardRefresh) try { window.__bcprcDashboardRefresh(); } catch (_) {}
      } catch (e) {
        alert("Gagal menyimpan: " + e.message);
        btn.disabled = false; btn.textContent = "Confirm Import";
      }
    });
  }

  // ---------------- LABEL MODAL — dipakai bersama Teams & Departments -------
  //  Keduanya (Task Title & Department) punya bentuk data & aksi yang sama
  //  persis: {key,label,color}, rename-only. Cukup satu fungsi generik.
  async function openLabelModal(cfg) {
    window.__bcprcOpenDlg(`
      <div class="dlg-title">${esc(cfg.title)}</div>
      <div class="dlg-sub">${cfg.hint}<br/>New entries appear here automatically the first time they are found during Data Sync / Update Sync.</div>
      <div id="lblBody"><div class="loading">Loading…</div></div>`, true);
    await renderLabelModal(cfg);
  }

  async function renderLabelModal(cfg) {
    const d = await fetch(cfg.listUrl).then((r) => r.json());
    const items = d[cfg.listKey] || [];
    $("#lblBody").innerHTML = items.length ? `
      <div class="tm-list">${items.map((t) => `
        <div class="tm-item">
          <span class="tm-swatch" style="background:${esc(t.color)}"></span>
          <span style="flex:1">
            <input class="pic-in lbl-label" data-key="${esc(t.key)}" value="${esc(t.label)}" style="width:100%"/>
            <div class="tm-meta" style="margin-top:2px">NPDM key: <code>${esc(t.key)}</code></div>
          </span>
          <input type="color" value="${esc(t.color)}" data-lcolor="${esc(t.key)}" title="Change colour" style="width:34px;height:30px;border:none;background:none;cursor:pointer"/>
          <button class="btn-primary lbl-save" data-key="${esc(t.key)}" style="padding:6px 12px">Save</button>
        </div>`).join("")}</div>
    ` : `<div class="res-box">Nothing discovered yet. Run Data Sync first — entries appear here automatically once models are scanned.</div>`;

    $("#lblBody").querySelectorAll(".lbl-save").forEach((btn) => btn.addEventListener("click", async () => {
      const key = btn.dataset.key;
      const label = $(`.lbl-label[data-key="${CSS.escape(key)}"]`).value.trim();
      const color = $(`[data-lcolor="${CSS.escape(key)}"]`).value;
      btn.disabled = true; btn.textContent = "Saving…";
      try {
        await api(cfg.relabelUrl, { key, label, color });
        if (window.__bcprcReloadTeams) try { window.__bcprcReloadTeams(); } catch (_) {}
        if (window.__bcprcDashboardRefresh) try { window.__bcprcDashboardRefresh(); } catch (_) {}
        btn.textContent = "Saved";
        setTimeout(() => { btn.textContent = "Save"; btn.disabled = false; }, 900);
      } catch (e) {
        alert("Failed: " + e.message);
        btn.disabled = false; btn.textContent = "Save";
      }
    }));
  }

  // ---------------- init ----------------
  document.addEventListener("bcprc:page-changed", (e) => {
    if (!e.detail || e.detail.page !== "pic") return;
    if (!loadedOnce) { loadedOnce = true; buildShell(); }
    loadAll();
  });
})();
