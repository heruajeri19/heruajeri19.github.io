/* ext-pic-ui.js — PIC Representatives UI v2 (MPS-PICUI-2026-11 + MPS-PICSYNC-2026-11).
   v1: bubble tabs, fixed-column Master grid (50 / 200 / 500 / 1000 rows per page), Search / History / Sync & Mapping.
   v2: "Sync HEROS" button + preview in Master PIC, "New from HEROS" / "Needs PIC" filters, NEW pill, Region aliases, and the approver-suggestion guard.
   Uses /api/pic-reps/* endpoints. ext-pic.js stays loaded (sidebar item + approver suggestion on Create MPS); this file MUST load after it. */
"use strict";
(function () {
  if (window.__picUi) return;
  const SIZES = [50, 200, 500, 1000], KEYW = [112, 60, 110, 130], CATW = 150;
  const S = { tab: "search", boot: null, size: 50, page: 1, hist: null, hpage: 1, changed: new Set(), note: "", text: "", tok: 0,
    mstate: "true", hideDetail: false, newIds: new Set(), newAt: 0, syncYear: null, preview: null, modalBusy: false, onKey: null };
  try { S.hideDetail = localStorage.getItem("pz_hd") === "1"; } catch (_) { /* ignore */ }
  try { const v = Number(localStorage.getItem("pz_ps")); if (SIZES.indexOf(v) >= 0) S.size = v; } catch (_) { /* private mode */ }
  const $id = (id) => document.getElementById(id);
  const fmt = (n) => Number(n || 0).toLocaleString("en-US");
  const h = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const roles = () => (typeof ME !== "undefined" && ME && (ME.appRoles || ME.roles)) || [];
  const isAdmin = () => (typeof has === "function" ? has("ADMIN") : roles().includes("ADMIN"));
  const isLeader = () => (typeof has === "function" ? has("PART_LEADER") : roles().includes("PART_LEADER"));
  const pageKey = () => { try { return parseHash().seg[0] || "dashboard"; } catch (_) { return location.hash.replace(/^#\//, "").split("/")[0]; } };
  const err = (e) => '<div class="banner danger">' + h((e && e.message) || e) + "</div>";
  const ICON_DL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 21h16"/></svg>';
  const special = (s) => s === "HQ" || s === "N/A";
  const disp = (v) => (!v ? "" : special(v) ? '<span class="pz-sp">' + h(v) + "</span>" : h(v));
  async function getBoot(force) { if (!S.boot || force) S.boot = await api("/api/pic-reps/bootstrap"); return S.boot; }

  async function view() {
    setPage("PIC Representatives"); loading();
    try { await getBoot(true); } catch (e) { return render('<div class="empty"><div class="ico">⚠</div>' + h(e.message) + "</div>"); }
    render('<div class="pz card"><div class="pz-top"><div><h3 class="pz-title">PIC Representatives</h3><p class="pz-sub">Region × Inch × Series × Tool, migrated from PIC MPS 27Y and kept current by HEROS Main Dev = RC.</p></div><a class="pz-btn" href="/api/pic-reps/export.csv">' + ICON_DL + 'Export CSV</a></div><div id="pzTabs"></div><div id="pzPane"></div></div>');
    paintTabs(); await drawTab();
  }
  function paintTabs() {
    const box = $id("pzTabs"); if (!box) return;
    const c = (S.boot && S.boot.counts) || {};
    const it = [["search", "Search PIC"], ["master", "Master PIC", c.combos], ["history", "History"]];
    if (isAdmin()) it.push(["settings", "Sync & Mapping", c.unresolved, "warn"]);
    box.innerHTML = '<div class="pz-tabs" role="tablist">' + it.map((x) => '<button type="button" class="pz-tab' + (S.tab === x[0] ? " on" : "") + '" role="tab" aria-selected="' + (S.tab === x[0]) + '" data-pz-tab="' + x[0] + '">' + h(x[1]) + (x[2] ? '<span class="pz-badge' + (x[3] ? " " + x[3] : "") + '">' + fmt(x[2]) + "</span>" : "") + "</button>").join("") + "</div>";
    box.querySelectorAll("[data-pz-tab]").forEach((b) => { b.onclick = () => { if (S.tab === b.dataset.pzTab) return; S.tab = b.dataset.pzTab; S.page = 1; S.hpage = 1; paintTabs(); drawTab(); }; });
  }
  async function drawTab() {
    S.tok++; if (!$id("pzPane")) return;
    try { if (S.tab === "search") drawSearch(); else if (S.tab === "master") await drawMaster(); else if (S.tab === "history") await drawHistory(); else await drawSettings(); }
    catch (e) { if ($id("pzPane")) $id("pzPane").innerHTML = err(e); }
  }
  function sel(id, label, vals, cur, star) {
    const o = (star ? ['<option value="*">*</option>'] : []).concat((vals || []).map((v) => '<option value="' + h(v) + '"' + (String(v) === String(cur) ? " selected" : "") + ">" + h(v) + "</option>"));
    return '<div class="pz-f"><label for="' + id + '">' + h(label) + '</label><select id="' + id + '">' + o.join("") + "</select></div>";
  }
  function pager(p, total, page, size, shown) {
    const pages = Math.max(1, Math.ceil(total / size)), from = total ? (page - 1) * size + 1 : 0, to = Math.min((page - 1) * size + shown, total);
    const sizes = SIZES.indexOf(size) < 0 ? SIZES.concat(size).sort((a, b) => a - b) : SIZES;
    const b = (id, label, off, title) => '<button type="button" class="pz-btn" id="' + p + id + '"' + (off ? " disabled" : "") + (title ? ' title="' + title + '"' : "") + ">" + label + "</button>";
    return '<div class="pz-pager"><div class="pz-ps"><label for="' + p + 'Ps">Rows per page</label><select id="' + p + 'Ps">' + sizes.map((s) => '<option value="' + s + '"' + (s === size ? " selected" : "") + ">" + s + "</option>").join("") + "</select><span>" + fmt(from) + "–" + fmt(to) + " of " + fmt(total) + '</span></div><div class="pz-nav">' + b("First", "«", page <= 1, "First page") + b("Prev", "‹ Prev", page <= 1) + '<span class="pz-pg">Page ' + page + " / " + pages + "</span>" + b("Next", "Next ›", page >= pages) + b("Last", "»", page >= pages, "Last page") + "</div></div>";
  }
  function bindPager(p, page, total, size, go, resize) {
    const pages = Math.max(1, Math.ceil(total / size)), g = (id) => $id(p + id);
    g("Ps").onchange = (e) => resize(Number(e.target.value));
    g("First").onclick = () => go(1); g("Prev").onclick = () => go(Math.max(1, page - 1)); g("Next").onclick = () => go(Math.min(pages, page + 1)); g("Last").onclick = () => go(pages);
  }
  const saveSize = (n) => { S.size = n; S.note = ""; try { localStorage.setItem("pz_ps", String(n)); } catch (_) { /* ignore */ } };

  /* ---------- Search PIC ---------- */
  const manualNames = () => [...new Set(((S.boot && S.boot.manual_types) || []).map((x) => x.manual_type))].sort();
  const HINT = '<p class="pz-hint">Pick filters and press Search. “*” means all; each field is matched separately, as in the Search PIC workbook.</p>';
  function drawSearch() {
    const f = S.boot.filters || {};
    $id("pzPane").innerHTML = '<div class="pz-filters">' + sel("psRegion", "Region", f.regions, "*", 1) + sel("psInch", "Inch", f.inches, "*", 1) + sel("psSeries", "Series", f.series, "*", 1) + sel("psTool", "Tool", f.tools, "*", 1) + sel("psManual", "Manual Type", manualNames(), "*", 1) + '<div class="pz-f"><label for="psPerson">Person / SSO</label><input id="psPerson" placeholder="optional" autocomplete="off"></div><div class="pz-actions"><button type="button" class="pz-btn pri" id="psGo">Search</button><button type="button" class="pz-btn" id="psReset">Reset</button></div></div><div id="psOut">' + HINT + "</div>";
    $id("psGo").onclick = runSearch; $id("psPerson").onkeydown = (e) => { if (e.key === "Enter") runSearch(); };
    $id("psReset").onclick = () => { ["psRegion", "psInch", "psSeries", "psTool", "psManual"].forEach((i) => ($id(i).value = "*")); $id("psPerson").value = ""; runSearch(); };
  }
  const chip = (v) => { const s = v.value || ""; return '<span class="pz-chip' + (special(s) ? " sp" : s ? "" : " blank") + '">' + (s ? h(s) : "(blank)") + "<i>" + fmt(v.combos) + "</i></span>"; };
  const boxes = (rows) => (rows.length ? '<div class="pz-res">' + rows.map((r) => '<div class="pz-box"><h4>' + h(r.label) + '</h4><div class="pz-chips">' + (r.values || []).map(chip).join("") + "</div></div>").join("") + "</div>" : '<div class="empty">No matching PIC</div>');
  function copyText(t) {
    const ok = () => toast("Copied");
    const fb = () => { const a = document.createElement("textarea"); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand("copy"); ok(); } catch (_) { toast("Copy failed", true); } a.remove(); };
    try { navigator.clipboard.writeText(t).then(ok, fb); } catch (_) { fb(); }
  }
  async function runSearch() {
    const out = $id("psOut"); if (!out) return; const tok = S.tok; out.innerHTML = '<p class="pz-hint">Searching…</p>';
    try {
      const m = $id("psManual").value;
      const qs = new URLSearchParams({ region: $id("psRegion").value, inch: $id("psInch").value, series: $id("psSeries").value, tool: $id("psTool").value, manual_type: m === "*" ? "" : m, person: $id("psPerson").value });
      const r = await api("/api/pic-reps/search?" + qs); if (tok !== S.tok || !$id("psOut")) return;
      S.text = (r.all_pics || []).map((x) => x.label + "\t" + (x.values || []).map((v) => v.value || "(blank)").join(", ")).join("\n");
      const mt = !r.manual_type || r.manual_type === "*" ? "all" : h(r.manual_type);
      $id("psOut").innerHTML = '<div class="pz-info"><span><b>' + fmt(r.matched_combos) + '</b> combo(s) matched</span><button type="button" class="pz-btn" id="psCopy">Copy ALL PICs</button></div><h4 class="pz-sect">ALL PICs</h4>' + boxes(r.all_pics || []) + '<h4 class="pz-sect">PIC per Manual Type — ' + mt + "</h4>" + boxes(r.manual_pics || []);
      $id("psCopy").onclick = () => copyText(S.text);
    } catch (e) { if (tok === S.tok && $id("psOut")) $id("psOut").innerHTML = err(e); }
  }

  /* ---------- Master PIC ---------- */
  async function loadNewIds(force) {
    if (!(isAdmin() || isLeader())) return;
    if (!force && Date.now() - S.newAt < 20000) return;
    try { const r = await api("/api/pic-reps/new-combos"); S.newIds = new Set((r.ids || []).map(Number)); S.newAt = Date.now(); } catch (_) { S.newIds = new Set(); }
  }
  async function drawMaster() {
    if (!(isAdmin() || isLeader())) { $id("pzPane").innerHTML = '<div class="empty">Search is available to everyone. Master PIC requires Administrator or Part Leader.</div>'; return; }
    const f = S.boot.filters || {};
    $id("pzPane").innerHTML = '<div class="pz-filters">' + sel("pmRegion", "Region", f.regions, "*", 1) + sel("pmInch", "Inch", f.inches, "*", 1) + sel("pmSeries", "Series", f.series, "*", 1) + sel("pmTool", "Tool", f.tools, "*", 1) +
      '<div class="pz-f"><label for="pmActive">State</label><select id="pmActive"><option value="true">Active</option><option value="all">All</option><option value="false">Inactive</option><option value="new">New from HEROS</option><option value="needs">Needs PIC</option></select></div>' +
      '<div class="pz-f"><label class="check-inline" style="margin-top:22px" title="Mechanical and Hardware already contain the detail PICs (Device 1/2, OLED, DVB, ATSC)"><input type="checkbox" id="pmHd"' + (S.hideDetail ? " checked" : "") + '><span>Hide detail columns</span></label></div>' +
      '<div class="pz-actions"><button type="button" class="pz-btn pri" id="pmGo">Apply filter</button><button type="button" class="pz-btn" id="pmReset">Reset</button>' + (isAdmin() ? '<button type="button" class="pz-btn" id="pmSync" title="Download HEROS once, review what changes, then apply">' + ICON_SYNC + "Sync HEROS</button>" : "") + '</div></div><div id="pmOut"></div>';
    $id("pmActive").value = S.mstate;
    $id("pmActive").onchange = () => { S.mstate = $id("pmActive").value; };
    $id("pmHd").onchange = () => { S.hideDetail = $id("pmHd").checked; try { localStorage.setItem("pz_hd", S.hideDetail ? "1" : "0"); } catch (_) { /* ignore */ } loadMaster(); };
    $id("pmGo").onclick = () => { S.page = 1; loadMaster(); };
    $id("pmReset").onclick = () => { ["pmRegion", "pmInch", "pmSeries", "pmTool"].forEach((i) => ($id(i).value = "*")); S.mstate = "true"; $id("pmActive").value = "true"; S.page = 1; loadMaster(); };
    if ($id("pmSync")) $id("pmSync").onclick = openSyncPreview;
    await loadMaster();
  }
  const ICON_SYNC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 1-15.5 6.2M3 12a9 9 0 0 1 15.5-6.2M18 2v4h-4M6 22v-4h4"/></svg>';
  function rowHtml(row, cats) {
    const a = row.assignments || {}, isNew = S.newIds.has(Number(row.id)) || row.is_new === true;
    return '<tr class="' + (row.is_active ? "" : "off") + '"><td class="k k1" title="' + h(row.region) + '">' + h(row.region) + (isNew ? '<span class="pz-new" title="New from HEROS — PIC not complete yet">NEW</span>' : "") + '</td><td class="k k2">' + h(row.inch) + '</td><td class="k k3" title="' + h(row.series) + '">' + h(row.series) + '</td><td class="k k4" title="' + h(row.tool) + '">' + h(row.tool) + "</td>" + cats.map((c) => {
      const v = a[c.code] || "", sm = (row.summary || {})[c.code], locked = !!(sm && sm.locked), drift = !!(sm && sm.state === "drift");
      const ed = !!c.can_edit && !locked;
      if (sm && locked) return '<td><div class="pz-c pz-sum' + (drift ? " pz-drift" : "") + (v ? "" : " em") + '" data-combo="' + row.id + '" data-cat="' + h(c.code) + '" data-v="' + h(v) + '"' + (drift && c.can_edit ? ' data-derived="' + h(sm.derived) + '" tabindex="0" role="button" title="Differs from its detail columns (' + h(sm.derived) + '). Click to sync."' : ' title="Summary — follows its detail columns"') + ">" + disp(v) + (drift ? '<span class="pz-dr">⚠ ≠ details</span>' : '<span class="pz-sg">Σ</span>') + "</div></td>";
      return '<td><div class="pz-c' + (ed ? " ed" : "") + (v ? "" : " em") + (S.changed.has(row.id + "|" + c.code) ? " chg" : "") + '" data-combo="' + row.id + '" data-cat="' + h(c.code) + '" data-v="' + h(v) + '"' + (ed ? ' tabindex="0" role="button" title="Click to edit"' : "") + ">" + disp(v) + "</div></td>";
    }).join("") + "</tr>";
  }
  async function loadMaster() {
    const out = $id("pmOut"); if (!out) return; const tok = S.tok;
    const v = (id) => ($id(id) && $id(id).value) || "*";
    const qs = new URLSearchParams({ region: v("pmRegion"), inch: v("pmInch"), series: v("pmSeries"), tool: v("pmTool"), active: v("pmActive") || "true", limit: String(S.size), offset: String((S.page - 1) * S.size) });
    out.innerHTML = '<p class="pz-hint">Loading…</p>';
    let r; try { await loadNewIds(); r = await api("/api/pic-reps/master?" + qs); } catch (e) { if (tok === S.tok && $id("pmOut")) $id("pmOut").innerHTML = err(e); return; }
    if (tok !== S.tok || !$id("pmOut")) return;
    const eff = Number(r.limit) > 0 ? Number(r.limit) : S.size;
    if (eff < S.size) { S.size = eff; S.page = 1; S.note = "The server returns at most " + eff + " rows per page. Restart MPS to apply the new 1000-row limit."; return loadMaster(); }
    const allCats = r.categories || [], rows = r.rows || [];
    const detailCodes = new Set(allCats.filter((c) => c.summary_of).flatMap((c) => String(c.summary_of).split(",").map((x) => x.trim())));
    const cats = S.hideDetail ? allCats.filter((c) => !detailCodes.has(c.code)) : allCats, total = Number(r.total) || 0, st = v("pmActive");
    const width = KEYW.reduce((a, b) => a + b, 0) + CATW * cats.length;
    const what = st === "needs" ? " still missing at least one approval PIC." : st === "new" ? " created by HEROS sync whose approval PICs are not complete yet." : ". Click a cell to change the PIC (only categories in your Team scope). Changes apply immediately and are logged.";
    $id("pmOut").innerHTML = (S.note ? '<div class="banner warn">' + h(S.note) + "</div>" : "") + '<div class="pz-meta"><span><b>' + fmt(total) + "</b> combo(s)" + what + (S.newIds.size && st !== "new" ? ' <a href="#" class="pz-link" id="pmShowNew">' + fmt(S.newIds.size) + " new from HEROS</a>" : "") + "</span></div>" +
      '<div class="pz-grid"><table style="width:' + width + 'px"><colgroup>' + KEYW.map((w) => '<col style="width:' + w + 'px">').join("") + cats.map(() => '<col style="width:' + CATW + 'px">').join("") + '</colgroup><thead><tr><th class="k k1">Region</th><th class="k k2">Inch</th><th class="k k3">Series</th><th class="k k4">Tool</th>' + cats.map((c) => '<th class="' + (c.summary_of ? "pz-sumh" : detailCodes.has(c.code) ? "pz-deth" : "") + '" title="' + h(c.summary_of ? c.label + " = summary of its detail columns (auto)" : c.label) + '">' + h(c.label) + (c.summary_of ? ' <span class="pz-sg">Σ</span>' : "") + "</th>").join("") + '</tr></thead><tbody id="pmBody">' + rows.map((x) => rowHtml(x, cats)).join("") + "</tbody></table></div>" + pager("pm", total, S.page, S.size, rows.length);
    const body = $id("pmBody");
    body.onclick = (e) => { const d = e.target.closest(".pz-drift[data-derived]"); if (d) return syncSummary(d); const c = e.target.closest(".pz-c.ed"); if (c && !c.querySelector("input")) startEdit(c); };
    body.onkeydown = (e) => { const t = e.target; if (e.key === "Enter" && t.classList && t.classList.contains("pz-c") && t.classList.contains("ed")) { e.preventDefault(); startEdit(t); } else if (e.key === "Enter" && t.classList && t.classList.contains("pz-drift") && t.dataset.derived != null) { e.preventDefault(); syncSummary(t); } };
    if ($id("pmShowNew")) $id("pmShowNew").onclick = (e) => { e.preventDefault(); S.mstate = "new"; S.page = 1; $id("pmActive").value = "new"; loadMaster(); };
    bindPager("pm", S.page, total, S.size, (p) => { S.page = p; loadMaster(); }, (n) => { saveSize(n); S.page = 1; loadMaster(); });
  }
  function startEdit(c) {
    const old = c.dataset.v || "";
    c.innerHTML = '<input class="pz-in" value="' + h(old) + '" spellcheck="false" autocomplete="off" aria-label="PIC value">';
    const i = c.firstChild; i.focus(); i.select(); let done = false;
    const back = (val) => { c.innerHTML = disp(val); c.classList.toggle("em", !val); };
    const finish = async (save) => {
      if (done) return; done = true; const nv = i.value.trim();
      if (!save || nv === old) return back(old);
      c.classList.add("busy");
      try {
        const rr = await api("/api/pic-reps/master/" + c.dataset.combo + "/" + encodeURIComponent(c.dataset.cat), { method: "PUT", body: { pic_value: nv } });
        c.dataset.v = nv; S.changed.add(c.dataset.combo + "|" + c.dataset.cat); S.newAt = 0; back(nv); c.classList.add("chg");
        const fl = (rr.summaries || []).filter((x) => x.followed && !x.unchanged), dr = (rr.summaries || []).filter((x) => !x.followed);
        fl.forEach((x) => { const t = document.querySelector('.pz-c[data-combo="' + c.dataset.combo + '"][data-cat="' + x.code + '"]'); if (t) { t.dataset.v = x.to; t.classList.remove("em", "pz-drift"); t.classList.toggle("em", !x.to); t.innerHTML = disp(x.to) + '<span class="pz-sg">Σ</span>'; t.classList.add("chg"); } });
        if (dr.length) loadMaster();
        toast("PIC updated" + (fl.length ? " · " + fl.map((x) => x.label).join(", ") + " follows" : "") + (dr.length ? " · ⚠ " + dr.map((x) => x.label).join(", ") + " was set manually and now differs — click it to sync" : ""));
      } catch (e) { back(old); toast(e.message, true); } finally { c.classList.remove("busy"); }
    };
    i.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); finish(true); } else if (e.key === "Escape") { e.preventDefault(); finish(false); } };
    i.onblur = () => finish(true);
  }

  async function syncSummary(d) {
    const name = d.dataset.cat, to = d.dataset.derived || "";
    if (!confirm("Set " + name + " to the combined value of its detail columns?\n\nNow: " + (d.dataset.v || "(blank)") + "\nNew: " + (to || "(blank)"))) return;
    try { const r = await api("/api/pic-reps/master/" + d.dataset.combo + "/" + encodeURIComponent(name), { method: "PUT", body: { sync: true } }); toast("Synced" + (r.sync_note ? " · " + r.sync_note : "")); S.newAt = 0; loadMaster(); }
    catch (e) { toast(e.message, true); }
  }

  /* ---------- Sync HEROS: preview -> confirm (admin) ---------- */
  function closeModal() { const o = $id("pzOv"); if (o) o.remove(); if (S.onKey) { document.removeEventListener("keydown", S.onKey); S.onKey = null; } }
  function modalOpen(title) {
    closeModal(); const ov = document.createElement("div"); ov.className = "pz-ov"; ov.id = "pzOv";
    ov.innerHTML = '<div class="pz-modal" role="dialog" aria-modal="true" aria-labelledby="pzMt"><div class="pz-mh"><h3 id="pzMt">' + h(title) + '</h3><button type="button" class="pz-x" id="pzX" aria-label="Close">×</button></div><div class="pz-mb" id="pzMb"></div><div class="pz-mf" id="pzMf"></div></div>';
    document.body.appendChild(ov); S.modalBusy = false;
    const close = () => { if (!S.modalBusy) closeModal(); };
    $id("pzX").onclick = close; ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(); });
    S.onKey = (e) => { if (e.key === "Escape") close(); }; document.addEventListener("keydown", S.onKey);
  }
  const yearBar = () => '<div class="pz-yr"><label for="pzYear">Year</label><input id="pzYear" type="number" min="2015" max="2040" value="' + h(S.syncYear) + '"><button type="button" class="pz-btn" id="pzYGo">Preview</button></div>';
  function bindYear() {
    const go = () => { const y = Number($id("pzYear").value); if (!Number.isInteger(y) || y < 2015 || y > 2040) { toast("Year must be 2015–2040", true); return; } S.syncYear = y; runPreview(); };
    $id("pzYGo").onclick = go; $id("pzYear").onkeydown = (e) => { if (e.key === "Enter") go(); };
  }
  async function openSyncPreview() {
    modalOpen("Sync HEROS — review before applying");
    const ys = String((S.boot && S.boot.config && S.boot.config.years) || "2027").split(",").map((x) => Number(x.trim())).filter((x) => x >= 2015 && x <= 2040);
    S.syncYear = S.syncYear || ys[0] || 2027; await runPreview();
  }
  async function runPreview() {
    const mb = $id("pzMb"), mf = $id("pzMf"); if (!mb) return;
    mb.innerHTML = yearBar() + '<p class="pz-hint" id="pzWait">Downloading HEROS once and comparing it with PIC Representatives. Nothing is written yet…</p>';
    mf.innerHTML = '<button type="button" class="pz-btn" id="pzCancel">Cancel</button>'; $id("pzCancel").onclick = closeModal; bindYear();
    let p; try { p = await api("/api/pic-reps/sync/preview", { method: "POST", body: { year: S.syncYear } }); } catch (e) { if (!$id("pzMb")) return; $id("pzMb").innerHTML = yearBar() + err(e); bindYear(); return; }
    if (!$id("pzMb")) return; S.preview = p; renderPreview(p);
  }
  const tbl = (rows, limitNote) => '<div class="pz-grid flat sm"><table><thead><tr><th>Region</th><th>Inch</th><th>Series</th><th>Tool</th></tr></thead><tbody>' + rows.map((c) => "<tr><td>" + h(c.region) + "</td><td>" + h(c.inch) + "</td><td>" + h(c.series) + "</td><td>" + h(c.tool) + "</td></tr>").join("") + "</tbody></table></div>" + (limitNote || "");
  function renderPreview(p) {
    const mb = $id("pzMb"), mf = $id("pzMf"), nv = p.new_values || {}, st = (n, l, cls) => '<div class="pz-stat' + (cls ? " " + cls : "") + '"><b>' + fmt(n) + "</b><span>" + h(l) + "</span></div>";
    const chips = [["Region", nv.regions], ["Inch", nv.inches], ["Series", nv.series], ["Tool", nv.tools]].filter((x) => x[1] && x[1].length).map((x) => '<div class="pz-nv"><b>' + x[0] + "</b>" + x[1].map((v) => '<span class="pz-chip">' + h(v) + "</span>").join("") + "</div>").join("");
    const more = (tot, shown) => (tot > shown ? '<p class="pz-hint">+ ' + fmt(tot - shown) + " more not listed.</p>" : "");
    mb.innerHTML = yearBar() + '<div class="pz-stats">' + st(p.rows_rc, "HEROS RC rows") + st(p.models, "models") + st(p.combos_hero, "combos in HEROS") + st(p.existing_active, "active combos now") + st(p.new_total, "new combos (blank PIC)", p.new_total ? "ok" : "") + st(p.deactivate_total, "will be deactivated", p.deactivate_total ? "warn" : "") + "</div>" +
      (p.reactivate_total ? '<p class="pz-hint">' + fmt(p.reactivate_total) + " inactive combo(s) come back (their old PIC is kept).</p>" : "") +
      (chips ? '<h4 class="pz-sect">New values that will appear in the filters</h4>' + chips : "") +
      (p.new_total ? '<h4 class="pz-sect">New combos — all PIC categories start blank</h4>' + tbl(p.new_combos || [], more(p.new_total, (p.new_combos || []).length)) : '<p class="pz-hint">No new Region / Inch / Series / Tool combination.</p>') +
      (p.deactivate_total ? '<h4 class="pz-sect">Will be deactivated — no longer in HEROS (PIC is kept, they can come back)</h4>' + tbl(p.deactivate || [], more(p.deactivate_total, (p.deactivate || []).length)) : "") +
      (p.locked ? '<div class="banner warn pz-lock"><div><b>' + Math.round((p.ratio || 0) * 100) + "% of the active combos would be deactivated.</b> That is unusual — HEROS names may have changed. Check the list above.<label class=\"pz-ack\"><input type=\"checkbox\" id=\"pzAck\"> I checked the list and want to continue</label></div></div>" : "") +
      (!p.new_total && !p.deactivate_total ? '<p class="pz-hint">No combo changes. Applying still refreshes the model list used for approver matching.</p>' : "") + '<div id="pzMsg"></div>';
    mf.innerHTML = '<span class="pz-fnote">Preview expires in 5 minutes.</span><button type="button" class="pz-btn" id="pzCancel">Cancel</button><button type="button" class="pz-btn pri" id="pzApply"' + (p.locked ? " disabled" : "") + ">Apply sync</button>";
    bindYear(); $id("pzCancel").onclick = closeModal;
    if ($id("pzAck")) $id("pzAck").onchange = () => { $id("pzApply").disabled = !$id("pzAck").checked; };
    $id("pzApply").onclick = () => applySync(p);
  }
  async function applySync(p) {
    const btn = $id("pzApply"); S.modalBusy = true; btn.disabled = true; btn.textContent = "Syncing…"; $id("pzMsg").innerHTML = "";
    try {
      const r = await api("/api/pic-reps/sync/confirm", { method: "POST", body: { year: p.year, token: p.token, acknowledge: !!($id("pzAck") && $id("pzAck").checked) } });
      S.modalBusy = false; S.boot = null; S.newAt = 0; try { await getBoot(true); } catch (_) { /* shown on next load */ } paintTabs();
      $id("pzMb").innerHTML = '<div class="banner info"><div><b>Sync ' + h(r.year) + " done.</b> " + fmt(r.new_total) + " new combo(s) added with blank PIC, " + fmt(r.deactivated) + " deactivated, " + fmt(r.reactivated) + " reactivated, " + fmt(r.model_rows) + " model rows refreshed.</div></div>" + (r.new_total ? '<p class="pz-hint">Part Leaders can now fill the new combos: use the <b>New from HEROS</b> or <b>Needs PIC</b> filter in Master PIC.</p>' : "");
      $id("pzMf").innerHTML = '<button type="button" class="pz-btn" id="pzDone">Close</button>' + (r.new_total ? '<button type="button" class="pz-btn pri" id="pzShow">Show new combos</button>' : "");
      const reload = (state) => { closeModal(); S.mstate = state; S.page = 1; S.tab = "master"; paintTabs(); drawTab(); };
      $id("pzDone").onclick = () => reload(S.mstate); if ($id("pzShow")) $id("pzShow").onclick = () => reload("new");
    } catch (e) {
      S.modalBusy = false; btn.disabled = !!($id("pzAck") && !$id("pzAck").checked); btn.textContent = "Apply sync"; $id("pzMsg").innerHTML = err(e);
    }
  }

  /* ---------- History ---------- */
  async function drawHistory() {
    if (!(isAdmin() || isLeader())) { $id("pzPane").innerHTML = '<div class="empty">History requires Administrator or Part Leader.</div>'; return; }
    const tok = S.tok; $id("pzPane").innerHTML = '<p class="pz-hint">Loading history…</p>';
    let r; try { r = await api("/api/pic-reps/history?limit=1000"); } catch (e) { if (tok === S.tok && $id("pzPane")) $id("pzPane").innerHTML = err(e); return; }
    if (tok !== S.tok || !$id("pzPane")) return;
    S.hist = r.rows || []; S.hpage = 1; if (S.boot) S.boot.unread_notices = 0;
    if (typeof window.buildSidebar === "function") window.buildSidebar();
    paintHistory();
  }
  function paintHistory() {
    const pane = $id("pzPane"); if (!pane) return; const all = S.hist || [];
    if (!all.length) { pane.innerHTML = '<div class="empty">No PIC changes yet.</div>'; return; }
    const pages = Math.max(1, Math.ceil(all.length / S.size)); S.hpage = Math.min(Math.max(1, S.hpage), pages);
    const rows = all.slice((S.hpage - 1) * S.size, S.hpage * S.size);
    pane.innerHTML = '<div class="pz-meta"><span>Latest <b>' + fmt(all.length) + "</b> change(s), newest first.</span></div>" +
      '<div class="pz-grid flat"><table><thead><tr><th>When</th><th>Combo</th><th>Category</th><th>Old</th><th>New</th><th>Changed by</th><th>Source</th></tr></thead><tbody>' + rows.map((x) => "<tr><td>" + h(new Date(x.changed_at).toLocaleString()) + '</td><td class="mono">' + h(x.unique_key || "") + "</td><td>" + h(x.label || x.category_code || "") + '</td><td class="mono">' + (disp(x.old_value) || '<span class="pz-dim">—</span>') + '</td><td class="mono">' + (disp(x.new_value) || '<span class="pz-dim">—</span>') + "</td><td>" + h(x.full_name || x.sso_username || "system") + '</td><td><span class="pz-sp">' + h(x.source || "") + "</span></td></tr>").join("") + "</tbody></table></div>" + pager("ph", all.length, S.hpage, S.size, rows.length);
    bindPager("ph", S.hpage, all.length, S.size, (p) => { S.hpage = p; paintHistory(); }, (n) => { saveSize(n); S.hpage = 1; paintHistory(); });
  }

  /* ---------- Sync & Mapping (admin) ---------- */
  async function drawSettings() {
    if (!isAdmin()) { $id("pzPane").innerHTML = '<div class="empty">Administrator only.</div>'; return; }
    const tok = S.tok, b = await getBoot(true); if (tok !== S.tok || !$id("pzPane")) return;
    const c = b.config || {}, ct = b.counts || {}, mapped = {};
    (b.manual_types || []).forEach((x) => (mapped[x.manual_type] = mapped[x.manual_type] || []).push(x.category_code));
    const dopt = (cur) => '<option value="">—</option>' + (b.departments || []).map((d) => '<option value="' + h(d.dept_code) + '"' + (String(cur || "").toLowerCase() === String(d.dept_code).toLowerCase() ? " selected" : "") + ">" + h(d.dept_name) + "</option>").join("");
    const topt = (cur) => '<option value="">—</option>' + (b.teams || []).map((t) => '<option value="' + t.id + '"' + (Number(cur) === Number(t.id) ? " selected" : "") + ">" + h(t.team_name) + "</option>").join("");
    const sw = (attr, on, label, title) => '<label class="pz-sw"' + (title ? ' title="' + h(title) + '"' : "") + '><input type="checkbox" ' + attr + (on ? " checked" : "") + '><span class="tr"></span>' + (label ? "<span>" + h(label) + "</span>" : "") + "</label>";
    const fld = (id, label, val, extra) => '<div class="pz-f"><label for="' + id + '">' + h(label) + '</label><input id="' + id + '" value="' + h(val) + '" ' + (extra || "") + "></div>";
    const mapRows = (b.categories || []).map((x) => '<tr data-cat-row="' + h(x.code) + '"><td><b>' + h(x.label) + '</b></td><td><select class="pcDept">' + dopt(x.dept_code) + '</select></td><td><select class="pcTeam">' + topt(x.team_id) + "</select></td><td>" + sw('class="pcSearch"', x.include_search, "", "Show in Search") + "</td><td>" + sw('class="pcApproval"', x.include_approval, "", "Use for automatic approvers") + '</td><td><button type="button" class="pz-btn pcSave">Save</button></td></tr>').join("");
    $id("pzPane").innerHTML = '<div class="pz-stats"><div class="pz-stat"><b>' + fmt(ct.combos) + '</b><span>active combos</span></div><div class="pz-stat"><b>' + fmt(ct.models) + '</b><span>active model mappings</span></div><div class="pz-stat' + (ct.unresolved ? " warn" : "") + '"><b>' + fmt(ct.unresolved) + "</b><span>unregistered PIC assignments</span></div></div>" +
      '<div class="pz-card"><h3>HEROS Sync</h3><p class="pz-hint">Source: HEROS cache API, Main Dev = RC. “Test” downloads once and writes nothing. “Sync” keeps existing PIC, new combos start blank and missing combos become inactive. To review the change first, use <b>Sync HEROS</b> in the Master PIC tab.</p><div class="pz-form">' + fld("syYears", "Years (comma separated)", c.years) + fld("syHour", "Daily hour (0–23)", c.hour, 'type="number" min="0" max="23"') + fld("syTz", "Time zone", c.timezone) + fld("syOne", "Manual test year", "2027") + "</div><div>" +
      sw('id="syVerified"', c.manual_verified, "I verified the latest manual sync result") + sw('id="syEnabled"', c.enabled, "Enable daily schedule") + '</div><div class="pz-actions"><button type="button" class="pz-btn" id="sySave">Save schedule</button><button type="button" class="pz-btn" id="syTest">Test API (no write)</button><button type="button" class="pz-btn pri" id="sySync">Sync now</button><button type="button" class="pz-btn" id="syUnresolved">Show unregistered SSO</button></div><div id="syOut" class="pz-out"></div></div>' +
      '<div class="pz-two"><div class="pz-card"><h3>Category → Department / Team</h3><p class="pz-hint">Part Leaders can edit only categories mapped to their Team. “Approval” controls which categories become automatic approvers.</p><div class="pz-mapwrap"><table class="pz-map"><thead><tr><th>Category</th><th>Department</th><th>Team</th><th>Search</th><th>Approval</th><th></th></tr></thead><tbody>' + mapRows + '</tbody></table></div></div>' +
      '<div class="pz-card"><h3>Manual Type → categories</h3><p class="pz-hint">Which categories each manual type needs.</p><div class="pz-f"><label for="mtName">Manual Type</label><input id="mtName" list="mtList" value="QSG"><datalist id="mtList">' + [...new Set(manualNames().concat(["OM", "IB"]))].map((x) => '<option value="' + h(x) + '">').join("") + '</datalist></div><div id="mtCats" class="pz-pls">' + (b.categories || []).filter((x) => x.include_search).map((x) => '<label class="pz-pl"><input type="checkbox" value="' + h(x.code) + '"><span>' + h(x.label) + "</span></label>").join("") + '</div><div class="pz-actions"><button type="button" class="pz-btn pri" id="mtSave">Save mapping</button></div></div></div>' +
      '<div class="pz-card" id="alCard"><h3>Region aliases</h3><p class="pz-hint">Region names used in MPS tickets that differ from the HEROS / PIC Representatives Region. Used by the automatic approver suggestion.</p><div id="alBody"><p class="pz-hint">Loading…</p></div></div>';
    const fail = (e) => toast(e.message, true);
    document.querySelectorAll("#pzPane .pcSave").forEach((btn) => { btn.onclick = async () => { const tr = btn.closest("tr"); try { await api("/api/pic-reps/categories/" + encodeURIComponent(tr.dataset.catRow), { method: "PUT", body: { dept_code: tr.querySelector(".pcDept").value, team_id: tr.querySelector(".pcTeam").value, include_search: tr.querySelector(".pcSearch").checked, include_approval: tr.querySelector(".pcApproval").checked } }); toast("Mapping saved"); S.boot = null; await getBoot(true); } catch (e) { fail(e); } }; });
    const setMt = () => { const set = new Set(mapped[$id("mtName").value] || []); document.querySelectorAll("#mtCats input").forEach((i) => (i.checked = set.has(i.value))); };
    $id("mtName").onchange = setMt; setMt();
    $id("mtSave").onclick = async () => { try { const name = $id("mtName").value.trim(), categories = [...document.querySelectorAll("#mtCats input:checked")].map((i) => i.value); await api("/api/pic-reps/manual-types/" + encodeURIComponent(name), { method: "PUT", body: { categories } }); (b.manual_types = (b.manual_types || []).filter((x) => x.manual_type !== name)); categories.forEach((code, n) => b.manual_types.push({ manual_type: name, category_code: code, sort_order: n + 1 })); mapped[name] = categories; toast("Manual Type mapping saved"); } catch (e) { fail(e); } };
    $id("sySave").onclick = async () => { try { const r = await api("/api/pic-reps/config", { method: "PUT", body: { years: $id("syYears").value, hour: $id("syHour").value, timezone: $id("syTz").value, manual_verified: $id("syVerified").checked, enabled: $id("syEnabled").checked } }); toast("Sync settings saved"); b.config = r.config; } catch (e) { fail(e); } };
    const showSync = (r) => { $id("syOut").innerHTML = '<div class="banner ' + (r.ok ? "info" : "danger") + '">' + h(r.mode || "") + " " + h(r.year || "") + ": " + h(r.rows_rc || 0) + " RC row(s), " + h(r.models || 0) + " model(s), " + h(r.combos || 0) + " combo(s), " + h(r.bytes || 0) + " bytes, " + h(r.ms || 0) + " ms." + (r.new_total != null ? " New combos: " + h(r.new_total) + ", to deactivate: " + h(r.deactivate_total != null ? r.deactivate_total : r.deactivated) + "." : "") + "</div>"; };
    $id("syTest").onclick = async () => { try { $id("syOut").innerHTML = '<p class="pz-hint">Downloading HEROS once…</p>'; showSync(await api("/api/pic-reps/sync/test", { method: "POST", body: { year: Number($id("syOne").value) } })); } catch (e) { $id("syOut").innerHTML = err(e); } };
    $id("sySync").onclick = async () => { if (!confirm("Sync HEROS now? Existing PIC assignments are preserved; new combos start blank and missing combos become inactive.")) return; try { $id("syOut").innerHTML = '<p class="pz-hint">Syncing HEROS…</p>'; showSync(await api("/api/pic-reps/sync", { method: "POST", body: { year: Number($id("syOne").value) } })); S.newAt = 0; await getBoot(true); paintTabs(); } catch (e) { $id("syOut").innerHTML = err(e); } };
    $id("syUnresolved").onclick = async () => { try { const r = await api("/api/pic-reps/unresolved"); $id("syOut").innerHTML = r.rows.length ? '<div class="pz-grid flat" style="max-height:340px"><table><thead><tr><th>SSO / value</th><th>Combos</th><th>Categories</th></tr></thead><tbody>' + r.rows.map((x) => '<tr><td class="mono">' + h(x.pic_value) + "</td><td>" + fmt(x.combos) + "</td><td>" + h((x.categories || []).join(", ")) + "</td></tr>").join("") + "</tbody></table></div>" : '<div class="banner info">All non-special PIC values resolve to MPS users.</div>'; } catch (e) { fail(e); } };
    await drawAliases(tok);
  }
  async function drawAliases(tok) {
    const box = $id("alBody"); if (!box) return;
    let r; try { r = await api("/api/pic-reps/aliases"); } catch (e) { if ($id("alBody")) $id("alBody").innerHTML = err(e); return; }
    if ((tok != null && tok !== S.tok) || !$id("alBody")) return;
    const regions = (S.boot && S.boot.filters && S.boot.filters.regions) || [];
    $id("alBody").innerHTML = '<div class="pz-mapwrap"><table class="pz-map"><thead><tr><th>Ticket Region</th><th>PIC Region</th><th></th></tr></thead><tbody>' +
      (r.rows.length ? r.rows.map((x) => '<tr><td><b>' + h(x.alias_label) + "</b></td><td>" + h(x.region) + '</td><td><button type="button" class="pz-btn alDel" data-al="' + h(x.alias_label) + '">Remove</button></td></tr>').join("") : '<tr><td colspan="3" class="pz-dim">No aliases.</td></tr>') +
      '</tbody></table></div><div class="pz-filters pz-al"><div class="pz-f"><label for="alName">Ticket Region name</label><input id="alName" placeholder="e.g. Europe" autocomplete="off"></div><div class="pz-f"><label for="alRegion">PIC Region</label><select id="alRegion">' + regions.map((x) => '<option value="' + h(x) + '">' + h(x) + "</option>").join("") + '</select></div><div class="pz-actions"><button type="button" class="pz-btn pri" id="alAdd">Add / update alias</button></div></div>';
    document.querySelectorAll("#alBody .alDel").forEach((btn) => { btn.onclick = async () => { try { await api("/api/pic-reps/aliases/" + encodeURIComponent(btn.dataset.al), { method: "DELETE" }); toast("Alias removed"); await drawAliases(); } catch (e) { toast(e.message, true); } }; });
    $id("alAdd").onclick = async () => { const name = $id("alName").value.trim(); if (!name) { toast("Type the Region name used in tickets", true); return; } try { await api("/api/pic-reps/aliases/" + encodeURIComponent(name), { method: "PUT", body: { region: $id("alRegion").value } }); toast("Alias saved"); await drawAliases(); } catch (e) { toast(e.message, true); } };
  }

  /* ---------- Create MPS: automatic approver suggestion only HELPS AT THE START ----------
     ext-pic.js asks this before every automatic run. Once approvers are selected (by the Manual PIC or by an earlier suggestion) it stays quiet,
     so removing or changing approvers is never undone. The Refresh button still adds suggestions on demand (it never removes anyone). */
  window.__picAutoGuard = function (box) {
    try {
      const A = typeof ASSIGN !== "undefined" ? ASSIGN : null;
      if (!A || !Object.keys(A).some((k) => Array.isArray(A[k]) && A[k].length)) return false;
      if (box) box.innerHTML = '<span class="muted">Approvers are already selected, so the automatic suggestion is paused (it only helps at the start). Click Refresh to add suggestions.</span>';
      return true;
    } catch (_) { return false; }
  };

  /* ---------- route: takes over #/pic-reps (ext-pic.js keeps the sidebar item and the automatic approver assignment) ---------- */
  const prior = window.route;
  window.route = async function () {
    if (pageKey() === "pic-reps") { closeModal(); if (typeof window.buildSidebar === "function") window.buildSidebar(); await view(); if (window.MPSX && window.MPSX.afterRender) window.MPSX.afterRender(); }
    else { closeModal(); await prior(); }
  };
  window.__picUi = { S, SIZES, view };
})();
