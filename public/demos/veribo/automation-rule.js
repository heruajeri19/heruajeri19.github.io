// public/automation-rule.js  -  Rule > Automation tab ("Automation Not Required" rules).
// Loaded AFTER script.js and methods.js. The tab BUTTON is in index.html; this file builds the panel (form + table) inside
// #view-rule. script.js's setRuleTab() shows / hides the panel and calls AutoNA.load() when the tab is opened.
//
// Same look and behaviour as Rule > Master > Role, with only the columns that matter here:
//   Model, Model Exc, Suffix, Suffix Exc, Remark, Edited By, Edited At, Actions.
// Search, Show inactive, Edit, Duplicate, Deactivate / Reactivate, Delete (admin, deactivated rules only),
// double-click a row for its change history.
(function () {
  "use strict";
  if (window.AutoNA) return;
  const $ = (s, r) => (r || document).querySelector(s);
  const h = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const dash = (s) => (String(s == null ? "" : s).trim() ? h(s) : "&ndash;");
  const toast = (m, ok) => { try { showToast(m, ok); } catch (_) { alert(m); } };
  const sso = () => { try { return currentUserSso(); } catch (_) { return ""; } };
  const isAdmin = () => { try { return !!isAdminUser(); } catch (_) { return false; } };
  // The small SVG icons are constants of script.js (EDIT_SVG, ...): read them by name, fall back to a word if one is missing.
  const icon = (get, fallback) => { try { const v = get(); return typeof v === "string" && v ? v : fallback; } catch (_) { return fallback; } };
  const API_URL = "/api/automation-rule";
  const FIELDS = [["model_name", "anModel"], ["model_name_exception", "anModelExc"], ["suffix", "anSuffix"], ["suffix_exception", "anSuffixExc"], ["remark", "anRemark"]];

  let ROWS = [], showInactive = false, editId = null, built = false;

  function buildPanel() {
    if (built || $("#rulePanelAutoNA")) { built = true; return; }
    const view = $("#view-rule"); if (!view) return;
    const p = document.createElement("div");
    p.className = "rule-panel"; p.id = "rulePanelAutoNA"; p.hidden = true;
    p.innerHTML =
      '<div class="an-subtabs" role="tablist" aria-label="Automation rules"><button type="button" class="an-subtab" data-anpill="models" aria-pressed="true">Models Exclusion</button><button type="button" class="an-subtab" data-anpill="parts" aria-pressed="false">Parts Exclusion</button></div>' + '<div id="anModelsSec">' +
      '<div class="rule-card" id="anCard">' +
        '<div class="rule-card-head"><h3 id="anFormTitle">Add a Models Exclusion rule</h3>' +
          '<div class="rule-card-actions"><button class="btn-light" id="anCancelBtn" hidden>Cancel</button><button class="btn-dark" id="anAddBtn">+ Add Rule</button></div></div>' +
        '<div class="rule-row">' +
          '<div class="rule-field"><label>Model</label><input id="anModel" placeholder="WB25*" autocomplete="off" /></div>' +
          '<div class="rule-field"><label>Model Exc</label><input id="anModelExc" placeholder="(opt)" autocomplete="off" /></div>' +
          '<div class="rule-field"><label>Suffix</label><input id="anSuffix" placeholder="*X" autocomplete="off" /></div>' +
          '<div class="rule-field"><label>Suffix Exc</label><input id="anSuffixExc" placeholder="(opt)" autocomplete="off" /></div>' +
          '<div class="rule-field wide"><label>Remark<span class="req">*</span></label><input id="anRemark" placeholder="Why Automation is not required (shown on the check)" autocomplete="off" /></div>' +
        '</div>' +
        '<div class="an-hint">A model that matches a rule needs <b>no Automation</b>: its Automation check counts as done (a pale teal <b>A</b>), Run Automation skips it, and any old Automation result is ignored while the rule is active. ' +
          'Model is compared with the part before the dot, Suffix with the part after it. <code>*</code> and <code>_</code> are wildcards, <code>/</code> means OR. Fill in Model or Suffix (or both); every filled field must match.</div>' +
      '</div>' +
      '<div class="rule-list">' +
        '<div class="panel-head"><h3>All Models Exclusion Rules <span class="filter-tag" id="anCountTag">0</span></h3><button class="show-inactive-toggle" id="anShowInactiveBtn">Show inactive</button></div>' +
        '<div class="panel-search" style="margin-bottom:10px;"><span class="search-icon"><svg class="svg-ic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg></span>' +
          '<input type="text" id="anSearch" placeholder="Search... (* and _ wildcards supported)" style="flex:1;border:1px solid #e3e5ea;border-radius:8px;padding:8px 12px;font-size:12.5px;outline:none;" /></div>' +
        '<div class="rule-scroll" style="overflow-x:auto;"><table class="rule-table" id="anTable">' +
          '<thead><tr><th>Model</th><th>Model Exc</th><th>Suffix</th><th>Suffix Exc</th><th>Remark</th><th>Edited By</th><th>Edited At</th><th>Actions</th></tr></thead>' +
          '<tbody id="anBody"></tbody></table></div>' +
      '</div></div><div id="anPartsSec" hidden="hidden"></div>';
    view.appendChild(p);
    built = true;
      wirePills(p);
    $("#anAddBtn").addEventListener("click", save);
    $("#anCancelBtn").addEventListener("click", clearForm);
    $("#anShowInactiveBtn").addEventListener("click", () => { showInactive = !showInactive; $("#anShowInactiveBtn").textContent = showInactive ? "Hide inactive" : "Show inactive"; render(); });
    $("#anSearch").addEventListener("input", render);
    FIELDS.forEach(([, id]) => $("#" + id).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }));
    $("#anBody").addEventListener("click", onBodyClick);
    $("#anBody").addEventListener("dblclick", onBodyDblClick);
  }

  // ---- v3.36: two pills inside Rule > Automation: Models Exclusion (the rules above) and Parts Exclusion (public/automation-part-rule.js) ----
    let pill = "models";
    try { pill = localStorage.getItem("pmAutoRulePill") === "parts" ? "parts" : "models"; } catch (_) {}
    function applyPill(loadParts) {
      const m = $("#anModelsSec"), s = $("#anPartsSec"); if (!m || !s) return;
      m.hidden = pill !== "models"; s.hidden = pill !== "parts";
      Array.prototype.forEach.call(document.querySelectorAll("#rulePanelAutoNA [data-anpill]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-anpill") === pill ? "true" : "false"); });
      if (pill === "parts" && loadParts && window.AutoPX) window.AutoPX.load();
    }
    function setPill(name) {
      pill = name === "parts" ? "parts" : "models";
      try { localStorage.setItem("pmAutoRulePill", pill); } catch (_) {}
      applyPill(true);
    }
    function wirePills(p) {
      Array.prototype.forEach.call(p.querySelectorAll("[data-anpill]"), function (b) { b.addEventListener("click", function () { setPill(b.getAttribute("data-anpill")); }); });
      applyPill(false);
    }
    async function load() {
    buildPanel();
    let res = null;
    try { res = await api("GET", API_URL); } catch (_) { res = null; }
    ROWS = (res && Array.isArray(res.rows)) ? res.rows : [];
    if (res && res.error) toast(res.error, false);
    render();
      applyPill(true);   // v3.36 load
  }

  function visibleRows() {
    let list = showInactive ? ROWS.slice() : ROWS.filter((r) => r.active !== false);
    const term = (($("#anSearch") || {}).value || "").trim();
    if (!term) return list;
    const keys = ["model_name", "model_name_exception", "suffix", "suffix_exception", "remark", "added_by", "edited_by"];
    if (/[*_]/.test(term)) {
      const re = new RegExp("^" + term.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/_/g, ".") + "$", "i");
      return list.filter((r) => keys.some((k) => re.test(String(r[k] || ""))));
    }
    const t = term.toLowerCase();
    return list.filter((r) => keys.map((k) => r[k] || "").join(" ").toLowerCase().includes(t));
  }

  function actionsHtml(r) {
    const E = icon(() => EDIT_SVG, "Edit"), D = icon(() => DUP_SVG, "Copy"), X = icon(() => DEACT_SVG, "Off"), R = icon(() => REACT_SVG, "On"), T = icon(() => DEL_SVG, "Del");
    if (r.active === false) {
      return '<span class="rule-actions"><button class="btn-icon btn-reactivate" data-an="react" data-id="' + r.id + '" title="Reactivate">' + R + "</button>" +
        (isAdmin() ? '<button class="btn-icon btn-trash" data-an="del" data-id="' + r.id + '" title="Delete permanently">' + T + "</button>" : "") + "</span>";
    }
    return '<span class="rule-actions"><button class="btn-icon btn-edit" data-an="edit" data-id="' + r.id + '" title="Edit">' + E + "</button>" +
      '<button class="btn-icon btn-dup" data-an="dup" data-id="' + r.id + '" title="Duplicate">' + D + "</button>" +
      '<button class="btn-icon btn-deact" data-an="off" data-id="' + r.id + '" title="Deactivate">' + X + "</button></span>";
  }

  function render() {
    const body = $("#anBody"); if (!body) return;
    const active = ROWS.filter((r) => r.active !== false).length;
    const tag = $("#anCountTag"); if (tag) tag.textContent = showInactive ? active + " / " + ROWS.length : String(active);
    const rows = visibleRows();
    if (!rows.length) {
      body.innerHTML = '<tr class="empty-row"><td colspan="8">No Models Exclusion rules' + (showInactive ? "" : " (active)") + ' yet. Add one above.</td></tr>';
      return;
    }
    body.innerHTML = rows.map((r) =>
      '<tr class="rt-hist-row' + (r.active === false ? " inactive-row" : "") + '" data-id="' + r.id + '" title="Double-click to see this rule\'s change history">' +
        "<td>" + dash(r.model_name) + '</td><td class="exc-cell">' + dash(r.model_name_exception) + "</td><td>" + dash(r.suffix) + '</td><td class="exc-cell">' + dash(r.suffix_exception) + "</td>" +
        "<td>" + dash(r.remark) + (r.active === false ? '<span class="inactive-pill">inactive</span>' : "") + "</td>" +
        "<td>" + dash(r.edited_by || r.added_by) + "</td><td>" + dash(r.edited_at || r.added_at) + "</td><td>" + actionsHtml(r) + "</td></tr>").join("");
  }

  const byId = (id) => ROWS.find((x) => String(x.id) === String(id));
  function formValues() { const o = {}; FIELDS.forEach(([k, id]) => { o[k] = (($("#" + id) || {}).value || "").trim().replace(/\s+/g, " "); }); return o; }
  function fillForm(r) { FIELDS.forEach(([k, id]) => { const e = $("#" + id); if (e) e.value = r ? (r[k] || "") : ""; }); }
  function clearForm() {
    editId = null; fillForm(null);
    $("#anFormTitle").textContent = "Add a Models Exclusion rule";
    $("#anAddBtn").textContent = "+ Add Rule";
    $("#anCancelBtn").hidden = true;
  }
  function problem(o) {
    if (!o.model_name && !o.suffix) return "Fill in Model or Suffix. A rule with neither would match every model.";
    if (!o.remark) return "Please type a Remark: it is shown as the reason on the Automation check.";
    return "";
  }
  async function save() {
    const o = formValues(), why = problem(o);
    if (why) { toast(why, false); return; }
    const btn = $("#anAddBtn"); btn.disabled = true;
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
    if (!confirm('Delete "' + ((r && (r.model_name || r.suffix)) || "this rule") + '" permanently?\n\nThis cannot be undone. Only its change history remains.\n\nTo keep it recoverable, leave it deactivated instead.')) return;
    const res = await api("DELETE", API_URL + "/" + encodeURIComponent(id), { added_by: sso() });
    if (!res || res.ok !== true) { toast((res && res.error) || "Could not delete the rule.", false); return; }
    toast("Rule deleted permanently.", true);
    try { clearViewCache(); } catch (_) {}
    await load();
  }
  function onBodyClick(e) {
    const b = e.target.closest && e.target.closest("[data-an]"); if (!b) return;
    const id = b.getAttribute("data-id"), a = b.getAttribute("data-an"), r = byId(id);
    if (a === "edit" && r) {
      editId = r.id; fillForm(r);
      $("#anFormTitle").textContent = "Edit Models Exclusion rule";
      $("#anAddBtn").textContent = "Update Rule"; $("#anCancelBtn").hidden = false;
      $("#anModel").focus();
    } else if (a === "dup" && r) {
      editId = null; fillForm(r);
      $("#anFormTitle").textContent = "Add a Models Exclusion rule";
      $("#anAddBtn").textContent = "+ Add Rule"; $("#anCancelBtn").hidden = false;
      $("#anRemark").focus(); toast("Copied into the form. Change what you need, then Add Rule.", true);
    } else if (a === "off") return setActive(id, false);
    else if (a === "react") return setActive(id, true);
    else if (a === "del") return remove(id);
  }

  // ---- change history (uses the shared pop-up #ruleHistOverlay) ----
  const FIELD_LABEL = { model_name: "Model", model_name_exception: "Model Exc", suffix: "Suffix", suffix_exception: "Suffix Exc", remark: "Remark" };
  const ACTION = { create: "Created", edit: "Edited", deactivate: "Deactivated", reactivate: "Reactivated", delete: "Deleted" };
  function histChange(x) {
    if (x.action === "create") return "Created this rule";
    if (x.action === "deactivate") return "Rule deactivated: it no longer applies";
    if (x.action === "reactivate") return "Rule reactivated";
    if (x.action === "delete") return "Rule deleted";
    const ch = x.changes || [];
    if (!ch.length) return '<span class="hist-blank">No field changed</span>';
    return ch.map((c) => '<div class="hist-chg"><span class="hist-field">' + h(FIELD_LABEL[c.field] || c.field) + '</span>: <span class="hist-from">' + (c.from === "" ? '<span class="hist-blank">(blank)</span>' : h(c.from)) +
      '</span><span class="hist-arrow"> &rarr; </span><span class="hist-to">' + (c.to === "" ? '<span class="hist-blank">(blank)</span>' : h(c.to)) + "</span></div>").join("");
  }
  async function onBodyDblClick(e) {
    if (e.target.closest && e.target.closest(".rule-actions")) return;
    const tr = e.target.closest && e.target.closest("tr[data-id]"); if (!tr) return;
    const r = byId(tr.getAttribute("data-id")); if (!r) return;
    const ov = $("#ruleHistOverlay"), body = $("#ruleHistBody"), title = $("#ruleHistTitle");
    if (!ov || !body) return;
    if (title) title.textContent = "Change History \u2014 " + [r.model_name, r.suffix].filter(Boolean).join(" \u00B7 ");
    body.innerHTML = '<div class="hist-empty">Loading\u2026</div>';
    ov.hidden = false;
    const res = await api("GET", "/api/rule-history/autona/" + encodeURIComponent(r.id));
    const rows = (res && res.rows) || [];
    if (!rows.length) { body.innerHTML = '<div class="hist-box"><div class="hist-empty">No history recorded for this rule.</div></div>'; return; }
    body.innerHTML = '<div class="hist-box"><div class="hist-head"><span class="hist-title">Change history (' + rows.length + ' action' + (rows.length === 1 ? "" : "s") + ')</span></div>' +
      '<table class="hist-tbl"><thead><tr><th>When</th><th>Action</th><th>By</th><th>Change</th></tr></thead><tbody>' +
      rows.map((x) => "<tr><td>" + h(x.changed_at) + '</td><td><span class="hist-act ' + h(x.action) + '">' + h(ACTION[x.action] || x.action) + "</span></td><td>" + h(x.changed_by) + "</td><td>" + histChange(x) + "</td></tr>").join("") +
      "</tbody></table></div>";
  }

  // setRuleTab() calls this: show the panel only for the Automation tab.
  function show(on) { buildPanel(); const p = $("#rulePanelAutoNA"); if (p) p.hidden = !on; }

  window.AutoNA = { load: load, show: show, build: buildPanel, pill: setPill, _rows: () => ROWS };

  function init() {
    buildPanel();
    const tab = $('.rule-tab.active[data-ruletab="autona"]');        // the page was left on this tab: show it again
    if (tab) { show(true); load(); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
