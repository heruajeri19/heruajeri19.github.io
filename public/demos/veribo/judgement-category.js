// public/judgement-category.js  -  Rule > Category tab: the choices of the Category dropdown in the Judgement bar.
// Loaded AFTER script.js and methods.js (and automation-rule.js). The tab BUTTON is in index.html; this file builds the panel inside
// #view-rule. script.js's setRuleTab() shows / hides the panel and calls JCat.load() when the tab is opened.
// Same look as Rule > Automation: add form, search, Show inactive, Edit, Deactivate / Reactivate, Delete (admin, deactivated only).
// Each category has a REMARK TYPE: "Manual" (the remark is typed freely) or "Template" (the user fills a few fields and the remark is
// written as one line from the filled ones). The fields of a template are ticked here.
(function () {
  "use strict";
  if (window.JCat) return;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const h = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const dash = (s) => (String(s == null ? "" : s).trim() ? h(s) : "&ndash;");
  const toast = (m, ok) => { try { showToast(m, ok); } catch (_) { alert(m); } };
  const sso = () => { try { return currentUserSso(); } catch (_) { return ""; } };
  const isAdmin = () => { try { return !!isAdminUser(); } catch (_) { return false; } };
  const icon = (get, fallback) => { try { const v = get(); return typeof v === "string" && v ? v : fallback; } catch (_) { return fallback; } };
  const API_URL = "/api/judgement-category";
  // The template fields (same keys and order as lib/judgement-category.js). The server sends its own `catalog`; this is only the fallback.
  let CATALOG = [{ key: "model", label: "Applying Model" }, { key: "region", label: "Applying Region" }, { key: "asis", label: "P/N As-is" }, { key: "tobe", label: "P/N To-be" }];

  let ROWS = [], showInactive = false, editId = null, built = false;

  function buildPanel() {
    if (built || $("#rulePanelJCat")) { built = true; return; }
    const view = $("#view-rule"); if (!view) return;
    const p = document.createElement("div");
    p.className = "rule-panel"; p.id = "rulePanelJCat"; p.hidden = true;
    p.innerHTML =
      '<div class="rule-card" id="jcCard">' +
        '<div class="rule-card-head"><h3 id="jcFormTitle">Add a Category</h3>' +
          '<div class="rule-card-actions"><button class="btn-light" id="jcCancelBtn" hidden>Cancel</button><button class="btn-dark" id="jcAddBtn">+ Add Category</button></div></div>' +
        '<div class="rule-row">' +
          '<div class="rule-field wide"><label>Category<span class="req">*</span></label><input id="jcName" maxlength="80" placeholder="e.g. BOM need ECO" autocomplete="off" /></div>' +
          '<div class="rule-field"><label>Remark</label><select id="jcMode"><option value="manual">Manual remark (typed freely)</option><option value="template">Template (fill fields)</option></select></div>' +
        '</div>' +
        '<div class="jc-fields" id="jcFields" hidden><span class="jc-fields-l">Fields of the template (only the ones the user fills are written, as one line)</span>' + fieldBoxes([]) + '</div>' +
        '<div class="an-hint">These are the choices of the <b>Category</b> dropdown in the Judgement bar (for OK and for NG). Choosing one is optional. ' +
          'With <b>Template</b>, the Judgement shows the ticked fields instead of a free remark and writes them as one line, for example <i>Model NU region Jepang/JL change P/N MEZXXX &rarr; MEZXXZ</i>. ' +
          'Renaming a category also renames it on the saved Judgements (the remark history keeps what was written at that time). A deactivated category disappears from the dropdown, but stays on Judgements that already use it.</div>' +
      '</div>' +
      '<div class="rule-list">' +
        '<div class="panel-head"><h3>All Categories <span class="filter-tag" id="jcCountTag">0</span></h3><button class="show-inactive-toggle" id="jcShowInactiveBtn">Show inactive</button></div>' +
        '<div class="panel-search" style="margin-bottom:10px;"><span class="search-icon"><svg class="svg-ic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg></span>' +
          '<input type="text" id="jcSearch" placeholder="Search..." style="flex:1;border:1px solid #e3e5ea;border-radius:8px;padding:8px 12px;font-size:12.5px;outline:none;" /></div>' +
        '<div class="rule-scroll" style="overflow-x:auto;"><table class="rule-table" id="jcTable">' +
          '<thead><tr><th>Category</th><th>Remark</th><th>Edited By</th><th>Edited At</th><th>Actions</th></tr></thead>' +
          '<tbody id="jcBody"></tbody></table></div>' +
      '</div>';
    view.appendChild(p);
    built = true;
    $("#jcAddBtn").addEventListener("click", save);
    $("#jcCancelBtn").addEventListener("click", clearForm);
    $("#jcMode").addEventListener("change", syncMode);
    $("#jcShowInactiveBtn").addEventListener("click", () => { showInactive = !showInactive; $("#jcShowInactiveBtn").textContent = showInactive ? "Hide inactive" : "Show inactive"; render(); });
    $("#jcSearch").addEventListener("input", render);
    $("#jcName").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); save(); } });
    $("#jcBody").addEventListener("click", onBodyClick);
  }

  function fieldBoxes(on) {
    return CATALOG.map((f) => '<label class="jc-fld"><input type="checkbox" data-f="' + h(f.key) + '"' + (on.indexOf(f.key) >= 0 ? " checked" : "") + " /> " + h(f.label) + "</label>").join("");
  }
  function labelOf(k) { const f = CATALOG.filter((x) => x.key === k)[0]; return f ? f.label : k; }
  function syncMode() { const t = $("#jcMode").value === "template"; $("#jcFields").hidden = !t; if (t && !$$("#jcFields input:checked").length) $$("#jcFields input").forEach((i) => { i.checked = true; }); }
  function formFields() { return $("#jcMode").value === "template" ? $$("#jcFields input:checked").map((i) => i.getAttribute("data-f")) : []; }
  function setForm(r) {
    $("#jcName").value = r ? (r.name || "") : "";
    const f = r && Array.isArray(r.fields) ? r.fields : [];
    $("#jcMode").value = f.length ? "template" : "manual";
    $("#jcFields").innerHTML = '<span class="jc-fields-l">Fields of the template (only the ones the user fills are written, as one line)</span>' + fieldBoxes(f);
    $("#jcFields").hidden = !f.length;
  }

  async function load() {
    buildPanel();
    let res = null;
    try { res = await api("GET", API_URL); } catch (_) { res = null; }
    ROWS = (res && Array.isArray(res.rows)) ? res.rows : [];
    if (res && Array.isArray(res.catalog) && res.catalog.length) CATALOG = res.catalog;
    if (res && res.error) toast(res.error, false);
    if (editId == null) setForm(null);
    render();
  }

  function visibleRows() {
    const list = showInactive ? ROWS.slice() : ROWS.filter((r) => r.active !== false);
    const t = (($("#jcSearch") || {}).value || "").trim().toLowerCase();
    if (!t) return list;
    return list.filter((r) => [r.name, r.added_by, r.edited_by].map((x) => x || "").join(" ").toLowerCase().includes(t));
  }

  function actionsHtml(r) {
    const E = icon(() => EDIT_SVG, "Edit"), X = icon(() => DEACT_SVG, "Off"), R = icon(() => REACT_SVG, "On"), T = icon(() => DEL_SVG, "Del");
    if (r.active === false) {
      return '<span class="rule-actions"><button class="btn-icon btn-reactivate" data-jc="react" data-id="' + r.id + '" title="Reactivate">' + R + "</button>" +
        (isAdmin() ? '<button class="btn-icon btn-trash" data-jc="del" data-id="' + r.id + '" title="Delete permanently">' + T + "</button>" : "") + "</span>";
    }
    return '<span class="rule-actions"><button class="btn-icon btn-edit" data-jc="edit" data-id="' + r.id + '" title="Edit">' + E + "</button>" +
      '<button class="btn-icon btn-deact" data-jc="off" data-id="' + r.id + '" title="Deactivate">' + X + "</button></span>";
  }

  function render() {
    const body = $("#jcBody"); if (!body) return;
    const active = ROWS.filter((r) => r.active !== false).length;
    const tag = $("#jcCountTag"); if (tag) tag.textContent = showInactive ? active + " / " + ROWS.length : String(active);
    const rows = visibleRows();
    if (!rows.length) { body.innerHTML = '<tr class="empty-row"><td colspan="5">No categories' + (showInactive ? "" : " (active)") + " yet. Add one above.</td></tr>"; return; }
    body.innerHTML = rows.map((r) => {
      const f = Array.isArray(r.fields) ? r.fields : [];
      const rm = f.length ? '<span class="jc-pill tpl" title="The Judgement shows these fields instead of a free remark">Template</span> ' + f.map((k) => h(labelOf(k))).join(" &middot; ") : '<span class="jc-pill">Manual</span>';
      return '<tr class="' + (r.active === false ? "inactive-row" : "") + '" data-id="' + r.id + '"><td>' + dash(r.name) + (r.active === false ? '<span class="inactive-pill">inactive</span>' : "") +
        "</td><td>" + rm + "</td><td>" + dash(r.edited_by || r.added_by) + "</td><td>" + dash(r.edited_at || r.added_at) + "</td><td>" + actionsHtml(r) + "</td></tr>";
    }).join("");
  }

  const byId = (id) => ROWS.find((x) => String(x.id) === String(id));
  function clearForm() {
    editId = null; setForm(null);
    $("#jcFormTitle").textContent = "Add a Category"; $("#jcAddBtn").textContent = "+ Add Category"; $("#jcCancelBtn").hidden = true;
  }
  const refreshDropdown = () => { try { if (window.PM_catReset) window.PM_catReset(); } catch (_) {} };
  async function save() {
    const name = (($("#jcName") || {}).value || "").trim().replace(/\s+/g, " ");
    if (!name) { toast("Please type the category name.", false); return; }
    if ($("#jcMode").value === "template" && !formFields().length) { toast("Tick at least one field for the template, or choose Manual remark.", false); return; }
    const fields = formFields();
    const btn = $("#jcAddBtn"); btn.disabled = true;
    try {
      const res = editId == null
        ? await api("POST", API_URL, { name: name, fields: fields, added_by: sso() })
        : await api("PUT", API_URL + "/" + encodeURIComponent(editId), { name: name, fields: fields, added_by: sso() });
      if (!res || res.ok !== true) { toast((res && res.error) || "Could not save the category.", false); return; }
      toast(editId == null ? "Category added." : "Category saved.", true);
      clearForm(); refreshDropdown(); await load();
    } finally { btn.disabled = false; }
  }
  async function setActive(id, on) {
    const res = await api("PUT", API_URL + "/" + encodeURIComponent(id) + "/active", { active: on, added_by: sso() });
    if (!res || res.ok !== true) { toast((res && res.error) || "Could not change the category.", false); return; }
    if (String(editId) === String(id) && !on) clearForm();
    toast(on ? "Category reactivated." : "Category deactivated.", true);
    refreshDropdown(); await load();
  }
  async function remove(id) {
    const r = byId(id);
    if (!confirm('Delete "' + ((r && r.name) || "this category") + '" permanently?\n\nThis cannot be undone. Judgements that already use it keep the text.\n\nTo keep it recoverable, leave it deactivated instead.')) return;
    const res = await api("DELETE", API_URL + "/" + encodeURIComponent(id), { added_by: sso() });
    if (!res || res.ok !== true) { toast((res && res.error) || "Could not delete the category.", false); return; }
    toast("Category deleted permanently.", true);
    refreshDropdown(); await load();
  }
  function onBodyClick(e) {
    const b = e.target.closest && e.target.closest("[data-jc]"); if (!b) return;
    const id = b.getAttribute("data-id"), a = b.getAttribute("data-jc"), r = byId(id);
    if (a === "edit" && r) {
      editId = r.id; setForm(r);
      $("#jcFormTitle").textContent = "Edit Category"; $("#jcAddBtn").textContent = "Update Category"; $("#jcCancelBtn").hidden = false;
      $("#jcName").focus();
    } else if (a === "off") return setActive(id, false);
    else if (a === "react") return setActive(id, true);
    else if (a === "del") return remove(id);
  }

  // setRuleTab() calls this: show the panel only for the Category tab.
  function show(on) { buildPanel(); const p = $("#rulePanelJCat"); if (p) p.hidden = !on; }

  window.JCat = { load: load, show: show, build: buildPanel };

  function init() {
    buildPanel();
    const tab = $('.rule-tab.active[data-ruletab="jcat"]');        // the page was left on this tab: show it again
    if (tab) { show(true); load(); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
