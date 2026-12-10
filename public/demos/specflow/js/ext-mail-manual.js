/* MPS-MAIL-MANUAL-2026-11 — card "Manual reminders" on the Admin > Email Automation page (loaded after ext-mail.js). */
(() => {
  "use strict";
  const E = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const $ = (x) => document.getElementById(x);
  let busy = false;
  function sw(id, on, label, hint) { return `<label style="display:flex;align-items:flex-start;gap:9px;padding:6px 0"><input type="checkbox" id="${id}" ${on ? "checked" : ""} style="width:auto;flex:none;margin:3px 0 0"><span><b>${E(label)}</b>${hint ? `<span class="muted" style="display:block;font-size:12px">${E(hint)}</span>` : ""}</span></label>`; }
  async function inject() {
    if (busy || $("mailManualCard") || !$("mailSave")) return;
    busy = true;
    try {
      const d = await api("/api/mail-manual"); if ($("mailManualCard") || !$("mailSave")) return;
      const s = d.settings, opts = '<option value="">— Not set —</option>' + d.users.map((u) => `<option value="${u.id}" ${Number(s.part_leader_user_id) === Number(u.id) ? "selected" : ""}>${E(u.full_name)} — ${E(u.email)}</option>`).join("");
      const card = document.createElement("div"); card.className = "card mail-card"; card.id = "mailManualCard";
      card.innerHTML = `<h3>Manual reminders <span class="muted" style="font-weight:400">— "Notify pending" and the ✉ button in a ticket</span></h3>
        <div class="muted" style="margin-bottom:8px">Follows the Mode above: <b>OFF</b> keeps the Outlook draft, <b>TEST</b> sends only to the test recipient, <b>LIVE</b> sends to the pending PIC. Current mode: <b>${E(d.mode)}</b>.</div>
        ${sw("mmEnabled", s.enabled, "Send directly from MPS (instead of an Outlook draft)", "Untick to always use the Outlook draft for manual reminders, even in LIVE.")}
        ${sw("mmOwner", s.owner_cc, "CC the ticket's Manual PIC (owner)", "The sender of the reminder also gets a copy; replies go to the Manual PIC.")}
        <div class="mail-row"><b>Part Leader (Manual)</b><select id="mmPl">${opts}</select></div>
        <div class="mail-row"><b>Email override</b><input id="mmPlo" value="${E(s.part_leader_email_override)}" placeholder="Optional — used instead of the user's email"></div>
        <div class="muted" style="margin:8px 0">Always CC'd on manual reminders. The Part Leader of each pending PIC's Team (table above) is CC'd too. Currently: <b>${E(s.part_leader_name || "—")}</b>${s.part_leader_email ? ` (${E(s.part_leader_email)})` : ""}.</div>
        <button class="btn primary" id="mmSave">Save manual reminder settings</button>`;
      const anchor = $("mailSave").closest(".card") || $("mailSave").parentNode;
      anchor.parentNode.insertBefore(card, anchor.nextSibling);
      $("mmSave").onclick = async () => {
        try {
          await api("/api/mail-manual", { method: "PUT", body: { enabled: String($("mmEnabled").checked), owner_cc: String($("mmOwner").checked), part_leader_user_id: $("mmPl").value, part_leader_email_override: $("mmPlo").value.trim() } });
          toast("Manual reminder settings saved"); card.remove(); inject();
        } catch (e) { toast(e.message, true); }
      };
    } catch (e) { /* not an admin or the API is unavailable: the page works without this card */ }
    finally { busy = false; }
  }
  const main = () => $("main");
  let t = 0;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(inject, 60); }).observe(document.body, { childList: true, subtree: true });
  inject();
})();
