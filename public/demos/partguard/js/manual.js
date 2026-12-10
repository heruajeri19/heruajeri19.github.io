/* G-MATE "Add Manual": register models that are NOT in the Daily Missing Item List.
   One row by form, or many rows by pasting straight from Excel. Always preview first. */
(function () {
  "use strict";
  var G = window.GM, S = G.S, P = G.PAGES, ACT = G.ACT, api = G.api, esc = G.esc, pill = G.pill, table = G.table, toast = G.toast, setHtml = G.setHtml, val = G.val;

  var M = { tab: "bulk", text: "", input: null, preview: null, busy: false, names: null };
  var EXAMPLE = "Model\tGV Item Name\tValue\tPart No\nOLED65G6PSA.AKRDLCX\tSales Model Name_RC\t\t\n55QNED80B6B\tSales Model Name_RC\t\t";

  P.manual = {
    title: "Add Manual",
    render: function () {
      draw();
      if (!M.names) api("GET", "api/catalog").then(function (r) { if (r.ok) { M.names = r.items; var dl = document.getElementById("mItems"); if (dl) dl.innerHTML = optList(); } });
    },
  };

  function optList() { return (M.names || []).map(function (c) { return '<option value="' + esc(c.item_name) + '">ID ' + esc(c.item_id) + "</option>"; }).join(""); }

  function tabsHtml() {
    return '<div class="tabs"><span class="tab' + (M.tab === "bulk" ? " active" : "") + '" data-act="mtab" data-v="bulk">Bulk paste (from Excel)</span>' +
      '<span class="tab' + (M.tab === "single" ? " active" : "") + '" data-act="mtab" data-v="single">Single row</span></div>';
  }
  function bulkForm() {
    return '<div class="card"><h3>Paste rows from Excel</h3>' +
      '<p class="muted">Select the cells in Excel, copy (Ctrl+C) and paste here. Columns, in this order: <b>Model</b> (or Model.Suffix) · <b>GV Item Name</b> · <b>Value</b> (optional, otherwise the rule is used) · <b>Part No</b> (optional). ' +
      'If the first row has headers (Model, GV Item Name, Value, Part No, GV Item ID) the columns can be in any order. A GV Item ID column can be used instead of the name.</p>' +
      '<div class="field"><textarea class="paste" id="f_mtext" placeholder="Model&#9;GV Item Name&#9;Value&#9;Part No">' + esc(M.text) + "</textarea></div>" +
      '<div class="flex"><button class="btn primary" data-act="mpreview">Preview</button><button class="btn" data-act="mexample">Insert example</button><button class="btn" data-act="mclear">Clear</button><span class="spacer"></span><button class="btn outline" data-act="mload" title="Ask GMES for the list of GV items (needed to turn item names into IDs)">Load GV item list from GMES</button></div></div>';
  }
  function singleForm() {
    return '<div class="card"><h3>Add one row</h3><div class="row3">' +
      '<div class="field"><label>Model or Model.Suffix</label><input id="f_mmodel" placeholder="e.g. OLED65G6PSA.AKRDLCX"></div>' +
      '<div class="field"><label>GV Item Name</label><input id="f_mitem" list="mItems" placeholder="start typing…"><datalist id="mItems">' + optList() + "</datalist></div>" +
      '<div class="field"><label>GV Item ID (optional)</label><input id="f_mitemid" placeholder="e.g. 80136997"></div></div>' +
      '<div class="row2"><div class="field"><label>Value (optional, otherwise the rule is used)</label><input id="f_mvalue"></div>' +
      '<div class="field"><label>Part number (optional)</label><input id="f_mpart"></div></div>' +
      '<button class="btn primary" data-act="mpreview">Preview</button></div>';
  }
  function draw() {
    setHtml("view", tabsHtml() + (M.tab === "bulk" ? bulkForm() : singleForm()) + '<div id="mPreview"></div>');
    drawPreview();
  }

  function drawPreview() {
    var p = M.preview;
    if (!p) { setHtml("mPreview", ""); return; }
    var s = p.summary, ok = s.new + s.update;
    var banner = "";
    if (p.itemList && p.itemList.used && p.itemList.ok === false) banner = '<div class="banner warn"><span>Could not load the GV item list from GMES (' + esc(p.itemList.message) + "). Names that are not in the local catalog cannot be resolved: add a <b>GV Item ID</b> column instead, or use items that already appeared in a Sync.</span></div>";
    if (p.hasSession === false) banner += '<div class="banner warn"><span>No GMES session was received, so only items already in the local catalog can be resolved.</span></div>';
    if (p.truncated) banner += '<div class="banner warn"><span>Only the first 1000 rows were read.</span></div>';
    var rows = p.rows.map(function (r) {
      return "<tr><td>" + r.line + '</td><td class="mono">' + esc(r.model_suffix) + "</td><td" + (r.item_id ? ' title="Item ID ' + esc(r.item_id) + '"' : "") + ">" + esc(r.item_name) + '</td><td class="mono">' + (r.part_no ? esc(r.part_no) : '<span class="muted">—</span>') + "</td><td>" + (r.value ? esc(r.value) : '<span class="muted">rule</span>') + "</td><td>" + pill(r.status, { new: "New", update: "Update", error: "Error", duplicate: "Duplicate" }[r.status] || r.status) + ' <span class="muted">' + esc(r.message) + "</span></td></tr>";
    }).join("");
    setHtml("mPreview", '<div class="card"><h3>Preview</h3>' + banner +
      "<p>" + pill("new", s.new + " new") + " " + pill("update", s.update + " update") + " " + pill("error", s.error + " error") + " " + pill("duplicate", s.duplicate + " duplicate") + ' <span class="muted"> Rows with errors or duplicates are skipped.</span></p>' +
      table(["Line", "Model.Suffix", "GV Item", "P/N", "Value", "Result"], rows) +
      '<div class="foot" style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn primary" data-act="madd"' + (ok ? "" : " disabled") + ">Add " + ok + " row(s) to the dashboard</button></div></div>");
  }

  ACT.mtab = function (el) { if (M.tab === "bulk") M.text = val("f_mtext"); M.tab = el.getAttribute("data-v"); M.preview = null; draw(); };
  ACT.mexample = function () { M.text = EXAMPLE; var t = document.getElementById("f_mtext"); if (t) t.value = EXAMPLE; };
  ACT.mclear = function () { M.text = ""; M.preview = null; draw(); };
  ACT.mpreview = function () {
    var body;
    if (M.tab === "bulk") { M.text = val("f_mtext"); if (!M.text.trim()) return toast("Paste some rows first", true); body = { text: M.text }; }
    else body = { rows: [{ model: val("f_mmodel"), item_name: val("f_mitem"), item_id: val("f_mitemid"), part_no: val("f_mpart"), value: val("f_mvalue") }] };
    M.input = body; setHtml("mPreview", G.loading("Checking items in GMES…"));
    api("POST", "api/manual/preview", body).then(function (r) {
      if (!r.ok) { M.preview = null; setHtml("mPreview", G.errorCard(r)); return; }
      M.preview = r; drawPreview();
    });
  };
  ACT.madd = function () {
    if (!M.input) return;
    api("POST", "api/manual/add", M.input).then(function (r) {
      if (!r.ok) return toast(G.errMsg(r), true);
      toast(r.added + " added, " + r.updated + " updated" + (r.skipped ? ", " + r.skipped + " skipped" : ""));
      M.preview = null; M.input = null; M.text = "";
      G.go("dashboard");
      if (r.jobId) G.startPolling();
    });
  };
  ACT.mload = function () {
    toast("Asking GMES for the GV item list…");
    api("POST", "api/manual/load-items").then(function (r) {
      if (r.ok) toast("GV item list loaded: " + r.count + " items");
      else toast("GMES did not return a usable item list: " + G.errMsg(r), true);
    });
  };
})();

