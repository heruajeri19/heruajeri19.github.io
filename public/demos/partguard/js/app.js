/* G-MATE front-end core: state, API, shell, Dashboard & Input, registration (dry-run / run) modal. */
(function () {
  "use strict";
  var L = window.GM_LOGIC;
  var esc = L.esc;

  var S = {
    me: null, isAdmin: false, writeEnabled: false, maxBatch: 20,
    page: "dashboard", issue: "", today: todayLocal(),
    data: null, job: null, jobNote: null, poll: null,
    tbl: { q: "", sort: { key: "prod_date", dir: 1 }, filters: {}, page: 1, size: 100, sel: {}, showReg: false, win: "all", filtered: [] },
    run: null, pg: {},
  };
  var PAGES = {};
  var ACT = {};
  var BIND = {};

  /* ---------------- helpers ---------------- */
  function todayLocal() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function $(id) { return document.getElementById(id); }
  function setHtml(id, h) { var e = $(id); if (e) e.innerHTML = h; }
  function val(id) { var e = $(id); return e ? e.value : ""; }
  function chk(id) { var e = $(id); return !!(e && e.checked); }

  function api(method, url, body) {
    var opt = { method: method, credentials: "same-origin", headers: { "X-GMate": "1" } };
    if (body !== undefined) { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
    return fetch(url, opt).then(function (r) {
      return r.json().then(function (j) { if (!r.ok && j.ok !== false) j.ok = false; j.status = r.status; return j; }, function () { return { ok: false, error: "BAD_RESPONSE", message: "Unexpected response from server (HTTP " + r.status + ")", status: r.status }; });
    }, function (e) { return { ok: false, error: "NETWORK", message: "Cannot reach the server: " + e.message }; });
  }
  function toast(msg, isErr) {
    var host = $("toastHost"); if (!host) return;
    var id = "t" + Math.random().toString(36).slice(2, 8);
    host.insertAdjacentHTML ? host.insertAdjacentHTML("beforeend", '<div class="toast' + (isErr ? " err" : "") + '" id="' + id + '">' + esc(msg) + "</div>") : (host.innerHTML += '<div class="toast">' + esc(msg) + "</div>");
    setTimeout(function () { var t = $(id); if (t && t.remove) t.remove(); }, isErr ? 7000 : 3500);
  }
  function errMsg(r) { return (r && (r.message || r.error)) || "Unknown error"; }
  function openModal(inner, wide) { setHtml("modalHost", '<div class="modal-bg"><div class="modal' + (wide ? " wide" : "") + '">' + inner + "</div></div>"); }
  function closeModal() { setHtml("modalHost", ""); S.run = S.run && S.run.running ? S.run : null; }
  function pill(state, label, title) { return '<span class="pill ' + esc(state) + '"' + (title ? ' title="' + esc(title) + '"' : "") + ">" + esc(label || state) + "</span>"; }
  function stateLabel(s) { var m = (S.data && S.data.stateLabels) || {}; return m[s] || s; }
  function loading(t) { return '<div class="empty">' + esc(t || "Loading…") + "</div>"; }
  function errorCard(r) {
    var hint = "";
    if (r && r.error === "NOT_SIGNED_IN") hint = "<p>Open G-Mate from the <b>published</b> AX Studio URL after signing in. Worker Port preview URLs do not receive the SSO cookie.</p>";
    return '<div class="card"><div class="banner danger">' + esc(errMsg(r)) + "</div>" + hint + "</div>";
  }
  function table(heads, rows, cls) {
    return '<div class="table-wrap"><table' + (cls ? ' class="' + cls + '"' : "") + "><thead><tr>" + heads.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr></thead><tbody>" + (rows || '<tr><td colspan="' + heads.length + '" class="empty">Nothing to show</td></tr>') + "</tbody></table></div>";
  }
  function ymdFmt(s) { return L.fmtYmd(s); }
  function fmtTime(iso) { return iso ? String(iso).replace("T", " ").slice(0, 16) : ""; }

  /* ---------------- shell ---------------- */
  var NAV = [
    { id: "dashboard", ico: "▦", label: "Dashboard & Input" },
    { id: "manual", ico: "＋", label: "Add Manual" },
    { id: "models", ico: "◧", label: "GV Item by Model" },
    { id: "registered", ico: "✔", label: "Registered Model" },
    { id: "flow", ico: "⇢", label: "Item Flow" },
    { id: "essential", ico: "◈", label: "Essential Item" },
    { id: "database", ico: "☰", label: "Database" },
    { id: "personalize", ico: "◐", label: "Personalize" },
    { id: "settings", ico: "⚙", label: "Settings", admin: true },
  ];
  function renderNav() {
    setHtml("nav", NAV.filter(function (n) { return !n.admin || S.isAdmin; }).map(function (n) {
      return '<a data-act="nav" data-v="' + n.id + '" class="' + (S.page === n.id ? "active" : "") + '"><span class="ico">' + n.ico + "</span>" + esc(n.label) + "</a>";
    }).join(""));
  }
  function renderChrome() {
    renderNav();
    var p = PAGES[S.page];
    var t = $("pageTitle"); if (t) t.textContent = p ? p.title : "";
    var who = S.me ? '<b title="' + esc(S.me.email || "") + '">' + esc(S.me.fullName) + "</b><br>" + esc(S.me.sso) + (S.isAdmin ? " · admin" : "") : "SSO session not detected";
    setHtml("whoami", who);
    setHtml("writeBadge", S.writeEnabled ? '<span class="pill failed" title="Save + Request Approval are enabled">WRITE ON</span>' : '<span class="pill skipped" title="Dry-run only: nothing is written to GMES">READ-ONLY</span>');
    setHtml("topActions", '<button class="btn sm" data-act="testgmes">Test GMES session</button>');
  }
  function go(page) {
    S.page = page; renderChrome();
    var sb = $("sidebar"); if (sb && sb.classList) sb.classList.remove("open");
    var p = PAGES[page];
    if (p) return p.render();
  }
  function setTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    var b = $("themeBtn"); if (b) b.textContent = t === "dark" ? "Light" : "Dark";
    try { localStorage.setItem("gm_theme", t); } catch (e) { /* ignore */ }
  }

  /* ---------------- job polling ---------------- */
  var KIND = { sync: "Sync from GMES", check: "Check GMES", register: "Registration", npdm: "Sync NPDM", essential: "Essential Item", itemmaster: "Item Master", options: "Load options", auto: "Auto sync" };
  function startPolling() { if (S.poll) return; S.poll = setInterval(pollJob, 1000); pollJob(); }
  function stopPolling() { if (S.poll) { clearInterval(S.poll); S.poll = null; } }
  function pollJob() {
    return api("GET", "api/jobs/current").then(function (r) {
      if (!r.ok) return;
      var was = S.job && S.job.state, j = r.job;
      S.job = j;
      renderJob();
      if (S.run && S.run.running) renderRunProgress();
      if (j.state !== "running") {
        stopPolling();
        if (was === "running") {
          S.jobNote = { state: j.state, message: j.message, kind: j.kind };
          toast((KIND[j.kind] || "Job") + ": " + j.message, j.state === "error");
          if (S.run && S.run.running) finishRun();
          if (S.page === "dashboard") PAGES.dashboard.render(true);
        }
      }
    });
  }
  function renderJob() {
    var box = $("jobBox"); if (!box) return;
    var j = S.job, h = "";
    if (j && j.state === "running") {
      h = '<div class="card"><div class="flex-between"><b>' + esc(KIND[j.kind] || j.kind) + " · " + esc(j.step || "starting…") + '</b><span class="muted">' + j.done + " / " + (j.total || "?") + '</span></div><div class="progress"><i style="width:' + L.pct(j.done, j.total) + '%"></i></div><div class="logbox">' + esc((j.logs || []).slice(-4).join("\n")) + "</div></div>";
    } else if (S.jobNote) {
      h = '<div class="banner ' + (S.jobNote.state === "error" ? "danger" : "ok") + '"><span>' + esc((KIND[S.jobNote.kind] || "Job") + ": " + S.jobNote.message) + '</span><span class="spacer"></span><button class="btn sm" data-act="dismissjob">Dismiss</button></div>';
    }
    box.innerHTML = h;
  }
  ACT.dismissjob = function () { S.jobNote = null; renderJob(); };

  /* ---------------- Dashboard & Input ---------------- */
  var COLS = [
    { key: "model_suffix", label: "Model.Suffix", f: "text", cls: "mono" },
    { key: "region", label: "Region", f: "select" },
    { key: "pic", label: "PIC", f: "select" },
    { key: "prod_date", label: "Prod. Date", f: "text" },
    { key: "part_no", label: "Part Number", f: "text", cls: "mono" },
    { key: "item_name", label: "GV Item Name", f: "text" },
    { key: "value", label: "Value", f: "text" },
    { key: "state", label: "Status", f: "select" },
  ];
  var WINS = [["all", "All Time"], ["w1", "This Week"], ["w2", "Next 2 Weeks"], ["m1", "Next 1 Month"]];

  PAGES.dashboard = {
    title: "Dashboard & Input",
    render: function (silent) {
      if (!silent) setHtml("view", loading());
      return api("GET", "api/missing" + (S.issue ? "?issue=" + encodeURIComponent(S.issue) : "")).then(function (d) {
        if (!d.ok) { setHtml("view", errorCard(d)); return; }
        S.data = d; S.issue = d.issueDate;
        var ids = {}; d.rows.forEach(function (r) { ids[r.id] = 1; });
        Object.keys(S.tbl.sel).forEach(function (k) { if (!ids[k]) delete S.tbl.sel[k]; });
        drawDashboard();
      });
    },
  };

  function drawDashboard() {
    var d = S.data, k = L.kpis(d.rows);
    var chips1 = ['<span class="chip btn-chip" data-act="kfilter" data-v="ready" title="Show ready rows">Ready: ' + k.unitsReady + " model·item</span>"];
    if (k.no_rule) chips1.push('<span class="chip warn btn-chip" data-act="kfilter" data-v="no_rule">No rule: ' + k.no_rule + "</span>");
    if (k.conflict) chips1.push('<span class="chip warn btn-chip" data-act="kfilter" data-v="conflict">Conflict: ' + k.conflict + "</span>");
    if (k.unsupported + k.blocked_file) chips1.push('<span class="chip warn btn-chip" data-act="kfilter" data-v="unsupported">Unsupported: ' + (k.unsupported + k.blocked_file) + "</span>");
    if (k.unchecked + k.check_error) chips1.push('<span class="chip warn btn-chip" data-act="check">Not checked: ' + (k.unchecked + k.check_error) + "</span>");
    var last = d.lastSync ? "Last sync " + fmtTime(d.lastSync.finished_at || d.lastSync.started_at) + " by " + esc(d.lastSync.started_by) : "Never synced for this date";
    var h =
      '<div id="jobBox"></div>' +
      (S.writeEnabled ? "" : '<div class="banner info"><span><b>Read-only mode.</b> Dry-run is available; Save and Request Approval to GMES are switched off (ENABLE_WRITE=false).</span></div>') +
      (d.rows.length === 0 ? '<div class="banner warn"><span>No data for <b>' + esc(d.issueDate) + '</b> yet. Pick the input date and click <b>Sync GMES</b>, or use <b>Add Manual</b>.</span></div>' : "") +
      '<div class="section-label">GV Item Registration Progress</div>' +
      '<div class="cards">' +
      '<div class="kcard"><div class="top"><span>Missing Item</span><span class="sq" style="background:var(--lg-red)"></span></div><div class="n">' + k.missing + '</div><div class="kchips">' + chips1.join("") + "</div></div>" +
      '<div class="kcard"><div class="top"><span>Items on Approval</span><span class="sq" style="background:var(--ok)"></span></div><div class="n">' + k.on_approval + '</div><div class="kchips"><span class="chip btn-chip" data-act="kfilter" data-v="in_gmes">Already in GMES: ' + k.in_gmes + "</span></div></div>" +
      '<div class="kcard rcard"><div class="head"><b>Top Region with Missing Items</b><span class="kchips" id="winChips"></span></div><div class="bars" id="regionBars"></div></div>' +
      "</div>" +
      '<div class="section-label">Missing GV Item List</div>' +
      '<div class="card" id="listCard">' +
      '<div class="toolbar"><h3>Missing Item List</h3>' +
      '<div class="search"><input type="search" id="q" data-bind="q" placeholder="Search anything…" value="' + esc(S.tbl.q) + '"></div>' +
      '<label class="check-inline"><input type="checkbox" data-bind="showreg"' + (S.tbl.showReg ? " checked" : "") + '> show registered</label>' +
      '<span class="spacer"></span>' +
      '<span class="muted" title="' + esc(last) + '">Input date</span><input type="date" id="issueDate" data-bind="issue" value="' + esc(S.issue) + '" style="width:150px">' +
      '<button class="btn outline" data-act="sync">Sync GMES</button>' +
      '<button class="btn" data-act="check" title="Re-read Item Detail of every model in GMES">Check GMES</button>' +
      '<button class="btn" data-act="excel">⇩ Excel</button>' +
      '<button class="btn" data-act="delmanual" id="delManualBtn" title="Delete the selected rows that were added manually">Delete manual</button>' +
      '<button class="btn primary" data-act="run" id="runBtn">▶ Run Registration</button></div>' +
      '<div class="table-wrap"><table><thead id="tblHead"></thead><tbody id="tblBody"></tbody></table></div>' +
      '<div class="pager" id="tblPager"></div></div>';
    setHtml("view", h);
    renderJob(); renderWin(); renderHead(); renderBody();
  }

  function renderWin() {
    var d = S.data; if (!d) return;
    setHtml("winChips", WINS.map(function (w) { return '<span class="chip btn-chip' + (S.tbl.win === w[0] ? " sel" : "") + '" data-act="win" data-v="' + w[0] + '">' + w[1] + "</span>"; }).join(""));
    var st = L.regionStats(d.rows, S.tbl.win, S.today), max = st.length ? st[0].count : 1;
    setHtml("regionBars", st.length ? st.slice(0, 8).map(function (s) {
      return '<div class="barrow"><span>' + esc(s.region) + '</span><div class="bar"><i style="width:' + Math.max(4, Math.round((s.count / max) * 100)) + '%"></i></div><b>' + s.count + "</b></div>";
    }).join("") : '<span class="muted">No missing items in this period</span>');
  }

  function renderHead() {
    var d = S.data; if (!d) return;
    var s = S.tbl.sort;
    var h1 = '<tr><th style="width:34px"><input type="checkbox" data-act="selall" id="selAll"></th>' + COLS.map(function (c) {
      var on = s.key === c.key && s.dir;
      return '<th class="sortable' + (on ? " on" : "") + '" data-act="sort" data-k="' + c.key + '">' + esc(c.label) + '<span class="arrow">' + (on ? (s.dir === 1 ? "▲" : "▼") : "⇅") + "</span></th>";
    }).join("") + '<th style="width:40px"></th></tr>';
    var h2 = '<tr class="filters"><th></th>' + COLS.map(function (c) {
      var v = S.tbl.filters[c.key] || "";
      if (c.f === "select") {
        var opts = c.key === "state" ? Object.keys(d.stateLabels).map(function (k) { return [k, d.stateLabels[k]]; }) : L.distinct(d.rows, c.key).map(function (x) { return [x === "" ? "__none__" : x, x === "" ? "(none)" : x]; });
        return '<th><select data-bind="filter" data-f="' + c.key + '"><option value="">All</option>' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (v === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></th>";
      }
      return '<th><input type="text" data-bind="filter" data-f="' + c.key + '" placeholder="Filter…" value="' + esc(v) + '"></th>';
    }).join("") + '<th><button class="btn sm" data-act="clearfilters" title="Clear all filters">✕</button></th></tr>';
    setHtml("tblHead", h1 + h2);
  }

  function rowHtml(r) {
    var overdue = r.prod_date && L.dayDiff(r.prod_date, S.today) < 0 && !L.isRegistered(r) ? '<span class="overdue" title="Production date already passed">overdue</span>' : "";
    var isOv = String(r.value_source || "").indexOf("override") >= 0;
    var valCell = r.value != null ? esc(r.value) + (isOv ? ' <span class="chip">manual value</span>' : "") : '<span class="muted">—</span>';
    var checked = S.tbl.sel[r.id] ? " checked" : "";
    return '<tr class="' + (checked ? "sel" : "") + '"><td><input type="checkbox" data-act="sel" data-id="' + r.id + '"' + checked + "></td>" +
      '<td class="mono">' + esc(r.model_suffix) + (r.source === "manual" ? ' <span class="chip manual" title="Added with Add Manual">MANUAL</span>' : "") + "</td>" +
      "<td>" + (r.region_mapped ? esc(r.region) : '<span class="chip warn" title="Map this suffix code in Settings → Region &amp; PIC">Unmapped</span>') + "</td>" +
      "<td>" + (r.pic ? esc(r.pic) : '<span class="muted">—</span>') + "</td>" +
      "<td>" + (r.prod_date ? esc(r.prod_date) : '<span class="muted">—</span>') + overdue + "</td>" +
      '<td class="mono">' + (r.part_no ? esc(r.part_no) : '<span class="muted">—</span>') + "</td>" +
      '<td title="Item ID ' + esc(r.item_id) + '">' + esc(r.item_name) + "</td>" +
      '<td class="val" title="' + esc(r.value || "") + '">' + valCell + "</td>" +
      "<td>" + pill(r.state, stateLabel(r.state), r.reason) + "</td>" +
      '<td><button class="btn sm icon" data-act="editval" data-id="' + r.id + '" title="Set a value for this model + item">✎</button></td></tr>';
  }

  function renderBody() {
    var d = S.data; if (!d) return;
    var f = L.applyFilters(d.rows, { q: S.tbl.q, filters: S.tbl.filters, showReg: S.tbl.showReg, win: S.tbl.win, today: S.today, labels: d.stateLabels });
    f = L.sortRows(f, S.tbl.sort.key, S.tbl.sort.dir);
    S.tbl.filtered = f;
    var p = L.paginate(f, S.tbl.page, S.tbl.size); S.tbl.page = p.page;
    setHtml("tblBody", p.rows.length ? p.rows.map(rowHtml).join("") : '<tr><td colspan="' + (COLS.length + 2) + '" class="empty">No rows match. ' + (d.rows.length ? "Clear the filters or tick “show registered”." : "Sync GMES to load data.") + "</td></tr>");
    var n = Object.keys(S.tbl.sel).length;
    setHtml("tblPager",
      "<span>Rows: " + f.length + " &nbsp; Show <select data-bind=\"size\">" + [20, 50, 100, 200, 500].map(function (x) { return "<option" + (x === S.tbl.size ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select> / page" + (n ? " &nbsp; <b>" + n + " selected</b>" : "") + "</span>" +
      '<span><button class="btn sm" data-act="prev"' + (p.page <= 1 ? " disabled" : "") + '>‹</button> Page ' + p.page + " of " + p.pages + ' <button class="btn sm" data-act="next"' + (p.page >= p.pages ? " disabled" : "") + ">›</button></span>" +
      "<span>" + p.from + " - " + p.to + " of " + p.total + " records</span>");
    var sa = $("selAll"); if (sa) sa.checked = f.length > 0 && f.every(function (r) { return S.tbl.sel[r.id]; });
    var rb = $("runBtn"); if (rb) rb.textContent = "▶ Run Registration" + (n ? " (" + n + ")" : "");
  }

  ACT.nav = function (el) { go(el.getAttribute("data-v")); };
  ACT.theme = function () { setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"); };
  ACT.menu = function () { var sb = $("sidebar"); if (sb && sb.classList) sb.classList.toggle("open"); };
  ACT.sort = function (el) {
    var k = el.getAttribute("data-k"), s = S.tbl.sort;
    if (s.key !== k) S.tbl.sort = { key: k, dir: 1 }; else if (s.dir === 1) s.dir = -1; else S.tbl.sort = { key: "", dir: 0 };
    renderHead(); renderBody();
  };
  ACT.prev = function () { S.tbl.page--; renderBody(); };
  ACT.next = function () { S.tbl.page++; renderBody(); };
  ACT.sel = function (el) { var id = el.getAttribute("data-id"); if (el.checked) S.tbl.sel[id] = 1; else delete S.tbl.sel[id]; renderBody(); };
  ACT.selall = function (el) {
    var all = S.tbl.filtered.length > 0 && S.tbl.filtered.every(function (r) { return S.tbl.sel[r.id]; });
    S.tbl.filtered.forEach(function (r) { if (all) delete S.tbl.sel[r.id]; else S.tbl.sel[r.id] = 1; });
    renderBody();
  };
  ACT.win = function (el) { S.tbl.win = el.getAttribute("data-v"); S.tbl.page = 1; renderWin(); renderBody(); };
  ACT.kfilter = function (el) { S.tbl.filters.state = el.getAttribute("data-v"); S.tbl.page = 1; renderHead(); renderBody(); };
  ACT.clearfilters = function () { S.tbl.filters = {}; S.tbl.q = ""; S.tbl.win = "all"; S.tbl.page = 1; var q = $("q"); if (q) q.value = ""; renderWin(); renderHead(); renderBody(); };

  BIND.q = function (el) { S.tbl.q = el.value; S.tbl.page = 1; renderBody(); };
  BIND.filter = function (el) { var k = el.getAttribute("data-f"); if (el.value === "") delete S.tbl.filters[k]; else S.tbl.filters[k] = el.value; S.tbl.page = 1; renderBody(); };
  BIND.size = function (el) { S.tbl.size = Number(el.value) || 100; S.tbl.page = 1; renderBody(); };
  BIND.showreg = function (el) { S.tbl.showReg = !!el.checked; S.tbl.page = 1; renderBody(); };
  BIND.issue = function (el, ev) { if (ev.type !== "change" || !el.value) return; S.issue = el.value; S.tbl.sel = {}; PAGES.dashboard.render(); };

  function startJobCall(path, body, okMsg) {
    return api("POST", path, body).then(function (r) {
      if (!r.ok) { toast(errMsg(r), true); return; }
      S.jobNote = null; toast(okMsg); startPolling();
    });
  }
  ACT.sync = function () { var d = val("issueDate") || S.issue || S.today; S.issue = d; startJobCall("api/sync", { issueDate: d }, "Sync started"); };
  ACT.check = function () { startJobCall("api/check", { issueDate: S.issue }, "Check started"); };
  ACT.testgmes = function () {
    toast("Testing GMES session…");
    api("POST", "api/gmes/test").then(function (r) {
      if (r.ok) toast("GMES session OK" + (r.gmesUser ? " — signed in as " + r.gmesUser.name + " (" + r.gmesUser.empNo + ")" : "") + " · GMES time " + String(r.sysdate).replace("T", " "));
      else toast(errMsg(r) + (r.forwarded ? " (cookies forwarded: " + (r.forwarded.join(", ") || "none") + ")" : ""), true);
    });
  };
  ACT.excel = function () {
    var cols = [["model_suffix", "Model.Suffix"], ["source", "Source"], ["region", "Region"], ["pic", "PIC"], ["prod_date", "Prod. Date"], ["part_no", "Part Number"], ["item_id", "GV Item ID"], ["item_name", "GV Item Name"], ["value", "Value"], ["state", "Status"], ["issue_date", "Input Date"]];
    var rows = S.tbl.filtered.map(function (r) { var o = {}; cols.forEach(function (c) { o[c[0]] = c[0] === "state" ? stateLabel(r.state) : r[c[0]]; }); return o; });
    if (!rows.length) return toast("Nothing to export", true);
    fetch("api/export", { method: "POST", credentials: "same-origin", headers: { "X-GMate": "1", "Content-Type": "application/json" }, body: JSON.stringify({ title: "Missing GV Items", columns: cols.map(function (c) { return { key: c[0], label: c[1] }; }), rows: rows }) })
      .then(function (r) { if (!r.ok) throw new Error("Export failed (HTTP " + r.status + ")"); return r.blob(); })
      .then(function (b) { var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "gmate-missing-" + S.issue + ".xlsx"; document.body.appendChild(a); a.click(); a.remove(); })
      .catch(function (e) { toast(e.message, true); });
  };
  ACT.delmanual = function () {
    var byId = {}; S.data.rows.forEach(function (r) { byId[r.id] = r; });
    var ids = Object.keys(S.tbl.sel).filter(function (id) { return byId[id] && byId[id].source === "manual"; }).map(Number);
    if (!ids.length) return toast("Select at least one row marked MANUAL", true);
    if (!window.confirm("Delete " + ids.length + " manually added row(s)? Rows that came from GMES are not affected.")) return;
    api("POST", "api/manual/delete", { ids: ids }).then(function (r) {
      if (!r.ok) return toast(errMsg(r), true);
      ids.forEach(function (id) { delete S.tbl.sel[id]; });
      toast(r.deleted + " manual row(s) deleted"); PAGES.dashboard.render(true);
    });
  };

  /* ---- manual value ---- */
  ACT.editval = function (el) {
    var id = el.getAttribute("data-id"), r = S.data.rows.filter(function (x) { return String(x.id) === id; })[0];
    if (!r) return;
    var isOv = String(r.value_source || "").indexOf("override") >= 0;
    openModal('<h3>Value for this model + item</h3><p class="muted">' + esc(r.model_suffix) + " · " + esc(r.item_name) + '</p>' +
      '<div class="field"><label>Value (leave empty to use the rule)</label><textarea id="f_val">' + esc(isOv ? r.value : "") + '</textarea></div>' +
      '<p class="muted">Rule value: ' + (r.value_source === "rule" ? "<b>" + esc(r.value) + "</b>" : "none") + ". The value applies to every row of this model + item.</p>" +
      '<div class="foot"><button class="btn" data-act="closemodal">Cancel</button><button class="btn primary" data-act="saveval" data-id="' + id + '">Save</button></div>');
  };
  ACT.saveval = function (el) {
    api("PUT", "api/missing/" + el.getAttribute("data-id") + "/value", { value: val("f_val") }).then(function (r) {
      if (!r.ok) return toast(errMsg(r), true);
      closeModal(); toast("Saved"); PAGES.dashboard.render(true);
    });
  };
  ACT.closemodal = function () { closeModal(); };

  /* ---- registration: dry-run -> confirm -> run ---- */
  ACT.run = function () {
    var ids = Object.keys(S.tbl.sel).map(Number);
    if (!ids.length) return toast("Select at least one row first", true);
    S.run = { ids: ids, applyDate: "", confirm: false, plan: null, running: false };
    openModal(loading("Checking GMES (read-only)…"), true);
    runDry();
  };
  function runDry() {
    return api("POST", "api/registrations/dry-run", { issueDate: S.issue, rowIds: S.run.ids, applyDate: S.run.applyDate }).then(function (r) {
      if (!r.ok) { openModal("<h3>Dry-run</h3>" + errorCard(r) + '<div class="foot"><button class="btn" data-act="closemodal">Close</button></div>', true); return; }
      S.run.plan = r; S.run.applyDate = r.applyDate; drawRunModal();
    });
  }
  function drawRunModal() {
    var r = S.run.plan, sm = r.plan.summary;
    var warn = (r.warnings || []).map(function (w) { return '<div class="banner warn">' + esc(w) + "</div>"; }).join("");
    var canRun = S.writeEnabled && sm.ok > 0 && S.run.confirm && sm.models <= r.maxBatch;
    var rows = r.plan.units.map(function (u) {
      return "<tr><td class=\"mono\">" + esc(u.model) + "</td><td title=\"Item ID " + esc(u.item_id) + '">' + esc(u.item_name) + "</td><td>" + (u.value == null ? '<span class="muted">—</span>' : esc(u.value)) + "</td><td>" + (u.edit_seq || "") + "</td><td>" + u.rows + " row(s)" + (u.parts.filter(Boolean).length ? ", " + u.parts.filter(Boolean).length + " P/N" : "") + "</td><td>" + pill(u.state) + '</td><td class="muted">' + esc(u.reason) + "</td></tr>";
    }).join("");
    openModal('<h3>Run Registration — dry-run result</h3>' + warn +
      (S.writeEnabled ? "" : '<div class="banner info"><span><b>Preview only.</b> Write mode is OFF, so nothing can be sent to GMES from here.</span></div>') +
      (sm.models > 1 ? '<div class="banner info"><span>All <b>' + sm.models + "</b> models of this run go into <b>ONE</b> approval request (one Approval ID).</span></div>" : "") +
      '<p><b>' + sm.total + "</b> model·item units, <b>" + sm.models + "</b> model(s) ready: " + pill("OK", sm.ok + " OK") + " " + pill("SKIP", sm.skip + " skip") + " " + pill("BLOCK", sm.block + " blocked") + "</p>" +
      '<div class="row2"><div class="field"><label>Apply date (default = 30 days before today, editable)</label><div class="flex"><input type="date" data-bind="applydate" value="' + esc(S.run.applyDate) + '"><button class="btn sm" data-act="rerun">Re-check</button></div></div>' +
      '<div class="field"><label>Approval will be requested to</label><div><b>' + esc(r.approver.name || r.approver.sso) + "</b> <span class=\"muted\">(" + esc(r.approver.sso) + " · " + esc(r.approver.empNo) + ")</span></div></div></div>" +
      table(["Model", "GV Item", "Value", "Seq", "Covers", "Result", "Reason"], rows) +
      '<div class="field" style="margin-top:14px"><label class="check-inline"><input type="checkbox" data-bind="confirm"' + (S.run.confirm ? " checked" : "") + '> I understand this saves the items in GMES and sends ONE approval request under my own SSO (<b>' + esc(S.me.sso) + "</b>).</label></div>" +
      '<div class="foot"><button class="btn" data-act="closemodal">Close</button><button class="btn primary" data-act="runnow"' + (canRun ? "" : " disabled") + ">Run " + sm.ok + " unit(s)</button></div>", true);
  }
  ACT.rerun = function () { openModal(loading("Checking GMES (read-only)…"), true); runDry(); };
  BIND.applydate = function (el) { if (S.run) S.run.applyDate = el.value; };
  BIND.confirm = function (el) { if (S.run && S.run.plan) { S.run.confirm = !!el.checked; drawRunModal(); } };
  ACT.runnow = function () {
    api("POST", "api/registrations/run", { issueDate: S.issue, rowIds: S.run.ids, applyDate: S.run.applyDate, confirm: true }).then(function (r) {
      if (!r.ok) return toast(errMsg(r), true);
      S.run.running = true; S.run.batchId = r.batchId; S.jobNote = null;
      renderRunProgress(); startPolling();
    });
  };
  function renderRunProgress() {
    var j = S.job || {};
    openModal("<h3>Registering…</h3>" + '<div class="flex-between"><b>' + esc(j.step || "starting…") + '</b><span class="muted">' + (j.done || 0) + " / " + (j.total || "?") + '</span></div><div class="progress"><i style="width:' + L.pct(j.done, j.total) + '%"></i></div><div class="logbox">' + esc((j.logs || []).slice(-8).join("\n")) + '</div><p class="muted">Do not close this tab until it finishes.</p>', true);
  }
  function finishRun() {
    var id = S.run.batchId; S.run.running = false;
    api("GET", "api/batches/" + id).then(function (r) {
      if (!r.ok) { closeModal(); return; }
      var b = r.batch;
      var ids = {}; r.rows.forEach(function (x) { if (x.approval_id) ids[x.approval_id] = 1; });
      var idList = Object.keys(ids);
      var rows = r.rows.map(function (x) { return "<tr><td class=\"mono\">" + esc(x.model) + "</td><td>" + esc(x.item_name) + "</td><td>" + esc(x.item_value) + "</td><td>" + pill(x.state) + '</td><td class="mono">' + esc(x.approval_id) + '</td><td class="muted">' + esc(x.message) + "</td></tr>"; }).join("");
      openModal("<h3>Batch #" + b.id + " — " + esc(b.status) + "</h3><p>" + pill("approval_requested", b.ok + " sent for approval") + " " + pill("skipped", b.skipped + " skipped") + " " + pill("failed", b.failed + " failed") + (idList.length ? ' &nbsp; Approval ID: <b class="mono">' + esc(idList.join(", ")) + "</b>" : "") + "</p>" + table(["Model", "GV Item", "Value", "Result", "Approval ID", "Note"], rows) + '<div class="foot"><button class="btn" data-act="closemodal">Close</button><button class="btn primary" data-act="nav" data-v="flow">Open Item Flow</button></div>', true);
      S.run = null;
    });
  }

  /* ---------------- events ---------------- */
  function closest(el, sel) { return el && el.closest ? el.closest(sel) : null; }
  function onClick(e) {
    var t = e.target;
    if (t && t.classList && t.classList.contains("modal-bg")) { closeModal(); return; }
    var el = closest(t, "[data-act]");
    if (!el) return;
    var fn = ACT[el.getAttribute("data-act")];
    if (fn) fn(el, e);
  }
  function onInput(e) {
    var el = closest(e.target, "[data-bind]");
    if (!el) return;
    var fn = BIND[el.getAttribute("data-bind")];
    if (fn) fn(el, e);
  }

  /* ---------------- boot ---------------- */
  function init() { if (!S.initP) S.initP = boot(); return S.initP; }
  function boot() {
    try { var th = localStorage.getItem("gm_theme"); if (th) setTheme(th); } catch (e) { /* ignore */ }
    document.addEventListener("click", onClick);
    document.addEventListener("input", onInput);
    document.addEventListener("change", onInput);
    return api("GET", "api/whoami").then(function (w) {
      if (!w.ok) { setHtml("view", errorCard(w)); return; }
      if (!w.found) {
        renderChrome();
        setHtml("view", '<div class="card"><h3>SSO session not detected</h3><p>G-Mate identifies you from your LG SSO session, and calls GMES on your behalf with that same session.</p><p>Open G-Mate from the <b>published</b> AX Studio URL after signing in (Worker Port preview URLs do not receive the SSO cookie), then reload this page.</p><p class="muted">Diagnostics: <a href="api/health" target="_blank">/api/health</a></p></div>');
        return;
      }
      if (!w.user) { setHtml("view", '<div class="card"><div class="banner danger">Your SSO was read but the server could not load your user record.</div><p class="muted">' + esc(w.dbError || "") + '</p><p><a href="api/health" target="_blank">/api/health</a></p></div>'); return; }
      S.me = w.user; S.isAdmin = !!w.isAdmin; S.writeEnabled = !!w.writeEnabled; S.maxBatch = w.maxBatch || 20;
      renderChrome();
      api("GET", "api/jobs/current").then(function (j) { if (j.ok && j.job.state === "running") { S.job = j.job; startPolling(); } });
      return go("dashboard");
    });
  }
  window.GM = { S: S, PAGES: PAGES, ACT: ACT, BIND: BIND, api: api, toast: toast, openModal: openModal, closeModal: closeModal, esc: esc, pill: pill, table: table, setHtml: setHtml, val: val, chk: chk, errMsg: errMsg, errorCard: errorCard, loading: loading, go: go, fmtTime: fmtTime, ymdFmt: ymdFmt, init: init, renderChrome: renderChrome, startPolling: startPolling };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();

