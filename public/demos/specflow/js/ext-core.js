/* ext-core.js — appearance preferences + Settings page, live-online indicator, sidebar (Feedback / Settings),
 * independent list scrolling with fixed headers, copy-link with title, "Save changes (no new revision)" in REFLECT.
 * PATCH 2026-10-27 (mps-update)
 *
 * Loaded after app.js. app.js is NOT modified: this file overrides a few of its global functions
 * (buildSidebar, route, viewCreate, viewFaq, copyMpsLink) and relies on its globals ($, esc, api, toast, modal, ME …). */
"use strict";
(function () {
  const X = (window.MPSX = window.MPSX || {});

  /* ------------------------------------------------------------------ preferences */
  const LS_KEY = "mps_prefs_v1";
  const DEFAULTS = { theme: "light", language: "en", wallpaper: "plain", accent: "red", glass: "clear", reduceTransparency: false };
  let PREFS = { ...DEFAULTS };
  try {
    const ls = JSON.parse(localStorage.getItem(LS_KEY) || "null");
    if (ls && typeof ls === "object") PREFS = { ...DEFAULTS, ...ls };
    else { const old = localStorage.getItem("mps_theme"); if (old === "dark" || old === "light") PREFS.theme = old; }
  } catch (_) { /* private mode — defaults */ }

  const mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const effTheme = (p) => (p.theme === "auto" ? (mq && mq.matches ? "dark" : "light") : p.theme);

  function applyPrefs(p) {
    const r = document.documentElement;
    r.setAttribute("data-theme", effTheme(p));
    r.setAttribute("data-accent", p.accent);
    r.setAttribute("data-wall", p.wallpaper);
    r.setAttribute("data-glass", p.glass);
    r.setAttribute("data-reduce", p.reduceTransparency ? "1" : "0");
    const btn = document.getElementById("themeBtn");
    if (btn) btn.textContent = effTheme(p) === "dark" ? "Light" : "Dark";
    try { localStorage.setItem(LS_KEY, JSON.stringify(p)); localStorage.setItem("mps_theme", effTheme(p)); } catch (_) { /* ignore */ }
  }
  let saveTimer = null;
  function queueSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      api("/api/me/prefs", { method: "PUT", body: { prefs: PREFS } }).catch((e) => toast("Could not save your preferences: " + e.message, true));
    }, 400);
  }
  function setPref(key, value) {
    PREFS = { ...PREFS, [key]: value };
    applyPrefs(PREFS);
    if (key === "language") X.setLang(value);
    queueSave();
  }
  X.prefs = () => ({ ...PREFS });
  X.setPref = setPref;
  if (mq && mq.addEventListener) mq.addEventListener("change", () => { if (PREFS.theme === "auto") applyPrefs(PREFS); });

  applyPrefs(PREFS);
  X.setLang(PREFS.language);
  const themeBtn = document.getElementById("themeBtn");
  if (themeBtn) themeBtn.onclick = () => setPref("theme", effTheme(PREFS) === "dark" ? "light" : "dark");

  /* ------------------------------------------------------------------ Settings page */
  const ACCENTS = [["red", "#a6192e"], ["blue", "#1565c0"], ["purple", "#6a1b9a"], ["pink", "#c2185b"], ["orange", "#e65100"], ["green", "#2e7d32"], ["gray", "#455a64"]];
  function viewSettings() {
    setPage("Settings");
    const seg = (key, opts, noI18n) =>
      `<div class="seg"${noI18n ? " data-no-i18n" : ""} data-key="${key}">${opts.map(([v, l]) =>
        `<button type="button" data-val="${v}" class="${PREFS[key] === v ? "on" : ""}">${esc(l)}</button>`).join("")}</div>`;
    const tiles = [["plain", "Plain"], ["aurora", "Aurora"], ["ash", "Ash"], ["tide", "Tide"]].map(([v, l]) =>
      `<button type="button" class="wall-tile wall-${v} ${PREFS.wallpaper === v ? "on" : ""}" data-key="wallpaper" data-val="${v}"><i></i><span${v === "plain" ? "" : " data-no-i18n"}>${l}</span></button>`).join("");
    const swatches = ACCENTS.map(([v, c]) =>
      `<button type="button" class="swatch ${PREFS.accent === v ? "on" : ""}" style="--c:${c}" data-key="accent" data-val="${v}" title="${v}"></button>`).join("");
    const roles = (ME && ME.appRoles && ME.appRoles.length ? ME.appRoles.join(" · ") : "—");
    render(`
      <div class="card set-card" id="setCard" style="max-width:900px">
        <h3>Appearance</h3>
        <div class="muted" style="margin-bottom:14px">The whole app re-tints through its glass.</div>
        <div class="set-row"><div class="set-lbl"><b>Theme</b></div>${seg("theme", [["light", "Light"], ["dark", "Dark"], ["auto", "Auto"]])}</div>
        <div class="set-row"><div class="set-lbl"><b>Language</b></div>${seg("language", [["en", "English"], ["id", "Bahasa Indonesia"], ["ko", "한국어"]], true)}</div>
        <div class="set-row"><div class="set-lbl"><b>Wallpaper</b></div><div class="wall-tiles">${tiles}</div></div>
        <div class="set-row"><div class="set-lbl"><b>Accent</b></div><div class="swatches">${swatches}</div></div>
        <div class="set-row"><div class="set-lbl"><b>Glass</b></div>${seg("glass", [["clear", "Transparent"], ["tinted", "Tinted"]])}</div>
        <div class="set-row"><div class="set-lbl"><b>Reduce transparency</b><div class="muted">Solid surfaces, no frost — faster on older PCs</div></div>
          <label class="switch"><input type="checkbox" id="prefReduce" ${PREFS.reduceTransparency ? "checked" : ""}><span></span></label></div>
        <div class="muted" style="margin-top:14px">Saved to your account, so it follows you to other PCs. Wallpaper and glass show once a wallpaper other than Plain is chosen.</div>
        <div class="muted" style="margin-top:6px">Translation covers menus, titles, buttons and table headers. MPS data (titles, descriptions, comments) stays as written.</div>
      </div>
      <div class="card" style="max-width:900px">
        <h3>Profile</h3>
        <div class="set-row"><div class="set-lbl"><b>Name</b></div><div>${esc(ME ? ME.fullName : "")}</div></div>
        <div class="set-row"><div class="set-lbl"><b>SSO</b></div><div class="mono">${esc(ME ? ME.sso : "")}</div></div>
        <div class="set-row"><div class="set-lbl"><b>Roles</b></div><div class="mono">${esc(roles)}</div></div>
      </div>`);
    const card = document.getElementById("setCard");
    const repaint = () => card.querySelectorAll("[data-val]").forEach((el) => {
      const k = el.dataset.key || el.parentNode.dataset.key;
      el.classList.toggle("on", PREFS[k] === el.dataset.val);
    });
    card.addEventListener("click", (e) => {
      const b = e.target.closest("[data-val]");
      if (!b) return;
      const key = b.dataset.key || (b.parentNode && b.parentNode.dataset.key);
      if (!key) return;
      setPref(key, b.dataset.val);
      repaint();
    });
    card.querySelector("#prefReduce").addEventListener("change", (e) => setPref("reduceTransparency", !!e.target.checked));
  }
  X.viewSettings = viewSettings;

  /* ------------------------------------------------------------------ live online + sidebar */
  let ONLINE = null, FB_NEW = 0, FB_UNSEEN = 0;
  function paintOnline() {
    const n = document.getElementById("onlineN");
    if (n) n.textContent = ONLINE == null ? "…" : String(ONLINE);
  }
  function ensureOnlineBox() {
    if (document.getElementById("onlineBox")) return;
    const foot = document.querySelector(".side-foot");
    if (!foot) return;
    const box = document.createElement("div");
    box.id = "onlineBox";
    box.className = "online-box";
    box.title = "Who is online";
    box.innerHTML = `<span class="dot"></span><b id="onlineN">…</b> <span>online</span>`;
    box.onclick = openOnlineList;
    foot.insertBefore(box, foot.firstChild);
  }
  async function openOnlineList() {
    try {
      const r = await api("/api/me/online");
      const rows = r.rows.map((u) => `<tr><td><span class="dot"></span> ${esc(u.full_name || u.sso_username)}</td>
          <td class="muted">${esc([u.dept_name, u.team_name].filter(Boolean).join(" · ") || "—")}</td>
          <td class="muted">${u.idle_sec <= 45 ? "active" : u.idle_sec + "s"}</td></tr>`).join("");
      modal("Online now", `<div class="table-wrap"><table><tbody>${rows || `<tr><td class="muted">Nobody else is online.</td></tr>`}</tbody></table></div>
        <div class="flex" style="margin-top:14px"><button class="btn" onclick="closeModal()">Close</button></div>`);
    } catch (e) { toast(e.message, true); }
  }
  async function beat() {
    if (document.hidden || typeof ME === "undefined" || !ME) return;
    try {
      const r = await api("/api/me/heartbeat", { method: "POST" });
      const badgeChanged = r.fb_new !== FB_NEW || r.fb_unseen !== FB_UNSEEN;
      ONLINE = r.online; FB_NEW = r.fb_new || 0; FB_UNSEEN = r.fb_unseen || 0;
      paintOnline();
      if (badgeChanged) window.buildSidebar();
    } catch (_) { /* offline / session expired — ignore, next beat retries */ }
  }
  X.beat = beat;

  // buildSidebar — same as app.js, with Feedback (replaces FAQ) and Settings added.
  window.buildSidebar = function () {
    const cur = location.hash.replace("#/", "").split(/[/?]/)[0] || "dashboard";
    const items = [];
    items.push({ g: "Overview" });
    items.push({ k: "dashboard", i: "▦", t: "Dashboard" });
    items.push({ k: "list", i: "☰", t: "All MPS" });
    items.push({ k: "todo", i: "📋", t: "Team To-Do" });
    items.push({ k: "feedback", i: "💬", t: "Feedback", b: has("ADMIN") ? FB_NEW : FB_UNSEEN });
    if (isPic()) {
      items.push({ g: "Manual PIC" });
      items.push({ k: "create", i: "＋", t: "Create MPS" });
      items.push({ k: "pn", i: "🧩", t: "P/N List" });
      items.push({ k: "delegation", i: "⇄", t: "Delegation" });
      items.push({ k: "export", i: "⇩", t: "Export Report" });
    }
    items.push({ g: "My Work" });
    items.push({ k: "approvals", i: "✓", t: "My Approvals", b: COUNTS.pending });
    if (COUNTS.final_approval > 0 || has("PART_LEADER")) items.push({ k: "final", i: "★", t: "Final Approval", b: COUNTS.final_approval });
    items.push({ k: "urgent", i: "!", t: "Urgent / Overdue", b: COUNTS.urgent });
    items.push({ k: "history", i: "↺", t: "History" });
    items.push({ k: "notif", i: "◔", t: "Notification Setting" });
    items.push({ k: "settings", i: "🎨", t: "Settings" });
    if (has("ADMIN")) {
      items.push({ g: "Admin" });
      items.push({ k: "admin", i: "⚙", t: "Users & Departments" });
      items.push({ k: "options", i: "🎛", t: "Options" });
    }
    $("#nav").innerHTML = items.map((it) =>
      it.g ? `<div class="nav-group">${esc(it.g)}</div>`
           : `<a href="#/${it.k}" class="${cur === it.k ? "active" : ""}">
                <span class="ico">${it.i}</span><span>${esc(it.t)}</span>
                ${it.b ? `<span class="badge">${it.b}</span>` : ""}</a>`
    ).join("");
  };
  window.viewFaq = async function () { location.hash = "#/feedback"; }; // old #/faq links land on Feedback

  /* ------------------------------------------------------------------ route wrapper */
  const origRoute = window.route;
  window.route = async function () {
    const page = pageKey();
    if (page === "settings" || page === "feedback") {
      if (typeof AUTOSAVE_ENABLED !== "undefined" && AUTOSAVE_ENABLED) { await doAutosave(); AUTOSAVE_ENABLED = false; }
      window.buildSidebar();
      try {
        if (page === "settings") viewSettings();
        else await X.viewFeedback();
      } catch (e) { render(`<div class="empty"><div class="ico">⚠</div>${esc(e.message)}</div>`); }
    } else {
      X.lastHash = location.hash;
      await origRoute();
    }
    afterRender();
  };

  /* ------------------------------------------------------------------ independent list scroll + sticky header */
  function pageKey() {
    try { return parseHash().seg[0] || "dashboard"; } catch (_) { return "dashboard"; }
  }
  function wrapCards(selector, reserve) {
    const v = document.getElementById("view");
    if (!v || v.querySelector(":scope > .list-scroll")) return;
    const cards = [...v.querySelectorAll(":scope > " + selector)];
    if (!cards.length) return;
    const box = document.createElement("div");
    box.className = "list-scroll fit-scroll";
    box.dataset.reserve = String(reserve);
    cards[0].parentNode.insertBefore(box, cards[0]);
    cards.forEach((c) => box.appendChild(c));
  }
  function markScroll() {
    const v = document.getElementById("view");
    if (!v) return;
    const page = pageKey();
    const mark = (el, reserve) => { if (el) { el.classList.add("fit-scroll"); el.dataset.reserve = String(reserve); } };
    if (page === "list" || page === "delegation") { const w = v.querySelectorAll(".table-wrap"); mark(w[w.length - 1], page === "list" ? 86 : 56); }
    else if (page === "admin") { const t = document.getElementById("urTable"); mark(t && t.closest(".table-wrap"), 56); }
    else if (page === "options") { const t = document.getElementById("optTableBody"); mark(t && t.closest(".table-wrap"), 56); }
    else if (page === "approvals" || page === "urgent" || page === "history") wrapCards(".appr-card", 40);
    else if (page === "final") wrapCards(".card", 40);
  }
  function fitScroll() {
    document.querySelectorAll(".fit-scroll").forEach((el) => {
      if (el.closest(".modal")) return;
      const reserve = Number(el.dataset.reserve || 56);
      const absTop = el.getBoundingClientRect().top + window.scrollY;
      el.style.maxHeight = Math.max(320, window.innerHeight - absTop - reserve) + "px";
    });
  }
  let fitQueued = false;
  function afterRender() {
    if (fitQueued) return;
    fitQueued = true;
    requestAnimationFrame(() => { fitQueued = false; markScroll(); fitScroll(); });
  }
  X.afterRender = afterRender;
  window.addEventListener("resize", afterRender);
  const viewEl = document.getElementById("view");
  if (viewEl && typeof MutationObserver !== "undefined") new MutationObserver(afterRender).observe(viewEl, { childList: true, subtree: true });

  /* ------------------------------------------------------------------ copy link (rich: "MPSRC-25 — Title" clickable in Teams / Outlook) */
  const TITLE_CACHE = {};
  async function resolveTitle(row) {
    if (row.title) return row.title;
    const code = row.ticket_code;
    if (code && TITLE_CACHE[code] !== undefined) return TITLE_CACHE[code];
    try {
      if (typeof LIST_DATA !== "undefined" && code) {
        const hit = LIST_DATA.find((t) => t.ticket_code === code);
        if (hit && hit.title) return (TITLE_CACHE[code] = hit.title);
      }
    } catch (_) { /* ignore */ }
    try {
      const d = await api("/api/mps/" + encodeURIComponent(code || row.id));
      return (TITLE_CACHE[code || row.id] = (d.ticket && d.ticket.title) || "");
    } catch (_) { return ""; }
  }
  function legacyCopy(html, text) {
    const holder = document.createElement("div");
    holder.contentEditable = "true";
    holder.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    holder.innerHTML = html;
    document.body.appendChild(holder);
    const range = document.createRange();
    range.selectNodeContents(holder);
    const sel = window.getSelection();
    sel.removeAllRanges(); sel.addRange(range);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
    sel.removeAllRanges(); holder.remove();
    return ok;
  }
  window.copyMpsLink = (row, evt) => {
    if (evt) evt.stopPropagation();
    const url = `${location.origin}${location.pathname}${mpsHash(row)}`;
    const label = (title) => (title ? `${row.ticket_code} — ${title}` : String(row.ticket_code || ""));
    const data = resolveTitle(row).then((title) => ({
      text: `${label(title)}\n${url}`,
      html: `<a href="${esc(url)}">${esc(label(title))}</a>`,
    }));
    const done = () => toast("Link copied — paste it anywhere: it carries the MPS title");
    const fail = (x) => toast("Could not copy the link — copy manually: " + (x ? x.text : url), true);
    if (navigator.clipboard && window.ClipboardItem && navigator.clipboard.write) {
      const item = new ClipboardItem({
        "text/html": data.then((x) => new Blob([x.html], { type: "text/html" })),
        "text/plain": data.then((x) => new Blob([x.text], { type: "text/plain" })),
      });
      navigator.clipboard.write([item]).then(done).catch(() => data.then((x) => (legacyCopy(x.html, x.text) ? done() : fail(x))));
    } else {
      data.then((x) => (legacyCopy(x.html, x.text) ? done() : fail(x)));
    }
  };

  /* ------------------------------------------------------------------ REFLECT: save without a new revision */
  if (typeof HISTORY_ACTION_LABEL !== "undefined") HISTORY_ACTION_LABEL.CONTENT_UPDATE = "Content updated (no new revision)";
  const approverSig = (b) => JSON.stringify({
    a: (b.approvals || []).map((x) => x.dept_id + ":" + x.pic_user_id).sort(),
    f: (b.final_approvers || []).map((x) => x.user_id + ":" + x.stage).sort(),
  });
  function injectReflectSave(editId) {
    const rev = document.getElementById("btnRevisionSave");
    if (!rev || document.getElementById("btnReflectNoRev") || typeof GATHER_FORM !== "function") return;
    const baseSig = approverSig(GATHER_FORM());
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "btn"; btn.id = "btnReflectNoRev";
    btn.textContent = "💾 Save changes (no new revision)";
    btn.title = "Use this when the approvers stay the same: the content is saved, no new Apprv Rev is created, and approvers who are NG or still pending are notified.";
    rev.parentNode.insertBefore(btn, rev.nextSibling);
    btn.onclick = () => {
      const b = GATHER_FORM();
      if (approverSig(b) !== baseSig) return toast("The approvers were changed — use “Save & Create Revision” instead.", true);
      modal("Save without a new revision", `
        <p class="muted">The content is saved on the <b>current</b> Apprv Rev. Approvers who are <b>NG</b> or still <b>pending</b> get a notification with your note below.</p>
        <div class="field"><label class="req">What changed?</label>
          <textarea id="nrNote" rows="4" placeholder="e.g. Table on page 3 corrected as requested by Mechanical"></textarea></div>
        <div class="flex"><button class="btn primary" id="nrGo">Save</button><button class="btn" onclick="closeModal()">Cancel</button></div>`,
      () => {
        document.getElementById("nrGo").onclick = async () => {
          const note = document.getElementById("nrNote").value.trim();
          if (!note) return toast("Describe what changed first", true);
          const go = document.getElementById("nrGo"); go.disabled = true;
          try {
            await api("/api/mps/" + editId, { method: "PUT", body: { ...b, reflect_no_revision: true } });
            const r = await api(`/api/mps/${editId}/content-updated`, { method: "POST", body: { note: esc(note).replace(/\n/g, "<br>") } });
            AUTOSAVE_DIRTY = false;
            closeModal();
            toast(`Saved — no new revision. ${r.notified} approver(s) notified.`);
            location.hash = `#/mps/${editId}`;
            refreshCounts();
          } catch (e) { toast(e.message, true); go.disabled = false; }
        };
      });
    };
  }
  const origCreate = window.viewCreate;
  window.viewCreate = async function (editId, copyId, presetPn) {
    await origCreate(editId, copyId, presetPn);
    try { if (editId && typeof EDITING_STATUS !== "undefined" && EDITING_STATUS === "REFLECT") injectReflectSave(editId); }
    catch (e) { console.warn("[ext] reflect save button:", e); }
  };

  /* ------------------------------------------------------------------ start once the signed-in user is known */
  const waiter = setInterval(async () => {
    if (typeof ME === "undefined" || !ME) return;
    clearInterval(waiter);
    ensureOnlineBox();
    try {
      const r = await api("/api/me/prefs");
      if (r.prefs) { PREFS = { ...DEFAULTS, ...r.prefs }; applyPrefs(PREFS); X.setLang(PREFS.language); }
    } catch (_) { /* keep local prefs */ }
    beat();
    setInterval(beat, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) beat(); });
    window.buildSidebar();
  }, 150);
})();
