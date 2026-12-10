/* ext-approval.js — Remove Approval, Closed lock, Reopen.   PATCH 2026-11-03 (approval-flow)
 *
 * Loaded after ext-views.js. app.js is only touched at a few single lines (see apply-patch); everything else is here.
 * Relies on app.js globals: $, esc, api, toast, modal, closeModal, has, isPic, ME, commentEditorModal, decide, finalDecide,
 * openReassignModal, refreshCounts, route, parseHash, EDITING_STATUS, HISTORY_ACTION_LABEL. */
"use strict";
(function () {
  /* ---------------------------------------------------------------- history labels */
  if (typeof HISTORY_ACTION_LABEL !== "undefined") {
    HISTORY_ACTION_LABEL.REMOVE_APPROVER = "Approver removed";
    HISTORY_ACTION_LABEL.REOPEN = "MPS reopened";
  }

  const refresh = () => { try { refreshCounts(); } catch (_) { /* ignore */ } route(); };

  /* ---------------------------------------------------------------- Remove Approval */
  window.removeApproval = function (approvalId, ctx) {
    const c = ctx || {};
    const who = c.pic_name ? `${c.pic_name}${c.dept_name ? " (" + c.dept_name + ")" : ""}` : "this approver";
    commentEditorModal(`Remove ${who} — comment required`, true, async (comment) => {
      try {
        const r = await api(`/api/approvals/${approvalId}/remove`, { method: "POST", body: { comment } });
        closeModal();
        toast(`Removed ${r.removed} — recorded in Approval Activity`);
        refresh();
      } catch (e) { toast(e.message, true); }
    });
  };

  window.removeFinalApprover = function (mpsId, ctx) {
    const c = ctx || {};
    const who = c.approver_name ? `${c.approver_name} (final approver${c.stage ? ", stage " + c.stage : ""})` : "this final approver";
    commentEditorModal(`Remove ${who} — comment required`, true, async (comment) => {
      try {
        const r = await api(`/api/approvals/final/${mpsId}/remove`, { method: "POST", body: { user_id: c.user_id, stage: c.stage, comment } });
        closeModal();
        toast(`Removed ${r.removed} — recorded in Approval Activity`);
        refresh();
      } catch (e) { toast(e.message, true); }
    });
  };

  /* Approval Matrix "Action" menu.  canRm / isAdm are passed by the detail page; callers that pass nothing
   * (e.g. Team To-Do "More") keep the old behaviour: the assignee and Administrators get Approve / Reject / Reassign. */
  window.openApprovalAction = function (approvalId, ctx, canRm, isAdm) {
    const c = ctx || {};
    const own = !!c.own;
    const admin = isAdm === undefined ? has("ADMIN") : !!isAdm;
    const mayAct = own || admin;
    const rm = !!canRm;
    modal("Approval Action", `
      <div class="muted" style="margin-bottom:14px">
        ${c.ticket_code ? `<b>${esc(c.ticket_code)}</b>` : ""}${c.dept_name ? ` · ${esc(c.dept_name)}` : ""}
        ${!own && c.pic_name ? `<br>Assigned to <b>${esc(c.pic_name)}</b>${admin ? " — as Administrator you can reject this on their behalf or reassign it; only they can approve it." : ""}` : ""}
      </div>
      <div class="action-choices">
        ${own ? `<button class="btn ok" id="actOK">✅ Approve (OK)</button>` : ""}
        ${mayAct ? `<button class="btn danger" id="actNG">❌ ${own ? "Reject (NG)" : "Reject (Administrator override)"}</button>
          <button class="btn" id="actRe">⇄ Reassign to someone else</button>` : ""}
        ${rm ? `<button class="btn danger" id="actRm">🗑 Remove approval</button>` : ""}
      </div>
      ${mayAct ? `<div class="muted" style="margin-top:12px">Reassign moves this approval permanently to another person —
        they become the approver of record and it leaves the current holder's list.</div>` : ""}
      ${rm ? `<div class="muted" style="margin-top:8px">Remove approval takes this person off the MPS. A comment is required and it is
        recorded in the Approval Activity.</div>` : ""}
      <div class="flex" style="margin-top:14px"><button class="btn" onclick="closeModal()">Cancel</button></div>`,
      () => {
        if ($("#actOK")) $("#actOK").onclick = () => { closeModal(); decide(approvalId, "OK"); };
        if ($("#actNG")) $("#actNG").onclick = () => { closeModal(); decide(approvalId, "NG", !own); };
        if ($("#actRe")) $("#actRe").onclick = () => { closeModal(); openReassignModal(approvalId, c); };
        if ($("#actRm")) $("#actRm").onclick = () => { closeModal(); removeApproval(approvalId, c); };
      });
  };

  /* Final Approval "Action" menu. */
  window.openFinalAction = function (mpsId, ctx, canRm, isAdm, isActive) {
    const c = ctx || {};
    const own = !!c.own;
    const admin = isAdm === undefined ? has("ADMIN") : !!isAdm;
    const active = isActive === undefined ? true : !!isActive;
    const rm = !!canRm;
    modal("Final Approval Action", `
      <div class="muted" style="margin-bottom:14px">${c.ticket_code ? `<b>${esc(c.ticket_code)}</b>` : ""}
        ${!own && c.approver_name ? `<br>Assigned to <b>${esc(c.approver_name)}</b>${admin && active ? " — as Administrator you can reject on their behalf; only they can approve it." : ""}` : ""}
        ${!active ? `<br>This stage has not started yet.` : ""}</div>
      <div class="action-choices">
        ${active && own ? `<button class="btn ok" id="factOK">✅ Approve (OK)</button>` : ""}
        ${active && (own || admin) ? `<button class="btn danger" id="factNG">❌ ${own ? "Reject (NG)" : "Reject (Administrator override)"}</button>` : ""}
        ${rm ? `<button class="btn danger" id="factRm">🗑 Remove approval</button>` : ""}
      </div>
      ${rm ? `<div class="muted" style="margin-top:12px">Remove approval takes this final approver off the MPS. A comment is required and it is
        recorded in the Approval Activity.</div>` : ""}
      <div class="flex" style="margin-top:14px"><button class="btn" onclick="closeModal()">Cancel</button></div>`,
      () => {
        if ($("#factOK")) $("#factOK").onclick = () => { closeModal(); finalDecide(mpsId, "OK"); };
        if ($("#factNG")) $("#factNG").onclick = () => { closeModal(); finalDecide(mpsId, "NG", own ? null : c.user_id); };
        if ($("#factRm")) $("#factRm").onclick = () => { closeModal(); removeFinalApprover(mpsId, c); };
      });
  };

  /* ---------------------------------------------------------------- Reopen + REOPENED badge (MPS detail page) */
  const BADGE_STYLE = "background:#6a1b9a;color:#fff";
  const badgeHtml = () => ` <span class="pill reopen-badge" style="${BADGE_STYLE}" title="This MPS was closed and reopened">REOPENED</span>`;

  window.openReopenModal = function (id, code) {
    commentEditorModal(`Reopen ${code} — comment required`, true, async (comment) => {
      try {
        const r = await api(`/api/mps/${id}/reopen`, { method: "POST", body: { comment } });
        closeModal();
        toast(`Reopened as Apprv Rev-${r.revision}. Use Edit to add the new approver, then Resolve.`);
        refresh();
      } catch (e) { toast(e.message, true); }
    });
  };

  async function enhanceDetail(idOrCode) {
    const v = document.getElementById("view");
    if (!v || (parseHash().seg[0] || "") !== "mps") return;
    const d = await api("/api/mps/" + encodeURIComponent(idOrCode));
    const t = d.ticket;
    const h3 = v.querySelector(".card h3");
    if (!h3 || !String(h3.textContent).includes(t.ticket_code)) return; // user already navigated away
    if (t.is_reopened && t.status !== "CLOSED" && !v.querySelector(".reopen-badge")) {
      const pill = h3.querySelector(".pill");
      if (pill) pill.insertAdjacentHTML("afterend", badgeHtml());
    }
    const canReopen = t.status === "CLOSED" && (has("ADMIN") || (isPic() && ME && t.created_by === ME.id));
    const bar = v.querySelector(".flex.no-print");
    if (canReopen && bar && !document.getElementById("aReopen")) {
      bar.insertAdjacentHTML("beforeend", `<button class="btn" id="aReopen" title="Reopen this closed MPS to add an approver">↻ Reopen</button>`);
      document.getElementById("aReopen").onclick = () => openReopenModal(t.id, t.ticket_code);
    }
  }

  const origDetail = window.viewDetail;
  window.viewDetail = async function (idOrCode) {
    await origDetail(idOrCode);
    try { await enhanceDetail(idOrCode); } catch (e) { console.warn("[approval-flow] detail:", e.message); }
  };

  /* ---------------------------------------------------------------- All MPS list: REOPENED badge */
  const origRow = window.listRowHtml;
  window.listRowHtml = function (t) {
    let h = origRow(t);
    if (t && t.is_reopened && t.status !== "CLOSED") {
      const pill = `<span class="pill ${t.status}">${t.status}</span>`;
      h = h.replace(pill, pill + badgeHtml());
    }
    return h;
  };

  /* ---------------------------------------------------------------- Edit page of a CLOSED MPS: approvers are locked */
  function lockClosedEdit() {
    if (typeof EDITING_STATUS === "undefined" || EDITING_STATUS !== "CLOSED") return;
    ["btnAddDept", "btnImportAssign"].forEach((id) => { const b = document.getElementById(id); if (b) b.disabled = true; });
    document.querySelectorAll("#assignBody .p-input, #finalPicker .p-input").forEach((i) => {
      i.disabled = true; i.placeholder = "Locked — Reopen the MPS to change approvers";
    });
    const body = document.getElementById("assignBody");
    if (body && !document.getElementById("closedLockNote")) {
      body.insertAdjacentHTML("beforebegin",
        `<div class="banner warn" id="closedLockNote" style="margin-bottom:10px"><span class="ico">🔒</span> This MPS is <b>CLOSED</b> — approvers are locked.
          Use <b>Reopen</b> on the MPS page to add an approver (all final approvers then approve again).</div>`);
    }
  }
  const origCreate = window.viewCreate;
  window.viewCreate = async function (editId, copyId, presetPn) {
    await origCreate(editId, copyId, presetPn);
    try { if (editId) lockClosedEdit(); } catch (e) { console.warn("[approval-flow] closed lock:", e.message); }
  };
})();
