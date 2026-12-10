/* ==========================================================================
 *  pic-table.js — Menu PIC BCPRC
 *    - Sort per header (klik judul kolom: asc -> desc -> off)
 *    - Filter per header (teks / dropdown)
 *    - Clear All Filters
 *    - Download Excel (All / Filtered)
 *    - Upload Excel + preview perubahan sebelum disimpan
 *
 *  Pemakaian di halaman PIC:
 *      <div id="picRoot"></div>
 *      <script src="/pic-table.js"></script>
 *      <script>PicTable.mount(document.getElementById('picRoot'));</script>
 * ========================================================================== */
(function (global) {
  "use strict";

  const API = "/api/pic";
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
    );

  const COLS = [
    { key: "name",          label: "Name",        type: "text",   w: "20%" },
    { key: "short_name",    label: "Short Name",  type: "text",   w: "10%" },
    { key: "username",      label: "Username",    type: "text",   w: "14%" },
    { key: "email",         label: "Email",       type: "text",   w: "18%" },
    { key: "sub_team",      label: "Sub Team",    type: "select", w: "14%" },
    { key: "team",          label: "Team",        type: "select", w: "12%" },
    { key: "activeText",    label: "Status",      type: "select", w: "7%"  },
    { key: "sourceText",    label: "Source",      type: "select", w: "7%"  },
  ];

  const state = {
    rows: [],
    filters: {},
    sort: { key: null, dir: 0 },   // dir: 1 asc, -1 desc, 0 off
    preview: null,
    root: null,
  };

  /* ---------------------------------------------------------------- style */
  const CSS = `
  .pic-wrap{font-size:13px;color:#e5e7eb}
  .pic-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}
  .pic-bar .grow{flex:1}
  .pic-btn{background:#1e293b;border:1px solid #334155;color:#e2e8f0;border-radius:8px;
           padding:7px 12px;cursor:pointer;font-size:12px;white-space:nowrap}
  .pic-btn:hover{background:#273549}
  .pic-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}
  .pic-btn.primary:hover{background:#1d4ed8}
  .pic-btn.warn{background:#7c2d12;border-color:#9a3412}
  .pic-count{font-size:12px;color:#94a3b8}
  .pic-table-scroll{overflow:auto;max-height:62vh;border:1px solid #1f2937;border-radius:10px}
  table.pic{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed}
  table.pic th,table.pic td{padding:6px 8px;border-bottom:1px solid #1f2937;
           text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  table.pic thead th{position:sticky;top:0;background:#0f172a;z-index:2}
  table.pic thead tr.filter th{top:32px;background:#0b1220}
  .pic-th{display:flex;align-items:center;gap:6px;cursor:pointer;user-select:none}
  .pic-th .arrow{font-size:10px;color:#64748b}
  .pic-th.active .arrow{color:#60a5fa}
  .pic-f{width:100%;box-sizing:border-box;background:#111827;border:1px solid #334155;
         color:#e5e7eb;border-radius:6px;padding:4px 6px;font-size:11px}
  .pic-chip{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px}
  .pic-chip.on{background:#064e3b;color:#6ee7b7}
  .pic-chip.off{background:#4c0519;color:#fda4af}
  .pic-empty{padding:18px;text-align:center;color:#64748b}
  .pic-modal{position:fixed;inset:0;background:rgba(2,6,23,.75);display:flex;
             align-items:center;justify-content:center;z-index:9999}
  .pic-modal .box{background:#0f172a;border:1px solid #1f2937;border-radius:12px;
             width:min(980px,94vw);max-height:88vh;display:flex;flex-direction:column}
  .pic-modal .hd{padding:14px 16px;border-bottom:1px solid #1f2937;font-weight:600}
  .pic-modal .bd{padding:14px 16px;overflow:auto}
  .pic-modal .ft{padding:12px 16px;border-top:1px solid #1f2937;display:flex;
             gap:8px;justify-content:flex-end}
  .pic-sum{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
  .pic-sum div{background:#111827;border:1px solid #1f2937;border-radius:8px;
             padding:8px 12px;font-size:12px}
  .pic-sum b{display:block;font-size:17px;margin-top:2px}
  .st-create{color:#6ee7b7}.st-update{color:#93c5fd}
  .st-same{color:#64748b}.st-invalid{color:#fda4af}
  `;

  function injectCss() {
    if (document.getElementById("pic-table-css")) return;
    const s = document.createElement("style");
    s.id = "pic-table-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ------------------------------------------------------------ data util */
  function decorate(r) {
    r.activeText = r.active ? "Active" : "Inactive";
    r.sourceText = r.auto_detected ? "NPDM" : "Manual";
    return r;
  }

  function uniqueOf(key) {
    const set = new Set();
    state.rows.forEach((r) => {
      const v = r[key];
      set.add(v === "" || v == null ? "(empty)" : String(v));
    });
    return [...set].sort((a, b) => a.localeCompare(b));
  }

  function visibleRows() {
    let out = state.rows.filter((r) =>
      COLS.every((c) => {
        const f = state.filters[c.key];
        if (!f) return true;
        const v = r[c.key] == null ? "" : String(r[c.key]);
        if (c.type === "select") return f === "(empty)" ? v === "" : v === f;
        return v.toLowerCase().includes(f.toLowerCase());
      })
    );
    if (state.sort.key && state.sort.dir) {
      const k = state.sort.key, d = state.sort.dir;
      out = out.slice().sort((a, b) => {
        const x = String(a[k] == null ? "" : a[k]).toLowerCase();
        const y = String(b[k] == null ? "" : b[k]).toLowerCase();
        if (x === y) return 0;
        if (x === "") return 1;          // kosong selalu di bawah
        if (y === "") return -1;
        return x < y ? -d : d;
      });
    }
    return out;
  }

  /* --------------------------------------------------------------- render */
  function render() {
    const rows = visibleRows();
    const activeFilters = Object.values(state.filters).filter(Boolean).length;

    const head = COLS.map((c) => {
      const on = state.sort.key === c.key && state.sort.dir;
      const arrow = !on ? "↕" : state.sort.dir === 1 ? "▲" : "▼";
      return `<th style="width:${c.w}">
        <div class="pic-th ${on ? "active" : ""}" data-sort="${c.key}">
          <span>${esc(c.label)}</span><span class="arrow">${arrow}</span>
        </div></th>`;
    }).join("");

    const filterRow = COLS.map((c) => {
      const val = state.filters[c.key] || "";
      if (c.type === "select") {
        const opts = uniqueOf(c.key)
          .map((v) => `<option value="${esc(v)}" ${v === val ? "selected" : ""}>${esc(v)}</option>`)
          .join("");
        return `<th><select class="pic-f" data-filter="${c.key}">
                  <option value="">All</option>${opts}</select></th>`;
      }
      return `<th><input class="pic-f" data-filter="${c.key}" placeholder="Filter…"
                 value="${esc(val)}"></th>`;
    }).join("");

    const body = rows.length
      ? rows.map((r) => `<tr>
          <td title="${esc(r.name)}">${esc(r.name)}</td>
          <td>${esc(r.short_name)}</td>
          <td>${esc(r.username)}</td>
          <td title="${esc(r.email)}">${esc(r.email)}</td>
          <td><span class="pic-chip" style="background:${esc(r.color || "#1f2937")}22;
              color:${esc(r.color || "#94a3b8")}">${esc(r.sub_team || "-")}</span></td>
          <td>${esc(r.team || "-")}</td>
          <td><span class="pic-chip ${r.active ? "on" : "off"}">${r.activeText}</span></td>
          <td>${esc(r.sourceText)}</td>
        </tr>`).join("")
      : `<tr><td colspan="${COLS.length}" class="pic-empty">Tidak ada data yang cocok dengan filter.</td></tr>`;

    state.root.innerHTML = `
      <div class="pic-wrap">
        <div class="pic-bar">
          <button class="pic-btn" id="picClear">Clear All Filters${activeFilters ? ` (${activeFilters})` : ""}</button>
          <span class="pic-count">${rows.length} / ${state.rows.length} PIC</span>
          <span class="grow"></span>
          <button class="pic-btn" id="picDlAll">Download All PIC</button>
          <button class="pic-btn" id="picDlFiltered">Download Filtered PIC</button>
          <button class="pic-btn primary" id="picUp">Upload Excel</button>
          <input type="file" id="picFile" accept=".xlsx,.xls" style="display:none">
        </div>
        <div class="pic-table-scroll">
          <table class="pic">
            <thead><tr>${head}</tr><tr class="filter">${filterRow}</tr></thead>
            <tbody>${body}</tbody>
          </table>
        </div>
      </div>`;

    bind(rows);
  }

  function bind(rows) {
    state.root.querySelectorAll("[data-sort]").forEach((el) => {
      el.onclick = () => {
        const k = el.dataset.sort;
        if (state.sort.key !== k) state.sort = { key: k, dir: 1 };
        else if (state.sort.dir === 1) state.sort.dir = -1;
        else state.sort = { key: null, dir: 0 };
        render();
      };
    });

    state.root.querySelectorAll("[data-filter]").forEach((el) => {
      const k = el.dataset.filter;
      if (el.tagName === "SELECT") {
        el.onchange = () => { state.filters[k] = el.value; render(); };
      } else {
        el.oninput = () => {
          state.filters[k] = el.value;
          const pos = el.selectionStart;
          render();
          const again = state.root.querySelector(`[data-filter="${k}"]`);
          if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (_) {} }
        };
      }
    });

    state.root.querySelector("#picClear").onclick = () => {
      state.filters = {};
      render();
    };
    state.root.querySelector("#picDlAll").onclick = () => download("all");
    state.root.querySelector("#picDlFiltered").onclick = () => download("filtered", rows);

    const file = state.root.querySelector("#picFile");
    state.root.querySelector("#picUp").onclick = () => file.click();
    file.onchange = () => { if (file.files[0]) upload(file.files[0]); file.value = ""; };
  }

  /* ------------------------------------------------------------- download */
  async function download(scope, rows) {
    try {
      const body = {
        scope,
        usernames: scope === "filtered" ? (rows || []).map((r) => r.username) : [],
      };
      const res = await fetch(`${API}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(await res.text());
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const m = cd.match(/filename="?([^"]+)"?/);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = m ? m[1] : "BCPRC_PIC_Master.xlsx";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) {
      alert("Gagal download: " + e.message);
    }
  }

  /* --------------------------------------------------------------- upload */
  function readBase64(file) {
    return new Promise((ok, no) => {
      const fr = new FileReader();
      fr.onload = () => ok(String(fr.result).split(",").pop());
      fr.onerror = () => no(new Error("Gagal membaca file."));
      fr.readAsDataURL(file);
    });
  }

  async function upload(file) {
    try {
      const dataBase64 = await readBase64(file);
      const res = await fetch(`${API}/import/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: file.name, dataBase64 }),
      });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error || "Preview gagal.");
      state.preview = j;
      showPreview(file.name, j);
    } catch (e) {
      alert("Upload gagal: " + e.message);
    }
  }

  function showPreview(fileName, p) {
    const s = p.summary;
    const list = p.rows.filter((r) => r.status !== "same");

    const rowsHtml = list.length
      ? list.map((r) => {
          const detail = r.status === "invalid"
            ? `<span class="st-invalid">${esc(r.errors.join("; "))}</span>`
            : r.changes.map((c) =>
                `${esc(c.label)}: <i>${esc(c.from || "(kosong)")}</i> → <b>${esc(c.to || "(kosong)")}</b>`
              ).join("<br>");
          return `<tr>
            <td>${r.rowNo}</td>
            <td>${esc(r.name)}</td>
            <td>${esc(r.username)}</td>
            <td class="st-${r.status}">${r.status.toUpperCase()}</td>
            <td style="white-space:normal">${detail}</td></tr>`;
        }).join("")
      : `<tr><td colspan="5" class="pic-empty">Tidak ada perubahan pada file ini.</td></tr>`;

    const wrap = document.createElement("div");
    wrap.className = "pic-modal";
    wrap.innerHTML = `
      <div class="box">
        <div class="hd">Preview Import — ${esc(fileName)}</div>
        <div class="bd">
          <div class="pic-sum">
            <div>Total rows<b>${s.total}</b></div>
            <div class="st-create">New PIC<b>${s.create}</b></div>
            <div class="st-update">Updated<b>${s.update}</b></div>
            <div class="st-same">No change<b>${s.same}</b></div>
            <div class="st-invalid">Invalid<b>${s.invalid}</b></div>
          </div>
          <div style="max-height:46vh;overflow:auto;border:1px solid #1f2937;border-radius:8px">
            <table class="pic" style="table-layout:auto">
              <thead><tr><th>Row</th><th>Name</th><th>Username</th><th>Status</th><th>Perubahan</th></tr></thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
          ${s.invalid ? `<p style="color:#fda4af;margin-top:10px">
             Baris invalid tidak akan disimpan. Perbaiki file lalu upload ulang.</p>` : ""}
        </div>
        <div class="ft">
          <button class="pic-btn" id="picCancel">Cancel</button>
          <button class="pic-btn primary" id="picConfirm"
            ${s.create + s.update ? "" : "disabled"}>Confirm Import (${s.create + s.update})</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);

    wrap.querySelector("#picCancel").onclick = () => wrap.remove();
    wrap.querySelector("#picConfirm").onclick = async () => {
      const btn = wrap.querySelector("#picConfirm");
      btn.disabled = true; btn.textContent = "Menyimpan…";
      try {
        const res = await fetch(`${API}/import/commit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rows: p.rows.filter((r) => r.status === "create" || r.status === "update"),
          }),
        });
        const j = await res.json();
        if (!j.ok) throw new Error(j.error || "Commit gagal.");
        wrap.remove();
        alert(`Import selesai.\nInserted: ${j.inserted}\nUpdated: ${j.updated}\nFailed: ${j.failed}`);
        await load();
      } catch (e) {
        alert("Gagal menyimpan: " + e.message);
        btn.disabled = false; btn.textContent = "Confirm Import";
      }
    };
  }

  /* ----------------------------------------------------------------- load */
  async function load() {
    const res = await fetch(`${API}/list`);
    const j = await res.json();
    if (!j.ok) throw new Error(j.error || "Gagal memuat data PIC.");
    state.rows = j.rows.map(decorate);
    render();
  }

  function mount(el) {
    injectCss();
    state.root = el;
    el.innerHTML = `<div class="pic-empty">Memuat data PIC…</div>`;
    load().catch((e) => {
      el.innerHTML = `<div class="pic-empty" style="color:#fda4af">${esc(e.message)}</div>`;
    });
  }

  global.PicTable = { mount, reload: load };
})(window);
