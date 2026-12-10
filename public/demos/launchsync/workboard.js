// ============================================================================
//  workboard.js — NPRMS v11
//   1. "Overview" page: what needs action today (KPI tiles, action list, recent changes,
//      weekly timeline, PIC workload, market table, data health).
//   2. Quick-filter chips + PIC dropdown above the model table.
//   3. Extra block (Added date, W/O list, last changes) in the "Part Number Information" panel.
//  Everything here is read-only; it only calls GET /api/workboard and GET /api/history/<model>.
// ============================================================================
(function () {
  "use strict";

  var STYLE = [
    ".wb-wrap{display:flex;flex-direction:column;gap:var(--gap,16px)}",
    ".wb-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}",
    ".wb-head h2{font-size:var(--fs-h2);margin:0}",
    ".wb-sub{font-size:var(--fs-xs);color:var(--muted);margin-top:2px}",
    ".wb-btn{background:var(--card);border:1px solid var(--line);color:var(--text);border-radius:8px;padding:7px 13px;font-size:var(--fs-sm);font-weight:600;cursor:pointer}",
    ".wb-btn:hover{border-color:var(--accent);color:var(--accent)}",
    ".wb-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:var(--gap,14px)}",
    ".wb-kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;cursor:pointer;text-align:left;font:inherit;color:inherit;transition:box-shadow .15s,transform .15s,border-color .15s}",
    ".wb-kpi:hover{box-shadow:0 4px 14px rgba(20,30,50,.10);transform:translateY(-1px);border-color:var(--accent)}",
    ".wb-kpi .n{font-size:clamp(22px,1.7vw,34px);font-weight:800;line-height:1.1;font-variant-numeric:tabular-nums}",
    ".wb-kpi .l{font-size:var(--fs-xs);color:var(--muted);margin-top:4px;font-weight:600}",
    ".wb-kpi.red .n{color:var(--red)}.wb-kpi.amber .n{color:var(--yellow)}.wb-kpi.violet .n{color:var(--violet)}.wb-kpi.accent .n{color:var(--accent)}.wb-kpi.gray .n{color:var(--muted)}",
    ".wb-grid{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:var(--gap,16px);align-items:start}",
    ".wb-grid.even{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}",
    ".wb-card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 18px;min-width:0}",
    ".wb-card h3{font-size:var(--fs-h3);margin:0 0 2px}",
    ".wb-card .hint{font-size:var(--fs-xs);color:var(--muted);margin-bottom:10px}",
    ".wb-list{display:flex;flex-direction:column;max-height:420px;overflow:auto}",
    ".wb-row{display:flex;gap:10px;align-items:flex-start;padding:9px 6px;border-top:1px solid var(--line-soft,var(--line));cursor:pointer;border-radius:6px}",
    ".wb-row:first-child{border-top:none}.wb-row:hover{background:var(--accent-soft)}",
    ".wb-row .m{font-weight:700;font-size:var(--fs-sm);word-break:break-all}",
    ".wb-row .s{font-size:var(--fs-xs);color:var(--muted)}",
    ".wb-row .main{flex:1;min-width:0}",
    ".wb-pill{display:inline-block;font-size:10px;font-weight:700;padding:1px 7px;border-radius:9px;margin:2px 4px 0 0;color:#fff;white-space:nowrap}",
    ".wb-pill.delayed{background:var(--red)}.wb-pill.working{background:#5b6472}.wb-pill.processing{background:#d99a00}.wb-pill.needeco{background:var(--violet-deep,#7c3aed)}",
    ".wb-late{font-weight:800;font-size:var(--fs-sm);white-space:nowrap;text-align:right}",
    ".wb-late.red{color:var(--red)}.wb-late.amber{color:var(--yellow)}",
    ".wb-late small{display:block;font-size:10px;font-weight:600;color:var(--muted)}",
    ".wb-feed .ev{font-size:var(--fs-xs);line-height:1.5}",
    ".wb-feed .old{color:var(--red);text-decoration:line-through}.wb-feed .new{color:var(--green);font-weight:700}",
    ".wb-feed .tag{display:inline-block;font-size:10px;padding:0 6px;border-radius:8px;background:var(--accent-soft);color:var(--accent);font-weight:700;margin-right:4px}",
    ".wb-empty{padding:22px 8px;text-align:center;color:var(--muted);font-size:var(--fs-sm)}",
    ".wb-tl{display:flex;align-items:flex-end;gap:8px;height:190px;padding-top:6px}",
    ".wb-tl .col{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;cursor:pointer}",
    ".wb-tl .bar{width:100%;max-width:46px;display:flex;flex-direction:column-reverse;border-radius:5px 5px 0 0;overflow:hidden;background:var(--line-soft,var(--line))}",
    ".wb-tl .seg.delayed{background:var(--red)}.wb-tl .seg.open{background:var(--yellow)}.wb-tl .seg.done{background:var(--green)}.wb-tl .seg.nodata{background:#a9b0bb}",
    ".wb-tl .v{font-size:10px;font-weight:700;margin-bottom:3px;font-variant-numeric:tabular-nums}",
    ".wb-tl .x{font-size:10px;color:var(--muted);margin-top:5px;white-space:nowrap}",
    ".wb-legend{display:flex;gap:12px;flex-wrap:wrap;font-size:var(--fs-xs);color:var(--muted);margin-top:8px}",
    ".wb-legend i{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:5px;vertical-align:middle}",
    ".wb-pic{display:flex;flex-direction:column;gap:7px}",
    ".wb-pic .r{display:grid;grid-template-columns:minmax(80px,1.1fr) 3fr auto;gap:10px;align-items:center;cursor:pointer;font-size:var(--fs-xs)}",
    ".wb-pic .r:hover .nm{color:var(--accent)}",
    ".wb-pic .nm{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".wb-pic .tr{display:flex;height:10px;border-radius:5px;overflow:hidden;background:var(--line-soft,var(--line))}",
    ".wb-pic .tr .d{background:var(--red)}.wb-pic .tr .o{background:var(--yellow)}",
    ".wb-pic .ct{font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}",
    ".wb-tbl{width:100%;border-collapse:collapse;font-size:var(--fs-sm)}",
    ".wb-tbl th{text-align:left;font-size:var(--fs-xs);color:var(--muted);font-weight:700;padding:6px 8px;border-bottom:1px solid var(--line)}",
    ".wb-tbl td{padding:7px 8px;border-bottom:1px solid var(--line-soft,var(--line));font-variant-numeric:tabular-nums}",
    ".wb-tbl tr.go{cursor:pointer}.wb-tbl tr.go:hover td{background:var(--accent-soft)}",
    ".wb-pb{display:inline-block;width:70px;height:7px;border-radius:4px;background:var(--line-soft,var(--line));vertical-align:middle;margin-right:6px;overflow:hidden}",
    ".wb-pb i{display:block;height:100%;background:var(--green)}",
    ".wb-health{display:flex;flex-direction:column;gap:2px}",
    ".wb-h{display:flex;align-items:center;gap:10px;padding:8px 6px;border-radius:7px;font-size:var(--fs-sm)}",
    ".wb-h.go{cursor:pointer}.wb-h.go:hover{background:var(--accent-soft)}",
    ".wb-h .dot{width:9px;height:9px;border-radius:50%;flex-shrink:0;background:var(--green)}",
    ".wb-h.warn .dot{background:var(--yellow)}.wb-h.bad .dot{background:var(--red)}",
    ".wb-h .t{flex:1;min-width:0}.wb-h .t small{display:block;color:var(--muted);font-size:var(--fs-xs)}",
    ".wb-h b{font-variant-numeric:tabular-nums}",
    ".wb-chips{display:flex;gap:7px;flex-wrap:wrap;align-items:center;padding:0 0 10px}",
    ".wb-chip{border:1px solid var(--line);background:var(--card);color:var(--text);border-radius:16px;padding:4px 11px;font-size:var(--fs-xs);font-weight:600;cursor:pointer;font-family:inherit}",
    ".wb-chip:hover{border-color:var(--accent);color:var(--accent)}",
    ".wb-chip.on{background:var(--accent);border-color:var(--accent);color:#fff}",
    ".wb-chip b{font-variant-numeric:tabular-nums;margin-left:5px;opacity:.85}",
    ".wb-chips select{border:1px solid var(--line);background:var(--card);color:var(--text);border-radius:16px;padding:4px 10px;font-size:var(--fs-xs);font-weight:600;font-family:inherit;cursor:pointer}",
    ".wb-chips select.on{border-color:var(--accent);color:var(--accent)}",
    ".wb-new{display:inline-block;font-size:9px;font-weight:800;letter-spacing:.04em;padding:0 5px;border-radius:7px;background:var(--accent);color:#fff;margin-left:6px;vertical-align:middle}",
    "td.wb-pic{font-size:var(--fs-xs);color:var(--muted);max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".wb-detail{margin-top:14px;border-top:1px solid var(--line);padding-top:10px;font-size:var(--fs-xs)}",
    ".wb-detail h4{font-size:var(--fs-sm);margin:0 0 6px}",
    ".wb-detail .kv{color:var(--muted);margin-bottom:6px}.wb-detail .kv b{color:var(--text)}",
    ".wb-detail .wo{padding:5px 0;border-top:1px solid var(--line-soft,var(--line))}",
    ".wb-detail .wo:first-of-type{border-top:none}",
    ".wb-detail .old{color:var(--red);text-decoration:line-through}.wb-detail .new{color:var(--green);font-weight:700}",
    ".wb-detail .none{color:var(--muted);font-style:italic}",
    "@media(max-width:1200px){.wb-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.wb-grid,.wb-grid.even{grid-template-columns:minmax(0,1fr)}}",
    "@media(max-width:640px){.wb-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}"
  ].join("\n");

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function num(n) { return Number(n || 0).toLocaleString("en-US"); }

  var style = document.createElement("style"); style.textContent = STYLE; document.head.appendChild(style);

  var DATA = null, loading = null, lastLoad = 0, YEAR = "";
  function load(force) {
    if (!force && DATA && Date.now() - lastLoad < 20000) return Promise.resolve(DATA);
    if (loading) return loading;
    loading = fetch("api/workboard" + (YEAR ? "?year=" + encodeURIComponent(YEAR) : "")).then(function (r) { return r.json(); }).then(function (d) {
      loading = null;
      if (d && d.ok) { DATA = d; lastLoad = Date.now(); }
      return d;
    }).catch(function (e) { loading = null; return { ok: false, error: e.message }; });
    return loading;
  }

  // ------------------------------------------------------------ navigation
  function goDrawing(o) {
    o = o || {};
    try {
      var f = state.colFilters;
      f.fMarket = o.market || ""; f.fBox = ""; f.fLabel = ""; f.fQsg = ""; f.fHideEmptyDate = "";
      f.fQuick = o.quick || ""; f.fPic = o.pic || ""; f.fModelSuffix = o.model || ""; f.fYear = YEAR || "";
      f.fDateFrom = o.from || ""; f.fDateTo = o.to || ""; f.fDates = ""; f.fDelayed = ""; f.fBuyer = "";
      state.q = ""; state.page = 1;
      var si = $("#search"); if (si) si.value = "";
    } catch (e) { /* app.js not ready */ }
    var nav = $('.nav-item[data-page="drawing"]'); if (nav) nav.click();
    var p = window.loadDashboard ? window.loadDashboard() : null;
    if (o.model) Promise.resolve(p).then(function () { if (window.loadModel) window.loadModel(encodeURIComponent(o.model)); });
  }

  // ------------------------------------------------------------- overview
  function daysText(d) { return d == null ? "" : (d < 0 ? (-d) + "d late" : (d === 0 ? "today" : "in " + d + "d")); }
  function kpiTile(cls, n, label, quick) {
    return '<button class="wb-kpi ' + cls + '" data-quick="' + quick + '"><div class="n">' + num(n) + '</div><div class="l">' + label + "</div></button>";
  }
  function yearSelect(d) {
    var ys = d.years || [];
    if (!ys.length && !YEAR) return "";
    return '<select id="wbYear" class="wb-btn" title="Year Model (from Settings &gt; Heros)"><option value="">All years</option>' + ys.map(function (y) { return '<option value="' + esc(y) + '"' + (y === YEAR ? " selected" : "") + ">" + (y === "-" ? "No year" : esc(y)) + "</option>"; }).join("") + "</select>";
  }
  function renderOverview(d) {
    var root = $("#wbRoot"); if (!root) return;
    if (!d || !d.ok) { root.innerHTML = '<div class="wb-card"><div class="wb-empty">Could not load the overview' + (d && d.error ? ": " + esc(d.error) : "") + '. <button class="wb-btn" id="wbRetry">Retry</button></div></div>'; var rb = $("#wbRetry"); if (rb) rb.onclick = refresh; return; }
    var k = d.kpi, h = [];
    h.push('<div class="wb-wrap">');
    h.push('<div class="wb-head"><div><h2>Overview</h2><div class="wb-sub">' + num(k.total) + " models in the table &middot; today " + esc(d.today) + " (WIB) &middot; data updated " + (d.updatedAt ? esc(new Date(d.updatedAt).toLocaleString("id-ID")) : "-") + '</div></div><div style="display:flex;gap:8px;align-items:center">' + yearSelect(d) + '<button class="wb-btn" id="wbRefresh">&#8635; Refresh</button></div></div>');
    h.push('<div class="wb-kpis">' +
      kpiTile("red", k.delayed, "Delayed models", "delayed") +
      kpiTile("amber", k.due7, "Due in 7 days", "due7") +
      kpiTile("violet", k.eco, "Need ECO", "eco") +
      kpiTile("accent", k.changed, "Changed / new (24h)", "changed") +
      kpiTile("gray", k.noDate, "No production date", "nodate") +
      kpiTile("gray", k.noNpdm, "No NPDM data", "nonpdm") + "</div>");

    // action list + recent changes
    h.push('<div class="wb-grid">');
    h.push('<section class="wb-card"><h3>Needs action</h3><div class="hint">Delayed first (most late on top), then due within 7 days. ' + (d.actionTotal > d.actions.length ? "Showing " + d.actions.length + " of " + num(d.actionTotal) + ". " : "") + "Click a model to open it.</div>");
    if (!d.actions.length) h.push('<div class="wb-empty">Nothing is delayed or due this week.</div>');
    else {
      h.push('<div class="wb-list">');
      d.actions.forEach(function (a) {
        var pills = a.items.map(function (it) { return '<span class="wb-pill ' + esc(it.status) + '" title="PIC: ' + esc(it.pic) + '">' + esc(it.part) + " &middot; " + esc(it.pic) + "</span>"; }).join("");
        var right = a.urgency === "delayed" ? '<div class="wb-late red">' + a.late + 'd<small>late</small></div>' : '<div class="wb-late amber">' + (a.nextDue == null ? "-" : a.nextDue + "d") + '<small>left</small></div>';
        h.push('<div class="wb-row" data-model="' + esc(a.model) + '"><div class="main"><div class="m">' + esc(a.model) + '</div><div class="s">' + esc(a.market || "-") + " &middot; production " + esc(a.date || "-") + "</div><div>" + pills + "</div></div>" + right + "</div>");
      });
      h.push("</div>");
    }
    h.push("</section>");

    h.push('<section class="wb-card wb-feed"><h3>Recent changes</h3><div class="hint">W/O and plan changes from the last 7 days.</div>');
    if (!d.recent.length) h.push('<div class="wb-empty">No changes recorded yet. Changes appear after the next Data Sync detects a difference.</div>');
    else {
      h.push('<div class="wb-list">');
      d.recent.forEach(function (c) {
        var what = c.kind === "added"
          ? '<span class="tag">NEW</span> ' + (c.wo ? "W/O <b>" + esc(c.wo) + "</b> added" : "model added")
          : '<span class="tag">CHANGED</span> ' + (c.wo ? "W/O <b>" + esc(c.wo) + "</b> &middot; " : "") + esc(c.field) + ": " + (c.oldValue ? '<span class="old">' + esc(c.oldValue) + "</span> &rarr; " : "") + '<span class="new">' + esc(c.newValue) + "</span>";
        h.push('<div class="wb-row" data-model="' + esc(c.model) + '"><div class="main"><div class="m">' + esc(c.model) + '</div><div class="ev">' + what + '</div><div class="s">' + esc(c.atText) + " WIB &middot; " + esc(c.source) + " " + esc(c.site || "") + "</div></div></div>");
      });
      h.push("</div>");
    }
    h.push("</section></div>");

    // timeline + pic
    var maxW = 1; d.timeline.forEach(function (w) { if (w.models > maxW) maxW = w.models; });
    h.push('<div class="wb-grid even"><section class="wb-card"><h3>Production timeline</h3><div class="hint">Models per week by production date, coloured by readiness. Click a bar to filter the table.</div><div class="wb-tl">');
    d.timeline.forEach(function (w) {
      var hgt = Math.round(w.models / maxW * 150);
      function seg(cls, v) { return v ? '<div class="seg ' + cls + '" style="height:' + Math.max(2, Math.round(v / Math.max(1, w.models) * hgt)) + 'px" title="' + cls + ": " + v + '"></div>' : ""; }
      h.push('<div class="col" data-from="' + esc(w.start) + '" data-key="' + esc(w.key) + '"><div class="v">' + (w.models || "") + '</div><div class="bar" style="height:' + Math.max(w.models ? 4 : 0, hgt) + 'px">' + seg("done", w.done) + seg("open", w.open) + seg("delayed", w.delayed) + seg("nodata", w.nodata) + '</div><div class="x">' + esc(w.label) + "</div></div>");
    });
    h.push('</div><div class="wb-legend"><span><i style="background:var(--red)"></i>Delayed</span><span><i style="background:var(--yellow)"></i>Open (working / processing / ECO)</span><span><i style="background:var(--green)"></i>All released</span><span><i style="background:#a9b0bb"></i>No NPDM data</span></div></section>');

    var maxP = 1; d.pic.forEach(function (p) { if (p.delayed + p.open > maxP) maxP = p.delayed + p.open; });
    h.push('<section class="wb-card"><h3>Workload per PIC</h3><div class="hint">Parts not released yet (red = delayed, amber = still open). Click a name to filter.</div>');
    if (!d.pic.length) h.push('<div class="wb-empty">Every part is released.</div>');
    else {
      h.push('<div class="wb-pic">');
      d.pic.forEach(function (p) {
        h.push('<div class="r" data-pic="' + esc(p.name) + '"><div class="nm" title="' + esc(p.name) + '">' + esc(p.name) + '</div><div class="tr"><div class="d" style="width:' + (p.delayed / maxP * 100) + '%"></div><div class="o" style="width:' + (p.open / maxP * 100) + '%"></div></div><div class="ct">' + p.delayed + " / " + p.open + "</div></div>");
      });
      h.push("</div>");
    }
    h.push("</section></div>");

    // markets + health
    h.push('<div class="wb-grid"><section class="wb-card"><h3>Status per market</h3><div class="hint">Share of parts released, per market. Click a row to filter the table.</div><table class="wb-tbl"><thead><tr><th>Market</th><th>Models</th><th>Delayed</th><th>Open</th><th>Released parts</th></tr></thead><tbody>');
    d.markets.forEach(function (m) {
      h.push('<tr class="go" data-market="' + esc(m.market) + '"><td><b>' + esc(m.market) + "</b></td><td>" + num(m.models) + '</td><td style="color:' + (m.delayed ? "var(--red)" : "inherit") + '">' + num(m.delayed) + "</td><td>" + num(m.open) + '</td><td><span class="wb-pb"><i style="width:' + m.pct + '%"></i></span>' + m.pct + "%</td></tr>");
    });
    h.push("</tbody></table></section>");

    var hl = d.health;
    function hrow(level, text, sub, n, quick) {
      return '<div class="wb-h ' + level + (quick ? " go" : "") + '"' + (quick ? ' data-quick="' + quick + '"' : "") + '><span class="dot"></span><span class="t">' + text + "<small>" + sub + "</small></span><b>" + n + "</b></div>";
    }
    h.push('<section class="wb-card"><h3>Data health</h3><div class="hint">Things that make the table incomplete or misleading.</div><div class="wb-health">' +
      hrow(hl.noDate ? "warn" : "ok", "Models without production date", "Cannot be checked for delay", num(hl.noDate), hl.noDate ? "nodate" : "") +
      hrow(hl.noNpdm ? "warn" : "ok", "Models without NPDM data", "Run Data Sync / Sync NPDM", num(hl.noNpdm), hl.noNpdm ? "nonpdm" : "") +
      hrow(hl.unknownTypeCount ? "bad" : "ok", "Model types not registered", hl.unknownTypeCount ? "Hidden from the table until classified (PIC &rarr; Box): " + esc(hl.unknownTypes.join(", ")) : "All types are classified", num(hl.unknownTypeCount), "") +
      hrow(hl.noBoxPic ? "warn" : "ok", "Models without Box PIC", "Assign it in PIC &rarr; Box", num(hl.noBoxPic), "") +
      hrow(hl.noYear ? "warn" : "ok", "Models without Year Model", "Pull HEROS data in Settings &rarr; Heros", num(hl.noYear), "") +
      hrow(hl.revNotRelease ? "warn" : "ok", "Released by revision only", "Revision &gt; 1.0 but NPDM state is not &quot;Release&quot;", num(hl.revNotRelease), "") +
      hrow("ok", "Hidden models (B2B / not classified)", "Not shown in table, KPI or export", num(hl.hiddenModels), "") +
      "</div></section></div></div>");

    root.innerHTML = h.join("");
    wireOverview(root);
  }
  function wireOverview(root) {
    var rf = $("#wbRefresh"); if (rf) rf.onclick = refresh;
    var ys = $("#wbYear"); if (ys) ys.onchange = function () { YEAR = ys.value; DATA = null; refresh(); };
    $$(".wb-kpi,.wb-h.go", root).forEach(function (b) { b.onclick = function () { goDrawing({ quick: b.getAttribute("data-quick") }); }; });
    $$(".wb-row", root).forEach(function (r) { r.onclick = function () { goDrawing({ model: r.getAttribute("data-model") }); }; });
    $$(".wb-pic .r", root).forEach(function (r) { r.onclick = function () { goDrawing({ pic: r.getAttribute("data-pic") }); }; });
    $$(".wb-tl .col", root).forEach(function (c) {
      c.onclick = function () {
        var from = c.getAttribute("data-from"), to = "";
        if (from) { var d = new Date(from + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 6); to = d.toISOString().slice(0, 10); }
        else if (DATA && DATA.timeline[1] && DATA.timeline[1].start) { var e = new Date(DATA.timeline[1].start + "T00:00:00Z"); e.setUTCDate(e.getUTCDate() - 1); to = e.toISOString().slice(0, 10); }
        goDrawing({ from: from, to: to });
      };
    });
    $$("tr.go[data-market]", root).forEach(function (t) { t.onclick = function () { goDrawing({ market: t.getAttribute("data-market") }); }; });
  }
  function refresh() {
    var root = $("#wbRoot"); if (root && !DATA) root.innerHTML = '<div class="wb-card"><div class="wb-empty">Loading overview&hellip;</div></div>';
    return load(true).then(function (d) { renderOverview(d); syncChips(); });
  }

  // ------------------------------------------------------- quick filter bar
  var QUICK = [
    ["", "All", null], ["delayed", "Delayed", "delayed"], ["due7", "Due ≤ 7d", "due7"], ["eco", "Need ECO", "eco"],
    ["changed", "Changed 24h", "changed"], ["nodate", "No date", "noDate"], ["nonpdm", "No NPDM", "noNpdm"]
  ];
  function buildChips() {
    if ($("#wbChips")) return;
    var head = $(".table-card .table-head"); if (!head) return;
    var bar = document.createElement("div"); bar.id = "wbChips"; bar.className = "wb-chips";
    head.parentNode.insertBefore(bar, head.nextSibling);
    bar.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest(".wb-chip") : null; if (!b) return;
      try { state.colFilters.fQuick = b.getAttribute("data-q") || ""; state.page = 1; } catch (x) { }
      if (window.loadDashboard) window.loadDashboard();
    });
    bar.addEventListener("change", function (e) {
      if (e.target.id !== "wbPicSel") return;
      try { state.colFilters.fPic = e.target.value || ""; state.page = 1; } catch (x) { }
      if (window.loadDashboard) window.loadDashboard();
    });
    renderChips();
  }
  function renderChips() {
    var bar = $("#wbChips"); if (!bar) return;
    var cur = "", curPic = "";
    try { cur = state.colFilters.fQuick || ""; curPic = state.colFilters.fPic || ""; } catch (e) { }
    var k = DATA && DATA.kpi && !YEAR ? DATA.kpi : null;
    var html = QUICK.map(function (q) {
      var cnt = k && q[2] ? "<b>" + num(k[q[2]]) + "</b>" : "";
      return '<button type="button" class="wb-chip' + (cur === q[0] ? " on" : "") + '" data-q="' + q[0] + '">' + q[1] + cnt + "</button>";
    }).join("");
    var names = DATA && DATA.picNames ? DATA.picNames : [];
    if (curPic && names.indexOf(curPic) < 0) names = names.concat([curPic]);
    html += '<select id="wbPicSel" class="' + (curPic ? "on" : "") + '" title="Filter by PIC (only parts not released yet)"><option value="">All PIC</option>' +
      names.map(function (n) { return '<option value="' + esc(n) + '"' + (n === curPic ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("") + "</select>";
    if (bar.getAttribute("data-sig") !== html) { bar.innerHTML = html; bar.setAttribute("data-sig", html); }
  }
  function syncChips() { buildChips(); renderChips(); }

  // wrap loadDashboard so the chips follow the filter state (also after the "Clear" button)
  function wrapLoaders() {
    var ld = window.loadDashboard;
    if (typeof ld === "function" && !ld.__wb) {
      var w = function () { var p = ld.apply(this, arguments); Promise.resolve(p).then(function () { renderChips(); }); return p; };
      w.__wb = true; window.loadDashboard = w;
    }
    var lm = window.loadModel;
    if (typeof lm === "function" && !lm.__wb) {
      var w2 = function (enc) { var p = lm.apply(this, arguments); Promise.resolve(p).then(function () { addDetail(enc); }); return p; };
      w2.__wb = true; window.loadModel = w2;
    }
  }

  // -------------------------------------------------- detail panel add-on
  function addDetail(enc) {
    if (window.__nprmsDetailV14) return;   // v14: detail-ui.js draws the right panel now
    var box = $("#partContent"); if (!box || $(".part-notfound", box)) return;
    var old = $(".wb-detail", box); if (old) old.remove();
    var holder = document.createElement("div"); holder.className = "wb-detail";
    holder.innerHTML = '<h4>Plan &amp; history</h4><div class="none">Loading&hellip;</div>';
    box.appendChild(holder);
    fetch("api/history/" + enc).then(function (r) { return r.json(); }).then(function (d) {
      if (!holder.parentNode) return;
      if (!d || !d.ok || !d.known) { holder.innerHTML = '<h4>Plan &amp; history</h4><div class="none">No W/O data yet for this model.</div>'; return; }
      var cur = d.workOrders.filter(function (w) { return w.current; });
      var h = ['<h4>Plan &amp; history</h4><div class="kv">First added: <b>' + esc(d.addedText || "-") + "</b>" + (d.initial ? " (initial load)" : "") + " &middot; W/O active: <b>" + cur.length + "</b></div>"];
      cur.slice(0, 6).forEach(function (w) {
        h.push('<div class="wo"><b>' + esc(w.wo || "(no W/O)") + "</b> <span style=\"color:var(--muted)\">" + esc(w.source) + " " + esc(w.site || "") + "</span><br>" +
          esc(w.start || "-") + " &rarr; " + esc(w.end || "-") + (w.qty ? " &middot; qty " + esc(w.qty) : "") + (w.line ? " &middot; " + esc(w.line) : "") + "</div>");
      });
      if (cur.length > 6) h.push('<div class="none">+' + (cur.length - 6) + " more W/O</div>");
      var ch = (d.changes || []).slice(0, 5);
      h.push('<h4 style="margin-top:10px">Last changes</h4>');
      if (!ch.length) h.push('<div class="none">No changes since the first load.</div>');
      ch.forEach(function (c) {
        h.push('<div class="wo"><span style="color:var(--muted)">' + esc(c.atText) + "</span><br>" +
          (c.kind === "added" ? "Added " + esc(c.wo || "model") : (c.wo ? esc(c.wo) + " &middot; " : "") + esc(c.field) + ": " + (c.oldValue ? '<span class="old">' + esc(c.oldValue) + "</span> &rarr; " : "") + '<span class="new">' + esc(c.newValue) + "</span>") + "</div>");
      });
      holder.innerHTML = h.join("");
    }).catch(function () { if (holder.parentNode) holder.innerHTML = '<h4>Plan &amp; history</h4><div class="none">History unavailable.</div>'; });
  }

  // --------------------------------------------------------------- start
  function init() {
    wrapLoaders();
    buildChips();
    refresh();
    document.addEventListener("prms:page-changed", function (e) {
      var p = e && e.detail && e.detail.page;
      if (p === "work") load(false).then(renderOverview);
      if (p === "drawing") { load(false).then(function () { syncChips(); }); }
    });
    setInterval(function () {
      var pg = $("#page-work"); if (pg && pg.classList.contains("active") && !document.hidden) refresh();
    }, 60000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(init, 0); });
  else setTimeout(init, 0);
})();

