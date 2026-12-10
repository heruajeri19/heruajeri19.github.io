/* ext-share.js — PATCH 2026-11-25
 *  (1) All MPS: new "File" column (between P/N and Title) = the latest approval file of the MPS, clickable.
 *  (2) MPS page → Documents: "🔗 Share file to other MPS" — pick MPS in a dropdown (search + Select all) and copy one document row
 *      (file name, link, Rev) to the same event row of all of them in one step.
 * Loaded after ext-approval.js / ext-notify.js. app.js is not modified; this file wraps listRowHtml and viewDetail. */
"use strict";
(function () {
  const X = (window.MPSX = window.MPSX || {});

  /* ================================================================ (1) All MPS: File column */
  (function addFileColumn() {
    if (typeof LIST_COLS === "undefined" || LIST_COLS.some((c) => c.key === "file_label")) return;
    const at = LIST_COLS.findIndex((c) => c.key === "part_no");
    LIST_COLS.splice(at < 0 ? 1 : at + 1, 0, { key: "file_label", label: "File", type: "text" });
  })();

  const fileCell = (t) => {
    const label = String(t.file_label || "").trim();
    if (!label) return `<td class="muted">—</td>`;
    const u = safeUrl(t.file_link);
    const tip = esc(label + (t.file_rev ? `  (Rev ${t.file_rev})` : ""));
    return u
      ? `<td class="mono sh-file" title="${tip}"><a href="${esc(u)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">${esc(label)} ↗</a></td>`
      : `<td class="mono sh-file" title="${tip}">${esc(label)}</td>`;
  };
  const origRow = window.listRowHtml;
  window.listRowHtml = function (t) {
    const h = origRow(t);
    const i = h.indexOf("</td>", h.indexOf("</td>") + 5);   // end of the 2nd cell (P/N)
    return i < 0 ? h : h.slice(0, i + 5) + fileCell(t) + h.slice(i + 5);
  };

  /* ================================================================ (2) Documents: share file to other MPS */
  const ymd = (v) => (v ? String(v).slice(0, 10) : "");
  let SH = null;

  async function openShare(t, docs) {
    const usable = docs.filter((d) => String(d.file_label || "").trim() || String(d.file_link || "").trim());
    if (!usable.length) return toast("This MPS has no file in its Documents yet.", true);
    SH = { t, docs: usable, rows: [], all: false, closed: false, sel: new Set(), q: "" };
    modal(`🔗 Share file — ${t.ticket_code}`, `<div class="muted">Loading MPS list…</div>`, null, true);
    await loadRows();
  }

  async function loadRows() {
    try {
      const r = await api(`/api/mps-share/candidates?source_id=${SH.t.id}${SH.all ? "&all=1" : ""}`);
      SH.rows = r.rows || [];
    } catch (e) { closeModal(); return toast(e.message, true); }
    SH.sel = new Set();
    paint();
  }

  const curDoc = () => SH.docs.find((d) => String(d.id) === String(SH.docId)) || SH.docs[0];
  const hasEvent = (row, ev) => (row.docs || []).some((d) => String(d.event_type || "").toUpperCase() === String(ev || "").toUpperCase());
  const eligible = (row) => row.can_edit && (SH.closed || row.status !== "CLOSED") && hasEvent(row, curDoc().event_type);
  const visibleRows = () => {
    const q = SH.q.trim().toLowerCase();
    return SH.rows.filter((r) => !q || `${r.ticket_code} ${r.title || ""} ${r.part_no || ""}`.toLowerCase().includes(q))
      .map((r, i) => ({ r, i, e: eligible(r) ? 0 : 1 })).sort((a, b) => a.e - b.e || a.i - b.i).map((x) => x.r);   // selectable ones first
  };

  function paint() {
    const d = curDoc();
    SH.docId = d.id;
    const docOpts = SH.docs.map((x) => `<option value="${x.id}" ${x.id === d.id ? "selected" : ""}>${esc(x.event_type || "")}${x.revision_number ? ` · Rev ${esc(x.revision_number)}` : ""} · ${esc(x.file_label || x.file_link)}</option>`).join("");
    const prev = document.getElementById("shPanel");
    const open = prev ? !prev.hidden : false;
    $("#modalBody").innerHTML = `
      <div class="muted" style="margin-bottom:10px">Copy the file below to the <b>same event row</b> of the MPS you select. Approvals are <b>not</b> reset;
        every change is written to each MPS's Approval Activity.</div>
      <div class="row">
        <div class="field" style="flex:2"><label>File to share (from ${esc(SH.t.ticket_code)})</label><select id="shDoc">${docOpts}</select></div>
        <div class="field" style="align-self:flex-end"><label class="check-inline"><input type="checkbox" id="shRev" ${SH.copyRev === false ? "" : "checked"}><span>Also copy Rev</span></label></div>
      </div>
      <div class="field"><label>To MPS</label>
        <button type="button" class="btn sh-dd" id="shToggle">${SH.sel.size ? `${SH.sel.size} MPS selected` : "Select MPS…"} ▾</button>
        <div id="shPanel" class="sh-panel" ${open ? "" : "hidden"}></div>
      </div>
      <div class="flex" style="flex-wrap:wrap;margin:6px 0">
        <label class="check-inline"><input type="checkbox" id="shAllPn" ${SH.all ? "checked" : ""}><span>Show MPS of other P/N too</span></label>
        <label class="check-inline"><input type="checkbox" id="shClosed" ${SH.closed ? "checked" : ""}><span>Include CLOSED MPS</span></label>
      </div>
      <div id="shResult"></div>
      <div class="flex" style="margin-top:14px"><button class="btn primary" id="shGo">Share to ${SH.sel.size || 0} MPS</button><button class="btn" onclick="closeModal()">Close</button></div>`;
    paintPanel();
    $("#shDoc").onchange = (e) => { SH.docId = e.target.value; SH.sel = new Set([...SH.sel].filter((id) => eligible(SH.rows.find((r) => r.id === id)))); paint(); };
    $("#shRev").onchange = (e) => { SH.copyRev = e.target.checked; };
    $("#shToggle").onclick = () => { const p = $("#shPanel"); p.hidden = !p.hidden; };
    $("#shAllPn").onchange = (e) => { SH.all = e.target.checked; loadRows(); };
    $("#shClosed").onchange = (e) => { SH.closed = e.target.checked; SH.sel = new Set([...SH.sel].filter((id) => eligible(SH.rows.find((r) => r.id === id)))); paint(); };
    $("#shGo").onclick = apply;
  }

  function paintPanel() {
    const p = $("#shPanel");
    if (!p) return;
    const ev = curDoc().event_type;
    const vis = visibleRows();
    const elig = vis.filter(eligible);
    const nSel = elig.filter((r) => SH.sel.has(r.id)).length;
    const rows = vis.map((r) => {
      const ok = eligible(r);
      const why = !r.can_edit ? "🔒 not yours" : r.status === "CLOSED" && !SH.closed ? "CLOSED" : !hasEvent(r, ev) ? `no ${esc(ev || "")} row` : "";
      return `<label class="sh-row ${ok ? "" : "off"}"><input type="checkbox" data-id="${r.id}" ${SH.sel.has(r.id) ? "checked" : ""} ${ok ? "" : "disabled"}>
        <span class="mono">${esc(r.ticket_code)}</span><span class="sh-ttl" title="${esc(r.title || "")}">${esc(r.title || "")}</span>
        <span class="pill ${r.status}">${r.status}</span>${why ? `<span class="muted sh-why">${why}</span>` : ""}</label>`;
    }).join("") || `<div class="muted" style="padding:8px">No MPS found.</div>`;
    p.innerHTML = `<input type="text" id="shSearch" placeholder="Search MPS no / title / P/N…" value="${esc(SH.q)}" autocomplete="off">
      <label class="sh-row sh-all"><input type="checkbox" id="shSelAll"><b>Select all</b> <span class="muted">(${elig.length} possible)</span></label>
      <div class="sh-list">${rows}</div>`;
    const all = $("#shSelAll");
    all.checked = elig.length > 0 && nSel === elig.length;
    all.indeterminate = nSel > 0 && nSel < elig.length;
    all.onchange = () => { elig.forEach((r) => (all.checked ? SH.sel.add(r.id) : SH.sel.delete(r.id))); sync(); paintPanel(); };
    p.querySelectorAll(".sh-list input[data-id]").forEach((cb) => {
      cb.onchange = () => { const id = Number(cb.dataset.id); if (cb.checked) SH.sel.add(id); else SH.sel.delete(id); sync(); paintPanel(); };
    });
    const s = $("#shSearch");
    s.oninput = () => { SH.q = s.value; const pos = s.selectionStart; paintPanel(); const n = $("#shSearch"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) { /* ignore */ } };
  }
  function sync() {
    const tg = $("#shToggle"), go = $("#shGo");
    if (tg) tg.textContent = `${SH.sel.size ? SH.sel.size + " MPS selected" : "Select MPS…"} ▾`;
    if (go) go.textContent = `Share to ${SH.sel.size} MPS`;
  }

  async function apply() {
    const ids = [...SH.sel];
    if (!ids.length) return toast("Select at least one MPS", true);
    const d = curDoc();
    if (!confirm(`Copy "${d.file_label || d.file_link}" to ${ids.length} MPS?`)) return;
    const go = $("#shGo");
    go.disabled = true;
    try {
      const r = await api("/api/mps-share/apply", { method: "POST", body: { source_id: SH.t.id, doc_id: d.id, target_ids: ids, copy_rev: $("#shRev").checked, include_closed: SH.closed } });
      const bad = r.results.filter((x) => x.result === "skipped");
      $("#shResult").innerHTML = `<div class="card" style="margin-top:10px"><b>${r.updated} updated</b> · ${r.unchanged} already up to date · ${r.skipped} skipped
        ${bad.length ? `<div class="muted" style="margin-top:6px">${bad.map((x) => `${esc(x.ticket_code)}: ${esc(x.reason)}`).join("<br>")}</div>` : ""}</div>`;
      toast(`${r.updated} MPS updated`);
    } catch (e) { toast(e.message, true); }
    go.disabled = false;
  }

  /* ---------------------------------------------------------------- button on the MPS page */
  const origDetail = window.viewDetail;
  window.viewDetail = async function (idOrCode) {
    await origDetail(idOrCode);
    try {
      if (!isPic()) return;
      const v = document.getElementById("view");
      if (!v || (parseHash().seg[0] || "") !== "mps") return;
      const h3 = [...v.querySelectorAll(".card > h3")].find((h) => h.textContent.trim() === "Documents");
      if (!h3 || h3.querySelector("[data-share]")) return;
      const d = await api("/api/mps/" + encodeURIComponent(idOrCode));
      const t = d.ticket;
      if (!document.body.contains(h3)) return;                        // user already navigated away
      if (!(ME && t.created_by === ME.id) && !has("ADMIN")) return;   // only the owner / an Administrator
      if (!(d.documents || []).some((x) => String(x.file_label || x.file_link || "").trim())) return;
      h3.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:10px";
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn sm no-print"; b.dataset.share = "1";
      b.textContent = "🔗 Share file to other MPS";
      b.title = "Copy a file from this MPS to the same event row of other MPS in one step";
      b.onclick = () => openShare(t, d.documents || []);
      h3.appendChild(b);
    } catch (e) { console.warn("[share] detail:", e.message); }
  };
  X.openShare = openShare;
})();
