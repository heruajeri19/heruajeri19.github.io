/* ext-mailto.js — builds the Outlook draft (mailto: / Outlook Web) and the Teams 1:1 chat link for MPS reminders.
 * PATCH (notify-draft). Pure functions, no DOM and no network:
 *   - browser : window.MPSMail
 *   - node    : require("./public/js/ext-mailto.js")   (see tests/mailto.test.js)
 * Plain text only (mailto: cannot carry HTML). The whole link is kept under MAX_URL characters. */
"use strict";
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./ext-compose.js"));
  else root.MPSMail = factory(root.MPSCompose);
})(typeof self !== "undefined" ? self : this, function (C) {
  if (!C) throw new Error("ext-compose.js must be loaded before ext-mailto.js");
  const MAX_URL = 1900; // headroom under the ~2000-character limit some mail clients / browsers enforce
  const OWA_COMPOSE = "https://outlook.office.com/mail/deeplink/compose";
  const TEAMS_CHAT = "https://teams.microsoft.com/l/chat/0/0";
  const enc = encodeURIComponent;

  const str = (v) => (v == null ? "" : String(v));
  const oneLine = (s) => str(s).replace(/\s+/g, " ").trim();
  const isEmail = (s) => /^[^\s@,;<>?&#%"']+@[^\s@,;<>?&#%"']+\.[^\s@,;<>?&#%"']+$/.test(str(s).trim());
  const uniq = (arr) => [...new Set(arr)];
  const nameOf = C.nameOf;
  const qAddr = (e) => str(e).trim().replace(/\+/g, "%2B"); // '+' would read as a space inside a query string

  /* ------------------------------------------------------------------ wording (single source: ext-compose.js) */
  const dueLine = C.dueLine, buildSubject = C.subject;
  /** o: { ticket, approvers, link, sender, extra, listLimit } -> plain text with CRLF line breaks */
  const buildBody = C.text;

  /* ------------------------------------------------------------------ length control */
  function cut(text, n) {
    if (n >= text.length) return text;
    if (n <= 0) return "";
    let s = text.slice(0, n);
    const last = s.charCodeAt(s.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) s = s.slice(0, -1); // never split a surrogate pair (encodeURIComponent would throw)
    return s.replace(/\s+$/, "") + "…";
  }
  /** Longest prefix of `extra` for which lenFor(prefix) still fits in MAX_URL ("" when even nothing fits). */
  function fitExtra(extra, lenFor) {
    if (lenFor(extra) <= MAX_URL) return { text: extra, cut: false };
    let lo = 0, hi = extra.length - 1, best = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lenFor(cut(extra, mid)) <= MAX_URL) { best = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return { text: cut(extra, best), cut: true };
  }
  const normExtra = (m) => str(m).replace(/\r\n?/g, "\n").trim();

  /* ------------------------------------------------------------------ e-mail */
  function assembleMail(client, to, cc, subject, body) {
    if (client === "web") {
      const q = [`to=${to.map(qAddr).join(",")}`];
      if (cc.length) q.push(`cc=${cc.map(qAddr).join(",")}`);
      q.push(`subject=${enc(subject)}`, `body=${enc(body)}`);
      return `${OWA_COMPOSE}?${q.join("&")}`;
    }
    const q = [];
    if (cc.length) q.push(`cc=${cc.join(",")}`);
    q.push(`subject=${enc(subject)}`, `body=${enc(body)}`);
    return `mailto:${to.join(",")}?${q.join("&")}`;
  }

  /**
   * o: { ticket:{ticket_code,title,model_name,due,today}, owner:{email}, approvers:[{full_name,sso_username,email,scope,kind,pending_days}],
   *      message, link, sender, client: "app" | "web" }
   * -> { ok, url, to, cc, subject, body, truncated, tooLong, skipped:[names without a usable e-mail], client }
   */
  function buildMailDraft(o) {
    const client = o.client === "web" ? "web" : "app";
    const valid = [], skipped = [];
    for (const a of o.approvers || []) (isEmail(a.email) ? valid : skipped).push(a);
    if (!valid.length) return { ok: false, error: "NO_RECIPIENT", skipped: skipped.map(nameOf) };

    const to = uniq(valid.map((a) => str(a.email).trim()));
    const ownerEmail = o.owner && isEmail(o.owner.email) ? str(o.owner.email).trim() : "";
    const cc = ownerEmail && !to.some((e) => e.toLowerCase() === ownerEmail.toLowerCase()) ? [ownerEmail] : [];
    const subject = buildSubject(o.ticket, valid);
    const extraFull = normExtra(o.message);
    const base = { ticket: o.ticket, approvers: valid, link: o.link || "", sender: o.sender || "" };
    const make = (extra, listLimit) => {
      const body = buildBody({ ...base, extra, listLimit });
      return { body, url: assembleMail(client, to, cc, subject, body) };
    };

    let limit = valid.length;
    let cur = make(extraFull, limit);
    let truncated = false;
    if (cur.url.length > MAX_URL) {
      truncated = true;
      const f = fitExtra(extraFull, (x) => make(x, limit).url.length); // 1) shorten the free-text message first
      cur = make(f.text, limit);
      while (cur.url.length > MAX_URL && limit > 1) { limit--; cur = make(f.text, limit); } // 2) then fold the approver list
    }
    return {
      ok: true, client, url: cur.url, to, cc, subject, body: cur.body,
      truncated, tooLong: cur.url.length > MAX_URL, skipped: skipped.map(nameOf),
    };
  }

  /* ------------------------------------------------------------------ Teams 1:1 chat */
  /** o: { ticket, approver:{full_name,email,scope,kind,pending_days}, message, link } */
  function buildTeamsChat(o) {
    const t = o.ticket || {}, a = o.approver || {};
    if (!isEmail(a.email)) return { ok: false, error: "NO_EMAIL" };
    const text = (extra) => C.teamsText({ ticket: t, approver: a, link: o.link, extra });
    const urlFor = (extra) => `${TEAMS_CHAT}?users=${qAddr(a.email)}&message=${enc(text(extra))}`;
    const f = fitExtra(normExtra(o.message), (x) => urlFor(x).length);
    const url = urlFor(f.text);
    return { ok: true, url, text: text(f.text), truncated: f.cut, tooLong: url.length > MAX_URL };
  }

  return { MAX_URL, isEmail, dueLine, buildSubject, buildBody, buildMailDraft, buildTeamsChat };
});
