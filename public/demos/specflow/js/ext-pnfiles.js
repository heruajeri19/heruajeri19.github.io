/* ext-pnfiles.js — PATCH 2026-11-23: update the approval FILE of every MPS of one P/N in one step (P/N List → 📎 Files). */
"use strict";
(function () {
  const X = (window.MPSX = window.MPSX || {});
  const ymd = (v) => (v ? String(v).slice(0, 10) : "");

  window.openPnFiles = async function (partNo) {
    let d;
    try { d = await api("/api/pn-files?part_no=" + encodeURIComponent(partNo)); } catch (e) { return toast(e.message, true); }
    if (!d.found || !d.rows.length) return toast("This P/N has no MPS yet.", true);
    const rows = d.rows;
    const docOf = (r) => (r.docs || []).map((x) => `<div class="pf-doc"><span class="chip">${esc(x.event_type || "")}</span> ${esc(x.file_label || "—")}${x.revision_number ? ` <span class="muted">Rev ${esc(x.revision_number)}</span>` : ""}</div>`).join("") || `<span class="muted">no document</span>`;
    const tr = rows.map((r) => `<tr class="${r.can_edit ? "" : "pf-lock"}">
      <td><input type="checkbox" class="pf-ck" value="${r.id}" data-closed="${r.status === "CLOSED" ? 1 : 0}" ${r.can_edit && r.status !== "CLOSED" ? "checked" : ""} ${r.can_edit ? "" : "disabled"}></td>
      <td class="mono"><a href="${mpsHash(r)}" target="_blank" rel="noopener">${esc(r.ticket_code)}</a></td>
      <td>${esc(r.region || "")} ${esc(r.year || "")}</td>
      <td><span class="pill ${r.status}">${r.status}</span></td>
      <td>${docOf(r)}</td>
      <td class="muted">${esc(r.owner_name || "")}${r.can_edit ? "" : " 🔒"}</td></tr>`).join("");
    const evOpts = `<option value="">All document rows</option>` + (d.events || []).map((e) => `<option>${esc(e)}</option>`).join("");
    modal(`📎 Update files — ${d.part_no}`, `
      <div class="muted" style="margin-bottom:10px">${rows.length} MPS use this P/N. Fill only what changes — a blank field keeps the current value.
        Approvals are <b>not</b> reset; every change is written to each MPS's Approval Activity.</div>
      <div class="row">
        <div class="field"><label>File name</label><input id="pfLabel" placeholder="e.g. MFL05904572_REV05.pdf"></div>
        <div class="field"><label>File link</label><input id="pfLink" placeholder="https://…"></div>
        <div class="field"><label>Rev</label><input id="pfRev" placeholder="05" style="max-width:90px"></div>
        <div class="field"><label>Apply to</label><select id="pfEvent">${evOpts}</select></div>
      </div>
      <div class="flex" style="margin:4px 0 8px;flex-wrap:wrap">
        <label class="check-inline"><input type="checkbox" id="pfAll" checked><span>Select all</span></label>
        <label class="check-inline"><input type="checkbox" id="pfClosed"><span>Include CLOSED MPS</span></label>
        <span class="muted" id="pfCount"></span></div>
      <div class="table-wrap" style="max-height:38vh;overflow:auto"><table><thead><tr><th></th><th>MPS</th><th>Region / Year</th><th>Status</th><th>Current file</th><th>Owner</th></tr></thead><tbody>${tr}</tbody></table></div>
      <div id="pfResult"></div>
      <div class="flex" style="margin-top:14px"><button class="btn primary" id="pfGo">Update selected MPS</button><button class="btn" onclick="closeModal()">Close</button></div>`,
    () => {
      const cks = () => [...document.querySelectorAll(".pf-ck")];
      const count = () => { const n = cks().filter((c) => c.checked).length; $("#pfCount").textContent = `${n} selected`; };
      $("#pfAll").onchange = (e) => { const closed = $("#pfClosed").checked; cks().forEach((c) => { if (!c.disabled && (closed || c.dataset.closed !== "1")) c.checked = e.target.checked; }); count(); };
      $("#pfClosed").onchange = (e) => { if (!e.target.checked) cks().forEach((c) => { if (c.dataset.closed === "1") c.checked = false; }); count(); };
      cks().forEach((c) => (c.onchange = count)); count();
      $("#pfGo").onclick = async () => {
        const ids = cks().filter((c) => c.checked).map((c) => Number(c.value));
        if (!ids.length) return toast("Select at least one MPS", true);
        const body = { part_no: d.part_no, mps_ids: ids, file_label: $("#pfLabel").value.trim(), file_link: $("#pfLink").value.trim(),
          revision_number: $("#pfRev").value.trim(), event_type: $("#pfEvent").value, include_closed: $("#pfClosed").checked };
        if (!body.file_label && !body.file_link && !body.revision_number) return toast("Fill in a file name, link or Rev first", true);
        if (!confirm(`Update the file of ${ids.length} MPS of ${d.part_no}?`)) return;
        $("#pfGo").disabled = true;
        try {
          const r = await api("/api/pn-files/apply", { method: "POST", body });
          const bad = r.results.filter((x) => x.result === "skipped");
          $("#pfResult").innerHTML = `<div class="card" style="margin-top:10px"><b>${r.updated} updated</b> · ${r.unchanged} already up to date · ${r.skipped} skipped
            ${bad.length ? `<div class="muted" style="margin-top:6px">${bad.map((x) => `${esc(x.ticket_code)}: ${esc(x.reason)}`).join("<br>")}</div>` : ""}</div>`;
          toast(`${r.updated} MPS updated`);
        } catch (e) { toast(e.message, true); }
        $("#pfGo").disabled = false;
      };
    }, true);
  };
})();
