/* ext-todo-history.js — PATCH 2026-11-23: "📜 History" tab in Team To-Do (Manual PIC).
 * What each PIC / team has ALREADY approved (or rejected / revoked), like PRISM "Record History". */
"use strict";
(function () {
  const X = (window.MPSX = window.MPSX || {});
  const H = { result: "ALL", team: "", dept: "", from: "", to: "", q: "", mine: true, view: "timeline", rows: [], teams: [], depts: [], truncated: false };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const daysAgo = (n) => { const d = new Date(Date.now() - n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const RES = { OK: ["✅ Approved", "OK"], NG: ["❌ Rejected", "NG"], REVOKE: ["↩ Revoked", "DRAFT"] };
  const qs = () => { const p = new URLSearchParams(); if (H.result !== "ALL") p.set("result", H.result); ["team", "dept", "from", "to", "q"].forEach((k) => H[k] && p.set(k, H[k])); if (H.mine) p.set("mine", "1"); return p.toString(); };

  X.paintTodoHistory = function (f, body) {
    if (!H.from) { H.from = daysAgo(30); H.to = today(); }
    f.innerHTML = `<div class="flex" style="flex-wrap:wrap;gap:8px">
      <input id="thQ" style="max-width:220px" placeholder="MPS, title, person…" value="${esc(H.q)}">
      <select id="thRes"><option value="ALL">All results</option><option value="OK">Approved</option><option value="NG">Rejected</option><option value="REVOKE">Revoked</option></select>
      <select id="thTeam" style="max-width:180px"><option value="">All teams</option></select>
      <select id="thDept" style="max-width:170px"><option value="">All departments</option></select>
      <label style="margin:0">From</label><input type="date" id="thFrom" value="${H.from}" style="max-width:150px">
      <label style="margin:0">To</label><input type="date" id="thTo" value="${H.to}" style="max-width:150px">
      <select id="thQuick"><option value="">Quick range…</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last year</option><option value="all">All time</option></select>
      <label class="check-inline"><input type="checkbox" id="thMine" ${H.mine ? "checked" : ""}><span>Only my MPS</span></label>
      <select id="thView"><option value="timeline">Timeline</option><option value="person">By person</option></select>
      <a class="btn sm" id="thExport" href="#">⇩ Export</a></div>`;
    $("#thRes").value = H.result; $("#thView").value = H.view;
    let t = null;
    const reload = () => { clearTimeout(t); t = setTimeout(() => fetchRows(body), 250); };
    $("#thQ").oninput = (e) => { H.q = e.target.value; reload(); };
    $("#thRes").onchange = (e) => { H.result = e.target.value; reload(); };
    $("#thTeam").onchange = (e) => { H.team = e.target.value; reload(); };
    $("#thDept").onchange = (e) => { H.dept = e.target.value; reload(); };
    $("#thFrom").onchange = (e) => { H.from = e.target.value; reload(); };
    $("#thTo").onchange = (e) => { H.to = e.target.value; reload(); };
    $("#thMine").onchange = (e) => { H.mine = e.target.checked; reload(); };
    $("#thView").onchange = (e) => { H.view = e.target.value; paint(body); };
    $("#thQuick").onchange = (e) => { const v = e.target.value; if (!v) return; H.to = today(); H.from = v === "all" ? "" : daysAgo(Number(v)); if (v === "all") H.to = ""; $("#thFrom").value = H.from; $("#thTo").value = H.to; e.target.value = ""; reload(); };
    $("#thExport").onclick = (e) => { e.preventDefault(); location.href = "/api/todo-history/export?" + qs(); };
    fetchRows(body);
  };

  async function fetchRows(body) {
    body.innerHTML = `<div class="muted" style="padding:20px">Loading…</div>`;
    try {
      const d = await api("/api/todo-history?" + qs());
      H.rows = d.rows; H.truncated = d.truncated; H.limit = d.limit;
      const fill = (id, vals, cur, all) => { const el = $(id); if (!el) return; el.innerHTML = `<option value="">${all}</option>` + vals.map((v) => `<option ${v === cur ? "selected" : ""}>${esc(v)}</option>`).join(""); };
      fill("#thTeam", d.teams || [], H.team, "All teams"); fill("#thDept", d.depts || [], H.dept, "All departments");
      paint(body);
    } catch (e) { body.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  }

  const rowTr = (r) => {
    const [lbl, cls] = RES[r.result] || RES.OK;
    return `<tr class="clickable-row" onclick="location.hash='${mpsHash({ ticket_code: r.ticket_code, id: r.mps_id })}'">
      <td style="white-space:nowrap">${fdt(r.created_at)}</td>
      <td class="mono">${esc(r.ticket_code)}</td>
      <td class="ttl" title="${esc(r.title || "")}">${esc(r.title || r.model_name || "")}</td>
      <td>${esc(r.pic_name || "")}${r.on_behalf ? ` <span class="chip" title="Decided by ${esc(r.actor_name || "")}">on behalf</span>` : ""}<div class="muted">${esc(r.team_name || "")}</div></td>
      <td>${esc(r.dept_name || "")}</td>
      <td><span class="pill ${cls}">${lbl}</span>${r.took_days != null ? `<div class="muted">${r.took_days}d to answer</div>` : ""}</td>
      <td class="muted hist-note">${(r.comment || "").replace(/<[^>]+>/g, " ").trim().slice(0, 90)}</td></tr>`;
  };
  const head = `<thead><tr><th>When</th><th>MPS</th><th>Title</th><th>PIC / Team</th><th>Dept</th><th>Result</th><th>Note</th></tr></thead>`;

  function paint(body) {
    const rows = H.rows;
    if (!rows.length) { body.innerHTML = `<div class="empty"><div class="ico">📜</div>No decisions found for these filters.</div>`; return; }
    const n = (k) => rows.filter((r) => r.result === k).length;
    const avg = (() => { const v = rows.filter((r) => r.took_days != null).map((r) => Number(r.took_days)); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : "—"; })();
    const sum = `<div class="flex" style="margin:4px 0 10px;flex-wrap:wrap"><span class="pill OK">${n("OK")} approved</span><span class="pill NG">${n("NG")} rejected</span>
      <span class="pill DRAFT">${n("REVOKE")} revoked</span><span class="muted">· average answer time ${avg} days</span>
      ${H.truncated ? `<span class="chip warn">Showing the newest ${H.limit} — narrow the dates or export</span>` : ""}</div>`;
    if (H.view === "timeline") { body.innerHTML = sum + `<div class="table-wrap"><table>${head}<tbody>${rows.map(rowTr).join("")}</tbody></table></div>`; return; }
    const m = new Map();
    rows.forEach((r) => { const k = r.pic_id || r.pic_sso; if (!m.has(k)) m.set(k, { name: r.pic_name, sso: r.pic_sso, team: r.team_name, items: [] }); m.get(k).items.push(r); });
    body.innerHTML = sum + [...m.values()].sort((a, b) => b.items.length - a.items.length).map((p) => `<details class="person-card"><summary>
      <div class="pc-name"><b>${esc(p.name)}</b> <span class="muted mono">${esc(p.sso || "")}</span><div class="muted">${esc(p.team || "")}</div></div>
      <div class="pc-pills"><span class="pill OK">${p.items.filter((i) => i.result === "OK").length} approved</span>
        ${p.items.some((i) => i.result === "NG") ? `<span class="pill NG">${p.items.filter((i) => i.result === "NG").length} rejected</span>` : ""}</div></summary>
      <div class="table-wrap"><table>${head}<tbody>${p.items.map(rowTr).join("")}</tbody></table></div></details>`).join("");
  }
})();
