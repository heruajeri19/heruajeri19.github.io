// public/mm-heros.js (v2)  -  Rule > Model Master: Overview | Update data (HEROS API / Upload file) | Data table.
// Loaded after script.js / methods.js. The existing page is reused, not rewritten:
//   * "Current Master Files" card  -> becomes the Overview (year chips + numbers)
//   * "Upload New Master File" card -> its dropzone / buttons are MOVED into the "Upload file" tab (listeners stay)
//   * "Preview Before Import" card  -> stays; the Upload tab opens by itself when a file is chosen
(function () {
  "use strict";
  if (window.MMH && window.MMH.v === 2) return;
  const MMH = (window.MMH = { v: 2, st: null, year: "", rows: null, tab: "api", scope: "active", q: "", f: {}, sort: { col: "", dir: "" }, page: 1, size: 50,
                              sel: null, force: false, shrink: false, job: null, busy: false, loading: false, schedOpen: false, advOpen: false });
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const h = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nf = (n) => Number(n || 0).toLocaleString("en-US");
  const admin = () => { try { return isAdminUser(); } catch (_) { return false; } };
  const toast = (m, ok) => { try { showToast(m, ok); } catch (_) { alert(m); } };
  const selYear = () => { try { return mmSelectedStatusYear || ""; } catch (_) { return ""; } };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fmtT = (t) => (t ? new Date(t).toLocaleString("en-GB", { timeZone: "Asia/Jakarta", hour12: false, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).replace(",", "") + " WIB" : "-");
  const yearInfo = (code) => (MMH.st && MMH.st.years || []).find((y) => y.code === code) || null;

  async function call(method, url, body) {
    try {
      const base = (typeof API_BASE !== "undefined" ? API_BASE : "");
      const r = await fetch(base + url.replace(/^\//, ""), { method, credentials: "include", cache: "no-store",
        headers: Object.assign({ "X-PM": "1" }, body ? { "Content-Type": "application/json" } : {}), body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({}));
      if (!r.ok && j.ok !== false) j.ok = false;
      if (j.ok === false && !j.error) j.error = "HTTP " + r.status;
      return j;
    } catch (e) { return { ok: false, error: e.message }; }
  }

  // ================================================================ mount
  function mount() {
    const card = $("#mmStatusCard");
    if (!card) return false;
    if ($("#mmhUpdate")) return true;
    const ov = document.createElement("div"); ov.id = "mmhOverview"; card.appendChild(ov);
    const row = $("#mmStatusRow"); if (row) row.classList.add("mmh-hide");
    const upd = document.createElement("div");
    upd.className = "rule-card mmh-card"; upd.id = "mmhUpdate";
    upd.innerHTML = '<div class="mmh-head"><div><h3>Update data</h3><div class="mmh-sub">Keep the Model Master of this year up to date.</div></div>' +
      '<div class="mmh-tabs" id="mmhTabs"><button type="button" data-tab="api" class="on">From HEROS API</button><button type="button" data-tab="upload">Upload file</button></div></div>' +
      '<div id="mmhPaneApi"></div><div id="mmhPaneUpload" hidden><div class="mmh-sub mmh-up-note">Use this when the HEROS API is not available. Upload the GDM Excel file as before.</div></div>';
    card.after(upd);
    const dz = $("#mmDropzone"), old = dz ? dz.closest(".rule-card") : null;
    if (old && old !== card) {
      const pane = $("#mmhPaneUpload", upd);
      Array.from(old.children).forEach((ch) => { if (!ch.classList.contains("rule-card-head")) pane.appendChild(ch); });   // moved, not copied: listeners stay
      old.hidden = true; old.classList.add("mmh-moved");
    }
    const prev = $("#mmPreviewCard");
    const data = document.createElement("div"); data.className = "rule-card mmh-card"; data.id = "mmhData";
    (prev || upd).after(data);
    $$("#mmhTabs button", upd).forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
    if (prev && window.MutationObserver) new MutationObserver(() => { if (!prev.hidden) { setTab("upload"); try { prev.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (_) {} } }).observe(prev, { attributes: true, attributeFilter: ["hidden"] });
    return true;
  }
  function setTab(t) {
    MMH.tab = t === "upload" ? "upload" : "api";
    $$("#mmhTabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === MMH.tab));
    const a = $("#mmhPaneApi"), u = $("#mmhPaneUpload");
    if (a) a.hidden = MMH.tab !== "api"; if (u) u.hidden = MMH.tab !== "upload";
  }

  // ================================================================ overview
  function renderOverview() {
    const el = $("#mmhOverview"); if (!el) return;
    if (!MMH.st) { el.innerHTML = '<div class="mmh-grey">Loading…</div>'; return; }
    const y = yearInfo(MMH.year);
    if (!y || !(y.active || y.archived || y.dropped)) { el.innerHTML = `<div class="mmh-ov-empty"><b>${h(MMH.year || "-")}</b> has no Model Master data yet.<span>Use <b>Update data</b> below to pull it from the HEROS API, or upload the GDM file.</span></div>`; return; }
    const api = y.source === "api";
    const tile = (cls, v, l, s) => `<div class="mmh-tile ${cls}"><div class="mmh-tv">${v}</div><div class="mmh-tl">${l}</div>${s ? `<div class="mmh-ts">${s}</div>` : ""}</div>`;
    el.innerHTML = '<div class="mmh-tiles">' + tile("main", nf(y.active), "Active rows", `${nf(y.models)} model names`) + tile("amber", nf(y.archived), "Archived", "no longer in the latest data") +
      tile("red", nf(y.dropped), "Drop", "kept, not used for look-ups") + tile("ver", h(y.version_label || "-"), "Version", "") + "</div>" +
      `<div class="mmh-src"><span class="mmh-srcdot ${api ? "api" : ""}"></span><b>${api ? "HEROS API" + (y.heros_version ? " " + h(y.heros_version) : "") : "Uploaded file"}</b>` +
      `<span class="mmh-grey"> &middot; updated ${h(y.uploaded_at || "-")} WIB${y.uploaded_by ? " by " + h(y.uploaded_by) : ""}</span></div>`;
  }

  // ================================================================ update card: HEROS API pane
  function selection() { if (!MMH.sel) MMH.sel = new Set(MMH.year ? [MMH.year] : []); return [...MMH.sel].filter((c) => yearInfo(c)); }
  function resBlock(r) {
    if (r.status === "error") return `<div class="mmh-res bad"><div class="mmh-res-h"><b>${h(r.code || r.year)}</b><span class="mmh-badge r">Failed</span></div><div class="mmh-msg">${h(r.message)}</div></div>`;
    const dry = r.status === "dry-run", unch = r.status === "unchanged", imp = r.imported, d = r.diff || {}, dev = r.device || {};
    const badge = dry ? ["Check only &middot; nothing was changed", "y"] : unch ? ["Already up to date", "g"] : ["Imported", "g"];
    const delta = r.active - r.existing;
    const head = `<div class="mmh-res-h"><b>${h(r.code)}</b><span class="mmh-badge ${badge[1]}">${badge[0]}</span><span class="mmh-grey">${r.heros ? "HEROS v" + h(r.heros) + " &middot; " : ""}${nf(r.rowsApi)} rows from the API (${nf(r.dropped)} Drop) &middot; ${(r.bytes / 1048576).toFixed(1)} MB &middot; ${(r.ms / 1000).toFixed(1)} s${r.fromCache ? " &middot; reused download" : ""}</span></div>`;
    const big = `<div class="mmh-big"><span class="mmh-grey">Active rows ${dry ? "after import" : "now"}</span><b>${nf(r.existing)}</b><span class="mmh-arrow">&rarr;</span><b class="mmh-after">${nf(r.active)}</b>${delta ? `<span class="mmh-delta ${delta > 0 ? "up" : "down"}">${delta > 0 ? "+" : ""}${nf(delta)}</span>` : '<span class="mmh-delta">no change</span>'}</div>`;
    let lines = "";
    if (unch) lines = '<li>Nothing changed since the last import. HEROS sent the same data.</li>';
    else {
      const n = (dry ? d : imp) || {};
      const add = dry ? d.added : imp.inserted, upd = dry ? d.matched : imp.updated, arc = dry ? d.archived : imp.archived, drp = dry ? r.dropped : imp.dropped;
      lines = `<li><b>${nf(add)}</b> model rows ${dry ? "will be added" : "were added"}</li><li><b>${nf(upd)}</b> ${dry ? "will be updated" : "were updated"}</li>` +
        `<li class="${arc ? "amber" : ""}"><b>${nf(arc)}</b> ${dry ? "will be archived" : "were archived"} <span class="mmh-grey">(not in HEROS any more, never deleted)</span></li>` +
        `<li><b>${nf(drp)}</b> Drop rows ${dry ? "will be stored" : "are stored"} as archived</li>`;
      void n;
    }
    const info = [];
    if (dev.total) info.push(`<li class="${dev.fromApi >= dev.total * 0.9 ? "ok" : "amber"}">Device is filled for <b>${nf(dev.fromApi)}</b> of ${nf(dev.total)} rows${dev.filledFromOthers ? ` (+${nf(dev.filledFromOthers)} copied from the same model)` : ""}${dev.values && dev.values.length ? ` <span class="mmh-grey">&middot; ${dev.values.map((v) => h(v[0]) + " " + nf(v[1])).join(", ")}</span>` : ""}</li>`);
    if (dev.changed) info.push(`<li class="amber"><b>${nf(dev.changed)}</b> existing rows ${dry ? "would change" : "changed"} Device: ${(dev.changes || []).map((c) => h(c.change) + " (" + nf(c.n) + ")").join(", ")}</li>`);
    else if (r.existing && dev.total) info.push('<li class="ok">No existing Device value changes.</li>');
    const md = r.mainDev || {};
    if (md.total) info.push(`<li class="${md.blank > md.total * 0.1 ? "amber" : "ok"}">Main Dev (HQ / RC): ${(md.values || []).map((v) => h(v[0]) + " <b>" + nf(v[1]) + "</b>").join(" &middot; ") || "none"}${md.blank ? ` &middot; blank <b>${nf(md.blank)}</b>` : ""} <span class="mmh-grey">&middot; ${md.toSet ? (dry ? "will be set on <b>" : "was set on <b>") + nf(md.toSet) + "</b> rows" : "no change"}</span></li>`);
    if (dev.newValues && dev.newValues.length) info.push(`<li class="amber">Device names PRISM has not seen before: <b>${dev.newValues.map(h).join(", ")}</b>. Check the PIC mapping (Device + Tool) for them.</li>`);
    (r.warnings || []).forEach((w) => info.push(`<li class="amber">${h(w)}</li>`));
    const list = (arr) => (arr && arr.length ? `<table class="mmh-mini"><tbody>${arr.map((x) => `<tr><td>${h(x.model_name)}</td><td>${h(x.region)}</td><td>${h(x.tool)}</td><td>${h(x.device)}</td></tr>`).join("")}</tbody></table>` : '<div class="mmh-grey">none</div>');
    const ex = (d.added || d.archived) && !unch ? `<details class="mmh-det"><summary>Show examples</summary><div class="mmh-cols"><div><div class="mmh-grey">Added (first 10)</div>${list(r.samples && r.samples.added)}</div><div><div class="mmh-grey">${dry ? "Will be archived" : "Archived"} (first 10)</div>${list(r.samples && r.samples.archived)}</div></div></details>` : "";
    return `<div class="mmh-res">${head}${big}<ul class="mmh-lines">${lines}</ul><ul class="mmh-lines mmh-info">${info.join("")}</ul>${ex}</div>`;
  }
  function renderPull() {
    const el = $("#mmhPaneApi"); if (!el) return;
    const st = MMH.st;
    if (!st) { el.innerHTML = '<div class="mmh-grey">Loading…</div>'; return; }
    const ad = admin(), dis = !ad || MMH.busy ? "disabled" : "";
    const sel = new Set(selection()), sc = st.sched.cfg, j = MMH.job;
    const chips = st.years.map((y) => `<label class="mmh-chip ${sel.has(y.code) ? "on" : ""} ${ad ? "" : "off"}"><input type="checkbox" data-y="${y.code}" ${sel.has(y.code) ? "checked" : ""} ${dis}/><b>${y.code}</b><span>${y.active ? nf(y.active) : "no data"}</span></label>`).join("");
    const jobHtml = !j ? "" : (j.state === "running" ? `<div class="mmh-jobline"><b>${j.dryRun ? "Checking" : "Importing"}${j.currentYear ? " " + j.currentYear : ""}…</b> <span class="mmh-grey">by ${h(j.by)} &middot; started ${fmtT(j.startedAt)}</span></div><div class="mmh-bar"><i style="width:${j.years && j.years.length ? Math.max(8, Math.round(j.results.length * 100 / j.years.length)) : 8}%"></i></div>`
      : `<div class="mmh-jobline mmh-grey">${j.dryRun ? "Check" : "Import"} by <b>${h(j.by)}</b> &middot; finished ${fmtT(j.endedAt)}${j.state === "error" ? ` &middot; <b class="mmh-badc">failed: ${h(j.message)}</b>` : ""}</div>`) + (j.results || []).map(resBlock).join("");
    const lastBad = st.years.filter((y) => y.api && y.api.lastAttempt && y.api.lastAttempt.status === "error");
    const dailyRows = st.sched.daily && st.sched.daily.years ? Object.keys(st.sched.daily.years).sort().map((k) => {
      const s = st.sched.daily.years[k];
      return `<div class="mmh-grey">${h(k)}: ${s.ok ? `<span class="mmh-okc">${h(s.status)}</span>` : `<span class="mmh-badc">failed${s.final ? " (not retried)" : " (attempt " + s.attempts + "/" + st.sched.retry.max + ")"}</span>`}${s.message ? " &middot; " + h(s.message) : ""}${s.lastAt ? " &middot; " + fmtT(s.lastAt) : ""}</div>`;
    }).join("") : "";
    const schedYears = st.years.filter((y) => y.active || (sc.years || []).includes(y.code)).map((y) => `<label class="mmh-ck"><input type="checkbox" data-sy="${y.code}" ${(sc.years || []).includes(y.code) || (!(sc.years || []).length && y.active) ? "checked" : ""} ${ad ? "" : "disabled"}/> ${y.code}</label>`).join("");
    el.innerHTML = (ad ? "" : '<div class="mmh-note">&#128274; Only an admin can update data. You can still see the status here.</div>') +
      '<div class="mmh-steps">' +
      `<div class="mmh-step"><span class="mmh-n">1</span><div class="mmh-sb"><div class="mmh-stt">Choose the model years</div><div class="mmh-chips">${chips}</div></div></div>` +
      `<div class="mmh-step"><span class="mmh-n">2</span><div class="mmh-sb"><div class="mmh-stt">Check what would change</div><button type="button" class="btn-light mmh-btn" id="mmhCheck" ${dis}>Check</button><div class="mmh-sts">Downloads and compares. Nothing is written.</div></div></div>` +
      `<div class="mmh-step"><span class="mmh-n">3</span><div class="mmh-sb"><div class="mmh-stt">Update the Model Master</div><button type="button" class="btn-dark mmh-btn" id="mmhPullBtn" ${dis}>Pull &amp; Import</button><div class="mmh-sts">Asks for confirmation first.</div></div></div></div>` +
      `<details class="mmh-adv" id="mmhAdv" ${MMH.advOpen ? "open" : ""}><summary>Advanced options</summary><div class="mmh-adv-in"><label class="mmh-ck"><input type="checkbox" id="mmhForce" ${MMH.force ? "checked" : ""} ${ad ? "" : "disabled"}/> Import even if the data is unchanged</label>` +
      `<label class="mmh-ck"><input type="checkbox" id="mmhShrink" ${MMH.shrink ? "checked" : ""} ${ad ? "" : "disabled"}/> Allow a much smaller result or different IDs</label><div class="mmh-grey">Only use these two when the Check result is really what you expect.</div></div></details>` +
      (lastBad.length ? lastBad.map((y) => `<div class="mmh-warnline">&#9888; The last attempt for ${h(y.code)} failed: ${h(y.api.lastAttempt.message || "")}</div>`).join("") : "") +
      `<div class="mmh-results">${jobHtml}</div>` +
      `<div class="mmh-sched"><div class="mmh-sched-row"><b>Daily auto-update</b><span class="mmh-pill ${sc.enabled ? "on" : "off"}">${sc.enabled ? "ON" : "OFF"}</span>` +
      `<span class="mmh-grey">${sc.enabled ? `every day ${String(sc.hour).padStart(2, "0")}:00 ${h(sc.tz)} &middot; next ${fmtT(st.sched.nextRunAt)}` : "not scheduled"}${st.schedulerOff ? " &middot; disabled by MM_HEROS_SCHED=off" : ""}</span>` +
      `<button type="button" class="m-link mmh-setup" id="mmhSetup">${MMH.schedOpen ? "Hide" : "Set up"}</button></div>` +
      `<div class="mmh-sched-box" id="mmhSchedBox" ${MMH.schedOpen ? "" : "hidden"}><div class="mmh-row"><label class="mmh-ck"><input type="checkbox" id="mmhSOn" ${sc.enabled ? "checked" : ""} ${ad ? "" : "disabled"}/> Run every day at</label>` +
      `<select id="mmhSHour" ${ad ? "" : "disabled"}>${Array.from({ length: 24 }, (_, i) => `<option value="${i}" ${i === sc.hour ? "selected" : ""}>${String(i).padStart(2, "0")}:00</option>`).join("")}</select>` +
      `<select id="mmhSTz" ${ad ? "" : "disabled"}>${["Asia/Jakarta", "Asia/Seoul", "UTC"].map((z) => `<option ${z === sc.tz ? "selected" : ""}>${z}</option>`).join("")}</select></div>` +
      `<div class="mmh-row"><span class="mmh-lbl">Years</span>${schedYears}<button type="button" class="btn-dark mmh-sm" id="mmhSSave" ${ad ? "" : "disabled"}>Save schedule</button></div>` +
      `<div class="mmh-grey">The HEROS cache refreshes around 10:00 WIB, so 11:00 is a safe hour. A temporary error is retried ${st.sched.retry.max}&times; every ${st.sched.retry.gapMin} min. A result that is much smaller is never imported automatically.${st.sched.lock ? ` Running now by ${h(st.sched.lock.by)}.` : ""}</div>${dailyRows}</div></div>`;
    $$("input[data-y]", el).forEach((cb) => cb.addEventListener("change", () => { if (cb.checked) MMH.sel.add(cb.dataset.y); else MMH.sel.delete(cb.dataset.y); cb.closest(".mmh-chip").classList.toggle("on", cb.checked); }));
    const on = (id, fn) => { const b = $(id, el); if (b) b.addEventListener("click", fn); };
    on("#mmhCheck", () => run(true)); on("#mmhPullBtn", () => run(false));
    const fc = $("#mmhForce", el); if (fc) fc.addEventListener("change", () => { MMH.force = fc.checked; });
    const sk = $("#mmhShrink", el); if (sk) sk.addEventListener("change", () => { MMH.shrink = sk.checked; });
    const adv = $("#mmhAdv", el); if (adv) adv.addEventListener("toggle", () => { MMH.advOpen = adv.open; });
    on("#mmhSetup", () => { MMH.schedOpen = !MMH.schedOpen; const b = $("#mmhSchedBox", el); if (b) b.hidden = !MMH.schedOpen; $("#mmhSetup", el).textContent = MMH.schedOpen ? "Hide" : "Set up"; });
    on("#mmhSSave", saveSched);
  }
  async function run(dry) {
    const yrs = selection();
    if (!yrs.length) { toast("Choose at least one year.", false); return; }
    if (yrs.length > 4) { toast("At most 4 years at a time.", false); return; }
    const nums = yrs.map((c) => yearInfo(c).apiYear);
    if (!dry && !confirm("Model Master of " + yrs.join(", ") + " will be updated from the HEROS API.\nRows missing from HEROS are archived (not deleted).\n\nContinue?")) return;
    MMH.busy = true; renderPull();
    const r = await call("POST", "api/mm-heros/pull", { years: nums, dryRun: dry, force: MMH.force, allowShrink: MMH.shrink });
    if (!r.ok) { toast(r.error || "Could not start.", false); MMH.busy = false; renderPull(); return; }
    MMH.job = r.job; renderPull();
    for (let i = 0; i < 600; i++) {
      await sleep(1200);
      const j = await call("GET", "api/mm-heros/job/" + r.job.id);
      if (!j.ok) { toast(j.error, false); break; }
      MMH.job = j.job; renderPull();
      if (j.job.state !== "running") break;
    }
    const bad = (MMH.job.results || []).filter((x) => x.status === "error").length;
    toast(bad ? bad + " year(s) failed - see the result below." : dry ? "Check finished (nothing was changed)." : "Update finished.", !bad);
    MMH.busy = false;
    await refresh(!dry);
  }
  async function saveSched() {
    const el = $("#mmhPaneApi");
    const body = { enabled: $("#mmhSOn", el).checked, hour: Number($("#mmhSHour", el).value), tz: $("#mmhSTz", el).value, years: $$("input[data-sy]", el).filter((c) => c.checked).map((c) => c.dataset.sy) };
    const r = await call("PUT", "api/mm-heros/schedule", body);
    if (!r.ok) { toast(r.error || "Could not save.", false); return; }
    toast(body.enabled ? `Auto-update ON: every day ${String(body.hour).padStart(2, "0")}:00 ${body.tz}.` : "Auto-update OFF.", true);
    await refresh(false);
  }

  // ================================================================ data table
  const COLS = [["model_name", "Model Name"], ["region", "Region"], ["grade", "Grade"], ["inch", "Inch"], ["series", "Series"], ["tool", "Tool"], ["device", "Device"], ["main_dev", "Main Dev"], ["final_status", "Final Status"], ["state", "Status"]];
  const FILTERABLE = ["region", "grade", "series", "tool", "device", "main_dev", "final_status"];
  const stateOf = (r) => (r.archived ? (String(r.final_status).toLowerCase() === "drop" ? "Dropped" : "Archived") : "Active");
  function view() {
    let rows = (MMH.rows || []).map((r) => (r.state ? r : Object.assign(r, { state: stateOf(r) })));
    const sc = MMH.scope;
    if (sc !== "all") rows = rows.filter((r) => r.state.toLowerCase() === sc);
    FILTERABLE.forEach((c) => { const s = MMH.f[c]; if (s && s.size) rows = rows.filter((r) => s.has(r[c] || "")); });
    const t = (MMH.q || "").trim();
    if (t) {
      const wild = /[*_]/.test(t);
      const re = wild ? new RegExp("^" + t.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/_/g, ".") + "$", "i") : null;
      rows = rows.filter((r) => (wild ? re.test(r.model_name) : [r.model_name, r.region, r.grade, r.series, r.tool, r.device, r.main_dev, r.inch].join(" ").toLowerCase().includes(t.toLowerCase())));
    }
    const { col, dir } = MMH.sort;
    if (col && dir) rows = rows.slice().sort((a, b) => { const x = a[col] || "", y = b[col] || ""; const c = col === "inch" ? Number(x) - Number(y) : String(x).localeCompare(String(y)); return dir === "asc" ? c : -c; });
    return rows;
  }
  function distinct(c) { return [...new Set((MMH.rows || []).filter((r) => MMH.scope === "all" || stateOf(r).toLowerCase() === MMH.scope).map((r) => r[c] || ""))].sort(); }
  function renderData() {
    const el = $("#mmhData"); if (!el) return;
    if (!MMH.year) { el.innerHTML = ""; return; }
    if (MMH.loading || MMH.rows == null) { el.innerHTML = `<div class="mmh-head"><div><h3>Model Master data &middot; ${h(MMH.year)}</h3></div></div><div class="mmh-grey">Loading…</div>`; return; }
    const all = view(), total = all.length, pages = Math.max(1, Math.ceil(total / MMH.size));
    if (MMH.page > pages) MMH.page = pages; if (MMH.page < 1) MMH.page = 1;
    const start = (MMH.page - 1) * MMH.size, rows = all.slice(start, start + MMH.size);
    const cnt = { active: 0, archived: 0, dropped: 0 }; (MMH.rows || []).forEach((r) => { cnt[stateOf(r).toLowerCase()]++; });
    const scopeBtn = (k, t, n) => `<button type="button" class="${MMH.scope === k ? "on" : ""}" data-sc="${k}">${t} <span>${nf(n)}</span></button>`;
    const th = COLS.map(([c, l]) => {
      const active = (MMH.f[c] && MMH.f[c].size) ? " active" : "";
      const arrow = MMH.sort.col === c ? (MMH.sort.dir === "asc" ? " &#9650;" : " &#9660;") : "";
      return `<th><span class="mmh-th" data-sort="${c}">${l}${arrow}</span>${FILTERABLE.includes(c) ? ` <span class="mmh-fic${active}" data-fic="${c}" title="Filter ${l}">&#9662;</span>` : ""}</th>`;
    }).join("");
    const badge = (r) => `<span class="mmh-badge ${r.state === "Active" ? "g" : r.state === "Dropped" ? "r" : "y"}">${r.state}</span>`;
    const fs = (r) => (r.final_status ? `<span class="mmh-badge ${String(r.final_status).toLowerCase() === "drop" ? "r" : "b"}">${h(r.final_status)}</span>` : '<span class="mmh-grey">&ndash;</span>');
    const dash = (v) => (v ? h(v) : '<span class="mmh-grey">&ndash;</span>');
    el.innerHTML = `<div class="mmh-head"><div><h3>Model Master data &middot; ${h(MMH.year)}</h3><div class="mmh-sub">${nf(cnt.active)} active &middot; ${nf(cnt.archived)} archived &middot; ${nf(cnt.dropped)} Drop</div></div></div>` +
      `<div class="mmh-tools"><input type="text" id="mmhQ" placeholder="Search model, region, tool…  (* and _ wildcards)" value="${h(MMH.q)}"/><div class="mmh-seg">${scopeBtn("active", "Active", cnt.active)}${scopeBtn("archived", "Archived", cnt.archived)}${scopeBtn("dropped", "Drop", cnt.dropped)}${scopeBtn("all", "All", (MMH.rows || []).length)}</div>` +
      `<button type="button" class="btn-light" id="mmhClr">Clear filters</button></div>` +
      `<div class="mmh-wrap"><table class="rule-table mmh-tbl"><thead><tr>${th}</tr></thead><tbody>` +
      (rows.length ? rows.map((r) => `<tr class="${r.state !== "Active" ? "mmh-dim" : ""}"><td><b>${h(r.model_name)}</b></td><td>${dash(r.region)}</td><td>${dash(r.grade)}</td><td>${dash(r.inch)}</td><td>${dash(r.series)}</td><td>${dash(r.tool)}</td><td>${dash(r.device)}</td><td>${dash(r.main_dev)}</td><td>${fs(r)}</td><td>${badge(r)}</td></tr>`).join("")
        : `<tr><td colspan="10" class="mmh-empty">${(MMH.rows || []).length ? "No row matches the filters." : "No data for " + h(MMH.year) + " yet. Update it from the HEROS API or upload the GDM file above."}</td></tr>`) +
      `</tbody></table></div><div class="mmh-pg"><span class="mmh-grey">${total ? `Showing ${nf(start + 1)} to ${nf(start + rows.length)} of ${nf(total)} entries` : "Showing 0 entries"}</span><div class="mmh-pgc"><button type="button" class="mmh-nav" id="mmhPrev" ${MMH.page <= 1 ? "disabled" : ""}>&#8249;</button><span>Page ${MMH.page} of ${pages}</span><button type="button" class="mmh-nav" id="mmhNext" ${MMH.page >= pages ? "disabled" : ""}>&#8250;</button>` +
      `<select id="mmhSize">${[25, 50, 100, 300].map((n) => `<option ${n === MMH.size ? "selected" : ""}>${n}</option>`).join("")}</select><span class="mmh-grey">/ page</span></div></div>`;
    const q = $("#mmhQ", el);
    q.addEventListener("input", () => { MMH.q = q.value; MMH.page = 1; const pos = q.selectionStart; renderData(); const n = $("#mmhQ"); n.focus(); n.setSelectionRange(pos, pos); });
    $$("[data-sc]", el).forEach((b) => b.addEventListener("click", () => { MMH.scope = b.dataset.sc; MMH.page = 1; renderData(); }));
    $$("[data-sort]", el).forEach((s) => s.addEventListener("click", () => { const c = s.dataset.sort; if (MMH.sort.col !== c) MMH.sort = { col: c, dir: "asc" }; else if (MMH.sort.dir === "asc") MMH.sort.dir = "desc"; else MMH.sort = { col: "", dir: "" }; renderData(); }));
    $$("[data-fic]", el).forEach((ic) => ic.addEventListener("click", (e) => {
      e.stopPropagation();
      const c = ic.dataset.fic, label = COLS.find((x) => x[0] === c)[1];
      if (typeof openChecklistFilter !== "function") return;
      openChecklistFilter(ic, label, distinct(c), MMH.f[c] || new Set(), (set) => { MMH.f[c] = set; MMH.page = 1; renderData(); });
    }));
    $("#mmhClr", el).addEventListener("click", () => { MMH.f = {}; MMH.q = ""; MMH.sort = { col: "", dir: "" }; MMH.page = 1; renderData(); });
    $("#mmhPrev", el).addEventListener("click", () => { MMH.page--; renderData(); });
    $("#mmhNext", el).addEventListener("click", () => { MMH.page++; renderData(); });
    $("#mmhSize", el).addEventListener("change", (e) => { MMH.size = Number(e.target.value); MMH.page = 1; renderData(); });
  }
  async function loadRows() {
    if (!MMH.year) return;
    const code = MMH.year;
    MMH.loading = true; renderData();
    const r = await call("GET", "api/mm-heros/rows?year=" + encodeURIComponent(code));
    if (code !== MMH.year) return;
    MMH.rows = r.ok ? r.rows : []; MMH.loading = false;
    if (!r.ok) toast(r.error || "Could not load the Model Master rows.", false);
    renderData();
  }

  // ================================================================ orchestration
  async function refresh(reloadRows) {
    if (!mount()) return;
    const r = await call("GET", "api/mm-heros/status");
    if (r.ok) MMH.st = r;
    onYear(reloadRows);
    renderOverview(); renderPull();
    if (!MMH.job && MMH.st && MMH.st.job) { MMH.job = MMH.st.job; renderPull(); }
  }
  function onYear(force) {
    const y = selYear();
    if (!y) return;
    if (y !== MMH.year) { MMH.year = y; MMH.rows = null; MMH.f = {}; MMH.q = ""; MMH.page = 1; MMH.scope = "active"; if (MMH.sel && MMH.sel.size <= 1) MMH.sel = new Set([y]); renderOverview(); renderPull(); loadRows(); }
    else if (force) loadRows();
  }
  function wrapFn(name, after) {
    const orig = window[name];
    if (typeof orig !== "function" || orig.__mmh) return;
    const w = function () { const out = orig.apply(this, arguments); const run = () => { try { after(); } catch (e) { console.error("[MMH]", name, e); } }; if (out && typeof out.then === "function") return out.then((v) => { run(); return v; }); run(); return out; };
    w.__mmh = true; window[name] = w;
  }
  wrapFn("loadModelMasterStatus", () => refresh(true));
  wrapFn("renderMMYearPills", () => { if (mount()) { onYear(false); renderOverview(); renderPull(); } });
  const boot = () => { if (mount() && $("#rulePanelModelMaster") && !$("#rulePanelModelMaster").hidden) refresh(true); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
// ===== v3.74: Rule > Model Master: HEROS | HQ Models switch + HQ Models rules =====
// The switch looks like Master > Role / Group Name. HEROS shows everything that was there before; HQ Models shows the rules that decide
// which models are HQ (same fields as Rule > Automation > Models Exclusion) and "Manage HQ Models" (which teams still see them).
// Server side: lib/hq-model.js (routes under /api/models/hq). The HEROS cards are only hidden with CSS, never moved or rebuilt.
(function () {
  "use strict";
  if (window.HQM) return;
  var HQM = (window.HQM = { v: 1, mode: "heros", rows: [], teams: [], allTeams: ["LABEL", "MANUAL", "BOX", "PACKING"], hq: null, total: null, showInactive: false, editId: null });
  var API = "/api/models/hq";
  var TEAM_NAME = { LABEL: "Label", MANUAL: "Manual", BOX: "Box", PACKING: "Packing" };
  var FIELDS = [["model_name", "hqModel"], ["model_name_exception", "hqModelExc"], ["suffix", "hqSuffix"], ["suffix_exception", "hqSuffixExc"], ["remark", "hqRemark"]];
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var h = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var dash = function (s) { return String(s == null ? "" : s).trim() ? h(s) : "&ndash;"; };
  var nf = function (n) { return Number(n || 0).toLocaleString("en-US"); };
  var toast = function (m, ok) { try { showToast(m, ok); } catch (_) { alert(m); } };
  var isAdmin = function () { try { return !!isAdminUser(); } catch (_) { return false; } };
  var canEdit = function () { try { if (typeof hasPerm === "function") return !!hasPerm("rule_edit"); } catch (_) {} return isAdmin(); };
  var who = function () { try { return currentUserSso(); } catch (_) { return ""; } };
  var icon = function (get, fallback) { try { var v = get(); return typeof v === "string" && v ? v : fallback; } catch (_) { return fallback; } };
  var panel = function () { return $("#rulePanelModelMaster"); };

  // ---------------------------------------------------------------- the switch + the HQ section (built once)
  function build() {
    var p = panel();
    if (!p) return false;
    if ($("#mmqSwitch")) return true;
    var sw = document.createElement("div");
    sw.id = "mmqSwitch"; sw.className = "master-subtabs mmq-keep"; sw.setAttribute("role", "tablist"); sw.setAttribute("aria-label", "Model Master");
    sw.innerHTML = '<button type="button" class="master-subtab active" role="tab" aria-selected="true" data-mmq="heros">HEROS</button>' +
      '<button type="button" class="master-subtab" role="tab" aria-selected="false" data-mmq="hq">HQ Models</button>';
    var sec = document.createElement("div");
    sec.id = "mmqHq"; sec.className = "mmq-keep mmq-hq-sec"; sec.hidden = true;
    sec.innerHTML =
      '<div class="rule-card mmh-card mmq-top"><div><div class="mmq-title">HQ Models</div><div class="mmq-sub" id="hqSum">Loading&hellip;</div></div>' +
        '<button type="button" class="btn-dark" id="hqManageBtn">Manage HQ Models</button></div>' +
      '<div class="rule-card mmh-card" id="hqCard">' +
        '<div class="rule-card-head"><h3 id="hqFormTitle">Add an HQ Models rule</h3>' +
          '<div class="rule-card-actions"><button type="button" class="btn-light" id="hqCancelBtn" hidden>Cancel</button><button type="button" class="btn-dark" id="hqAddBtn">+ Add Rule</button></div></div>' +
        '<div class="rule-row">' +
          '<div class="rule-field"><label>Model</label><input id="hqModel" placeholder="OLED65*" autocomplete="off" /></div>' +
          '<div class="rule-field"><label>Model Exc</label><input id="hqModelExc" placeholder="(opt)" autocomplete="off" /></div>' +
          '<div class="rule-field"><label>Suffix</label><input id="hqSuffix" placeholder="*X" autocomplete="off" /></div>' +
          '<div class="rule-field"><label>Suffix Exc</label><input id="hqSuffixExc" placeholder="(opt)" autocomplete="off" /></div>' +
          '<div class="rule-field wide"><label>Remark<span class="req">*</span></label><input id="hqRemark" placeholder="Why these models are HQ" autocomplete="off" /></div>' +
        '</div>' +
        '<div class="mmq-hint">A model that matches an active rule is an <b>HQ model</b>. Model is compared with the part before the dot, Suffix with the part after it. ' +
          '<code>*</code> and <code>_</code> are wildcards, <code>/</code> means OR. Fill in Model or Suffix (or both); every filled field must match, and a model that matches an <b>Exc</b> field is left out. ' +
          'The <b>Models</b> column shows how many models a rule matches right now.</div>' +
      '</div>' +
      '<div class="rule-card mmh-card">' +
        '<div class="panel-head"><h3>All HQ Models Rules <span class="filter-tag" id="hqCountTag">0</span></h3>' +
          '<button type="button" class="show-inactive-toggle" id="hqShowInactiveBtn">Show inactive</button></div>' +
        '<div class="panel-search" style="margin-bottom:10px;"><span class="search-icon"><svg class="svg-ic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg></span>' +
          '<input type="text" id="hqSearch" placeholder="Search... (* and _ wildcards supported)" style="flex:1;border:1px solid #e3e5ea;border-radius:8px;padding:8px 12px;font-size:12.5px;outline:none;" /></div>' +
        '<div class="rule-scroll" style="overflow-x:auto;"><table class="rule-table" id="hqTable"><thead><tr>' +
          '<th>Model</th><th>Model Exc</th><th>Suffix</th><th>Suffix Exc</th><th>Remark</th><th>Models</th><th>Edited By</th><th>Edited At</th><th>Actions</th>' +
        '</tr></thead><tbody id="hqBody"></tbody></table></div>' +
      '</div>';
    p.insertBefore(sec, p.firstChild);
    p.insertBefore(sw, p.firstChild);
    sw.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-mmq]"); if (b) setMode(b.getAttribute("data-mmq")); });
    $("#hqAddBtn", sec).addEventListener("click", save);
    $("#hqCancelBtn", sec).addEventListener("click", clearForm);
    $("#hqManageBtn", sec).addEventListener("click", openManage);
    $("#hqShowInactiveBtn", sec).addEventListener("click", function () {
      HQM.showInactive = !HQM.showInactive;
      $("#hqShowInactiveBtn").textContent = HQM.showInactive ? "Hide inactive" : "Show inactive";
      renderRows();
    });
    $("#hqSearch", sec).addEventListener("input", renderRows);
    FIELDS.forEach(function (f) { $("#" + f[1], sec).addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); save(); } }); });
    $("#hqBody", sec).addEventListener("click", onBodyClick);
    return true;
  }

  function setMode(m) {
    HQM.mode = m === "hq" ? "hq" : "heros";
    try { localStorage.setItem("pmMmSwitch", HQM.mode); } catch (_) {}
    var p = panel(); if (!p) return;
    p.classList.toggle("mmq-on-hq", HQM.mode === "hq");
    $$("[data-mmq]", p).forEach(function (b) {
      var on = b.getAttribute("data-mmq") === HQM.mode;
      b.classList.toggle("active", on); b.setAttribute("aria-selected", on ? "true" : "false");
    });
    var sec = $("#mmqHq"); if (sec) sec.hidden = HQM.mode !== "hq";
    if (HQM.mode === "hq") load();
  }

  // ---------------------------------------------------------------- data
  async function load() {
    if (!build()) return;
    var res = null;
    try { res = await api("GET", API + "/rules"); } catch (_) { res = null; }
    if (!res || res.ok === false) { toast((res && res.error) || "Could not load the HQ Models.", false); res = res || {}; }
    HQM.rows = Array.isArray(res.rows) ? res.rows : [];
    HQM.teams = Array.isArray(res.teams) ? res.teams : [];
    if (Array.isArray(res.all_teams) && res.all_teams.length) HQM.allTeams = res.all_teams;
    HQM.hq = res.hq_total == null ? null : res.hq_total;
    HQM.total = res.model_total == null ? null : res.model_total;
    render();
  }
  function refreshLists() { try { clearViewCache(); } catch (_) {} }

  // ---------------------------------------------------------------- render
  function render() {
    var edit = canEdit();
    var teamTxt = HQM.teams.length ? HQM.teams.map(function (t) { return TEAM_NAME[t] || t; }).join(", ") : "nobody";
    var s = $("#hqSum");
    if (s) s.innerHTML = (HQM.hq == null ? "" : "<b>" + nf(HQM.hq) + "</b> of " + nf(HQM.total) + " models are HQ &middot; ") +
      "HQ models are shown to: <b>" + h(teamTxt) + "</b>";
    var card = $("#hqCard"); if (card) card.hidden = !edit;
    var mb = $("#hqManageBtn"); if (mb) { mb.hidden = !edit; }
    renderRows();
  }
  function visibleRows() {
    var list = HQM.showInactive ? HQM.rows.slice() : HQM.rows.filter(function (r) { return r.active !== false; });
    var term = String((($("#hqSearch") || {}).value) || "").trim();
    if (!term) return list;
    var keys = ["model_name", "model_name_exception", "suffix", "suffix_exception", "remark", "added_by", "edited_by"];
    if (/[*_]/.test(term)) {
      var re = new RegExp("^" + term.replace(/[.+?^$(){}|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/_/g, ".") + "$", "i");
      return list.filter(function (r) { return keys.some(function (k) { return re.test(String(r[k] || "")); }); });
    }
    var t = term.toLowerCase();
    return list.filter(function (r) { return keys.map(function (k) { return r[k] || ""; }).join(" ").toLowerCase().indexOf(t) >= 0; });
  }
  function actions(r, edit) {
    if (!edit) return "";
    var E = icon(function () { return EDIT_SVG; }, "Edit"), D = icon(function () { return DUP_SVG; }, "Copy"), X = icon(function () { return DEACT_SVG; }, "Off"),
        R = icon(function () { return REACT_SVG; }, "On"), T = icon(function () { return DEL_SVG; }, "Del");
    if (r.active === false) {
      return '<span class="rule-actions"><button type="button" class="btn-icon btn-reactivate" data-hq="react" data-id="' + r.id + '" title="Reactivate">' + R + "</button>" +
        (isAdmin() ? '<button type="button" class="btn-icon btn-trash" data-hq="del" data-id="' + r.id + '" title="Delete permanently">' + T + "</button>" : "") + "</span>";
    }
    return '<span class="rule-actions"><button type="button" class="btn-icon btn-edit" data-hq="edit" data-id="' + r.id + '" title="Edit">' + E + "</button>" +
      '<button type="button" class="btn-icon btn-dup" data-hq="dup" data-id="' + r.id + '" title="Duplicate">' + D + "</button>" +
      '<button type="button" class="btn-icon btn-deact" data-hq="off" data-id="' + r.id + '" title="Deactivate">' + X + "</button></span>";
  }
  function renderRows() {
    var body = $("#hqBody"); if (!body) return;
    var edit = canEdit();
    var active = HQM.rows.filter(function (r) { return r.active !== false; }).length;
    var tag = $("#hqCountTag"); if (tag) tag.textContent = HQM.showInactive ? active + " / " + HQM.rows.length : String(active);
    var rows = visibleRows();
    if (!rows.length) {
      var searching = !!String((($("#hqSearch") || {}).value) || "").trim();
      body.innerHTML = '<tr class="empty-row"><td colspan="9">' + (searching ? "No rule matches this search." : "No HQ Models rules" + (HQM.showInactive ? "" : " (active)") + " yet." + (edit ? " Add one above." : "")) + "</td></tr>";
      return;
    }
    body.innerHTML = rows.map(function (r) {
      var off = r.active === false;
      return '<tr' + (off ? ' class="inactive-row"' : "") + ' data-id="' + r.id + '">' +
        "<td>" + dash(r.model_name) + '</td><td class="exc-cell">' + dash(r.model_name_exception) + "</td><td>" + dash(r.suffix) + '</td><td class="exc-cell">' + dash(r.suffix_exception) + "</td>" +
        "<td>" + dash(r.remark) + (off ? '<span class="inactive-pill">inactive</span>' : "") + "</td>" +
        '<td class="mmq-n" title="Models that match this rule right now">' + (r.matches == null ? "&ndash;" : nf(r.matches)) + "</td>" +
        "<td>" + dash(r.edited_by || r.added_by) + "</td><td>" + dash(r.edited_at || r.added_at) + "</td><td>" + actions(r, edit) + "</td></tr>";
    }).join("");
  }

  // ---------------------------------------------------------------- the form
  function byId(id) { return HQM.rows.filter(function (x) { return String(x.id) === String(id); })[0]; }
  function formValues() { var o = {}; FIELDS.forEach(function (f) { o[f[0]] = String((($("#" + f[1]) || {}).value) || "").trim().replace(/\s+/g, " "); }); return o; }
  function fillForm(r) { FIELDS.forEach(function (f) { var e = $("#" + f[1]); if (e) e.value = r ? (r[f[0]] || "") : ""; }); }
  function clearForm() {
    HQM.editId = null; fillForm(null);
    $("#hqFormTitle").textContent = "Add an HQ Models rule";
    $("#hqAddBtn").textContent = "+ Add Rule";
    $("#hqCancelBtn").hidden = true;
  }
  async function save() {
    var o = formValues();
    if (!o.model_name && !o.suffix) { toast("Fill in Model or Suffix. A rule with neither would match every model.", false); return; }
    if (!o.remark) { toast("Please type a Remark (why these models are HQ).", false); return; }
    var btn = $("#hqAddBtn"); btn.disabled = true;
    try {
      o.added_by = who();
      var res = HQM.editId == null ? await api("POST", API + "/rules", o) : await api("PUT", API + "/rules/" + encodeURIComponent(HQM.editId), o);
      if (!res || res.ok !== true) { toast((res && res.error) || "Could not save the rule.", false); return; }
      toast(HQM.editId == null ? "Rule added." : "Rule updated.", true);
      clearForm(); refreshLists(); await load();
    } finally { btn.disabled = false; }
  }
  async function setActive(id, on) {
    var res = await api("PUT", API + "/rules/" + encodeURIComponent(id) + "/active", { active: on });
    if (!res || res.ok !== true) { toast((res && res.error) || "Could not change the rule.", false); return; }
    if (String(HQM.editId) === String(id) && !on) clearForm();
    toast(on ? "Rule reactivated." : "Rule deactivated.", true);
    refreshLists(); await load();
  }
  async function remove(id) {
    var r = byId(id);
    if (!confirm('Delete "' + ((r && (r.model_name || r.suffix)) || "this rule") + '" permanently?\n\nThis cannot be undone. To keep it recoverable, leave it deactivated instead.')) return;
    var res = await api("DELETE", API + "/rules/" + encodeURIComponent(id), {});
    if (!res || res.ok !== true) { toast((res && res.error) || "Could not delete the rule.", false); return; }
    toast("Rule deleted permanently.", true);
    refreshLists(); await load();
  }
  function onBodyClick(e) {
    var b = e.target.closest && e.target.closest("[data-hq]"); if (!b) return;
    var id = b.getAttribute("data-id"), a = b.getAttribute("data-hq"), r = byId(id);
    if (a === "edit" && r) {
      HQM.editId = r.id; fillForm(r);
      $("#hqFormTitle").textContent = "Edit HQ Models rule";
      $("#hqAddBtn").textContent = "Update Rule"; $("#hqCancelBtn").hidden = false;
      $("#hqModel").focus();
    } else if (a === "dup" && r) {
      HQM.editId = null; fillForm(r);
      $("#hqFormTitle").textContent = "Add an HQ Models rule";
      $("#hqAddBtn").textContent = "+ Add Rule"; $("#hqCancelBtn").hidden = false;
      $("#hqRemark").focus(); toast("Copied into the form. Change what you need, then Add Rule.", true);
    } else if (a === "off") setActive(id, false);
    else if (a === "react") setActive(id, true);
    else if (a === "del") remove(id);
  }

  // ---------------------------------------------------------------- Manage HQ Models (which teams still see HQ models)
  var mg = { open: false, draft: null };
  function mgEnsure() {
    var ov = $("#hqMgOverlay"); if (ov) return ov;
    ov = document.createElement("div"); ov.id = "hqMgOverlay"; ov.className = "modal-overlay"; ov.hidden = true;
    ov.innerHTML = '<div class="modal mmq-modal" role="dialog" aria-modal="true" aria-labelledby="hqMgTitle">' +
      '<div class="modal-head"><h3 id="hqMgTitle">Manage HQ Models</h3><button class="modal-close" type="button" aria-label="Close">&times;</button></div>' +
      '<div class="mmq-mg-body"><div class="mmq-mg-note">Tick the teams that still work on HQ models. HQ models are hidden from the Compose and Crosscheck lists (Daily and Audit) of every team that is <b>not</b> ticked. ' +
        'Nothing is deleted: anything already recorded stays saved, and the models come back as soon as you tick the team again.</div>' +
        '<div class="mmq-mg-list" id="hqMgList"></div>' +
        '<div class="mmq-mg-note mmq-mg-sub">Box &amp; Packing is one page: it shows HQ models when Box or Packing is ticked.</div></div>' +
      '<div class="modal-foot mmq-mg-foot"><button type="button" class="btn-light" id="hqMgCancel">Cancel</button><button type="button" class="btn-dark" id="hqMgSave">Save</button></div></div>';
    document.body.appendChild(ov);
    var close = function () { ov.hidden = true; mg.open = false; };
    $(".modal-close", ov).addEventListener("click", close);
    $("#hqMgCancel", ov).addEventListener("click", close);
    ov.addEventListener("mousedown", function (e) { if (e.target === ov) close(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !ov.hidden) close(); });
    $("#hqMgSave", ov).addEventListener("click", mgSave);
    return ov;
  }
  function mgPaint() {
    var box = $("#hqMgList"); if (!box || !mg.draft) return;
    box.innerHTML = HQM.allTeams.map(function (t) {
      var on = mg.draft.indexOf(t) >= 0;
      return '<label class="mmq-mg-row' + (on ? " on" : "") + '"><input type="checkbox" data-t="' + h(t) + '"' + (on ? " checked" : "") + ' /><span><b>' + h(TEAM_NAME[t] || t) + "</b><small>" +
        (on ? "Sees HQ models" : "HQ models are hidden") + "</small></span></label>";
    }).join("");
    $$("input[data-t]", box).forEach(function (cb) {
      cb.addEventListener("change", function () {
        var t = cb.getAttribute("data-t"), i = mg.draft.indexOf(t);
        if (cb.checked && i < 0) mg.draft.push(t); else if (!cb.checked && i >= 0) mg.draft.splice(i, 1);
        mgPaint();
        var again = $("input[data-t=\"" + t + "\"]", box); if (again) again.focus();
      });
    });
  }
  function openManage() {
    var ov = mgEnsure();
    mg.draft = HQM.teams.slice(); mg.open = true;
    mgPaint(); ov.hidden = false;
    var f = $("input[data-t]", ov); if (f) f.focus();
  }
  async function mgSave() {
    var ov = $("#hqMgOverlay"), btn = $("#hqMgSave", ov); if (btn.disabled) return;
    btn.disabled = true;
    try {
      var res = await api("PUT", API + "/teams", { teams: mg.draft });
      if (!res || res.ok !== true) { toast((res && res.error) || "Could not save.", false); return; }
      toast("HQ Models saved. People see the change when their list reloads.", true);
      ov.hidden = true; mg.open = false; refreshLists(); await load();
    } finally { btn.disabled = false; }
  }

  // ---------------------------------------------------------------- start
  function init() {
    if (!build()) return;
    var m = "heros";
    try { m = localStorage.getItem("pmMmSwitch") === "hq" ? "hq" : "heros"; } catch (_) {}
    if (m === "hq") setMode("hq");
  }
  window.HQM.open = function () { build(); setMode("hq"); };
  window.HQM.init = init;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
