/* ext-views.js — All MPS "Title" column, P/N List order + status, Dashboard classification popups,
 * Team To-Do (3 views), Feedback. PATCH 2026-10-27 (mps-update)
 * Loaded after ext-core.js. Overrides app.js globals: listRowHtml, lfCell, viewPartNumbers, viewDashboard, viewTodo. */
"use strict";
(function () {
  const X = (window.MPSX = window.MPSX || {});

  /* ---------------------------------------------------------------- small date helpers (calendar days, no timezone maths) */
  const dnum = (s) => { const [y, m, d] = String(s).slice(0, 10).split("-").map(Number); return Date.UTC(y, (m || 1) - 1, d || 1); };
  const diffDays = (a, b) => Math.round((dnum(b) - dnum(a)) / 86400000);
  const addDays = (s, n) => new Date(dnum(s) + n * 86400000).toISOString().slice(0, 10);
  const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const ymd = (v) => (v ? String(v).slice(0, 10) : "");
  X.date = { dnum, diffDays, addDays, localToday };

  const copyBtn = (t) => `<button class="copylink" onclick='copyMpsLink(${esc(JSON.stringify({ id: t.id || t.mps_id, ticket_code: t.ticket_code, title: t.title || "" }))}, event)' title="Copy link with title">🔗</button>`;

  /* ---------------------------------------------------------------- All MPS: model / year / stage / region -> one "Title" column */
  (function mergeColumns() {
    const drop = ["model_name", "year", "stage", "region"];
    const at = LIST_COLS.findIndex((c) => c.key === "model_name");
    if (at < 0) return; // already merged / layout changed
    for (let i = LIST_COLS.length - 1; i >= 0; i--) if (drop.includes(LIST_COLS[i].key)) LIST_COLS.splice(i, 1);
    LIST_COLS.splice(Math.min(at, LIST_COLS.length), 0, { key: "title", label: "Title", type: "text" });
  })();
  const origLfCell = window.lfCell;
  // Searching the Title column also matches model, year, stage and region (they are part of the title, but may be edited manually)
  window.lfCell = function (t, key) {
    if (key === "title") return [t.title, t.model_name, t.year, t.stage, t.region].filter(Boolean).join(" ");
    return origLfCell(t, key);
  };
  window.listRowHtml = function (t) {
    return `
      <tr onclick="location.hash='${mpsHash(t)}'" style="cursor:pointer">
        <td class="mono">${esc(t.ticket_code)} ${copyBtn(t)}</td>
        <td class="mono">${esc(t.part_no || "—")}</td>
        <td class="ttl" title="${esc(t.title || "")}"><b>${esc(t.title || t.model_name || "—")}</b></td>
        <td><span class="pill ${t.status}">${t.status}</span></td>
        <td>${fdate(t.due_date)} ${t.is_overdue ? '<span class="pill overdue">!</span>' : ""}</td>
        <td>${t.ok_approvers}/${t.total_approvers}</td><td>${apprvRev(t.current_revision_number)}</td>
        <td class="muted">${esc(t.pending_depts || "—")}</td></tr>`;
  };

  /* ---------------------------------------------------------------- P/N List: Delay -> Urgent -> Working -> Complete -> No MPS */
  const PN_GRP = { delay: ["Delay", "overdue"], urgent: ["Urgent", "PENDING"], working: ["Working", "OPEN"], complete: ["Complete", "OK"], none: ["No MPS", "DRAFT"] };
  window.viewPartNumbers = async function () {
    if (!isPic()) return render(`<div class="empty">P/N List is available to Manual PIC only.</div>`);
    setPage("🧩 P/N List");
    loading();
    const [d, years] = await Promise.all([
      api("/api/partnumbers/ranked"),
      api("/api/meta/options?type=YEAR").catch(() => ({ options: [] })),
    ]);
    PN_ROWS = d.rows;
    PN_YEARS = years.options.map((o) => o.value);
    const yearsPresent = [...new Set(PN_ROWS.map((p) => p.year).filter(Boolean))].sort();
    const yearSelect = (p) => {
      const vals = [...new Set([...PN_YEARS, p.year].filter(Boolean))];
      return `<select class="pn-year ${p.year ? "" : "needs"}" data-id="${p.id}" onclick="event.stopPropagation()">
          <option value="">— select —</option>
          ${vals.map((y) => `<option ${y === p.year ? "selected" : ""}>${esc(y)}</option>`).join("")}</select>`;
    };
    const rows = PN_ROWS.map((p) => {
      const linked = p.mps_count + p.draft_count;
      const g = PN_GRP[p.grp] || PN_GRP.none;
      return `<tr class="${toneCls(p.tone)} clickable-row" data-hay="${esc((p.part_no + " " + p.tech_spec + " " + p.year).toLowerCase())}"
                 data-grp="${p.grp}" data-year="${esc(p.year || "")}" onclick="openPnTree(${p.id})">
        <td class="mono"><b>${esc(p.part_no)}</b></td>
        <td>${p.tech_spec ? `<span class="pn-spec">${esc(p.tech_spec)}</span>` : `<span class="chip warn">Tech spec needed</span>`}</td>
        <td style="width:140px">${yearSelect(p)}</td>
        <td style="white-space:nowrap"><span class="pill ${g[1]}">${g[0]}</span>${p.next_due ? `<div class="muted"><span>Due</span> ${esc(p.next_due)}</div>` : ""}</td>
        <td style="white-space:nowrap">${p.mps_count} MPS${p.draft_count ? ` <span class="muted">(+${p.draft_count} draft)</span>` : ""}</td>
        <td style="white-space:nowrap" onclick="event.stopPropagation()">
          <button class="btn sm" onclick="editPnSpec(${p.id})">✎ Spec</button>
          ${p.mps_count ? `<button class="btn sm" onclick="openPnFiles('${esc(p.part_no)}')" title="Update the file name / link / Rev of all MPS of this P/N at once">📎 Files</button>` : ""}
          ${linked ? "" : `<button class="btn sm danger" onclick="deletePn(${p.id})">🗑</button>`}
        </td></tr>`;
    }).join("") || `<tr><td colspan="6" class="muted">No P/N yet — add one above or paste from Excel.</td></tr>`;
    render(`
      <details class="card pn-add">
        <summary><b>＋ Add P/N / import from Excel</b></summary>
        <div class="row" style="margin:12px 0 10px">
          <div class="field"><label class="req">Part No.</label><input id="pnNew" placeholder="e.g. MFL05904571"></div>
          <div class="field" style="grid-column:span 2"><label>Technical Specification</label>
            <input id="pnNewSpec" placeholder="PRINTING N USER -(none) LG [B2C][Q][27Y][100QNED75] ..."></div>
          <div style="display:flex;align-items:flex-end;margin-bottom:14px"><button class="btn primary" id="pnAddGo">＋ Add</button></div>
        </div>
        <div class="field"><label>Or paste from Excel — 2 columns: Part No. / Technical Specification (header row optional)</label>
          <textarea id="pnPaste" rows="5" placeholder="Part No.&#9;Technical Specification&#10;MFL05904571&#9;PRINTING N USER -(none) LG [B2C][Q][27Y][100QNED75] ..."></textarea></div>
        <button class="btn" id="pnPasteGo">📋 Import pasted rows</button>
        <div class="muted" style="margin-top:8px">The Year is detected automatically from the spec (e.g. <span class="mono">[27Y]</span>).
          If none is found it stays empty — pick it from the Year column below.</div>
      </details>
      <div class="card pn-list-card">
        <div class="flex-between" style="margin-bottom:10px">
          <h3 style="margin:0">🧩 P/N (${PN_ROWS.length}) <span class="muted" id="pnShown"></span></h3>
          <span class="muted">Order: Delay → Urgent → Working → Complete → No MPS</span>
        </div>
        <div class="row" style="margin-bottom:10px">
          <div><label>Search</label><input id="pnSearch" placeholder="Filter by P/N, spec or year…"></div>
          <div><label>Status</label><select id="pnFilterGrp">
              <option value="">All</option><option value="delay">Delay</option><option value="urgent">Urgent</option>
              <option value="working">Working</option><option value="complete">Complete</option><option value="none">No MPS</option></select></div>
          <div><label>Year</label><select id="pnFilterYear"><option value="">All</option>
              ${yearsPresent.map((y) => `<option>${esc(y)}</option>`).join("")}</select></div>
        </div>
        ${TONE_LEGEND}
        <div class="muted" style="margin:6px 0 10px">Click a row to see its Dev MPS → MP MPS tree.</div>
        <div class="table-wrap fit-scroll" data-reserve="70"><table id="pnTable">
          <thead><tr><th>Part No.</th><th>Technical Specification</th><th>Year</th><th>Status</th><th>MPS</th><th></th></tr></thead>
          <tbody>${rows}</tbody></table></div>
      </div>`);
    const applyPnFilter = () => {
      const needle = $("#pnSearch").value.trim().toLowerCase();
      const grp = $("#pnFilterGrp").value;
      const year = $("#pnFilterYear").value;
      let shown = 0;
      $$("#pnTable tbody tr[data-hay]").forEach((tr) => {
        const ok = (!needle || tr.dataset.hay.includes(needle)) && (!grp || tr.dataset.grp === grp) && (!year || tr.dataset.year === year);
        tr.style.display = ok ? "" : "none";
        if (ok) shown++;
      });
      $("#pnShown").textContent = (needle || grp || year) ? `${shown} / ${PN_ROWS.length}` : "";
    };
    $("#pnSearch").addEventListener("input", applyPnFilter);
    $("#pnFilterGrp").addEventListener("change", applyPnFilter);
    $("#pnFilterYear").addEventListener("change", applyPnFilter);
    $$(".pn-year").forEach((sel) => {
      sel.onchange = async () => {
        try { await api(`/api/partnumbers/${sel.dataset.id}`, { method: "PUT", body: { year: sel.value } }); sel.classList.toggle("needs", !sel.value); toast("Year saved"); }
        catch (e) { toast(e.message, true); }
      };
    });
    $("#pnAddGo").onclick = async () => {
      const part_no = $("#pnNew").value.trim();
      if (!part_no) return toast("Part No. is required", true);
      try {
        const r = await api("/api/partnumbers", { method: "POST", body: { part_no, tech_spec: $("#pnNewSpec").value } });
        toast(`Saved ${r.part_number.part_no}${r.part_number.year ? ` (year ${r.part_number.year})` : ""}`);
        window.viewPartNumbers();
      } catch (e) { toast(e.message, true); }
    };
    $("#pnPasteGo").onclick = async () => {
      const text = $("#pnPaste").value;
      if (!text.trim()) return toast("Paste some rows first", true);
      try {
        const r = await api("/api/partnumbers/bulk", { method: "POST", body: { text } });
        toast(`Imported ${r.total}: ${r.added} new, ${r.updated} updated · year found for ${r.year_detected}, missing for ${r.year_missing}`);
        window.viewPartNumbers();
      } catch (e) { toast(e.message, true); }
    };
  };

  /* ---------------------------------------------------------------- Dashboard: Delayed / Working / Complete */
  let DASH = { rows: [], summary: null, urgentDays: 2 };
  const origDash = window.viewDashboard;
  window.viewDashboard = async function (params) {
    await origDash(params);
    try { await enhanceDashboard(params || {}); } catch (e) { console.warn("[ext] dashboard classification:", e); }
  };
  async function enhanceDashboard(params) {
    const picId = Number(params.pic) || 0;
    const d = await api("/api/dashboard/classified" + (picId ? `?pic=${picId}` : ""));
    const v = document.getElementById("view");
    const kpis = v && v.querySelector(".grid.kpis");
    if (!kpis || (parseHash().seg[0] || "dashboard") !== "dashboard" || v.querySelector(".class-strip")) return;
    DASH = { rows: d.rows, summary: d.summary, urgentDays: d.urgent_days };
    const keys = ["total", "open", "reflect", "resolved", "closed", "overdue", "month"]; // fixed card order in app.js
    kpis.querySelectorAll(".kpi").forEach((c, i) => { if (keys[i]) c.setAttribute("onclick", `openKpiPopup('${keys[i]}')`); });
    const s = d.summary;
    const strip = document.createElement("div");
    strip.className = "class-strip";
    strip.innerHTML = `
      <div class="cls-card delayed" onclick="openKpiPopup('class:DELAYED')"><div class="n">${s.delayed}</div><div class="l">Delayed</div><div class="sub">past due date</div></div>
      <div class="cls-card working" onclick="openKpiPopup('class:WORKING')"><div class="n">${s.working}</div><div class="l">Working</div><div class="sub">${s.urgent} urgent (due ≤ ${d.urgent_days} days)</div></div>
      <div class="cls-card complete" onclick="openKpiPopup('class:COMPLETE')"><div class="n">${s.complete}</div><div class="l">Complete</div><div class="sub">closed</div></div>`;
    kpis.parentNode.insertBefore(strip, kpis);
  }
  window.openKpiPopup = function (key) {
    const rows = DASH.rows || [];
    const labels = { total: "Total", open: "Open", reflect: "Reflect", resolved: "Resolved", closed: "Closed", overdue: "Overdue", month: "This Month" };
    const clsLabel = { DELAYED: "Delayed", WORKING: "Working", COMPLETE: "Complete" };
    let list = rows, title = labels[key] || "Total", startTab = null;
    // the three summary cards open ALL tickets split into the three groups, on the tab that was clicked
    if (key.startsWith("class:")) { startTab = key.slice(6); title = "All MPS"; }
    else if (["open", "reflect", "resolved", "closed"].includes(key)) list = rows.filter((r) => r.status === key.toUpperCase());
    else if (key === "overdue") list = rows.filter((r) => r.cls === "DELAYED");
    else if (key === "month") list = rows.filter((r) => r.this_month);
    const order = ["DELAYED", "WORKING", "COMPLETE"];
    const groups = { DELAYED: [], WORKING: [], COMPLETE: [] };
    list.forEach((r) => groups[r.cls].push(r));
    const byDue = (a, b) => (a.due || "9999") < (b.due || "9999") ? -1 : (a.due || "9999") > (b.due || "9999") ? 1 : String(a.ticket_code).localeCompare(String(b.ticket_code), undefined, { numeric: true });
    groups.DELAYED.sort(byDue);
    groups.WORKING.sort((a, b) => (b.urgent - a.urgent) || byDue(a, b));
    groups.COMPLETE.sort((a, b) => String(b.ticket_code).localeCompare(String(a.ticket_code), undefined, { numeric: true }));
    let cur = startTab || order.find((g) => groups[g].length) || "WORKING";
    const rowHtml = (r) => {
      const late = r.cls === "DELAYED" ? diffDays(r.due, r.today) : 0;
      return `<tr class="clickable-row" onclick="closeModal();location.hash='${mpsHash(r)}'">
        <td class="mono">${esc(r.ticket_code)} ${copyBtn(r)}</td>
        <td class="ttl" title="${esc(r.title || "")}">${esc(r.title || r.model_name || "—")}</td>
        <td><span class="pill ${r.status}">${r.status}</span></td>
        <td style="white-space:nowrap">${fdate(r.due)}${late > 0 ? ` <span class="pill overdue">${late}d late</span>` : ""}${r.urgent ? ` <span class="pill PENDING">URGENT</span>` : ""}</td>
        <td class="muted">${esc(r.pending_depts || "—")}</td></tr>`;
    };
    const paint = () => {
      document.querySelectorAll("#kpTabs .tab").forEach((t) => t.classList.toggle("active", t.dataset.g === cur));
      const g = groups[cur];
      document.getElementById("kpBody").innerHTML = g.length
        ? `<table><thead><tr><th>MPS No</th><th>Title</th><th>Status</th><th>Due</th><th>Pending</th></tr></thead><tbody>${g.map(rowHtml).join("")}</tbody></table>`
        : `<p class="muted" style="padding:14px">Nothing here.</p>`;
    };
    modal(title, `
      <div class="muted" style="margin-bottom:10px">${list.length} ticket(s)</div>
      <div class="tabs" id="kpTabs">${order.map((g) => `<div class="tab" data-g="${g}"><span>${clsLabel[g]}</span> (${groups[g].length})</div>`).join("")}</div>
      <div class="table-wrap" id="kpBody"></div>
      <div class="flex" style="margin-top:12px"><button class="btn" onclick="closeModal()">Close</button></div>`,
    () => {
      document.getElementById("kpTabs").addEventListener("click", (e) => { const t = e.target.closest(".tab"); if (t) { cur = t.dataset.g; paint(); } });
      paint();
    }, true);
  };

  /* ---------------------------------------------------------------- Team To-Do: My queue / By person / By MPS */
  const TODO = { mine: [], det: [], progress: {}, today: "", tab: "mine", q: "", team: "", dept: "", onlyOverdue: false };
  const ageCls = (n) => (n >= 6 ? "overdue" : n >= 3 ? "PENDING" : "");
  window.viewTodo = async function () {
    setPage("Team To-Do", `<a class="btn" href="/api/dashboard/todo/export">⇩ Export</a>`);
    loading();
    const [mine, det] = await Promise.all([api("/api/approvals/mine?bucket=pending"), api("/api/dashboard/todo-detail")]);
    TODO.mine = mine.rows; TODO.det = det.rows; TODO.progress = det.progress || {}; TODO.today = det.today || localToday();
    const def = (has("ADMIN") || isPic()) ? "mps" : has("PART_LEADER") ? "person" : "mine";
    const saved = sessionStorage.getItem("mps_todo_tab");
    TODO.tab = ["mine", "person", "mps"].concat(isPic() ? ["history"] : []).includes(saved) ? saved : def;
    TODO.q = ""; TODO.team = ""; TODO.dept = ""; TODO.onlyOverdue = false;
    const people = groupPeople().length, mpsN = groupMps().length;
    render(`
      <div class="tabs" id="todoTabs">
        <div class="tab" data-tab="mine"><span>My queue</span> (${TODO.mine.length})</div>
        <div class="tab" data-tab="person"><span>By person</span> (${people})</div>
        <div class="tab" data-tab="mps"><span>By MPS</span> (${mpsN})</div>
        ${isPic() ? `<div class="tab" data-tab="history"><span>📜 History</span></div>` : ""}
      </div>
      <div id="todoFilters" class="todo-filters"></div>
      <div id="todoBody" class="list-scroll fit-scroll" data-reserve="34"></div>`);
    document.getElementById("todoTabs").addEventListener("click", (e) => {
      const t = e.target.closest(".tab"); if (!t) return;
      TODO.tab = t.dataset.tab; TODO.q = ""; TODO.team = ""; TODO.dept = ""; TODO.onlyOverdue = false;
      sessionStorage.setItem("mps_todo_tab", TODO.tab);
      paintTodo();
    });
    paintTodo();
  };
  function groupPeople() {
    const m = new Map();
    for (const r of TODO.det) {
      if (!m.has(r.user_id)) m.set(r.user_id, { user_id: r.user_id, name: r.full_name || r.sso_username, sso: r.sso_username, team: r.team_name, depts: new Set(), items: [] });
      const p = m.get(r.user_id);
      p.depts.add(r.dept_name); p.items.push(r);
    }
    return [...m.values()].map((p) => ({
      ...p, dept: [...p.depts].join(", "),
      overdue: p.items.filter((i) => i.due && i.due < TODO.today).length,
      oldest: Math.max(0, ...p.items.map((i) => i.pending_days)),
    })).sort((a, b) => b.overdue - a.overdue || b.items.length - a.items.length || String(a.name).localeCompare(String(b.name)));
  }
  function groupMps() {
    const m = new Map();
    for (const r of TODO.det) {
      if (!m.has(r.mps_id)) m.set(r.mps_id, { mps_id: r.mps_id, ticket_code: r.ticket_code, title: r.title, model_name: r.model_name, due: r.due, status: r.ticket_status, items: [] });
      m.get(r.mps_id).items.push(r);
    }
    const key = (g) => (g.due && g.due < TODO.today ? "0" : "1") + (g.due || "9999-99-99");
    return [...m.values()].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : String(a.ticket_code).localeCompare(String(b.ticket_code), undefined, { numeric: true })));
  }
  function paintTodo() {
    document.querySelectorAll("#todoTabs .tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === TODO.tab));
    const f = document.getElementById("todoFilters");
    const body = document.getElementById("todoBody");
    if (TODO.tab === "history" && window.MPSX && MPSX.paintTodoHistory) { MPSX.paintTodoHistory(f, body); return; }
    const repaintBody = () => { body.innerHTML = TODO.tab === "mine" ? mineHtml() : TODO.tab === "person" ? personHtml() : mpsHtml(); };
    const bind = () => {
      const q = f.querySelector("#tdQ"), team = f.querySelector("#tdTeam"), dept = f.querySelector("#tdDept"), od = f.querySelector("#tdOd");
      if (q) q.addEventListener("input", () => { TODO.q = q.value; repaintBody(); });
      if (team) team.addEventListener("change", () => { TODO.team = team.value; repaintBody(); });
      if (dept) dept.addEventListener("change", () => { TODO.dept = dept.value; repaintBody(); });
      if (od) od.addEventListener("change", () => { TODO.onlyOverdue = od.checked; repaintBody(); });
    };
    const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort();
    const opts = (vals, cur) => `<option value="">All</option>` + vals.map((v) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(v)}</option>`).join("");
    if (TODO.tab === "mine") {
      f.innerHTML = `<div class="flex"><input id="tdQ" style="max-width:340px" placeholder="Search MPS, title or person…" value="${esc(TODO.q)}"></div>`;
    } else if (TODO.tab === "person") {
      f.innerHTML = `<div class="flex" style="flex-wrap:wrap">
        <input id="tdQ" style="max-width:260px" placeholder="Search name or SSO…" value="${esc(TODO.q)}">
        <label style="margin:0">Team</label><select id="tdTeam" style="max-width:220px">${opts(uniq(TODO.det.map((r) => r.team_name)), TODO.team)}</select>
        <label style="margin:0">Department</label><select id="tdDept" style="max-width:200px">${opts(uniq(TODO.det.map((r) => r.dept_name)), TODO.dept)}</select>
        ${isPic() ? `<button class="btn sm" id="tdRemindShown" title="E-mail every person shown below the list of MPS they still have to approve">📧 Remind everyone shown</button>` : ""}</div>`;
    } else {
      f.innerHTML = `<div class="flex" style="flex-wrap:wrap">
        <input id="tdQ" style="max-width:300px" placeholder="Search MPS, title or person…" value="${esc(TODO.q)}">
        <label style="margin:0">Department</label><select id="tdDept" style="max-width:200px">${opts(uniq(TODO.det.map((r) => r.dept_name)), TODO.dept)}</select>
        <label class="check-inline"><input type="checkbox" id="tdOd" ${TODO.onlyOverdue ? "checked" : ""}><span>Only overdue</span></label></div>`;
    }
    bind();
    repaintBody();
    const rs = f.querySelector("#tdRemindShown");
    if (rs) rs.onclick = () => X.openRemind && X.openRemind({ user_ids: shownPeople().map((p) => p.user_id), team: TODO.team, label: TODO.team ? `team ${TODO.team}` : "everyone shown" });
  }
  X.todoPeopleCount = () => groupPeople().length;
  function shownPeople() {
    const q = TODO.q.trim().toLowerCase();
    let ppl = groupPeople();
    if (q) ppl = ppl.filter((p) => `${p.name} ${p.sso}`.toLowerCase().includes(q));
    if (TODO.team) ppl = ppl.filter((p) => p.team === TODO.team);
    if (TODO.dept) ppl = ppl.filter((p) => p.depts.has(TODO.dept));
    return ppl;
  }
  function mineHtml() {
    const q = TODO.q.trim().toLowerCase();
    const today = localToday();
    const rows = TODO.mine.filter((r) => !q || `${r.ticket_code} ${r.title || ""} ${r.model_name || ""}`.toLowerCase().includes(q));
    const g = { overdue: [], soon: [], later: [] };
    const soonEnd = addDays(today, 3);
    rows.forEach((r) => { const d = ymd(r.due_date); g[!d ? "later" : d < today ? "overdue" : d <= soonEnd ? "soon" : "later"].push(r); });
    Object.values(g).forEach((a) => a.sort((x, y) => (ymd(x.due_date) || "9999") < (ymd(y.due_date) || "9999") ? -1 : 1));
    if (!rows.length) return `<div class="empty"><div class="ico">✓</div>Nothing waiting for you. You're all caught up.</div>`;
    const titles = { overdue: "Overdue", soon: "Due within 3 days", later: "Later" };
    return ["overdue", "soon", "later"].filter((k) => g[k].length).map((k) => `
      <div class="tq-head ${k}"><span>${titles[k]}</span> <b>${g[k].length}</b></div>
      ${g[k].map((r) => {
        const ctx = esc(JSON.stringify({ ticket_code: r.ticket_code, dept_name: r.dept_name, own: !!(ME && r.pic_user_id === ME.id), pic_user_id: r.pic_user_id, pic_name: r.pic_name || r.pic_sso || "" }));
        return `<div class="tq-row ${k}">
          <div class="tq-main"><a href="${mpsHash(r)}" class="mono">${esc(r.ticket_code)}</a> ${copyBtn(r)}
            <span class="tq-title" title="${esc(r.title || "")}">${esc(r.title || r.model_name || "")}</span></div>
          <div class="tq-meta"><span class="chip">${esc(r.dept_name)}</span> <span>Due</span> ${fdate(r.due_date)} <span class="pill ${r.ticket_status}">${r.ticket_status}</span></div>
          <div class="tq-act"><button class="btn sm ok" onclick="decide(${r.approval_id},'OK')">✅ Approve</button>
            <button class="btn sm" onclick='openApprovalAction(${r.approval_id}, ${ctx})'>⚡ More</button></div></div>`;
      }).join("")}`).join("");
  }
  function personHtml() {
    const q = TODO.q.trim().toLowerCase();
    let ppl = groupPeople();
    if (q) ppl = ppl.filter((p) => `${p.name} ${p.sso}`.toLowerCase().includes(q));
    if (TODO.team) ppl = ppl.filter((p) => p.team === TODO.team);
    if (TODO.dept) ppl = ppl.filter((p) => p.depts.has(TODO.dept));
    if (!ppl.length) return `<div class="empty"><div class="ico">✓</div>Nobody has a pending approval right now.</div>`;
    return ppl.map((p) => {
      const pr = TODO.progress[p.user_id] || { ok: 0, total: p.items.length };
      const pct = pr.total ? Math.round((pr.ok / pr.total) * 100) : 0;
      return `<details class="person-card ${p.overdue ? "has-overdue" : ""}">
        <summary>
          <div class="pc-name"><b>${esc(p.name)}</b> <span class="muted mono">${esc(p.sso)}</span><div class="muted">${esc(p.dept)} · ${esc(p.team)}</div></div>
          <div class="pc-prog"><div class="bar"><i style="width:${pct}%"></i></div><div class="muted">${pr.ok}/${pr.total} OK · ${pct}%</div></div>
          <div class="pc-pills"><span class="pill PENDING">${p.items.length} pending</span>
            ${p.overdue ? `<span class="pill overdue">${p.overdue} overdue</span>` : ""}
            <span class="pill ${ageCls(p.oldest) || "DRAFT"}" title="Oldest pending item">${p.oldest}d</span>
            ${isPic() ? `<button class="btn sm" data-remind="${p.user_id}" data-name="${esc(p.name)}" title="E-mail ${esc(p.name)} the list of MPS still waiting (with MPS and file links)">📧 Remind</button>` : ""}</div>
        </summary>
        <div class="table-wrap"><table><thead><tr><th>MPS No</th><th>Title</th><th>Department</th><th>Due</th><th>Pending</th></tr></thead><tbody>
          ${p.items.map((r) => `<tr class="clickable-row" onclick="location.hash='${mpsHash(r)}'">
            <td class="mono">${esc(r.ticket_code)} ${copyBtn(r)}</td><td class="ttl" title="${esc(r.title || "")}">${esc(r.title || r.model_name || "")}</td>
            <td>${esc(r.dept_name)}</td>
            <td style="white-space:nowrap">${fdate(r.due)} ${r.due && r.due < TODO.today ? '<span class="pill overdue">!</span>' : ""}</td>
            <td><span class="pill ${ageCls(r.pending_days) || "DRAFT"}">${r.pending_days}d</span></td></tr>`).join("")}
        </tbody></table></div></details>`;
    }).join("");
  }
  function mpsHtml() {
    const q = TODO.q.trim().toLowerCase();
    let list = groupMps();
    if (TODO.dept) list = list.map((g) => ({ ...g, items: g.items.filter((i) => i.dept_name === TODO.dept) })).filter((g) => g.items.length);
    if (q) list = list.filter((g) => `${g.ticket_code} ${g.title || ""} ${g.model_name || ""} ${g.items.map((i) => i.full_name).join(" ")}`.toLowerCase().includes(q));
    if (TODO.onlyOverdue) list = list.filter((g) => g.due && g.due < TODO.today);
    if (!list.length) return `<div class="empty"><div class="ico">✓</div>Nobody has a pending approval right now.</div>`;
    return list.map((g) => {
      const late = g.due && g.due < TODO.today ? diffDays(g.due, TODO.today) : 0;
      return `<div class="mps-card ${late ? "late" : ""}">
        <div class="mps-head">
          <div class="tq-main"><a href="${mpsHash(g)}" class="mono">${esc(g.ticket_code)}</a> ${copyBtn(g)}
            <span class="tq-title" title="${esc(g.title || "")}">${esc(g.title || g.model_name || "")}</span></div>
          <div class="tq-meta"><span>Due</span> ${fdate(g.due)} ${late ? `<span class="pill overdue">${late}d late</span>` : ""}
            <span class="pill ${g.status}">${g.status}</span> <span class="pill PENDING">${g.items.length} pending</span></div>
        </div>
        <div class="mps-people">${g.items.map((r) => `
          <div class="mps-person"><span><b>${esc(r.full_name || r.sso_username)}</b> <span class="muted">· ${esc(r.dept_name)}</span></span>
            <span class="pill ${ageCls(r.pending_days) || "DRAFT"}" title="Pending for">${r.pending_days}d</span>
            ${isPic() ? `<button class="btn sm" data-notify="${g.mps_id}:${r.user_id}" data-name="${esc(r.full_name || r.sso_username)}">🔔 Notify</button>` : ""}</div>`).join("")}
        </div></div>`;
    }).join("");
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-notify]");
    if (!b) return;
    e.stopPropagation();
    const [m, u] = b.dataset.notify.split(":").map(Number);
    notifyOne(m, u, b.dataset.name || "");
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-remind]");
    if (!b) return;
    e.preventDefault(); e.stopPropagation();   // inside <summary>: do not toggle the card
    if (X.openRemind) X.openRemind({ user_ids: [Number(b.dataset.remind)], label: b.dataset.name || "" });
  });

  /* ---------------------------------------------------------------- Feedback (replaces FAQ) */
  const FB = { tab: "send", inboxStatus: "" };
  const fbPill = (s) => (s === "NEW" ? "REFLECT" : s === "REPLIED" ? "OPEN" : "CLOSED");
  X.viewFeedback = async function () {
    setPage("Feedback");
    const admin = has("ADMIN");
    if (!admin && (FB.tab === "inbox" || FB.tab === "faq")) FB.tab = "send";
    render(`<div class="tabs" id="fbTabs">
        <div class="tab" data-t="send">Send feedback</div><div class="tab" data-t="mine">My feedback</div>
        ${admin ? `<div class="tab" data-t="inbox">Inbox</div><div class="tab" data-t="faq">FAQ Archive</div>` : ""}</div>
      <div id="fbBody"></div>`);
    document.getElementById("fbTabs").addEventListener("click", (e) => {
      const t = e.target.closest(".tab"); if (!t) return;
      FB.tab = t.dataset.t; paintFeedback();
    });
    await paintFeedback();
  };
  async function paintFeedback() {
    document.querySelectorAll("#fbTabs .tab").forEach((t) => t.classList.toggle("active", t.dataset.t === FB.tab));
    const body = document.getElementById("fbBody");
    if (!body) return;
    try {
      if (FB.tab === "send") fbSend(body);
      else if (FB.tab === "mine") await fbMine(body);
      else if (FB.tab === "inbox") await fbInbox(body);
      else await fbFaq(body);
    } catch (e) { body.innerHTML = `<div class="empty"><div class="ico">⚠</div>${esc(e.message)}</div>`; }
  }
  function fbSend(body) {
    body.innerHTML = `<div class="card" style="max-width:920px">
      <div class="muted" style="margin-bottom:14px">Tell us what to fix or improve. Paste a screenshot straight into the message box if it helps.</div>
      <div class="row">
        <div class="field"><label class="req">Category</label><select id="fbCat">
          <option value="Bug">Bug</option><option value="Idea">Idea</option><option value="Question">Question</option><option value="Other">Other</option></select></div>
        <div class="field" style="grid-column:span 2"><label class="req">Subject</label><input id="fbSub" maxlength="200"></div>
      </div>
      <div class="field"><label class="req">Message</label><div id="fbEditor"></div></div>
      <div class="flex"><button class="btn primary" id="fbGo">Submit</button></div></div>`;
    const ed = window.createEditor(document.getElementById("fbEditor"), "");
    document.getElementById("fbGo").onclick = async () => {
      const subject = document.getElementById("fbSub").value.trim();
      const message = ed.getHTML();
      if (!subject) return toast("Please give your feedback a subject", true);
      if (!message) return toast("Please write your message", true);
      const go = document.getElementById("fbGo"); go.disabled = true;
      try {
        await api("/api/feedback", { method: "POST", body: { category: document.getElementById("fbCat").value, subject, message, page: X.lastHash || "" } });
        toast("Thank you — your feedback was sent");
        FB.tab = "mine"; X.beat && X.beat();
        paintFeedback();
      } catch (e) { toast(e.message, true); go.disabled = false; }
    };
  }
  const fbTable = (rows, cols, rowHtml) => rows.length
    ? `<div class="table-wrap fit-scroll" data-reserve="40"><table><thead><tr>${cols.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.map(rowHtml).join("")}</tbody></table></div>` : "";
  async function fbMine(body) {
    const r = await api("/api/feedback/mine");
    body.innerHTML = fbTable(r.rows, ["Subject", "Category", "Status", "Updated", "Replies"], (f) => `
      <tr class="clickable-row" data-fb="${f.id}"><td>${f.user_seen === false ? `<span class="unread-dot" title="New reply">●</span> ` : ""}<b>${esc(f.subject)}</b></td>
        <td><span class="chip">${esc(f.category)}</span></td><td><span class="pill ${fbPill(f.status)}">${f.status}</span></td>
        <td class="muted">${fdt(f.updated_at)}</td><td>${f.replies}</td></tr>`) || `<div class="empty"><div class="ico">💬</div>You have not sent any feedback yet.</div>`;
    wireThreadRows(body);
  }
  async function fbInbox(body) {
    const r = await api("/api/feedback/inbox" + (FB.inboxStatus ? `?status=${FB.inboxStatus}` : ""));
    body.innerHTML = `<div class="flex" style="margin-bottom:10px"><label style="margin:0">Status</label>
        <select id="fbSt" style="max-width:180px"><option value="">All</option>
          ${["NEW", "REPLIED", "CLOSED"].map((s) => `<option value="${s}" ${FB.inboxStatus === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>` +
      (fbTable(r.rows, ["From", "Subject", "Category", "Status", "Updated", "Replies"], (f) => `
        <tr class="clickable-row" data-fb="${f.id}"><td>${esc(f.author_name || f.author_sso || "—")}</td><td><b>${esc(f.subject)}</b></td>
          <td><span class="chip">${esc(f.category)}</span></td><td><span class="pill ${fbPill(f.status)}">${f.status}</span></td>
          <td class="muted">${fdt(f.updated_at)}</td><td>${f.replies}</td></tr>`) || `<div class="empty"><div class="ico">💬</div>—</div>`);
    body.querySelector("#fbSt").addEventListener("change", (e) => { FB.inboxStatus = e.target.value; paintFeedback(); });
    wireThreadRows(body);
  }
  async function fbFaq(body) {
    const r = await api("/api/faq");
    body.innerHTML = `<div class="muted" style="margin-bottom:10px">Old FAQ entries (read-only). New questions now go through Feedback.</div>
      <div class="list-scroll fit-scroll" data-reserve="34">${r.rows.map((f) => `<div class="card"><h3>${esc(f.question)}</h3>
        <div class="rich-view">${f.answer || ""}</div><div class="muted" style="margin-top:8px">${esc(f.created_by_name || "—")} · ${fdt(f.created_at)}</div></div>`).join("") || `<div class="empty">—</div>`}</div>`;
  }
  function wireThreadRows(root) {
    root.querySelectorAll("[data-fb]").forEach((tr) => { tr.onclick = () => openThread(Number(tr.dataset.fb)); });
  }
  async function openThread(id) {
    const d = await api("/api/feedback/" + id);
    const f = d.feedback;
    const reps = d.replies.map((r) => `<div class="fb-msg ${r.from_owner ? "me" : "adm"}">
        <div class="muted"><b>${esc(r.author_name || "—")}</b>${r.from_owner ? "" : " · Admin"} · ${fdt(r.created_at)}</div><div class="rich-view">${r.message}</div></div>`).join("");
    modal(f.subject, `
      <div class="muted" style="margin-bottom:8px"><span class="chip">${esc(f.category)}</span> <span class="pill ${fbPill(f.status)}">${f.status}</span>
        · ${esc(f.author_name || "—")} · ${fdt(f.created_at)}${f.page ? ` · <span class="mono">${esc(f.page)}</span>` : ""}</div>
      <div class="fb-msg me"><div class="rich-view">${f.message}</div></div>
      ${reps}
      <div class="field" style="margin-top:12px"><label>Reply</label><div id="fbReplyEd"></div></div>
      <div class="flex" style="flex-wrap:wrap"><button class="btn primary" id="fbReplyGo">Send reply</button>
        ${d.is_admin ? `<button class="btn" id="fbStatusBtn">${f.status === "CLOSED" ? "Reopen" : "Mark as closed"}</button>` : ""}
        <button class="btn" onclick="closeModal()">Close</button></div>`,
    () => {
      const ed = window.createEditor(document.getElementById("fbReplyEd"), "");
      document.querySelector("#fbReplyEd .rte-area").classList.add("compact");
      document.getElementById("fbReplyGo").onclick = async () => {
        const message = ed.getHTML();
        if (!message) return toast("Write a reply first", true);
        try { await api(`/api/feedback/${id}/reply`, { method: "POST", body: { message } }); closeModal(); toast("Reply sent"); X.beat && X.beat(); paintFeedback(); }
        catch (e) { toast(e.message, true); }
      };
      const sb = document.getElementById("fbStatusBtn");
      if (sb) sb.onclick = async () => {
        try { await api(`/api/feedback/${id}/status`, { method: "POST", body: { status: f.status === "CLOSED" ? "NEW" : "CLOSED" } }); closeModal(); X.beat && X.beat(); paintFeedback(); }
        catch (e) { toast(e.message, true); }
      };
    }, true);
    X.beat && X.beat();
  }
})();
