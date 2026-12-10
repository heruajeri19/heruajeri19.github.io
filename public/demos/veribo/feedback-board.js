// public/feedback-board.js  (v3.31)  -  Admin > Feedback as a KANBAN board, with a real CHAT in every card.
// Loaded AFTER script.js and methods.js. It takes over the Feedback page and the "My feedback" list of the chat icon.
//
//   Admin page   : columns New / In progress / Done / Closed. Drag a card to change its status. Click a card to expand it.
//                  Open / All / Done sits on the left, then category chips and a search box.
//                  Cards are tinted by category (Bug / Idea / Question / Other). Done and Closed cards are greyed out.
//   Expanded card: the original message and screenshot on the left, the conversation on the right. Every message is kept.
//                  An admin can edit their OWN messages (they show "edited"). The sender can answer in the same chat.
//   My feedback  : the sender sees the whole conversation and can write back.
//
// Server: routes in lib/fb2.js  (GET /api/feedback/board, GET|POST /api/feedback/:id/messages, PUT /api/feedback/msg/:mid ...).
(function () {
  "use strict";
  if (window.KB) return;

  // ---------------------------------------------------------------- helpers
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var h = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var toast = function (m, ok) { try { showToast(m, ok); } catch (_) {} };
  var call = function (m, u, b) { return api(m, u, b); };                            // api() of script.js
  var meSso = function () { try { return String(currentUserSso() || "").trim().toLowerCase(); } catch (_) { return ""; } };
  var isAdmin = function () { try { return !!hasPerm("feedback"); } catch (_) { return false; } };   // v3.69: Feedback tick
  var base = function () { try { return API_BASE; } catch (_) { return ""; } };
  var store = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (_) {} return null; };

  // ---------------------------------------------------------------- the four columns (database status <-> column key)
  var COLS = [
    { k: "new", db: "Open", label: "New", c: "#6b7385" },
    { k: "in_progress", db: "In progress", label: "In progress", c: "#e07020" },
    { k: "done", db: "Done", label: "Done", c: "#16a34a" },
    { k: "closed", db: "Rejected", label: "Closed", c: "#9aa0b3" }
  ];
  var BY_KEY = {}, BY_DB = {};
  COLS.forEach(function (c) { BY_KEY[c.k] = c; BY_DB[c.db] = c; });
  var VIEW_COLS = { open: ["new", "in_progress"], all: ["new", "in_progress", "done", "closed"], done: ["done", "closed"] };
  var VIEWS = [["open", "Open"], ["all", "All"], ["done", "Done"]];
  var CATS = ["Bug", "Idea", "Question", "Other"];
  var AV = ["#9b1b3b", "#3f7cf0", "#0d9488", "#9B72CF", "#e07020", "#4c5d82", "#D979A7", "#0086cc"];

  var I = {
    chat: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.5A8 8 0 1 1 21 12z"/></svg>',
    trash: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6.5 7l.8 12h9.4l.8-12"/></svg>',
    pen: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1 11-11a2.1 2.1 0 0 0-3-3L5 16l-1 4z"/></svg>',
    close: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    more: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>',
    send: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>',
    refresh: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/></svg>',
    check: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
  };

  // ---------------------------------------------------------------- state
  var S = {
    rows: [], view: "open", cat: "", q: "", sort: "oldest",
    loading: false, err: "", loadedAt: 0, loadP: null,
    openId: null, msgs: {}, msgErr: {}, loadingMsg: false, edit: null, zoom: false, menu: false, drafts: {}, sending: false,
    dragId: null
  };
  (function () { var v = store("pmFbFilter"); S.view = VIEW_COLS[v] ? v : "open"; })();
  (function () { S.sort = store("pmFbSort") === "newest" ? "newest" : "oldest"; })();

  // ---------------------------------------------------------------- pure helpers (also used by the tests)
  function colOf(r) { return BY_DB[r && r.status] || BY_KEY.new; }
  function isOpenRow(r) { var k = colOf(r).k; return k === "new" || k === "in_progress"; }
  function isDoneRow(r) { var k = colOf(r).k; return k === "done" || k === "closed"; }
  // Waiting for an admin: still open, and nobody answered yet or the sender wrote last.
  function needsReply(r) { return isOpenRow(r) && (!r.msg_count || r.last_who === "user"); }
  function whoOf(r) { return r.sender_name || r.sent_by || "?"; }
  function initials(n) { var p = String(n || "?").trim().split(/\s+/).filter(Boolean); return ((p[0] ? p[0][0] : "?") + (p.length > 1 ? p[1][0] : "")).toUpperCase(); }
  function avColor(n) { var s = 0, t = String(n || ""); for (var i = 0; i < t.length; i++) s += t.charCodeAt(i); return AV[s % AV.length]; }
  function catOf(t) { return CATS.indexOf(t) >= 0 ? t : "Other"; }
  function catClass(t) { return "cat-" + catOf(t).toLowerCase(); }
  function rowById(id) { for (var i = 0; i < S.rows.length; i++) if (String(S.rows[i].id) === String(id)) return S.rows[i]; return null; }
  function counts(rows) {
    var c = { open: 0, all: rows.length, done: 0, fresh: 0 };
    rows.forEach(function (r) { if (isOpenRow(r)) c.open++; else c.done++; if (colOf(r).k === "new") c.fresh++; });
    return c;
  }
  function matches(r) {
    if (S.cat && catOf(r.type) !== S.cat) return false;
    var q = String(S.q || "").trim().toLowerCase();
    if (!q) return true;
    return [whoOf(r), r.sent_by, r.title, r.message, r.page, r.sender_team, r.admin_reply, r.msg_search].join(" ").toLowerCase().indexOf(q) >= 0;
  }
  // v3.32: oldest first. A feedback with no date goes last, whichever way it is sorted.
  function hasDate(r) { return !!String((r && r.sent_at) || ""); }
  function byDate(a, b) {
    var x = String(a.sent_at), y = String(b.sent_at);
    if (x !== y) return x < y ? -1 : 1;
    return (Number(a.id) || 0) - (Number(b.id) || 0);
  }
  function sortRows(rows) {
    var dated = rows.filter(hasDate).sort(byDate), blank = rows.filter(function (r) { return !hasDate(r); }).sort(function (a, b) { return (Number(a.id) || 0) - (Number(b.id) || 0); });
    if (S.sort === "newest") dated.reverse();
    return dated.concat(blank);
  }
  function sortTip() { return S.sort === "newest" ? "Newest first. Click to show the oldest first." : "Oldest first. Click to show the newest first."; }
  function sortLabel() { return S.sort === "newest" ? "&#8595; Newest first" : "&#8593; Oldest first"; }
  function sortBtn(cls) { return '<button type="button" class="' + cls + '" data-kb="sort" title="' + h(sortTip()) + '" aria-label="' + h(sortTip()) + '">' + (S.sort === "newest" ? "&#8595;" : "&#8593;") + "</button>"; }
  function visibleCols() { return (VIEW_COLS[S.view] || VIEW_COLS.open).map(function (k) { return BY_KEY[k]; }); }
  function showTitle(r) { return !!(r.title && r.title !== String(r.message || "").split(/\r?\n/)[0].slice(0, 80)); }
  function normRow(r) { return Object.assign({}, r, { msg_count: Number(r.msg_count) || 0, last_who: r.last_who || "", msg_search: r.msg_search || "" }); }

  // ---------------------------------------------------------------- HTML builders (strings only)
  function seg() {
    var c = counts(S.rows);
    return VIEWS.map(function (v) {
      return '<button type="button" data-kb="view" data-v="' + v[0] + '" aria-pressed="' + (S.view === v[0]) + '">' + v[1] + "<b>" + c[v[0]] + "</b></button>";
    }).join("");
  }
  function chips() {
    return CATS.map(function (k) {
      return '<button type="button" class="kb-chip ' + catClass(k) + '" data-kb="cat" data-v="' + k + '" aria-pressed="' + (S.cat === k) + '"><i></i>' + k + "</button>";
    }).join("");
  }
  function cardHtml(r) {
    var col = colOf(r), who = whoOf(r), done = isDoneRow(r), n = r.msg_count || 0;
    var foot = (n ? '<span class="kb-n" title="' + n + ' message' + (n === 1 ? "" : "s") + '">' + I.chat + " " + n + "</span>" : "") +
      (needsReply(r) ? '<span class="kb-needs">Needs reply</span>' : "") +
      (done ? '<span class="kb-doneflag">' + I.check + " " + h(col.label) + "</span>" : "") +
      '<span class="kb-page">' + h(r.page || "") + "</span>";
    return '<div class="kb-card ' + catClass(r.type) + " is-" + col.k + (done ? " is-done" : "") + '" draggable="true" tabindex="0" role="button" data-kb="card" data-id="' + h(r.id) + '" aria-label="' + h(who + ", " + r.type + ", " + col.label) + '">' +
      '<div class="kb-ch"><span class="kb-av" style="background:' + avColor(who) + '">' + h(initials(who)) + '</span>' +
      '<div class="kb-who"><b>' + h(who) + "</b><span>" + h(r.sent_at) + '</span></div><span class="kb-tag">' + h(catOf(r.type)) + "</span></div>" +
      (showTitle(r) ? '<div class="kb-ttl">' + h(r.title) + "</div>" : "") +
      '<div class="kb-msg">' + h(r.message) + "</div>" +
      (r.has_image ? '<div class="kb-thumb"><img loading="lazy" alt="" src="' + h(base() + "api/feedback/" + r.id + "/image") + '" /></div>' : "") +
      '<div class="kb-cf">' + foot + "</div></div>";
  }
  function colHtml(col) {
    var rows = sortRows(S.rows.filter(function (r) { return colOf(r).k === col.k && matches(r); }));
    return '<div class="kb-col col-' + col.k + (col.k === "done" || col.k === "closed" ? " is-done" : "") + '"><div class="kb-col-h"><i style="background:' + col.c + '"></i>' + h(col.label) + sortBtn("kb-colsort") + '<span class="kb-cn">' + rows.length + "</span></div>" +
      '<div class="kb-col-b" data-col="' + col.k + '">' + (rows.length ? rows.map(cardHtml).join("") : '<div class="kb-empty">Nothing here</div>') + "</div></div>";
  }
  function boardHtml() {
    if (S.loading && !S.rows.length) return '<div class="kb-state">Loading&#8230;</div>';
    if (S.err) return '<div class="kb-state kb-err">Could not load feedback: ' + h(S.err) + ' <button type="button" class="kb-link" data-kb="refresh">Try again</button></div>';
    if (!isAdmin()) return '<div class="kb-state">Only an admin can see this page.</div>';
    var cols = visibleCols();
    return '<div class="kb-grid" style="grid-template-columns:repeat(' + cols.length + ',minmax(0,1fr))">' + cols.map(colHtml).join("") + "</div>";
  }
  // One conversation. opts.canEdit(m) tells whether a pencil is shown; opts.edit is the id being edited.
  function threadHtml(list, opts) {
    opts = opts || {};
    if (!list) return '<div class="kb-none">Loading&#8230;</div>';
    if (!list.length) return '<div class="kb-none">No messages yet.<br />' + (opts.emptyHint || "") + "</div>";
    return list.map(function (m) {
      var mine = opts.canEdit && opts.canEdit(m), editing = mine && String(opts.edit) === String(m.id);
      var body;
      if (editing) {
        body = '<textarea class="kb-editbox" id="kbEditBox" rows="3">' + h(m.text) + '</textarea><div class="kb-editrow"><button type="button" data-kb="editcancel">Cancel</button><button type="button" class="kb-go" data-kb="editsave" data-mid="' + h(m.id) + '">Save</button></div>';
      } else {
        body = '<span class="kb-txt">' + h(m.text) + "</span>" +
          (mine ? '<span class="kb-acts"><button type="button" title="Edit your message" aria-label="Edit your message" data-kb="edit" data-mid="' + h(m.id) + '">' + I.pen + "</button></span>" : "");
      }
      var label = (m.who === "admin" ? "Admin &#183; " : "") + h(m.name || m.by) + " &#183; " + h(m.at);
      return '<div class="kb-row ' + (m.who === "admin" ? "admin" : "user") + '" data-mid="' + h(m.id) + '"><div class="kb-who2">' + label + '</div><div class="kb-bub">' + body + "</div>" +
        (m.edited ? '<div class="kb-edited">edited</div>' : "") + "</div>";
    }).join("");
  }
  function adminCanEdit(m) { return m.who === "admin" && String(m.by || "").toLowerCase() === meSso(); }
  function modalHtml() {
    var r = rowById(S.openId); if (!r) return "";
    var col = colOf(r), who = whoOf(r), list = S.msgs[r.id], err = S.msgErr[r.id];
    var team = r.sender_team ? " &#183; " + h(r.sender_team) : "";
    var opts = COLS.map(function (c) { return '<option value="' + c.k + '"' + (c.k === col.k ? ' selected="selected"' : "") + ">" + h(c.label) + "</option>"; }).join("");
    var thread = err
      ? '<div class="kb-none kb-err">Could not load the conversation: ' + h(err) + '<br /><button type="button" class="kb-link" data-kb="retrymsg" data-id="' + h(r.id) + '">Try again</button></div>'
      : threadHtml(list, { canEdit: adminCanEdit, edit: S.edit, emptyHint: "Your message is saved here, and the sender sees it." });
    var draft = S.drafts[r.id] || "";
    return '<div class="kb-m-h"><span class="kb-av kb-av-l" style="background:' + avColor(who) + '">' + h(initials(who)) + "</span>" +
      '<div class="kb-who"><b>' + h(who) + "</b><span>" + h(r.sent_at) + (r.page ? " &#183; " + h(r.page) : "") + team + "</span></div>" +
      '<span class="kb-tag ' + catClass(r.type) + '">' + h(catOf(r.type)) + '</span><span class="kb-sp"></span>' +
      '<select class="kb-st" data-kb="status" data-id="' + h(r.id) + '" aria-label="Status" style="--c:' + col.c + '">' + opts + "</select>" +
      '<div class="kb-menu"><button type="button" class="kb-x" data-kb="menu" aria-label="More actions" aria-haspopup="true" aria-expanded="' + !!S.menu + '" title="More">' + I.more + "</button>" +
      '<div class="kb-menu-pop' + (S.menu ? " on" : "") + '"><button type="button" class="kb-danger" data-kb="del" data-id="' + h(r.id) + '">' + I.trash + " Delete feedback</button></div></div>" +
      '<button type="button" class="kb-x" data-kb="close" aria-label="Close" title="Close (Esc)">' + I.close + "</button></div>" +
      '<div class="kb-m-body"><div class="kb-m-l">' + (showTitle(r) ? "<h2>" + h(r.title) + "</h2>" : "") + '<p class="kb-full">' + h(r.message) + "</p>" +
      (r.has_image ? '<img class="kb-shot' + (S.zoom ? " zoom" : "") + '" data-kb="zoom" alt="Screenshot (click to enlarge)" title="Click to enlarge" src="' + h(base() + "api/feedback/" + r.id + "/image") + '" /><a class="kb-link" target="_blank" rel="noopener" href="' + h(base() + "api/feedback/" + r.id + "/image") + '">Open full size</a>' : "") + "</div>" +
      '<div class="kb-m-r"><div class="kb-thread" id="kbThread">' + thread + "</div>" +
      '<div class="kb-comp"><textarea id="kbDraft" rows="1" placeholder="Write a message to the sender..." aria-label="Message">' + h(draft) + '</textarea><button type="button" class="kb-send" id="kbSend" data-kb="send" aria-label="Send"' + ((!draft.trim() || S.sending) ? ' disabled="disabled"' : "") + ">" + I.send + "</button></div>" +
      '<div class="kb-hint">Enter to send &#183; Shift+Enter for a new line</div></div></div>';
  }
  // "My feedback" card of the sender, with the whole conversation and a reply box.
  function mineCardHtml(r, list, draft) {
    var col = colOf(r), who = whoOf(r);
    return '<div class="m-fcard kb-mine" data-fid="' + h(r.id) + '"><div class="m-fhead"><span class="m-fav" style="background:' + avColor(who) + '">' + h(initials(who)) + '</span>' +
      '<div class="m-fwho"><b>' + h(who) + "</b><span>" + h(r.sent_at) + (r.page ? " &#183; " + h(r.page) : "") + "</span></div>" +
      '<span class="kb-tag ' + catClass(r.type) + '">' + h(catOf(r.type)) + '</span><span class="m-fst" style="--c:' + col.c + '">' + h(col.label) + "</span></div>" +
      (showTitle(r) ? '<div class="m-ftitle">' + h(r.title) + "</div>" : "") + '<div class="m-fmsg">' + h(r.message) + "</div>" +
      (r.has_image ? '<a class="m-fimg" href="' + h(base() + "api/feedback/" + r.id + "/image") + '" target="_blank" rel="noopener"><img alt="" loading="lazy" src="' + h(base() + "api/feedback/" + r.id + "/image") + '" /></a>' : "") +
      (list.length ? '<div class="kb-thread kb-thread-mine">' + threadHtml(list, {}) + "</div>" : "") +
      '<div class="kb-comp kb-comp-mine"><textarea rows="1" data-kbdraft="' + h(r.id) + '" placeholder="' + (list.length ? "Write back..." : "Add a message...") + '" aria-label="Message">' + h(draft || "") + '</textarea><button type="button" class="kb-send" data-kb="minesend" data-id="' + h(r.id) + '" aria-label="Send">' + I.send + "</button></div>" +
      (r.status === "Open" ? '<div class="m-fact"><button type="button" class="m-link" data-kb="mineedit" data-id="' + h(r.id) + '">Edit</button><button type="button" class="m-link m-danger-t" data-kb="minedel" data-id="' + h(r.id) + '">Delete</button></div>' : "") + "</div>";
  }

  // ---------------------------------------------------------------- DOM writers
  function root() { return $("#fbk"); }
  function skeleton() {
    var r = root(); if (!r || r.getAttribute("data-built")) return;
    r.setAttribute("data-built", "1");
    r.innerHTML = '<div class="kb-bar"><div class="kb-seg" id="kbSeg" role="group" aria-label="Show"></div><span class="kb-new" id="kbNew" hidden="hidden"></span>' +
      '<div class="kb-chips" id="kbChips" role="group" aria-label="Category"></div>' +
      '<input class="kb-q" id="kbQ" type="search" placeholder="Search feedback..." aria-label="Search feedback" />' +
      '<button type="button" class="kb-btn kb-sort" id="kbSort" data-kb="sort"></button>' +
      '<span class="kb-sp"></span><a class="kb-btn" id="kbCsv" target="_blank" rel="noopener" href="' + h(base() + "api/feedback/export") + '">&#8681; Export CSV</a>' +
      '<button type="button" class="kb-btn kb-ic" data-kb="refresh" title="Refresh" aria-label="Refresh">' + I.refresh + "</button></div>" +
      '<div class="kb-board" id="kbBoard"></div>';
  }
  function renderBar() {
    var a = $("#kbSeg"), b = $("#kbChips"), n = $("#kbNew");
    if (a) a.innerHTML = seg();
    if (b) b.innerHTML = chips();
    if (n) { var f = counts(S.rows).fresh; n.textContent = f + " new"; n.hidden = !f; }
    var sb = $("#kbSort"); if (sb) { sb.innerHTML = sortLabel(); sb.setAttribute("title", sortTip()); sb.setAttribute("aria-label", sortTip()); }
  }
  function renderBoard() { var b = $("#kbBoard"); if (b) b.innerHTML = boardHtml(); }
  function renderAll() { skeleton(); renderBar(); renderBoard(); }
  function overlay() {
    var o = $("#kbOv");
    if (!o) {
      o = document.createElement("div"); o.id = "kbOv"; o.className = "kb-ov"; o.setAttribute("aria-hidden", "true");
      o.innerHTML = '<div class="kb-modal" id="kbModal" role="dialog" aria-modal="true" aria-label="Feedback"></div>';
      document.body.appendChild(o);
    }
    return o;
  }
  function renderModal(keepFocus) {
    var m = $("#kbModal"); if (!m) return;
    m.innerHTML = modalHtml();
    var t = $("#kbThread"); if (t) t.scrollTop = t.scrollHeight;
    if (keepFocus) { var d = $("#kbDraft"); if (d && d.focus) d.focus(); }
    var eb = $("#kbEditBox"); if (eb && eb.focus) { eb.focus(); if (eb.setSelectionRange) eb.setSelectionRange(eb.value.length, eb.value.length); }
  }

  // ---------------------------------------------------------------- loading
  function load(force) {
    if (S.loadP) return S.loadP;
    if (!force && Date.now() - S.loadedAt < 400) return Promise.resolve();
    S.loading = true; S.err = ""; renderAll();
    S.loadP = (async function () {
      var res = null;
      try { res = await call("GET", "/api/feedback/board"); } catch (e) { res = null; }
      S.loading = false; S.loadP = null; S.loadedAt = Date.now();
      if (!res || res.ok === false) { S.err = (res && res.error) || "No answer from the server."; S.rows = []; }
      else S.rows = (res.rows || []).map(normRow);
      renderAll();
      if (S.openId != null) { if (rowById(S.openId)) renderModal(); else closeModal(); }
    })();
    return S.loadP;
  }
  async function loadMsgs(id) {
    S.loadingMsg = true; delete S.msgErr[id];
    var res = null;
    try { res = await call("GET", "/api/feedback/" + id + "/messages"); } catch (e) { res = null; }
    S.loadingMsg = false;
    if (!res || res.ok === false) S.msgErr[id] = (res && res.error) || "No answer from the server."; else S.msgs[id] = res.rows || [];
    if (String(S.openId) === String(id)) renderModal();
  }

  // ---------------------------------------------------------------- actions
  function openCard(id) {
    if (!rowById(id)) return;
    S.openId = id; S.edit = null; S.zoom = false; S.menu = false;
    var o = overlay(); o.classList.add("on"); o.setAttribute("aria-hidden", "false");
    renderModal(true);
    if (!S.msgs[id]) loadMsgs(id);
  }
  function closeModal() {
    S.openId = null; S.edit = null; S.menu = false;
    var o = $("#kbOv"); if (o) { o.classList.remove("on"); o.setAttribute("aria-hidden", "true"); }
    renderBoard(); renderBar();
  }
  async function move(id, key) {
    var row = rowById(id), col = BY_KEY[key];
    if (!row || !col || colOf(row).k === col.k) return false;
    var before = row.status;
    row.status = col.db; renderBoard(); renderBar(); if (String(S.openId) === String(id)) renderModal();
    var res = await call("PUT", "/api/feedback/" + id + "/p1status", { status: key });
    if (!res || res.ok !== true) {
      row.status = before; renderBoard(); renderBar(); if (String(S.openId) === String(id)) renderModal();
      toast((res && res.error) || "Could not change the status.", false); return false;
    }
    toast("Moved to " + col.label + ".", true);
    try { loadFeedbackCount(); } catch (_) {}
    return true;
  }
  async function removeFeedback(id) {
    var row = rowById(id); if (!row) return false;
    if (!confirm('Delete "' + (row.title || "this feedback") + '" and its messages permanently?\n\nThis cannot be undone.')) return false;
    var res = await call("DELETE", "/api/feedback/" + id);
    if (!res || res.ok !== true) { toast((res && res.error) || "Could not delete.", false); return false; }
    S.rows = S.rows.filter(function (r) { return String(r.id) !== String(id); }); delete S.msgs[id]; delete S.drafts[id];
    toast("Feedback deleted.", true);
    try { loadFeedbackCount(); } catch (_) {}
    closeModal(); return true;
  }
  async function send() {
    var id = S.openId; if (id == null || S.sending) return false;
    var text = String(S.drafts[id] || "").trim(); if (!text) return false;
    S.sending = true; renderModal(true);
    var res = await call("POST", "/api/feedback/" + id + "/messages", { text: text });
    S.sending = false;
    if (!res || res.ok !== true) { toast((res && res.error) || "Could not send.", false); renderModal(true); return false; }
    (S.msgs[id] = S.msgs[id] || []).push(res.message);
    S.drafts[id] = "";
    var row = rowById(id);
    if (row) { row.msg_count = (row.msg_count || 0) + 1; row.last_who = res.message.who; if (res.message.who === "admin") row.admin_reply = res.message.text; }
    renderBoard(); renderBar(); renderModal(true);
    toast(res.message.who === "admin" ? "Sent. The sender will see it." : "Sent.", true);
    return true;
  }
  async function saveEdit(mid) {
    var id = S.openId, ta = $("#kbEditBox"), text = String((ta && ta.value) || "").trim();
    if (!text) { toast("A message cannot be empty.", false); return false; }
    var list = S.msgs[id] || [], m = null;
    list.forEach(function (x) { if (String(x.id) === String(mid)) m = x; });
    if (!m) return false;
    if (text === m.text) { S.edit = null; renderModal(); return true; }
    var res = await call("PUT", "/api/feedback/msg/" + mid, { text: text });
    if (!res || res.ok !== true) { toast((res && res.error) || "Could not save the change.", false); return false; }
    m.text = (res.message && res.message.text) || text; m.edited = true;
    var lastAdmin = null; list.forEach(function (x) { if (x.who === "admin") lastAdmin = x; });
    var row = rowById(id); if (row && lastAdmin && String(lastAdmin.id) === String(mid)) row.admin_reply = m.text;
    S.edit = null; renderModal(); toast("Message updated.", true);
    return true;
  }

  // act(kind, element): every click in the board / the pop-up arrives here
  function act(kind, el) {
    var g = function (k) { return el && el.getAttribute ? el.getAttribute(k) : null; };
    switch (kind) {
      case "view": S.view = VIEW_COLS[g("data-v")] ? g("data-v") : "open"; store("pmFbFilter", S.view); renderBar(); renderBoard(); break;
      case "cat": S.cat = S.cat === g("data-v") ? "" : g("data-v"); renderBar(); renderBoard(); break;
      case "refresh": load(true); break;
      case "sort": S.sort = S.sort === "newest" ? "oldest" : "newest"; store("pmFbSort", S.sort); renderBar(); renderBoard(); break;
      case "card": openCard(g("data-id")); break;
      case "close": closeModal(); break;
      case "menu": S.menu = !S.menu; renderModal(); break;
      case "del": S.menu = false; return removeFeedback(g("data-id"));
      case "zoom": S.zoom = !S.zoom; renderModal(); break;
      case "edit": S.edit = g("data-mid"); renderModal(); break;
      case "editcancel": S.edit = null; renderModal(); break;
      case "editsave": return saveEdit(g("data-mid"));
      case "send": return send();
      case "retrymsg": delete S.msgErr[g("data-id")]; renderModal(); return loadMsgs(g("data-id"));
      case "status": return move(g("data-id"), el.value);
      case "minesend": return mineSend(g("data-id"));
      case "mineedit": try { fbEdit(g("data-id")); } catch (_) {} break;
      case "minedel": try { fbDelete(g("data-id")); } catch (_) {} break;
    }
    return null;
  }

  // ---------------------------------------------------------------- events (thin: everything above is testable without a page)
  function inKb(t) { return !!(t && t.closest && t.closest("#fbk, #kbOv, #fbList")); }
  function onClick(e) {
    var t = e.target; if (!t || !t.closest) return;
    if (S.menu && !t.closest(".kb-menu")) { S.menu = false; renderModal(); }
    var el = t.closest("[data-kb]");
    if (!el) { if (t.id === "kbOv") closeModal(); return; }
    if (!inKb(el)) return;
    var kind = el.getAttribute("data-kb");
    if (kind === "status") return;                      // a <select> is handled by "change"
    act(kind, el);
  }
  function onChange(e) { var t = e.target; if (t && t.getAttribute && t.getAttribute("data-kb") === "status") act("status", t); }
  function onInput(e) {
    var t = e.target; if (!t) return;
    if (t.id === "kbQ") { S.q = t.value; renderBoard(); return; }
    if (t.id === "kbDraft") {
      if (S.openId == null) return;
      S.drafts[S.openId] = t.value;
      var b = $("#kbSend"); if (b) b.disabled = !String(t.value).trim() || S.sending;
      if (t.style) { t.style.height = "auto"; t.style.height = Math.min(120, t.scrollHeight || 42) + "px"; }
      return;
    }
    if (t.getAttribute && t.getAttribute("data-kbdraft") != null) MINE_DRAFT[t.getAttribute("data-kbdraft")] = t.value;
  }
  function onKey(e) {
    var t = e.target || {};
    if (e.key === "Escape") {
      if (S.openId != null) { if (S.edit != null) { S.edit = null; renderModal(); } else closeModal(); }
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      if (t.id === "kbDraft") { e.preventDefault(); send(); return; }
      if (t.getAttribute && t.getAttribute("data-kbdraft") != null) { e.preventDefault(); mineSend(t.getAttribute("data-kbdraft")); return; }
      if (t.id === "kbEditBox") { e.preventDefault(); if (S.edit != null) saveEdit(S.edit); return; }
      if (t.getAttribute && t.getAttribute("data-kb") === "card") { e.preventDefault(); act("card", t); }
    }
  }
  function onDragStart(e) {
    var c = e.target && e.target.closest && e.target.closest(".kb-card"); if (!c) return;
    S.dragId = c.getAttribute("data-id"); c.classList.add("drag");
    if (e.dataTransfer) { e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", String(S.dragId)); } catch (_) {} }
  }
  function onDragEnd() { S.dragId = null; document.querySelectorAll(".kb-card.drag, .kb-col-b.over").forEach(function (x) { x.classList.remove("drag"); x.classList.remove("over"); }); }
  function onDragOver(e) {
    var c = e.target && e.target.closest && e.target.closest(".kb-col-b");
    if (!c || S.dragId == null) return;
    e.preventDefault();
    document.querySelectorAll(".kb-col-b.over").forEach(function (x) { x.classList.remove("over"); });
    c.classList.add("over");
  }
  function onDrop(e) {
    var c = e.target && e.target.closest && e.target.closest(".kb-col-b");
    if (!c || S.dragId == null) return;
    e.preventDefault();
    var id = S.dragId; S.dragId = null; onDragEnd();
    move(id, c.getAttribute("data-col"));
  }

  // ---------------------------------------------------------------- "My feedback" (the chat icon): the sender's conversation
  var MINE_DRAFT = {}, MINE_THREADS = {}, mineTok = 0;
  function groupThreads(rows) { var by = {}; (rows || []).forEach(function (m) { (by[m.feedback_id] = by[m.feedback_id] || []).push(m); }); return by; }
  async function renderMine() {
    var box = $("#fbList"); if (!box) return;
    var tok = ++mineTok;
    var f = ($("#fbFilter") || {}).value || "";
    var rows = [];
    try { rows = (FB.rows || []).filter(function (r) { return !f || r.status === f; }); } catch (_) { rows = []; }
    var res = null;
    try { res = await call("GET", "/api/feedback/threads"); } catch (_) { res = null; }
    if (tok !== mineTok) return;                                    // a newer draw is already on its way
    if (res && res.ok !== false) MINE_THREADS = groupThreads(res.rows);
    box.innerHTML = rows.length
      ? '<div class="m-fmine">' + rows.map(function (r) { return mineCardHtml(r, MINE_THREADS[r.id] || [], MINE_DRAFT[r.id]); }).join("") + "</div>"
      : '<div class="m-empty">No feedback yet.</div>';
    call("POST", "/api/feedback/seen", {}).then(function () { return kbBadge(true); }).catch(function () {});
  }
  async function mineSend(id) {
    var text = String(MINE_DRAFT[id] || "").trim(); if (!text) return false;
    var res = await call("POST", "/api/feedback/" + id + "/messages", { text: text });
    if (!res || res.ok !== true) { toast((res && res.error) || "Could not send.", false); return false; }
    MINE_DRAFT[id] = ""; (MINE_THREADS[id] = MINE_THREADS[id] || []).push(res.message);
    toast("Sent.", true);
    renderMine();
    return true;
  }

  // ---------------------------------------------------------------- style (injected, so only this file is needed)
  var CSS = [
    "#view-feedback > *:not(#fbk){display:none!important}",
    "#view-feedback > #fbk{display:block!important}",
    "#fbk{--kb-line:#e6e8ee;--kb-ink:#1f2330;--kb-mute:#6b7080;--kb-navy:#2b2a3d;color:var(--kb-ink);font-size:13px}",
    "#fbk .kb-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 14px}",
    "#fbk .kb-sp,.kb-modal .kb-sp{flex:1}",
    "#fbk .kb-seg{display:inline-flex;background:#e3e6f2;border-radius:999px;padding:3px}",
    "#fbk .kb-seg button{font:inherit;border:0;background:transparent;color:var(--kb-mute);padding:5px 13px;border-radius:999px;cursor:pointer;font-weight:600}",
    "#fbk .kb-seg button b{font-weight:600;opacity:.7;margin-left:4px}",
    "#fbk .kb-seg button[aria-pressed=true]{background:#fff;color:var(--kb-ink);box-shadow:0 1px 3px rgba(30,40,90,.15)}",
    "#fbk .kb-new{background:#fde8ef;color:#b40e4d;font-weight:700;font-size:11px;border-radius:999px;padding:3px 10px}",
    "#fbk .kb-new[hidden]{display:none}",
    "#fbk .kb-chips{display:flex;gap:6px;flex-wrap:wrap}",
    "#fbk .kb-chip{--kc:#6b7385;font:inherit;font-size:12px;display:inline-flex;align-items:center;gap:6px;border:1px solid var(--kb-line);background:#fff;color:var(--kb-mute);border-radius:999px;padding:4px 11px;cursor:pointer}",
    "#fbk .kb-chip i{width:8px;height:8px;border-radius:50%;background:var(--kc)}",
    "#fbk .kb-chip[aria-pressed=true]{background:var(--kb-navy);border-color:var(--kb-navy);color:#fff}",
    "#fbk .kb-q{border:1px solid var(--kb-line);background:#fff;border-radius:999px;padding:6px 13px;font:inherit;width:190px;outline:none}",
    "#fbk .kb-q:focus{border-color:#9aa6e8}",
    "#fbk .kb-btn{font:inherit;border:1px solid var(--kb-line);background:#fff;color:var(--kb-ink);border-radius:9px;padding:6px 12px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}",
    "#fbk .kb-btn:hover{background:#f6f7fb}",
    "#fbk .kb-ic{padding:6px 8px}",
    "#fbk .kb-sort{gap:6px;font-weight:600}",
    "#fbk .kb-colsort{font:inherit;border:0;background:transparent;color:var(--kb-mute);cursor:pointer;border-radius:6px;padding:0 5px;font-size:13px;line-height:18px}",
    "#fbk .kb-colsort:hover{background:#e8ebf6;color:var(--kb-ink)}",
    "#fbk .kb-state{padding:34px;text-align:center;color:var(--kb-mute);background:#fff;border:1px dashed var(--kb-line);border-radius:12px}",
    "#fbk .kb-err,.kb-modal .kb-err{color:#b4233e}",
    "#fbk .kb-link,.kb-modal .kb-link{font:inherit;background:none;border:0;color:#b40e4d;text-decoration:underline;cursor:pointer;padding:0 2px}",
    /* board */
    "#fbk .kb-grid{display:grid;gap:14px;align-items:start}",
    "#fbk .kb-col{background:rgba(255,255,255,.55);border:1px solid #e1e5f3;border-radius:14px;min-height:180px;display:flex;flex-direction:column}",
    "#fbk .kb-col-h{display:flex;align-items:center;gap:8px;padding:11px 13px 8px;font-weight:700}",
    "#fbk .kb-col-h i{width:9px;height:9px;border-radius:50%}",
    "#fbk .kb-cn{margin-left:auto;background:#e8ebf6;color:var(--kb-mute);border-radius:999px;padding:0 8px;font-size:11px}",
    "#fbk .kb-col.is-done{background:rgba(238,240,244,.7)}",
    "#fbk .kb-col.is-done .kb-col-h{color:var(--kb-mute)}",
    "#fbk .kb-col-b{padding:4px 10px 12px;display:flex;flex-direction:column;gap:10px;min-height:110px;flex:1;border-radius:0 0 14px 14px}",
    "#fbk .kb-col-b.over{background:#e9eefc;outline:2px dashed #9aa6e8;outline-offset:-4px}",
    "#fbk .kb-empty{color:#a0a5b3;text-align:center;padding:24px 8px;font-size:12px}",
    /* category tints */
    ".cat-bug{--kc:#d92d4a;--kt:rgba(217,45,74,.10);--kt2:rgba(217,45,74,.14);--ki:#a1122f}",
    ".cat-idea{--kc:#e0a100;--kt:rgba(245,158,11,.13);--kt2:rgba(245,158,11,.20);--ki:#8a5b00}",
    ".cat-question{--kc:#3b82f6;--kt:rgba(59,130,246,.10);--kt2:rgba(59,130,246,.15);--ki:#1f55c4}",
    ".cat-other{--kc:#8b5cf6;--kt:rgba(139,92,246,.10);--kt2:rgba(139,92,246,.15);--ki:#5b34b8}",
    "#fbk .kb-card{background:linear-gradient(135deg,var(--kt) 0%,#fff 62%);border:1px solid var(--kb-line);border-left:4px solid var(--kc);border-radius:12px;padding:12px 13px;cursor:pointer;box-shadow:0 1px 2px rgba(30,40,90,.05);transition:box-shadow .15s,transform .15s,opacity .15s,filter .15s}",
    "#fbk .kb-card:hover,#fbk .kb-card:focus-visible{box-shadow:0 6px 16px rgba(30,40,90,.12);transform:translateY(-1px);outline:none}",
    "#fbk .kb-card.drag{opacity:.45}",
    /* done = greyed out; hover brings the colour back so it can still be read comfortably */
    "#fbk .kb-card.is-done{opacity:.62;filter:grayscale(.9)}",
    "#fbk .kb-card.is-done:hover,#fbk .kb-card.is-done:focus-visible{opacity:1;filter:none}",
    "#fbk .kb-card.is-closed{border-left-style:dashed}",
    "#fbk .kb-card.is-done .kb-ttl{color:#4a4f5e}",
    "#fbk .kb-ch{display:flex;align-items:center;gap:8px}",
    ".kb-av,#fbk .kb-av{width:26px;height:26px;border-radius:50%;color:#fff;font-weight:700;font-size:11px;display:grid;place-items:center;flex:none}",
    ".kb-av-l{width:32px;height:32px;font-size:12px}",
    ".kb-who{min-width:0;line-height:1.15}",
    ".kb-who b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".kb-who span{color:var(--kb-mute,#6b7080);font-size:11px}",
    ".kb-tag{margin-left:auto;font-size:11px;font-weight:700;border-radius:8px;padding:2px 9px;background:var(--kt2,#eef0f4);color:var(--ki,#4a4f5e);white-space:nowrap}",
    "#fbk .kb-ttl{font-weight:700;margin:9px 0 3px}",
    "#fbk .kb-msg{color:#30344a;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin-top:8px;white-space:pre-wrap;word-break:break-word}",
    "#fbk .kb-ttl+.kb-msg{margin-top:0}",
    "#fbk .kb-thumb{margin-top:8px;border-radius:8px;overflow:hidden;border:1px solid var(--kb-line);max-height:96px}",
    "#fbk .kb-thumb img{display:block;width:100%;height:96px;object-fit:cover}",
    "#fbk .kb-cf{display:flex;align-items:center;gap:8px;margin-top:10px;color:var(--kb-mute);font-size:11.5px;flex-wrap:wrap}",
    "#fbk .kb-n{display:inline-flex;align-items:center;gap:4px}",
    "#fbk .kb-needs{color:#d97706;font-weight:700}",
    "#fbk .kb-doneflag{display:inline-flex;align-items:center;gap:4px;font-weight:700;color:#4a4f5e}",
    "#fbk .kb-page{margin-left:auto}",
    /* pop-up */
    ".kb-ov{position:fixed;inset:0;background:rgba(25,28,50,.45);display:none;align-items:center;justify-content:center;padding:22px;z-index:150}",
    ".kb-ov.on{display:flex}",
    ".kb-modal{background:#fff;border-radius:16px;width:min(1040px,100%);height:min(680px,calc(100vh - 44px));display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(20,24,60,.35);overflow:hidden;color:#1f2330;font-size:13px}",
    ".kb-m-h{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #e6e8ee}",
    ".kb-st{font:inherit;font-weight:700;border:1px solid #e6e8ee;border-radius:9px;padding:5px 8px;background:#fff;color:var(--c,#1f2330)}",
    ".kb-x{border:0;background:transparent;color:#6b7080;cursor:pointer;border-radius:8px;padding:6px;display:inline-flex}",
    ".kb-x:hover{background:#f1f2f6;color:#1f2330}",
    ".kb-menu{position:relative}",
    ".kb-menu-pop{position:absolute;right:0;top:34px;background:#fff;border:1px solid #e6e8ee;border-radius:10px;box-shadow:0 8px 24px rgba(30,40,90,.18);padding:5px;min-width:170px;display:none;z-index:5}",
    ".kb-menu-pop.on{display:block}",
    ".kb-menu-pop button{display:flex;gap:8px;align-items:center;width:100%;border:0;background:transparent;font:inherit;text-align:left;padding:8px 10px;border-radius:7px;cursor:pointer}",
    ".kb-menu-pop button:hover{background:#f6f7fb}",
    ".kb-menu-pop .kb-danger{color:#c0262d}",
    ".kb-m-body{display:grid;grid-template-columns:1.05fr 1fr;flex:1;min-height:0}",
    ".kb-m-l{padding:18px 20px;overflow:auto;border-right:1px solid #e6e8ee}",
    ".kb-m-l h2{font-size:16px;margin:0 0 8px}",
    ".kb-m-l .kb-full{margin:0 0 14px;line-height:1.55;white-space:pre-wrap;word-break:break-word}",
    ".kb-shot{display:block;max-width:100%;max-height:230px;border-radius:10px;border:1px solid #e6e8ee;cursor:zoom-in;margin-bottom:6px}",
    ".kb-shot.zoom{max-height:none;cursor:zoom-out}",
    ".kb-m-r{display:flex;flex-direction:column;min-height:0;background:#fafbfe}",
    ".kb-thread{flex:1;overflow:auto;padding:16px 16px 6px;display:flex;flex-direction:column;gap:10px}",
    ".kb-none{margin:auto;color:#a0a5b3;text-align:center}",
    ".kb-row{display:flex;flex-direction:column;max-width:86%}",
    ".kb-row.admin{align-self:flex-end;align-items:flex-end}",
    ".kb-row.user{align-self:flex-start;align-items:flex-start}",
    ".kb-who2{font-size:11px;color:#6b7080;margin:0 4px 3px}",
    ".kb-bub{position:relative;padding:9px 12px;border-radius:14px;line-height:1.5;white-space:pre-wrap;word-break:break-word}",
    ".kb-row.admin .kb-bub{background:#eaf1ff;border:1px solid #cfe0ff;border-bottom-right-radius:4px}",
    ".kb-row.user .kb-bub{background:#fff;border:1px solid #e6e8ee;border-bottom-left-radius:4px}",
    ".kb-edited{font-size:10.5px;color:#6b7080;margin:3px 4px 0}",
    ".kb-acts{position:absolute;top:-12px;right:6px;display:none;gap:2px;background:#fff;border:1px solid #e6e8ee;border-radius:8px;padding:2px}",
    ".kb-bub:hover .kb-acts,.kb-bub:focus-within .kb-acts{display:flex}",
    ".kb-acts button{border:0;background:transparent;cursor:pointer;color:#6b7080;padding:3px 5px;border-radius:6px;display:inline-flex}",
    ".kb-acts button:hover{background:#f1f2f6;color:#1f2330}",
    ".kb-editbox{width:100%;min-width:260px;font:inherit;border:1px solid #9aa6e8;border-radius:9px;padding:7px 9px;resize:vertical;min-height:54px;outline:none}",
    ".kb-editrow{display:flex;gap:6px;justify-content:flex-end;margin-top:6px}",
    ".kb-editrow button{font:inherit;border-radius:8px;padding:4px 11px;cursor:pointer;border:1px solid #e6e8ee;background:#fff}",
    ".kb-editrow .kb-go{background:#2b2a3d;border-color:#2b2a3d;color:#fff}",
    ".kb-comp{display:flex;gap:8px;align-items:flex-end;padding:12px 14px;border-top:1px solid #e6e8ee;background:#fff}",
    ".kb-comp textarea{flex:1;font:inherit;border:1px solid #e6e8ee;border-radius:12px;padding:9px 11px;resize:none;height:42px;max-height:120px;outline:none}",
    ".kb-comp textarea:focus{border-color:#9aa6e8}",
    ".kb-send{border:0;background:#2b2a3d;color:#fff;border-radius:11px;width:42px;height:42px;cursor:pointer;display:grid;place-items:center;flex:none}",
    ".kb-send:disabled{opacity:.35;cursor:default}",
    ".kb-hint{font-size:11px;color:#a0a5b3;padding:0 16px 8px;background:#fff;text-align:right}",
    /* the sender's own list */
    ".kb-mine .kb-thread-mine{padding:10px 0 4px;max-height:260px}",
    ".kb-mine .kb-comp-mine{padding:8px 0 2px;border-top:0;background:transparent}",
    ".kb-mine .kb-comp-mine textarea{height:38px}",
    ".kb-mine .kb-send{width:38px;height:38px}",
    "@media (max-width:900px){.kb-m-body{grid-template-columns:1fr}.kb-m-l{border-right:0;border-bottom:1px solid #e6e8ee;max-height:40%}}"
  ].join("\n");
  function injectCss() {
    if (typeof document === "undefined" || document.getElementById("kbCss")) return;
    var st = document.createElement("style"); st.id = "kbCss"; st.textContent = CSS; (document.head || document.body).appendChild(st);
  }

  // ---------------------------------------------------------------- start
  function mount() {
    var view = $("#view-feedback"); if (!view) return false;
    if (!$("#fbk")) { var r = document.createElement("div"); r.id = "fbk"; r.className = "kb"; view.appendChild(r); }
    return true;
  }
  function show() { if (mount()) { renderAll(); return load(false); } return Promise.resolve(); }
  function install() {
    // methods.js skips a function that is already marked __pm, so these stay ours whichever script runs first.
    var lf = function loadAdminFeedback() { if (mount()) { renderAll(); return load(true); } return Promise.resolve(); };
    lf.__pm = true; window.loadAdminFeedback = lf;
    var fr = function fbRenderList() { return renderMine(); };
    fr.__pm = true; window.fbRenderList = fr;
  }
  function start() {
    injectCss(); mount(); renderAll();
    document.addEventListener("click", onClick);
    document.addEventListener("change", onChange);
    document.addEventListener("input", onInput);
    document.addEventListener("keydown", onKey);
    document.addEventListener("dragstart", onDragStart);
    document.addEventListener("dragend", onDragEnd);
    document.addEventListener("dragover", onDragOver);
    document.addEventListener("drop", onDrop);
    var view = $("#view-feedback");
    if (view && typeof MutationObserver === "function") new MutationObserver(function () { if (!view.hidden) show(); }).observe(view, { attributes: true, attributeFilter: ["hidden"] });
    var ff = $("#fbFilter");                                       // methods.js re-draws the old list on a filter change: draw ours after it
    if (ff) ff.addEventListener("change", function () { setTimeout(renderMine, 30); });
    if (view && !view.hidden) show();
  }
    // ===== v3.56: images in replies (sender and admin) =====
  // Attach with the paperclip, paste (Ctrl+V) or drop an image on the message box. Up to 3 per message; each is scaled down
  // to 1600 px. An image-only message is saved with the text "[image]" (hidden in the chat). Images are stored by
  // routes/feedback.js (POST /api/feedback/msgimg) and listed with GET /api/feedback/msgimg?ids=...
  var IMG_ONLY = "[image]", ATT_MAX = 3, ATT = {}, IMGS = {}, ATT_BUSY = {};
  var IC_CLIP = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l9-9a3.7 3.7 0 0 1 5.2 5.2l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.4-8.4"/></svg>';
  var attKey = function (kind, id) { return kind + ":" + id; };
  var attList = function (key) { return ATT[key] || (ATT[key] = []); };
  (function () {
    if (typeof document === "undefined" || document.getElementById("kbCss2")) return;
    var st = document.createElement("style"); st.id = "kbCss2";
    st.textContent = [
      ".kb-att{display:flex;gap:8px;flex-wrap:wrap;padding:8px 14px 0;background:#fff}.kb-att:empty{display:none}",
      ".kb-att-i{position:relative;width:58px;height:58px;border-radius:9px;overflow:hidden;border:1px solid #e6e8ee;background:#f3f4f8}",
      ".kb-att-i img{display:block;width:100%;height:100%;object-fit:cover}",
      ".kb-att-i button{position:absolute;top:2px;right:2px;width:18px;height:18px;border:0;border-radius:50%;background:rgba(30,34,60,.78);color:#fff;font-size:12px;line-height:18px;padding:0;cursor:pointer}",
      ".kb-attbtn{border:0;background:transparent;color:#6b7080;width:34px;height:42px;cursor:pointer;display:grid;place-items:center;flex:none;border-radius:10px}",
      ".kb-attbtn:hover{background:#f1f2f6;color:#1f2330}",
      ".kb-comp.kb-drop{outline:2px dashed #9aa6e8;outline-offset:-3px}",
      ".kb-imgs{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}",
      ".kb-imgs img{display:block;max-width:230px;max-height:170px;border-radius:9px;border:1px solid #e6e8ee;cursor:zoom-in;background:#fff}",
      ".kb-mine .kb-att{padding:6px 0 0;background:transparent}",
      ".kb-mine .kb-attbtn{height:38px}"
    ].join("\n");
    (document.head || document.documentElement).appendChild(st);
  })();
  // ---- scale an image file down and return it as a JPEG data URL ----
  function attPrepare(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type || "")) return reject(new Error("Please choose an image file."));
      var rd = new FileReader();
      rd.onerror = function () { reject(new Error("The image could not be read.")); };
      rd.onload = function () {
        var im = new Image();
        im.onerror = function () { reject(new Error("The image could not be read.")); };
        im.onload = function () {
          var k = Math.min(1, 1600 / (im.width || 1600)), c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
          var ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(im, 0, 0, c.width, c.height);
          resolve(c.toDataURL("image/jpeg", 0.85));
        };
        im.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  }
  async function attAdd(key, files) {
    var list = attList(key), arr = Array.prototype.slice.call(files || []);
    if (!arr.length) return;
    if (list.length >= ATT_MAX) { toast("Up to " + ATT_MAX + " images per message.", false); return; }
    for (var i = 0; i < arr.length; i++) {
      if (list.length >= ATT_MAX) { toast("Up to " + ATT_MAX + " images per message.", false); break; }
      try { list.push(await attPrepare(arr[i])); } catch (e) { toast(e.message || "The image could not be added.", false); }
    }
    attRefresh(key);
  }
  function attStripHtml(key) {
    return attList(key).map(function (src, i) {
      return '<span class="kb-att-i"><img alt="Attached image ' + (i + 1) + '" src="' + h(src) + '" /><button type="button" data-attrm="' + i + '" data-attkey="' + h(key) + '" aria-label="Remove image" title="Remove">&times;</button></span>';
    }).join("");
  }
  function attSendState() {
    var id = S.openId, b = $("#kbSend"); if (!b || id == null) return;
    b.disabled = !(String(S.drafts[id] || "").trim() || attList(attKey("m", id)).length) || S.sending;
  }
  function attRefresh(key) {
    Array.prototype.forEach.call(document.querySelectorAll('.kb-att[data-attkey="' + key + '"]'), function (el) { el.innerHTML = attStripHtml(key); });
    if (key.charAt(0) === "m") attSendState();
  }
  // ---- composers ----
  function attEnhance(comp, key) {
    if (!comp || comp.getAttribute("data-att")) return;
    comp.setAttribute("data-att", key);
    var strip = document.createElement("div"); strip.className = "kb-att"; strip.setAttribute("data-attkey", key); strip.innerHTML = attStripHtml(key);
    comp.parentNode.insertBefore(strip, comp);
    var btn = document.createElement("button"); btn.type = "button"; btn.className = "kb-attbtn"; btn.setAttribute("data-kbatt", key);
    btn.title = "Add an image (or paste one with Ctrl+V)"; btn.setAttribute("aria-label", "Add an image"); btn.innerHTML = IC_CLIP;
    comp.insertBefore(btn, comp.firstChild);
    var fi = document.createElement("input"); fi.type = "file"; fi.accept = "image/*"; fi.multiple = true; fi.hidden = true; fi.setAttribute("data-kbfile", key);
    comp.appendChild(fi);
  }
  function attEnhanceModal() {
    var id = S.openId; if (id == null) return;
    attEnhance($("#kbModal .kb-comp"), attKey("m", id));
    var hint = $("#kbModal .kb-hint"); if (hint && !/image/i.test(hint.textContent)) hint.innerHTML += " &#183; Ctrl+V adds an image";
    attSendState();
  }
  function attEnhanceMine(box) {
    Array.prototype.forEach.call(box.querySelectorAll(".kb-mine[data-fid]"), function (card) {
      attEnhance(card.querySelector(".kb-comp-mine"), attKey("u", card.getAttribute("data-fid")));
    });
  }
  // ---- images shown inside the chat ----
  async function attLoad(ids) {
    ids = (ids || []).filter(function (x) { return x != null && x !== ""; });
    if (!ids.length) return;
    var res = null;
    try { res = await call("GET", "/api/feedback/msgimg?ids=" + encodeURIComponent(ids.join(","))); } catch (_) { res = null; }
    if (!res || res.ok === false) return;
    var seen = {};
    (res.rows || []).forEach(function (r) { (seen[r.message_id] = seen[r.message_id] || []).push(r.id); });
    Object.keys(seen).forEach(function (mid) { IMGS[mid] = seen[mid]; });
  }
  function attShowImages(root) {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll(".kb-row[data-mid]"), function (row) {
      var mid = row.getAttribute("data-mid"), list = IMGS[mid], bub = row.querySelector(".kb-bub");
      if (!list || !list.length || !bub || bub.querySelector(".kb-imgs")) return;
      var txt = bub.querySelector(".kb-txt");
      if (txt && String(txt.textContent).trim() === IMG_ONLY) txt.style.display = "none";
      var box = document.createElement("div"); box.className = "kb-imgs";
      list.forEach(function (id) { var a = document.createElement("a"); a.href = base() + "api/feedback/msgimg/" + id; a.target = "_blank"; a.rel = "noopener"; a.title = "Open full size"; var im = document.createElement("img"); im.loading = "lazy"; im.alt = "Image"; im.src = a.href; a.appendChild(im); box.appendChild(a); });
      bub.appendChild(box);
    });
  }
  async function attUpload(fid, mid, imgs) {
    var ok = 0, failed = 0;
    for (var i = 0; i < imgs.length; i++) {
      var r = null;
      try { r = await call("POST", "/api/feedback/msgimg", { feedback_id: parseInt(fid, 10), message_id: parseInt(mid, 10), image: imgs[i] }); } catch (_) { r = null; }
      if (r && r.ok === true && r.id != null) { (IMGS[mid] = IMGS[mid] || []).push(r.id); ok++; } else failed++;
    }
    return { ok: ok, failed: failed };
  }
  // ---- wrap the renderers (assigned before start() registers its listeners) ----
  var _renderModal = renderModal;
  renderModal = function () { _renderModal.apply(this, arguments); try { attEnhanceModal(); attShowImages($("#kbThread")); } catch (e) { console.error("[feedback images]", e); } };
  var _loadMsgs = loadMsgs;
  loadMsgs = async function (id) { await _loadMsgs.apply(this, arguments); try { await attLoad([id]); if (String(S.openId) === String(id)) attShowImages($("#kbThread")); } catch (e) { console.error("[feedback images]", e); } };
  var _renderMine = renderMine;
  renderMine = async function () {
    await _renderMine.apply(this, arguments);
    try {
      var box = $("#fbList"); if (!box) return;
      attEnhanceMine(box);
      var ids = Array.prototype.map.call(box.querySelectorAll(".kb-mine[data-fid]"), function (e) { return e.getAttribute("data-fid"); });
      if (ids.length) { await attLoad(ids); attShowImages(box); }
    } catch (e) { console.error("[feedback images]", e); }
  };
  var _onInput = onInput;
  onInput = function (e) { _onInput.apply(this, arguments); var t = e && e.target; if (t && t.id === "kbDraft") attSendState(); };
  // ---- send: the admin's pop-up and the sender's own list. A message with only images is saved as "[image]". ----
  send = async function () {
    var id = S.openId; if (id == null || S.sending) return false;
    var key = attKey("m", id), imgs = attList(key).slice(), text = String(S.drafts[id] || "").trim();
    if (!text && !imgs.length) return false;
    S.sending = true; renderModal(true);
    var res = await call("POST", "/api/feedback/" + id + "/messages", { text: text || IMG_ONLY });
    if (!res || res.ok !== true) { S.sending = false; toast((res && res.error) || "Could not send.", false); renderModal(true); return false; }
    (S.msgs[id] = S.msgs[id] || []).push(res.message);
    S.drafts[id] = "";
    var up = imgs.length ? await attUpload(id, res.message.id, imgs) : { ok: 0, failed: 0 };
    S.sending = false; ATT[key] = [];
    var row = rowById(id);
    if (row) { row.msg_count = (row.msg_count || 0) + 1; row.last_who = res.message.who; if (res.message.who === "admin") row.admin_reply = res.message.text; }
    renderBoard(); renderBar(); renderModal(true);
    if (up.failed) toast("Sent, but " + up.failed + " image" + (up.failed === 1 ? "" : "s") + " could not be uploaded.", false);
    else toast(res.message.who === "admin" ? "Sent. The sender will see it." : "Sent.", true);
    return true;
  };
  mineSend = async function (id) {
    var key = attKey("u", id), imgs = attList(key).slice(), text = String(MINE_DRAFT[id] || "").trim();
    if (!text && !imgs.length) return false;
    if (ATT_BUSY[key]) return false;
    ATT_BUSY[key] = true;
    try {
      var res = await call("POST", "/api/feedback/" + id + "/messages", { text: text || IMG_ONLY });
      if (!res || res.ok !== true) { toast((res && res.error) || "Could not send.", false); return false; }
      MINE_DRAFT[id] = ""; (MINE_THREADS[id] = MINE_THREADS[id] || []).push(res.message);
      var up = imgs.length ? await attUpload(id, res.message.id, imgs) : { ok: 0, failed: 0 };
      ATT[key] = [];
      if (up.failed) toast("Sent, but " + up.failed + " image" + (up.failed === 1 ? "" : "s") + " could not be uploaded.", false); else toast("Sent.", true);
      renderMine();
      return true;
    } finally { ATT_BUSY[key] = false; }
  };
  // ---- events: attach button, remove, file picker, paste, drop ----
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var b = t.closest("[data-kbatt]");
    if (b) { var fi = b.parentNode && b.parentNode.querySelector("[data-kbfile]"); if (fi) fi.click(); return; }
    var rm = t.closest("[data-attrm]");
    if (rm) { var k = rm.getAttribute("data-attkey"); attList(k).splice(parseInt(rm.getAttribute("data-attrm"), 10), 1); attRefresh(k); }
  });
  document.addEventListener("change", function (e) {
    var t = e.target; if (!t || !t.getAttribute || t.getAttribute("data-kbfile") == null) return;
    var files = Array.prototype.slice.call(t.files || []); t.value = "";
    attAdd(t.getAttribute("data-kbfile"), files);
  });
  function attKeyOf(t) {
    if (!t) return "";
    if (t.id === "kbDraft" && S.openId != null) return attKey("m", S.openId);
    if (t.getAttribute && t.getAttribute("data-kbdraft") != null) return attKey("u", t.getAttribute("data-kbdraft"));
    return "";
  }
  document.addEventListener("paste", function (e) {
    var key = attKeyOf(e.target); if (!key) return;
    var items = Array.prototype.slice.call((e.clipboardData || {}).items || []).filter(function (x) { return x.type && x.type.indexOf("image/") === 0; });
    if (!items.length) return;
    e.preventDefault();
    attAdd(key, items.map(function (x) { return x.getAsFile(); }).filter(Boolean));
  });
  document.addEventListener("dragover", function (e) {
    var c = e.target && e.target.closest && e.target.closest(".kb-comp[data-att]");
    if (!c || !e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") < 0) return;
    e.preventDefault(); c.classList.add("kb-drop");
  });
  document.addEventListener("dragleave", function (e) { var c = e.target && e.target.closest && e.target.closest(".kb-comp"); if (c) c.classList.remove("kb-drop"); });
  document.addEventListener("drop", function (e) {
    var c = e.target && e.target.closest && e.target.closest(".kb-comp[data-att]");
    if (!c) return;
    c.classList.remove("kb-drop");
    if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    e.preventDefault(); attAdd(c.getAttribute("data-att"), e.dataTransfer.files);
  });
  // ===== end v3.56 =====

    // ===== v3.57: the chat badge follows the server =====
  // The number on the chat icon comes from GET /api/feedback/badge: for an admin it is how many feedback are still "New",
  // for a sender how many replies to their own feedback are unread. It is read again when the board loads, after a card is
  // moved or deleted, and after "My feedback" is opened. (Before, it was only forced to 0 on a click and never refreshed
  // when the board changed, so it could say 8 while nothing was waiting.)
  var kbBadgeAt = 0;
  function kbBadge(force) {
    if (kbAdminNoBadge()) return Promise.resolve();   // v3.58
    var btn = $("#chatBtn"); if (!btn) return Promise.resolve();
    if (!force && Date.now() - kbBadgeAt < 1500) return Promise.resolve();
    kbBadgeAt = Date.now();
    return Promise.resolve(call("GET", "/api/feedback/badge")).then(function (d) {
      if (!d || d.ok === false) return;
      var n = Number(d.count) || 0, b = $(".m-fbadge", btn);
      if (!b) { if (!n) return; b = document.createElement("i"); b.className = "m-fbadge"; btn.style.position = "relative"; btn.appendChild(b); }
      b.textContent = n > 99 ? "99+" : String(n); b.hidden = !n;
      btn.title = n ? (d.admin ? n + " new feedback" : n + " new repl" + (n === 1 ? "y" : "ies") + " to your feedback") : "Send feedback";
    }).catch(function () {});
  }
  var _kbMove = move;
  move = async function () { var ok = await _kbMove.apply(this, arguments); kbBadge(true); return ok; };
  var _kbRemove = removeFeedback;
  removeFeedback = async function () { var ok = await _kbRemove.apply(this, arguments); kbBadge(true); return ok; };
  var _kbLoad = load;
  load = function () { var p = _kbLoad.apply(this, arguments); try { Promise.resolve(p).then(function () { kbBadge(); }); } catch (_) {} return p; };
  // ===== end v3.57 =====

    // ===== v3.58: admins use Feedback without a notification badge =====
  // Keep the chat/Feedback button itself. Only suppress its red badge for admins.
  // Normal users keep the unread-replies badge.
  function kbAdminNoBadge() {
    if (!isAdmin()) return false;
    var btn = $("#chatBtn"); if (!btn) return true;
    var b = $(".m-fbadge", btn);
    if (b) { b.hidden = true; b.textContent = "0"; }
    btn.title = "Send feedback";
    return true;
  }
  (function () {
    function hide() { try { kbAdminNoBadge(); } catch (_) {} }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hide); else hide();
    var n = 0, iv = setInterval(function () { hide(); if (++n > 20) clearInterval(iv); }, 500);
    document.addEventListener("click", function (e) { if (e.target && e.target.closest && e.target.closest("#chatBtn")) setTimeout(hide, 0); });
  })();
  // ===== end v3.58 =====

  install();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();

  window.KB = {
    _S: S, _act: act, _load: load, _send: send, _move: move, _openCard: openCard, _closeModal: closeModal, _renderMine: renderMine, _mineSend: mineSend, _saveEdit: saveEdit,
    _MINE: { drafts: MINE_DRAFT, threads: function () { return MINE_THREADS; } },
    _handlers: { onClick: onClick, onChange: onChange, onInput: onInput, onKey: onKey, onDragStart: onDragStart, onDragOver: onDragOver, onDrop: onDrop, onDragEnd: onDragEnd },
    cardHtml: cardHtml, colHtml: colHtml, boardHtml: boardHtml, modalHtml: modalHtml, threadHtml: threadHtml, mineCardHtml: mineCardHtml, seg: seg, chips: chips,
    sortRows: sortRows, needsReply: needsReply, matches: matches, counts: counts, colOf: colOf, normRow: normRow, groupThreads: groupThreads, CSS: CSS, COLS: COLS, VIEW_COLS: VIEW_COLS
  };
})();
