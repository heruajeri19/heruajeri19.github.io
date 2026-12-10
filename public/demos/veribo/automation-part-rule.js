// public/automation-part-rule.js  -  Rule > Automation > "Parts Exclusion".
// Loaded AFTER automation-rule.js. That file builds the panel with two pills (Models Exclusion / Parts Exclusion) and leaves an empty
// <div id="anPartsSec"> for this one; this file fills it the first time the Parts Exclusion pill is opened.
//
// Same look as the Master rule tables: Part No, Part Desc, Part Desc Exc, Parent, Parent Desc, Level, Model, Model Exc, Suffix,
// Suffix Exc, Remark (then Edited By, Edited At, Actions). A filter icon in every header, click a header name to sort.
// Search, Show inactive, Edit, Duplicate, Deactivate / Reactivate, Delete (admin, deactivated rules only),
// double-click a row for its change history.
(function () {
  "use strict";
  if (window.AutoPX) return;
  const $ = (s, r) => (r || document).querySelector(s);
  const h = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const dash = (s) => (String(s == null ? "" : s).trim() ? h(s) : "&ndash;");
  const toast = (m, ok) => { try { showToast(m, ok); } catch (_) { alert(m); } };
  const sso = () => { try { return currentUserSso(); } catch (_) { return ""; } };
  const isAdmin = () => { try { return !!isAdminUser(); } catch (_) { return false; } };
  const icon = (get, fallback) => { try { const v = get(); return typeof v === "string" && v ? v : fallback; } catch (_) { return fallback; } };
  const API_URL = "/api/automation-part-rule";
  const FUNNEL = '<svg viewBox="0 0 24 24"><path d="M3 5h18l-7 8v6l-4-2v-4z"/></svg>';
  // [key, input id, header, placeholder]
  const COLUMNS = [
    ["part_no", "apPartNo", "Part No", "MEZ68067206 or MEZ*"],
    ["part_desc", "apPartDesc", "Part Desc", "*LABEL*"],
    ["part_desc_exception", "apPartDescExc", "Part Desc Exc", "(opt)"],
    ["parent_part_no", "apParent", "Parent", "AAA*"],
    ["parent_desc", "apParentDesc", "Parent Desc", "(opt)"],
    ["level", "apLevel", "Level", "2 or 1/2"],
    ["model_name", "apModel", "Model", "(opt)"],
    ["model_name_exception", "apModelExc", "Model Exc", "(opt)"],
    ["suffix", "apSuffix", "Suffix", "(opt)"],
    ["suffix_exception", "apSuffixExc", "Suffix Exc", "(opt)"],
    ["remark", "apRemark", "Remark", "Why it is not shown in Automation"]
  ];
  const SEARCH_KEYS = COLUMNS.map((c) => c[0]).concat(["added_by", "edited_by"]);
  const LABEL = {}; COLUMNS.forEach((c) => { LABEL[c[0]] = c[2]; });
  const FIELD_COUNT = COLUMNS.length;

  let ROWS = [], showInactive = false, editId = null, built = false;
  const FILT = {};                                   // column -> Set of the values that are ticked (empty / missing = no filter)
  let SORT = { col: "", dir: 1 };

  function mount() {
    if (built) return true;
    const sec = $("#anPartsSec"); if (!sec) return false;
    sec.innerHTML =
      '<div class="rule-card" id="apCard">' +
        '<div class="rule-card-head"><h3 id="apFormTitle">Add a Parts Exclusion rule</h3>' +
          '<div class="rule-card-actions"><button type="button" class="btn-light" id="apCancelBtn" hidden="hidden">Cancel</button><button type="button" class="btn-dark" id="apAddBtn">+ Add Rule</button></div></div>' +
        '<div class="rule-row">' +
          COLUMNS.map((c) => '<div class="rule-field' + (c[0] === "remark" ? " wide" : "") + '"><label>' + h(c[2]) + (c[0] === "remark" ? '<span class="req">*</span>' : "") +
            '</label><input id="' + c[1] + '" placeholder="' + h(c[3]) + '" autocomplete="off" /></div>').join("") +
        '</div>' +
        '<div class="an-hint">A part that matches a rule is <b>left out of the Automation table</b> (both the NPDM side and the PRISM side) and is never counted as an issue. ' +
          'Fill in Part No, Part Desc, Parent or Parent Desc; every filled field must match. <code>*</code> and <code>_</code> are wildcards, <code>/</code> means OR, ' +
          'and a value without a wildcard means &quot;contains&quot;, so type the full part number. Level is <code>1</code>, <code>2</code> or <code>1/2</code>. ' +
          'Model is the part before the dot of the model suffix, Suffix the part after it. Parent Desc is only known on the NPDM side. Deactivate a rule to show the part again.</div>' +
      '</div>' +
      '<div class="rule-list">' +
        '<div class="panel-head"><h3>All Parts Exclusion Rules <span class="filter-tag" id="apCountTag">0</span></h3><button type="button" class="show-inactive-toggle" id="apShowInactiveBtn">Show inactive</button></div>' +
        '<div class="panel-search" style="margin-bottom:10px;"><span class="search-icon"><svg class="svg-ic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg></span>' +
          '<input type="text" id="apSearch" placeholder="Search... (* and _ wildcards supported)" style="flex:1;border:1px solid #e3e5ea;border-radius:8px;padding:8px 12px;font-size:12.5px;outline:none;" /></div>' +
        '<div class="rule-scroll" style="overflow-x:auto;"><table class="rule-table ap-table" id="apTable"><thead><tr id="apHead"></tr></thead><tbody id="apBody"></tbody></table></div>' +
      '</div>';
    built = true;
    $("#apAddBtn").addEventListener("click", save);
    $("#apCancelBtn").addEventListener("click", clearForm);
    $("#apShowInactiveBtn").addEventListener("click", () => { showInactive = !showInactive; $("#apShowInactiveBtn").textContent = showInactive ? "Hide inactive" : "Show inactive"; render(); });
    $("#apSearch").addEventListener("input", render);
    COLUMNS.forEach((c) => $("#" + c[1]).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }));
    $("#apHead").addEventListener("click", onHeadClick);
    $("#apBody").addEventListener("click", onBodyClick);
    $("#apBody").addEventListener("dblclick", onBodyDblClick);
    return true;
  }

  async function load() {
    if (!mount()) return;
    let res = null;
    try { res = await api("GET", API_URL); } catch (_) { res = null; }
    ROWS = (res && Array.isArray(res.rows)) ? res.rows : [];
    if (res && res.error) toast(res.error, false);
    render();
  }

  // ---------------------------------------------------------------- filters, sort, search
  const cellOf = (r, col) => String(r[col] == null ? "" : r[col]).trim();
  const passesFilters = (r) => Object.keys(FILT).every((col) => !FILT[col] || !FILT[col].size || FILT[col].has(cellOf(r, col) || "(blank)"));
  function baseRows() { return showInactive ? ROWS.slice() : ROWS.filter((r) => r.active !== false); }
  function visibleRows() {
    let list = baseRows().filter(passesFilters);
    const term = (($("#apSearch") || {}).value || "").trim();
    if (term) {
      if (/[*_]/.test(term)) {
        const re = new RegExp("^" + term.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/_/g, ".") + "$", "i");
        list = list.filter((r) => SEARCH_KEYS.some((k) => re.test(String(r[k] || ""))));
      } else {
        const t = term.toLowerCase();
        list = list.filter((r) => SEARCH_KEYS.map((k) => r[k] || "").join(" ").toLowerCase().includes(t));
      }
    }
    const col = SORT.col;
    list.sort((a, b) => {
      if (col) {
        const c = cellOf(a, col).localeCompare(cellOf(b, col), undefined, { numeric: true, sensitivity: "base" });
        if (c) return c * SORT.dir;
      }
      return (Number(a.id) || 0) - (Number(b.id) || 0);
    });
    return list;
  }
  function renderHead() {
    const head = $("#apHead"); if (!head) return;
    head.innerHTML = COLUMNS.map((c) => {
      const col = c[0], on = FILT[col] && FILT[col].size ? " active" : "";
      const arrow = SORT.col === col ? (SORT.dir > 0 ? " \u2191" : " \u2193") : "";
      return '<th><span class="pm-th-in"><span class="ap-sort" data-apsort="' + col + '" title="Click to sort">' + h(c[2] + arrow) + "</span>" +
        '<span class="pm-th-ic' + on + '" data-apfic="' + col + '" title="Filter">' + FUNNEL + "</span></span></th>";
    }).join("") + "<th>Edited By</th><th>Edited At</th><th>Actions</th>";
  }
  function onHeadClick(e) {
    const t = e.target; if (!t || !t.closest) return;
    const f = t.closest("[data-apfic]");
    if (f) {
      const col = f.getAttribute("data-apfic");
      if (typeof openChecklistFilter !== "function") { toast("The filter is not available on this page.", false); return; }
      const vals = Array.from(new Set(baseRows().map((r) => cellOf(r, col) || "(blank)"))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
      openChecklistFilter(f, col, vals, FILT[col] || new Set(), (set) => { FILT[col] = set; render(); });
      return;
    }
    const s = t.closest("[data-apsort]");
    if (s) {
      const col = s.getAttribute("data-apsort");
      if (SORT.col !== col) SORT = { col: col, dir: 1 }; else if (SORT.dir === 1) SORT = { col: col, dir: -1 }; else SORT = { col: "", dir: 1 };
      render();
    }
  }

  // ---------------------------------------------------------------- table
  function actionsHtml(r) {
    const E = icon(() => EDIT_SVG, "Edit"), D = icon(() => DUP_SVG, "Copy"), X = icon(() => DEACT_SVG, "Off"), R = icon(() => REACT_SVG, "On"), T = icon(() => DEL_SVG, "Del");
    if (r.active === false) {
      return '<span class="rule-actions"><button type="button" class="btn-icon btn-reactivate" data-ap="react" data-id="' + r.id + '" title="Reactivate">' + R + "</button>" +
        (isAdmin() ? '<button type="button" class="btn-icon btn-trash" data-ap="del" data-id="' + r.id + '" title="Delete permanently">' + T + "</button>" : "") + "</span>";
    }
    return '<span class="rule-actions"><button type="button" class="btn-icon btn-edit" data-ap="edit" data-id="' + r.id + '" title="Edit">' + E + "</button>" +
      '<button type="button" class="btn-icon btn-dup" data-ap="dup" data-id="' + r.id + '" title="Duplicate">' + D + "</button>" +
      '<button type="button" class="btn-icon btn-deact" data-ap="off" data-id="' + r.id + '" title="Deactivate">' + X + "</button></span>";
  }
  function render() {
    renderHead();
    const body = $("#apBody"); if (!body) return;
    const active = ROWS.filter((r) => r.active !== false).length;
    const tag = $("#apCountTag"); if (tag) tag.textContent = showInactive ? active + " / " + ROWS.length : String(active);
    const rows = visibleRows();
    if (!rows.length) {
      const filtered = ROWS.length && (Object.keys(FILT).some((k) => FILT[k] && FILT[k].size) || (($("#apSearch") || {}).value || "").trim());
      body.innerHTML = '<tr class="empty-row"><td colspan="' + (FIELD_COUNT + 3) + '">' + (filtered ? "No rule matches the filter or the search." : "No Parts Exclusion rules" + (showInactive ? "" : " (active)") + " yet. Add one above.") + "</td></tr>";
      return;
    }
    body.innerHTML = rows.map((r) =>
      '<tr class="rt-hist-row' + (r.active === false ? " inactive-row" : "") + '" data-id="' + r.id + '" title="Double-click to see this rule\'s change history">' +
        COLUMNS.map((c) => {
          const col = c[0], exc = /_exception$/.test(col) ? ' class="exc-cell"' : "";
          return "<td" + exc + ">" + dash(r[col]) + (col === "remark" && r.active === false ? '<span class="inactive-pill">inactive</span>' : "") + "</td>";
        }).join("") +
        "<td>" + dash(r.edited_by || r.added_by) + "</td><td>" + dash(r.edited_at || r.added_at) + "</td><td>" + actionsHtml(r) + "</td></tr>").join("");
  }

  // ---------------------------------------------------------------- form
  const byId = (id) => ROWS.find((x) => String(x.id) === String(id));
  function formValues() { const o = {}; COLUMNS.forEach((c) => { o[c[0]] = (($("#" + c[1]) || {}).value || "").trim().replace(/\s+/g, " "); }); return o; }
  function fillForm(r) { COLUMNS.forEach((c) => { const e = $("#" + c[1]); if (e) e.value = r ? (r[c[0]] || "") : ""; }); }
  function clearForm() {
    editId = null; fillForm(null);
    $("#apFormTitle").textContent = "Add a Parts Exclusion rule";
    $("#apAddBtn").textContent = "+ Add Rule";
    $("#apCancelBtn").hidden = true;
  }
  const real = (s) => /[^*_\/\s]/.test(String(s || ""));
  function problem(o) {
    if (o.level && !o.level.split("/").every((p) => /^(?:LV\s*)?\d{1,2}$/i.test(p.trim()))) return "Level: use 1, 2 or 1/2 (for example 2, or 1/2 for both).";
    if (!(real(o.part_no) || real(o.part_desc) || real(o.parent_part_no) || real(o.parent_desc))) return "Fill in Part No, Part Desc, Parent or Parent Desc with a real value (not only * or _). A rule without one would hide every part.";
    if (!o.remark) return "Please type a Remark: say why this part is not shown in Automation.";
    return "";
  }
  async function save() {
    const o = formValues(), why = problem(o);
    if (why) { toast(why, false); return; }
    const btn = $("#apAddBtn"); btn.disabled = true;
    try {
      const res = editId == null
        ? await api("POST", API_URL, Object.assign({}, o, { added_by: sso() }))
        : await api("PUT", API_URL + "/" + encodeURIComponent(editId), Object.assign({}, o, { added_by: sso() }));
      if (!res || res.ok !== true) { toast((res && res.error) || "Could not save the rule.", false); return; }
      toast(editId == null ? "Rule added." : "Rule updated.", true);
      clearForm();
      try { clearViewCache(); } catch (_) {}            // the model list is rebuilt with the new rule the next time it is shown
      await load();
    } finally { btn.disabled = false; }
  }
  async function setActive(id, on) {
    const res = await api("PUT", API_URL + "/" + encodeURIComponent(id) + "/active", { active: on, added_by: sso() });
    if (!res || res.ok !== true) { toast((res && res.error) || "Could not change the rule.", false); return; }
    if (String(editId) === String(id) && !on) clearForm();
    toast(on ? "Rule reactivated." : "Rule deactivated.", true);
    try { clearViewCache(); } catch (_) {}
    await load();
  }
  async function remove(id) {
    const r = byId(id);
    if (!confirm('Delete "' + ((r && (r.part_no || r.part_desc || r.parent_part_no || r.parent_desc)) || "this rule") + '" permanently?\n\nThis cannot be undone. Only its change history remains.\n\nTo keep it recoverable, leave it deactivated instead.')) return;
    const res = await api("DELETE", API_URL + "/" + encodeURIComponent(id), { added_by: sso() });
    if (!res || res.ok !== true) { toast((res && res.error) || "Could not delete the rule.", false); return; }
    toast("Rule deleted permanently.", true);
    try { clearViewCache(); } catch (_) {}
    await load();
  }
  function onBodyClick(e) {
    const b = e.target.closest && e.target.closest("[data-ap]"); if (!b) return;
    const id = b.getAttribute("data-id"), a = b.getAttribute("data-ap"), r = byId(id);
    if (a === "edit" && r) {
      editId = r.id; fillForm(r);
      $("#apFormTitle").textContent = "Edit Parts Exclusion rule";
      $("#apAddBtn").textContent = "Update Rule"; $("#apCancelBtn").hidden = false;
      $("#apPartNo").focus();
    } else if (a === "dup" && r) {
      editId = null; fillForm(r);
      $("#apFormTitle").textContent = "Add a Parts Exclusion rule";
      $("#apAddBtn").textContent = "+ Add Rule"; $("#apCancelBtn").hidden = false;
      $("#apRemark").focus(); toast("Copied into the form. Change what you need, then Add Rule.", true);
    } else if (a === "off") return setActive(id, false);
    else if (a === "react") return setActive(id, true);
    else if (a === "del") return remove(id);
  }

  // ---------------------------------------------------------------- change history (shared pop-up #ruleHistOverlay)
  const ACTION = { create: "Created", edit: "Edited", deactivate: "Deactivated", reactivate: "Reactivated", delete: "Deleted" };
  function histChange(x) {
    if (x.action === "create") return "Created this rule";
    if (x.action === "deactivate") return "Rule deactivated: it no longer applies";
    if (x.action === "reactivate") return "Rule reactivated";
    if (x.action === "delete") return "Rule deleted";
    const ch = x.changes || [];
    if (!ch.length) return '<span class="hist-blank">No field changed</span>';
    return ch.map((c) => '<div class="hist-chg"><span class="hist-field">' + h(LABEL[c.field] || c.field) + '</span>: <span class="hist-from">' + (c.from === "" ? '<span class="hist-blank">(blank)</span>' : h(c.from)) +
      '</span><span class="hist-arrow"> &rarr; </span><span class="hist-to">' + (c.to === "" ? '<span class="hist-blank">(blank)</span>' : h(c.to)) + "</span></div>").join("");
  }
  async function onBodyDblClick(e) {
    if (e.target.closest && e.target.closest(".rule-actions")) return;
    const tr = e.target.closest && e.target.closest("tr[data-id]"); if (!tr) return;
    const r = byId(tr.getAttribute("data-id")); if (!r) return;
    const ov = $("#ruleHistOverlay"), body = $("#ruleHistBody"), title = $("#ruleHistTitle");
    if (!ov || !body) return;
    if (title) title.textContent = "Change History \u2014 " + [r.part_no || r.part_desc || r.parent_part_no || r.parent_desc, r.level ? "LV" + r.level : ""].filter(Boolean).join(" \u00B7 ");
    body.innerHTML = '<div class="hist-empty">Loading\u2026</div>';
    ov.hidden = false;
    const res = await api("GET", "/api/rule-history/autopx/" + encodeURIComponent(r.id));
    const rows = (res && res.rows) || [];
    if (!rows.length) { body.innerHTML = '<div class="hist-box"><div class="hist-empty">No history recorded for this rule.</div></div>'; return; }
    body.innerHTML = '<div class="hist-box"><div class="hist-head"><span class="hist-title">Change history (' + rows.length + ' action' + (rows.length === 1 ? "" : "s") + ')</span></div>' +
      '<table class="hist-tbl"><thead><tr><th>When</th><th>Action</th><th>By</th><th>Change</th></tr></thead><tbody>' +
      rows.map((x) => "<tr><td>" + h(x.changed_at) + '</td><td><span class="hist-act ' + h(x.action) + '">' + h(ACTION[x.action] || x.action) + "</span></td><td>" + h(x.changed_by) + "</td><td>" + histChange(x) + "</td></tr>").join("") +
      "</tbody></table></div>";
  }

  window.AutoPX = { load: load, build: mount, _rows: () => ROWS, _state: () => ({ filt: FILT, sort: SORT }) };
})();
