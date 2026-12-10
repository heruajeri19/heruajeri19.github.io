/* ext-remind.js — PATCH 2026-11-23: remind one person / a team / everyone shown about the MPS they still have to approve.
 * One e-mail per person, listing every pending MPS with the MPS link and the file link. Opened from Team To-Do. */
"use strict";
(function () {
  const X = (window.MPSX = window.MPSX || {});
  let CUR = null;

  /* ---------------------------------------------------------------- Outlook app / Outlook Web / Teams drafts (PATCH 2026-11-25) */
  const MAX_URL = 1900;                       // keeps the link under what mail clients / browsers accept
  const enc = encodeURIComponent;
  const OWA = "https://outlook.office.com/mail/deeplink/compose";
  const TEAMS = "https://teams.microsoft.com/l/chat/0/0";
  const okMail = (e) => /^[^\s@,;<>?&#%"']+@[^\s@,;<>?&#%"']+\.[^\s@,;<>?&#%"']+$/.test(String(e || "").trim());
  const qAddr = (e) => String(e).trim().replace(/\+/g, "%2B");

  /** Longest list of MPS (from the top = most urgent first) that still fits in one link. kind: app | web | teams */
  function buildDraft(r, kind, message) {
    const d = r.draft;
    if (!d || !okMail(r.email)) return { ok: false };
    // Teams only turns a link into a clickable one when a space follows it, so every link gets a trailing space
    const lines = kind === "teams" ? d.short.map((x) => x.replace(/(https?:\/\/\S+)$/, "$1 ")) : d.lines;
    const sep = kind === "teams" ? "\n\n" : "\r\n\r\n";
    const msg = String(message || "").replace(/\r\n?/g, "\n").trim();
    const make = (k) => {
      const more = k < lines.length ? `${sep}… and ${lines.length - k} more — see all of them in My Approvals: ${d.more_link}${kind === "teams" ? " " : ""}` : "";
      let text, url;
      if (kind === "teams") {
        text = [d.teams_intro, msg, lines.slice(0, k).join(sep) + more].filter(Boolean).join("\n\n");
        url = `${TEAMS}?users=${qAddr(r.email)}&message=${enc(text)}`;
      } else {
        text = (d.head_pre + (msg ? "\n" + msg + "\n" : "") + "\n" + lines.slice(0, k).join(sep) + more + sep + d.tail).replace(/\r?\n/g, "\r\n");
        url = kind === "web"
          ? `${OWA}?to=${qAddr(r.email)}&subject=${enc(d.subject)}&body=${enc(text)}`
          : `mailto:${String(r.email).trim()}?subject=${enc(d.subject)}&body=${enc(text)}`;
      }
      return { url, shown: k };
    };
    let k = lines.length, cur = make(k);
    while (cur.url.length > MAX_URL && k > 1) { k--; cur = make(k); }
    return { ok: true, url: cur.url, shown: cur.shown, total: lines.length, tooLong: cur.url.length > MAX_URL };
  }
  function openUrl(url, newTab) {
    if (!newTab) {                            // an anchor click keeps this single-page app untouched
      const a = document.createElement("a");
      a.href = url; a.style.display = "none"; document.body.appendChild(a); a.click(); a.remove();
      return true;
    }
    const w = window.open(url, "_blank");
    if (!w) { toast("The browser blocked the new tab — allow pop-ups for this site and try again.", true); return false; }
    try { w.opener = null; } catch (_) { /* ignore */ }
    return true;
  }
  function openDraft(r, kind, message) {
    const b = buildDraft(r, kind, message);
    if (!b.ok) return toast(`No e-mail address on record for ${r.name}.`, true);
    if (b.tooLong) return toast("The message is too long for a link — shorten the optional message.", true);
    if (!openUrl(b.url, kind !== "app")) return;
    const cut = b.shown < b.total ? ` (list shortened: ${b.shown} of ${b.total} MPS, the rest is behind a link)` : "";
    toast(kind === "teams" ? `Teams chat opened with ${r.name} — press Enter to send.${cut}`
      : `Outlook draft opened for ${r.name} — review it, then click Send.${cut}`, !!cut);
  }

  X.openRemind = async function (target) {
    CUR = { user_ids: target.user_ids || [], team: target.team || "", label: target.label || "", message: "" };
    modal(`📧 Remind — ${esc(CUR.label || "selected")}`, `<div class="muted">Preparing the reminder…</div>`, null, true);
    await load();
  };

  async function load(pickUser) {
    let p;
    try { p = await api("/api/remind/preview", { method: "POST", body: { user_ids: CUR.user_ids, team: CUR.team, message: CUR.message, preview_user_id: pickUser || 0 } }); }
    catch (e) { closeModal(); return toast(e.message, true); }
    if (!p.recipients.length) { closeModal(); return toast("Nobody in this selection has a pending MPS.", true); }
    const rec = p.recipients.map((r) => `<tr class="${r.ok ? "" : "pf-lock"}">
      <td><a href="#" data-prev="${r.user_id}"><b>${esc(r.name)}</b></a> <span class="muted mono">${esc(r.sso || "")}</span></td>
      <td class="muted">${esc(r.team || "")}</td>
      <td><span class="pill PENDING">${r.count}</span>${r.overdue ? ` <span class="pill overdue">${r.overdue} overdue</span>` : ""}</td>
      <td class="muted">${r.ok ? esc(r.email) : `<span class="chip warn">${esc(r.reason || "no e-mail")}</span>`}</td>
      <td class="rm-drafts"><button type="button" class="btn sm" data-draft="app:${r.user_id}" title="Outlook app draft" ${r.draft ? "" : "disabled"}>✉</button>
        <button type="button" class="btn sm" data-draft="web:${r.user_id}" title="Outlook Web draft" ${r.draft ? "" : "disabled"}>🌐</button>
        <button type="button" class="btn sm" data-draft="teams:${r.user_id}" title="Teams chat" ${r.draft ? "" : "disabled"}>💬</button></td></tr>`).join("");
    const okN = p.recipients.filter((r) => r.ok).length;
    const sampleRec = p.sample ? p.recipients.find((r) => r.user_id === p.sample.user_id) : null;
    const sampleId = sampleRec ? sampleRec.user_id : 0;
    const sampleMeta = p.sample ? `<div class="muted" style="margin:10px 0 4px">Preview of the mail (${esc(p.sample.subject)})</div>
      <iframe id="rmFrame" style="width:100%;height:300px;border:1px solid var(--line,#ddd);border-radius:8px;background:#fff"></iframe>` : "";
    const blocked = !p.can_send ? `<div class="chip warn" style="margin:8px 0;display:block">${p.blocked === "MAIL_MODE_OFF"
      ? "E-mail sending is OFF (Admin → Email Automation). You can still copy the text or open an Outlook / Teams draft below."
      : p.blocked === "MANUAL_DISABLED" ? "Manual reminders are switched off by an Administrator." : "Nobody here has a usable e-mail address."}</div>` : "";
    const modeNote = p.mode === "TEST" ? `<div class="chip warn" style="display:block;margin:8px 0">TEST mode — mails go to the test mailbox, not to the real people.</div>` : "";
    $("#modalBody").innerHTML = `
      ${p.only_mine ? `<div class="muted" style="margin-bottom:8px">Only MPS that <b>you</b> own are included.</div>` : ""}
      <div class="muted">${p.recipients.length} person(s) · ${p.total_mps} pending MPS · ${okN} can be e-mailed${p.cc && p.cc.length ? ` · Cc: ${esc(p.cc.join(", "))}` : ""}</div>
      ${blocked}${modeNote}
      <div class="table-wrap" style="max-height:26vh;overflow:auto;margin-top:8px"><table><thead><tr><th>Person</th><th>Team</th><th>Pending</th><th>E-mail</th><th>Draft</th></tr></thead><tbody>${rec}</tbody></table></div>
      <div class="field" style="margin-top:10px"><label>Optional message at the top of the mail</label>
        <input id="rmMsg" maxlength="1000" placeholder="e.g. Please finish before Friday's MP review." value="${esc(CUR.message)}"></div>
      ${sampleMeta}
      <div id="rmResult"></div>
      <div class="flex" style="margin-top:14px;flex-wrap:wrap">
        <button class="btn primary" id="rmSend" ${p.can_send ? "" : "disabled"}>📧 Send ${okN} mail${okN === 1 ? "" : "s"}</button>
        <button class="btn" id="rmRefresh">↻ Update preview</button>
        <button class="btn" id="rmCopy">📋 Copy text</button>
        <button class="btn" onclick="closeModal()">Close</button></div>
      <div class="flex" style="margin-top:10px;flex-wrap:wrap;align-items:center">
        <button class="btn" data-draft="app:${sampleId}" ${sampleRec && sampleRec.draft ? "" : "disabled"}>✉ Outlook app draft</button>
        <button class="btn" data-draft="web:${sampleId}" ${sampleRec && sampleRec.draft ? "" : "disabled"}>🌐 Outlook Web draft</button>
        <button class="btn" data-draft="teams:${sampleId}" ${sampleRec && sampleRec.draft ? "" : "disabled"}>💬 Teams chat</button>
        ${sampleRec ? `<span class="muted">for ${esc(sampleRec.name)}${p.recipients.length > 1 ? " (the person shown in the preview) — use the ✉ 🌐 💬 buttons in the table for the others" : ""}</span>` : ""}</div>`;
    $$("#modalBody [data-draft]").forEach((b) => (b.onclick = () => {
      const [kind, uid] = b.dataset.draft.split(":");
      const r = p.recipients.find((x) => x.user_id === Number(uid));
      if (r) openDraft(r, kind, ($("#rmMsg") || {}).value || "");
    }));
    if (p.sample) { const fr = $("#rmFrame"); fr.srcdoc = p.sample.html; }
    $$("#modalBody [data-prev]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); CUR.message = $("#rmMsg").value; load(Number(a.dataset.prev)); }));
    $("#rmRefresh").onclick = () => { CUR.message = $("#rmMsg").value; load(p.sample && p.sample.user_id); };
    $("#rmCopy").onclick = async () => {
      const txt = (p.drafts || []).map((d) => `To: ${d.email}\nSubject: ${d.subject}\n\n${d.text}`).join("\n\n----------------------------------------\n\n");
      try { await navigator.clipboard.writeText(txt); toast("Copied " + (p.drafts || []).length + " draft(s)"); } catch (_) { toast("Could not copy — select the text manually", true); }
    };
    $("#rmSend").onclick = async () => {
      CUR.message = $("#rmMsg").value;
      if (!confirm(`Send ${okN} reminder mail(s) now?`)) return;
      $("#rmSend").disabled = true;
      try {
        const r = await api("/api/remind/send", { method: "POST", body: { user_ids: CUR.user_ids, team: CUR.team, message: CUR.message } });
        $("#rmResult").innerHTML = `<div class="card" style="margin-top:10px"><b>${r.sent} sent</b>${r.failed ? ` · <span style="color:var(--danger,#c0392b)">${r.failed} failed</span>` : ""}
          ${r.results.filter((x) => !x.ok).map((x) => `<div class="muted">${esc(x.name)}: ${esc(x.error)}</div>`).join("")}
          ${(r.skipped || []).map((x) => `<div class="muted">skipped ${esc(x.name)}: ${esc(x.reason)}</div>`).join("")}</div>`;
        toast(`${r.sent} reminder(s) sent`);
      } catch (e) { toast(e.message, true); $("#rmSend").disabled = false; }
    };
  }
})();
