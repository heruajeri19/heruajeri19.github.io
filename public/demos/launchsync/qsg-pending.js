/* ============================================================================
 *  qsg-pending.js  -  NPRMS v9.4 : QSG Verification "tick many, then Save"
 *
 *  Loaded AFTER qsg-ui.js, nprms-v9.js and user-identity.js. Client side only:
 *  no server / database change. It sits on top of qsg-ui.js and uses the hooks
 *  that file already exposes (window.__qsgTestHooks.postJSON / silentReload).
 *  If those hooks are missing the script does nothing and the old behaviour stays.
 *
 *  1. Check all / Uncheck all  -> Yes / No confirmation first.
 *  2. Ticking a model no longer saves at once and no longer jumps to the top.
 *     Ticks are kept as PENDING changes (yellow). A bar above the list shows
 *     "N unsaved changes" with [Discard] and [Save changes]. Check all / Uncheck all
 *     are pending as well. One Save = one request per P/N, through the same
 *     endpoint as before (api/qsg/set-many), so the server-side SSO / CSRF / lock
 *     checks are unchanged. "Check" uses onlyMissing, so an existing verification
 *     (who / when) is never overwritten.
 *  3. After a Save or any re-render the page stays where it was: outer filters,
 *     open P/N, the filter + search INSIDE each P/N, and the scroll position inside
 *     each P/N. Models that became verified disappear from "Not verified" only
 *     AFTER Save, never while ticking.
 *
 *  Lock: the first pending tick on a P/N takes the P/N lock (POST api/v9/lock),
 *  so other users see the lock at once. While anything is pending the heartbeat
 *  keeps the lock (the heartbeat body gets the extra holds). The lock is released
 *  by the server about 45 s after Save / Discard / closing the tab. If the P/N is
 *  locked by someone else (HTTP 423) the tick is reverted and the owner is shown.
 * ========================================================================== */
