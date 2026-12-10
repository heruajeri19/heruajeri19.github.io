/* ext-notify.js — reminders with a REVIEW pop-up: preview the message, then "Yes" sends it (or opens the Outlook / Teams draft).
 * PATCH (notify-confirm; replaces notify-draft). Loaded after ext-views.js, ext-compose.js and ext-mailto.js. app.js is NOT modified;
 * like ext-core.js this file wraps two of its globals: openNotifyModal (the "Send reminder" modal) and viewDetail (adds ✉ and 💬 next to
 * every 🔔 in the Approval Matrix / Final Approval tables).
 *   Yes = send now      when the server can send (SMTP_HOST set / Teams webhook set)
 *   Yes = open a draft  otherwise: Outlook (mailto:) or the Teams 1:1 chat with the text filled in — you press Send there
 * Who may use it = who may use "Notify pending": the Manual PIC that owns the ticket, or an Administrator (the server decides). */
"use strict";
(function () {
  const M = window.MPSMail;
  if (!M) { console.warn("[notify-confirm] ext-mailto.js is not loaded — review buttons disabled"); return; }

  const fetchCtx = (mpsId) => api(`/api/mps/${mpsId}/pending-approvers`);
  const linkOf = (ctx) => (ctx.ticket && ctx.ticket.link) ||
    `${location.origin}${location.pathname}#/mps/${String((ctx.ticket && ctx.ticket.ticket_code) || "").toLowerCase()}`;
  const $id = (i) => document.getElementById(i);

  function openMailto(url) {
    const a = document.createElement("a");   // an anchor click keeps the single-page app (and its autosave) untouched
    a.href = url; a.style.display = "none";
    document.body.appendChild(a); a.click(); a.remove();
  }
  function openWindow(url) {
    const w = window.open(url, "_blank");
    if (!w) { toast("The browser blocked the new tab — allow pop-ups for this site and try again.", true); return false; }
    try { w.opener = null; } catch (_) { /* ignore */ }
    return true;
  }
  // "draft opened" is all we can know about drafts — the system never sees whether the e-mail / chat message was really sent
  function logOpened(mpsId, channel, people, subject) {
    api(`/api/mps/${mpsId}/notify-log`, { method: "POST", body: { channel, user_ids: people.map((p) => p.user_id), subject } })
      .catch((e) => console.warn("[notify-confirm] could not log:", e.message));
  }

  /* ---------------------------------------------------------------- drafts (fallback when the server cannot send) */
  function draftMail(ctx, people, message, client) {
    const d = M.buildMailDraft({
      ticket: ctx.ticket, owner: ctx.owner, approvers: people, message,
      link: linkOf(ctx), sender: ME && ME.fullName, client,
    });
    if (!d.ok) { toast(`No e-mail address on record for ${(d.skipped || []).join(", ") || "this approver"}.`, true); return false; }
    if (d.tooLong) { toast("The draft is too long for a mail link — shorten the extra message.", true); return false; }
    if (client === "web") { if (!openWindow(d.url)) return false; } else openMailto(d.url);
    logOpened(ctx.ticket.id, "MAILTO", people.filter((p) => d.to.includes(String(p.email).trim())), d.subject);
    const notes = [];
    if (d.skipped.length) notes.push(`no e-mail on record: ${d.skipped.join(", ")}`);
    if (d.truncated) notes.push("message shortened to fit the mail link");
    if (client === "web" && d.cc.length) notes.push("check that CC was filled in");
    toast(`Outlook draft opened for ${d.to.length} recipient(s) — review it, then click Send.` + (notes.length ? ` (${notes.join("; ")})` : ""), d.skipped.length > 0);
    return true;
  }
  function draftTeams(ctx, person, message) {
    const t = M.buildTeamsChat({ ticket: ctx.ticket, approver: person, message, link: linkOf(ctx) });
    if (!t.ok) { toast(`No e-mail address on record for ${person.full_name || person.sso_username}.`, true); return false; }
    if (t.tooLong) { toast("The message is too long for a Teams link — shorten the extra message.", true); return false; }
    if (!openWindow(t.url)) return false;
    logOpened(ctx.ticket.id, "TEAMS_LINK", [person], `Teams chat: ${ctx.ticket.ticket_code}`);
    toast(`Teams chat opened with ${person.full_name || person.sso_username} — press Enter to send.` + (t.truncated ? " (message shortened)" : ""));
    return true;
  }

  /* ---------------------------------------------------------------- the review pop-up */
  const BLOCKED = {
    SMTP_NOT_CONFIGURED: "the server has no SMTP set up yet (SMTP_HOST is empty)",
    NO_VALID_RECIPIENT: "nobody selected has a usable e-mail address",
    TEAMS_WEBHOOK_NOT_CONFIGURED: "no Teams webhook is configured (TEAMS_WEBHOOK_URL or the person's own webhook)",
  };
  const VIA = { personal: "their own Teams webhook", channel: "the shared Teams channel (TEAMS_WEBHOOK_URL) — everyone in that channel will see it" };

  /** Resolves true when the user pressed Yes and it worked (sent / draft opened), false otherwise. */
  async function openReview(ctx, channel, people, message0) {
    const mpsId = ctx.ticket.id, ids = people.map((p) => p.user_id);
    let msg = message0 || "", pv, seq = 0, timer = null;
    const fetchPv = () => api(`/api/mps/${mpsId}/notify-preview`, { method: "POST", body: { channel, user_ids: ids, message: msg } });
    try { pv = await fetchPv(); } catch (e) { toast(e.message, true); return false; }
    if (channel === "TEAMS" && people.length > 1 && !pv.can_send) {
      toast("Teams: direct posting is not set up, so chat links open one person at a time — use the 💬 button next to each name.", true);
      return false;
    }
    const isMail = channel === "EMAIL";
    const mailBtn = (id, label) => `<button type="button" class="btn sm" id="${id}">${label}</button>`;

    return new Promise((resolve) => {
      let finished = false;
      const done = (v) => { if (!finished) { finished = true; resolve(v); } };
      const draftOk = () => isMail ? people.some((p) => M.isEmail(p.email)) : people.length === 1 && M.isEmail(people[0].email);

      const metaHtml = () => {
        const rec = pv.recipients.map((r) => r.ok
          ? `<div>${esc(r.name)} <span class="muted">${esc(r.email || "")}</span>${!isMail && r.via ? ` <span class="muted">· via ${esc(r.via)}</span>` : ""}</div>`
          : `<div class="muted">⚠ ${esc(r.name)} — ${esc(r.reason)} (will be skipped)</div>`).join("");
        const box = "border:1px solid var(--border,#33405a);border-radius:8px;padding:10px 12px;margin-bottom:10px;line-height:1.55";
        if (isMail) {
          return `<div style="${box}"><div><b>To</b></div>${rec}` +
            (pv.cc && pv.cc.length ? `<div style="margin-top:6px"><b>CC</b> ${esc(pv.cc.join(", "))}</div>` : "") +
            `<div style="margin-top:6px"><b>Subject</b> ${esc(pv.subject)}</div></div>` +
            `<iframe sandbox="" title="Message preview" srcdoc="${esc(pv.html)}" style="width:100%;height:430px;border:1px solid var(--border,#33405a);border-radius:8px;background:#fff"></iframe>`;
        }
        return `<div style="${box}"><div><b>To</b></div>${rec}</div>` +
          `<div class="muted" style="margin-bottom:4px">${people.length > 1 ? "Sample (each person gets their own):" : "Message:"}</div>` +
          `<pre style="white-space:pre-wrap;margin:0 0 10px;padding:12px 14px;border-left:4px solid #A6192E;background:rgba(127,127,127,.12);border-radius:6px;font:inherit">${esc(pv.text)}</pre>`;
      };

      const actHtml = () => {
        const direct = pv.can_send;
        let note;
        if (direct) {
          note = isMail
            ? "<b>Yes</b> sends this e-mail from the MPSRC server right now. Replies go to you."
            : `<b>Yes</b> posts this to Teams now via ${pv.recipients.filter((r) => r.ok).every((r) => r.via === "personal") ? VIA.personal : VIA.channel}.`;
        } else {
          note = `Direct sending is not available (${esc(BLOCKED[pv.blocked] || "not configured")}). ` +
            (isMail ? "<b>Yes</b> opens this as a draft in Outlook — you press Send there." : "<b>Yes</b> opens the Teams chat with the text filled in — you press Enter there.");
        }
        const yesLabel = direct ? "✅ Yes, send now" : isMail ? "✅ Yes, open Outlook draft" : "✅ Yes, open Teams chat";
        const enabled = direct || draftOk();
        const alts = isMail
          ? (direct ? mailBtn("nxAlt", "✉ Outlook app draft instead") + " " : "") + mailBtn("nxWeb", "🌐 Outlook Web draft instead") +
            (people.length === 1 && M.isEmail(people[0].email) ? " " + mailBtn("nxTeams", "💬 Teams chat instead") : "")
          : (direct && draftOk() ? mailBtn("nxAlt", "💬 Open 1:1 chat instead") : "");
        return `<div class="muted" style="margin:6px 0 10px">${note}</div>` +
          `<div class="flex" style="flex-wrap:wrap"><button type="button" class="btn primary" id="nxYes" ${enabled ? "" : "disabled"}>${yesLabel}</button>` +
          `<button type="button" class="btn" id="nxNo">Cancel</button></div>` +
          (alts ? `<div class="flex" style="flex-wrap:wrap;margin-top:10px">${alts}</div>` : "");
      };

      const wire = () => {
        const yes = $id("nxYes"), no = $id("nxNo");
        if (no) no.onclick = () => { closeModal(); done(false); };
        if (yes) yes.onclick = async () => {
          if (pv.can_send) {
            yes.disabled = true; yes.textContent = "Sending…";
            try {
              const r = await api(`/api/mps/${mpsId}/notify-send`, { method: "POST", body: { channel, user_ids: ids, message: msg } });
              const skipped = (r.skipped || []).length, failed = r.failed || 0;
              closeModal();
              toast(isMail
                ? `E-mail sent to ${r.sent} recipient(s).` + (skipped ? ` ${skipped} skipped (no e-mail / notifications off).` : "")
                : `Teams message posted for ${r.sent} person(s).` + (failed ? ` ${failed} failed.` : "") + (skipped ? ` ${skipped} skipped.` : ""), failed > 0 || skipped > 0);
              done(true);
            } catch (e) { toast(e.message, true); yes.disabled = false; yes.textContent = "✅ Yes, send now"; }
            return;
          }
          const ok = isMail ? draftMail(ctx, people, msg, "app") : draftTeams(ctx, people[0], msg);
          if (ok) { closeModal(); done(true); }
        };
        const alt = $id("nxAlt"), web = $id("nxWeb"), tms = $id("nxTeams");
        if (tms) tms.onclick = () => { if (draftTeams(ctx, people[0], msg)) { closeModal(); done(true); } };
        if (alt) alt.onclick = () => { if (isMail ? draftMail(ctx, people, msg, "app") : draftTeams(ctx, people[0], msg)) { closeModal(); done(true); } };
        if (web) web.onclick = () => { if (draftMail(ctx, people, msg, "web")) { closeModal(); done(true); } };
      };
      const paint = () => { $id("nxPv").innerHTML = metaHtml(); $id("nxAct").innerHTML = actHtml(); wire(); };

      modal(isMail ? "✉ Review e-mail before sending" : "💬 Review Teams message",
        `<div class="muted" style="margin-bottom:10px">Nothing is sent until you press <b>Yes</b>.</div>
         <div id="nxPv"></div>
         <div class="field"><label>Extra message (optional) — the preview updates as you type</label>
           <textarea id="nxMsg" placeholder="e.g. Please review before Friday"></textarea></div>
         <div id="nxAct"></div>`,
        () => {
          const ta = $id("nxMsg");
          ta.value = msg;
          paint();
          ta.addEventListener("input", () => {
            clearTimeout(timer);
            timer = setTimeout(async () => {
              msg = ta.value; const mine = ++seq;
              try { const next = await fetchPv(); if (mine === seq && $id("nxPv")) { pv = next; paint(); } }
              catch (e) { toast(e.message, true); }
            }, 450);
          });
        }, true);
    });
  }

  /* ---------------------------------------------------------------- Notify modal (header "Notify pending" + per-row 🔔) */
  const origOpenNotify = window.openNotifyModal;
  window.openNotifyModal = async function (mpsId, userId, name) {
    await origOpenNotify(mpsId, userId, name);
    try { await augmentModal(mpsId, userId); } catch (e) { console.warn("[notify-confirm] modal:", e); }
  };

  async function augmentModal(mpsId, userId) {
    const go = document.getElementById("nGo");
    if (!go) return;
    let ctx;
    try { ctx = await fetchCtx(mpsId); } catch (_) { return; }       // cannot load -> leave the original modal untouched
    if (!go.isConnected || !ctx.can_send) return;
    const pool = userId ? ctx.rows.filter((r) => r.user_id === userId) : ctx.rows;
    if (!pool.length) return;

    const selected = () => {
      const list = document.getElementById("nTargets");
      if (userId || !list) return pool;
      const ids = [...list.querySelectorAll("input:checked")].map((x) => Number(x.value));
      return pool.filter((r) => ids.includes(r.user_id));
    };
    const message = () => (document.getElementById("nMsg") ? document.getElementById("nMsg").value : "");

    go.textContent = "Preview & send…";                               // the old button sent immediately; now it opens the review pop-up
    go.onclick = async () => {
      const wantMail = document.getElementById("chEmail") ? document.getElementById("chEmail").checked : true;
      const wantTeams = document.getElementById("chTeams") ? document.getElementById("chTeams").checked : false;
      if (!wantMail && !wantTeams) return toast("Pick at least one channel", true);
      const chosen = selected();
      if (!chosen.length) return toast("Pick at least one person", true);
      go.disabled = true;
      try {
        const fresh = await fetchCtx(mpsId);                          // fresh days-pending, and who is still pending
        const people = fresh.rows.filter((r) => chosen.some((c) => c.user_id === r.user_id));
        if (!people.length) return toast("Nobody selected is pending any more.", true);
        const msg = message();
        let ok = true;
        if (wantMail) ok = await openReview(fresh, "EMAIL", people, msg);
        if (wantTeams && ok) await openReview(fresh, "TEAMS", people, msg);
      } catch (e) { toast(e.message, true); }
      finally { go.disabled = false; }
    };

    // one-person-at-a-time Teams chat buttons (the 1:1 chat link) — shown only when more than one person can be picked
    if (!userId && pool.length > 1) {
      const box = document.createElement("div");
      box.className = "field";
      box.innerHTML = `<label>Teams chat with one person</label><div class="flex" style="flex-wrap:wrap">${pool.map((r) =>
        `<button type="button" class="btn sm" data-nxt="${r.user_id}">💬 ${esc(r.full_name || r.sso_username)}</button>`).join("")}</div>`;
      go.parentNode.parentNode.insertBefore(box, go.parentNode);
      box.querySelectorAll("[data-nxt]").forEach((b) => {
        b.onclick = async () => {
          const p = pool.find((r) => r.user_id === Number(b.dataset.nxt));
          if (p) await openReview(ctx, "TEAMS", [p], message());
        };
      });
    }
  }

  /* ---------------------------------------------------------------- Approval Matrix / Final Approval rows: ✉ 💬 next to 🔔 */
  const NOTIFY_ARGS = /notifyOne\((\d+),\s*(\d+),/;
  async function decorateMatrix() {
    const view = document.getElementById("view");
    if (!view) return;
    const btns = [...view.querySelectorAll('button[onclick^="notifyOne("]')];
    if (!btns.length) return;
    const first = NOTIFY_ARGS.exec(btns[0].getAttribute("onclick"));
    if (!first) return;
    const ctx = await fetchCtx(Number(first[1]));
    if (!ctx.can_send || !view.isConnected) return;       // not the owner / Administrator -> no extra buttons
    btns.forEach((b) => {
      if (!b.isConnected || (b.nextElementSibling && b.nextElementSibling.classList.contains("nx-act"))) return;
      const m = NOTIFY_ARGS.exec(b.getAttribute("onclick"));
      if (!m) return;
      const span = document.createElement("span");
      span.className = "nx-act";
      span.style.cssText = "white-space:nowrap;margin-left:4px";
      span.innerHTML =
        `<button type="button" class="btn sm" data-nx="mail:${m[1]}:${m[2]}" title="Review & send e-mail">✉</button> ` +
        `<button type="button" class="btn sm" data-nx="chat:${m[1]}:${m[2]}" title="Review & send on Teams">💬</button>`;
      b.after(span);
    });
  }
  const origDetail = window.viewDetail;
  if (typeof origDetail === "function") {
    window.viewDetail = async function (idOrCode) {
      await origDetail(idOrCode);
      try { await decorateMatrix(); } catch (e) { console.warn("[notify-confirm] matrix:", e); }
    };
  }

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-nx]");
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const [kind, mpsId, uid] = b.dataset.nx.split(":");
    b.disabled = true;
    try {
      const ctx = await fetchCtx(Number(mpsId));                // fresh data: days pending, who is still pending
      if (!ctx.can_send) return toast("Only the Manual PIC who owns this ticket (or an Administrator) can do this.", true);
      const person = ctx.rows.find((r) => r.user_id === Number(uid));
      if (!person) return toast("That approver is no longer pending.", true);
      await openReview(ctx, kind === "mail" ? "EMAIL" : "TEAMS", [person], "");
    } catch (err) { toast(err.message, true); }
    finally { b.disabled = false; }
  });
})();
