/* ext-compose.js — ONE place that writes the reminder message (plain text, HTML e-mail, Teams card).
 * PATCH (notify-confirm). Pure functions, no DOM / network.
 *   browser : window.MPSCompose      node : require("./public/js/ext-compose.js")  (also used by services/notify-send.js)
 * Input o: { ticket:{ticket_code,title,model_name,due,today}, approvers:[{full_name,sso_username,scope,kind,pending_days}],
 *            approver (Teams, single), link, sender, extra, listLimit }
 * text()/teamsText() are plain ASCII-friendly text for mailto: / Teams chat links; html()/teamsCard() are what the server sends. */
"use strict";
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MPSCompose = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const BRAND = "#A6192E";

  const str = (v) => (v == null ? "" : String(v));
  const oneLine = (s) => str(s).replace(/\s+/g, " ").trim();
  const esc = (s) => str(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const safeUrl = (u) => { const s = str(u).trim(); return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : ""; };
  const nameOf = (a) => oneLine(a && (a.full_name || a.sso_username)) || "colleague";
  const deptLabel = (a) => (a && a.kind === "FINAL" ? "Final Approval" : oneLine(a && a.scope) || "-");
  const uniq = (arr) => [...new Set(arr)];
  const daysText = (n) => { const v = Math.max(0, Number(n) || 0); return `${v} day${v === 1 ? "" : "s"}`; };
  const titleOf = (t) => oneLine(t && (t.title || t.model_name));

  /* ------------------------------------------------------------------ due date (plain YYYY-MM-DD, no timezone maths) */
  function dayNum(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str(s));
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 : null;
  }
  /** -> { day, late (days overdue, 0 if not), kind: "none" | "overdue" | "today" | "ok" } */
  function dueInfo(due, today) {
    if (!due) return { day: "", late: 0, kind: "none" };
    const day = str(due).slice(0, 10);
    const d = dayNum(due), t = dayNum(today);
    if (d == null || t == null) return { day, late: 0, kind: "ok" };
    const late = t - d;
    return { day, late: Math.max(0, late), kind: late > 0 ? "overdue" : late === 0 ? "today" : "ok" };
  }
  function dueLine(due, today) {
    const i = dueInfo(due, today);
    if (i.kind === "none") return "-";
    if (i.kind === "overdue") return `${i.day} (OVERDUE by ${i.late} day${i.late === 1 ? "" : "s"})`;
    if (i.kind === "today") return `${i.day} (due today)`;
    return i.day;
  }

  /* ------------------------------------------------------------------ subject */
  function subject(ticket, approvers) {
    const t = ticket || {};
    const depts = uniq((approvers || []).map(deptLabel));
    let title = titleOf(t);
    if (title.length > 110) title = title.slice(0, 107) + "...";
    return `[MPSRC Reminder] ${t.ticket_code}${title ? " – " + title : ""}${depts.length ? " (" + depts.join(", ") + ")" : ""}`;
  }

  /* ------------------------------------------------------------------ plain text (mailto: body) — ASCII separators, CRLF */
  function text(o) {
    const t = o.ticket || {}, a = o.approvers || [];
    const title = titleOf(t), sender = oneLine(o.sender), extra = str(o.extra).trim();
    const bar = "--------------------------------------------";
    const L = [];
    L.push(a.length === 1 ? `Hi ${nameOf(a[0])},` : "Hi all,", "");
    L.push("A friendly reminder: the MPS ticket below is still waiting for your approval.", "");
    L.push(bar);
    L.push(`Ticket     : ${t.ticket_code}${title ? " – " + title : ""}`);
    if (a.length === 1) L.push(`Department : ${deptLabel(a[0])}`);
    L.push(`Due date   : ${dueLine(t.due, t.today)}`);
    if (a.length === 1) {
      L.push(`Waiting    : ${daysText(a[0].pending_days)}`);
    } else {
      const lim = Math.max(1, Math.min(o.listLimit || a.length, a.length));
      L.push("Waiting    :");
      a.slice(0, lim).forEach((x) => L.push(`  - ${nameOf(x)} (${deptLabel(x)}) – ${daysText(x.pending_days)}`));
      if (lim < a.length) L.push(`  - … and ${a.length - lim} more`);
    }
    L.push(bar);
    if (o.link) L.push("", `Open the ticket: ${o.link}`);
    if (extra) L.push("", sender ? `Note from ${sender}:` : "Note:", extra);
    L.push("", "Please review it, then Approve or Reject in the MPS system.", "", "Thank you,");
    if (sender) L.push(sender);
    return L.join("\n").replace(/\n/g, "\r\n");
  }

  /* ------------------------------------------------------------------ Teams chat link text (one approver) */
  function teamsText(o) {
    const t = o.ticket || {}, a = o.approver || {};
    const title = titleOf(t);
    return [
      "🔔 Approval reminder",
      `Hi ${nameOf(a)}, ${t.ticket_code}${title ? " – " + title : ""} is still waiting for your approval.`,
      `Department: ${deptLabel(a)}`,
      `Due: ${dueLine(t.due, t.today)}`,
      `Waiting: ${daysText(a.pending_days)}`,
      o.link || "",
      str(o.extra).trim(),
    ].filter(Boolean).join("\n");
  }

  /* ------------------------------------------------------------------ HTML e-mail (table layout + inline CSS, safe for Outlook) */
  function badge(label, bg, fg) {
    return `<span style="display:inline-block;margin-left:8px;padding:2px 9px;border-radius:10px;background:${bg};color:${fg};font-size:12px;font-weight:700">${esc(label)}</span>`;
  }
  const dueBadge = (i) => i.kind === "overdue" ? badge(`OVERDUE by ${i.late} day${i.late === 1 ? "" : "s"}`, "#fee2e2", "#b91c1c")
    : i.kind === "today" ? badge("Due today", "#fef3c7", "#92400e") : "";
  const waitBadge = (n) => { const d = Math.max(0, Number(n) || 0); return d >= 5 ? ["#fee2e2", "#b91c1c"] : d >= 3 ? ["#fef3c7", "#92400e"] : ["#e5e7eb", "#374151"]; };

  function html(o) {
    const t = o.ticket || {}, a = o.approvers || [];
    const one = a.length === 1;
    const title = titleOf(t), sender = oneLine(o.sender), extra = str(o.extra).trim();
    const link = safeUrl(o.link);
    const di = dueInfo(t.due, t.today);
    const font = "font-family:'Segoe UI',Roboto,Arial,sans-serif";
    const row = (label, value) =>
      `<tr><td style="padding:7px 14px 7px 0;width:104px;color:#6b7280;font-size:13px;vertical-align:top;white-space:nowrap">${esc(label)}</td>` +
      `<td style="padding:7px 0;color:#111827;font-size:14px;font-weight:600">${value}</td></tr>`;
    const pill = (n) => { const [bg, fg] = waitBadge(n); return badge(daysText(n), bg, fg).replace("margin-left:8px;", ""); };

    let rows = row("Ticket", `${esc(t.ticket_code)}${title ? ` <span style="font-weight:400;color:#374151">– ${esc(title)}</span>` : ""}`);
    if (one) rows += row("Department", esc(deptLabel(a[0])));
    rows += row("Due date", `${esc(di.day || "-")}${dueBadge(di)}`);
    if (one) rows += row("Waiting", pill(a[0].pending_days));

    let table = "";
    if (!one) {
      const lim = Math.max(1, Math.min(o.listLimit || a.length, a.length));
      const th = (x, al) => `<th align="${al || "left"}" style="padding:8px 10px;background:#f3f4f6;color:#6b7280;font-size:12px;font-weight:600;border-bottom:1px solid #e5e7eb">${x}</th>`;
      const td = (x, al) => `<td align="${al || "left"}" style="padding:8px 10px;color:#111827;font-size:13px;border-bottom:1px solid #f1f5f9">${x}</td>`;
      table = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0 0;border:1px solid #e5e7eb;border-radius:6px;border-collapse:separate">` +
        `<tr>${th("Approver")}${th("Department")}${th("Waiting", "right")}</tr>` +
        a.slice(0, lim).map((x) => `<tr>${td(`<b>${esc(nameOf(x))}</b>`)}${td(esc(deptLabel(x)))}${td(pill(x.pending_days), "right")}</tr>`).join("") +
        (lim < a.length ? `<tr>${td(`<i>… and ${a.length - lim} more</i>`)}${td("")}${td("")}</tr>` : "") + `</table>`;
    }
    const note = extra
      ? `<div style="margin:18px 0 0;padding:12px 14px;background:#fff7ed;border-left:4px solid #f59e0b;border-radius:4px;color:#374151;font-size:14px;line-height:1.55">` +
        `<div style="font-size:11px;letter-spacing:.04em;color:#92400e;font-weight:700;margin-bottom:4px">${sender ? "NOTE FROM " + esc(sender.toUpperCase()) : "NOTE"}</div>${esc(extra).replace(/\n/g, "<br>")}</div>`
      : "";
    const cta = link
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 4px"><tr><td style="background:${BRAND};border-radius:6px">` +
        `<a href="${esc(link)}" style="display:inline-block;padding:11px 24px;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none">Open MPS ticket</a></td></tr></table>`
      : "";
    const foot = sender
      ? `Sent by <b>${esc(sender)}</b> through the MPS Approval System. You can reply to this e-mail to reach ${esc(sender)}.`
      : "Sent through the MPS Approval System.";

    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject(t, a))}</title></head>` +
      `<body style="margin:0;padding:0;background:#f3f4f6;${font}">` +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6"><tr><td align="center" style="padding:24px 12px">` +
      `<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e5e7eb;border-radius:10px;${font}">` +
      `<tr><td style="background:${BRAND};padding:18px 26px;border-radius:10px 10px 0 0;color:#ffffff"><div style="font-size:19px;font-weight:700">🔔 Approval reminder</div>` +
      `<div style="font-size:12px;opacity:.9;margin-top:2px">MPS Approval System</div></td></tr>` +
      `<tr><td style="padding:26px 26px 8px;color:#1f2937;font-size:14px;line-height:1.6">` +
      `<p style="margin:0 0 6px;font-size:16px;font-weight:600">Hi ${one ? esc(nameOf(a[0])) : "all"},</p>` +
      `<p style="margin:0 0 18px">A friendly reminder: the MPS ticket below is still waiting for your approval.</p>` +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border-left:4px solid ${BRAND};border-radius:4px"><tr><td style="padding:12px 16px">` +
      `<table role="presentation" cellpadding="0" cellspacing="0" width="100%">${rows}</table></td></tr></table>` +
      `${table}${note}${cta}` +
      `<p style="margin:16px 0 0;color:#4b5563">Please review it, then <b>Approve</b> or <b>Reject</b> in the MPS system.</p></td></tr>` +
      `<tr><td style="padding:16px 26px 22px;color:#9ca3af;font-size:12px;line-height:1.5">${foot}</td></tr>` +
      `</table></td></tr></table></body></html>`;
  }

  /* ------------------------------------------------------------------ Teams Adaptive Card (webhook envelope: works with Workflows webhooks) */
  function teamsCard(o) {
    const t = o.ticket || {}, a = o.approver || {};
    const title = titleOf(t), sender = oneLine(o.sender), extra = str(o.extra).trim();
    const di = dueInfo(t.due, t.today);
    const dueText = di.kind === "overdue" ? `${di.day} — ⚠ OVERDUE by ${di.late} day${di.late === 1 ? "" : "s"}`
      : di.kind === "today" ? `${di.day} — due today` : di.day || "-";
    const body = [
      { type: "TextBlock", text: "🔔 Approval reminder", weight: "Bolder", size: "Large", color: "Attention", wrap: true },
      { type: "TextBlock", text: `Hi **${nameOf(a)}**, this MPS ticket is still waiting for your approval.`, wrap: true },
      { type: "FactSet", facts: [
        { title: "Ticket", value: `${str(t.ticket_code)}${title ? " – " + title : ""}` },
        { title: "Department", value: deptLabel(a) },
        { title: "Due date", value: dueText },
        { title: "Waiting", value: daysText(a.pending_days) },
      ] },
    ];
    if (extra) body.push({ type: "Container", style: "emphasis", items: [
      { type: "TextBlock", text: sender ? `Note from ${sender}` : "Note", weight: "Bolder", size: "Small", wrap: true },
      { type: "TextBlock", text: extra, wrap: true },
    ] });
    body.push({ type: "TextBlock", text: sender ? `Sent by ${sender} via MPS Approval System` : "Sent via MPS Approval System", isSubtle: true, size: "Small", wrap: true });
    const card = { $schema: "http://adaptivecards.io/schemas/adaptive-card.json", type: "AdaptiveCard", version: "1.4", msteams: { width: "Full" }, body };
    const link = safeUrl(o.link);
    if (link) card.actions = [{ type: "Action.OpenUrl", title: "Open MPS ticket", url: link }];
    return { type: "message", attachments: [{ contentType: "application/vnd.microsoft.card.adaptive", contentUrl: null, content: card }] };
  }

  return { BRAND, esc, safeUrl, dueInfo, dueLine, daysText, nameOf, deptLabel, subject, text, teamsText, html, teamsCard };
});
