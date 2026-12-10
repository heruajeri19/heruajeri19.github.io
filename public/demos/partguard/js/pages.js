/* G-MATE pages: GV Item by Model, Registered Model, Item Flow, Database (rules/catalog), Settings. */
(function () {
  "use strict";
  var G = window.GM, S = G.S, P = G.PAGES, ACT = G.ACT, BIND = G.BIND, api = G.api, esc = G.esc, pill = G.pill, table = G.table, toast = G.toast, setHtml = G.setHtml, val = G.val, chk = G.chk;
  var qs = function () { return S.issue ? "?issue=" + encodeURIComponent(S.issue) : ""; };
  function pg(name, dflt) { if (!S.pg[name]) S.pg[name] = dflt; return S.pg[name]; }
  function has(hay, q) { return !q || String(hay).toLowerCase().indexOf(q.toLowerCase()) >= 0; }
  function stateOf(s) { return ((S.data && S.data.stateLabels) || {})[s] || s; }
  function head(title, extra) { return '<div class="toolbar"><h3>' + esc(title) + "</h3>" + (extra || "") + "</div>"; }
  function search(bindName, v, ph) { return '<div class="search"><input type="search" data-bind="' + bindName + '" placeholder="' + esc(ph || "Search…") + '" value="' + esc(v || "") + '"></div>'; }

  /* ================= GV Item by Model ================= */
  P.models = {
    title: "GV Item by Model",
    render: function () {
      setHtml("view", G.loading());
      return api("GET", "api/models" + qs()).then(function (d) {
        if (!d.ok) return setHtml("view", G.errorCard(d));
        var st = pg("models", { q: "", open: {} }); st.data = d.models; S.issue = d.issueDate;
        setHtml("view", '<div class="card">' + head("Models with missing GV items · " + d.issueDate, search("mq", st.q, "Search model, item, P/N…") + '<span class="spacer"></span><span class="muted" id="mdlCount"></span>') + '<div id="mdlBody"></div></div>');
        drawModels();
      });
    },
  };
  function drawModels() {
    var st = S.pg.models, rows = "";
    var list = st.data.filter(function (m) { return has(m.model + " " + m.items.map(function (i) { return i.item_name + " " + i.parts.join(" "); }).join(" "), st.q); });
    list.forEach(function (m) {
      var open = !!st.open[m.model], ready = m.items.filter(function (i) { return i.state === "ready"; }).length;
      rows += '<tr><td><button class="xbtn" data-act="mdltoggle" data-k="' + esc(m.model) + '">' + (open ? "▾" : "▸") + '</button></td><td class="mono">' + esc(m.model) + "</td><td>" + m.suffixes.length + ' <span class="muted">' + esc(m.suffixes.slice(0, 3).join(", ")) + (m.suffixes.length > 3 ? "…" : "") + "</span></td><td>" + m.regions.map(function (r) { return '<span class="chip">' + esc(r) + "</span>"; }).join("") + "</td><td>" + esc(m.prod_min || "") + "</td><td>" + m.items.length + "</td><td>" + (ready === m.items.length ? pill("ready", "All ready") : pill("no_rule", ready + " / " + m.items.length + " ready")) + "</td></tr>";
      if (open) {
        rows += '<tr class="sub-row"><td colspan="7">' + table(["GV Item", "P/N", "Value", "Status"], m.items.map(function (i) { return "<tr><td title=\"Item ID " + esc(i.item_id) + '">' + esc(i.item_name) + '</td><td class="mono">' + esc(i.parts.join(", ")) + "</td><td>" + (i.value == null ? '<span class="muted">—</span>' : esc(i.value)) + "</td><td>" + pill(i.state, stateOf(i.state), i.reason) + ' <span class="muted">' + esc(i.state === "ready" ? "" : i.reason) + "</span></td></tr>"; }).join("")) + "</td></tr>";
      }
    });
    setHtml("mdlBody", table(["", "Model", "Suffixes", "Regions", "Earliest prod.", "Items", "Readiness"], rows));
    setHtml("mdlCount", list.length + " / " + st.data.length + " models");
  }
  ACT.mdltoggle = function (el) { var st = S.pg.models, k = el.getAttribute("data-k"); st.open[k] = !st.open[k]; drawModels(); };
  BIND.mq = function (el) { S.pg.models.q = el.value; drawModels(); };

  /* ================= Registered Model ================= */
  P.registered = {
    title: "Registered Model",
    render: function () {
      setHtml("view", G.loading());
      return api("GET", "api/registered" + qs()).then(function (d) {
        if (!d.ok) return setHtml("view", G.errorCard(d));
        var st = pg("registered", { q: "", open: {} }); st.data = d.models; S.issue = d.issueDate;
        setHtml("view", '<div class="card">' + head("Models that already have GV items in GMES · " + d.issueDate, search("rq", st.q, "Search model or item…") + '<span class="spacer"></span><span class="muted" id="regCount"></span>') + '<p class="muted">Status codes are shown exactly as GMES returns them (E = editing). “Approval” is the request created by G-Mate.</p><div id="regBody"></div></div>');
        drawRegistered();
      });
    },
  };
  function drawRegistered() {
    var st = S.pg.registered, rows = "";
    var list = st.data.filter(function (m) { return has(m.model + " " + m.items.map(function (i) { return i.item_name; }).join(" "), st.q); });
    list.forEach(function (m) {
      var open = !!st.open[m.model];
      rows += '<tr><td><button class="xbtn" data-act="regtoggle" data-k="' + esc(m.model) + '">' + (open ? "▾" : "▸") + '</button></td><td class="mono">' + esc(m.model) + "</td><td>" + m.items.length + "</td><td>" + (m.items.some(function (i) { return i.approval_id; }) ? pill("on_approval", "G-Mate approval") : "") + "</td></tr>";
      if (open) rows += '<tr class="sub-row"><td colspan="4">' + table(["GV Item", "GMES status", "Flag", "Seq", "Value", "Apply date", "Last user", "Approval"], m.items.map(function (i) { return "<tr><td>" + esc(i.item_name) + "</td><td>" + esc(i.status || "-") + "</td><td>" + esc(i.approval_flag || "-") + "</td><td>" + esc(i.edit_seq) + "</td><td>" + esc(i.value) + "</td><td>" + esc(G.ymdFmt(i.apply_date)) + "</td><td>" + esc(i.last_user) + '</td><td class="mono">' + esc(i.approval_id || "") + "</td></tr>"; }).join("")) + "</td></tr>";
    });
    setHtml("regBody", table(["", "Model", "Items in GMES", ""], rows));
    setHtml("regCount", list.length + " / " + st.data.length + " models");
  }
  ACT.regtoggle = function (el) { var st = S.pg.registered, k = el.getAttribute("data-k"); st.open[k] = !st.open[k]; drawRegistered(); };
  BIND.rq = function (el) { S.pg.registered.q = el.value; drawRegistered(); };

  /* ================= Item Flow ================= */
  P.flow = {
    title: "Item Flow",
    render: function () {
      setHtml("view", G.loading());
      return Promise.all([api("GET", "api/missing" + qs()), api("GET", "api/batches")]).then(function (res) {
        var m = res[0], b = res[1];
        if (!m.ok) return setHtml("view", G.errorCard(m));
        if (!b.ok) return setHtml("view", G.errorCard(b));
        S.issue = m.issueDate;
        var c = {}; m.rows.forEach(function (r) { c[r.state] = (c[r.state] || 0) + 1; });
        var st = pg("flow", { open: {}, rows: {} }); st.batches = b.batches;
        setHtml("view",
          '<div class="card"><h3>Pipeline · ' + esc(m.issueDate) + '</h3><div class="pipe">' +
          '<div class="st"><span class="muted">1 · Missing &amp; ready</span><b>' + (c.ready || 0) + '</b><span class="muted">rows ready to register</span></div>' +
          '<div class="st"><span class="muted">1b · Needs attention</span><b>' + ((c.no_rule || 0) + (c.conflict || 0) + (c.unsupported || 0) + (c.blocked_file || 0)) + '</b><span class="muted">no rule / conflict / unsupported</span></div>' +
          '<div class="st"><span class="muted">2 · Approval requested (G-Mate)</span><b>' + (c.on_approval || 0) + '</b><span class="muted">rows</span></div>' +
          '<div class="st"><span class="muted">3 · Already in GMES</span><b>' + (c.in_gmes || 0) + '</b><span class="muted">rows</span></div></div></div>' +
          '<div class="card"><h3>Registration batches</h3><div id="batchBody"></div></div>');
        drawBatches();
      });
    },
  };
  function drawBatches() {
    var st = S.pg.flow, rows = "";
    st.batches.forEach(function (b) {
      var open = !!st.open[b.id];
      rows += '<tr><td><button class="xbtn" data-act="batchtoggle" data-id="' + b.id + '">' + (open ? "▾" : "▸") + "</button></td><td>#" + b.id + "</td><td>" + esc(b.created_by) + "</td><td>" + esc(G.fmtTime(b.created_at)) + "</td><td>" + pill(b.status) + "</td><td>" + b.total + "</td><td>" + b.ok + "</td><td>" + b.skipped + "</td><td>" + b.failed + "</td></tr>";
      if (open) {
        var rr = st.rows[b.id];
        rows += '<tr class="sub-row"><td colspan="9">' + (rr ? table(["Model", "GV Item", "Value", "Step", "Result", "Approval ID", "Note"], rr.map(function (x) { return '<tr><td class="mono">' + esc(x.model) + "</td><td>" + esc(x.item_name) + "</td><td>" + esc(x.item_value) + "</td><td>" + esc(x.step) + "</td><td>" + pill(x.state) + '</td><td class="mono">' + esc(x.approval_id) + '</td><td class="muted">' + esc(x.message) + "</td></tr>"; }).join("")) : G.loading()) + "</td></tr>";
      }
    });
    setHtml("batchBody", table(["", "Batch", "By", "Created", "Status", "Units", "Sent", "Skipped", "Failed"], rows || '<tr><td colspan="9" class="empty">No batches yet. Registrations appear here once write mode is enabled and a run is executed.</td></tr>'));
  }
  ACT.batchtoggle = function (el) {
    var st = S.pg.flow, id = el.getAttribute("data-id");
    st.open[id] = !st.open[id]; drawBatches();
    if (st.open[id] && !st.rows[id]) api("GET", "api/batches/" + id).then(function (r) { if (r.ok) { st.rows[id] = r.rows; drawBatches(); } });
  };

  /* ================= Database: Rules + Catalog ================= */
  P.database = {
    title: "Database",
    render: function () {
      var st = pg("database", { tab: "rules", q: "" });
      setHtml("view", G.loading());
      return (st.tab === "rules" ? drawRules() : drawCatalog());
    },
  };
  function tabs(items, cur, act) { return '<div class="tabs">' + items.map(function (t) { return '<span class="tab' + (cur === t[0] ? " active" : "") + '" data-act="' + act + '" data-v="' + t[0] + '">' + esc(t[1]) + "</span>"; }).join("") + "</div>"; }
  ACT.dbtab = function (el) { S.pg.database.tab = el.getAttribute("data-v"); P.database.render(); };

  function drawRules() {
    return api("GET", "api/rules" + qs()).then(function (d) {
      if (!d.ok) return setHtml("view", G.errorCard(d));
      var st = S.pg.database; st.rules = d.rules; st.cov = d.coverage; st.vars = d.vars; st.catalog = d.catalog;
      var uncovered = d.coverage.filter(function (c) { return !c.covered; });
      var covHtml = uncovered.length ? table(["GV Item", "Rows", "P/N without rule", ""], uncovered.map(function (c) { return "<tr><td title=\"Item ID " + esc(c.item_id) + '">' + esc(c.item_name) + "</td><td>" + c.rows + '</td><td class="mono muted">' + esc(c.uncovered_parts.slice(0, 4).join(", ")) + (c.uncovered_parts.length > 4 ? " +" + (c.uncovered_parts.length - 4) : "") + '</td><td><button class="btn sm" data-act="ruleadd" data-item="' + esc(c.item_id) + '">Add rule</button></td></tr>'; }).join("")) : '<div class="banner ok">Every item in the current list has a value rule.</div>';
      setHtml("view", tabs([["rules", "Value rules"], ["catalog", "Item catalog"]], "rules", "dbtab") +
        '<div class="card"><h3>Items that still need a rule (' + uncovered.length + ")</h3>" + covHtml + "</div>" +
        '<div class="card">' + head("Value rules", search("dq", st.q, "Search rules…") + '<span class="spacer"></span><button class="btn primary" data-act="ruleadd">+ Add rule</button>') +
        '<p class="muted">A rule gives the value to register for a GV item. A rule with an empty P/N applies to every part number; a rule for a specific P/N wins over it. Template variables: ' + d.vars.map(function (v) { return "<code>{" + v + "}</code>"; }).join(" ") + ".</p><div id=\"ruleBody\"></div></div>");
      drawRuleRows();
    });
  }
  function drawRuleRows() {
    var st = S.pg.database;
    var list = st.rules.filter(function (r) { return has([r.item_id, r.item_name, r.part_no, r.value, r.note].join(" "), st.q); });
    setHtml("ruleBody", table(["GV Item", "P/N", "Mode", "Value / template", "Active", "Updated", ""], list.map(function (r) {
      return "<tr><td title=\"Item ID " + esc(r.item_id) + '">' + esc(r.item_name || r.item_id) + '</td><td class="mono">' + (r.part_no ? esc(r.part_no) : '<span class="muted">all P/N</span>') + "</td><td>" + esc(r.mode) + '</td><td class="mono">' + esc(r.value) + "</td><td>" + (Number(r.active) ? pill("ready", "on") : pill("skipped", "off")) + '</td><td class="muted">' + esc(r.updated_by || "") + '</td><td><button class="btn sm" data-act="ruleedit" data-id="' + r.id + '">Edit</button> <button class="xbtn" data-act="ruledel" data-id="' + r.id + '" title="Delete">✕</button></td></tr>';
    }).join("")));
  }
  BIND.dq = function (el) { S.pg.database.q = el.value; drawRuleRows(); };
  function ruleForm(r) {
    var st = S.pg.database;
    G.openModal("<h3>" + (r.id ? "Edit rule" : "Add rule") + "</h3>" +
      '<div class="row2"><div class="field"><label>GV Item ID</label><input id="f_ritem" list="catlist" value="' + esc(r.item_id || "") + '" placeholder="e.g. 80136997"><datalist id="catlist">' + (st.catalog || []).map(function (c) { return '<option value="' + esc(c.item_id) + '">' + esc(c.item_name) + "</option>"; }).join("") + "</datalist></div>" +
      '<div class="field"><label>Part number (empty = all)</label><input id="f_rpart" value="' + esc(r.part_no || "") + '" placeholder="e.g. MEZ69329602"></div></div>' +
      '<div class="row2"><div class="field"><label>Mode</label><select id="f_rmode"><option value="fixed"' + (r.mode !== "template" ? " selected" : "") + '>Fixed text</option><option value="template"' + (r.mode === "template" ? " selected" : "") + ">Template</option></select></div>" +
      '<div class="field"><label class="check-inline" style="margin-top:22px"><input type="checkbox" id="f_ractive"' + (r.active === undefined || Number(r.active) ? " checked" : "") + "> Active</label></div></div>" +
      '<div class="field"><label>Value / template</label><textarea id="f_rval">' + esc(r.value || "") + '</textarea><div class="tplvars" style="margin-top:6px">' + (st.vars || []).map(function (v) { return '<span class="chip btn-chip" data-act="insvar" data-v="{' + v + '}">{' + v + "}</span>"; }).join(" ") + '</div><div class="muted">Example: Sales Model Name → <code>{MODEL}</code> (model name before the dot).</div></div>' +
      '<div class="field"><label>Note</label><input id="f_rnote" value="' + esc(r.note || "") + '"></div>' +
      '<div class="foot"><button class="btn" data-act="closemodal">Cancel</button><button class="btn primary" data-act="rulesave" data-id="' + (r.id || "") + '">Save</button></div>');
  }
  ACT.ruleadd = function (el) { ruleForm({ item_id: el.getAttribute("data-item") || "", mode: "template" }); };
  ACT.ruleedit = function (el) { var id = el.getAttribute("data-id"); ruleForm(S.pg.database.rules.filter(function (r) { return String(r.id) === id; })[0] || {}); };
  ACT.insvar = function (el) { var t = document.getElementById("f_rval"); if (t) t.value = t.value + el.getAttribute("data-v"); };
  ACT.rulesave = function (el) {
    var id = el.getAttribute("data-id");
    api("PUT", "api/rules", { id: id ? Number(id) : undefined, item_id: val("f_ritem"), part_no: val("f_rpart"), mode: val("f_rmode"), value: val("f_rval"), note: val("f_rnote"), active: chk("f_ractive") }).then(function (r) {
      if (!r.ok) return toast(G.errMsg(r), true);
      G.closeModal(); toast("Rule saved"); P.database.render();
    });
  };
  ACT.ruledel = function (el) {
    if (!window.confirm("Delete this rule?")) return;
    api("DELETE", "api/rules/" + el.getAttribute("data-id")).then(function (r) { if (!r.ok) return toast(G.errMsg(r), true); toast("Rule deleted"); P.database.render(); });
  };

  function drawCatalog() {
    return api("GET", "api/catalog").then(function (d) {
      if (!d.ok) return setHtml("view", G.errorCard(d));
      setHtml("view", tabs([["rules", "Value rules"], ["catalog", "Item catalog"]], "catalog", "dbtab") +
        '<div class="card"><h3>Item catalog (' + d.items.length + ')</h3><p class="muted">Loaded from the GMES item master during Sync and Add Manual. Only <b>TEXT</b> items at <b>model level (M)</b> can be registered by G-Mate.</p>' +
        table(["Item ID", "Name", "Type", "Input unit", "In use", "Attachment", "Loaded"], d.items.map(function (c) { return '<tr><td class="mono">' + esc(c.item_id) + "</td><td>" + esc(c.item_name) + "</td><td>" + esc(c.item_type) + "</td><td>" + esc(c.input_type) + "</td><td>" + esc(c.use_flag) + "</td><td>" + (c.needs_file === "N" ? "no" : c.needs_file ? pill("blocked_file", "required") : "?") + '</td><td class="muted">' + esc(G.fmtTime(c.fetched_at)) + "</td></tr>"; }).join("")) + "</div>");
    });
  }

  /* ================= Settings (admin) ================= */
  P.settings = {
    title: "Settings",
    render: function () {
      var st = pg("settings", { tab: "admins" });
      var tb = tabs([["admins", "Admins"], ["region", "Region & PIC"], ["gmes", "GMES & Approval"], ["audit", "Audit log"]], st.tab, "settab");
      setHtml("view", tb + G.loading());
      var fn = { admins: drawAdmins, region: drawRegion, gmes: drawGmes, audit: drawAudit }[st.tab];
      return fn(tb);
    },
  };
  ACT.settab = function (el) { S.pg.settings.tab = el.getAttribute("data-v"); P.settings.render(); };
  function adminOnlyCard() { return '<div class="card"><div class="banner warn">Only admins can open Settings.</div></div>'; }

  function drawAdmins(tb) {
    return api("GET", "api/admins").then(function (d) {
      if (!d.ok) return setHtml("view", tb + G.errorCard(d));
      setHtml("view", tb + '<div class="card"><h3>Admins</h3><p class="muted">Admins can change settings, region/PIC mapping and the approver. Everyone with an LG SSO session can use G-Mate itself.</p>' +
        table(["SSO", "Name", "Added by", "Added"], d.admins.map(function (a) { return '<tr><td class="mono">' + esc(a.sso) + "</td><td>" + esc(a.name || "—") + "</td><td>" + esc(a.added_by || "") + "</td><td class=\"muted\">" + esc(G.fmtTime(a.added_at)) + '</td><td><button class="xbtn" data-act="admdel" data-id="' + esc(a.sso) + '" title="Remove">✕</button></td></tr>'; }).join("")) +
        '<h3 style="margin-top:18px">Add admin</h3><div class="row2"><div class="field"><label>SSO username</label><input id="f_asso" placeholder="e.g. heru.ramadhani"></div><div class="field"><label>Full name</label><input id="f_aname" placeholder="e.g. HERU AJERI RAMADHANI"></div></div><button class="btn primary" data-act="admadd">Add / update</button></div>');
    });
  }
  ACT.admadd = function () {
    api("POST", "api/admins", { sso: val("f_asso"), name: val("f_aname") }).then(function (r) { if (!r.ok) return toast(G.errMsg(r), true); toast("Admin saved"); P.settings.render(); });
  };
  ACT.admdel = function (el) {
    if (!window.confirm("Remove admin " + el.getAttribute("data-id") + "?")) return;
    api("DELETE", "api/admins/" + encodeURIComponent(el.getAttribute("data-id"))).then(function (r) { if (!r.ok) return toast(G.errMsg(r), true); toast("Admin removed"); P.settings.render(); });
  };

  function drawRegion(tb) {
    return api("GET", "api/regions").then(function (d) {
      if (!d.ok) return setHtml("view", tb + G.errorCard(d));
      var regs = d.regions;
      var opt = function (cur) { return '<option value="">(unmapped)</option>' + regs.map(function (r) { return '<option value="' + esc(r.region) + '"' + (cur === r.region ? " selected" : "") + ">" + esc(r.region) + "</option>"; }).join(""); };
      var mapRows = d.map.map(function (m) { return '<tr><td class="mono"><b>' + esc(m.code) + "</b></td><td>" + m.rows + '</td><td><select data-bind="regmap" data-code="' + esc(m.code) + '">' + opt(m.region) + "</select></td></tr>"; }).join("");
      var picRows = regs.map(function (r, i) { return "<tr><td><b>" + esc(r.region) + '</b></td><td><input id="pn_' + i + '" value="' + esc(r.pic_name) + '" placeholder="PIC name"></td><td><input id="ps_' + i + '" value="' + esc(r.pic_sso) + '" placeholder="sso.username"></td><td><button class="btn sm" data-act="picsave" data-i="' + i + '" data-region="' + esc(r.region) + '">Save</button> <button class="xbtn" data-act="regdel" data-region="' + esc(r.region) + '" title="Delete region">✕</button></td></tr>'; }).join("");
      S.pg.settings.regions = regs;
      setHtml("view", tb +
        '<div class="card"><div class="flex-between"><h3>Suffix code → Region</h3><button class="btn outline" data-act="detect">Detect new codes from data</button></div><p class="muted">The region key is the <b>2nd–3rd character of the suffix</b> (e.g. <code>AKRDLCX</code> → <code>KR</code>, <code>KEUFDJP</code> → <code>EU</code>). Rows show how many missing-item rows use that code.</p>' + table(["Code", "Rows", "Region"], mapRows) + "</div>" +
        '<div class="card"><h3>Region → PIC</h3><p class="muted">The PIC shown on the dashboard is looked up from the region.</p>' + table(["Region", "PIC name", "PIC SSO", ""], picRows) +
        '<h3 style="margin-top:16px">Add region</h3><div class="row2"><div class="field"><label>Region name</label><input id="f_nreg" placeholder="e.g. LATAM"></div><div class="field"><label>PIC name</label><input id="f_npic"></div></div><button class="btn primary" data-act="regadd">Add region</button></div>');
    });
  }
  ACT.detect = function () { api("POST", "api/region-map/detect", {}).then(function (r) { if (!r.ok) return toast(G.errMsg(r), true); toast(r.added ? r.added + " new code(s) found" : "No new codes"); P.settings.render(); }); };
  BIND.regmap = function (el, ev) {
    if (ev.type !== "change") return;
    api("PUT", "api/region-map", { code: el.getAttribute("data-code"), region: el.value }).then(function (r) { if (!r.ok) toast(G.errMsg(r), true); else toast("Saved " + el.getAttribute("data-code")); });
  };
  ACT.picsave = function (el) {
    var i = el.getAttribute("data-i");
    api("PUT", "api/regions", { region: el.getAttribute("data-region"), pic_name: val("pn_" + i), pic_sso: val("ps_" + i) }).then(function (r) { if (!r.ok) return toast(G.errMsg(r), true); toast("Saved"); });
  };
  ACT.regadd = function () { api("PUT", "api/regions", { region: val("f_nreg"), pic_name: val("f_npic") }).then(function (r) { if (!r.ok) return toast(G.errMsg(r), true); toast("Region added"); P.settings.render(); }); };
  ACT.regdel = function (el) {
    if (!window.confirm("Delete region " + el.getAttribute("data-region") + "? Its suffix codes become unmapped.")) return;
    api("DELETE", "api/regions/" + encodeURIComponent(el.getAttribute("data-region"))).then(function (r) { if (!r.ok) return toast(G.errMsg(r), true); P.settings.render(); });
  };

  function drawGmes(tb) {
    return api("GET", "api/settings").then(function (d) {
      if (!d.ok) return setHtml("view", tb + G.errorCard(d));
      var s = d.settings;
      setHtml("view", tb + '<div class="card"><h3>Approval</h3><div class="row2">' +
        '<div class="field"><label>Approver SSO</label><div class="flex"><input id="f_asso2" value="' + esc(s.approver_sso) + '"><button class="btn sm" data-act="lookup">Look up in GMES</button></div></div>' +
        '<div class="field"><label>Approver EMP_NO</label><input id="f_aemp" value="' + esc(s.approver_empno) + '"></div></div>' +
        '<div class="field"><label>Approver name</label><input id="f_anm" value="' + esc(s.approver_name) + '"></div>' +
        '<div class="row2"><div class="field"><label>Approval title ({MODEL}, {COUNT}, {SSO})</label><input id="f_title" value="' + esc(s.title_tpl) + '"></div><div class="field"><label>Approval comment ({MODEL}, {COUNT}, {SSO})</label><input id="f_comment" value="' + esc(s.comment_tpl) + '"></div></div>' +
        '<p class="muted">{MODEL} is the model name when the run has one model, otherwise “N models”.</p>' +
        '<h3 style="margin-top:8px">GMES scope</h3><div class="row2"><div class="field"><label>Division</label><input id="f_div" value="' + esc(s.division) + '"></div><div class="field"><label>Department (LITEM_MGT_DEPT)</label><input id="f_dept" value="' + esc(s.dept) + '"></div></div>' +
        '<button class="btn primary" data-act="gmsave">Save</button></div>' +
        '<div class="card"><h3>Write mode</h3><dl class="kv"><dt>Status</dt><dd>' + (d.writeEnabled ? pill("failed", "WRITE ON") : pill("skipped", "READ-ONLY")) + '</dd><dt>Max models per run</dt><dd>' + d.maxBatch + '</dd></dl><p class="muted">Write mode is controlled by the <code>ENABLE_WRITE</code> setting of the deployment (config.defaults.js or environment variable), not from this screen, so it cannot be flipped by accident.</p></div>');
    });
  }
  ACT.lookup = function () {
    api("POST", "api/settings/lookup-approver", { sso: val("f_asso2") }).then(function (r) {
      if (!r.ok) return toast(G.errMsg(r), true);
      if (!r.found) return toast("Not found in GMES", true);
      document.getElementById("f_asso2").value = r.sso; document.getElementById("f_aemp").value = r.empNo; document.getElementById("f_anm").value = r.name;
      toast("Found " + r.name + " (" + r.empNo + ") — click Save to keep it");
    });
  };
  ACT.gmsave = function () {
    api("PUT", "api/settings", { approver_sso: val("f_asso2"), approver_empno: val("f_aemp"), approver_name: val("f_anm"), title_tpl: val("f_title"), comment_tpl: val("f_comment"), division: val("f_div"), dept: val("f_dept") }).then(function (r) { if (!r.ok) return toast(G.errMsg(r), true); toast("Settings saved"); });
  };

  function drawAudit(tb) {
    return api("GET", "api/audit").then(function (d) {
      if (!d.ok) return setHtml("view", tb + G.errorCard(d));
      setHtml("view", tb + '<div class="card"><h3>Audit log (last 200)</h3>' + table(["When", "Who", "Action", "Target", "Detail"], d.rows.map(function (a) { return '<tr><td class="muted">' + esc(G.fmtTime(a.ts)) + "</td><td>" + esc(a.actor) + "</td><td>" + esc(a.action) + '</td><td class="mono">' + esc(a.target) + '</td><td class="muted mono">' + esc(String(a.detail).slice(0, 140)) + "</td></tr>"; }).join("")) + "</div>");
    });
  }
  var origRender = P.settings.render;
  P.settings.render = function () { if (!S.isAdmin) return setHtml("view", adminOnlyCard()); return origRender(); };

})();

