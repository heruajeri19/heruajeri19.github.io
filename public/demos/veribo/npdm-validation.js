// public/npdm-validation.js  -  Tools > "NPDM Validation Rule".
// Looks and behaves like Rule > Part Number: tab strip (Label / Manual / Packing), a card on top (here: the NPDM sync), "All Rules N",
// search, a table with a filter icon on each header, and "Showing x to y of z entries" + paging. Rules are read from PRISM's own copy
// (prism-rule), filled by the Sync button (admin). "By model" asks NPDM live which rules apply to one model.
// Loaded after script.js and methods.js; draws inside #view-placeholder. Uses PRISM's CSS: rule-tabs / rule-tab / rule-panel / rule-card /
// rule-row / rule-field / rule-table / panel-head / filter-tag / panel-search / th-ic / colpop / btn-dark / btn-light and the m-log-* run log.
(function () {
  "use strict";
  if (window.NpdmVal) return;
  const API = (typeof API_BASE === "string" ? API_BASE : "") + "api/npdm-val";
  const h = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const GROUPS = [["L", "Label"], ["B", "Manual"], ["P", "Packing"]];
  const GNAME = { L: "Label", B: "Manual", P: "Packing" };
  // Codes confirmed against NPDM's own screen / result text. Anything else is shown as its raw code, never guessed.
  const LOGIC = { B: "All of these must exist in the BOM", D: "Total qty: the summed qty of all matching parts must equal Qty" };
  const LSHORT = { B: "All exist", D: "Total qty" };
  const SUPPLY = { "2": "Assembly Pull", "6": "Phantom" };
  const OTHER = [["product", "Product"], ["tool", "Tool"], ["inch", "Inch"], ["chassis", "Chassis"], ["region", "Region"], ["market", "Market"], ["option", "Option"]];
  const COLS = [["no", "No."], ["title", "Rule"], ["year", "Year"], ["model", "Model / Part No"], ["suffix", "Suffix / Spec"], ["other", "Other factors"], ["check", "Check (P/N)"], ["must", "Must"], ["by", "Edited By"], ["at", "Edited At"]];
  const FILTERABLE = { no: 1, title: 1, year: 1, model: 1, suffix: 1, other: 1, check: 1, by: 1 };
  const any = (v) => v == null || v === "" || v === "%";
  const person = (s) => String(s || "").replace(/\(.*$/, "").trim();
  const dash = '<span class="nv-dash">\u2013</span>';
  const muted = (t) => '<span class="nv-mut">' + h(t) + "</span>";
  const num = (n) => Number(n || 0).toLocaleString("en-US");
  const store = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };
  const toast = (m, ok) => { try { showToast(m, ok); } catch (_) { try { alert(m); } catch (__) {} } };
  const isAdmin = () => { try { return !!isAdminUser(); } catch (_) { return false; } };
  const me = () => { try { return String(currentUserSso() || ""); } catch (_) { return ""; } };
  const wib = (ms) => { if (!ms) return ""; try { return new Date(ms).toLocaleString("sv-SE", { timeZone: "Asia/Jakarta", hour12: false }).slice(0, 16); } catch (_) { return new Date(ms).toISOString().slice(0, 16).replace("T", " "); } };
  const wibTime = (ms) => { try { return new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta", hour12: false }); } catch (_) { return ""; } };
  const dur = (ms) => { const s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60); return m ? m + "m " + (s % 60) + "s" : s + "s"; };

  const mkG = () => ({ q: "", type: "", filters: {}, page: 1, size: 50, inactive: false, rows: [], total: 0, loading: false, err: "", loaded: false, seq: 0 });
  const S = {
    tab: "L", G: { L: mkG(), B: mkG(), P: mkG() }, counts: {}, last: null, job: null, auto: null, notation: store.get("nvNot") === "1",
    sync: { groups: "cur", years: "recent", mode: "changed", par: ["4", "6", "8", "10", "12"].indexOf(store.get("nvPar")) >= 0 ? store.get("nvPar") : "8" }, hideLog: "", failOnly: false,
    det: new Map(), loading: new Set(), open: new Set(), dErr: new Map(),
    m: { q: "", groups: new Set(["L", "B", "P"]), busy: false, err: "", cands: null, model: null, rules: [] },
  };
  let root = null, eHead = null, eTabs = null, ePanel = null, eSync = null, eBody = null, pollT = 0, qT = 0, lastReload = 0;

  async function post(path, body) {
    const r = await fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json", "X-PM": "1" }, body: JSON.stringify(body || {}) });
    let j = null; try { j = await r.json(); } catch (_) {}
    if (!r.ok || !j || j.ok === false) throw new Error((j && j.error) || ("HTTP " + r.status + " (" + path + ")"));
    return j;
  }
  async function getj(path) {
    const r = await fetch(API + path, { method: "GET", headers: { "X-PM": "1" } });
    let j = null; try { j = await r.json(); } catch (_) {}
    if (!r.ok || !j || j.ok === false) throw new Error((j && j.error) || ("HTTP " + r.status + " (" + path + ")"));
    return j;
  }
  function keepFocus(fn) {
    const ae = document.activeElement, id = ae && ae.id && root && root.contains(ae) ? ae.id : "", pos = id ? ae.selectionStart : null;
    fn();
    if (id) { const e = document.getElementById(id); if (e) { e.focus(); try { if (pos != null) e.setSelectionRange(pos, pos); } catch (_) {} } }
  }

  // ---------- text pieces ----------
  const nt = (v) => (S.notation ? String(v) : String(v).replace(/%/g, "*"));       // NPDM writes % where PRISM writes *
  function fmtList(arr, max, hit) {
    arr = arr || []; if (!arr.length) return dash;
    const set = hit ? new Set(hit) : null;
    const one = (v) => (set && set.has(v) ? '<b class="nv-hit">' + h(nt(v)) + "</b>" : h(nt(v)));
    let o = arr.slice(0, max).map(one).join('<span class="nv-sl">/</span>');
    if (arr.length > max) o += ' <span class="nv-more" title="' + h(arr.slice(max).map(nt).join(" / ")) + '">+' + (arr.length - max) + "</span>";
    return o;
  }
  function chips(arr, kind, hit) {
    const set = hit ? new Set(hit) : null;
    return (arr || []).map((v) => '<span class="nv-chip nv-' + kind + (set && set.has(v) ? " hit" : "") + '">' + h(nt(v)) + "</span>").join("");
  }
  function rowSentence(r) {
    const p = ["<b>" + (r.relation === "B" ? "starts with " : r.relation === "A" ? "" : "(relation " + h(r.relation) + ") ") + h(r.partNo) + "</b>"];
    if (!any(r.count)) p.push("Qty " + h(r.count));
    if (r.level) p.push(r.level === "All" ? "any level" : "level " + h(r.level));
    if (!any(r.supplier)) p.push(h(SUPPLY[r.supplier] || ("supply code " + r.supplier)));
    if (!any(r.parentCode)) p.push("under parent " + h(nt(r.parentCode)));
    [["code2", "Code2"], ["desc", "Des"], ["spec", "Spec"], ["uom", "UOM"], ["uit", "UIT"]].forEach((x) => { if (!any(r[x[0]])) p.push(x[1] + " " + h(nt(r[x[0]]))); });
    return p.join('<span class="nv-dot">\u00B7</span>');
  }
  const rowText = (r) => (r.relation === "B" ? "starts with " : "") + r.partNo + (!any(r.count) ? " qty " + r.count : "") + (r.level ? (r.level === "All" ? " any level" : " level " + r.level) : "") + (!any(r.supplier) ? " " + (SUPPLY[r.supplier] || "supply " + r.supplier) : "") + (!any(r.parentCode) ? " under " + nt(r.parentCode) : "");
  function logicHead(t, type) {
    if (LOGIC[t]) return LOGIC[t];
    if (!t) return type === "E" ? "Type E rule (no logic type): read the description" : "No logic type set";
    return "Logic type " + t + " (not mapped yet)";
  }
  function logicHtml(R) {
    const rows = R.logic || [];
    if (!rows.length) return muted("No logic rows.");
    const head = Array.from(new Set(rows.map((r) => r.logicType))).map((t) => logicHead(t, R.type)).join(" + ");
    return '<div class="nv-lhead">' + h(head) + '</div><ol class="nv-logic">' + rows.map((r) => '<li title="logicType=' + h(r.logicType) + " codeType=" + h(r.codeType) + " relation=" + h(r.relation) + " supplier=" + h(r.supplier) + '">' + rowSentence(r) + "</li>").join("") + "</ol>";
  }
  function checkCell(R) {
    if (!R.logic) return S.loading.has(R.obid) ? muted("loading\u2026") : S.dErr.has(R.obid) ? '<span class="nv-bad" title="' + h(S.dErr.get(R.obid)) + '">error</span>' : R.hasDetail === false ? muted("not read yet") : dash;
    const rows = R.logic; if (!rows.length) return muted("no logic");
    const lab = Array.from(new Set(rows.map((x) => x.logicType))).map((t) => LSHORT[t] || (t ? "Type " + t : "")).filter(Boolean).join(" + ");
    const pn = rows.slice(0, 3).map((x) => '<span class="nv-pn" title="' + h(rowText(x)) + '">' + h(x.partNo) + (x.relation === "B" ? "\u2026" : "") + (!any(x.count) ? " <i>\u00D7" + h(x.count) + "</i>" : "") + (!any(x.parentCode) ? ' <i title="only under parent ' + h(nt(x.parentCode)) + '">\u21B3' + h(nt(x.parentCode)) + "</i>" : "") + "</span>").join("");
    return (lab ? '<div class="nv-chk">' + h(lab) + "</div>" : "") + pn + (rows.length > 3 ? ' <span class="nv-more">+' + (rows.length - 3) + "</span>" : "");
  }

  // ---------- table ----------
  const FUNNEL = '<svg class="svg-ic" viewBox="0 0 24 24"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg>';
  function view(R) {      // a rule from the list / by-model, plus whatever was read for it in detail
    const d = S.det.get(R.obid); if (!d) return R;
    return Object.assign({}, R, { scope: d.scope || R.scope, logic: d.logic, year: d.year || R.year, type: d.type || R.type, description: d.description || R.description, site: d.site || R.site, modifiedBy: d.modifiedBy || R.modifiedBy, modified: d.modified || R.modified });
  }
  function rowHtml(R0) {
    const R = view(R0), sc = R.scope || R.matched || {}, hit = R.matched || null, open = S.open.has(R.obid), isPart = R.factor === "PART";
    const a = isPart ? [].concat(sc.partNo || [], sc.classCode || []) : sc.model, b = isPart ? sc.spec : sc.suffix;
    const oth = OTHER.map((k) => (sc[k[0]] && sc[k[0]].length) ? '<div class="nv-o"><i>' + k[1] + "</i> " + fmtList(sc[k[0]], 3, hit && hit[k[0]]) + "</div>" : "").join("") || dash;
    const pills = (isPart ? '<span class="nv-pill nv-pp">PART</span>' : "") + (R.type === "E" ? '<span class="nv-pill" title="validation type E">Type E</span>' : "") + (R.active === false ? '<span class="inactive-pill">inactive</span>' : "");
    const must = String(R.mustCheck || "").toLowerCase() === "yes" ? '<span class="nv-pill nv-pm">Yes</span>' : dash;
    let o = '<tr class="nv-tr' + (open ? " open" : "") + (R.active === false ? " inactive-row" : "") + '" data-act="toggle" data-obid="' + h(R.obid) + '"><td class="nv-c0">' + (open ? "\u25BE" : "\u25B8") + "</td><td>" + h(R.no) + "</td><td>" + h(R.title) + (pills ? " " + pills : "") + "</td><td>" + (R.year ? h(R.year) : dash) +
      "</td><td>" + fmtList(a, 3, hit && (isPart ? null : hit.model)) + "</td><td>" + fmtList(b, 3, hit && hit.suffix) + "</td><td>" + oth + "</td><td>" + checkCell(R) + "</td><td>" + must + "</td><td>" + (person(R.modifiedBy) ? h(person(R.modifiedBy)) : dash) + "</td><td>" + (R.modified ? h(String(R.modified).slice(0, 16)) : dash) + "</td></tr>";
    if (open) {
      const full = (arr, label, kind, hh) => (arr && arr.length) ? '<div class="nv-row"><span class="nv-k">' + label + "</span><span>" + chips(arr, kind, hh) + "</span></div>" : "";
      let body = '<div class="nv-box"><div class="nv-sh">' + (hit ? "Applies to \u00B7 green = the pattern this model matched" : "Applies to") + "</div>" +
        (isPart ? full(sc.partNo, "Part No", "partNo") + full(sc.classCode, "Class code", "model") + full(sc.spec, "Spec", "spec") : full(sc.model, "Model", "model", hit && hit.model) + full(sc.suffix, "Suffix", "suffix", hit && hit.suffix)) +
        OTHER.map((k) => full(sc[k[0]], k[1], "oth", hit && hit[k[0]])).join("") + "</div>";
      if (R.description) body += '<div class="nv-desc">' + h(R.description) + "</div>";
      if (R.logic) body += '<div class="nv-box"><div class="nv-sh">' + (isPart ? "Rule under part \u2014 then check" : "Then check") + "</div>" + logicHtml(R) + '<div class="nv-meta">' + (person(R.modifiedBy) ? "Edited by " + h(person(R.modifiedBy)) + " \u00B7 " : "") + (R.modified ? h(R.modified) + " \u00B7 " : "") + (R.site ? "site " + h(R.site) + " \u00B7 " : "") + (R.combos ? R.combos + " pattern rows \u00B7 " : "") + '<button class="nv-link" data-act="copy" data-obid="' + h(R.obid) + '">Copy as text</button></div></div>';
      else if (S.loading.has(R.obid)) body += '<div class="nv-box">' + muted("Loading logic\u2026") + "</div>";
      else body += '<div class="nv-box">' + (S.dErr.has(R.obid) ? '<span class="nv-bad">' + h(S.dErr.get(R.obid)) + "</span> " : muted("Logic was not read yet. ")) + '<button class="btn-light nv-sm" data-act="load" data-obid="' + h(R.obid) + '">Read it from NPDM now</button></div>';
      o += '<tr class="nv-dr"><td></td><td colspan="' + COLS.length + '">' + body + "</td></tr>";
    }
    return o;
  }
  function tableHtml(rows, g) {
    const G = g ? S.G[g] : null;
    const th = '<th class="nv-c0"></th>' + COLS.map((c) => {
      const f = G && FILTERABLE[c[0]], on = f && G.filters[c[0]];
      return "<th>" + h(c[1]) + (f ? ' <span class="th-ic' + (on ? " active" : "") + '" data-act="fic" data-k="' + c[0] + '" title="Filter ' + h(c[1]) + '">' + FUNNEL + "</span>" : "") + "</th>";
    }).join("");
    return '<div class="rule-scroll nv-scroll' + (G && G.loading ? " nv-busy" : "") + '" style="overflow-x:auto;"><table class="rule-table nv-table"><thead><tr>' + th + "</tr></thead><tbody>" + rows.map(rowHtml).join("") + "</tbody></table></div>";
  }
  function copyText(R0) {
    const R = view(R0), sc = R.scope || {}, L = (k, n) => (sc[k] && sc[k].length ? n + ": " + sc[k].map(nt).join(", ") + "\n" : "");
    return "#" + R.no + " " + R.title + " [" + (GNAME[R.bizGroup] || R.bizGroup) + (R.year ? ", " + R.year : "") + "]\n" + L("model", "Model") + L("suffix", "Suffix") + L("product", "Product group") + L("partNo", "Part No") + L("spec", "Spec") +
      "Check: " + logicHead(((R.logic || [])[0] || {}).logicType, R.type) + "\n" + (R.logic || []).map((x, i) => " " + (i + 1) + ". " + rowText(x)).join("\n");
  }

  // ---------- sync card + run log ----------
  const isRunning = () => !!S.job && (S.job.status === "running" || S.job.status === "stopping");
  function autoStatus() {
    const A = S.auto; if (!A) return "\u2026";
    const c = A.cfg || {}, st = A.state;
    if (!c.enabled) return "Off";
    if (!A.baseline) return "Waiting for a first manual Sync";
    if (st && st.lastAt) return "Last auto run " + wib(st.lastAt) + " WIB \u00B7 " + h(st.status) + (st.status === "error" && st.attempts < 3 ? " \u00B7 will try again" : "") + (st.counts ? " \u00B7 " + num(st.counts.ok) + " read, " + num(st.counts.skipped) + " unchanged" : "");
    return "Starts the first time anyone uses PRISM after " + String(c.hour).padStart(2, "0") + ":00 WIB";
  }
  function syncHtml() {
    const j = S.job, run = isRunning(), admin = isAdmin(), s = S.sync, tabG = GNAME[S.tab] ? S.tab : "", dis = (!admin || run) ? " disabled" : "", adis = admin ? "" : " disabled";
    const opt = (v, cur, t) => '<option value="' + v + '"' + (cur === v ? " selected" : "") + ">" + h(t) + "</option>";
    const Y = new Date().getFullYear(), tot = Object.keys(S.counts || {}).reduce((a, k) => a + (S.counts[k] || 0), 0);
    const last = S.last, A = S.auto, c = (A && A.cfg) || { enabled: true, hour: 6, years: "recent" };
    const status = run ? "Sync is running\u2026" : last ? "Last sync " + wib(last.endedAt) + " WIB \u00B7 " + h(last.by) + " \u00B7 " + h(last.status) + (last.counts ? " \u00B7 " + num(last.counts.total) + " rules read" : "") : (tot ? "No sync recorded yet" : "Never synced");
    const par = [4, 6, 8, 10, 12].map((n) => opt(String(n), String(s.par), n + (n === 8 ? " (default)" : n === 12 ? " (fastest)" : ""))).join("");
    const hours = Array.from({ length: 24 }, (_, i) => opt(String(i), String(c.hour), String(i).padStart(2, "0") + ":00")).join("");
    return '<div class="rule-card nv-sync"><div class="rule-card-head"><h3>Sync from NPDM <span class="nv-sub">' + h(num(tot)) + " rules stored in PRISM</span></h3><div class=\"rule-card-actions\">" +
      (run ? '<button class="btn-light" data-act="scancel"' + (j.status === "stopping" ? " disabled" : "") + ">" + (j.status === "stopping" ? "Stopping\u2026" : "\u25A0 Cancel") + "</button>" : "") +
      '<button class="btn-dark" data-act="sync"' + dis + ' title="' + (admin ? "Read the rules from NPDM and store them in PRISM" : "Only an admin can sync") + '">' + (run ? "Syncing\u2026" : "\u21BB Sync") + "</button></div></div>" +
      '<div class="rule-row"><div class="rule-field"><label>Groups</label><select id="nvSG"' + dis + ">" + (tabG ? opt("cur", s.groups, GNAME[tabG] + " only") : "") + opt("all", s.groups, "All groups") + "</select></div>" +
      '<div class="rule-field"><label>Years</label><select id="nvSY"' + dis + ">" + opt("recent", s.years, (Y - 1) + "\u2013" + (Y + 1)) + opt("cur", s.years, Y + " only") + opt("all", s.years, "All years (slow)") + "</select></div>" +
      '<div class="rule-field"><label>Mode</label><select id="nvSM"' + dis + ">" + opt("changed", s.mode, "Changed rules only") + opt("full", s.mode, "Read everything again") + "</select></div>" +
      '<div class="rule-field"><label>Parallel requests</label><select id="nvSP"' + dis + ' title="How many NPDM requests run at the same time (list pages and rule details)">' + par + "</select></div>" +
      '<div class="rule-field nv-wide"><label>Status</label><div class="nv-status">' + status + "</div></div></div>" +
      '<div class="rule-row nv-row2"><div class="rule-field"><label>Auto sync (daily)</label><select id="nvAU"' + adis + ">" + opt("1", c.enabled ? "1" : "0", "On") + opt("0", c.enabled ? "1" : "0", "Off") + "</select></div>" +
      '<div class="rule-field"><label>Starts after (WIB)</label><select id="nvAH"' + adis + ">" + hours + "</select></div>" +
      '<div class="rule-field"><label>Auto years</label><select id="nvAY"' + adis + ">" + opt("recent", c.years, (Y - 1) + "\u2013" + (Y + 1)) + opt("cur", c.years, Y + " only") + "</select></div>" +
      '<div class="rule-field nv-wide nv-skip"><label>Auto sync status</label><div class="nv-status">' + autoStatus() + "</div></div></div>" +
      '<div class="nv-hint">Reads the rule list per group and year (<b>' + h(s.par) + "</b> pages at a time), then the logic of each rule. Rules that did not change since the last sync are skipped. You can cancel at any time: what was already read stays saved. " +
      "<b>Auto sync</b> only reads new or changed rules, only for the groups already stored, and starts the first time anyone uses PRISM after the chosen hour (PRISM has no NPDM sign-in of its own, so it uses that person's NPDM session)." + (admin ? "" : " <b>View only: ask an admin to run or change the sync.</b>") + "</div></div>" + logHtml();
  }
  function logHtml() {
    const j = S.job; if (!j || j.status === "idle" || S.hideLog === j.id) return "";
    const c = j.counts, run = isRunning(), card = (k, l, v) => '<div class="m-lc m-lc-' + k + '"><span>' + l + "</span><b>" + num(v) + "</b></div>";
    const cls = j.status === "stopped" || j.status === "stopping" ? "stopped" : run ? "running" : (j.status === "error" || c.fail || j.message) ? "warn" : "done";
    const state = j.status === "stopping" ? "Stopping\u2026" : run ? "Running" : j.status === "stopped" ? "Stopped" : j.status === "error" ? "Failed" : "Finished";
    const items = (j.items || []).filter((i) => !S.failOnly || i.st === "fail").slice().reverse().slice(0, 200);
    const sc = j.opts ? (j.opts.groups || []).map((g) => GNAME[g]).join(", ") + " \u00B7 " + (j.opts.yearsKind === "all" ? "all years" : (j.opts.years || []).join(", ")) : "";
    return '<div class="m-log nv-logcard"><div class="m-log-head"><div class="m-log-title"><span class="m-log-ic">\u2699</span>NPDM validation sync <span class="m-log-sub">' + h(j.by) + " \u00B7 " + h(wib(j.startedAt)) + " \u00B7 " + h(sc) + '</span></div>' +
      '<div class="m-log-tools"><button type="button" class="m-link" data-act="logclear"' + (run ? " disabled" : "") + ' title="Hide this log (a running sync cannot be hidden)">Clear log</button></div></div>' +
      (j.message ? '<div class="nv-err">' + h(j.message) + "</div>" : "") +
      '<div class="m-log-stats">' + card("total", "Total", c.total) + card("ok", "Success", c.ok) + card("fail", "Fail", c.fail) + card("skip", "Skipped", c.skipped) + card("rem", "Remaining", c.remaining) + "</div>" +
      '<div class="m-log-prog ' + cls + '"><div class="m-log-bar"><i style="width:' + (Number(j.pct) || 0) + '%"></i></div><b>' + (Number(j.pct) || 0) + '%</b><span class="m-log-state">' + state + " \u00B7 " + dur(j.elapsedMs) + (j.step ? " \u00B7 " + h(j.step) : "") + "</span>" +
      '<span class="m-log-btns"><label class="m-ck"><input type="checkbox" id="nvFail"' + (S.failOnly ? " checked" : "") + "/> Failed only</label>" +
      '<button type="button" class="btn-light m-sm" data-act="scancel"' + (j.status === "running" ? "" : " disabled") + ">" + (j.status === "stopping" ? "Stopping\u2026" : "\u25A0 Cancel") + "</button></span></div>" +
      '<div class="nv-loglist">' + (items.length ? items.map((i) => '<div class="nv-ll nv-ll-' + h(i.st) + '"><span class="nv-ll-t">' + h(wibTime(i.t)) + '</span><i class="nv-ll-d"></i><b>' + h(i.m) + '</b><span class="nv-ll-m">' + h(i.msg) + "</span></div>").join("") : '<div class="nv-empty">No lines.</div>') + "</div></div>";
  }
  function drawSync() { if (eSync) eSync.innerHTML = syncHtml(); }

  // ---------- tabs + body ----------
  function drawTabs() {
    if (!eTabs) return;
    const t = (id, label) => '<button class="rule-tab' + (S.tab === id ? " active" : "") + '" data-act="tab" data-t="' + id + '">' + label + "</button>";
    eTabs.innerHTML = '<div class="rule-tabs">' + GROUPS.map((g) => t(g[0], h(g[1]) + (S.counts && S.counts[g[0]] != null ? ' <span class="nv-cnt">' + num(S.counts[g[0]]) + "</span>" : ""))).join("") + t("M", "By model") + t("G", "Rule Gap") + "</div>";
  }
  function pagerHtml(G) {
    const pages = Math.max(1, Math.ceil(G.total / G.size)), from = G.total ? (G.page - 1) * G.size + 1 : 0, to = Math.min(G.total, G.page * G.size);
    return '<div class="nv-pager"><span class="nv-pinfo">' + (G.total ? "Showing " + num(from) + " to " + num(to) + " of " + num(G.total) + " entries" : "Showing 0 entries") + '</span><span class="nv-pctl"><span>Page ' + G.page + " of " + num(pages) + '</span><button class="btn-light nv-pb" data-act="pg" data-d="-1"' + (G.page <= 1 ? " disabled" : "") + '>\u2039</button><button class="btn-light nv-pb" data-act="pg" data-d="1"' + (G.page >= pages ? " disabled" : "") + '>\u203A</button><select id="nvSize" class="nv-size">' +
      [25, 50, 100, 200].map((n) => '<option value="' + n + '"' + (G.size === n ? " selected" : "") + ">" + n + " / page</option>").join("") + "</select></span></div>";
  }
  function bodyGroup() {
    const g = S.tab, G = S.G[g], fl = Object.keys(G.filters).filter((k) => G.filters[k]);
    const lab = {}; COLS.forEach((c) => { lab[c[0]] = c[1]; });
    let o = '<div class="rule-list"><div class="panel-head"><h3>All ' + GNAME[g] + ' Rules <span class="filter-tag">' + (G.loaded ? num(G.total) : "\u2026") + '</span></h3><div class="nv-htools">' +
      '<label class="nv-ck" title="NPDM writes % where PRISM writes *"><input type="checkbox" id="nvNot"' + (S.notation ? " checked" : "") + "/> NPDM notation (%)</label>" +
      '<select id="nvType" class="nv-sel"><option value="">All rules</option><option value="MODEL"' + (G.type === "MODEL" ? " selected" : "") + '>Model rules</option><option value="PART"' + (G.type === "PART" ? " selected" : "") + ">Part rules</option></select>" +
      '<button class="show-inactive-toggle" data-act="inactive">' + (G.inactive ? "Hide inactive" : "Show inactive") + "</button></div></div>" +
      '<div class="panel-search" style="margin-bottom:10px;"><span class="search-icon"><svg class="svg-ic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg></span>' +
      '<input type="text" id="nvF" value="' + h(G.q) + '" placeholder="Search... (* and _ wildcards supported)" style="flex:1;border:1px solid #e3e5ea;border-radius:8px;padding:8px 12px;font-size:12.5px;outline:none;" /></div>';
    if (fl.length) o += '<div class="nv-fchips">' + fl.map((k) => '<span class="nv-fchip" data-act="fclear" data-k="' + k + '" title="Remove this filter">' + h(lab[k]) + ": " + h(G.filters[k]) + " \u2715</span>").join("") + '<button class="nv-link" data-act="fclearall">Clear all filters</button></div>';
    if (G.err) o += '<div class="nv-err">' + h(G.err) + ' <button class="btn-light nv-sm" data-act="retry">Try again</button></div>';
    if (!G.loaded && G.loading) o += '<div class="nv-empty">Loading ' + GNAME[g] + " rules\u2026</div>";
    else if (G.loaded) {
      const filtered = !!(G.q || G.type || fl.length);
      if (!G.rows.length) o += '<div class="nv-empty">' + (filtered ? "No rule matches." : "No " + GNAME[g] + " rules are stored in PRISM yet. " + (isAdmin() ? "Choose the scope above and click <b>Sync</b>." : "Ask an admin to run the sync.")) + "</div>";
      else o += tableHtml(G.rows, g);
      o += pagerHtml(G);
    }
    return o + "</div>";
  }
  function bodyModel() {
    const M = S.m;
    let o = '<div class="rule-list"><div class="panel-head"><h3>Rules NPDM applies to a model <span class="nv-sub">live from NPDM</span></h3></div><div class="nv-bar"><input id="nvQ" class="nv-in nv-grow" placeholder="Model.Suffix, e.g. 100MRGB95CU.KUSFLJR  (or a prefix like 100MRGB95CU)" value="' + h(M.q) + '"><span class="nv-grp">' +
      GROUPS.map((x) => '<button class="nv-tog' + (M.groups.has(x[0]) ? " on" : "") + '" data-act="mgrp" data-g="' + x[0] + '">' + x[1] + "</button>").join("") + '</span><button class="btn-dark" data-act="find"' + (M.busy ? " disabled" : "") + ">" + (M.busy ? "Searching\u2026" : "Find rules") + "</button></div>";
    if (M.err) o += '<div class="nv-err">' + h(M.err) + "</div>";
    if (M.cands) o += '<div class="nv-cands"><div class="nv-sh">' + M.cands.length + " models found. Pick one:</div>" + M.cands.map((c, i) => '<button class="nv-cand" data-act="pick" data-i="' + i + '">' + h(c.names) + " <span>" + h(c.states) + "</span></button>").join("") + "</div>";
    if (M.model) {
      o += '<div class="nv-info"><b>' + h(M.model.names) + "</b> \u2014 " + M.rules.length + " rules apply. Green = the pattern this model matched.</div>";
      GROUPS.forEach((x) => { const list = M.rules.filter((r) => r.bizGroup === x[0]); if (list.length) o += '<div class="panel-head nv-gh"><h3>' + x[1] + ' <span class="filter-tag">' + list.length + "</span></h3></div>" + tableHtml(list, null); });
      if (!M.rules.length) o += '<div class="nv-empty">NPDM returned no rule for this model in the selected groups.</div>';
    }
    return o + "</div>";
  }
  function drawBody() { if (!eBody) return; keepFocus(() => { eBody.innerHTML = S.tab === "G" ? (window.NpdmIval && window.NpdmIval.gapHtml ? window.NpdmIval.gapHtml() : "") : (S.tab === "M" ? bodyModel() : bodyGroup()); }); }
  function draw() { if (!root || root.hidden) return; drawTabs(); drawSync(); drawBody(); }

  // ---------- data ----------
  async function loadGroup(g) {
    const G = S.G[g], seq = ++G.seq; G.loading = true; G.err = ""; if (S.tab === g) drawBody();
    try {
      const j = await post("/rules", { group: g, q: G.q, type: G.type, filters: G.filters, inactive: G.inactive, page: G.page, size: G.size });
      if (seq !== G.seq) return;
      G.rows = j.rows || []; G.total = j.total || 0; G.loaded = true;
      if (j.counts) S.counts = j.counts; if (j.last) S.last = j.last; if (j.auto) S.auto = j.auto; if (j.job) { S.job = j.job; if (isRunning()) startPoll(); }
    } catch (e) { if (seq === G.seq) G.err = e.message; }
    if (seq === G.seq) { G.loading = false; draw(); }
  }
  async function loadDetail(obid) {
    if (S.det.has(obid) || S.loading.has(obid)) return;
    S.loading.add(obid); S.dErr.delete(obid);
    try { S.det.set(obid, await post("/detail", { obid: obid })); } catch (e) { S.dErr.set(obid, e.message); }
    S.loading.delete(obid); drawBody();
  }
  async function loadMany(list) {
    const q = list.map((r) => r.obid).filter((o) => !S.det.has(o) && !S.loading.has(o)); let i = 0;
    const worker = async () => { while (i < q.length) await loadDetail(q[i++]); };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }
  async function findModel(pick) {
    const M = S.m; M.busy = true; M.err = ""; if (!pick) M.cands = null; drawBody();
    try {
      const j = await post("/by-model", { q: M.q, groups: Array.from(M.groups), obid: pick && pick.obid, names: pick && pick.names });
      if (j.candidates) { M.cands = j.candidates; M.model = null; M.rules = []; }
      else { M.cands = null; M.model = j.model; M.rules = j.rules; j.rules.forEach((r) => S.open.delete(r.obid)); M.busy = false; drawBody(); await loadMany(j.rules); }
    } catch (e) { M.err = e.message; M.model = null; M.rules = []; }
    M.busy = false; drawBody();
  }
  function startPoll() { if (pollT) return; pollT = setInterval(pollOnce, 1500); }
  function stopPoll() { if (pollT) clearInterval(pollT); pollT = 0; }
  async function pollOnce() {
    if (!root || root.hidden) { stopPoll(); return; }
    try {
      const j = await getj("/sync/status"), was = isRunning(), prev = S.counts || {};
      S.job = j.job; if (j.last) S.last = j.last; if (j.counts) S.counts = j.counts; if (j.auto) S.auto = j.auto;
      drawSync(); drawTabs();
      const tg = GNAME[S.tab] ? S.tab : "";   // the list fills up while the sync runs (every few seconds, when the stored count moved)
      if (isRunning() && tg && S.G[tg].loaded && !S.G[tg].loading && (S.counts[tg] || 0) !== (prev[tg] || 0) && Date.now() - lastReload > 6000) { lastReload = Date.now(); loadGroup(tg); }
      if (!isRunning()) { stopPoll(); if (was) { toast(S.job.status === "done" ? "NPDM sync finished." : "NPDM sync " + S.job.status + ".", S.job.status === "done"); Object.keys(S.G).forEach((g) => { S.G[g].loaded = false; }); loadGroup(GNAME[S.tab] ? S.tab : "L"); } }
    } catch (_) { /* transient: try again on the next tick */ }
  }
  async function doSync() {
    if (!isAdmin()) { toast("Only an admin can run the sync.", false); return; }
    const s = S.sync, tabG = GNAME[S.tab] ? S.tab : "L", groups = s.groups === "all" || !GNAME[S.tab] ? ["L", "B", "P"] : [tabG];
    if ((groups.length > 1 || s.years === "all") && !confirm("This reads many pages from NPDM and can take a long time. You can cancel it at any moment. Start?")) return;
    try {
      const j = await post("/sync/start", { groups: groups, years: s.years, full: s.mode === "full", par: Number(s.par) || 8, by: me() });
      S.job = j.job; S.hideLog = ""; drawSync(); startPoll();
    } catch (e) { toast(e.message, false); }
  }
  async function saveAuto(patch) {
    if (!isAdmin()) { toast("Only an admin can change the auto sync.", false); return; }
    try { const j = await post("/sync/auto", patch); S.auto = j.auto; drawSync(); toast("Auto sync saved.", true); }
    catch (e) { toast(e.message, false); try { S.auto = (await getj("/sync/status")).auto; } catch (_) {} drawSync(); }
  }
  async function doCancel() {
    try { const j = await post("/sync/cancel", {}); S.job = j.job; drawSync(); } catch (e) { toast(e.message, false); }
  }

  // ---------- column filter popover (PRISM's own #colpop) ----------
  function setFilter(key, v) { const G = S.G[S.tab]; if (v) G.filters[key] = v; else delete G.filters[key]; G.page = 1; loadGroup(S.tab); }
  function openFilter(icon, key) {
    const G = S.G[S.tab], lab = (COLS.find((c) => c[0] === key) || [0, key])[1];
    if (typeof closeColPop !== "function" || typeof positionPop !== "function" || !document.getElementById("colpop")) {
      const v = prompt("Filter " + lab + " (* = any characters, empty = clear)", G.filters[key] || ""); if (v !== null) setFilter(key, v.trim()); return;
    }
    closeColPop();
    const pop = document.getElementById("colpop"); pop.onclick = (e) => e.stopPropagation();
    pop.innerHTML = '<input type="text" id="cpText" placeholder="Filter ' + h(lab) + '... (* and _ ok)" value="' + h(G.filters[key] || "") + '"/><div class="hint">Wildcards: * (any), _ (one character). Matches anywhere in the text.</div><div class="foot"><button id="cpClear">Clear</button><button class="apply" id="cpApply">Apply</button></div>';
    positionPop(pop, icon, () => { const t = document.getElementById("cpText"); if (t) t.focus(); });
    const apply = () => { const v = (document.getElementById("cpText").value || "").trim(); closeColPop(); setFilter(key, v); };
    document.getElementById("cpApply").addEventListener("click", apply);
    document.getElementById("cpClear").addEventListener("click", () => { closeColPop(); setFilter(key, ""); });
    document.getElementById("cpText").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
  }

  // ---------- events ----------
  function findRule(obid) { return S.m.rules.find((r) => r.obid === obid) || ["L", "B", "P"].map((g) => S.G[g].rows.find((r) => r.obid === obid)).find(Boolean) || null; }
  function onClick(e) {
    const a = e.target.closest("[data-act]"); if (!a) return;
    const act = a.getAttribute("data-act"), obid = a.getAttribute("data-obid"), G = S.G[S.tab] || null;
    if (act === "tab") { S.tab = a.getAttribute("data-t"); draw(); if (GNAME[S.tab] && !S.G[S.tab].loaded && !S.G[S.tab].loading) loadGroup(S.tab); }
    else if (act === "sync") doSync();
    else if (act === "scancel") doCancel();
    else if (act === "logclear") { if (S.job) { S.hideLog = S.job.id; drawSync(); } }
    else if (act === "fic") { e.stopPropagation(); openFilter(a, a.getAttribute("data-k")); }
    else if (act === "fclear") { setFilter(a.getAttribute("data-k"), ""); }
    else if (act === "fclearall") { G.filters = {}; G.page = 1; loadGroup(S.tab); }
    else if (act === "inactive") { G.inactive = !G.inactive; G.page = 1; loadGroup(S.tab); }
    else if (act === "retry") loadGroup(S.tab);
    else if (act === "pg") { G.page = Math.max(1, G.page + Number(a.getAttribute("data-d"))); loadGroup(S.tab); }
    else if (act === "toggle") { if (e.target.closest("button,a,input,select,.nv-more")) return; if (S.open.has(obid)) S.open.delete(obid); else S.open.add(obid); drawBody(); }
    else if (act === "load") loadDetail(obid);
    else if (act === "copy") { const r = findRule(obid); const t = r ? copyText(r) : ""; (window.PM_copy ? window.PM_copy(t) : Promise.reject()).then(function () { a.textContent = "Copied"; }, function () { a.textContent = "Press Ctrl+C"; });   /* PM_copy: 3 steps, never says Copied when it failed */ }
    else if (act === "mgrp") { const g = a.getAttribute("data-g"); if (S.m.groups.has(g)) { if (S.m.groups.size > 1) S.m.groups.delete(g); } else S.m.groups.add(g); drawBody(); }
    else if (act === "find") { const el = document.getElementById("nvQ"); if (el) S.m.q = el.value; findModel(null); }
    else if (act === "pick") findModel(S.m.cands[Number(a.getAttribute("data-i"))]);
  }
  function onInput(e) {
    const id = e.target.id;
    if (id === "nvQ") S.m.q = e.target.value;
    else if (id === "nvF") { const G = S.G[S.tab]; G.q = e.target.value; clearTimeout(qT); qT = setTimeout(() => { G.page = 1; loadGroup(S.tab); }, 350); }
  }
  function onChange(e) {
    const id = e.target.id, G = S.G[S.tab] || null;
    if (id === "nvType") { G.type = e.target.value; G.page = 1; loadGroup(S.tab); }
    else if (id === "nvSize") { G.size = parseInt(e.target.value, 10) || 50; G.page = 1; loadGroup(S.tab); }
    else if (id === "nvNot") { S.notation = !!e.target.checked; store.set("nvNot", S.notation ? "1" : "0"); drawBody(); }
    else if (id === "nvSG") S.sync.groups = e.target.value;
    else if (id === "nvSY") S.sync.years = e.target.value;
    else if (id === "nvSM") S.sync.mode = e.target.value;
    else if (id === "nvSP") { S.sync.par = e.target.value; store.set("nvPar", S.sync.par); drawSync(); }
    else if (id === "nvAU") saveAuto({ enabled: e.target.value === "1" });
    else if (id === "nvAH") saveAuto({ hour: Number(e.target.value) });
    else if (id === "nvAY") saveAuto({ years: e.target.value });
    else if (id === "nvFail") { S.failOnly = !!e.target.checked; drawSync(); }
  }
  function onKey(e) {
    if (e.key !== "Enter") return;
    if (e.target.id === "nvQ") { S.m.q = e.target.value; findModel(null); }
    else if (e.target.id === "nvF") { clearTimeout(qT); const G = S.G[S.tab]; G.q = e.target.value; G.page = 1; loadGroup(S.tab); }
  }

  // PRISM palette: ink #30304b, muted #5f656d, line #e3e5ea, blue #3f7cf0, accent #b40e4d, teal #0d9488, orange #e07020.
  // Only what PRISM's own CSS does not cover is styled here; the tabs, cards, table and buttons come from methods.css / styles.css.
  const CSS = "#npdmValRoot[hidden]{display:none}#npdmValRoot{padding:22px 26px 40px;overflow:auto;height:100%;box-sizing:border-box;color:#30304b;font-size:12.5px}" +
    "#npdmValRoot .nv-top{display:flex;align-items:baseline;gap:12px;margin:0 0 12px}#npdmValRoot .nv-top h2{margin:0;font-size:20px;font-weight:700}#npdmValRoot .nv-top span{color:#5f656d;font-size:12px}" +
    "#npdmValRoot .nv-cnt{font-size:10.5px;font-weight:600;color:#5f656d;background:#eef0f3;border-radius:20px;padding:1px 8px;margin-left:5px}#npdmValRoot .nv-sub{font-size:11.5px;font-weight:500;color:#5f656d;margin-left:6px}" +
    "#npdmValRoot .rule-card.nv-sync{margin-bottom:14px}#npdmValRoot .nv-wide{min-width:260px;flex:2}#npdmValRoot .nv-status{padding:7px 0;font-size:12.5px;color:#30304b}#npdmValRoot .nv-row2{margin-top:8px;padding-top:8px;border-top:1px dashed #e3e5ea}#npdmValRoot .nv-hint{margin-top:8px;font-size:11.5px;color:#5f656d;line-height:1.5}" +
    "#npdmValRoot .nv-logcard{margin:0 0 16px;border:1px solid #e3e5ea;border-radius:12px;background:#fff}#npdmValRoot .m-link[disabled]{opacity:.4;cursor:default}" +
    "#npdmValRoot .nv-loglist{max-height:210px;overflow:auto;border:1px solid #eef0f3;border-radius:9px;background:#fbfcfd}#npdmValRoot .nv-ll{display:flex;gap:8px;align-items:baseline;padding:4px 10px;border-bottom:1px solid #f1f3f6;font-size:12px}#npdmValRoot .nv-ll:last-child{border-bottom:0}" +
    "#npdmValRoot .nv-ll-t{color:#9298a0;font-variant-numeric:tabular-nums}#npdmValRoot .nv-ll-d{width:8px;height:8px;border-radius:50%;background:#9298a0;flex:0 0 8px;align-self:center}#npdmValRoot .nv-ll-ok .nv-ll-d{background:#0d9488}#npdmValRoot .nv-ll-fail .nv-ll-d{background:#b40e4d}#npdmValRoot .nv-ll-fail .nv-ll-m{color:#b40e4d}#npdmValRoot .nv-ll-m{color:#5f656d;word-break:break-word}" +
    "#npdmValRoot .nv-htools{display:flex;gap:10px;align-items:center;flex-wrap:wrap}#npdmValRoot .nv-ck{display:inline-flex;gap:5px;align-items:center;font-size:12px;color:#5f656d;cursor:pointer}#npdmValRoot .nv-sel{border:1px solid #e3e5ea;border-radius:7px;padding:6px 9px;font-size:12px;background:#fff;color:#30304b}" +
    "#npdmValRoot .nv-fchips{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 10px}#npdmValRoot .nv-fchip{font-size:11.5px;background:#fde7ef;color:#b40e4d;border-radius:20px;padding:2px 10px;cursor:pointer}" +
    "#npdmValRoot .nv-scroll.nv-busy{opacity:.5;pointer-events:none}#npdmValRoot .nv-table td{white-space:normal;word-break:break-word;vertical-align:top;max-width:340px}#npdmValRoot .nv-table th{white-space:nowrap}#npdmValRoot .nv-c0{width:22px;color:#9298a0;text-align:center;padding-left:6px!important;padding-right:0!important}" +
    "#npdmValRoot .nv-tr{cursor:pointer}#npdmValRoot .nv-tr.open td{background:#f4f7fe}#npdmValRoot .nv-dash,#npdmValRoot .nv-mut{color:#9298a0}#npdmValRoot .nv-sl{color:#c2c7d0;margin:0 1px}#npdmValRoot .nv-more{color:#3f7cf0;font-size:11px;cursor:help;white-space:nowrap}#npdmValRoot .nv-hit{color:#0f766e;background:#ecfdf5;border-radius:4px;padding:0 3px}" +
    "#npdmValRoot .nv-o{margin-bottom:2px}#npdmValRoot .nv-o i{font-style:normal;color:#9298a0;font-size:10.5px}#npdmValRoot .nv-pill{font-size:10px;font-weight:600;border:1px solid #e3e5ea;border-radius:20px;padding:0 7px;margin-left:4px;color:#5f656d;background:#f7f8fa;vertical-align:1px}#npdmValRoot .nv-pp{background:#fff1e7;border-color:#f6d3b8;color:#a8530f}#npdmValRoot .nv-pm{background:#feeff5;border-color:#f6c9db;color:#b40e4d}" +
    "#npdmValRoot .nv-chk{font-size:10px;text-transform:uppercase;letter-spacing:.03em;color:#5f656d;margin-bottom:3px;font-weight:700}#npdmValRoot .nv-pn{display:inline-block;font-family:ui-monospace,Consolas,monospace;font-size:11px;background:#fff1e7;border:1px solid #f6d3b8;border-radius:6px;padding:0 6px;margin:0 3px 3px 0}#npdmValRoot .nv-pn i{font-style:normal;color:#a8530f}" +
    "#npdmValRoot .nv-dr td{background:#f4f7fe!important;padding:4px 12px 14px;white-space:normal}#npdmValRoot .nv-box{background:#fff;border:1px solid #e3e5ea;border-radius:10px;padding:9px 14px 11px;margin-top:8px}#npdmValRoot .nv-sh{font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;color:#9298a0;margin:2px 0 6px;font-weight:700}" +
    "#npdmValRoot .nv-row{display:flex;gap:8px;align-items:baseline;margin:4px 0}#npdmValRoot .nv-k{flex:0 0 90px;color:#5f656d}#npdmValRoot .nv-chip{display:inline-block;font-family:ui-monospace,Consolas,monospace;font-size:11.5px;border-radius:6px;padding:1px 7px;margin:0 4px 3px 0;background:#eef0f3;border:1px solid #e3e5ea}" +
    "#npdmValRoot .nv-model{background:#ebf2fe;border-color:#cfdffc}#npdmValRoot .nv-suffix{background:#f3edfb;border-color:#e0d3f3}#npdmValRoot .nv-partNo{background:#fff1e7;border-color:#f6d3b8}#npdmValRoot .nv-spec{background:#feeff5;border-color:#f6c9db}#npdmValRoot .nv-chip.hit{background:#ecfdf5;border-color:#0d9488;color:#0f766e;font-weight:700}" +
    "#npdmValRoot .nv-desc{margin-top:8px;padding:8px 12px;background:#fff1e7;border-radius:8px;color:#a8530f;white-space:pre-wrap}#npdmValRoot .nv-lhead{font-weight:700;margin-bottom:4px}#npdmValRoot .nv-logic{margin:0;padding-left:22px}#npdmValRoot .nv-logic li{margin:5px 0;line-height:1.55}#npdmValRoot .nv-dot{margin:0 7px;color:#c9ced6}#npdmValRoot .nv-meta{margin-top:8px;color:#9298a0;font-size:11px}" +
    "#npdmValRoot .nv-link{border:0;background:none;color:#3f7cf0;cursor:pointer;padding:0 2px;font-size:12px}#npdmValRoot .nv-link:hover{text-decoration:underline}#npdmValRoot .nv-sm{padding:4px 11px;font-size:12px}#npdmValRoot .nv-bad,#npdmValRoot .nv-err{color:#b40e4d}" +
    "#npdmValRoot .nv-err{background:#feeff5;border:1px solid #f6c9db;border-radius:8px;padding:8px 12px;margin:8px 0}#npdmValRoot .nv-empty{padding:28px;text-align:center;color:#9298a0}#npdmValRoot .nv-info{color:#5f656d;margin:2px 0 10px}" +
    "#npdmValRoot .nv-pager{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:12px;color:#5f656d;font-size:12px;flex-wrap:wrap}#npdmValRoot .nv-pctl{display:inline-flex;gap:8px;align-items:center}#npdmValRoot .nv-pb{padding:4px 11px}#npdmValRoot .nv-pb[disabled],#npdmValRoot .btn-dark[disabled],#npdmValRoot .btn-light[disabled]{opacity:.45;cursor:default}#npdmValRoot .nv-size{border:1px solid #e3e5ea;border-radius:7px;padding:5px 8px;font-size:12px;background:#fff}" +
    "#npdmValRoot .nv-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}#npdmValRoot .nv-in{border:1px solid #e3e5ea;border-radius:8px;padding:8px 12px;font-size:12.5px;outline:none}#npdmValRoot .nv-grow{flex:1;min-width:300px}#npdmValRoot .nv-grp{display:inline-flex;gap:6px}" +
    "#npdmValRoot .nv-tog{border:1px solid #e3e5ea;background:#fff;border-radius:20px;padding:5px 12px;cursor:pointer;color:#9298a0;font-size:12px}#npdmValRoot .nv-tog.on{color:#30304b;border-color:#3f7cf0;background:#ebf2fe;font-weight:600}" +
    "#npdmValRoot .nv-cands{display:flex;flex-direction:column;gap:4px;margin-bottom:10px}#npdmValRoot .nv-cand{text-align:left;border:1px solid #e3e5ea;background:#fff;border-radius:8px;padding:7px 12px;cursor:pointer;color:#30304b}#npdmValRoot .nv-cand span{color:#5f656d;margin-left:8px}#npdmValRoot .nv-gh{margin:16px 0 8px}";

  function ensureRoot() {
    if (root) return root;
    const sec = document.getElementById("view-placeholder"); if (!sec) return null;
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    const mk = (cls, id) => { const d = document.createElement("div"); if (cls) d.className = cls; if (id) d.id = id; return d; };
    root = mk("", "npdmValRoot"); root.hidden = true;
    eHead = mk("nv-top"); eHead.innerHTML = "<h2>NPDM Validation Rule</h2><span>NPDM's validation rules, stored in PRISM. <b>%</b> is shown as <b>*</b>; <b>_</b> = one character; an empty factor = no restriction.</span>";
    eTabs = mk(); ePanel = mk("rule-panel"); eSync = mk(); eBody = mk();
    ePanel.appendChild(eSync); ePanel.appendChild(eBody); root.appendChild(eHead); root.appendChild(eTabs); root.appendChild(ePanel); sec.appendChild(root);
    root.addEventListener("click", onClick); root.addEventListener("input", onInput); root.addEventListener("change", onChange); root.addEventListener("keydown", onKey);
    return root;
  }
  function sync(a) {
    const sec = document.getElementById("view-placeholder"); if (!sec) return;
    const mine = !!a && a.getAttribute("data-view") === "npdmval", r = ensureRoot(), soon = sec.querySelector(".stage-panel");
    if (r) r.hidden = !mine;
    if (soon) soon.style.display = mine ? "none" : "";
    if (!mine) { stopPoll(); return; }
    draw();
    if (GNAME[S.tab] && !S.G[S.tab].loaded && !S.G[S.tab].loading) loadGroup(S.tab);
    pollOnce().then(() => { if (isRunning()) startPoll(); });
  }
  document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest(".nav-item"); if (a) setTimeout(() => sync(a), 0); });

  window.NpdmVal = { _t: { rowHtml, tableHtml, syncHtml, logHtml, bodyGroup, bodyModel, pagerHtml, copyText, view, fmtList, autoStatus, S, draw, setRoot(r) { root = r; } } };
})();