(function () {
  "use strict";
  if (window.__qsgPendingLoaded) return;
  window.__qsgPendingLoaded = true;

  var HK = window.__qsgTestHooks;
  if (!HK || typeof HK.postJSON !== "function" || typeof HK.silentReload !== "function") {
    try { console.warn("[qsg-pending] qsg-ui hooks not found - disabled, old behaviour kept."); } catch (e) { /* ignore */ }
    return;
  }

  // ------------------------------------------------------------------ helpers
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function pnU(v) { return String(v == null ? "" : v).trim().toUpperCase(); }
  function rkey(pn, sfx) { return pnU(pn) + "\u0001" + String(sfx || ""); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  // ------------------------------------------------------------------- state
  var pending = new Map();   // rkey -> { pn, sfx:[...], want:true|false }
  var held = new Set();      // P/N (upper) whose lock request succeeded
  var lockP = new Map();     // P/N (upper) -> in-flight lock promise
  var ui = new Map();        // P/N (upper) -> { q, f, st }  inner search / filter / scroll
  var saving = false, saveText = "", msg = null, leaveOk = false, restoreT = 0;

  function getUi(u) { var s = ui.get(u); if (!s) { s = { q: null, f: null, st: 0 }; ui.set(u, s); } return s; }
  function stats() {
    var pns = new Set();
    pending.forEach(function (v) { pns.add(pnU(v.pn)); });
    return { rows: pending.size, pns: pns.size, set: pns };
  }
  function holds() {
    var out = [];
    stats().set.forEach(function (u) { out.push("qsg:" + u); });
    return out;
  }
  function onQsgPage() { var pg = $("#page-qsg"); return !!(pg && pg.offsetParent !== null); }

  // --------------------------------------------------------------------- CSS
  var CSS =
    ".qp-bar{display:flex;align-items:center;gap:10px;padding:8px 14px;min-height:46px;box-sizing:border-box;flex:0 0 auto;" +
    "border-top:1px solid var(--line,#e6e8ec);border-bottom:1px solid var(--line,#e6e8ec);background:var(--card,#fff);font-size:var(--fs-sm,13px)}" +
    ".qp-bar .qp-txt{flex:1;min-width:0;color:var(--muted,#6b7280);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".qp-bar.has{background:rgba(230,165,0,.13);border-color:#e6a500}" +
    ".qp-bar.has .qp-txt{color:var(--text,#1f2937);font-weight:600}" +
    ".qp-bar.bad .qp-txt{color:var(--red,#d33a2c)}" +
    "tr.qp-pending{background:rgba(230,165,0,.14)!important;box-shadow:inset 3px 0 0 #e6a500}" +
    ".qp-badge{display:inline-block;margin-left:8px;padding:0 7px;border-radius:9px;font-size:10px;font-weight:700;background:#fff3cd;color:#8a6100}" +
    ".qp-gbadge{display:inline-block;margin-left:4px;padding:1px 8px;border-radius:9px;font-size:10px;font-weight:800;background:#fff3cd;color:#8a6100;white-space:nowrap}" +
    "#qsgList.qp-saving{pointer-events:none;opacity:.6}" +
    ".qp-ov{position:fixed;inset:0;background:rgba(20,24,31,.55);z-index:400;display:flex;align-items:center;justify-content:center;padding:20px}" +
    ".qp-modal{background:var(--card,#fff);color:var(--text,#1f2937);border:1px solid var(--line,#e6e8ec);border-radius:14px;max-width:470px;width:100%;" +
    "box-shadow:0 24px 70px rgba(0,0,0,.35);padding:18px 20px;box-sizing:border-box}" +
    ".qp-modal h3{margin:0 0 8px;font-size:16px}" +
    ".qp-modal p{margin:0 0 6px;line-height:1.55;font-size:13px;color:var(--muted,#6b7280)}" +
    ".qp-modal .qp-ft{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}";
  function injectCss() {
    if ($("#qpCss")) return;
    var s = document.createElement("style");
    s.id = "qpCss";
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  // ------------------------------------------------------------ Yes / No modal
  function ask(o) {
    return new Promise(function (resolve) {
      var ov = document.createElement("div"); ov.className = "qp-ov";
      var m = document.createElement("div"); m.className = "qp-modal"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true");
      var h = document.createElement("h3"); h.textContent = o.title || "Confirm"; m.appendChild(h);
      (o.lines || []).forEach(function (t) { if (!t) return; var p = document.createElement("p"); p.textContent = t; m.appendChild(p); });
      var ft = document.createElement("div"); ft.className = "qp-ft";
      var done = function (v) { document.removeEventListener("keydown", onKey, true); ov.remove(); resolve(v); };
      function onKey(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(false); } }
      var no = null;
      if (o.no) {
        no = document.createElement("button"); no.type = "button"; no.className = "pic-mini qp-no"; no.textContent = o.no;
        no.addEventListener("click", function () { done(false); });
        ft.appendChild(no);
      }
      var yes = document.createElement("button"); yes.type = "button"; yes.className = "pic-save qp-yes"; yes.textContent = o.yes || "Yes";
      yes.addEventListener("click", function () { done(true); });
      ft.appendChild(yes);
      m.appendChild(ft); ov.appendChild(m);
      ov.addEventListener("click", function (e) { if (e.target === ov) done(false); });
      document.addEventListener("keydown", onKey, true);
      document.body.appendChild(ov);
      yes.focus();
    });
  }

  // --------------------------------------------------------------------- bar
  function ensureBar() {
    var list = $("#qsgList");
    if (!list || !list.parentNode) return null;
    var bar = $("#qpBar");
    if (bar && bar.parentNode === list.parentNode) return bar;
    if (bar) bar.remove();
    bar = document.createElement("div");
    bar.id = "qpBar"; bar.className = "qp-bar";
    bar.innerHTML =
      '<span class="qp-txt" id="qpTxt"></span>' +
      '<button type="button" class="pic-mini" id="qpDiscard">Discard</button>' +
      '<button type="button" class="pic-save" id="qpSave">Save changes</button>';
    list.parentNode.insertBefore(bar, list);
    $("#qpDiscard", bar).addEventListener("click", onDiscard);
    $("#qpSave", bar).addEventListener("click", onSave);
    paintBar();
    return bar;
  }
  function paintBar() {
    var bar = $("#qpBar"); if (!bar) return;
    var s = stats(), txt = $("#qpTxt", bar), d = $("#qpDiscard", bar), sv = $("#qpSave", bar), t;
    held.forEach(function (u) { if (!s.set.has(u)) held.delete(u); });
    bar.classList.toggle("has", s.rows > 0 || saving);
    bar.classList.toggle("bad", !!(msg && msg.bad));
    if (saving) t = saveText;
    else if (s.rows) t = plural(s.rows, "unsaved change", "unsaved changes") + " in " + plural(s.pns, "P/N", "P/N") + " - not saved yet" + (msg ? "  |  " + msg.text : "");
    else t = msg ? msg.text : "No unsaved changes. Tick the models, then press Save changes.";
    txt.textContent = t; txt.title = t;
    d.disabled = saving || !s.rows; sv.disabled = saving || !s.rows;
    paintGroupBadges();
  }
  function paintGroupBadges() {
    var s = stats(), per = {};
    pending.forEach(function (v) { var u = pnU(v.pn); per[u] = (per[u] || 0) + 1; });
    $$("#qsgList .qsg-group").forEach(function (g) {
      var u = pnU(g.getAttribute("data-pn")), n = per[u] || 0, head = $(".qsg-group-head", g);
      if (!head) return;
      var b = $(".qp-gbadge", head);
      if (!n) { if (b) b.remove(); return; }
      if (!b) { b = document.createElement("span"); b.className = "qp-gbadge"; var sp = $(".spacer", head); head.insertBefore(b, sp || null); }
      b.textContent = n + " unsaved";
    });
    void s;
  }

  // ------------------------------------------------------------ row painting
  function paintRow(cb, want) {
    cb.checked = !!want; cb.indeterminate = false;
    var tr = cb.closest("tr"); if (!tr) return;
    tr.classList.add("qp-pending");
    var cell = $(".qsg-meta", tr);
    if (cell) {
      var b = $(".qp-badge", cell);
      if (!b) { b = document.createElement("span"); b.className = "qp-badge"; cell.appendChild(b); }
      b.textContent = want ? "will be verified" : "will be removed";
    }
  }
  function unpaintRow(cb) {
    var partial = cb.dataset.partial === "1";
    cb.checked = cb.defaultChecked;
    cb.indeterminate = partial && !cb.defaultChecked;
    var tr = cb.closest("tr"); if (!tr) return;
    tr.classList.remove("qp-pending");
    var b = $(".qp-badge", tr); if (b) b.remove();
  }
  // returns true when the row now differs from what the server has
  function setWant(cb, want) {
    var pn = cb.dataset.pn, sfx = cb.dataset.sfx;
    if (!pn || !sfx) return false;
    var k = rkey(pn, sfx), partial = cb.dataset.partial === "1";
    var same = !partial && want === cb.defaultChecked;
    if (same) { pending.delete(k); unpaintRow(cb); return false; }
    pending.set(k, { pn: pn, sfx: sfx.split("|").filter(Boolean), want: !!want });
    msg = null;
    paintRow(cb, want);
    return true;
  }
  function revertCb(cb) {
    var p = pending.get(rkey(cb.dataset.pn, cb.dataset.sfx));
    if (p) paintRow(cb, p.want); else unpaintRow(cb);
  }

  // -------------------------------------------------------------------- lock
  function lockFor(pn) {
    var u = pnU(pn);
    if (!u) return Promise.resolve({ ok: true });
    if (held.has(u)) return Promise.resolve({ ok: true });
    if (lockP.has(u)) return lockP.get(u);
    var p = fetch("api/v9/lock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: "qsg:" + u }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j || {} }; }); })
      .then(function (x) {
        if (x.status === 423) return { ok: false, error: x.j.error || ("P/N " + u + " is locked by another user.") };
        held.add(u);               // 200, or any other status: best effort, Save reports the real error
        return { ok: true };
      })
      .catch(function () { held.add(u); return { ok: true }; })
      .then(function (res) { lockP.delete(u); if (!res.ok) dropPn(u, res.error); return res; });
    lockP.set(u, p);
    return p;
  }
  function dropPn(u, error) {
    var n = 0;
    Array.from(pending.keys()).forEach(function (k) { if (pnU(pending.get(k).pn) === u) { pending.delete(k); n++; } });
    $$("#qsgList .qsg-cb").forEach(function (cb) { if (pnU(cb.dataset.pn) === u) unpaintRow(cb); });
    paintBar();
    ask({ title: "P/N is locked", lines: [error, n ? (plural(n, "tick was", "ticks were") + " reverted.") : ""], yes: "OK" });
  }

  // --------------------------------------------------- single tick (capture)
  document.addEventListener("change", function (e) {
    var t = e.target, cb = t && t.closest ? t.closest(".qsg-cb") : null;
    if (!cb || !cb.closest("#qsgList")) return;
    e.stopImmediatePropagation(); e.stopPropagation();    // qsg-ui.js must NOT save at once
    if (saving) { revertCb(cb); return; }
    var changed = setWant(cb, cb.checked);
    if (changed) lockFor(cb.dataset.pn);
    paintBar();
  }, true);

  // -------------------------------------------- Check all / Uncheck all (capture)
  function bulk(btn) {
    var up = btn.hasAttribute("data-uncheckall");
    var pn = btn.getAttribute(up ? "data-uncheckall" : "data-checkall");
    var grp = btn.closest(".qsg-group"); if (!grp) return;
    var targets = [], hidden = 0, locked = 0;
    $$(".qsg-cb", grp).forEach(function (cb) {
      if (cb.disabled) { locked++; return; }
      var tr = cb.closest("tr"), visible = !(tr && tr.style.display === "none");
      var needs = up ? (cb.checked || cb.indeterminate) : !cb.checked;
      if (!needs) return;
      if (!visible) { hidden++; return; }
      targets.push(cb);
    });
    var note = [];
    if (hidden) note.push(plural(hidden, "row", "rows") + " hidden by your filter " + (hidden === 1 ? "is" : "are") + " not affected.");
    if (locked) note.push(plural(locked, "row", "rows") + " locked (pattern rule or another user) " + (locked === 1 ? "is" : "are") + " skipped.");
    if (!targets.length) {
      ask({ title: up ? "Uncheck all" : "Check all",
        lines: [up ? "There is nothing to remove among the visible rows." : "Every visible model under this P/N is already verified.", note.join(" ")], yes: "OK" });
      return;
    }
    ask({
      title: up ? "Uncheck all - are you sure?" : "Check all - are you sure?",
      lines: [
        (up ? "Remove the verification from " : "Mark as verified ") + plural(targets.length, "visible model/market row", "visible model/market rows") + " under " + pn + "?",
        note.join(" "),
        "Nothing is saved until you press \"Save changes\"."
      ],
      yes: "Yes", no: "No"
    }).then(function (ok) {
      if (!ok) return;
      var any = false;
      targets.forEach(function (cb) { if (document.contains(cb) && setWant(cb, !up)) any = true; });
      if (any) lockFor(pn);
      paintBar();
    });
  }
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var b = t.closest("[data-checkall],[data-uncheckall]");
    if (b && b.closest("#qsgList")) {
      e.preventDefault(); e.stopImmediatePropagation(); e.stopPropagation();
      if (!saving && !b.disabled) bulk(b);
      return;
    }
    // leaving the QSG page with unsaved ticks -> ask first (the ticks stay pending, but a refresh loses them)
    var nav = t.closest(".nav-item[data-page]");
    if (nav && !leaveOk && pending.size && onQsgPage() && nav.getAttribute("data-page") !== "qsg") {
      e.preventDefault(); e.stopImmediatePropagation(); e.stopPropagation();
      ask({
        title: "Unsaved changes",
        lines: ["You have " + plural(pending.size, "unsaved QSG change", "unsaved QSG changes") + ".",
                "Leave this page anyway? They stay pending while you are away, but they are lost if you refresh or close the tab."],
        yes: "Leave", no: "Stay"
      }).then(function (ok) { if (ok) { leaveOk = true; try { nav.click(); } finally { leaveOk = false; } } });
    }
  }, true);

  // refresh / close tab
  window.addEventListener("beforeunload", function (e) {
    if (!pending.size) return;
    e.preventDefault();
    e.returnValue = "";
    return "";
  });

  // ------------------------------------------------------------ Discard / Save
  function onDiscard() {
    if (saving || !pending.size) return;
    ask({ title: "Discard changes", lines: ["Discard " + plural(pending.size, "unsaved change", "unsaved changes") + "? The ticks you made will be reverted."], yes: "Yes, discard", no: "No" })
      .then(function (ok) {
        if (!ok) return;
        pending.clear(); msg = null;
        $$("#qsgList .qsg-cb").forEach(unpaintRow);
        paintBar();
      });
  }
  function refreshOtherPages() {
    if (typeof window.loadDashboard === "function") { try { window.loadDashboard(); } catch (e) { /* ignore */ } }
    if (typeof window.__prmsVisualizeRefresh === "function") { try { window.__prmsVisualizeRefresh(); } catch (e) { /* ignore */ } }
  }
  async function onSave() {
    if (saving || !pending.size) return;
    var by = new Map();
    pending.forEach(function (v, k) {
      var u = pnU(v.pn), g = by.get(u);
      if (!g) { g = { pn: v.pn, ver: [], kv: [], un: [], ku: [] }; by.set(u, g); }
      if (v.want) { g.ver = g.ver.concat(v.sfx); g.kv.push(k); } else { g.un = g.un.concat(v.sfx); g.ku.push(k); }
    });
    saving = true; msg = null;
    var list = $("#qsgList"); if (list) list.classList.add("qp-saving");
    var okN = 0, fail = [], i = 0, total = by.size;
    var entries = Array.from(by.values());
    for (var n = 0; n < entries.length; n++) {
      var g = entries[n]; i++;
      saveText = "Saving " + i + "/" + total + " P/N (" + g.pn + ")...";
      paintBar();
      try {
        if (g.ver.length) { await HK.postJSON("api/qsg/set-many", { partNo: g.pn, modelSuffixes: g.ver, verified: true, onlyMissing: true }); g.kv.forEach(function (k) { pending.delete(k); }); }
        if (g.un.length) { await HK.postJSON("api/qsg/set-many", { partNo: g.pn, modelSuffixes: g.un, verified: false }); g.ku.forEach(function (k) { pending.delete(k); }); }
        okN++;
      } catch (err) {
        fail.push({ pn: g.pn, error: String((err && err.message) || err) });
      }
    }
    msg = fail.length
      ? { bad: true, text: "Saved " + okN + " of " + total + " P/N. " + fail.length + " failed and " + (fail.length === 1 ? "is" : "are") + " still pending." }
      : { bad: false, text: "Saved " + plural(okN, "P/N", "P/N") + "." };
    try { await HK.silentReload(); } catch (e) { /* ignore */ }
    refreshOtherPages();
    saving = false;
    if (list) list.classList.remove("qp-saving");
    paintBar();
    if (fail.length) {
      ask({ title: "Some P/N were not saved",
        lines: fail.slice(0, 5).map(function (f) { return f.pn + ": " + f.error; }).concat(fail.length > 5 ? ["... and " + (fail.length - 5) + " more."] : []).concat(["They are still pending. Fix the cause and press Save changes again, or Discard."]),
        yes: "OK" });
    }
  }

  // --------------------------------------- keep the page in place after re-render
  document.addEventListener("input", function (e) {
    var el = e.target;
    if (el && el.classList && el.classList.contains("qsg-inner-search")) {
      var g = el.closest(".qsg-group"); if (g) getUi(pnU(g.getAttribute("data-pn"))).q = el.value;
    }
  }, true);
  document.addEventListener("change", function (e) {
    var el = e.target;
    if (el && el.classList && el.classList.contains("qsg-inner-filter")) {
      var g = el.closest(".qsg-group"); if (g) getUi(pnU(g.getAttribute("data-pn"))).f = el.value;
    }
  }, true);
  document.addEventListener("scroll", function (e) {
    var el = e.target;
    if (el && el.classList && el.classList.contains("qsg-group-body")) {
      var g = el.closest(".qsg-group"); if (g) getUi(pnU(g.getAttribute("data-pn"))).st = el.scrollTop;
    }
  }, true);

  function restore() {
    ensureBar();
    // 1) filter + search inside each P/N
    $$("#qsgList .qsg-group").forEach(function (g) {
      var st = ui.get(pnU(g.getAttribute("data-pn"))); if (!st) return;
      var inp = $(".qsg-inner-search", g), sel = $(".qsg-inner-filter", g), fire = false;
      if (inp && st.q != null && inp.value !== st.q) { inp.value = st.q; fire = true; }
      if (sel && st.f && sel.value !== st.f) { sel.value = st.f; fire = true; }
      if (fire) { var src = inp || sel; src.dispatchEvent(new Event(inp ? "input" : "change", { bubbles: true })); }
    });
    // 2) pending ticks (drop the ones the server already has)
    $$("#qsgList .qsg-cb").forEach(function (cb) {
      var k = rkey(cb.dataset.pn, cb.dataset.sfx), p = pending.get(k);
      if (!p) return;
      if (cb.dataset.partial !== "1" && p.want === cb.defaultChecked) { pending.delete(k); return; }
      paintRow(cb, p.want);
    });
    // 3) scroll position inside each P/N
    var apply = function () {
      $$("#qsgList .qsg-group").forEach(function (g) {
        var st = ui.get(pnU(g.getAttribute("data-pn"))), body = $(".qsg-group-body", g);
        if (st && st.st > 0 && body) body.scrollTop = st.st;
      });
    };
    if (window.requestAnimationFrame) window.requestAnimationFrame(apply); else apply();
    paintBar();
  }
  function scheduleRestore() {
    if (restoreT) return;
    restoreT = setTimeout(function () { restoreT = 0; restore(); }, 0);
  }
  function watchList() {
    var list = $("#qsgList");
    if (!list) return false;
    if (!list.__qpObs) {
      list.__qpObs = true;
      new MutationObserver(scheduleRestore).observe(list, { childList: true });
    }
    return true;
  }

  // --------------------------- keep the P/N lock alive through the heartbeat
  var realFetch = window.fetch;
  if (typeof realFetch === "function") {
    window.fetch = function (input, init) {
      try {
        var url = typeof input === "string" ? input : ((input && input.url) || "");
        if (/api\/v9\/heartbeat/.test(url) && init && typeof init.body === "string") {
          var hs = holds();
          if (hs.length) {
            var b = JSON.parse(init.body), cur = Array.isArray(b.holds) ? b.holds : [];
            hs.forEach(function (h) { if (cur.indexOf(h) < 0) cur.push(h); });
            b.holds = cur;
            init = Object.assign({}, init, { body: JSON.stringify(b) });
          }
        }
      } catch (e) { /* never break the heartbeat */ }
      return realFetch.call(this, input, init);
    };
  }

  // -------------------------------------------------------------------- init
  function tick() {
    if (!$("#qsgList")) return false;
    injectCss(); watchList(); ensureBar();
    return true;
  }
  injectCss();
  document.addEventListener("prms:page-changed", function () { setTimeout(tick, 0); });
  if (!tick()) {
    var tries = 0, iv = setInterval(function () { if (tick() || ++tries > 600) clearInterval(iv); }, 1000);
  }
  window.__qsgPending = {
    count: function () { return pending.size; },
    holds: holds,
    discard: function () { pending.clear(); $$("#qsgList .qsg-cb").forEach(unpaintRow); paintBar(); },
    save: onSave
  };
})();

