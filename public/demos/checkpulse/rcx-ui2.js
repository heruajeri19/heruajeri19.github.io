/* ============================================================================
 *  rcx-ui2.js — [BCPRC v2] Bagian 2:
 *    - Status Online (U6)      chip avatar + "N online", tabel Name/SSO/Page/Status/Online since
 *    - Auto sync (U2/U3/U5)    chip "Auto sync · last hh:mm · next hh:mm WIB", dialog, banner error
 *    - Feedback (U10)          Send feedback / My feedback (+ All feedback untuk admin)
 *    - Personalize (U9)        halaman di sidebar: Theme, Mode, Accent, Density, Text size, ...
 *  Memakai pembantu dari rcx.js (window.__rcx). app.js TIDAK diubah.
 * ========================================================================== */
(function () {
  "use strict";
  var X = window.__rcx;
  if (!X) { console.error("[rcx-ui2] rcx.js belum termuat"); return; }
  var $ = X.$, $$ = X.$$, esc = X.esc, nf = X.nf, api = X.api, toast = X.toast, modal = X.modal, closeModal = X.closeModal;
  var hhmm = X.hhmm, dt = X.dt, initials = X.initials;

  function host() { return $(".header-actions"); }
  function place(el) {
    var h = host(); if (!h) return false;
    h.insertBefore(el, h.firstChild);
    return true;
  }

  // ================================================================== ONLINE (U6)
  var online = [], lastInput = Date.now(), beatTimer = null;
  var AV = ["#4f8cff", "#a6192e", "#0d9488", "#7c3aed", "#d97706"];
  ["mousemove", "mousedown", "keydown", "scroll", "wheel", "touchstart"].forEach(function (ev) {
    document.addEventListener(ev, function () { lastInput = Date.now(); }, { passive: true, capture: true });
  });
  var PAGE_NAME = { dashboard: "Dashboard", mp: "MP BOM", development: "Dev BOM", pic: "Business Mapping", personalize: "Personalize" };
  function pageLabel() {
    var p = X.curPage(), s = PAGE_NAME[p] || p;
    if ((p === "mp" || p === "development") && typeof scopeLabel === "function") s += " · " + scopeLabel();
    return s;
  }
  function beat() {
    api("beat", { method: "POST", body: { page: pageLabel(), viewing: "", idle: Date.now() - lastInput > 180000 } }).then(function (d) {
      if (d && d.ok) { online = d.online || []; paintOnline(); }
    });
  }
  function paintOnline() {
    var b = $("#rcxOnline"); if (!b) return;
    $(".rcx-avs", b).innerHTML = online.slice(0, 3).map(function (u, i) {
      return '<span class="rcx-av" style="background:' + AV[i % AV.length] + '">' + esc(initials(u.name)) + "</span>";
    }).join("");
    $(".rcx-on-n", b).textContent = online.length + " online";
    if ($("#rcxModal .rcx-table[data-k=online]")) renderOnlineBody();
  }
  function sinceTxt(u) { return u.since ? hhmm(u.since) + " WIB" : "-"; }
  function renderOnlineBody() {
    var box = $("#rcxOnBody"); if (!box) return;
    var rows = online.map(function (u) {
      return "<tr><td><span class=\"rcx-st " + (u.idle ? "idle" : "on") + '"></span><b>' + esc(u.name) + "</b>" + (u.you ? ' <span class="rcx-pill">you</span>' : "") + "</td>" +
        "<td><code>" + esc(u.sso) + "</code></td><td>" + esc(u.page || "-") + "</td><td>" + (u.idle ? "Idle" : "Active") + "</td><td>" + esc(sinceTxt(u)) + "</td></tr>";
    }).join("");
    box.innerHTML = '<table class="rcx-table" data-k="online"><thead><tr><th>Name</th><th>SSO</th><th>Page</th><th>Status</th><th>Online since</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5" class="rcx-empty">No SSO session detected.</td></tr>') + "</tbody></table>";
    var t = $("#rcxOnTitle"); if (t) t.textContent = "Online now (" + online.length + ")";
  }
  function openOnline() {
    var m = modal('<h3 class="rcx-h" id="rcxOnTitle">Online now (' + online.length + ')</h3><div id="rcxOnBody" class="rcx-tablewrap"></div>' +
      '<div class="rcx-sub" style="margin-top:10px">Online = BCPRC is open in a browser tab (heartbeat every 15 s). Idle = no mouse / keyboard for 3 minutes. Times are in WIB. ' +
      "Page shows the menu (and the B2B/B2C &times; HQ/RC tab) each person is viewing.</div>" +
      '<div class="rcx-foot"><span></span><button type="button" class="rcx-btn" id="rcxOnClose">Close</button></div>', "wide");
    renderOnlineBody();
    $("#rcxOnClose", m).addEventListener("click", closeModal);
    beat();
  }
  function mountOnline(tries) {
    if ($("#rcxOnline")) return;
    if (!host()) { if (tries < 40) setTimeout(function () { mountOnline(tries + 1); }, 300); return; }
    var b = document.createElement("button");
    b.type = "button"; b.id = "rcxOnline"; b.className = "rcx-chip";
    b.title = "Users who currently have BCPRC open";
    b.innerHTML = '<span class="rcx-avs"></span><i class="rcx-dot"></i><span class="rcx-on-n">0 online</span>';
    place(b);
    b.addEventListener("click", openOnline);
    beat();
    clearInterval(beatTimer);
    beatTimer = setInterval(beat, 15000);
  }
  document.addEventListener("bcprc:page-changed", function () { beat(); });

  // ================================================================== AUTO SYNC (U2/U3/U5)
  var A = null, autoTimer = null;
  var LS_DISMISS = "bcprc.rcx.banner";
  var SVG_SYNC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>';
  function chipClass() {
    if (!A) return "";
    if (A.running || A.syncBusy) return "run";
    if (A.waiting) return "warn";
    if (A.last && A.last.status === "error") return "err";
    if (A.last && A.last.status === "warn") return "warn";
    return A.cfg && A.cfg.enabled ? "ok" : "off";
  }
  function paintAuto() {
    var b = $("#rcxAuto"); if (!b) return;
    var t;
    if (!A || !A.ok) t = "Auto sync · …";
    else if (A.running) t = "Auto sync · running" + (A.running.step ? " · " + A.running.step : "");
    else if (!A.cfg.enabled) t = "Auto sync · OFF";
    else if (A.waiting) t = "Auto sync · waiting for session";
    else t = "Auto sync · last " + (A.last ? hhmm(A.last.finishedAt || A.last.startedAt) : "never") + " · next " + hhmm(A.nextRunAt) + " WIB";
    $(".rcx-auto-t", b).textContent = t;
    b.className = "rcx-chip rcx-auto " + chipClass();
    paintBanner();
  }
  function loadAuto() {
    return api("autosync").then(function (d) {
      A = d && d.ok ? d : null;
      paintAuto();
      if ($("#rcxAsBody")) renderAutoInfo();
      clearTimeout(autoTimer);
      autoTimer = setTimeout(loadAuto, A && (A.running || A.syncBusy) ? 4000 : 30000);
      return d;
    });
  }
  function mountAuto(tries) {
    if ($("#rcxAuto")) return;
    if (!host()) { if (tries < 40) setTimeout(function () { mountAuto(tries + 1); }, 300); return; }
    var b = document.createElement("button");
    b.type = "button"; b.id = "rcxAuto"; b.className = "rcx-chip rcx-auto";
    b.title = "Auto sync status and settings";
    b.innerHTML = SVG_SYNC + '<span class="rcx-auto-t">Auto sync · …</span>';
    place(b);
    b.addEventListener("click", openAuto);
    loadAuto();
  }
  function paintBanner() {
    var bar = $("#rcxBanner");
    var show = A && A.last && A.last.status === "error" && !A.running;
    var dismissed = "";
    try { dismissed = localStorage.getItem(LS_DISMISS) || ""; } catch (e) { /* abaikan */ }
    if (show && dismissed === A.last.startedAt) show = false;
    if (!show) { if (bar) bar.remove(); return; }
    if (!bar) {
      var area = $(".main-area"), top = $(".topbar");
      if (!area) return;
      bar = document.createElement("div");
      bar.id = "rcxBanner"; bar.className = "rcx-banner";
      if (top && top.parentNode === area) area.insertBefore(bar, top.nextSibling); else area.insertBefore(bar, area.firstChild);
    }
    var lines = String(A.last.result || "").split("\n").filter(Boolean).slice(0, 3).join(" | ");
    bar.innerHTML = "<span><b>Auto sync:</b> " + esc(lines.length > 400 ? lines.slice(0, 400) + "…" : lines) + "</span>" +
      '<button type="button" class="rcx-btn" id="rcxBanX">Dismiss</button>';
    $("#rcxBanX", bar).addEventListener("click", function () {
      try { localStorage.setItem(LS_DISMISS, A.last.startedAt); } catch (e) { /* abaikan */ }
      paintBanner();
    });
  }
  function statusPill() {
    if (!A) return '<span class="rcx-sp off">…</span>';
    if (A.running) return '<span class="rcx-sp">RUNNING</span>';
    if (!A.cfg.enabled) return '<span class="rcx-sp off">OFF</span>';
    if (A.waiting) return '<span class="rcx-sp warn">ON · waiting for session</span>';
    if (A.last && A.last.status === "error") return '<span class="rcx-sp err">ON · last run had errors</span>';
    if (A.last && A.last.status === "warn") return '<span class="rcx-sp warn">ON · last run had warnings</span>';
    return '<span class="rcx-sp">ON</span>';
  }
  function renderAutoInfo() {
    var box = $("#rcxAsBody"); if (!box || !A) return;
    var last = A.last;
    var lastTxt = last ? dt(last.startedAt) + " → " + hhmm(last.finishedAt) + " WIB · " + (last.trigger === "manual" ? "Run now" : "Auto") + " · session of " + esc(last.by || "-") : "Never run yet";
    var res = last && last.result ? '<div class="rcx-res">' + esc(last.result) + "</div>" : "-";
    var runTxt = A.running ? '<div class="rcx-run">Running: ' + esc(A.running.step || "") + "</div>" : "";
    var next = A.cfg.enabled ? (A.waiting ? "Waiting — nobody has opened BCPRC for more than " + A.session.maxHours + " h (session expired)" : dt(A.nextRunAt)) : "-";
    box.innerHTML = '<div class="rcx-kv"><span>Status</span><div>' + statusPill() + runTxt + "</div></div>" +
      '<div class="rcx-kv"><span>Last run</span><div>' + lastTxt + "</div></div>" +
      '<div class="rcx-kv"><span>Result</span><div>' + res + "</div></div>" +
      '<div class="rcx-kv"><span>Next run</span><div>' + esc(next) + "</div></div>";
    var lb = $("#rcxAsLast");
    if (lb && A.lastSyncs) {
      var L = A.lastSyncs;
      lb.innerHTML = '<div class="rcx-note" style="line-height:1.9">' +
        "MP BOM · Model list: " + X.lastLine(L.model.mp, "model") + "<br/>" +
        "MP BOM · Lifecycle: " + X.lastLine(L.lifecycle.mp, "lc") + "<br/>" +
        "Dev BOM · Model list: " + X.lastLine(L.model.development, "model") + "<br/>" +
        "Dev BOM · Lifecycle: " + X.lastLine(L.lifecycle.development, "lc") + "</div>";
    }
  }
  function openAuto() {
    var m = modal('<h3 class="rcx-h">Auto sync</h3><div class="rcx-sub" id="rcxAsDesc"></div><div id="rcxAsBody" class="rcx-kvs"><div class="rcx-muted">Loading&hellip;</div></div>' +
      '<div class="rcx-h3">Last syncs (manual and auto)</div><div id="rcxAsLast"></div>' +
      '<div class="rcx-h3">Settings</div><div id="rcxAsForm"></div>' +
      '<div class="rcx-foot"><span id="rcxAsMsg" class="rcx-muted"></span><span><button type="button" class="rcx-btn" id="rcxAsClose">Close</button> ' +
      '<button type="button" class="rcx-btn" id="rcxAsRun">&#8635; Run now</button> <button type="button" class="rcx-btn primary" id="rcxAsSave">Save</button></span></div>', "wide");
    $("#rcxAsClose", m).addEventListener("click", closeModal);
    loadAuto().then(function () { renderAutoForm(m); });
  }
  function renderAutoForm(m) {
    var form = $("#rcxAsForm", m); if (!form) return;
    if (!A) { form.innerHTML = '<div class="rcx-muted">Could not load auto sync settings.</div>'; return; }
    var c = A.cfg;
    $("#rcxAsDesc", m).innerHTML = "Every <b>" + (c.intervalMin >= 60 ? (c.intervalMin / 60) + " hour(s)" : c.intervalMin + " minutes") + "</b> BCPRC runs, for MP BOM then Dev BOM: " +
      "<b>1)</b> Update Model List (adds / updates models, <u>never deletes</u>) and <b>2)</b> Lifecycle sync <u>incremental</u> — only models that are not finished, never scanned, or not scanned for " + A.rescanHours + " h. " +
      "<b>Sync All never runs automatically.</b> It uses the NPDM session of the last person who had BCPRC open (kept in server memory only, never stored). " +
      "Anyone signed in with SSO can change these settings.";
    var ivs = A.intervals.map(function (n) {
      return '<option value="' + n + '"' + (n === c.intervalMin ? " selected" : "") + ">" + (n >= 60 ? (n / 60) + (n === 60 ? " hour" : " hours") : n + " minutes") + "</option>";
    }).join("");
    form.innerHTML =
      '<div class="rcx-row2"><label class="rcx-ck"><input type="checkbox" id="rcxAsEn"' + (c.enabled ? " checked" : "") + "/> Auto sync ON</label>" +
      '<div><label class="rcx-lbl" style="margin-top:0">Interval</label><select id="rcxAsIv">' + ivs + "</select></div></div>" +
      '<div class="rcx-box"><label class="rcx-lbl" style="margin-top:0">Date range for Update Model List (Due Date BOM)</label>' +
      '<div class="rcx-row"><select id="rcxAsRm" style="max-width:300px"><option value="year"' + (c.range.mode === "year" ? " selected" : "") + ">Current year (Jan 1 – Dec 31)</option>" +
      '<option value="days"' + (c.range.mode === "days" ? " selected" : "") + ">Last N days → end of year</option></select>" +
      '<span id="rcxAsDw" style="' + (c.range.mode === "days" ? "" : "display:none") + '"><input type="number" id="rcxAsDays" min="7" max="365" value="' + esc(c.range.days) + '"/> days</span></div></div>' +
      '<div class="rcx-note">' + (c.by ? "Settings last changed by <b>" + esc(c.by) + "</b> · " + esc(dt(c.at)) + ". " : "") +
      "A manual sync from Data Sync does not shift the schedule. If a run fails, it is retried after 10 minutes.</div>";
    $("#rcxAsRm", m).addEventListener("change", function (e) { $("#rcxAsDw", m).style.display = e.target.value === "days" ? "" : "none"; });
    renderAutoInfo();
    $("#rcxAsSave", m).onclick = function () {
      var cfg = {
        enabled: $("#rcxAsEn", m).checked, intervalMin: parseInt($("#rcxAsIv", m).value, 10),
        range: { mode: $("#rcxAsRm", m).value, days: parseInt($("#rcxAsDays", m).value, 10) || 60 },
      };
      api("autosync", { method: "PUT", body: { cfg: cfg } }).then(function (d) {
        if (!d.ok) return toast(d.error || "Failed to save.", true);
        toast("Auto sync settings saved.");
        loadAuto().then(function () { renderAutoForm(m); });
      });
    };
    $("#rcxAsRun", m).onclick = function () {
      var btn = this; btn.disabled = true;
      api("autosync/run", { method: "POST", body: {} }).then(function (d) {
        btn.disabled = false;
        if (!d.ok) return toast(d.error || "Could not start.", true);
        toast("Auto sync started.");
        loadAuto();
      });
    };
  }

  // ================================================================== FEEDBACK (U10)
  var CATS = ["Bug", "Idea", "Question", "Other"];
  var STAT = { "new": "New", in_progress: "In progress", done: "Done", closed: "Closed" };
  var fb = { tab: "send", cat: "Idea", image: "", mine: [], all: [], counts: null, filter: "", badge: 0, isAdmin: false };
  var SVG_FB = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  function paintBadge() {
    var b = $("#rcxFb .rcx-badge"); if (!b) return;
    b.textContent = fb.badge > 99 ? "99+" : String(fb.badge);
    b.style.display = fb.badge > 0 ? "" : "none";
    $("#rcxFb").classList.toggle("has", fb.badge > 0);
  }
  function loadBadge() {
    api("feedback/badge").then(function (d) {
      if (d && d.ok) { fb.badge = d.count || 0; fb.isAdmin = !!d.admin; paintBadge(); }
    });
  }
  function mountFb(tries) {
    if ($("#rcxFb")) return;
    if (!host()) { if (tries < 40) setTimeout(function () { mountFb(tries + 1); }, 300); return; }
    var b = document.createElement("button");
    b.type = "button"; b.id = "rcxFb"; b.className = "rcx-chip rcx-fb";
    b.title = "Send feedback or an idea";
    b.innerHTML = SVG_FB + '<span class="rcx-fb-t">Feedback</span><i class="rcx-badge" style="display:none">0</i>';
    place(b);
    b.addEventListener("click", function () { openFb(fb.badge > 0 ? (fb.isAdmin ? "all" : "mine") : "send"); });
    loadBadge();
    setInterval(loadBadge, 60000);
  }
  function closeFb() {
    var o = $("#rcxFbm"); if (o) o.remove();
    document.removeEventListener("paste", onPaste, true);
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeFb(); });
  function openFb(tab) {
    closeFb();
    fb.tab = tab || "send"; fb.image = "";
    var o = document.createElement("div");
    o.id = "rcxFbm"; o.className = "rcx-overlay";
    o.innerHTML = '<div class="rcx-modal rcx-fbm"><div class="rcx-fb-head"><button type="button" class="rcx-xr" id="rcxFbX" aria-label="Close">&times;</button><h3>Feedback</h3>' +
      '<button type="button" class="rcx-btn primary" id="rcxFbSend">Send</button></div><div class="rcx-tabs" id="rcxTabs"></div><div id="rcxFbBody"></div></div>';
    document.body.appendChild(o);
    o.addEventListener("mousedown", function (e) {
      if (e.target !== o) return;
      var ta = $("#rcxFbMsg", o);
      if (ta && ta.value.trim()) return;
      closeFb();
    });
    $("#rcxFbX", o).addEventListener("click", closeFb);
    $("#rcxFbSend", o).addEventListener("click", sendFb);
    document.addEventListener("paste", onPaste, true);
    renderTabs(); showTab(fb.tab);
  }
  function renderTabs() {
    var box = $("#rcxTabs"); if (!box) return;
    var tabs = [["send", "Send feedback", 0], ["mine", "My feedback", fb.isAdmin ? 0 : fb.badge]];
    if (fb.isAdmin) tabs.push(["all", "All feedback", fb.badge]);
    box.innerHTML = tabs.map(function (t) {
      return '<button type="button" data-t="' + t[0] + '" class="' + (fb.tab === t[0] ? "on" : "") + '">' + esc(t[1]) + (t[2] ? ' <i class="rcx-badge">' + t[2] + "</i>" : "") + "</button>";
    }).join("");
    $$("button", box).forEach(function (b) { b.addEventListener("click", function () { showTab(b.getAttribute("data-t")); }); });
  }
  function showTab(t) {
    fb.tab = t; renderTabs();
    var send = $("#rcxFbSend"); if (send) send.style.visibility = t === "send" ? "visible" : "hidden";
    if (t === "send") renderSend(); else if (t === "mine") loadMine(); else loadAll();
  }
  function renderSend() {
    var body = $("#rcxFbBody"); if (!body) return;
    body.innerHTML =
      '<label class="rcx-lbl">Category</label><div class="rcx-cats">' + CATS.map(function (c) {
        return '<button type="button" data-c="' + c + '" class="' + (fb.cat === c ? "on" : "") + '">' + c + "</button>";
      }).join("") + "</div>" +
      '<label class="rcx-lbl">Message</label><textarea id="rcxFbMsg" rows="6" maxlength="2000" placeholder="What\'s wrong, or what would make BCPRC better?"></textarea>' +
      '<div class="rcx-cnt" id="rcxFbCnt">0/2000</div>' +
      '<label class="rcx-lbl">Screenshot (optional)</label><div id="rcxFbShot" class="rcx-shot"></div>' +
      '<div style="margin-top:8px"><button type="button" class="rcx-btn" id="rcxFbPick">&#8682; Choose image</button><input type="file" id="rcxFbFile" accept="image/png,image/jpeg,image/webp" style="display:none"/></div>' +
      '<div class="rcx-sub" style="margin-top:10px">Your name and the current page (<b>' + esc(pageLabel() || "-") + "</b>) are attached automatically.</div>";
    $$(".rcx-cats button", body).forEach(function (b) {
      b.addEventListener("click", function () { fb.cat = b.getAttribute("data-c"); $$(".rcx-cats button", body).forEach(function (x) { x.classList.toggle("on", x === b); }); });
    });
    var ta = $("#rcxFbMsg", body);
    ta.addEventListener("input", function () { $("#rcxFbCnt", body).textContent = ta.value.length + "/2000"; });
    ta.focus();
    $("#rcxFbPick", body).addEventListener("click", function () { $("#rcxFbFile", body).click(); });
    $("#rcxFbFile", body).addEventListener("change", function (e) { var f = e.target.files && e.target.files[0]; if (f) takeImage(f); e.target.value = ""; });
    paintShot();
  }
  function paintShot() {
    var box = $("#rcxFbShot"); if (!box) return;
    if (fb.image) {
      box.className = "rcx-shot has";
      box.innerHTML = '<img alt="screenshot" src="' + fb.image + '"/><button type="button" class="rcx-link bad" id="rcxShotX">Remove</button>';
      $("#rcxShotX", box).addEventListener("click", function () { fb.image = ""; paintShot(); });
    } else {
      box.className = "rcx-shot";
      box.innerHTML = "<span>&#128247; Paste a screenshot here with Ctrl+V</span>";
    }
  }
  function onPaste(e) {
    if (fb.tab !== "send") return;
    var items = (e.clipboardData && e.clipboardData.items) || [];
    for (var i = 0; i < items.length; i++) {
      if (items[i].type && items[i].type.indexOf("image/") === 0) {
        var f = items[i].getAsFile();
        if (f) { e.preventDefault(); takeImage(f); return; }
      }
    }
  }
  function toDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), out = "";
        for (var tries = 0; tries < 4; tries++) {
          var w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
          var c = document.createElement("canvas"); c.width = w; c.height = h;
          var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
          var q = 0.85; out = c.toDataURL("image/jpeg", q);
          while (out.length > 1300000 && q > 0.45) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
          if (out.length <= 1300000) break;
          scale *= 0.7;
        }
        URL.revokeObjectURL(url);
        if (out.length > 1300000) reject(new Error("Image is too large even after compression.")); else resolve(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Could not read this image.")); };
      img.src = url;
    });
  }
  function takeImage(file) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return toast("Please use a PNG, JPEG or WebP image.", true);
    toDataUrl(file).then(function (d) { fb.image = d; paintShot(); }).catch(function (e) { toast(e.message, true); });
  }
  function sendFb() {
    var ta = $("#rcxFbMsg"); if (!ta) return;
    var msg = ta.value.trim();
    if (msg.length < 3) return toast("Please write a short message first.", true);
    var btn = $("#rcxFbSend"); btn.disabled = true;
    api("feedback", { method: "POST", body: { category: fb.cat, message: msg, page: pageLabel(), image: fb.image || undefined } }).then(function (d) {
      btn.disabled = false;
      if (!d.ok) return toast(d.error || "Failed to send.", true);
      fb.image = "";
      toast("Thanks! Your feedback was sent.");
      loadBadge(); showTab("mine");
    });
  }
  function itemHtml(x, admin) {
    var img = x.hasImage ? ' <a class="rcx-link" href="api/rcx/feedback/image/' + x.id + '" target="_blank" rel="noopener">&#128247; Screenshot</a>' : "";
    var reply = x.reply ? '<div class="rcx-reply"><b>Reply' + (x.repliedBy ? " from " + esc(x.repliedBy) : "") + (x.repliedAt ? " · " + esc(dt(x.repliedAt)) : "") + "</b><div>" + esc(x.reply) + "</div></div>" : "";
    var head = '<div class="rcx-item-h"><span class="rcx-tag c-' + esc(x.category.toLowerCase()) + '">' + esc(x.category) + '</span><span class="rcx-tag s-' + esc(x.status) + '">' + esc(STAT[x.status] || x.status) + "</span>" +
      (admin ? "<b>" + esc(x.name) + " <code>" + esc(x.sso) + "</code></b>" : "") +
      '<span class="rcx-date">' + esc(dt(x.createdAt)) + (x.page ? " · " + esc(x.page) : "") + "</span>" + (x.unseen ? '<i class="rcx-newtag">new reply</i>' : "") + "</div>";
    var adm = admin ? '<div class="rcx-adm" data-id="' + x.id + '"><select class="rcx-ast">' + Object.keys(STAT).map(function (s) {
      return '<option value="' + s + '"' + (x.status === s ? " selected" : "") + ">" + STAT[s] + "</option>";
    }).join("") + '</select><textarea class="rcx-arp" rows="2" maxlength="1000" placeholder="Reply (visible to the sender)…">' + esc(x.reply) + "</textarea>" +
      '<span><button type="button" class="rcx-btn primary rcx-asave">Save</button> <button type="button" class="rcx-btn bad rcx-adel">Delete</button></span></div>' : "";
    return '<div class="rcx-item">' + head + '<div class="rcx-msg">' + esc(x.message) + img + "</div>" + reply + adm + "</div>";
  }
  function loadMine() {
    var body = $("#rcxFbBody"); if (!body) return;
    body.innerHTML = '<div class="rcx-muted">Loading&hellip;</div>';
    api("feedback/mine").then(function (d) {
      if (fb.tab !== "mine" || !$("#rcxFbBody")) return;
      if (!d.ok) { $("#rcxFbBody").innerHTML = '<div class="rcx-muted">' + esc(d.error || "Failed to load.") + "</div>"; return; }
      fb.mine = d.items || [];
      $("#rcxFbBody").innerHTML = fb.mine.length ? '<div class="rcx-list">' + fb.mine.map(function (x) { return itemHtml(x, false); }).join("") + "</div>" : '<div class="rcx-empty">You have not sent any feedback yet.</div>';
      if (fb.mine.some(function (x) { return x.unseen; })) api("feedback/seen", { method: "POST", body: {} }).then(function () { loadBadge(); renderTabs(); });
    });
  }
  function loadAll() {
    var body = $("#rcxFbBody"); if (!body) return;
    body.innerHTML = '<div class="rcx-muted">Loading&hellip;</div>';
    api("feedback/all" + (fb.filter ? "?status=" + encodeURIComponent(fb.filter) : "")).then(function (d) {
      if (fb.tab !== "all" || !$("#rcxFbBody")) return;
      if (!d.ok) { $("#rcxFbBody").innerHTML = '<div class="rcx-muted">' + esc(d.error || "Failed to load.") + "</div>"; return; }
      fb.all = d.items || []; fb.counts = d.counts || {};
      var chips = [["", "All"]].concat(Object.keys(STAT).map(function (s) { return [s, STAT[s] + " (" + (fb.counts[s] || 0) + ")"]; }));
      $("#rcxFbBody").innerHTML = '<div class="rcx-filter">' + chips.map(function (c) {
        return '<button type="button" data-s="' + c[0] + '" class="' + (fb.filter === c[0] ? "on" : "") + '">' + esc(c[1]) + "</button>";
      }).join("") + '<a class="rcx-link" href="api/rcx/feedback/export">&#8681; Export CSV</a></div>' +
        (fb.all.length ? '<div class="rcx-list">' + fb.all.map(function (x) { return itemHtml(x, true); }).join("") + "</div>" : '<div class="rcx-empty">No feedback.</div>');
      $$("#rcxFbBody .rcx-filter button").forEach(function (b) { b.addEventListener("click", function () { fb.filter = b.getAttribute("data-s"); loadAll(); }); });
      $$("#rcxFbBody .rcx-adm").forEach(function (box) {
        var id = box.getAttribute("data-id");
        $(".rcx-asave", box).addEventListener("click", function () {
          api("feedback/" + id + "/reply", { method: "POST", body: { status: $(".rcx-ast", box).value, reply: $(".rcx-arp", box).value } }).then(function (r) {
            if (!r.ok) return toast(r.error || "Failed to save.", true);
            toast("Saved."); loadBadge(); loadAll();
          });
        });
        $(".rcx-adel", box).addEventListener("click", function () {
          if (!confirm("Delete this feedback permanently?")) return;
          api("feedback/" + id, { method: "DELETE" }).then(function (r) { if (!r.ok) return toast(r.error || "Failed.", true); loadBadge(); loadAll(); });
        });
      });
    });
  }

  // ================================================================== PERSONALIZE (U9) — halaman
  var START = [["dashboard", "Dashboard"], ["mp", "MP BOM"], ["development", "Dev BOM"], ["pic", "Business Mapping"]];
  var ACCENTS = [["default", "Default (blue in dark, maroon in light)", "#4f8cff"], ["maroon", "LG Maroon", "#a6192e"], ["red", "LG Red", "#d6001c"],
    ["wine", "Wine", "#7b1e3a"], ["crimson", "Crimson", "#c4143c"], ["rose", "Rose", "#b83b5e"]];
  var ROWS = [20, 50, 100, 200, 500];
  function seg(key, opts, cur) {
    return '<div class="rcx-seg" data-k="' + key + '">' + opts.map(function (o) {
      return '<button type="button" data-v="' + esc(o[0]) + '" class="' + (String(o[0]) === String(cur) ? "on" : "") + '">' + esc(o[1]) + "</button>";
    }).join("") + "</div>";
  }
  function themeCard(p, v, title, desc, original) {
    var pv = v === "classic" ? '<div class="pv"><i class="pv-sb"></i><i class="pv-main"><i class="pv-card"></i></i></div>'
      : v === "glass" ? '<div class="pv pv-glass"><i class="pv-sb"></i><i class="pv-main"><i class="pv-card"></i></i></div>'
        : '<div class="pv pv-gradient"><i class="pv-sb"></i><i class="pv-main"><i class="pv-top"></i><i class="pv-card"></i></i></div>';
    return '<button type="button" class="rcx-theme' + (p.style === v ? " on" : "") + '" data-v="' + v + '">' + pv + "<b>" + esc(title) + (original ? ' <em class="rcx-tagl">current look</em>' : "") + "</b><small>" + esc(desc) + "</small></button>";
  }
  function prow(label, ctl, hint) {
    return '<div class="rcx-prow"><div class="rcx-rl">' + esc(label) + '</div><div>' + ctl + (hint ? '<div class="rcx-hint">' + esc(hint) + "</div>" : "") + "</div></div>";
  }
  function renderPersonalize() {
    var root = $("#prefRoot");
    if (!root || X.curPage() !== "personalize") return;
    var p = X.getPrefs();
    var sw = ACCENTS.map(function (a) {
      return '<button type="button" class="rcx-sw' + (p.accent === a[0] ? " on" : "") + '" data-v="' + a[0] + '"><i style="background:' + a[2] + '"></i>' + esc(a[1]) + "</button>";
    }).join("");
    var start = '<select id="rcxStart">' + START.map(function (s) { return '<option value="' + s[0] + '"' + (p.start === s[0] ? " selected" : "") + ">" + esc(s[1]) + "</option>"; }).join("") + "</select>";
    root.innerHTML =
      '<div class="pic-head"><div><h2>Personalize</h2><div class="sub">Saved to your SSO account, so it follows you to any PC. It only changes what <b>you</b> see.</div></div></div>' +
      '<div class="card rcx-card"><div class="rcx-ct">Theme</div><div class="rcx-themes">' +
      themeCard(p, "classic", "Classic", "The current BCPRC look: solid cards, flat sidebar.", true) +
      themeCard(p, "glass", "Glass", "Frosted see-through cards over a soft accent-coloured background.") +
      themeCard(p, "gradient", "Gradient", "Accent gradient sidebar and top bar, accent strip on the cards.") + "</div></div>" +
      '<div class="card rcx-card"><div class="rcx-ct">Appearance</div>' +
      prow("Mode", seg("mode", [["light", "Light"], ["dark", "Dark"], ["auto", "Auto (follow Windows)"]], p.mode)) +
      prow("Accent colour", '<div class="rcx-sws">' + sw + "</div>", "Maroon family options are available. Status colours (Complete / Working / Delayed) never change.") +
      prow("Density", seg("density", [["comfortable", "Comfortable"], ["compact", "Compact"]], p.density), "Compact shows more rows on the screen.") +
      prow("Text size", seg("font", [["small", "Small"], ["normal", "Normal"], ["large", "Large"]], p.font)) +
      prow("Sidebar", seg("sidebar", [["expanded", "Expanded"], ["icons", "Icons only"]], p.sidebar), "Also with the \u2630 button at the top left.") +
      prow("Reduce transparency", seg("reduce", [["off", "Off"], ["on", "On"]], p.reduce ? "on" : "off"), "Turns off the frosted-glass blur (useful on slow PCs). Only affects the Glass theme.") +
      (p.style === "glass" ? prow("Glass tint", seg("tint", [["frosted", "Frosted"], ["clear", "Clear"]], p.tint)) : "") + "</div>" +
      '<div class="card rcx-card"><div class="rcx-ct">Work</div>' +
      prow("Rows per page", seg("rows", ROWS.map(function (n) { return [n, String(n)]; }), p.rows), "Long lists scroll inside the table; the column titles stay visible.") +
      prow("Start page", start, "The page BCPRC opens with.") + "</div>" +
      '<div class="rcx-pfoot"><span class="rcx-hint">The Year filter at the top (Dashboard / MP BOM / Dev BOM) is also remembered per account.</span><button type="button" class="rcx-btn" id="rcxReset">Reset to default</button></div>';
    $$(".rcx-themes .rcx-theme", root).forEach(function (b) { b.addEventListener("click", function () { X.setPref("style", b.getAttribute("data-v")); }); });
    $$(".rcx-seg", root).forEach(function (g) {
      var k = g.getAttribute("data-k");
      $$("button", g).forEach(function (b) {
        b.addEventListener("click", function () {
          var v = b.getAttribute("data-v");
          if (k === "rows") v = parseInt(v, 10);
          if (k === "reduce") v = v === "on";
          X.setPref(k, v);
        });
      });
    });
    $$(".rcx-sw", root).forEach(function (b) { b.addEventListener("click", function () { X.setPref("accent", b.getAttribute("data-v")); }); });
    $("#rcxStart", root).addEventListener("change", function (e) { X.setPref("start", e.target.value); });
    $("#rcxReset", root).addEventListener("click", function () { if (confirm("Reset all personalization to default?")) X.resetPrefs(); });
  }
  window.__rcxRenderPersonalize = renderPersonalize;
  document.addEventListener("bcprc:page-changed", function (e) {
    if (e.detail && e.detail.page === "personalize") renderPersonalize();
  });

  function init() {
    mountFb(0);
    mountOnline(0);
    mountAuto(0);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
