/* G-MATE v0.5.1 front-end add-on (loaded after app.js / pages.js / manual.js; replaces the dashboard, Essential Item and Database pages).
   - Dashboard: ONE row per model.suffix; open it to pick the GV items to register (P/N cells merged), one checkbox per item
   - Essential Item: like GMES, P/N and spec merged (vertically centred) across the items of the P/N
   - Database: GV items from Item Master; TEXT item = rule table; LIST & VAR_IMAGE item = list type detail with a rule per option
   - Cancel button for sync jobs, parallel setting for Sync NPDM */
(function () {
  "use strict";
  var G = window.GM, L = window.GM_LOGIC, S = G.S, P = G.PAGES, ACT = G.ACT, BIND = G.BIND;
  var api = G.api, esc = G.esc, pill = G.pill, table = G.table, toast = G.toast, setHtml = G.setHtml, val = G.val, chk = G.chk;
  function $(id) { return document.getElementById(id); }
  function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function dt(s) { return G.fmtTime(s); }   // v0.6: shown in WIB
  function startJob(path, body, msg) {
    return api("POST", path, body).then(function (r) { if (!r.ok) return toast(G.errMsg(r), true); G.closeModal(); S.jobNote = null; toast(msg); G.startPolling(); return r; });
  }

  var css = document.createElement("style");
  css.textContent =
    ".chip.src-gmes{border-color:var(--info);color:var(--info);background:var(--info-bg);font-weight:700;font-size:10.5px}" +
    ".chip.src-npdm{border-color:var(--warn);color:var(--warn);background:var(--warn-bg);font-weight:700;font-size:10.5px}" +
    ".chip.src-npdm_gmes{border-color:var(--ok);color:var(--ok);background:var(--ok-bg);font-weight:700;font-size:10.5px}" +
    ".chip.src-manual{border-color:var(--lg-red);color:var(--lg-red);background:var(--lg-red-soft);font-weight:700;font-size:10.5px}" +
    ".chip.ty{font-size:10px;padding:0 7px;margin-left:6px;vertical-align:middle;background:var(--surface-2)}" +
    ".pill.no_options,.pill.bad_value{background:var(--danger-bg);color:var(--danger)}.pill.in_gmes{background:var(--ok-bg);color:var(--ok)}" +
    ".linkbtn{background:none;border:0;padding:0;color:var(--lg-red);cursor:pointer;font:inherit;text-align:left}.linkbtn:hover{text-decoration:underline}" +
    /* dashboard: model.suffix rows */
    "table.dash>tbody>tr.grp>td{padding:13px 10px;border-bottom:1px solid var(--border)}" +
    "table.dash>tbody>tr.grp:hover>td{background:var(--surface-2)}table.dash>tbody>tr.grp.open>td{background:var(--lg-red-soft);border-bottom-color:transparent}" +
    "table.dash>tbody>tr.grp.sel>td{background:var(--lg-red-soft)}table.dash>tbody>tr.grp>td:nth-child(3){font-weight:700}" +
    "table.dash>tbody>tr.grp.open>td:first-child{box-shadow:inset 3px 0 0 var(--lg-red)}" +
    "table.dash td.panelcell{padding:0!important;background:var(--lg-red-soft)!important;border-bottom:1px solid var(--border)}" +
    ".panel{margin:0 12px 14px 44px;background:var(--surface);border:1px solid var(--border);border-left:3px solid var(--lg-red);border-radius:10px;box-shadow:var(--shadow);overflow:hidden}" +
    ".panelbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:11px 14px;background:var(--surface-2);border-bottom:1px solid var(--border);font-size:13px}" +
    "table.itbl{width:100%;border-collapse:collapse;font-size:13px}" +
    "table.itbl th{background:var(--surface);color:var(--text-dim);font-size:11px;letter-spacing:.5px;text-transform:uppercase;padding:9px 12px;border-bottom:1px solid var(--border);white-space:nowrap}" +
    "table.itbl td{padding:11px 12px;border-bottom:1px solid var(--border);vertical-align:middle;background:var(--surface)}" +
    "table.itbl tbody tr:hover td{background:var(--surface-2)}table.itbl tbody tr:last-child td{border-bottom:0}" +
    "table.itbl tr.isel td{background:var(--lg-red-soft)}" +
    "table.itbl td.pncell{vertical-align:middle;font-family:Consolas,'Courier New',monospace;font-size:12.5px;font-weight:700;background:var(--surface-2)!important;border-right:1px solid var(--border)}" +
    "table.itbl tr.pnfirst td{border-top:2px solid var(--border)}table.itbl tbody tr.pnfirst:first-child td{border-top:0}" +
    "table.itbl td.c-sel{width:34px;text-align:center}table.itbl td.c-cap{width:70px;text-align:center;color:var(--text-dim)}" +
    "table.itbl td.val{max-width:320px;white-space:normal;word-break:break-word}.why{font-size:11.5px;color:var(--text-dim);margin-top:3px;max-width:360px;white-space:normal}" +
    ".panelfoot{padding:9px 14px;background:var(--surface-2);border-top:1px solid var(--border);font-size:12px;color:var(--text-dim)}" +
    /* essential */
    "table.ess td{padding:10px 12px}table.ess td.pncell{vertical-align:middle;background:var(--surface-2)!important;border-right:1px solid var(--border)}" +
    "table.ess td.pncell.spec{font-family:inherit;font-weight:500;font-size:12.5px;max-width:420px;white-space:normal;word-break:break-word;text-align:left}" +
    "table.ess td.pncell:first-child{font-family:Consolas,'Courier New',monospace;font-weight:700;white-space:nowrap}" +
    "table.ess tr.pnfirst td{border-top:2px solid var(--border)}table.ess tbody tr:first-child td{border-top:0}" +
    ".det{padding:12px 14px}.det h4{margin:0 0 6px;font-size:13px}.det .muted{margin:0 0 8px}.sub-row .table-wrap{border:0;border-radius:0}.sub-row td input{min-width:90px}";
  document.head.appendChild(css);

  /* ================= job strip (all pages) with Cancel ================= */
  var JKIND = { sync: "Sync from GMES", check: "Check GMES", register: "Registration", npdm: "Sync NPDM", essential: "Sync Essential Item", itemmaster: "Sync Item Master", options: "Load options", auto: "Auto sync (read-only)" };
  var strip = { last: "", prev: "" };
  function jobHtml() {
    var j = S.job, n = S.jobNote;
    if (j && j.state === "running") {
      var can = j.kind !== "register";
      return '<div class="card" style="margin:0"><div class="flex-between"><b>' + esc(JKIND[j.kind] || j.kind) + " · " + esc(j.step || "starting…") + '</b><span class="flex"><span class="muted">' + j.done + " / " + (j.total || "?") + "</span>" +
        (can ? '<button class="btn sm danger" data-act="jobcancel"' + (j.cancel ? " disabled" : "") + ">" + (j.cancel ? "Cancelling…" : "■ Cancel") + "</button>" : "") + '</span></div><div class="progress"><i style="width:' + L.pct(j.done, j.total) + '%"></i></div><div class="logbox">' + esc((j.logs || []).slice(-4).join("\n")) + "</div></div>";
    }
    if (n) return '<div class="banner ' + (n.state === "error" ? "danger" : n.state === "cancelled" ? "warn" : "ok") + '" style="margin:0"><span>' + esc((JKIND[n.kind] || "Job") + ": " + n.message) + '</span><span class="spacer"></span><button class="btn sm" data-act="dismissjob">Dismiss</button></div>';
    return "";
  }
  function tick() {
    var sj = S.job;
    if (sj && sj.state && sj.state !== "running" && sj.state !== "idle" && sj.id !== strip.seen) {
      strip.seen = sj.id;
      if (!S.jobNote && sj.kind !== "register") { S.jobNote = { state: sj.state, message: sj.message || sj.state, kind: sj.kind }; if (S.page === "dashboard") P.dashboard.render(true); }
    }
    var el = $("jobStrip"), h = jobHtml();
    if (el && h !== strip.last) { el.innerHTML = h; el.style.padding = h ? "14px 22px 0" : "0"; strip.last = h; }
    var st = S.job ? S.job.state : "";
    if (strip.prev === "running" && st && st !== "running" && (S.page === "essential" || S.page === "database")) P[S.page].render();
    strip.prev = st;
  }
  ACT.jobcancel = function () { api("POST", "api/jobs/cancel", {}).then(function (r) { if (!r.ok) return toast(G.errMsg(r), true); toast("Cancelling… it stops after the item in progress"); }); };
  var origDismiss = ACT.dismissjob;
  ACT.dismissjob = function () { S.jobNote = null; strip.last = "x"; tick(); if (origDismiss) { try { origDismiss(); } catch (e) { /* box not on this page */ } } };
  var view = $("view");
  if (view && view.insertAdjacentHTML && !$("jobStrip")) view.insertAdjacentHTML("beforebegin", '<div id="jobStrip"></div>');
  setInterval(tick, 700);

  /* ================= Sync NPDM dialog (parallel setting) ================= */
  ACT.npdmsync = function () {
    var from = iso(new Date(Date.now() - 90 * 86400000)), to = S.today, conc = 8;
    try { conc = Number(localStorage.getItem("gm_npdm_conc")) || 8; } catch (e) { /* ignore */ }
    G.openModal("<h3>Sync from NPDM</h3>" +
      '<p class="muted">Takes <b>Release</b> models from NPDM Model BOM Coworker Status whose co-workers include a G-Mate admin, reads their BOM and keeps the part numbers listed in <b>Essential Item</b> (items ending with _RC; Origin_RC, Origin_BOX_RC, Language and Image items excluded). Sync the <b>Essential Item</b> menu first. You can cancel while it runs.</p>' +
      '<div class="row2"><div class="field"><label>Release creation date from</label><input type="date" id="f_nfrom" value="' + from + '"></div><div class="field"><label>to</label><input type="date" id="f_nto" value="' + to + '"></div></div>' +
      '<div class="field"><label>BOMs read in parallel (default 8, 1 - 32)</label><input type="number" id="f_nconc" min="1" max="32" value="' + conc + '" style="max-width:120px"><div class="muted">Raise it for a faster sync; lower it if NPDM answers with errors.</div></div>' +
      '<div class="foot"><button class="btn" data-act="closemodal">Cancel</button><button class="btn primary" data-act="npdmgo">Start</button></div>');
  };
  ACT.npdmgo = function () {
    var c = Math.max(1, Math.min(32, Math.floor(Number(val("f_nconc")) || 8)));
    try { localStorage.setItem("gm_npdm_conc", String(c)); } catch (e) { /* ignore */ }
    startJob("api/npdm/sync", { from: val("f_nfrom"), to: val("f_nto"), concurrency: c }, "NPDM sync started (" + c + " in parallel)");
  };

  /* ================= option picker on the dashboard value dialog ================= */
  function optSelect(bind, options, cur) {
    return '<select data-bind="' + bind + '"><option value="">— pick an option —</option>' + options.map(function (x) {
      return '<option value="' + esc(x.code) + '"' + (x.code === cur ? " selected" : "") + ">" + esc(x.code) + (x.description ? " · " + esc(x.description) : "") + (x.use_flag === "N" ? " (not in use)" : "") + "</option>";
    }).join("") + "</select>";
  }
  var origEdit = ACT.editval;
  ACT.editval = function (el) {
    origEdit(el);
    var id = el.getAttribute("data-id");
    var r = ((S.data && S.data.rows) || []).filter(function (x) { return String(x.id) === id; })[0];
    if (!r || (r.item_type !== "LIST" && r.item_type !== "VAR_IMAGE")) return;
    api("GET", "api/options/" + encodeURIComponent(r.item_id)).then(function (o) {
      var box = $("f_val");
      if (!box || !o.ok) return;
      box.insertAdjacentHTML("beforebegin", !o.options.length ? '<div class="banner warn">Options of this item are not loaded yet: Database &gt; open the item &gt; Load options.</div>' :
        '<div class="field"><label>Pick an option (' + esc(r.item_type) + ")</label>" + optSelect("valpick", o.options, r.value) + "</div>");
    });
  };
  BIND.valpick = function (el) { var t = $("f_val"); if (t && el.value) t.value = el.value; };

  /* ================= DASHBOARD: one row per model.suffix, pick items inside ================= */
  var T = S.tbl; T.open = T.open || {};
  var SRCN = { gmes: "GMES", npdm: "NPDM", "npdm+gmes": "NPDM+GMES", manual: "MANUAL" };
  var WINS = [["all", "All Time"], ["w1", "This Week"], ["w2", "Next 2 Weeks"], ["m1", "Next 1 Month"]];
  var GCOLS = [
    { k: "model_suffix", label: "Model.Suffix", f: "text" },
    { k: "source", label: "Source", f: "select", opts: [["gmes", "GMES"], ["npdm", "NPDM"], ["npdm+gmes", "NPDM+GMES"], ["manual", "MANUAL"]] },
    { k: "region", label: "Region", f: "select" },
    { k: "pic", label: "PIC", f: "select" },
    { k: "prod_date", label: "Prod. Date", f: "text" },
    { k: "part_no", label: "P/N", f: "text" },
    { k: "item_name", label: "GV Items", f: "text" },
    { k: "state", label: "Status", f: "select" },
  ];
  var ORDER = ["ready", "no_rule", "conflict", "no_options", "bad_value", "unsupported", "blocked_file", "unchecked", "check_error", "in_gmes", "on_approval"];
  function stLabel(s) { var m = (S.data && S.data.stateLabels) || {}; return m[s] || s; }
  function srcChip(s) { s = s || "gmes"; return '<span class="chip src-' + esc(String(s).replace("+", "_")) + '">' + esc(SRCN[s] || s) + "</span>"; }
  function pad(n) { return String(n).padStart(6, "0"); }
  function isReady(r) { return r.state === "ready"; }
  function pickable(r) { return isReady(r) || r.source === "manual"; }     // ready = can be registered; manual rows can also be ticked to delete them
  function idx(rows) { var m = {}; rows.forEach(function (r) { m[r.id] = r; }); return m; }

  function buildGroups(rows) {
    var map = {}, order = [];
    rows.forEach(function (r) {
      var g = map[r.model_suffix];
      if (!g) { g = map[r.model_suffix] = { ms: r.model_suffix, region: r.region, region_mapped: r.region_mapped, pic: r.pic || "", rows: [], srcs: {}, pns: {}, items: {}, st: {}, prod: "" }; order.push(g); }
      g.rows.push(r); g.srcs[r.source || "gmes"] = 1; if (r.part_no) g.pns[r.part_no] = 1; g.items[r.item_id] = 1; g.st[r.state] = (g.st[r.state] || 0) + 1;
      if (r.prod_date && (!g.prod || r.prod_date < g.prod)) g.prod = r.prod_date;
      if (!g.pic && r.pic) g.pic = r.pic;
    });
    order.forEach(function (g) { g.srcL = Object.keys(g.srcs).sort(); g.pnN = Object.keys(g.pns).length; g.itemN = Object.keys(g.items).length; g.ready = g.st.ready || 0; });
    return order;
  }
  var GSORT = {
    model_suffix: function (g) { return g.ms; }, source: function (g) { return g.srcL.join("+"); }, region: function (g) { return g.region || ""; }, pic: function (g) { return g.pic || ""; },
    prod_date: function (g) { return g.prod || ""; }, part_no: function (g) { return pad(g.pnN); }, item_name: function (g) { return pad(g.itemN); }, state: function (g) { return pad(g.ready); },
  };
  function compute() {
    var d = S.data, fl = {};
    Object.keys(T.filters).forEach(function (k) { if (k !== "source" && T.filters[k] !== "") fl[k] = T.filters[k]; });
    var f = L.applyFilters(d.rows, { q: T.q, filters: fl, showReg: true, win: T.win, today: S.today, labels: d.stateLabels });
    if (T.filters.source) f = f.filter(function (r) { return (r.source || "gmes") === T.filters.source; });
    var groups = buildGroups(f), sf = T.filters.state, regState = sf && L.isRegistered({ state: sf });
    // a model.suffix whose items are ALL Done is hidden (tick "show registered" to see it); a partly registered one shows every item
    if (!T.showReg && !regState) groups = groups.filter(function (g) { return g.rows.some(function (r) { return !L.isRegistered(r); }); });
    var s = T.sort;
    if (s.key && s.dir && GSORT[s.key]) {
      var fn = GSORT[s.key];
      groups.sort(function (a, b) {
        var av = fn(a), bv = fn(b);
        if (av === bv) return a.ms.localeCompare(b.ms);
        if (av === "") return 1; if (bv === "") return -1;
        return av.localeCompare(bv, undefined, { numeric: true, sensitivity: "base" }) * s.dir;
      });
    }
    return groups;
  }
  function childCmp(a, b) {
    return String(a.part_no || "").localeCompare(String(b.part_no || "")) || String(a.caption || "").localeCompare(String(b.caption || ""), undefined, { numeric: true }) || String(a.item_name).localeCompare(String(b.item_name));
  }
  function valHtml(r) {
    if (r.value == null) return '<span class="muted">—</span>';
    return esc(r.value) + (r.value_label ? ' <span class="muted">' + esc(r.value_label) + "</span>" : "") + (r.value_source === "override" || r.value_source === "unit-override" ? ' <span class="chip">manual value</span>' : "");
  }
  function childRow(r, span) {
    var picks = pickable(r), on = !!T.sel[r.id], why = ["ready", "in_gmes", "on_approval"].indexOf(r.state) < 0 && r.reason ? '<div class="why">' + esc(r.reason) + "</div>" : "";
    var box = picks ? '<input type="checkbox" data-act="isel" data-id="' + r.id + '"' + (on ? " checked" : "") + (isReady(r) ? "" : ' title="Not ready: tick only to delete this manual row"') + ">" :
      '<input type="checkbox" disabled title="' + esc(r.state === "in_gmes" || r.state === "on_approval" ? "Already registered" : r.reason || "Cannot be registered yet") + '">';
    return '<tr class="' + (span ? "pnfirst" : "") + (on ? " isel" : "") + '"><td class="c-sel">' + box + "</td>" +
      (span ? '<td class="pncell" rowspan="' + span + '">' + (r.part_no ? esc(r.part_no) : '<span class="muted">—</span>') + "</td>" : "") +
      '<td class="c-cap">' + esc(r.caption || "") + '</td><td title="Item ID ' + esc(r.item_id) + '">' + esc(r.item_name) + (r.item_type ? '<span class="chip ty">' + esc(r.item_type) + "</span>" : "") +
      '</td><td class="val" title="' + esc(r.value || "") + '">' + valHtml(r) + "</td><td>" + pill(r.state, stLabel(r.state), r.reason) + why +
      '</td><td><button class="btn sm icon" data-act="editval" data-id="' + r.id + '" title="Set a value for this model + item">✎</button></td></tr>';
  }
  function panelHtml(g) {
    var rows = g.rows.slice().sort(childCmp), spans = {}, seen = {}, ready = rows.filter(isReady), n = ready.filter(function (r) { return T.sel[r.id]; }).length;
    rows.forEach(function (r) { spans[r.part_no || ""] = (spans[r.part_no || ""] || 0) + 1; });
    var trs = rows.map(function (r) { var k = r.part_no || "", first = !seen[k]; seen[k] = 1; return childRow(r, first ? spans[k] : 0); }).join("");
    return '<tr class="sub-row"><td colspan="10" class="panelcell"><div class="panel"><div class="panelbar"><b class="mono">' + esc(g.ms) + '</b><span class="muted">' + ready.length + " ready of " + rows.length + ' item row(s) · tick the items to register</span><span class="spacer"></span>' +
      '<span class="chip' + (n ? " sel" : "") + '">' + n + ' selected</span><button class="btn sm" data-act="gready" data-k="' + esc(g.ms) + '"' + (ready.length ? "" : " disabled") + '>Select all ready</button><button class="btn sm" data-act="gclear" data-k="' + esc(g.ms) + '">Clear</button></div>' +
      '<table class="itbl"><thead><tr><th></th><th style="text-align:left">P/N</th><th>Caption</th><th style="text-align:left">GV Item</th><th style="text-align:left">Value</th><th style="text-align:left">Status</th><th></th></tr></thead><tbody>' + trs + "</tbody></table>" +
      '<div class="panelfoot">Only <b>Ready</b> items can be ticked. Items that are Done, Unsupported or without a rule are shown for information; set a value with ✎ or add a rule in Database.</div></div></td></tr>';
  }
  function grpHtml(g) {
    var ready = g.rows.filter(isReady), selReady = ready.filter(function (r) { return T.sel[r.id]; }).length, all = ready.length > 0 && selReady === ready.length, some = selReady > 0 && !all, open = !!T.open[g.ms];
    var sts = ORDER.filter(function (s) { return g.st[s]; }).map(function (s) { return pill(s, stLabel(s) + " " + g.st[s]); }).join(" ");
    var h = '<tr class="grp' + (open ? " open" : "") + (selReady ? " sel" : "") + '"><td><input type="checkbox" data-act="gsel" data-k="' + esc(g.ms) + '"' + (all ? " checked" : "") + (some ? ' data-ind="1"' : "") + (ready.length ? ' title="Select all ready items of this model.suffix"' : ' disabled title="No ready item"') + '></td><td><button class="xbtn" data-act="gopen" data-k="' + esc(g.ms) + '" title="Open to pick items">' + (open ? "▾" : "▸") + "</button></td>" +
      '<td class="mono">' + esc(g.ms) + "</td><td>" + g.srcL.map(srcChip).join(" ") + "</td><td>" +
      (g.region_mapped ? esc(g.region) : '<span class="chip warn" title="Map this suffix code in Settings → Region &amp; PIC">Unmapped</span>') + "</td><td>" + (g.pic ? esc(g.pic) : '<span class="muted">—</span>') + "</td><td>" + (g.prod ? esc(g.prod) : '<span class="muted">—</span>') +
      "</td><td>" + g.pnN + " P/N</td><td>" + g.itemN + " item" + (g.itemN === 1 ? "" : "s") + "</td><td>" + sts + "</td></tr>";
    if (open) h += panelHtml(g);
    return h;
  }
  function renderHeadG() {
    var d = S.data; if (!d) return;
    var s = T.sort;
    var h1 = '<tr><th style="width:30px"><input type="checkbox" data-act="selallg" id="selAll" title="Select every ready item of the listed model.suffix"></th><th style="width:26px"></th>' + GCOLS.map(function (c) {
      var on = s.key === c.k && s.dir;
      return '<th class="sortable' + (on ? " on" : "") + '" data-act="sort" data-k="' + c.k + '">' + esc(c.label) + '<span class="arrow">' + (on ? (s.dir === 1 ? "▲" : "▼") : "⇅") + "</span></th>";
    }).join("") + "</tr>";
    var h2 = '<tr class="filters"><th></th><th></th>' + GCOLS.map(function (c) {
      var v = T.filters[c.k] || "";
      if (c.f === "select") {
        var opts = c.opts || (c.k === "state" ? Object.keys(d.stateLabels).map(function (k) { return [k, d.stateLabels[k]]; }) : L.distinct(d.rows, c.k).map(function (x) { return [x === "" ? "__none__" : x, x === "" ? "(none)" : x]; }));
        return '<th><select data-bind="filter" data-f="' + c.k + '"><option value="">All</option>' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (v === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></th>";
      }
      return '<th><input type="text" data-bind="filter" data-f="' + c.k + '" placeholder="Filter…" value="' + esc(v) + '"></th>';
    }).join("") + "</tr>";
    setHtml("tblHead", h1 + h2);
  }
  function markInd() {
    var l = document.querySelectorAll ? document.querySelectorAll('input[data-ind="1"]') : [];
    for (var i = 0; i < l.length; i++) l[i].indeterminate = true;
  }
  function renderBodyG() {
    var d = S.data; if (!d) return;
    var groups = compute();
    T.groups = groups; T.groupMap = {}; T.flat = [];
    groups.forEach(function (g) { T.groupMap[g.ms] = g; T.flat.push.apply(T.flat, g.rows); });
    var p = L.paginate(groups, T.page, T.size); T.page = p.page; T.pageGroups = p.rows;
    setHtml("tblBody", p.rows.length ? p.rows.map(grpHtml).join("") : '<tr><td colspan="10" class="empty">No model.suffix matches. ' + (d.rows.length ? "Clear the filters or tick “show registered”." : "Run Sync NPDM or Sync GMES to load data.") + "</td></tr>");
    var byId = d.byId || (d.byId = idx(d.rows)), nSel = 0, nReady = 0, ms = {};
    Object.keys(T.sel).forEach(function (id) { var r = byId[id]; if (!r) return; nSel++; if (isReady(r)) { nReady++; ms[r.model_suffix] = 1; } });
    setHtml("tblPager", "<span>Model.Suffix: " + groups.length + " (" + T.flat.length + " item rows) &nbsp; Show <select data-bind=\"size\">" + [20, 50, 100, 200, 500].map(function (x) { return "<option" + (x === T.size ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select> / page" + (nSel ? " &nbsp; <b>" + nSel + " item(s) selected</b>" : "") + "</span>" +
      '<span><button class="btn sm" data-act="prev"' + (p.page <= 1 ? " disabled" : "") + '>‹</button> Page ' + p.page + " of " + p.pages + ' <button class="btn sm" data-act="next"' + (p.page >= p.pages ? " disabled" : "") + ">›</button></span><span>" + p.from + " - " + p.to + " of " + p.total + "</span>");
    var sa = $("selAll"); if (sa) { var rd = T.flat.filter(isReady); sa.checked = rd.length > 0 && rd.every(function (r) { return T.sel[r.id]; }); }
    var rb = $("runBtn"); if (rb) rb.textContent = "▶ Run Registration" + (nReady ? " (" + nReady + " item" + (nReady === 1 ? "" : "s") + " · " + Object.keys(ms).length + " model.suffix)" : "");
    markInd();
  }
  function renderWinG() {
    var d = S.data; if (!d) return;
    setHtml("winChips", WINS.map(function (w) { return '<span class="chip btn-chip' + (T.win === w[0] ? " sel" : "") + '" data-act="win" data-v="' + w[0] + '">' + w[1] + "</span>"; }).join(""));
    var seen = {}, cnt = {};
    d.rows.forEach(function (r) {
      if (L.isRegistered(r) || !L.inWindow(r.prod_date, T.win, S.today)) return;
      var k = r.model_suffix + "|" + r.region; if (seen[k]) return; seen[k] = 1; cnt[r.region] = (cnt[r.region] || 0) + 1;
    });
    var st = Object.keys(cnt).map(function (k) { return { region: k, count: cnt[k] }; }).sort(function (a, b) { return b.count - a.count || a.region.localeCompare(b.region); }), max = st.length ? st[0].count : 1;
    setHtml("regionBars", st.length ? st.slice(0, 8).map(function (s) {
      return '<div class="barrow"><span>' + esc(s.region) + '</span><div class="bar"><i style="width:' + Math.max(4, Math.round((s.count / max) * 100)) + '%"></i></div><b>' + s.count + "</b></div>";
    }).join("") : '<span class="muted">No missing items in this period</span>');
  }
  function drawDash() {
    var d = S.data; d.byId = idx(d.rows);
    var k = L.kpis(d.rows), todo = {};
    d.rows.forEach(function (r) { if (!L.isRegistered(r)) todo[r.model_suffix] = 1; });
    var chips = ['<span class="chip btn-chip" data-act="kfilter" data-v="ready" title="Show ready items">Ready: ' + k.unitsReady + " model·item</span>", '<span class="chip">Items missing: ' + k.missing + "</span>"];
    if (k.no_rule) chips.push('<span class="chip warn btn-chip" data-act="kfilter" data-v="no_rule">No rule: ' + k.no_rule + "</span>");
    if (k.conflict) chips.push('<span class="chip warn btn-chip" data-act="kfilter" data-v="conflict">Conflict: ' + k.conflict + "</span>");
    if (k.unsupported + k.blocked_file) chips.push('<span class="chip warn btn-chip" data-act="kfilter" data-v="unsupported">Unsupported: ' + (k.unsupported + k.blocked_file) + "</span>");
    if (k.unchecked + k.check_error) chips.push('<span class="chip warn btn-chip" data-act="check">Not checked: ' + (k.unchecked + k.check_error) + "</span>");
    var last = d.lastSync ? "Last sync " + G.fmtTime(d.lastSync.finished_at || d.lastSync.started_at) + " by " + esc(d.lastSync.started_by) : "Never synced for this date";
    setHtml("view",
      (S.writeEnabled ? "" : '<div class="banner info"><span><b>Read-only mode.</b> Dry-run is available; Save and Request Approval to GMES are switched off (ENABLE_WRITE=false).</span></div>') +
      (d.rows.length === 0 ? '<div class="banner warn"><span>No data yet. Click <b>Sync NPDM</b> (needs the Essential Item menu synced first) or <b>Sync GMES</b>, or use <b>Add Manual</b>.</span></div>' : "") +
      '<div class="section-label">GV Item Registration Progress</div><div class="cards">' +
      '<div class="kcard"><div class="top"><span>Model.Suffix to register</span><span class="sq" style="background:var(--lg-red)"></span></div><div class="n">' + Object.keys(todo).length + '</div><div class="kchips">' + chips.join("") + "</div></div>" +
      '<div class="kcard"><div class="top"><span>Items on Approval</span><span class="sq" style="background:var(--ok)"></span></div><div class="n">' + k.on_approval + '</div><div class="kchips"><span class="chip btn-chip" data-act="kfilter" data-v="in_gmes">Done in GMES: ' + k.in_gmes + "</span></div></div>" +
      '<div class="kcard rcard"><div class="head"><b>Top Region with Missing Model.Suffix</b><span class="kchips" id="winChips"></span></div><div class="bars" id="regionBars"></div></div></div>' +
      '<div class="section-label">Missing GV Item List</div><div class="card" id="listCard"><div class="toolbar"><h3>Model.Suffix List</h3>' +
      '<div class="search"><input type="search" id="q" data-bind="q" placeholder="Search anything…" value="' + esc(T.q) + '"></div>' +
      '<label class="check-inline"><input type="checkbox" data-bind="showreg"' + (T.showReg ? " checked" : "") + '> show registered</label><button class="btn sm" data-act="expandall">Expand page</button><button class="btn sm" data-act="collapseall">Collapse</button><span class="spacer"></span>' +
      '<span class="muted" title="' + esc(last) + '">Input date</span><input type="date" id="issueDate" data-bind="issue" value="' + esc(S.issue) + '" style="width:150px">' +
      '<button class="btn outline" data-act="npdmsync">Sync NPDM</button><button class="btn outline" data-act="sync">Sync GMES</button><button class="btn" data-act="check" title="Re-read Item Detail of every model in GMES">Check GMES</button>' +
      '<button class="btn" data-act="excel">⇩ Excel</button><button class="btn" data-act="delmanual" title="Delete the ticked rows that were added manually">Delete manual</button><button class="btn primary" data-act="run" id="runBtn">▶ Run Registration</button></div>' +
      '<div class="table-wrap"><table class="dash"><thead id="tblHead"></thead><tbody id="tblBody"></tbody></table></div><div class="pager" id="tblPager"></div></div>');
    renderWinG(); renderHeadG(); renderBodyG(); strip.last = "x"; tick();
  }
  P.dashboard = {
    title: "Dashboard & Input",
    render: function (silent) {
      if (!silent) setHtml("view", G.loading());
      return api("GET", "api/missing" + (S.issue ? "?issue=" + encodeURIComponent(S.issue) : "")).then(function (d) {
        if (!d.ok) { setHtml("view", G.errorCard(d)); return; }
        S.data = d; S.issue = d.issueDate;
        var ids = idx(d.rows); Object.keys(T.sel).forEach(function (kk) { var r = ids[kk]; if (!r || !pickable(r)) delete T.sel[kk]; });
        drawDash();
      });
    },
  };

  ACT.gsel = function (el) {
    var g = T.groupMap && T.groupMap[el.getAttribute("data-k")]; if (!g) return;
    var rd = g.rows.filter(isReady), all = rd.length > 0 && rd.every(function (r) { return T.sel[r.id]; });
    rd.forEach(function (r) { if (all) delete T.sel[r.id]; else T.sel[r.id] = 1; });
    renderBodyG();
  };
  ACT.gready = function (el) { var g = T.groupMap && T.groupMap[el.getAttribute("data-k")]; if (!g) return; g.rows.filter(isReady).forEach(function (r) { T.sel[r.id] = 1; }); renderBodyG(); };
  ACT.gclear = function (el) { var g = T.groupMap && T.groupMap[el.getAttribute("data-k")]; if (!g) return; g.rows.forEach(function (r) { delete T.sel[r.id]; }); renderBodyG(); };
  ACT.isel = function (el) { var id = el.getAttribute("data-id"); if (T.sel[id]) delete T.sel[id]; else T.sel[id] = 1; renderBodyG(); };
  ACT.sel = ACT.isel;
  ACT.selallg = function () {
    var rd = (T.flat || []).filter(isReady), all = rd.length > 0 && rd.every(function (r) { return T.sel[r.id]; });
    rd.forEach(function (r) { if (all) delete T.sel[r.id]; else T.sel[r.id] = 1; });
    renderBodyG();
  };
  ACT.gopen = function (el) { var k = el.getAttribute("data-k"); T.open[k] = !T.open[k]; renderBodyG(); };
  ACT.expandall = function () { (T.pageGroups || []).forEach(function (g) { T.open[g.ms] = true; }); renderBodyG(); };
  ACT.collapseall = function () { T.open = {}; renderBodyG(); };
  ACT.sort = function (el) {
    var k = el.getAttribute("data-k"), s = T.sort;
    if (s.key !== k) T.sort = { key: k, dir: 1 }; else if (s.dir === 1) s.dir = -1; else T.sort = { key: "", dir: 0 };
    renderHeadG(); renderBodyG();
  };
  ACT.prev = function () { T.page--; renderBodyG(); };
  ACT.next = function () { T.page++; renderBodyG(); };
  ACT.win = function (el) { T.win = el.getAttribute("data-v"); T.page = 1; renderWinG(); renderBodyG(); };
  ACT.kfilter = function (el) { T.filters.state = el.getAttribute("data-v"); T.page = 1; renderHeadG(); renderBodyG(); };
  ACT.clearfilters = function () { T.filters = {}; T.q = ""; T.win = "all"; T.page = 1; var q = $("q"); if (q) q.value = ""; renderWinG(); renderHeadG(); renderBodyG(); };
  BIND.q = function (el) { T.q = el.value; T.page = 1; renderBodyG(); };
  BIND.filter = function (el) { var k = el.getAttribute("data-f"); if (el.value === "") delete T.filters[k]; else T.filters[k] = el.value; T.page = 1; renderBodyG(); };
  BIND.size = function (el) { T.size = Number(el.value) || 100; T.page = 1; renderBodyG(); };
  BIND.showreg = function (el) { T.showReg = !!el.checked; T.page = 1; renderBodyG(); };
  BIND.issue = function (el, ev) { if (ev.type !== "change" || !el.value) return; S.issue = el.value; T.sel = {}; P.dashboard.render(); };

  // Run: only the READY items that are ticked are registered (the dry-run explains everything else)
  var origRun = ACT.run;
  ACT.run = function (el, ev) {
    var byId = idx((S.data && S.data.rows) || []), keep = {}, n = 0;
    Object.keys(T.sel).forEach(function (id) { var r = byId[id]; if (r && isReady(r)) { keep[id] = 1; n++; } });
    if (!n) return toast("Tick at least one Ready item first (open a model.suffix with ▸).", true);
    var all = T.sel; T.sel = keep;
    try { origRun(el, ev); } finally { T.sel = all; }
  };
  ACT.excel = function () {
    var cols = [["model_suffix", "Model.Suffix"], ["source", "Source"], ["region", "Region"], ["pic", "PIC"], ["prod_date", "Prod. Date"], ["part_no", "Part Number"], ["caption", "Caption"], ["item_id", "GV Item ID"], ["item_name", "GV Item Name"], ["value", "Value"], ["state", "Status"]];
    var rows = (T.flat || []).map(function (r) { var o = {}; cols.forEach(function (c) { o[c[0]] = c[0] === "state" ? stLabel(r.state) : c[0] === "source" ? SRCN[r.source] || r.source : r[c[0]]; }); return o; });
    if (!rows.length) return toast("Nothing to export", true);
    fetch("api/export", { method: "POST", credentials: "same-origin", headers: { "X-GMate": "1", "Content-Type": "application/json" }, body: JSON.stringify({ title: "Model.Suffix GV items", columns: cols.map(function (c) { return { key: c[0], label: c[1] }; }), rows: rows }) })
      .then(function (r) { if (!r.ok) throw new Error("Export failed (HTTP " + r.status + ")"); return r.blob(); })
      .then(function (b) { var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "gmate-" + S.issue + ".xlsx"; document.body.appendChild(a); a.click(); a.remove(); })
      .catch(function (e) { toast(e.message, true); });
  };

  /* ================= generic grid (sort + filter per column; optional grouping with merged cells) ================= */
  var GR = {};
  function cv(r, k) { var v = r[k]; return v == null ? "" : String(v); }
  function grid(key, el, cols, rows, rowHtml, opt) {
    var g = GR[key] || (GR[key] = { f: {}, sort: { k: "", d: 0 }, page: 1, size: 100, open: {}, det: {} });
    g.el = el; g.cols = cols; g.rows = rows; g.rowHtml = rowHtml; g.opt = opt || {};
    setHtml(el, '<div class="table-wrap"><table class="' + (g.opt.cls || "") + '"><thead id="' + el + '_h"></thead><tbody id="' + el + '_b"></tbody></table></div><div class="pager" id="' + el + '_p"></div>');
    gHead(key); gBody(key);
    return g;
  }
  function gHead(key) {
    var g = GR[key];
    var h1 = "<tr>" + g.cols.map(function (c) {
      if (c.nosort) return "<th>" + esc(c.label) + "</th>";
      var on = g.sort.k === c.key && g.sort.d;
      return '<th class="sortable' + (on ? " on" : "") + '" data-act="gsort" data-g="' + key + '" data-k="' + c.key + '">' + esc(c.label) + '<span class="arrow">' + (on ? (g.sort.d === 1 ? "▲" : "▼") : "⇅") + "</span></th>";
    }).join("") + "</tr>";
    var h2 = '<tr class="filters">' + g.cols.map(function (c) {
      var v = g.f[c.key] || "";
      if (c.nofilter) return "<th></th>";
      if (c.select) {
        var seen = {}; g.rows.forEach(function (r) { seen[cv(r, c.key)] = 1; });
        return '<th><select data-bind="gfilt" data-g="' + key + '" data-k="' + c.key + '"><option value="">All</option>' + Object.keys(seen).sort().map(function (x) { return '<option value="' + esc(x) + '"' + (v === x ? " selected" : "") + ">" + esc(x === "" ? "(none)" : x) + "</option>"; }).join("") + "</select></th>";
      }
      return '<th><input type="text" data-bind="gfilt" data-g="' + key + '" data-k="' + c.key + '" placeholder="Filter…" value="' + esc(v) + '"></th>';
    }).join("") + "</tr>";
    setHtml(g.el + "_h", h1 + h2);
  }
  function gRows(g) {
    var keys = Object.keys(g.f).filter(function (k) { return g.f[k] !== ""; });
    var out = g.rows.filter(function (r) {
      return keys.every(function (k) {
        var c = g.cols.filter(function (x) { return x.key === k; })[0], have = cv(r, k), want = g.f[k];
        return c && c.select ? have === want : have.toLowerCase().indexOf(want.toLowerCase()) >= 0;
      });
    });
    if (g.sort.k && g.sort.d) out.sort(function (a, b) { return cv(a, g.sort.k).localeCompare(cv(b, g.sort.k), undefined, { numeric: true, sensitivity: "base" }) * g.sort.d; });
    return out;
  }
  function gBody(key) {
    var g = GR[key], f = gRows(g), gk = g.opt.groupKey;
    if (gk) {                                   // grouped (e.g. Essential Item): pages hold whole groups so merged cells never split
      var groups = [], map = {};
      f.forEach(function (r) { var k = cv(r, gk); if (!map[k]) { map[k] = []; groups.push(map[k]); } map[k].push(r); });
      var size = g.opt.gsize || 40, pg = L.paginate(groups, g.page, size); g.page = pg.page;
      var html = pg.rows.map(function (rows) { return rows.map(function (r, i) { return g.rowHtml(r, g, i === 0, rows.length); }).join(""); }).join("");
      setHtml(g.el + "_b", html || '<tr><td colspan="' + g.cols.length + '" class="empty">No rows</td></tr>');
      setHtml(g.el + "_p", "<span>" + groups.length + " " + (g.opt.groupLabel || "groups") + " · " + f.length + " rows</span>" +
        '<span><button class="btn sm" data-act="gpage" data-g="' + key + '" data-d="-1"' + (pg.page <= 1 ? " disabled" : "") + '>‹</button> Page ' + pg.page + " of " + pg.pages +
        ' <button class="btn sm" data-act="gpage" data-g="' + key + '" data-d="1"' + (pg.page >= pg.pages ? " disabled" : "") + ">›</button></span><span>" + pg.from + " - " + pg.to + " of " + pg.total + "</span>");
      return;
    }
    var p = L.paginate(f, g.page, g.size); g.page = p.page;
    setHtml(g.el + "_b", p.rows.length ? p.rows.map(function (r) { return g.rowHtml(r, g); }).join("") : '<tr><td colspan="' + g.cols.length + '" class="empty">No rows</td></tr>');
    setHtml(g.el + "_p", "<span>Rows: " + f.length + "</span>" +
      '<span><button class="btn sm" data-act="gpage" data-g="' + key + '" data-d="-1"' + (p.page <= 1 ? " disabled" : "") + '>‹</button> Page ' + p.page + " of " + p.pages +
      ' <button class="btn sm" data-act="gpage" data-g="' + key + '" data-d="1"' + (p.page >= p.pages ? " disabled" : "") + ">›</button></span><span>" + p.from + " - " + p.to + " of " + p.total + "</span>");
  }
  ACT.gsort = function (el) {
    var key = el.getAttribute("data-g"), g = GR[key], k = el.getAttribute("data-k");
    if (g.sort.k !== k) g.sort = { k: k, d: 1 }; else if (g.sort.d === 1) g.sort.d = -1; else g.sort = { k: "", d: 0 };
    gHead(key); gBody(key);
  };
  BIND.gfilt = function (el) { var key = el.getAttribute("data-g"), g = GR[key]; g.f[el.getAttribute("data-k")] = el.value; g.page = 1; gBody(key); };
  ACT.gpage = function (el) { var key = el.getAttribute("data-g"); GR[key].page += Number(el.getAttribute("data-d")); gBody(key); };

  /* ================= ESSENTIAL ITEM (P/N and spec merged, centred) ================= */
  P.essential = {
    title: "Essential Item",
    render: function () {
      setHtml("view", G.loading());
      return api("GET", "api/essential").then(function (d) {
        if (!d.ok) return setHtml("view", G.errorCard(d));
        var parts = {}; d.rows.forEach(function (r) { parts[r.part_no] = 1; });
        setHtml("view", '<div class="card"><div class="toolbar"><h3>Essential Item by Part No (' + Object.keys(parts).length + " P/N · " + d.rows.length + ' items)</h3><span class="spacer"></span><span class="muted">Last sync: ' + esc(dt(d.fetched_at) || "never") + '</span><button class="btn outline" data-act="esssync">⟳ Sync from GMES</button></div>' +
          '<p class="muted">Same layout as GMES Essential Item by Part No: the part number and its spec are merged over all items of the P/N. Only items ending with <b>_RC</b> are kept; Origin_RC, Origin_BOX_RC, Language items and part-number images are not registered per model, so they are left out. Sync NPDM reads this list.</p><div id="essGrid"></div></div>');
        grid("ess", "essGrid", [
          { key: "part_no", label: "Label Part No" }, { key: "spec", label: "Spec" }, { key: "caption", label: "Caption" }, { key: "item_name", label: "Item" },
          { key: "item_type", label: "Type", select: true }, { key: "status", label: "Status", select: true }, { key: "use_flag", label: "Use Flag", select: true },
        ], d.rows, function (x, g, first, span) {
          return '<tr class="' + (first ? "pnfirst" : "") + '">' + (first ? '<td class="pncell" rowspan="' + span + '">' + esc(x.part_no) + '</td><td class="pncell spec" rowspan="' + span + '">' + esc(x.spec) + "</td>" : "") +
            '<td style="text-align:center">' + esc(x.caption) + "</td><td>" + esc(x.item_name) + "</td><td>" + esc(x.item_type) + "</td><td>" + esc(x.status) + '</td><td style="text-align:center">' + (x.use_flag === "Y" ? "✔" : esc(x.use_flag)) + "</td></tr>";
        }, { groupKey: "part_no", gsize: 40, groupLabel: "P/N", cls: "ess" });
      });
    },
  };
  ACT.esssync = function () { startJob("api/essential/sync", {}, "Essential item sync started"); };

  /* ================= DATABASE: Item Master + rules ================= */
  var HELP = 'Patterns are matched against the <b>model.suffix</b> (and the model name): <code>*</code> = any number of characters (before, after or in between), <code>_</code> = exactly one character. ' +
    'Examples: <code>*NU75*</code> → every NU75 model, <code>OLED__C6*</code> → OLED55C6…, OLED65C6…. The most specific matching rule wins. <b>Exceptions</b> = model.suffix patterns the rule must skip (comma separated).';
  P.database = {
    title: "Database",
    render: function () {
      setHtml("view", G.loading());
      return Promise.all([api("GET", "api/catalog2"), api("GET", "api/rules2" + (S.issue ? "?issue=" + encodeURIComponent(S.issue) : ""))]).then(function (res) {
        var d = res[0], c = res[1];
        if (!d.ok) return setHtml("view", G.errorCard(d));
        var need = c.ok ? c.coverage : [];
        setHtml("view",
          (need.length ? '<div class="card"><h3>GV items that still have no value for the current list (' + need.length + ')</h3><div class="kchips">' + need.slice(0, 24).map(function (x) {
            return '<span class="chip btn-chip" data-act="catopen" data-id="' + esc(x.item_id) + '" title="' + x.models + ' model.suffix · click to define the rule">' + esc(x.item_name) + " (" + x.rows + ")</span>"; }).join("") + (need.length > 24 ? '<span class="muted">+' + (need.length - 24) + " more</span>" : "") + "</div></div>" : "") +
          '<div class="card"><div class="toolbar"><h3>GV items from Item Master MGT (' + d.items.length + ')</h3><span class="spacer"></span><button class="btn outline" data-act="imsync">⟳ Sync Item Master</button><button class="btn" data-act="optall">Load options (LIST / VAR_IMAGE)</button></div>' +
          '<p class="muted">Click an item name: <b>TEXT</b> items show their value rules, <b>LIST / VAR_IMAGE</b> items show the list type detail with a model.suffix rule per option (the option value is what G-Mate saves; pictures are not downloaded). Language and image items are not shown: they are not registered per model.</p><div id="catGrid"></div></div>');
        var g = grid("cat", "catGrid", [
          { key: "item_id", label: "Item ID" }, { key: "item_name", label: "Item name" }, { key: "item_type", label: "Label item type", select: true }, { key: "input_type", label: "Input type", select: true },
          { key: "sample_value", label: "Sample value" }, { key: "description", label: "Description" }, { key: "last_user", label: "Last update user" }, { key: "last_date", label: "Last update" },
          { key: "opt_count", label: "Options", nofilter: true }, { key: "rule_count", label: "Rules", nofilter: true },
        ], d.items, catRow);
        g.det = {};
      });
    },
  };
  function isOpt(t) { return t === "LIST" || t === "VAR_IMAGE"; }
  function catRow(c, g) {
    var open = !!g.open[c.item_id], opt = isOpt(c.item_type);
    var h = '<tr><td class="mono">' + esc(c.item_id) + '</td><td><button class="linkbtn" data-act="catopen" data-id="' + esc(c.item_id) + '">' + (open ? "▾ " : "▸ ") + esc(c.item_name) + "</button></td><td>" + esc(c.item_type) + "</td><td>" + esc(c.input_type) +
      '</td><td class="val" title="' + esc(c.sample_value) + '">' + esc(c.sample_value) + '</td><td class="val" title="' + esc(c.description) + '">' + esc(c.description) + "</td><td>" + esc(c.last_user) + "</td><td>" + esc(dt(c.last_date)) +
      "</td><td>" + (opt ? (c.opt_count ? c.opt_count : pill("no_options", "not loaded")) : '<span class="muted">—</span>') + "</td><td>" + (c.rule_count || '<span class="muted">0</span>') + "</td></tr>";
    if (open) h += '<tr class="sub-row"><td colspan="10">' + (g.det[c.item_id] ? detHtml(c, g.det[c.item_id]) : G.loading()) + "</td></tr>";
    return h;
  }
  function detHtml(c, d) {
    var id = esc(c.item_id);
    if (!isOpt(c.item_type)) {
      var rows = d.rules.map(function (r) {
        return '<tr><td><input id="rm_' + r.id + '" value="' + esc(r.model_pattern) + '" placeholder="empty = all models  (e.g. *NU75*)"></td><td><input id="re_' + r.id + '" value="' + esc(r.exceptions) + '" placeholder="e.g. 55NU75PUA.AKR*"></td><td><input id="rp_' + r.id + '" value="' + esc(r.part_no) + '" placeholder="all"></td>' +
          '<td><input id="rv_' + r.id + '" value="' + esc(r.value) + '"></td><td><input type="checkbox" id="ra_' + r.id + '"' + (Number(r.active) ? " checked" : "") + '></td><td><button class="btn sm" data-act="rsave" data-item="' + id + '" data-id="' + r.id + '">Save</button> <button class="xbtn" data-act="rdel" data-item="' + id + '" data-id="' + r.id + '" title="Delete this rule">✕</button></td></tr>';
      }).join("") + '<tr><td><input id="rm_new" placeholder="new rule: model.suffix pattern"></td><td><input id="re_new" placeholder="exceptions"></td><td><input id="rp_new" placeholder="all"></td><td><input id="rv_new" placeholder="value  (or template like {MODEL})"></td><td><input type="checkbox" id="ra_new" checked></td><td><button class="btn sm primary" data-act="rsave" data-item="' + id + '" data-id="">+ Add</button></td></tr>';
      return '<div class="det"><h4>Value rules · ' + esc(c.item_name) + '</h4><p class="muted">' + HELP + " <b>Leave Model.Suffix empty = the rule applies to ALL models</b> that request this item. Fixed text can be mixed with placeholders, e.g. value <code>{MODEL}.ATRG</code> → OLED65C4PSA.ATRG. Value may use <code>{MODEL}</code> <code>{SUFFIX}</code> <code>{MODEL_SUFFIX}</code> <code>{PART_NO}</code> <code>{REGION}</code>." + (c.sample_value ? " Sample value in GMES: <b>" + esc(c.sample_value) + "</b>." : "") + "</p>" +
        table(["Model.Suffix (rule)", "Exceptions (model.suffix)", "P/N (optional)", "Value", "On", ""], rows) + "</div>";
    }
    var orows = !d.options.length ? "" : d.options.map(function (o, i) {
      return '<tr><td class="mono">' + esc(o.code) + "</td><td>" + esc(o.description) + "</td><td>" + esc(o.use_flag) + "</td><td>" + esc(o.last_user) + "</td><td>" + esc(dt(o.last_date)) + '</td><td style="text-align:center"><input type="checkbox" id="oa_' + i + '" data-act="oall" data-i="' + i + '" title="This option is used for ALL models that request this item"' + (String(o.patterns).trim() === "*" ? " checked" : "") + '></td><td><input id="op_' + i + '" value="' + esc(o.patterns) + '" placeholder="e.g. 65*, *OLED65*"' + (String(o.patterns).trim() === "*" ? " readonly" : "") + '></td><td><input id="oe_' + i + '" value="' + esc(o.exceptions) + '" placeholder="exceptions"></td>' +
        '<td><button class="btn sm" data-act="osave" data-item="' + id + '" data-i="' + i + '" data-code="' + esc(o.code) + '">Save</button></td></tr>';
    }).join("");
    return '<div class="det"><h4>List type detail · ' + esc(c.item_name) + " (" + esc(c.item_type) + ')</h4><p class="muted">One rule per option value: write the model.suffix patterns that must get that option (several patterns separated by comma: <b>any one</b> selects it). ' +
      "Example: option <b>65 inch</b> → <code>65*, *OLED65*</code>. Tick <b>All model</b> to use that option for every model that requests this item (a more specific pattern on another option still wins; two options with All model = Conflict). If two options match, the most specific pattern wins; the same specificity = Conflict. " + HELP + "</p>" +
      (!d.options.length ? '<div class="banner warn">Options not loaded yet.</div>' : table(["Value", "Description", "In use", "Last update user", "Last update date", "All model", "Rule: model.suffix pattern(s)", "Exceptions", ""], orows)) +
      '<div style="margin-top:8px"><button class="btn sm" data-act="optload" data-id="' + id + '">⟳ ' + (d.options.length ? "Reload" : "Load") + " options from GMES</button></div></div>";
  }
  function loadDet(id) {
    var g = GR.cat;
    return api("GET", "api/item/" + encodeURIComponent(id)).then(function (d) { if (d.ok && g) { g.det[id] = d; gBody("cat"); } });
  }
  ACT.catopen = function (el) {
    var g = GR.cat, id = el.getAttribute("data-id");
    if (!g) return;
    g.open[id] = !g.open[id];
    if (g.open[id]) {
      // chips from the "no value" card: make sure the item is visible (clear filters / go to its page)
      if (gRows(g).every(function (r) { return r.item_id !== id; })) { g.f = {}; gHead("cat"); }
      var pos = gRows(g).findIndex(function (r) { return r.item_id === id; });
      if (pos >= 0) g.page = Math.floor(pos / g.size) + 1;
    }
    gBody("cat");
    if (g.open[id]) loadDet(id);
  };
  ACT.imsync = function () { startJob("api/itemmaster/sync", {}, "Item Master sync started"); };
  ACT.optall = function () { startJob("api/options/sync", {}, "Loading options…"); };
  ACT.optload = function (el) { startJob("api/options/sync", { itemIds: [el.getAttribute("data-id")] }, "Loading options…"); };
  ACT.rsave = function (el) {
    var id = el.getAttribute("data-id"), item = el.getAttribute("data-item"), k = id || "new", value = val("rv_" + k);
    api("PUT", "api/rules2", { id: id ? Number(id) : undefined, item_id: item, model_pattern: val("rm_" + k), exceptions: val("re_" + k), part_no: val("rp_" + k), value: value, mode: /\{[A-Za-z_]+\}/.test(value) ? "template" : "fixed", active: chk("ra_" + k), note: "" }).then(function (r) {
      if (!r.ok) return toast(G.errMsg(r), true);
      toast("Rule saved"); refreshItem(item);
    });
  };
  ACT.rdel = function (el) {
    if (!window.confirm("Delete this rule?")) return;
    var item = el.getAttribute("data-item");
    api("DELETE", "api/rules/" + el.getAttribute("data-id")).then(function (r) { if (!r.ok) return toast(G.errMsg(r), true); toast("Rule deleted"); refreshItem(item); });
  };
  ACT.oall = function (el) {
    var i = el.getAttribute("data-i"), inp = $("op_" + i);
    if (!inp) return;
    if (el.checked) { inp.value = "*"; inp.readOnly = true; } else { inp.value = ""; inp.readOnly = false; }
  };
  ACT.osave = function (el) {
    var i = el.getAttribute("data-i"), item = el.getAttribute("data-item");
    api("PUT", "api/option-rules", { item_id: item, code: el.getAttribute("data-code"), patterns: val("op_" + i), exceptions: val("oe_" + i) }).then(function (r) {
      if (!r.ok) return toast(G.errMsg(r), true);
      toast("Rule saved"); refreshItem(item);
    });
  };
  function refreshItem(item) {
    loadDet(item);
    api("GET", "api/catalog2").then(function (d) { if (d.ok && GR.cat) { GR.cat.rows = d.items; gBody("cat"); } });
  }
})();

