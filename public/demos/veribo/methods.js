// public/methods.js  (v3)  -  Rule + Automation + Manual, run jobs, layout,
// dashboard method filter, settings, auto sync, live online, history, feedback.
// ===========================================================================
// Loaded AFTER script.js. Everything is added by injecting DOM and wrapping a
// few existing functions; script.js itself is not modified.
// ===========================================================================
(function () {
  "use strict";
  if (window.PM) return;
  const PM = (window.PM = { tab: "rule", stripActive: null, token: "", sel: {}, jobId: localStorage.getItem("pmJobId") || "",
                            dashMethod: localStorage.getItem("pmDashMethod") || "ALL", cfg: null, failedOnly: false });

  if (!window.SimParse) { const s = document.createElement("script"); s.src = "sim-parse.js"; document.head.appendChild(s); }

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const h = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const stage = () => { try { return currentStage === "compose" ? "compose" : "crosscheck"; } catch (_) { return "crosscheck"; } };
  const ROLE_TITLE = { LABEL: "Label", MANUAL: "Manual", BOX: "Box", PACKING: "Packing", BOXPACK: "Box & Packing" };
  const MNAME = { rule: "Self Check", auto: "Automation", manual: "Judgement" };   // v3.11: labels only, keys unchanged
  const AUTO_WORD = { none: "Not run", match: "Match", issue: "Issues", na: "Not required" };
  const issuesOf = (c) => (c ? c.diff + c.missing + c.extra : 0);
  const viewId = () => { try { return stage() + "|" + currentTeam; } catch (_) { return stage(); } };
  const selSet = () => (PM.sel[viewId()] ||= new Set());
  const nowWib = () => new Date().toLocaleString("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  const fmtWib = (iso) => {
    if (!iso) return "-";
    const d = new Date(iso); if (isNaN(d)) return String(iso);
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
    const g = (t) => (p.find((x) => x.type === t) || {}).value || "";
    return `${g("year")}-${g("month")}-${g("day")} ${g("hour")}:${g("minute")} WIB`;
  };
  const toast = (m, ok) => { try { showToast(m, ok); } catch (_) { alert(m); } };
  const admin = () => { try { return isAdminUser(); } catch (_) { return false; } };

  function unitOf(m) {
    if (!m) return null;
    if (isBP()) { const x = m.roles && m.roles[bpPill]; return (x && x.method) || m.method || null; }
    return m.method || null;
  }
  // ===== v3.4: Manual / Automation / Validation (Rule + Manual shown as ONE check, "M") =====
  // The server still stores Rule (the Record result) and the Manual verdict separately. The screen shows
  // ONE "Manual" check: green = OK, red = NG, grey = not done. A small orange dot = look again
  // (outdated, BOM changed since, or only partly checked).
  // M_FOLLOW_SETTINGS = true : Manual only needs the parts that Settings counts for Complete
  //                            (so it always agrees with Complete).
  //                     false: Manual always needs BOTH the Record (rule) and the Manual verdict.
  const M_FOLLOW_SETTINGS = true;
  const countedKey = (C, k) => (k === "manual" ? (C.includes("rule") || C.includes("manual")) : C.includes(k));
  const VAL_STATE = { cls: "idle", flag: false, tip: "Validation: coming soon (not counted for Complete yet)" };
  function mState(u) {
    u = u || {};
    const C = u.counted || ["rule", "auto", "manual"];
    const man = u.manual || {};
    let useRule = true, useMan = true;
    if (M_FOLLOW_SETTINGS && (C.includes("rule") || C.includes("manual"))) { useRule = C.includes("rule"); useMan = C.includes("manual"); }
    const rs = u.rule === "ok" ? "ok" : u.rule === "ng" ? "ng" : "idle";
    const ms = man.checked ? (man.result === "NG" ? "ng" : "ok") : "idle";
    const parts = [];
    if (useRule) parts.push(rs);
    if (useMan) parts.push(ms);
    const cls = parts.indexOf("ng") >= 0 ? "ng" : (parts.length && parts.every((s) => s === "ok") ? "ok" : "idle");
    const flag = !!((useMan && (man.stale || man.partial)) || (cls === "idle" && parts.some((s) => s !== "idle")));
    const word = cls === "ok" ? "OK" : cls === "ng" ? "NG" : "Not done yet";
    const rec = (u.rule === "ok" ? "Recorded OK" : u.rule === "ng" ? "Recorded NG" : "Not recorded") + (useRule ? "" : " (not counted)");
    const verdict = man.checked
      ? (man.result || "OK") + (man.by_name ? " by " + man.by_name : "") + (man.at ? " · " + man.at + " WIB" : "") + (man.remark ? " · " + man.remark : "") + (man.stale ? " (BOM changed since)" : "")
      : (man.partial ? "Partly checked" : "Not checked yet");
    const tip = "Self Check: " + word + "\r\n  Record (rule check): " + rec + "\r\n  Judgement: " + verdict + (useMan ? "" : " (not counted)");
    return { cls: cls, flag: flag, tip: tip };
  }
  function aState(u) {
    u = u || {};
    if (u.sim === "na") { const nr = u.sim_na || {}; return { cls: "na", flag: false, tip: "Automation: Not required" + (nr.remark ? "\r\n  " + nr.remark : "") + "\r\n  (an Automation Not Required rule applies; see Rule > Automation)" }; }
    const cls = u.sim === "match" ? "ok" : u.sim === "issue" ? "ng" : "idle";
    const word = u.sim === "issue" ? "Issues (" + issuesOf(u.sim_counts) + ")" : (AUTO_WORD[u.sim] || "Not run");
    const flag = !!(u.sim_outdated && u.sim !== "none");
    return { cls: cls, flag: flag, tip: "Automation: " + word + (flag ? " · outdated (the BOM was synced after this run)" : "") };
  }
  async function refreshKeep() {
    try { clearViewCache(); await backgroundRefresh(viewKey()); } catch (e) { console.error("[PM] refresh", e); }
    if (typeof selectedModel !== "undefined" && selectedModel) PM.afterSelect(selectedModel);
  }
  PM.refresh = refreshKeep;
    // v3.28: after a BOM pull the saved parts changed: forget the parts the page kept, reload the list and redraw the open model.
    PM.afterPull = async function () {
      try { if (typeof partsCache === "object" && partsCache) Object.keys(partsCache).forEach(function (k) { delete partsCache[k]; }); } catch (_) {}
      try { if (typeof MMINFO_CACHE === "object" && MMINFO_CACHE) Object.keys(MMINFO_CACHE).forEach(function (k) { delete MMINFO_CACHE[k]; }); } catch (_) {}
      await refreshKeep();
      try {
        const cur = (typeof selectedModel !== "undefined") ? selectedModel : null;
        const nm = cur ? MODELS.find(function (x) { return x.model_suffix === cur.model_suffix; }) : null;
        if (nm && typeof selectModel === "function") await selectModel(nm);
      } catch (e) { console.error("[PM] after pull", e); }
    };
  function listRows() { try { if (typeof visibleRows === "function") return visibleRows(); } catch (_) {} return MODELS.slice(); }

  // =========================================================================
  // 1. NPDM token + run calls
  // =========================================================================
  async function getToken(force) {
    if (PM.token && !force) return PM.token;
    try { PM.token = (typeof browserToken === "function") ? (await browserToken()) || "" : ""; } catch (_) { PM.token = ""; }
    return PM.token;
  }
  async function npdmPost(url, body) {
    let res = await api("POST", url, { ...body, bearer: PM.token || "" });
    if (res && res.ok !== true && res.need_token) {
      const tok = await getToken(true);
      if (tok) res = await api("POST", url, { ...body, bearer: tok });
    }
    return res;
  }

  // =========================================================================
  // 2. MODEL LIST: selection, Checks column, progress strip, toolbar
  // =========================================================================
  // v3.4 dots: M (Manual), A (Automation), V (Validation)
      // v3.42: a model judged OK WITH a remark gets a small orange dot on its S (Self Check) check, so the comment is not missed.
    function noteOf(mt) { const man = (mt && mt.manual) || {}; return !!(man.checked && man.result === "OK" && String(man.remark || "").trim()); }
    function noteTip(mt) { return noteOf(mt) ? "\r\nComment (judged OK): " + String(mt.manual.remark).trim().slice(0, 200) : ""; }
    function dotsHtml(m) {
    const mt = m && m.method;
    if (!mt) return '<span class="m-none">–</span>';
    const M = mState(mt), A = aState(mt);
    const counted = mt.counted || ["rule", "auto", "manual"];
    const names = [];
    if (countedKey(counted, "manual")) names.push("Self Check");
    if (counted.indexOf("auto") >= 0) names.push("Automation");
    const need = mt.need || counted.length;
    const rule = need >= counted.length ? "all counted checks are done" : "at least " + need + " counted check" + (need === 1 ? "" : "s") + " are done";
    const tip = M.tip + "\r\n" + A.tip + "\r\n" + VAL_STATE.tip + "\r\nComplete when " + rule + (names.length ? " (" + names.join(" / ") + ")" : "");
    const dot = function (st, letter, off, note) { return '<i class="m-dot ' + st.cls + (st.flag ? " flag" : "") + (off ? " off" : "") + (note ? " note" : "") + '">' + letter + (note ? '<b class="m-cmt"></b>' : "") + "</i>"; };
    return '<span class="m-dots" title="' + h(tip + noteTip(mt)) + '">' + dot(M, "S", !countedKey(counted, "manual"), noteOf(mt)) + dot(A, "A", counted.indexOf("auto") < 0) + dot(VAL_STATE, "V", true) + "</span>";
  }
  PM.decorateList = function () {
    const view = $("#view-crosscheck");
    if (!view) return;
    const tbody = $("#modelTableBody");
    if (!tbody) return;
    const idx = new Map();
    MODELS.forEach((m) => idx.set(m.model_suffix, m));
    const sel = selSet();
    $$("tr[data-suffix]", tbody).forEach((tr) => {
      const m = idx.get(tr.getAttribute("data-suffix"));
      if (!$(".m-checks", tr)) {
        const td = document.createElement("td");
        td.className = "m-checks";
        td.innerHTML = dotsHtml(m);
        tr.appendChild(td);
      }
      const first = tr.cells[0];
      if (m && first && !$(".m-sel", first)) {
        const lab = document.createElement("label");
        lab.className = "m-sel"; lab.title = "Select for Run";
        lab.innerHTML = `<input type="checkbox" ${sel.has(m.id) ? "checked" : ""}/>`;
        lab.addEventListener("click", (e) => e.stopPropagation());
        $("input", lab).addEventListener("change", (e) => { if (e.target.checked) sel.add(m.id); else sel.delete(m.id); syncSelUi(); });
        first.insertBefore(lab, first.firstChild);
      }
    });
    const empty = $("tr.empty-row td", tbody);
    if (empty) empty.colSpan = 6;
    syncSelUi();
    cfRender();
  };

  function syncSelUi() {
    const sel = selSet();
    const pageBoxes = $$("#modelTableBody .m-sel input");
    const head = $("#mSelAll");
    if (head) {
      const n = pageBoxes.filter((b) => b.checked).length;
      head.checked = pageBoxes.length > 0 && n === pageBoxes.length;
      head.indeterminate = n > 0 && n < pageBoxes.length;
    }
    const btn = $("#mRunSelBtn");
    if (btn) { btn.disabled = !sel.size || !hasRunPerm(); btn.title = hasRunPerm() ? "Run Automation (NPDM simulation) for the selected models" : "You do not have permission to run Automation"; btn.innerHTML = `&#9654; Run Automation${sel.size ? " (" + sel.size + ")" : ""}`; }
      const pbtn = $("#mPullSelBtn");
      if (pbtn) { pbtn.disabled = !sel.size; pbtn.innerHTML = `&#8635; Pull BOM${sel.size ? " (" + sel.size + ")" : ""}`; }
    const all = $("#mSelFiltered");
    if (all) {
      const rows = listRows();
      const allOn = rows.length > 0 && rows.every((m) => sel.has(m.id));
      all.textContent = allOn ? "Clear selection" : `Select all ${rows.length}`;
      all.hidden = !rows.length && !sel.size;
    }
  }

  // v3.4 checking-method bar: Manual (Rule + Manual merged), Automation, Validation (coming soon), Complete
  const STRIP = [
    { k: "manual", label: "Self Check", done: (m) => mState(m.method).cls !== "idle" },
    { k: "auto", label: "Automation", done: (m) => m.method.sim !== "none" },
    { k: "val", label: "Validation", done: () => false },
    { k: "full", label: "Complete", done: (m) => !!m.method.complete }
  ];
  function renderStrip() {
    const panel = $("#stagePanel");
    const kpi = panel && $(".kpi-row", panel);
    if (!kpi) return;
    let el = $("#mStrip");
    if (!el) { el = document.createElement("div"); el.id = "mStrip"; el.className = "m-strip m-blk"; el.setAttribute("data-blk", "strip"); kpi.parentNode.insertBefore(el, kpi.nextSibling); PM.applyLayout(); }
    if (PM.stripActive && !(filters && filters.dash)) PM.stripActive = null;
    const rows = MODELS.filter((m) => m.method && m.status !== "Waiting for Release");
    if (!rows.length) { el.innerHTML = '<div class="m-strip-title">Checking method</div><div class="m-strip-empty">No model to track yet.</div>'; gripOn(el); return; }
    const counted = (rows[0].method.counted) || ["rule", "auto", "manual"];
    el.innerHTML = '<div class="m-strip-title">Checking method</div>' + STRIP.map((s) => {
      if (s.k === "val") {
        return '<div class="m-strip-cell off soon" title="Validation: coming soon. Not counted for Complete yet."><span class="m-strip-top"><b>' + h(s.label) + '</b><span>Coming soon</span></span><span class="m-strip-bar"><i style="width:0%"></i></span></div>';
      }
      const n = rows.filter(s.done).length, pct = Math.round(n * 100 / rows.length);
      const off = s.k !== "full" && !countedKey(counted, s.k);
      return '<button type="button" class="m-strip-cell' + (PM.stripActive === s.k ? " active" : "") + (off ? " off" : "") + '" data-mf="' + s.k + '" title="' + (off ? "Not counted for Complete (Settings)" : "Click to list the models NOT done yet") + '">' +
        '<span class="m-strip-top"><b>' + h(s.label) + '</b><span>' + n + " / " + rows.length + " <em>" + pct + "%</em></span></span>" +
        '<span class="m-strip-bar"><i style="width:' + pct + '%"></i></span></button>';
    }).join("");
    gripOn(el);
    $$("button.m-strip-cell", el).forEach((b) => b.addEventListener("click", () => {
      const k = b.getAttribute("data-mf");
      if (PM.stripActive === k) { PM.stripActive = null; filters.dash = null; const t = $("#filterTag"); if (t) t.hidden = true; }
      else {
        const def = STRIP.find((x) => x.k === k);
        PM.stripActive = k;
        filters.dash = new Set(rows.filter((m) => !def.done(m)).map((m) => m.model_suffix));
        const t = $("#filterTag"); if (t) { t.hidden = false; t.textContent = "Not done: " + def.label; }
      }
      currentPage = 1; buildModelTable();
    }));
  }
  function injectListUi() {
    const hr = $("#view-crosscheck .model-table thead tr");
    if (hr && !$(".m-th", hr)) {
      const th = document.createElement("th");
      th.className = "m-th";
      th.innerHTML = '<span class="th-in" title="S = Self Check, A = Automation, V = Validation. Faded = not counted for Complete.">Checks</span>';
      hr.appendChild(th);
      const first = hr.cells[0];
      if (first && !$("#mSelAll")) {
        const lab = document.createElement("label");
        lab.className = "m-sel"; lab.title = "Select every model on this page";
        lab.innerHTML = '<input type="checkbox" id="mSelAll"/>';
        lab.addEventListener("click", (e) => e.stopPropagation());
        first.insertBefore(lab, first.firstChild);
        $("#mSelAll").addEventListener("change", (e) => {
          const sel = selSet();
          const idx = new Map(MODELS.map((m) => [m.model_suffix, m]));
          $$("#modelTableBody tr[data-suffix]").forEach((tr) => { const m = idx.get(tr.getAttribute("data-suffix")); if (m) { if (e.target.checked) sel.add(m.id); else sel.delete(m.id); } });
          $$("#modelTableBody .m-sel input").forEach((b) => { b.checked = e.target.checked; });
          syncSelUi();
        });
      }
    }
    const exp = $("#exportBtn");
    if (exp && !$("#mRunSelBtn")) {
      const wrap = document.createElement("span");
      wrap.className = "m-head-actions";
      exp.parentNode.insertBefore(wrap, exp);
      wrap.innerHTML =
        '<button type="button" class="m-link" id="mSelFiltered" hidden></button>' +
        '<button type="button" class="btn-light" id="mRunSelBtn" disabled title="Run Automation (NPDM simulation) for the selected models">&#9654; Run Automation</button>' +
          '<button type="button" class="btn-light" id="mPullSelBtn" disabled title="Pull the latest BOM from NPDM for the selected models (the same as Pull latest BOM, for many models)">&#8635; Pull BOM</button>' +
        '<button type="button" class="btn-light m-icon-btn" id="mUploadBtn" title="Upload saved NPDM simulation file(s) — fallback when NPDM cannot be reached">&#8613;</button>' +
        '<input type="file" id="mFileInput" multiple accept=".txt,.json,.log,.har" hidden/>';
      wrap.appendChild(exp);
      $("#mSelFiltered").addEventListener("click", () => {
        const sel = selSet(), rows = listRows();
        const allOn = rows.length > 0 && rows.every((m) => sel.has(m.id));
        if (allOn) sel.clear(); else rows.forEach((m) => sel.add(m.id));
        $$("#modelTableBody .m-sel input").forEach((b) => { const tr = b.closest("tr"); const m = MODELS.find((x) => x.model_suffix === tr.getAttribute("data-suffix")); b.checked = !!(m && sel.has(m.id)); });
        syncSelUi();
      });
      $("#mRunSelBtn").addEventListener("click", () => PM.runSelected());
        $("#mPullSelBtn").addEventListener("click", () => PM.pullSelected());
      const fi = $("#mFileInput");
      $("#mUploadBtn").addEventListener("click", () => fi.click());
      fi.addEventListener("change", () => { const f = Array.from(fi.files || []); fi.value = ""; PM.upload(f); });
    }
    const left = $("#view-crosscheck .panel-left");
    if (left && !left.__pmDrop) {
      left.__pmDrop = true;
      ["dragenter", "dragover"].forEach((ev) => left.addEventListener(ev, (e) => {
        if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes("Files")) return;
        e.preventDefault(); left.classList.add("m-drop");
      }));
      ["dragleave", "drop"].forEach((ev) => left.addEventListener(ev, () => left.classList.remove("m-drop")));
      left.addEventListener("drop", (e) => {
        if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
        e.preventDefault(); PM.upload(e.dataTransfer.files);
      });
    }
  }

  // =========================================================================
  // 3. RUN JOBS + LOG BOX
  // =========================================================================
  PM.runSelected = async function () {
    const ids = [...selSet()];
    if (!ids.length) return;
    if (ids.length > 50 && !confirm(`Run Automation for ${ids.length} models? They run on the server; you can close this page.`)) return;
    await getToken(false);
    const skip = !!($("#mSkipFresh") ? $("#mSkipFresh").checked : true);
    let res = await api("POST", "/api/methods/jobs", { model_ids: ids, stage: stage(), skip_fresh: skip, bearer: PM.token || "" });
    if (res && res.need_token) { await getToken(true); res = await api("POST", "/api/methods/jobs", { model_ids: ids, stage: stage(), skip_fresh: skip, bearer: PM.token || "" }); }
    if (!res || res.ok !== true) { toast((res && res.error) || "Could not start the run.", false); return; }
    PM.jobId = res.job.id; localStorage.setItem("pmJobId", PM.jobId);
    PM.hidden = PM.hidden || [];
    selSet().clear(); $$("#modelTableBody .m-sel input").forEach((b) => { b.checked = false; }); syncSelUi();
    toast(`Run started for ${ids.length} model(s).`, true);
    PM.pollJob(true);
    const log = $("#mLog"); if (log) log.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  // v3.28: Pull BOM = pull the latest BOM from NPDM for the selected models. A server job, like Run Automation: closing the page does
// not stop it. Every model is pulled exactly like the single "Pull latest BOM" button. The models stay selected afterwards, so you can
// run Automation on them next.
    PM.pullSelected = async function () {
      const ids = [...selSet()];
      if (!ids.length) return;
      if (ids.length > 30 && !confirm(`Pull the latest BOM from NPDM for ${ids.length} models? They run on the server; you can close this page.`)) return;
      await getToken(false);
      const send = () => api("POST", "/api/methods/jobs", { model_ids: ids, stage: stage(), kind: "pull", bearer: PM.token || "" });
      let res = await send();
      if (res && res.need_token) { await getToken(true); res = await send(); }
      if (!res || res.ok !== true) { toast((res && res.error) || "Could not start the pull.", false); return; }
      PM.jobId = res.job.id; localStorage.setItem("pmJobId", PM.jobId);
      if (PM.hidden) PM.hidden = PM.hidden.filter((x) => x !== PM.jobId);
      toast(`BOM pull started for ${ids.length} model(s). They stay selected, so you can run Automation next.`, true);
      PM.pollJob(true);
      const log = $("#mLog"); if (log) log.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    function ensureLog() {
    const panels = $("#view-crosscheck .panels");
    if (!panels) return null;
    let el = $("#mLog");
    if (!el) {
      el = document.createElement("div");
      el.id = "mLog"; el.className = "panel m-log m-blk"; el.setAttribute("data-blk", "log");
      panels.parentNode.insertBefore(el, panels.nextSibling);
      PM.applyLayout();
    }
    return el;
  }
  const ST_DOT = { ok: "ok", fail: "ng", skipped: "skip", running: "run", queued: "idle" };
  function elapsed(job) {
    const a = Date.parse(job.started_at), b = job.finished_at ? Date.parse(job.finished_at) : Date.now();
    if (!a) return "";
    const s = Math.max(0, Math.round((b - a) / 1000));
    return s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
  }
  // v3.3: estimated time left, from the average time of models already finished
  function etaTxt(job) {
    const c = job.counts || {};
    if (!c.remaining || (c.total || 0) < 3) return "";
    const done = (job.items || []).filter((i) => (i.st === "ok" || i.st === "fail") && i.ms > 0);
    if (done.length < 3) return " · estimating time…";
    const avg = done.reduce((a, i) => a + i.ms, 0) / done.length;
    const par = Math.max(1, Math.min(job.parallel || 10, c.remaining));
    const ms = c.remaining * avg / par;
    const mins = Math.round(ms / 60000);
    const left = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : mins >= 1 ? `${mins} min` : "< 1 min";
    const end = new Date(Date.now() + ms).toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false });
    return ` · about ${left} left · done ~${end} WIB`;
  }
  function renderLog(job, others) {
    const el = ensureLog(); if (!el) return;
    const otherHtml = (others || []).length
      ? `<div class="m-log-others">${others.map((j) => `<span class="m-log-other" title="${h(j.by_name)} · started ${h(fmtWib(j.started_at))}"><i class="m-live"></i>${h(j.by_name)} · ${j.counts.done}/${j.counts.total}</span>`).join("")}</div>` : "";
    const head = `<div class="m-log-head"><div class="m-log-title"><span class="m-log-ic">&#9881;</span>${job && job.kind === "pull" ? (job.trigger === "run" ? "Run log" : "BOM pull log") : "Automation run log"}${job ? ` <span class="m-log-sub">${h(job.by_name)} · ${h(fmtWib(job.started_at))} · ${job.stage === "compose" ? "Compose" : "Crosscheck"}</span>` : ""}</div>${otherHtml}` +
      `<div class="m-log-tools"><label class="m-ck" title="Skip models whose Automation is newer than their last BOM sync"><input type="checkbox" id="mSkipFresh" ${PM.skipFresh === false ? "" : "checked"}/> Skip up-to-date</label>` +
      `<button type="button" class="m-link" id="mLogClear" ${job && !(job.status === "running" || job.status === "stopping") ? "" : "disabled"} title="Clear this log from the box (a running job cannot be cleared)">&#128465; Clean log</button>` +
      `<button type="button" class="m-link" id="mLayoutReset" title="Put the blocks back in the default order">&#8634; Reset layout</button></div></div>`;
    if (!job) {
      el.innerHTML = head + '<div class="m-log-empty">Tick models in the list, then click <b>&#9654; Run Automation</b> or <b>&#8635; Pull BOM</b>. The run continues on the server even if you close the page.</div>';
      wireLogTools(null); return;
    }
    const c = job.counts;
    const running = job.status === "running" || job.status === "stopping";
    const cls = job.status === "stopped" ? "stopped" : running ? "running" : (c.fail ? "warn" : "done");
    const card = (k, label, v) => `<div class="m-lc m-lc-${k}"><span>${label}</span><b>${v}</b></div>`;
    const items = (job.items || []).filter((i) => !PM.failedOnly || i.st === "fail");
    const order = { running: 0, fail: 1, ok: 2, skipped: 3, queued: 4 };
    const lines = items.slice().sort((a, b) => (order[a.st] - order[b.st]) || String(b.t || "").localeCompare(String(a.t || ""))).slice(0, 400);
    el.innerHTML = head +
      `<div class="m-log-stats">${card("total", "Total", c.total)}${card("ok", "Success", c.ok)}${card("fail", "Fail", c.fail)}${card("skip", "Skipped", c.skipped)}${card("rem", "Remaining", c.remaining)}</div>` +
      `<div class="m-log-prog ${cls}"><div class="m-log-bar"><i style="width:${c.pct}%"></i></div><b>${c.pct}%</b>` +
      `<span class="m-log-state">${running ? (job.status === "stopping" ? "Stopping…" : "Running") : job.status === "stopped" ? "Stopped" : "Finished"} · ${h(elapsed(job))}${running ? `<b class="m-eta">${h(etaTxt(job))}</b>` : ""}</span>` +
      `<span class="m-log-btns"><label class="m-ck"><input type="checkbox" id="mFailOnly" ${PM.failedOnly ? "checked" : ""}/> Failed only</label>` +
      `<button type="button" class="btn-light m-sm" id="mJobStop" ${running ? "" : "disabled"}>Stop</button>` +
      `<button type="button" class="btn-light m-sm" id="mJobRetry" ${!running && c.fail ? "" : "disabled"}>Retry failed (${c.fail})</button></span></div>` +
      `<div class="m-log-list">${lines.length ? lines.map((i) => `<div class="m-ll ${i.st}"><span class="m-ll-t">${i.t ? h(new Date(i.t).toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta", hour12: false })) : "--:--:--"}</span><i class="m-ll-dot ${ST_DOT[i.st]}"></i><b class="m-ll-m">${h(i.m)}</b><span class="m-ll-msg">${h(i.st === "queued" ? "Waiting" : i.st === "running" ? (job.kind === "pull" ? (job.trigger === "run" ? "Running\u2026" : "Pulling BOM from NPDM\u2026") : "Running in NPDM…") : i.msg)}</span></div>`).join("") : '<div class="m-log-empty">Nothing to show.</div>'}</div>`;
    wireLogTools(job);
  }
  function wireLogTools(job) {
    gripOn($("#mLog"));
    const sk = $("#mSkipFresh"); if (sk) sk.addEventListener("change", () => { PM.skipFresh = sk.checked; });
    const rl = $("#mLayoutReset"); if (rl) rl.addEventListener("click", () => PM.resetLayout());
    const cl = $("#mLogClear");
    if (cl && job) cl.addEventListener("click", () => {
      PM.hidden = [job.id].concat(PM.hidden.filter((x) => x !== job.id)).slice(0, 50);
      localStorage.setItem("pmLogHidden", JSON.stringify(PM.hidden));
      PM.jobId = ""; localStorage.removeItem("pmJobId"); PM.failedOnly = false;
      renderLog(null, PM.others); toast("Log cleared.", true);
    });
    if (!job) return;
    const fo = $("#mFailOnly"); if (fo) fo.addEventListener("change", () => { PM.failedOnly = fo.checked; renderLog(job, PM.others); });
    const st = $("#mJobStop"); if (st) st.addEventListener("click", async () => {
      const r = await api("POST", `/api/methods/jobs/${job.id}/stop`, {});
      if (!r || r.ok !== true) toast((r && r.error) || "Could not stop.", false); else { toast("Stopping after the running models finish.", true); PM.pollJob(true); }
    });
    const rt = $("#mJobRetry"); if (rt) rt.addEventListener("click", async () => {
      await getToken(false);
      const r = await api("POST", `/api/methods/jobs/${job.id}/retry`, { bearer: PM.token || "" });
      if (!r || r.ok !== true) { toast((r && r.error) || "Could not retry.", false); return; }
      PM.jobId = r.job.id; localStorage.setItem("pmJobId", PM.jobId); PM.pollJob(true);
    });
  }
  let pollTimer = null, lastStatus = "";
  PM.pollJob = async function (soon) {
    clearTimeout(pollTimer);
    let job = null;
    const list = await api("GET", "/api/methods/jobs");
    const jobs = (list && list.jobs) || [];
    const me = list && list.me;
    if (!PM.hidden) { try { PM.hidden = JSON.parse(localStorage.getItem("pmLogHidden") || "[]"); } catch (_) { PM.hidden = []; } }
    if (PM.jobId && !PM.hidden.includes(PM.jobId)) { const r = await api("GET", `/api/methods/jobs/${PM.jobId}`); job = r && r.ok ? r.job : null; }
    if (!job) {
      const mine = jobs.find((j) => j.by === me && !PM.hidden.includes(j.id));
      if (mine) { PM.jobId = mine.id; const r = await api("GET", `/api/methods/jobs/${mine.id}`); job = r && r.ok ? r.job : null; }
    }
    PM.others = jobs.filter((j) => (j.status === "running" || j.status === "stopping") && (!job || j.id !== job.id));
    renderLog(job, PM.others);
    const active = job && (job.status === "running" || job.status === "stopping");
    if (job && lastStatus && (lastStatus === "running" || lastStatus === "stopping") && !active) { await (job.kind === "pull" ? PM.afterPull() : refreshKeep()); toast(`${job.kind === "pull" ? (job.trigger === "run" ? "Run" : "BOM pull") : "Automation run"} finished: ${job.counts.ok} ok, ${job.counts.fail} failed, ${job.counts.skipped} skipped.`, !job.counts.fail); }
    lastStatus = job ? job.status : "";
    const visible = !document.hidden && $("#view-crosscheck") && !$("#view-crosscheck").hidden;
    pollTimer = setTimeout(() => PM.pollJob(false), active ? 2000 : (PM.others.length ? 5000 : (visible ? 20000 : 60000)));
  };

  // =========================================================================
  // 4. UPLOAD (fallback)
  // =========================================================================
  function ensureUpModal() {
    if ($("#mUpOverlay")) return;
    const ov = document.createElement("div");
    ov.className = "modal-overlay"; ov.id = "mUpOverlay"; ov.hidden = true;
    ov.innerHTML = '<div class="modal m-up-modal"><div class="modal-head"><h3>Upload simulation file</h3><button class="modal-close" id="mUpClose" type="button">&times;</button></div>' +
      '<div class="m-up-body"><div class="m-up-hint">Each file is read in your browser. Only the part list is sent to PRISM — cookies and tokens in the file are never uploaded.</div><div id="mUpList"></div></div>' +
      '<div class="modal-foot"><button class="btn-dark" id="mUpDone" type="button" disabled>Close</button></div></div>';
    document.body.appendChild(ov);
    const close = () => { if (!$("#mUpDone").disabled) ov.hidden = true; };
    $("#mUpClose").addEventListener("click", close);
    $("#mUpDone").addEventListener("click", close);
  }
  PM.upload = async function (files, opts) {
    files = Array.from(files || []);
    if (!files.length) return;
    if (!window.SimParse) { toast("The simulation reader is still loading. Try again in a second.", false); return; }
    ensureUpModal();
    const ov = $("#mUpOverlay"), list = $("#mUpList"), done = $("#mUpDone");
    ov.hidden = false; done.disabled = true;
    list.innerHTML = files.map((f, i) => `<div class="m-up-row" data-i="${i}"><span class="m-up-ic">·</span><span class="m-up-name">${h(f.name)}</span><span class="m-up-msg">Waiting</span></div>`).join("");
    const set = (i, cls, ic, msg) => { const row = $(`.m-up-row[data-i="${i}"]`, list); if (!row) return; row.className = "m-up-row " + cls; $(".m-up-ic", row).textContent = ic; $(".m-up-msg", row).textContent = msg; };
    let okN = 0;
    for (let i = 0; i < files.length; i++) {
      try {
        set(i, "busy", "…", "Reading file");
        const p = window.SimParse.parse(await files[i].text());
        if (opts && opts.expect && p.model_suffix !== opts.expect) throw new Error(`This file is for ${p.model_suffix}, not ${opts.expect}.`);
        set(i, "busy", "…", `Uploading ${p.model_suffix} (${p.rows.length} parts)`);
        const res = await api("POST", "/api/methods/sim", { model_suffix: p.model_suffix, plant_code: p.plant_code, file_name: files[i].name, rows: p.rows });
        if (!res || res.ok !== true) throw new Error(res && res.error ? res.error : "Upload failed.");
        okN++; set(i, "ok", "✓", `${p.model_suffix} · ${res.kept} parts`);
      } catch (e) { set(i, "bad", "✕", e.message || String(e)); }
    }
    done.disabled = false;
    if (okN) { await refreshKeep(); toast(`${okN} of ${files.length} file(s) uploaded.`, okN === files.length); }
  };
  function pickFile(m) {
    const fi = document.createElement("input");
    fi.type = "file"; fi.accept = ".txt,.json,.log,.har";
    fi.addEventListener("change", () => { if (fi.files && fi.files[0]) PM.upload([fi.files[0]], { expect: m.model_suffix }); });
    fi.click();
  }

  // =========================================================================
  // 5. RIGHT PANEL
  // =========================================================================
  function ensurePanelUi() {
    const right = $("#view-crosscheck .panel-right");
    if (!right) return null;
    if (!$("#mChips", right)) {
      const anchor = $("#metaLine", right) || $(".overall-row", right);
      const chips = document.createElement("div"); chips.id = "mChips"; chips.className = "m-chips";
      const tabs = document.createElement("div"); tabs.id = "mTabs"; tabs.className = "m-tabs";
      tabs.innerHTML = '<button type="button" class="m-tab" data-mtab="rule">Self Check</button><button type="button" class="m-tab" data-mtab="sim">Automation <span class="m-tab-badge" id="mTabBadge"></span></button><button type="button" class="m-tab" data-mtab="val">Validation <span class="m-tab-soon">Coming soon</span></button>';
      anchor.parentNode.insertBefore(chips, anchor.nextSibling);
      chips.parentNode.insertBefore(tabs, chips.nextSibling);
      $$(".m-tab", tabs).forEach((b) => b.addEventListener("click", () => PM.setTab(b.getAttribute("data-mtab"))));
      const scroll = $(".part-scroll", right);
      const sim = document.createElement("div"); sim.id = "mSimBox"; sim.className = "m-simbox";
      scroll.parentNode.insertBefore(sim, scroll.nextSibling);
        const valEl = document.createElement("div"); valEl.id = "mValBox"; valEl.className = "m-valbox";
        valEl.innerHTML = '<div class="m-val-soon"><b>Coming soon</b><span>NPDM BOM validation will be checked here. It is not counted for Complete yet.</span></div>';
        scroll.parentNode.insertBefore(valEl, sim.nextSibling);
      const foot = $(".panel-foot", right);
      const man = document.createElement("div"); man.id = "mManual"; man.className = "m-manual";
      foot.parentNode.insertBefore(man, foot);
    }
    return right;
  }
  PM.setTab = function (t) { PM.tab = (t === "sim" || t === "val") ? t : "rule"; if (typeof selectedModel !== "undefined" && selectedModel) PM.afterSelect(selectedModel); };
  // v3.5 pills: Manual, Automation, Validation. The pills ARE the tabs (the lower tab row is hidden).
  // Status by colour + a small icon (grey = not done, red = NG, green = OK); the open pill is marked.
  const CHIP_ICON = { ok: "&#10003;", ng: "&#10005;", idle: "&ndash;", na: "&#10003;" };
  function chip(st, label, tab, off, sel, count) {
    return '<button type="button" role="tab" aria-selected="' + (sel ? "true" : "false") + '" class="m-chip ' + st.cls + (st.flag ? " flag" : "") + (off ? " off" : "") + (sel ? " sel" : "") + '" data-goto="' + tab + '" title="' + h(st.tip || "") + '">' +
      '<i class="m-ci">' + (CHIP_ICON[st.cls] || "") + "</i><b>" + h(label) + "</b>" + (count ? '<em class="m-cn">' + count + "</em>" : "") + "</button>";
  }
  function renderChips(m) {
    const box = $("#mChips"); if (!box) return;
    const u = unitOf(m);
    if (!u) { box.innerHTML = ""; return; }
    const C = u.counted || ["rule", "auto", "manual"];
    const n = issuesOf(u.sim_counts);
    box.setAttribute("role", "tablist");
    box.innerHTML =
      chip(mState(u), "Self Check", "rule", !countedKey(C, "manual"), PM.tab === "rule") +
      chip(aState(u), "Automation", "sim", C.indexOf("auto") < 0, PM.tab === "sim", (u.sim === "issue" && n) ? n : 0) +
      chip(VAL_STATE, "Validation", "val", true, PM.tab === "val") +
      '<span class="m-chip-note">Complete: ' + (u.done_n || 0) + "/" + (u.need || C.length) + "</span>";
    $$("[data-goto]", box).forEach((c) => c.addEventListener("click", () => PM.setTab(c.getAttribute("data-goto"))));
  }
  // v3.28: Run Automation and Pull BOM are open to every member (an admin, or Label / Manual / Box / Packing). Only Record and
    // Judgement stay with the PIC of the model.
    // v3.70: Run Automation follows Settings > Access > Automation > Run (admins always may).
    function hasRunPerm() { try { return !!hasPerm("automation_run"); } catch (_) { return admin(); } }
    function canRun(m) {
      const applicable = !isBP() || !(m.roles && m.roles[bpPill]) || m.roles[bpPill].applicable !== false;
      return { applicable, allowed: applicable && hasRunPerm() };
    }
    function canAct(m) {
    const applicable = !isBP() || !(m.roles && m.roles[bpPill]) || m.roles[bpPill].applicable !== false;
    const can = isBP() ? !!(m.roles && m.roles[bpPill] && m.roles[bpPill].can_record) : m.can_record !== false;
    return { applicable, allowed: applicable && (admin() || can) };
  }

  // ---- Manual: OK / NG + remark ----
  // ---- Judgement bar (v3.6): OK / NG + remark + Re-validate + ONE "Save & Record" button, pinned to the bottom ----
  // Replaces the old "Manual" row AND the old Re-validate / Record row under the part table.
  // The old Record and Re-validate buttons stay in the page (hidden) and keep doing the real work: this bar saves the
  // judgement, then CLICKS the hidden Record button. So every rule about recording stays as it was (assigned PIC only,
  // Compose re-pulls the BOM first, the same messages, the same refresh afterwards).
  PM.draft = PM.draft || null;             // typed but not saved yet: { key, pick, remark }
  PM.jbBusy = PM.jbBusy || "";             // "" | "save" | "record"
  const JB_SPIN = '<span class="btn-spin"></span>';
  const jbKey = function (m) { return String(m.id) + "|" + partsRole() + "|" + stage(); };
  function jbSig(u) {
    const x = (u && u.manual) || {};
    return [x.checked ? 1 : 0, x.result || "", x.remark || "", x.at || "", x.stale ? 1 : 0, x.partial ? 1 : 0, x.category || ""].join("|");
  }
  function jbNow() {
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(new Date());
    const g = function (t) { return (p.find(function (x) { return x.type === t; }) || {}).value || ""; };
    return g("year") + "-" + g("month") + "-" + g("day") + " " + (g("hour") === "24" ? "00" : g("hour")) + ":" + g("minute") + ":" + g("second");
  }
  // What the hidden Record button is doing right now (script.js keeps it up to date).
  function jbRecordState() {
    const rb = $("#recordBtn");
    if (!rb) return { exists: false };
    const busy = !!rb.querySelector(".btn-spin") || /\u2026|\.\.\./.test(rb.textContent || "");
    return { exists: true, busy: busy, blocked: !!rb.disabled && !busy, already: rb.classList.contains("already") || rb.classList.contains("recorded"), busyHtml: rb.innerHTML, title: rb.title || "" };
  }
  function jbPick(box) { const on = $(".m-jb-b.on", box); return on ? on.getAttribute("data-r") : ""; }
  // Label, enabled state and tooltip of the main button.
  function jbSync() {
    const box = $("#mManual"), btn = $("#mSaveRec");
    if (!box || !btn || !box.classList.contains("m-jb")) return;
    const m = (typeof selectedModel !== "undefined") ? selectedModel : null;
    if (!m) return;
    const u = unitOf(m) || {};
    const C = u.counted || ["rule", "auto", "manual"];
    const needJudge = C.indexOf("manual") >= 0;          // Manual counts for Complete -> a judgement is needed
    const ca = canAct(m), rs = jbRecordState(), pick = jbPick(box);
    const canRec = rs.exists && !rs.blocked;
    let label, tip = "", off = false;
    if (PM.jbBusy === "save") { label = JB_SPIN + "Saving\u2026"; off = true; }
    else if (rs.busy) { label = rs.busyHtml; off = true; }
    else if (PM.jbBusy === "record") { label = JB_SPIN + "Recording\u2026"; off = true; }
    else {
      label = canRec ? (rs.already ? "&#10003; Update record" : ((pick || needJudge) ? "&#10003; Save &amp; Record" : "&#10003; Record")) : "&#10003; Save judgement";
      if (!ca.allowed) { off = true; tip = ca.applicable ? (m.view_only ? "View only: not in a working team of the PIC List." : "Only the assigned PIC (or an admin) can do this.") : "This model has no " + ROLE_TITLE[partsRole()].toLowerCase() + " parts."; }
      else if (!pick && (needJudge || !canRec)) { off = true; tip = "Choose OK or NG first."; }
      else if (!canRec) tip = "Saves your judgement. Only the assigned PIC can record this model.\r\n" + (rs.title || "");
      else if (rs.already) tip = rs.title || "You already recorded this model. This saves a new snapshot.";
      else tip = pick ? "Saves your judgement, then records this model." : "Records this model.";
    }
    btn.innerHTML = label; btn.disabled = off; btn.title = tip;
  }
  // Called whenever the hidden Record button or "Last checked" changes.
  function jbRefresh() {
    const box = $("#mManual");
    if (!box || !box.classList.contains("m-jb")) return;
    const rs = jbRecordState();
    if (PM.jbBusy === "record" && !rs.busy) PM.jbBusy = "";          // Record finished (done or failed): its button changed
    const m = (typeof selectedModel !== "undefined") ? selectedModel : null;
    const u = m ? unitOf(m) : null;
    if (u && jbSig(u) !== box.getAttribute("data-sig") && !rs.busy && !PM.jbBusy) { renderManual(m); return; }
    const lc = $("#lastChecked"), mine = $("#mJbLast");
    if (mine) mine.textContent = lc ? (lc.textContent || "").trim() : "";
    jbSync();
  }
  function jbWatch() {
    if (PM.__jbWatch) return;
    const rb = $("#recordBtn"), lc = $("#lastChecked");
    if (!rb) return;
    PM.__jbWatch = true;
    new MutationObserver(jbRefresh).observe(rb, { attributes: true, attributeFilter: ["disabled", "class", "title"], childList: true, subtree: true, characterData: true });
    if (lc) new MutationObserver(jbRefresh).observe(lc, { childList: true, characterData: true, subtree: true });
  }
  // Names of the assigned PIC(s) for the open model / pill (only used to explain a locked bar).
  function jbAssigned(m) {
    const s = (isBP() && m.roles && m.roles[bpPill]) ? m.roles[bpPill].pic : m.pic;
    return String(s || "").trim();
  }
  // Tint of the bar: need | ok | ng | warn | lock | plain
  function jbTone(allowed, needJudge, saved, man) {
    if (!allowed) return "lock";
    if (saved && man.stale) return "warn";
    if (saved === "NG") return "ng";
    if (saved) return "ok";
    return needJudge ? "need" : "plain";
  }
  function jbTagTip(t) {
      if (t === "Remark needed") return "An OK on a model with Automation issues or NG rows needs a remark, so the override is on record.";
    if (t === "Needed") return "Judgement counts for Complete, so your OK or NG is needed.";
    if (t === "Not saved yet") return "You picked something that is not saved yet. Use the main button.";
    if (t === "Check again") return "The BOM changed after your judgement. Please check again.";
      if (t === "Saved") return "Saved. The judgement and its remark are stored, and are copied into Record History when you click Record.";   // v3.42
    return "";
  }
    // ---- v3.18: a remark is required when an OK overrides a failing check ----
    // NG always needed a remark. An OK now needs one too when Automation has issues or Self Check shows NG rows, so the
    // override is on record (it is saved with the Judgement and shows in Record History). The server checks the Automation
    // part as well; only the browser can see the NG rows.
    function remarkWhy(m, u, pk) {
      if (pk !== "OK") return "";                                            // NG already needs a remark
      const why = [];
      if (u && u.sim === "issue") { const n = issuesOf(u.sim_counts); why.push("Automation has " + (n || "some") + " issue" + (n === 1 ? "" : "s")); }
      let ng = 0;
      try { ng = $$("#partTableBody tr.part-row").filter(function (tr) { return tr.classList.contains("fail-row") || !!tr.querySelector(".ng-word, .ng-tag"); }).length; } catch (_) {}
      if (ng) why.push(ng + " NG row" + (ng === 1 ? "" : "s") + " in Self Check");
      return why.join(" \u00B7 ");
    }
    function remarkPh(m, u, pk, tone) {
      if (pk === "NG") return "Remark (required)";
      if (pk === "OK") { const why = remarkWhy(m, u, pk); return why ? "Remark required: " + why : "Remark (optional)"; }
      return tone === "need" ? "Choose OK or NG first" : "Remark (required for NG)";
    }
    // "" = fine, otherwise the message to show. NG without a remark is handled by the original line next to the call.
    function remarkGate(m, u, pk, remark) {
      const why = remarkWhy(m, u, pk);
      return (pk === "OK" && why && !String(remark || "").trim()) ? "Please type a remark: " + why + "." : "";
    }
    // ---- v3.44: Remark history pop-up ----
  // Opens from the "history" link of the Judgement bar. Lists every saved Judgement of this model + team + stage, newest first,
  // with its remark, who and when. Where the server knows the BOM of two remarks, a "BOM changed" line opens the part changes.
  let rmHistTok = 0;
  function rmBomList(b) {
    return (b.changes || []).map(function (c) {
      return '<div class="m-rh-bi"><i class="op ' + (c.op === "+" ? "add" : c.op === "-" ? "del" : "chg") + '">' + h(c.op) + "</i><code>" + h(c.pn) + "</code><span>" + h(c.loc) + "</span><span>" + h(c.text) + "</span></div>";
    }).join("") + (b.more ? '<div class="m-rh-more">+ ' + b.more + " more</div>" : "");
  }
  async function rmHistOpen(m, role) {
    let ov = $("#mRhOverlay");
    if (!ov) {
      ov = document.createElement("div"); ov.id = "mRhOverlay"; ov.className = "modal-overlay";
      ov.innerHTML = '<div class="modal m-rh-modal" role="dialog" aria-label="Remark history"><div class="modal-head"><h3 id="mRhTitle">Remark history</h3><button class="modal-close" type="button" aria-label="Close">&times;</button></div><div class="m-rh-body" id="mRhBody"></div></div>';
      document.body.appendChild(ov);
      const close = function () { ov.hidden = true; };
      $(".modal-close", ov).addEventListener("click", close);
      ov.addEventListener("mousedown", function (e) { if (e.target === ov) close(); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !ov.hidden) close(); });
    }
    const tok = ++rmHistTok;
    $("#mRhTitle").textContent = "Remark history \u00B7 " + m.model_suffix + " \u00B7 " + (ROLE_TITLE[role] || role) + " \u00B7 " + (stage() === "compose" ? "Compose" : "Crosscheck");
    const body = $("#mRhBody");
    body.innerHTML = '<div class="m-empty">Loading\u2026</div>';
    ov.hidden = false;
    const res = await api("GET", "/api/methods/manual?model_id=" + m.id + "&role=" + role + "&stage=" + stage());
    if (tok !== rmHistTok) return;
    if (!res || res.ok === false) { body.innerHTML = '<div class="m-empty">' + h((res && res.error) || "Could not load the history.") + "</div>"; return; }
    const log = res.log || [];
    let html = "";
    const sc = res.stale_changes;
    if (sc && sc.changed) html += '<div class="m-rh-stale"><b>BOM changed since the saved judgement: ' + sc.changed + " part" + (sc.changed === 1 ? "" : "s") + "</b>" + rmBomList(sc) + "</div>";
    const first = res.checked ? log.findIndex(function (x) { return x.action !== "uncheck"; }) : -1;
    html += log.length ? log.map(function (x, i) {
      const clr = x.action === "uncheck";
      const bom = (!clr && x.bom && x.bom.changed) ? '<details class="m-rh-bom"><summary>BOM changed since the previous remark: ' + x.bom.changed + " part" + (x.bom.changed === 1 ? "" : "s") + "</summary>" + rmBomList(x.bom) + "</details>" : "";
      return '<div class="m-rh-it' + (i === first ? " latest" : "") + '"><div class="m-rh-h"><b class="' + (clr ? "idle" : (x.result === "NG" ? "ng" : "ok")) + '">' + (clr ? "Cleared" : h(x.result || "OK")) + "</b>" +
        (x.category ? '<span class="m-rh-cat">' + h(x.category) + "</span>" : "") + '<span class="m-rh-w">' + h(x.by) + " \u00B7 " + h(String(x.at || "").slice(0, 16)) + " WIB</span>" + (i === first ? '<span class="m-rh-l">Latest</span>' : "") + "</div>" +
        (clr ? "" : '<div class="m-rh-t' + (x.remark ? "" : " none") + '">' + h(x.remark || "No remark") + "</div>") + bom + "</div>";
    }).join("") : '<div class="m-empty">No history yet.</div>';
    body.innerHTML = html;
  }
  // ---- end v3.44 history ----
    // ---- Category dropdown + remark template of the Judgement bar (optional, for OK and for NG). The list is Rule > Category: /api/judgement-category/active ----
  // A category can carry a remark TEMPLATE (its `fields`): Applying Model, Applying Region, P/N As-is, P/N To-be. The user fills only what is needed,
  // and the remark becomes ONE line from the filled fields. The hidden remark box (#mManRemark / #mRmNew) always holds that line, so the draft, the tag
  // ("Not saved yet") and the Save button work exactly as they do for a typed remark. The server writes the same line (lib/judgement-category.js composeRemark).
  PM.cats = PM.cats || null; PM.catMeta = PM.catMeta || {}; PM.catsAt = PM.catsAt || 0; PM.catsBusy = PM.catsBusy || false;
  window.PM_catReset = function () { PM.catsAt = 0; };            // Rule > Category calls this after a change: the next redraw reads the list again
  function catsLoad(force) {
    if (PM.catsBusy) return;
    if (!force && PM.cats && Date.now() - PM.catsAt < 60000) return;
    PM.catsBusy = true;
    Promise.resolve(api("GET", "/api/judgement-category/active")).then(function (res) {
      PM.catsBusy = false; PM.catsAt = Date.now();
      const list = (res && res.ok === true && Array.isArray(res.rows)) ? res.rows.map(String) : null;
      if (!list) return;
      const meta = {};
      ((res && res.items) || []).forEach(function (it) { meta[String(it.name)] = Array.isArray(it.fields) ? it.fields : []; });
      const was = PM.cats ? PM.cats.join("\u0001") + JSON.stringify(PM.catMeta) : null;
      PM.cats = list; PM.catMeta = meta;
      if (was !== list.join("\u0001") + JSON.stringify(meta)) {          // the list changed: draw the bar again (a typed, unsaved remark is kept by PM.draft)
        const m = (typeof selectedModel !== "undefined") ? selectedModel : null;
        if (m && $("#mManual") && !PM.jbBusy) renderManual(m);
      }
    }).catch(function () { PM.catsBusy = false; });
  }
  function catSelectHtml(v) {
    const list = PM.cats || [];
    const cur = String(v || "");
    let o = '<option value="">Category</option>';
    list.forEach(function (c) { o += '<option value="' + h(c) + '"' + (c === cur ? " selected" : "") + ">" + h(c) + "</option>"; });
    if (cur && list.indexOf(cur) < 0) o += '<option value="' + h(cur) + '" selected>' + h(cur) + "</option>";      // a category that was deactivated later stays visible on the Judgement that uses it
    return '<select class="m-jb-cat" id="mManCat" aria-label="Category" title="Category of this judgement (optional). The list is edited in Rule > Category.">' + o + "</select>";
  }
  const TPL_FIELDS = [["model", "Applying Model", "e.g. NU"], ["region", "Applying Region", "e.g. Jepang/JL"], ["asis", "P/N As-is", "MEZXXX"], ["tobe", "P/N To-be", "MEZXXZ"]];
  function tplKeys(cat) { const k = cat && PM.catMeta ? PM.catMeta[cat] : null; return Array.isArray(k) ? k : []; }
  // "Model NU region Jepang/JL change P/N MEZXXX → MEZXXZ": only the filled fields; As-is + To-be together read "change P/N A → B".
  function tplCompose(vals, keys) {
    const g = function (k) { return keys.indexOf(k) >= 0 ? String((vals && vals[k]) || "").trim().replace(/\s+/g, " ").slice(0, 120) : ""; };
    const model = g("model"), region = g("region"), asis = g("asis"), tobe = g("tobe"), p = [];
    if (model) p.push("Model " + model);
    if (region) p.push("region " + region);
    if (asis && tobe) p.push("change P/N " + asis + " → " + tobe);
    else if (asis) p.push("P/N as-is " + asis);
    else if (tobe) p.push("P/N to-be " + tobe);
    return p.join(" ");
  }
  function tplHtml(keys, vals) {
    let o = '<div class="m-jb-tpl" id="mManTpl">';
    TPL_FIELDS.forEach(function (f) {
      if (keys.indexOf(f[0]) < 0) return;
      o += '<label class="m-jb-tpl-f"><span>' + h(f[1]) + '</span><input type="text" data-k="' + f[0] + '" maxlength="120" placeholder="' + h(f[2]) + '" value="' + h((vals && vals[f[0]]) || "") + '"/></label>';
    });
    return o + '<div class="m-jb-tpl-pv" id="mManTplPv"></div></div>';
  }
  // Every change in a field writes the one-line remark into `target` and fires its "input" event, so the code that watches the remark box runs as usual.
  function tplWire(root, target, keys, store, onEnter) {
    const pv = $("#mManTplPv", root);
    const upd = function () {
      $$("input[data-k]", root).forEach(function (i) { store[i.getAttribute("data-k")] = i.value; });
      const text = tplCompose(store, keys);
      if (pv) { pv.textContent = text || "Fill the fields you need. Only what you fill is recorded."; pv.classList.toggle("none", !text); }
      return text;
    };
    $$("input[data-k]", root).forEach(function (i) {
      i.addEventListener("input", function () { target.value = upd(); target.dispatchEvent(new Event("input", { bubbles: true })); });
      i.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (onEnter) onEnter(); } });
    });
    upd();
  }
  // ---- end Category dropdown ----
  function renderManual(m) {
    const box = $("#mManual"); if (!box) return;
    jbWatch();
    const u = unitOf(m);
    if (!u) { box.innerHTML = ""; box.removeAttribute("data-sig"); box.removeAttribute("data-tone"); return; }
    box.classList.add("m-jb");
    const man = u.manual || {};
    const role = partsRole();
    const ca = canAct(m), allowed = ca.allowed;
    const lock = !allowed ? (ca.applicable ? (m.view_only ? "View only: your account is not in a working team (Label / Manual / Box / Packing) of the PIC List." : "Only the assigned PIC (or an admin) can set this.") : "This model has no " + ROLE_TITLE[role].toLowerCase() + " parts.") : "";
    const saved = man.checked ? (man.result || "OK") : "";
    const key = jbKey(m);
    if (PM.draft && PM.draft.key !== key) PM.draft = null;          // a typed-but-unsaved judgement belongs to ONE model
    let pick = PM.draft ? PM.draft.pick : saved;
    const remark0 = PM.draft ? PM.draft.remark : (man.remark || "");
    const cat0 = (PM.draft && PM.draft.category != null) ? PM.draft.category : (man.category || "");
    let catPick = cat0;
    const tplOn = tplKeys(catPick).length > 0;                                   // this category has a remark template
    const sr0 = man.checked ? String(man.remark || "").trim() : "";
    const rfDraft = (PM.draft && PM.draft.category === catPick && PM.draft.rfields) ? PM.draft.rfields : null;
    const rfPick = Object.assign({}, saved ? ((catPick === String(man.category || "")) ? (man.rfields || {}) : {}) : (rfDraft || {}));   // the fields of the remark being written / saved
    const rfNew = (saved && rfDraft && String(remark0 || "").trim() !== sr0) ? Object.assign({}, rfDraft) : {};                        // the fields of a NEW remark ("+ Add remark")
    const rfOut = function () { return Object.keys(rfNew).some(function (k) { return String(rfNew[k] || "").trim(); }) ? rfNew : rfPick; };
    catsLoad(false);
    const C = u.counted || ["rule", "auto", "manual"];
    const needJudge = C.indexOf("manual") >= 0;
    const savedRemark = man.checked ? String(man.remark || "") : "";
    const tone = jbTone(allowed, needJudge, saved, man);
    box.setAttribute("data-tone", tone);
    const tagTxt = function (pk, rm) {
      if (tone === "lock") return "";
        if (pk && remarkWhy(m, u, pk) && !String(rm || "").trim()) return "Remark needed";   // v3.18
      if (pk && (pk !== saved || String(rm || "").trim() !== savedRemark.trim() || catPick !== String(man.category || ""))) return "Not saved yet";
      if (tone === "need") return "Needed";
      if (tone === "warn") return "Check again";
        if (saved && (tone === "ok" || tone === "ng")) return "Saved";   // v3.42
      return "";
    };
    const tag0 = tagTxt(pick, remark0);
    const ph = remarkPh(m, u, pick, tone);   // v3.18
    const who = saved
      ? '<span class="m-jb-who ' + (saved === "NG" ? "ng" : "ok") + '">' + h(saved) + " \u00B7 " + h(man.by_name || man.by || "") + " \u00B7 " + h(man.at || "") + " WIB" + (man.category ? " \u00B7 " + h(man.category) : "") + "</span>"
      : '<span class="m-grey">Not checked yet</span>';
    const tagHtml = '<span class="m-jb-tag" id="mJbTag" data-t="' + h(tag0) + '" title="' + h(jbTagTip(tag0)) + '">' + h(tag0) + "</span>";
    const controls = allowed
      ? ('<div class="m-jb-seg" role="group" aria-label="Judgement">' +
          '<button type="button" class="m-jb-b ok' + (pick === "OK" ? " on" : "") + '" data-r="OK" title="Checked by hand: OK">&#10003; OK</button>' +
          '<button type="button" class="m-jb-b ng' + (pick === "NG" ? " on" : "") + '" data-r="NG" title="Checked by hand: NG (remark required)">&#10005; NG</button>' +
        "</div>" +
        catSelectHtml(cat0) + '<input type="text" class="m-jb-remark' + (tag0 === "Saved" && remark0 ? " is-saved" : "") + '" id="mManRemark" maxlength="1000" placeholder="' + h(ph) + '" value="' + h((tplOn && !saved) ? tplCompose(rfPick, tplKeys(catPick)) : remark0) + '"/>')
      : '<span class="m-jb-lockmsg">' + h(lock) + "</span>";
    const lockInfo = allowed ? "" :
      ((ca.applicable && jbAssigned(m)) ? ' <span class="m-jb-assigned">Assigned: ' + h(jbAssigned(m)) + "</span>" : "") +
      ((saved && man.remark) ? ' <span class="m-jb-rm" title="' + h(man.remark) + '">&ldquo;' + h(man.remark) + "&rdquo;</span>" : "");
    box.innerHTML =
      '<div class="m-jb-r1"><span class="m-jb-lbl">Judgement</span>' + tagHtml + controls + "</div>" +
      (allowed && tplOn && !saved ? tplHtml(tplKeys(catPick), rfPick) : "") +
      '<div class="m-jb-r2"><div class="m-jb-stat">' + who + lockInfo +
        (man.stale ? ' <span class="m-man-warn" title="The BOM changed after this check. Please check again.">&#9888; BOM changed since</span>' : "") +
        ' <button type="button" class="m-link" id="mManLog">history</button>' +
        (saved && allowed ? ' <button type="button" class="m-link" id="mManClear" title="Remove the judgement">clear</button>' : "") +
        ' <span class="m-jb-last" id="mJbLast"></span></div>' +
        '<div class="m-jb-act"><button type="button" class="btn-light m-sm" id="mJbReval" title="Re-check this model against the current rules">&#8635; Re-validate</button>' +
        '<button type="button" class="btn-dark m-sm" id="mSaveRec"></button></div>' +
      "</div>";
    if (allowed && tplOn) {                                                       // the fields replace the free remark box
      const ri0 = $("#mManRemark", box); if (ri0) ri0.style.display = "none";
      const tb = $("#mManTpl", box);
      if (tb && ri0) tplWire(tb, ri0, tplKeys(catPick), rfPick, function () { const b = $("#mSaveRec", box); if (b && !b.disabled) b.click(); });
    }
    box.setAttribute("data-sig", jbSig(u));
    const refreshTag = function () {
      const tg = $("#mJbTag", box); if (!tg) return;
      const t = tagTxt(pick, (($("#mManRemark", box) || {}).value) || "");
      tg.textContent = t; tg.title = jbTagTip(t); tg.setAttribute("data-t", t); { const rmE = document.getElementById("mManRemark"); if (rmE) rmE.classList.toggle("is-saved", t === "Saved" && !!rmE.value.trim()); }   // v3.42
    };
    const setDraft = function () { PM.draft = { key: key, pick: pick, remark: (($("#mManRemark", box) || {}).value) || "", category: catPick, rfields: rfOut() }; refreshTag(); };
    // ===== v3.44: a saved remark is shown as the LATEST remark (read only). "+ Add remark" opens a new row below it; saving that row
    // makes it the latest and the old one moves to history (nothing is overwritten). The old remark box stays in the page, hidden,
    // and still carries the remark the main button saves, so the existing Save & Record flow is unchanged.
    let rmOpen = function () {};
    if (allowed && saved) (function () {
      const rmIn = $("#mManRemark", box), r1 = $(".m-jb-r1", box), r2 = $(".m-jb-r2", box);
      if (!rmIn || !r1 || !r2) return;
      const sr = savedRemark.trim();
      rmIn.style.display = "none";
      const addBtn = document.createElement("button");
      addBtn.type = "button"; addBtn.id = "mRmAdd"; addBtn.className = "btn-light m-sm m-rm-add"; addBtn.textContent = "+ Add remark";
      addBtn.title = "Write a new remark. The current one moves to history.";
      r1.appendChild(addBtn);
      const latest = document.createElement("div");
      latest.className = "m-jb-latest";
      latest.innerHTML = '<span class="m-jb-ll">Latest</span><span class="m-jb-lt' + (sr ? "" : " none") + '">' + h(sr || "No remark") + '</span><span class="m-jb-lw">' + h((man.by_name || man.by || "") + " \u00B7 " + (man.at || "") + " WIB") + "</span>";
      const nw = document.createElement("div");
      nw.className = "m-jb-new"; nw.hidden = true;
      nw.innerHTML = '<input type="text" id="mRmNew" maxlength="1000" placeholder="New remark (the current one moves to history)"/><button type="button" class="btn-dark m-sm" id="mRmSave">Save remark</button><button type="button" class="btn-light m-sm" id="mRmCancel">Cancel</button>';
      r2.parentNode.insertBefore(latest, r2); r2.parentNode.insertBefore(nw, r2);
      const nIn = $("#mRmNew", nw);
      if (tplOn) {                                                               // a template category: the new remark is written with the fields
        nIn.style.display = "none";
        const hold = document.createElement("div"); hold.innerHTML = tplHtml(tplKeys(catPick), rfNew);
        nw.insertBefore(hold.firstChild, nIn);
        tplWire(nw, nIn, tplKeys(catPick), rfNew, function () { const sb = $("#mRmSave", nw); if (sb) sb.click(); });
      }
      rmOpen = function (on) {
        nw.hidden = !on; addBtn.hidden = !!on;
        if (!on) { nIn.value = ""; rmIn.value = savedRemark; $$("input[data-k]", nw).forEach(function (i) { i.value = ""; }); Object.keys(rfNew).forEach(function (k) { delete rfNew[k]; }); const pv0 = $("#mManTplPv", nw); if (pv0) pv0.textContent = ""; setDraft(); }
      };
      addBtn.addEventListener("click", function () { rmOpen(true); nIn.focus(); });
      $("#mRmCancel", nw).addEventListener("click", function () { rmOpen(false); });
      nIn.addEventListener("input", function () { rmIn.value = nIn.value.trim() ? nIn.value : savedRemark; setDraft(); });
      nIn.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); $("#mRmSave", nw).click(); } });
      $("#mRmSave", nw).addEventListener("click", async function () {
        if (PM.jbBusy) return;
        const txt = nIn.value.trim();
        if (!txt) { toast("Type the new remark first.", false); nIn.focus(); return; }
        if (txt === sr && pick === saved) { toast("This is the same as the latest remark.", false); return; }
        PM.jbBusy = "save"; jbSync();
        const res = await api("POST", "/api/methods/manual", { model_id: m.id, role: role, stage: stage(), result: pick || saved, remark: txt, category: catPick, remark_fields: (tplOn ? rfOut() : null) });
        PM.jbBusy = "";
        if (!res || res.ok !== true) { toast((res && res.error) || "Could not save the remark.", false); jbSync(); return; }
        PM.draft = null;
        toast("Remark saved. The earlier one is in history.", true);
        await refreshKeep();
      });
      if (remark0.trim() !== sr) { nw.hidden = false; addBtn.hidden = true; nIn.value = remark0; }   // a typed, unsaved remark stays visible after a redraw
    })();
    const focusRemark = function () {
      const a = $("#mRmNew", box);
      if (a) { rmOpen(true); const tf = $("#mManTpl input", box) || $(".m-jb-new .m-jb-tpl input", box); (tf || a).focus(); return; }
      const tf2 = $("#mManTpl input", box); if (tf2) { tf2.focus(); return; }
      const r = $("#mManRemark", box); if (r) r.focus();
    };
    // ===== end v3.44 =====

    $$(".m-jb-b", box).forEach(function (b) {
      b.addEventListener("click", function () {
        pick = b.getAttribute("data-r");
        $$(".m-jb-b", box).forEach(function (x) { x.classList.toggle("on", x === b); });
        const r = $("#mManRemark", box); if (r) r.placeholder = remarkPh(m, u, pick, tone);
        setDraft(); jbSync();
        if (pick === "NG") { if (r && r.offsetParent !== null) r.focus(); else if (!String((r || {}).value || "").trim()) focusRemark(); }
      });
    });
    const rm = $("#mManRemark", box);
    { const ct = $("#mManCat", box); if (ct) ct.addEventListener("change", function () { PM.draft = { key: key, pick: pick, remark: (($("#mManRemark", box) || {}).value) || "", category: ct.value, rfields: {} }; renderManual(m); }); }
    if (rm) {
      rm.addEventListener("input", setDraft);
      rm.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); const b = $("#mSaveRec", box); if (b && !b.disabled) b.click(); } });
    }
    const sv = $("#mSaveRec", box);
    sv.addEventListener("click", async function () {
      if (sv.disabled || PM.jbBusy) return;
      const remark = ((($("#mManRemark", box) || {}).value) || "").trim();
      const canRec = (function () { const r = jbRecordState(); return r.exists && !r.blocked; })();
      if (pick) {
        if (pick === "NG" && !remark) { toast(tplOn ? "Please fill at least one field of the remark." : "Please type a remark for NG.", false); focusRemark(); return; }
          { const gate = remarkGate(m, u, pick, remark); if (gate) { toast(gate, false); focusRemark(); return; } }   // v3.18: an OK that overrides a failing check needs a remark
        PM.jbBusy = "save"; jbSync();
        const res = await api("POST", "/api/methods/manual", { model_id: m.id, role: role, stage: stage(), result: pick, remark: remark, category: catPick, remark_fields: (tplOn ? rfOut() : null) });
        if (!res || res.ok !== true) { PM.jbBusy = ""; toast((res && res.error) || "Could not save the judgement.", false); jbSync(); return; }
        u.manual = { checked: true, result: pick, remark: remark, category: catPick, rfields: (tplOn ? rfOut() : {}), by_name: (typeof currentUserSso === "function" ? currentUserSso() : "") || "", at: jbNow(), stale: false };
        PM.draft = null;
      }
      if (canRec) {
        const rb = $("#recordBtn");
        if (!rb || rb.disabled) { PM.jbBusy = ""; jbSync(); return; }
        PM.jbBusy = "record"; jbSync();
        setTimeout(function () { if (PM.jbBusy === "record") { PM.jbBusy = ""; jbSync(); } }, 20000);   // never stay stuck
        rb.click();                                                      // the real Record does its own messages + refresh
        return;
      }
      PM.jbBusy = "";
      toast("Judgement " + pick + " saved. Only the assigned PIC can record this model.", true);
      await refreshKeep();
    });
    const rv = $("#mJbReval", box);
    if (rv) rv.addEventListener("click", function () { const b = $("#revalidateBtn"); if (b) b.click(); });
    const cl = $("#mManClear", box);
    if (cl) cl.addEventListener("click", async function () {
      if (!confirm("Remove the judgement for this model?")) return;
      const res = await api("POST", "/api/methods/manual", { model_id: m.id, role: role, stage: stage(), result: null, remark: "" });
      if (!res || res.ok !== true) { toast((res && res.error) || "Could not remove it.", false); return; }
      PM.draft = null;
      toast("Judgement removed.", true);
      await refreshKeep();
    });
    $("#mManLog", box).addEventListener("click", function () { rmHistOpen(m, role); });
    const lc = $("#lastChecked"), mine = $("#mJbLast");
    if (mine) mine.textContent = lc ? (lc.textContent || "").trim() : "";
    jbSync();
  }
  // ---- end judgement bar ----
  function renderTabBadge(m) {
    const b = $("#mTabBadge"); if (!b) return;
    const u = unitOf(m);
    b.textContent = (u && u.sim === "issue") ? String(issuesOf(u.sim_counts)) : (u && u.sim === "match" ? "✓" : "");
    b.className = "m-tab-badge " + (u && u.sim === "issue" ? "ng" : (u && u.sim === "match" ? "ok" : ""));
  }

  // ---- Automation tab: BOM actual (left) vs Automation (right), colour only ----
  let simToken = 0;
  async function loadSim(m) {
    const box = $("#mSimBox"); if (!box) return;
    const my = ++simToken;
    box.innerHTML = '<div class="m-empty">Loading Automation…</div>';
    const res = await api("GET", `/api/methods/sim?model_id=${m.id}&page=${currentTeam}`);
    if (my !== simToken) return;
    renderSim(box, res, m);
  }
  async function runHere(m, opts) {
    // v3.3: one model = a one-model run job, so it shows in the run log too
    const btn = $("#mSimRun");
    if (btn) { btn.disabled = true; btn.innerHTML = "&#8635; Starting…"; }
    const res = await npdmPost("/api/methods/jobs", { model_ids: [m.id], stage: stage(), skip_fresh: false, opts: opts || {} });
    if (!res || res.ok !== true) { toast((res && res.error) || "Could not start Automation.", false); loadSim(m); return; }
    PM.jobId = res.job.id; localStorage.setItem("pmJobId", PM.jobId);
    PM.hidden = (PM.hidden || []).filter((x) => x !== PM.jobId);
    if (btn) btn.innerHTML = "&#8635; Running in NPDM…";
    toast(`Automation started for ${m.model_suffix}. Follow it in the run log.`, true);
    PM.pollJob(true);
  }
  async function openOptions(m) {
    const box = $("#mSimOpt"); if (!box) return;
    if (!box.hidden) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<div class="m-grey">Loading revisions from NPDM…</div>';
    const res = await npdmPost("/api/methods/options", { model_id: m.id });
    if (!res || res.ok !== true) { box.innerHTML = `<div class="m-run-err">${h((res && res.error) || "Could not load revisions.")}</div>`; return; }
    const sel = (key, data, required) => {
      const opts = (data.options || []).map((o) => {
        const v = o.name + "||" + o.revision;
        const isSel = data.chosen && data.chosen.name === o.name && data.chosen.revision === o.revision;
        return `<option value="${h(v)}" ${isSel ? "selected" : ""}>${h(o.revision)} ${h(o.state)} - ${h(o.name)}</option>`;
      }).join("");
      return `<label class="m-opt"><span>${key.toUpperCase()}</span><select data-k="${key}">${required ? "" : '<option value="">(none)</option>'}${opts}</select></label>`;
    };
    box.innerHTML = `<div class="m-opt-row">${sel("mech", res.mech, true)}${sel("lcm", res.lcm)}${sel("hw", res.hw)}<span class="m-grey">Year ${h(res.year)} · ${h(res.productCode)}</span><button type="button" class="btn-dark m-sm" id="mOptRun">Run with these</button></div>`;
    $("#mOptRun", box).addEventListener("click", () => {
      const opts = { year: res.year, productCode: res.productCode };
      $$("select[data-k]", box).forEach((s) => { if (!s.value) return; const [name, revision] = s.value.split("||"); opts[s.getAttribute("data-k")] = { name, revision }; });
      runHere(m, opts);
    });
  }
  const v = (x) => (x === null || x === undefined || x === "" ? "" : h(x));
  // v3.3: one table; a thin label row where the group changes (Under AAA / Others)
  function grpRows(rows) {
    const both = rows.some((r) => r.grp === "AAA") && rows.some((r) => r.grp && r.grp !== "AAA");
    let last = null, out = "";
    rows.forEach((r) => {
      if (both && r.grp !== last) { out += `<tr class="m-grp"><td colspan="11">${r.grp === "AAA" ? "Under AAA" : "Others"}</td></tr>`; last = r.grp; }
      out += pairRow(r);
    });
    return out;
  }
  // PM: small tags next to a part number on the Automation side: where NPDM says the row comes from
    (function () {
      if (document.getElementById("pmSrcCss")) return;
      const st = document.createElement("style"); st.id = "pmSrcCss";
      st.textContent = ".m-src{display:inline-block;padding:0 6px;border-radius:99px;font-size:10px;font-weight:800;line-height:1.55;vertical-align:middle;white-space:nowrap;cursor:help;background:#f2f3f5;color:#6b7385}.m-src.auto{background:#eef2ff;color:#4a5cf0}";
      document.head.appendChild(st);
    })();
    function srcTag(r) {
      const under = r.branch ? "\r\nUnder " + r.branch : "";
      let t = "";
      if (r.auto === "Y") t += ' <span class="m-src auto" title="' + h("Created automatically by an NPDM rule (autoFlag Y)" + under) + '">auto</span>';
      if (r.rm) t += ' <span class="m-src" title="' + h("NPDM record mode " + r.rm + ". NPDM Simulation shows rows with this mode struck through in red." + under) + '">' + h(r.rm) + "</span>";
      return t;
    }
    // the same explanation goes into the row tooltip, so it is still readable when a narrow column cuts the tag off
    function srcTip(r) {
      if (r.status === "extra") return "";                       // PRISM only: there is no Automation side
      const a = [];
      if (r.auto === "Y") a.push("auto: created automatically by an NPDM rule (autoFlag Y)");
      if (r.rm) a.push(r.rm + ": NPDM record mode " + r.rm + " (NPDM Simulation shows it struck through in red)");
      if (a.length && r.branch) a.push("Under " + r.branch);
      return a.length ? "\r\n" + a.join("\r\n") : "";
    }
    function pairRow(r) {
    const tip = (r.issues || []).join(" · ") + srcTip(r);
    const L = r.status !== "missing" && r.status !== "sub";
    const R = r.status !== "extra";
    const d = r.diff || {};
    const left = L ? `<td class="m-pn">${v(r.prism_part_no)}</td><td class="${d.location ? "m-bad" : ""}">${v(r.prism_location)}</td><td class="${d.qty ? "m-bad" : ""}">${v(r.prism_qty)}</td><td class="${d.supply ? "m-bad" : ""}">${v(r.prism_supply)}</td><td class="m-desc" title="${h(r.prism_desc)}">${v(r.prism_desc)}</td>`
      : '<td class="m-void" colspan="5"></td>';
    const right = R ? `<td class="m-pn">${v(r.part_no)}${srcTag(r)}${r.state && r.state !== "Release" ? ` <span class="m-working" title="NPDM state">${h(r.state)}</span>` : ""}</td><td class="${d.location ? "m-bad" : ""}">${v(r.location)}</td><td class="${d.qty ? "m-bad" : ""}">${v(r.qty)}</td><td class="${d.supply ? "m-bad" : ""}">${v(r.supply_type)}</td><td class="m-desc" title="${h(r.description)}">${v(r.description)}</td>`
      : '<td class="m-void" colspan="5"></td>';
    return `<tr class="m-r-${r.status}" title="${h(tip)}">${left}<td class="m-mid"><i></i></td>${right}</tr>`;
  }
  // v3.1: split between BOM actual (left) and Automation (right). Drag the middle bar,
  // double-click it (or "50:50") to reset. Remembered per PIC.
  PM.split = (() => { const n = Number(localStorage.getItem("pmSplit")); return n >= 25 && n <= 75 ? n : 50; })();
  function colgroup() {
    const L = PM.split, R = 100 - L - 1;
    const W = PM.colw || [0.26, 0.11, 0.10, 0.20, 0.33];   // v3.40: shared widths (drag a header edge)
    /* v3.25: the PRISM side uses the same five widths as the Automation side */ const l = W.map((f) => (L * f).toFixed(2));
    const r = W.map((f) => (R * f).toFixed(2));
    return `<colgroup>${l.map((w) => `<col style="width:${w}%">`).join("")}<col style="width:1%">${r.map((w) => `<col style="width:${w}%">`).join("")}</colgroup>`;
  }
  function applySplit(box) { $$(".m-pair", box || document).forEach((t) => { const cg = t.querySelector("colgroup"); if (cg) cg.outerHTML = colgroup(); }); }
  function saveSplit() { localStorage.setItem("pmSplit", String(PM.split)); api("PUT", "/api/methods/pref/split", { value: PM.split }); }
  function wireSplit(box) {
    $$(".m-split", box).forEach((hd) => {
      hd.addEventListener("dblclick", () => { PM.split = 50; applySplit(box); saveSplit(); });
      hd.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const rect = hd.closest("table").getBoundingClientRect();
        document.body.classList.add("m-resizing");
        const move = (ev) => { PM.split = Math.max(25, Math.min(75, Math.round((ev.clientX - rect.left) * 100 / rect.width))); applySplit(box); };
        const upFn = () => { document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", upFn); document.body.classList.remove("m-resizing"); saveSplit(); };
        document.addEventListener("mousemove", move); document.addEventListener("mouseup", upFn);
      });
    });
    const rs = $("#mSplitReset", box); if (rs) rs.addEventListener("click", () => { PM.split = 50; applySplit(box); saveSplit(); });
  }
  const LEGEND = [["match", "OK"], ["diff", "Different"], ["missing", "NPDM Only"], ["extra", "PRISM Only"], ["sub", "Substitute (info)"]];
  // ---- Automation filter (v3.8): the legend is a row of filter chips ----
  // Chips: OK / Different / NPDM Only / PRISM Only (+ Substitute when there is one). No chip on = all rows.
  // Several chips on = rows of ANY of them. The rows are only hidden (never rebuilt), so the split bar, hover text and the
  // part colours keep working. The choice is kept while you move between models (PM.simF), and is ignored for a chip that
  // does not exist in the table you are looking at.
  PM.simF = PM.simF || new Set();
  const SIM_KEYS = ["match", "diff", "missing", "extra", "sub"];
  const SIM_NAME = { match: "OK", diff: "Different", missing: "NPDM Only", extra: "PRISM Only", sub: "Substitute" };
  function simRowKey(tr) {
    const m = /(?:^|\s)m-r-([a-z]+)/.exec(tr.className || "");
    return m ? m[1] : "";
  }
  function simFActive(box) {
    const present = new Set($$(".m-legend .m-fchip", box).map(function (b) { return b.getAttribute("data-fk"); }));
    const act = new Set();
    PM.simF.forEach(function (k) { if (present.has(k)) act.add(k); });
    return act;
  }
  function simFApply(box) {
    const act = simFActive(box), on = act.size > 0;
    let total = 0;
    $$(".m-sec", box).forEach(function (sec) {
      const rows = $$("tbody > tr", sec);
      let vis = 0;
      rows.forEach(function (tr) {
        if (tr.classList.contains("m-grp")) return;
        const hide = on && !act.has(simRowKey(tr));
        tr.hidden = hide;
        if (!hide) vis++;
      });
      rows.forEach(function (tr, i) {                         // a label row (Under AAA / Others) shows only if a row under it shows
        if (!tr.classList.contains("m-grp")) return;
        let any = false;
        for (let j = i + 1; j < rows.length && !rows[j].classList.contains("m-grp"); j++) { if (!rows[j].hidden) { any = true; break; } }
        tr.hidden = !any;
      });
      sec.hidden = on && vis === 0;
      const n = $(".m-sec-n", sec);
      if (n) n.textContent = vis + (vis === 1 ? " row" : " rows");
      total += vis;
    });
    $$(".m-legend .m-fchip", box).forEach(function (b) {
      const k = b.getAttribute("data-fk"), isOn = act.has(k), cnt = Number(b.getAttribute("data-n")) || 0;
      b.classList.toggle("on", isOn);
      b.setAttribute("aria-pressed", isOn ? "true" : "false");
      b.disabled = cnt === 0 && !isOn;
      b.title = isOn ? "Showing " + SIM_NAME[k] + " rows. Click to stop filtering by this."
        : (cnt ? "Show only " + SIM_NAME[k] + " rows (" + cnt + ")" : "No " + SIM_NAME[k] + " rows");
    });
    const clr = $(".m-legend .m-fclear", box); if (clr) clr.hidden = !on;
    const em = $(".m-fempty", box); if (em) em.hidden = !(on && total === 0);
  }
  function simFilterInit(box) {
    const lg = $(".m-legend", box); if (!lg) return;
    $$(":scope > .m-lg", lg).forEach(function (sp) {          // the old squares become real buttons
      let k = "";
      SIM_KEYS.forEach(function (x) { if (sp.classList.contains(x)) k = x; });
      if (!k) return;
      const b = document.createElement("button");
      b.type = "button"; b.className = sp.className + " m-fchip"; b.setAttribute("data-fk", k);
      b.innerHTML = sp.innerHTML;
      b.setAttribute("data-n", String(Number((b.querySelector("b") || {}).textContent) || 0));
      b.setAttribute("aria-label", SIM_NAME[k] + ", " + b.getAttribute("data-n") + (b.getAttribute("data-n") === "1" ? " row" : " rows"));
      sp.replaceWith(b);
      b.addEventListener("click", function () {
        if (PM.simF.has(k)) PM.simF.delete(k); else PM.simF.add(k);
        simFApply(box);
      });
    });
    const first = $(".m-fchip", lg);
    if (first) {
      const lbl = document.createElement("span"); lbl.className = "m-flbl"; lbl.textContent = "Show";
      lg.insertBefore(lbl, first);
      const clr = document.createElement("button"); clr.type = "button"; clr.className = "m-link m-fclear"; clr.textContent = "Show all"; clr.hidden = true;
      lg.appendChild(clr);
      clr.addEventListener("click", function () { PM.simF.clear(); simFApply(box); });
    }
    $$(".m-sec > summary", box).forEach(function (s) { if (!$(".m-sec-n", s)) { const n = document.createElement("span"); n.className = "m-sec-n"; s.appendChild(n); } });
    if (!$(".m-fempty", box)) {
      const em = document.createElement("div"); em.className = "m-fempty"; em.hidden = true;
      em.innerHTML = "<b>No rows match this filter.</b> ";
      const b2 = document.createElement("button"); b2.type = "button"; b2.className = "m-link"; b2.textContent = "Show all";
      b2.addEventListener("click", function () { PM.simF.clear(); simFApply(box); });
      em.appendChild(b2);
      const note = $(".m-sim-note", box);
      if (note) note.parentNode.insertBefore(em, note); else box.appendChild(em);
    }
    simFApply(box);
  }
  // ---- end automation filter ----
  function renderSim(box, res, m) {
    if (!res || res.ok === false) { box.innerHTML = `<div class="m-empty">${h(res && res.error ? res.error : "Could not load Automation.")}</div>`; return; }
    const { allowed } = canAct(m);
      const runOk = canRun(m).allowed;
      if (res.na) {
        // v3.30: an Automation Not Required rule applies to this model: nothing to compare, nothing to run
        box.innerHTML =
          '<div class="m-na-card"><i class="m-na-ic">A</i><div><b>Automation not required</b>' +
          (res.na_remark ? "<span>" + h(res.na_remark) + "</span>" : "") +
          "<small>A rule in Rule &rsaquo; Automation applies to this model, so its Automation check counts as done. Any Automation result saved earlier is kept and shows again if the rule is deactivated.</small></div></div>" +
          '<div class="m-sim-actions"><button type="button" class="btn-dark m-sm" id="mSimRun" disabled title="Automation is not required for this model">&#9654; Run Automation</button>' +
          '<button type="button" class="btn-light m-sm" id="mSimOptBtn" disabled title="Automation is not required for this model">Options</button></div>';
        return;
      }
    const lr = res.last_run;
    const err = lr && !lr.ok ? `<div class="m-run-err">&#9888; Last run failed ${h(lr.at)} WIB (${h(lr.by)}): ${h(lr.message)}${res.loaded ? " — the previous Automation is kept." : ""}</div>` : "";
    const actions = `<div class="m-sim-actions">` +
      `<button type="button" class="btn-dark m-sm" id="mSimRun" ${runOk ? "" : "disabled"}>&#9654; Run Automation</button>` +
      `<button type="button" class="btn-light m-sm" id="mSimOptBtn" ${runOk ? "" : "disabled"} title="Choose Mech / LCM / HW revisions">Options</button>` +
      `<button type="button" class="btn-light m-sm m-icon-btn" id="mSimUp" ${allowed ? "" : "disabled"} title="Upload a saved simulation file instead">&#8613;</button>` +
      (res.loaded ? `<button type="button" class="btn-light m-sm m-icon-btn m-danger" id="mSimDel" ${allowed ? "" : "disabled"} title="Remove this Automation">&#10005;</button>` : "") + `</div>`;
    const optBox = '<div id="mSimOpt" class="m-sim-opt" hidden></div>';
    if (!res.loaded) {
      box.innerHTML = `<div class="m-sim-head"><div class="m-sim-info"><b>No Automation yet.</b> PRISM runs the BOM simulation in NPDM (latest Release revisions) and puts it next to the actual BOM.</div>${actions}</div>${optBox}${err}`;
    } else {
      const c = res.counts, u = res.upload;
      const src = u.source === "npdm"
        ? `<b>NPDM</b> · ${h(u.uploaded_by_name)} · ${h(u.at)} WIB · ${h(u.versions)}${u.working ? ' <span class="m-working">non-Release revision</span>' : ""}`
        : `<b>Uploaded file</b> · ${h(u.uploaded_by_name)} · ${h(u.at)} WIB · ${h(u.file_name)}`;
      const legend = `<div class="m-legend"><button type="button" class="m-link m-split-reset" id="mSplitReset" title="Reset the left/right split">&#8596; 50:50</button>${LEGEND.filter(([k]) => k !== "sub" || c.sub).map(([k, t]) => `<span class="m-lg ${k}"><i></i>${t}<b>${c[k] || 0}</b></span>`).join("")}</div>`;
      const table = (s) => `<details class="m-sec" ${s.counts.diff + s.counts.missing + s.counts.extra ? "open" : "open"}><summary><b>${h(s.title)}</b><span class="m-sec-dots">${["match", "diff", "missing", "extra"].map((k) => s.counts[k] ? `<span class="m-lg ${k}"><i></i>${s.counts[k]}</span>` : "").join("")}</span></summary>` +
        `<div class="m-pair-wrap"><table class="m-pair">${colgroup()}<thead><tr class="m-ph"><th colspan="5">BOM actual (PRISM)</th><th class="m-mid m-split" rowspan="2" title="Drag to resize · double-click = 50:50"><i></i></th><th colspan="5">Automation (NPDM simulation)</th></tr>` +
        `<tr><th>Part No</th><th>Loc</th><th>Qty</th><th>Supply</th><th>Description</th><th>Part No</th><th>Loc</th><th>Qty</th><th>Supply</th><th>Description</th></tr></thead><tbody>${grpRows(s.rows)}</tbody></table></div></details>`;
      box.innerHTML = `<div class="m-sim-head"><div class="m-sim-info">${src}${res.outdated ? ' <span class="m-outdated" title="The BOM was synced after this Automation. Run it again.">&#9888; outdated</span>' : ""}</div>${actions}</div>${optBox}${err}${legend}` +
        (res.sections.filter((s) => s.rows.length).map(table).join("") || '<div class="m-empty">No parts for this page in Automation or in PRISM.</div>') +
        `<div class="m-sim-note">Matched on Part No + Location. Assemblies PRISM does not extract are skipped (${c.skipped})${c.dup ? ` · ${c.dup} repeated P/N hidden (one per BOM)` : ""}${c.subs ? ` · ${c.subs} substitute (*S*) part(s) compared` : ""}. Hover a row for details.</div>`;
    }
    wireSplit(box);
    simFilterInit(box);                      // v3.8: legend = filter chips
    try { simEnhance(box); } catch (e) { console.error("[PM] sim enhance", e); }   // v3.40: expand + resizable columns
    const q = (id) => $("#" + id, box);
    q("mSimRun") && q("mSimRun").addEventListener("click", () => runHere(m));
    q("mSimOptBtn") && q("mSimOptBtn").addEventListener("click", () => openOptions(m));
    q("mSimUp") && q("mSimUp").addEventListener("click", () => pickFile(m));
    q("mSimDel") && q("mSimDel").addEventListener("click", async () => {
      if (!confirm("Remove the Automation of this model?")) return;
      const r = await api("DELETE", `/api/methods/sim?model_id=${m.id}`);
      if (!r || r.ok !== true) { toast(r && r.error ? r.error : "Could not remove it.", false); return; }
      toast("Automation removed.", true); await refreshKeep();
    });
  }
  // ---- Part groups (v3.7): Under AAA / Under EAJ / Under EBT / Others, in the Manual part table ----
  // The group of a part is its Location (what the table already shows): "LV1" = directly under the model; any other
  // value is the prefix of the level-1 assembly it sits under (AAA, EAJ, EBT, ...). The rows are only MOVED (never
  // rebuilt), so row clicks, the expanded check, remark boxes and sorting keep working exactly as before.
  const PG_FIRST = ["AAA"];                 // groups shown before the rest (the rest go A to Z, Others last)
  const PG_COLSPAN = 9;                     // Item .. Remarks
  function pgKeyOf(tr) {
    const td = tr.children && tr.children[1];
    const v = String((td && td.textContent) || "").trim().toUpperCase();
    return (!v || v === "LV1" || v === "?" || v === "\u2013" || v === "-") ? "" : v;      // "" = Others
  }
  function pgOrder(a, b) {
    if (a === b) return 0;
    if (a === "") return 1;                 // Others last
    if (b === "") return -1;
    const ia = PG_FIRST.indexOf(a), ib = PG_FIRST.indexOf(b);
    if (ia >= 0 || ib >= 0) return ia < 0 ? 1 : (ib < 0 ? -1 : ia - ib);
    return a < b ? -1 : 1;
  }
  function pgIsSorted() { return !!document.querySelector("#view-crosscheck .part-scroll thead .pt-name.sorted"); }
  function pgHeader(key, n) {
    const tr = document.createElement("tr");
    tr.className = "pg-grp"; tr.setAttribute("data-pg", key); tr.setAttribute("data-n", String(n));
    const td = document.createElement("td");
    td.colSpan = PG_COLSPAN;
    td.title = key ? "Parts whose Location is " + key + " (they sit under the " + key + " assembly)" : "Parts directly under the model (Location LV1), and any part without a prefix";
    td.innerHTML = '<span class="pg-t">' + (key ? "Under " + h(key) : "Others") + '</span><span class="pg-n">' + n + "</span>";
    tr.appendChild(td);
    return tr;
  }
  let pgObs = null;
  function pgRegroup() {
    const body = $("#partTableBody"); if (!body) return;
    const nodes = Array.from(body.children);
    const units = [];                                       // one part row + its open detail row (if any)
    nodes.forEach(function (tr) {
      if (tr.classList.contains("part-row")) units.push({ nodes: [tr], key: pgKeyOf(tr) });
      else if (tr.classList.contains("part-detail") && units.length) units[units.length - 1].nodes.push(tr);
    });
    const ids = new Map(); let c = 0;
    units.forEach(function (u) { u.nodes.forEach(function (n) { ids.set(n, c++); }); });
    const keys = [];
    units.forEach(function (u) { if (keys.indexOf(u.key) < 0) keys.push(u.key); });
    keys.sort(pgOrder);
    const grouped = keys.length > 1 && !pgIsSorted();
    // what the body should look like (as a list of simple descriptions), and what it looks like now
    const want = [];
    if (grouped) keys.forEach(function (k) { const m = units.filter(function (u) { return u.key === k; }); want.push({ sig: "H:" + k + ":" + m.length, key: k, n: m.length }); m.forEach(function (u) { u.nodes.forEach(function (n) { want.push({ sig: "N" + ids.get(n), node: n }); }); }); });
    else units.forEach(function (u) { u.nodes.forEach(function (n) { want.push({ sig: "N" + ids.get(n), node: n }); }); });
    const have = nodes.map(function (n) { return n.classList.contains("pg-grp") ? "H:" + n.getAttribute("data-pg") + ":" + n.getAttribute("data-n") : (ids.has(n) ? "N" + ids.get(n) : "?"); });
    if (have.length === want.length && have.every(function (s, i) { return s === want[i].sig; })) return;     // already right: do nothing
    if (!units.length) { nodes.forEach(function (n) { if (n.classList.contains("pg-grp")) n.remove(); }); return; }
    if (pgObs) pgObs.disconnect();
    const frag = document.createDocumentFragment();
    want.forEach(function (w) { frag.appendChild(w.node ? w.node : pgHeader(w.key, w.n)); });
    nodes.forEach(function (n) { if (n.classList.contains("pg-grp")) n.remove(); });
    body.appendChild(frag);                                  // moves the SAME row elements: their click handlers stay
    if (pgObs) pgObs.observe(body, { childList: true });
  }
  function pgInit() {
    const body = $("#partTableBody"); if (!body || pgObs) return;
    pgObs = new MutationObserver(function () { pgRegroup(); });
    pgObs.observe(body, { childList: true });
    // a sort click re-renders the header and the rows together; watching the header too is just a safety net
    const thead = document.querySelector("#view-crosscheck .part-scroll thead");
    if (thead) new MutationObserver(function () { pgRegroup(); }).observe(thead, { childList: true, subtree: true });
    pgRegroup();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pgInit); else pgInit();
  // ---- end part groups ----
    // ---- v3.62: Quick filter (the old Checking progress bar is retired; progress now lives in COUNT BY, see pm-extras.js) ----
    // One click turns "Due through Sunday" on, a second click turns it off. Clear All Filters turns it off too.
    // It is ANDed with every other Model List filter (it is applied inside visibleRows).
    PM.quickWeek = false;
    // ---- v3.73: Due-this-week click defaults ----
    const DF_WORK_TEAMS = ["LABEL", "MANUAL", "BOX", "PACKING"];
    function dfNorm(v) { return String(v == null ? "" : v).trim().toLowerCase(); }
    function dfViewRole() {
      let role = "";
      try { role = String(currentTeam || "").toUpperCase(); } catch (_) {}
      if (role === "BOXPACK") {
        try { role = String(bpPill || "BOX").toUpperCase(); } catch (_) { role = "BOX"; }
      }
      return role;
    }
    function dfViewerPic() {
      const role = dfViewRole();
      if (DF_WORK_TEAMS.indexOf(role) < 0) return "";
      let sso = "", rosterName = "", rosterTeam = "";
      try {
        sso = dfNorm(IDENTITY && IDENTITY.sso);
        rosterName = String((IDENTITY && IDENTITY.rosterName) || "").trim();
        rosterTeam = String((IDENTITY && IDENTITY.rosterTeam) || "").trim().toUpperCase();
      } catch (_) {}
      try {
        const row = (ALL_ROSTER || []).find(function (r) {
          return r && r.active !== false && String(r.team || "").trim().toUpperCase() === role &&
            sso && dfNorm(r.sso) === sso && String(r.name || "").trim();
        });
        if (row) return String(row.name).trim();
      } catch (_) {}
      return rosterTeam === role ? rosterName : "";
    }
    function dfPicNames(m) {
      const out = [];
      function add(v) {
        String(v == null ? "" : v).split(/[,;/]+/).forEach(function (x) {
          x = x.trim(); if (x) out.push(x);
        });
      }
      if (!m) return out;
      add(m.pic);
      if (Array.isArray(m.pics)) m.pics.forEach(function (p) { add(p && (p.name || p.pic)); });
      try { const r = m.roles && m.roles[dfViewRole()]; if (r) add(r.pic); } catch (_) {}
      return out;
    }
    function dfPicValues(name) {
      const want = dfNorm(name), out = new Set();
      try {
        (MODELS || []).forEach(function (m) {
          if (!dfPicNames(m).some(function (n) { return dfNorm(n) === want; })) return;
          const raw = String((m && m.pic) || "").trim();
          out.add(raw || name);
        });
      } catch (_) {}
      if (!out.size) out.add(name);
      return out;
    }
    function dfPendingValues() {
      const out = new Set();
      try {
        (MODELS || []).forEach(function (m) {
          const raw = String((m && m.status) || "").trim();
          if (dfNorm(raw) === "pending") out.add(raw);
        });
      } catch (_) {}
      if (!out.size) out.add("Pending");
      return out;
    }
    function dfApplyQuickDefaults() {
      if (typeof filters !== "object" || !filters) return;
      filters.status = dfPendingValues();
      const mine = dfViewerPic();
      filters.pic = mine ? dfPicValues(mine) : new Set();
    }
    // ---- end v3.73 click defaults ----
    let qMemo = { k: "", v: null };
    function qYmd(d) { const p = function (x) { return String(x).padStart(2, "0"); }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }
    function qRange() {                                   // Monday .. Sunday of the current week (browser date)
      const now = new Date(), k = now.toDateString();
      if (qMemo.k === k && qMemo.v) return qMemo.v;
      const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
      const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
      qMemo = { k: k, v: { mon: qYmd(mon), sun: qYmd(sun) } };
      return qMemo.v;
    }
    function qFmt(ymd) { return new Date(ymd + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }); }
    // due Monday..Sunday of this week, OR due earlier than this Monday and the status is Delayed
    function qMatch(m) {
      const w = qRange(), d = String((m && m.due_date) || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
      if (d >= w.mon && d <= w.sun) return true;
      return d < w.mon && String((m && m.status) || "").trim().toLowerCase() === "delayed";
    }
    function passesQuickWeek(m) { return !PM.quickWeek || qMatch(m); }
    // the number on the chip = how many of the models left by the OTHER filters match
    function qCount() {
      const was = PM.quickWeek; let rows;
      PM.quickWeek = false;
      try { rows = listRows(); } catch (_) { rows = MODELS; } finally { PM.quickWeek = was; }
      return rows.filter(qMatch).length;
    }
    // ---- v3.63: Bulk model search (Quick filter) ----
    // One pattern per line, lines are OR. * = any characters, _ = exactly one character. Case-insensitive.
    // "Model" mode matches the model part of Model.Suffix; "Model Suffix" mode matches the full Model.Suffix exactly.
    PM.bulk = PM.bulk || { raw: "", mode: "model", terms: [], open: false };
    function bmEsc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function bmRx(term) {
      const body = term.split("").map(function (ch) {
        if (ch === "*") return ".*";
        if (ch === "_") return ".";
        return ch.replace(/[.+?^$(){}|[\]\\\/-]/g, "\\$&");
      }).join("");
      return new RegExp("^" + body + "$", "i");
    }
    function bmSet(raw, mode) {
      const seen = {}, terms = [];
      String(raw || "").split(/[\r\n]+/).forEach(function (line) {
        const t = line.replace(/\t/g, " ").trim().split(/\s+/)[0] || "";   // Excel paste: first cell of each row
        if (!t || seen[t.toUpperCase()]) return;
        seen[t.toUpperCase()] = 1; terms.push({ text: t, rx: bmRx(t) });
      });
      PM.bulk.raw = String(raw || ""); PM.bulk.mode = mode === "suffix" ? "suffix" : "model"; PM.bulk.terms = terms;
    }
    function bmClear() { PM.bulk.raw = ""; PM.bulk.mode = "model"; PM.bulk.terms = []; PM.bulk.open = false; }
    function bmFull(m) { return String((m && (m.model_suffix || m.modelSuffix || m.model)) || "").trim(); }
    function bmModel(m) { return bmFull(m).split(".")[0]; }
    function passesBulk(m) {
      const t = PM.bulk.terms; if (!t.length) return true;
      const v = PM.bulk.mode === "suffix" ? bmFull(m) : bmModel(m);
      for (let i = 0; i < t.length; i++) if (t[i].rx.test(v)) return true;
      return false;
    }
    // patterns with no matching model in the whole list (shown in the panel so typos are visible)
    let bmMissingMemo = { models: null, key: "", value: [] };   // v3.64
    function bmMissing() {
      const all = (typeof MODELS !== "undefined" && MODELS) || [];
      const key = PM.bulk.mode + "\r\n" + PM.bulk.terms.map(function (t) { return t.text; }).join("\r\n");
      if (bmMissingMemo.models === all && bmMissingMemo.key === key) return bmMissingMemo.value;
      const value = PM.bulk.terms.filter(function (t) {
        return !all.some(function (m) { return t.rx.test(PM.bulk.mode === "suffix" ? bmFull(m) : bmModel(m)); });
      }).map(function (t) { return t.text; });
      bmMissingMemo = { models: all, key: key, value: value };
      return value;
    }
    function cfRender() {
      const old = $("#mStrip"); if (old) old.remove();
      const panel = $("#view-crosscheck .panel-left"); if (!panel) return;
      let el = $("#mCheckBar");
      if (!el) {
        el = document.createElement("div"); el.id = "mCheckBar";
        const scroll = $(".model-scroll", panel);
        if (scroll) scroll.parentNode.insertBefore(el, scroll); else panel.appendChild(el);
      }
      if (!el.__q) {                                      // built once, then only updated (the button keeps keyboard focus)
        el.__q = true; el.className = "m-qbar";
        el.innerHTML = '<span class="m-qbar-t">Quick filter</span>' +
          '<button type="button" id="mQWeek" class="m-qchip" aria-pressed="false"><b>Due this week</b><small></small><span class="m-qn"></span></button>';
        $("#mQWeek", el).addEventListener("click", function () {
          const turningOn = !PM.quickWeek;
          PM.quickWeek = turningOn;
          if (turningOn) dfApplyQuickDefaults();
          currentPage = 1;
          buildModelTable();
        });
        // v3.63 bulk model search: chip + panel (built once)
        el.insertAdjacentHTML("beforeend",
          '<button type="button" id="mQBulk" class="m-qchip m-qbulk" aria-expanded="false" aria-controls="mQBulkPanel"><b>Bulk model search</b><small></small><span class="m-qn"></span></button>' +
          '<div id="mQBulkPanel" class="m-qbulk-panel" hidden>' +
            '<div class="m-qbulk-head"><label for="mQBulkMode">Match</label>' +
              '<select id="mQBulkMode"><option value="model">Model</option><option value="suffix">Exact Model Suffix</option></select>' +
              '<span class="m-qbulk-hint"><code>*</code> any characters &middot; <code>_</code> one character &middot; one per line</span></div>' +
            '<textarea id="mQBulkText" rows="6" spellcheck="false" placeholder="Paste models here, one per line&#10;e.g. OLED65C5*&#10;55UT8050PSB.ATC_"></textarea>' +
            '<div class="m-qbulk-foot"><span class="m-qbulk-info" aria-live="polite"></span>' +
              '<span class="m-qbulk-btns"><button type="button" id="mQBulkClear" class="m-qbtn">Clear</button><button type="button" id="mQBulkApply" class="m-qbtn pri">Apply</button></span></div>' +
          '</div>');
        (function () {
          const btn = $("#mQBulk", el), pnl = $("#mQBulkPanel", el), ta = $("#mQBulkText", el), sel = $("#mQBulkMode", el);
          function apply() { bmSet(ta.value, sel.value); PM.bulk.open = false; currentPage = 1; buildModelTable(); }
          btn.addEventListener("click", function () {
            PM.bulk.open = !PM.bulk.open; pnl.hidden = !PM.bulk.open; btn.setAttribute("aria-expanded", PM.bulk.open ? "true" : "false");
            if (PM.bulk.open) { ta.value = PM.bulk.raw; sel.value = PM.bulk.mode; ta.focus(); }
          });
          $("#mQBulkApply", el).addEventListener("click", apply);
          $("#mQBulkClear", el).addEventListener("click", function () { ta.value = ""; bmClear(); currentPage = 1; buildModelTable(); });
          ta.addEventListener("keydown", function (e) {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); apply(); }
            else if (e.key === "Escape") { PM.bulk.open = false; pnl.hidden = true; btn.setAttribute("aria-expanded", "false"); btn.focus(); }
          });
        })();
      }
      const w = qRange(), b = $("#mQWeek", el), on = !!PM.quickWeek;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      $("small", b).textContent = qFmt(w.mon) + " - " + qFmt(w.sun);
      $(".m-qn", b).textContent = String(qCount());
      b.title = (on ? "Click to turn off. " : "Click to show only ") + "models due " + qFmt(w.mon) + " - " + qFmt(w.sun) + ", plus older models whose status is Delayed. Works together with the other filters.";
      // v3.63 bulk model search: refresh chip state on every render
      (function () {
        const bb = $("#mQBulk", el), bp = $("#mQBulkPanel", el); if (!bb || !bp) return;
        const n = PM.bulk.terms.length, active = n > 0;
        let shown = 0; if (active) { try { shown = listRows().length; } catch (_) { shown = 0; } }
        bb.classList.toggle("on", active);
        bb.setAttribute("aria-expanded", PM.bulk.open ? "true" : "false");
        bp.hidden = !PM.bulk.open;
        $("small", bb).textContent = active ? n + " pattern" + (n === 1 ? "" : "s") + " \u00b7 " + (PM.bulk.mode === "suffix" ? "Model Suffix" : "Model") : "paste a list";
        $(".m-qn", bb).textContent = active ? String(shown) : "";
        $(".m-qn", bb).hidden = !active;
        const miss = active ? bmMissing() : [];
        $(".m-qbulk-info", bp).innerHTML = !active ? "Not applied" :
          shown + " model" + (shown === 1 ? "" : "s") + " shown" + (miss.length ? ' &middot; <span class="m-qbulk-miss" title="' + bmEsc(miss.join("\r\n")) + '">' + miss.length + " not found: " + bmEsc(miss.slice(0, 5).join(", ")) + (miss.length > 5 ? ", ..." : "") + "</span>" : "");
      })();
    }
  // Box & Packing: Shared sits on the check-pill row, after a thin divider. Box / Packing stay on the row below.
  // The pills are re-drawn often, so the row is a wrapper AROUND #mChips and Shared lives in the wrapper (never wiped).
  function cfSharedInline() {
    var right = $('#view-crosscheck .panel-right'), chips = right && $('#mChips', right);
    if (!chips) return;
    var btn = PM.cfShared || $('#bpSharedBtn');
    if (!btn) return;
    PM.cfShared = btn;
    var row = $('#mChipRow');
    if (!row) {
      row = document.createElement('div'); row.id = 'mChipRow'; row.className = 'm-chiprow';
      chips.parentNode.insertBefore(row, chips); row.appendChild(chips);
      var sep = document.createElement('span'); sep.id = 'mSharedSep'; sep.className = 'm-shared-sep'; row.appendChild(sep);
      row.appendChild(btn);
      // open Shared from Automation / Validation: go back to the parts view first
      btn.addEventListener('click', function () { if (PM.tab !== 'rule') { try { if (bpShowShared) bpShowShared = false; } catch (_) {} } }, true);
      btn.addEventListener('click', function () { if (PM.tab !== 'rule') PM.setTab('rule'); else cfSharedMark(); });
      // a check pill leaves the Shared view
      chips.addEventListener('click', function (e) {               // capture: runs BEFORE the pill's own click
        if (!e.target.closest('[data-goto]')) return;
        try { if (bpShowShared) { bpShowShared = false; renderBpBar(selectedModel); } } catch (_) {}
      }, true);
    }
    if (btn.parentNode !== row) row.appendChild(btn);
    if (!isBP()) btn.hidden = true;
    var s = $('#mSharedSep', row); if (s) s.hidden = btn.hidden;
    cfSharedMark();
  }
  function cfSharedMark() {
    var on = false; try { on = !!bpShowShared && isBP(); } catch (_) {}
    var man = $('#mChips [data-goto="rule"]');
    if (man && on) { man.classList.remove('sel'); man.setAttribute('aria-selected', 'false'); }
  }
  // ---- end checking filter v3 ----
  PM.afterSelect = function (m) {
    const right = ensurePanelUi(); if (!right) return;
    const cur = (typeof selectedModel !== "undefined" && selectedModel) ? selectedModel : m;
    renderChips(cur); renderManual(cur); renderTabBadge(cur);
    $$(".m-tab", right).forEach((b) => b.classList.toggle("active", b.getAttribute("data-mtab") === PM.tab));
    right.classList.toggle("m-sim-active", PM.tab === "sim");
      right.classList.toggle("m-val-active", PM.tab === "val");
    // v3.3: no "Shared" pill on the Automation tab
    $$("#bpBar button, #bpBar [role=button]", right).forEach((b) => b.classList.toggle("m-hide-shared", PM.tab !== "rule" && /shared/i.test(b.textContent || "")));
    cfSharedInline();
    if (PM.tab === "sim") loadSim(cur);
  };
  PM.clearPanel = function () { ["#mChips", "#mManual", "#mSimBox"].forEach((s) => { const e = $(s); if (e) e.innerHTML = ""; }); };

  // =========================================================================
  // 6. DRAGGABLE BLOCKS (per PIC)
  // =========================================================================
  const DEFAULT_LAYOUT = ["kpi", "strip", "panels", "log"];
  PM.layout = (() => { try { return JSON.parse(localStorage.getItem("pmLayout") || "null"); } catch (_) { return null; } })() || DEFAULT_LAYOUT.slice();
  function blocks() {
    const panel = $("#stagePanel"); if (!panel) return null;
    const kpi = $(".kpi-row", panel), panels = $(".panels", panel);
    if (!kpi || !panels || kpi.parentNode !== panels.parentNode) return null;
    kpi.classList.add("m-blk"); kpi.setAttribute("data-blk", "kpi");
    panels.classList.add("m-blk"); panels.setAttribute("data-blk", "panels");
    const parent = kpi.parentNode;
    const map = { kpi, panels, strip: $("#mStrip"), log: $("#mLog") };
    return { parent, map };
  }
  PM.applyLayout = function () {
    const b = blocks(); if (!b) return;
    const order = PM.layout.filter((k) => DEFAULT_LAYOUT.includes(k));
    DEFAULT_LAYOUT.forEach((k) => { if (!order.includes(k)) order.push(k); });
    const present = order.map((k) => b.map[k]).filter((el) => el && el.parentNode === b.parent);
    if (present.length < 2) return addGrips(b);
    const anchor = document.createComment("pm");
    b.parent.insertBefore(anchor, present.reduce((first, el) => (first.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING ? el : first)));
    present.forEach((el) => b.parent.insertBefore(el, anchor));
    anchor.remove();
    addGrips(b);
  };
  function saveLayout() {
    const b = blocks(); if (!b) return;
    PM.layout = $$(":scope > .m-blk", b.parent).map((el) => el.getAttribute("data-blk")).filter(Boolean);
    localStorage.setItem("pmLayout", JSON.stringify(PM.layout));
    api("PUT", "/api/methods/pref/layout", { value: PM.layout });
  }
  PM.resetLayout = function () { PM.layout = DEFAULT_LAYOUT.slice(); localStorage.setItem("pmLayout", JSON.stringify(PM.layout)); PM.applyLayout(); api("PUT", "/api/methods/pref/layout", { value: PM.layout }); toast("Layout reset.", true); };
  let dragEl = null;
  function gripOn(el) {
    if (!el) return;
    if (!el.querySelector(":scope > .m-grip")) {
      const g = document.createElement("button");
      g.type = "button"; g.className = "m-grip"; g.title = "Drag to move this block"; g.innerHTML = "&#10303;&#10303;";
      el.appendChild(g);
      g.addEventListener("mousedown", () => { el.draggable = true; });
      g.addEventListener("mouseup", () => { el.draggable = false; });
    }
    if (el.__pmGrip) return;
    el.__pmGrip = true;
    el.addEventListener("dragstart", (e) => { if (!el.draggable) return; dragEl = el; el.classList.add("m-dragging"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", "blk"); } catch (_) {} });
    el.addEventListener("dragend", () => { el.draggable = false; el.classList.remove("m-dragging"); $$(".m-drop-before,.m-drop-after").forEach((x) => x.classList.remove("m-drop-before", "m-drop-after")); if (dragEl) saveLayout(); dragEl = null; });
    el.addEventListener("dragover", (e) => {
      if (!dragEl || dragEl === el) return;
      e.preventDefault();
      const r = el.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
      el.classList.toggle("m-drop-after", after); el.classList.toggle("m-drop-before", !after);
    });
    el.addEventListener("dragleave", () => el.classList.remove("m-drop-before", "m-drop-after"));
    el.addEventListener("drop", (e) => {
      if (!dragEl || dragEl === el) return;
      e.preventDefault();
      const r = el.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
      el.parentNode.insertBefore(dragEl, after ? el.nextSibling : el);
      el.classList.remove("m-drop-before", "m-drop-after");
    });
  }
  PM.gripOn = gripOn;
  function addGrips(b) { Object.values(b.map).forEach(gripOn); }
  async function loadLayout() {
    const r = await api("GET", "/api/methods/pref/layout");
    if (r && Array.isArray(r.value) && r.value.length) { PM.layout = r.value; localStorage.setItem("pmLayout", JSON.stringify(PM.layout)); PM.applyLayout(); }
    const sp = await api("GET", "/api/methods/pref/split");
    if (sp && Number(sp.value) >= 25 && Number(sp.value) <= 75) { PM.split = Number(sp.value); localStorage.setItem("pmSplit", String(PM.split)); applySplit(); }
    const fp = await api("GET", "/api/methods/pref/font");
    if (fp && typeof fp.value === "string" && fp.value) PM.applyFont(fp.value);
  }

  // =========================================================================
  // 7. DASHBOARD: one filter ALL / Rule / Automation / Manual
  // =========================================================================
  function mapItem(i, f) {
    const mt = i.mt;
    if (!mt || f === "ALL") return i;
    if (f === "RULE") return { ...i, st: mt.rs || i.st };
    if (mt.rs === "Waiting for Release") return { ...i, st: "Waiting for Release" };
    const late = !!(i.due && /^\d{4}-/.test(i.due) && DASH && DASH.today > i.due && !i.bf);
    const pend = late ? "Delayed" : "Pending";
    if (f === "AUTO") return { ...i, st: mt.s === "match" ? "OK" : mt.s === "issue" ? "NG" : pend };
    if (f === "MANUAL") return { ...i, st: mt.c === "OK" ? "OK" : mt.c === "NG" ? "NG" : pend };
    return i;
  }
  function beforeDashboard() {
    if (typeof DASH === "undefined" || !DASH) return;
    if (!DASH.__raw || DASH.items !== DASH.__mapped) DASH.__raw = DASH.items;
    DASH.__mapped = (DASH.__raw || []).map((i) => mapItem(i, PM.dashMethod));
    DASH.items = DASH.__mapped;
    injectDashFilter();
  }
  function injectDashFilter() {
    let el = $("#mDashFilter");
    const rf = $("#dashRefresh");
    if (!el && rf) {
      el = document.createElement("div");
      el.id = "mDashFilter"; el.className = "m-dash-filter";
      rf.parentNode.insertBefore(el, rf);
    }
    if (!el) return;
    const opts = [["ALL", "All methods"], ["RULE", "Self Check"], ["AUTO", "Automation"], ["MANUAL", "Judgement"]];
    el.innerHTML = `<span class="m-df-lbl">Method</span>` + opts.map(([k, t]) => `<button type="button" class="m-df ${PM.dashMethod === k ? "on" : ""}" data-dm="${k}" title="${k === "ALL" ? "Status from the methods counted in Settings" : "Status from " + t + " only"}">${t}</button>`).join("");
    $$("[data-dm]", el).forEach((b) => b.addEventListener("click", () => {
      PM.dashMethod = b.getAttribute("data-dm"); localStorage.setItem("pmDashMethod", PM.dashMethod);
      try { dashResetFilters(); } catch (_) {}
      renderDashboard();
    }));
  }

  // =========================================================================
  // 8. SETTINGS: methods counted for Complete + parallel models
  // =========================================================================
  async function renderSettingsCard() {
    const view = $("#view-settings"); if (!view) return;
    let el = $("#mSetCard");
    if (!el) { el = document.createElement("div"); el.id = "mSetCard"; el.className = "panel m-set"; view.appendChild(el); }
    const r = await api("GET", "/api/methods/config");
    if (!r || r.ok !== true) { el.innerHTML = '<div class="m-grey">Could not load the method settings.</div>'; return; }
    const cfg = r.cfg, can = !!r.can_edit;
    const stageBox = (st, title) => {
      const c = cfg[st];
      return `<div class="m-set-stage"><div class="m-set-st">${title}</div>` +
        ["rule", "auto", "manual"].map((k) => `<label class="m-ck"><input type="checkbox" data-st="${st}" data-m="${k}" ${c.methods.includes(k) ? "checked" : ""} ${can ? "" : "disabled"}/> ${MNAME[k]}</label>`).join("") +
        `<label class="m-set-min">Complete when <select data-st="${st}" data-min ${can ? "" : "disabled"}>` +
        [["all", "all selected are done"], ["1", "at least 1 is done"], ["2", "at least 2 are done"], ["3", "all 3 are done"]].map(([v2, t]) => `<option value="${v2}" ${String(c.min) === v2 ? "selected" : ""}>${t}</option>`).join("") + `</select></label></div>`;
    };
    el.innerHTML = `<div class="m-set-h"><h3>Checking methods</h3><span class="m-grey">${r.meta && r.meta.by ? `Last changed by ${h(r.meta.by)} at ${h(r.meta.at)} WIB` : ""}</span></div>` +
      `<div class="m-set-note">Which methods decide that a model is <b>complete</b>. A counted method that fails (Rule NG, Automation different, Manual NG) makes the model NG. ${can ? "" : "<b>Only an admin can change this.</b>"}</div>` +
      `<div class="m-set-grid">${stageBox("compose", "Compose")}${stageBox("crosscheck", "Crosscheck")}</div>` +
      `<label class="m-set-par">Automation runs: <input type="number" min="1" max="20" id="mSetPar" value="${cfg.parallel}" ${can ? "" : "disabled"}/> models in parallel <span class="m-grey">(shared by everyone, 1–20, default 10)</span></label>` +
      (can ? `<div class="m-set-foot"><button type="button" class="btn-dark" id="mSetSave">Save method settings</button></div>` : "");
    const sv = $("#mSetSave", el);
    if (sv) sv.addEventListener("click", async () => {
      const body = { parallel: Number($("#mSetPar", el).value) };
      ["compose", "crosscheck"].forEach((st) => {
        body[st] = { methods: $$(`input[data-st="${st}"][data-m]`, el).filter((x) => x.checked).map((x) => x.getAttribute("data-m")),
                     min: $(`select[data-st="${st}"]`, el).value };
        if (!body[st].methods.length) body[st].methods = ["rule"];
      });
      const res = await api("PUT", "/api/methods/config", body);
      if (!res || res.ok !== true) { toast((res && res.error) || "Could not save.", false); return; }
      toast("Method settings saved.", true); renderSettingsCard();
      try { clearViewCache(); } catch (_) {}
    });
  }

  // =========================================================================
  // 9. AUTO SYNC card in the Sync window
  // =========================================================================
  let asTimer = null;
  async function renderAutoSync() {
    const ov = $("#syncOverlay"); if (!ov || ov.hidden) { clearTimeout(asTimer); return; }
    const modal = $(".modal", ov); if (!modal) return;
    let el = $("#mAuto", modal);
    if (!el) { el = document.createElement("div"); el.id = "mAuto"; el.className = "m-auto"; const card = $(".sync-card", modal); modal.insertBefore(el, card ? card.nextSibling : modal.firstChild); }
    const d = await api("GET", "/api/autosync");
    if (!d || d.ok !== true) { el.innerHTML = '<div class="m-grey">Auto sync is not available.</div>'; return; }
    const c = d.cfg, can = !!d.canEdit, last = d.last;
    const st = d.running ? `<span class="m-pill run">Running now · ${h(d.running.step)}</span>` : c.enabled ? '<span class="m-pill on">On</span>' : '<span class="m-pill off">Off</span>';
    const lastTxt = last ? `${fmtWib(last.finishedAt || last.startedAt)} · ${h(last.trigger === "manual" ? "Run now" : "auto")} · session of ${h(last.by || "-")}` : "Never";
    const res = last ? `<span class="m-pill ${last.status === "ok" ? "on" : last.status === "warn" ? "warn" : "err"}">${h(last.status)}</span><pre class="m-auto-res">${h((last.lines || []).join("\r\n"))}</pre>` : "—";
    const next = c.enabled ? `${fmtWib(d.nextRunAt)} (when someone has PRISM open)` : "—";
    const ivName = (m) => m >= 60 ? (m / 60) + (m === 60 ? " hour" : " hours") : m + " min";
    if (el.__editing) return;
    el.innerHTML = `<div class="m-auto-h"><b>Auto sync</b> ${st}<button type="button" class="m-link" id="mAutoToggle">${el.__open ? "hide" : "settings"}</button></div>` +
      `<div class="m-auto-grid"><span>Last run</span><span>${lastTxt}</span><span>Result</span><span>${res}</span><span>Next run</span><span>${next}</span></div>` +
      `<div class="m-auto-set" ${el.__open ? "" : "hidden"}><div class="m-auto-note">Runs on the SSO session of someone who has PRISM open when it is due (used only for that run, never stored).</div>` +
      `<div class="m-auto-row"><label class="m-ck"><input type="checkbox" id="mAsOn" ${c.enabled ? "checked" : ""} ${can ? "" : "disabled"}/> Auto sync ON</label>` +
      `<label>Interval <select id="mAsIv" ${can ? "" : "disabled"}>${d.intervals.map((m) => `<option value="${m}" ${m === c.intervalMin ? "selected" : ""}>${ivName(m)}</option>`).join("")}</select></label></div>` +
      `<div class="m-auto-row"><label class="m-ck"><input type="checkbox" id="mAsModels" ${c.jobs.models.on ? "checked" : ""} ${can ? "" : "disabled"}/> Refresh Models</label>` +
      `<label class="m-ck"><input type="checkbox" id="mAsAppr" ${c.jobs.approvals.on ? "checked" : ""} ${can ? "" : "disabled"}/> Refresh Approvals</label>` +
      `<label class="m-ck"><input type="checkbox" id="mAsAuto" ${c.jobs.automation.on ? "checked" : ""} ${can ? "" : "disabled"}/> Automation (outdated models)</label>` +
      `<label class="m-ck"><input type="checkbox" id="mAsNew" ${c.jobs.automation.includeNew ? "checked" : ""} ${can ? "" : "disabled"}/> + models without Automation</label></div>` +
      (can ? `<div class="m-auto-row m-auto-btns"><button type="button" class="btn-light m-sm" id="mAsRun" ${d.running ? "disabled" : ""}>&#8635; Run now</button><button type="button" class="btn-dark m-sm" id="mAsSave">Save</button></div>`
           : '<div class="m-grey">Only an admin can change auto sync.</div>') + `</div>`;
    $("#mAutoToggle", el).addEventListener("click", () => { el.__open = !el.__open; renderAutoSync(); });
    const sv = $("#mAsSave", el);
    if (sv) sv.addEventListener("click", async () => {
      const cfg = { enabled: $("#mAsOn", el).checked, intervalMin: Number($("#mAsIv", el).value),
        jobs: { models: { on: $("#mAsModels", el).checked }, approvals: { on: $("#mAsAppr", el).checked }, automation: { on: $("#mAsAuto", el).checked, includeNew: $("#mAsNew", el).checked } } };
      const r = await api("PUT", "/api/autosync", { cfg });
      if (!r || r.ok !== true) { toast((r && r.error) || "Could not save.", false); return; }
      toast("Auto sync saved.", true); renderAutoSync();
    });
    const rn = $("#mAsRun", el);
    if (rn) rn.addEventListener("click", async () => {
      const r = await api("POST", "/api/autosync/run", {});
      if (!r || r.ok !== true) { toast((r && r.error) || "Could not start.", false); return; }
      toast("Auto sync started.", true); setTimeout(renderAutoSync, 1500);
    });
    clearTimeout(asTimer);
    asTimer = setTimeout(renderAutoSync, d.running ? 3000 : 20000);
  }

  // =========================================================================
  // 10. LIVE ONLINE chip
  // =========================================================================
  let online = [], meOnline = null, lastInput = Date.now();
  ["mousemove", "mousedown", "keydown", "scroll", "wheel", "touchstart"].forEach((ev) => document.addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true, capture: true }));
  const AV = ["#a6192e", "#c2405a", "#7a1224", "#d6455d", "#8c1527"];
  const initials = (n) => { const p = String(n || "").trim().split(/[\s.]+/).filter(Boolean); return p.length ? p.slice(0, 2).map((w) => w[0]).join("").toUpperCase() : "--"; };
  function curPage() { const t = $("#pageTitle"); let p = t ? t.textContent.trim() : ""; try { if ($("#view-crosscheck") && !$("#view-crosscheck").hidden) p += " · " + (stage() === "compose" ? "Compose" : "Crosscheck"); } catch (_) {} return p; }
  function viewing() { try { if ($("#view-crosscheck") && !$("#view-crosscheck").hidden && typeof selectedModel !== "undefined" && selectedModel) return selectedModel.model_suffix; } catch (_) {} return ""; }
  async function beat() {
    const d = await api("POST", "/api/online/beat", { page: curPage(), viewing: viewing(), idle: Date.now() - lastInput > 180000 });
    if (d && d.ok) { online = d.online || []; meOnline = d.me; paintOnline(); }
  }
  function mountOnline() {
    if ($("#mOnline")) return;
    const host = $(".topbar-right"); if (!host) return;
    const b = document.createElement("button");
    b.type = "button"; b.id = "mOnline"; b.className = "m-online"; b.title = "People who have PRISM open now";
    b.innerHTML = '<span class="m-avs"></span><i class="m-live"></i><span class="m-on-n">0 online</span>';
    host.insertBefore(b, host.firstChild);
    b.addEventListener("click", openOnline);
    beat(); setInterval(beat, 15000);
  }
  function paintOnline() {
    const b = $("#mOnline"); if (!b) return;
    $(".m-avs", b).innerHTML = online.slice(0, 3).map((u, i) => `<span class="m-av" style="background:${AV[i % AV.length]}" title="${h(u.name)}">${h(initials(u.name))}</span>`).join("");
    $(".m-on-n", b).textContent = online.length + " online";
    if ($("#mOnBody")) renderOnlineBody();
  }
  function renderOnlineBody() {
    const box = $("#mOnBody"); if (!box) return;
    box.innerHTML = `<table class="m-on-tbl"><thead><tr><th>Name</th><th>SSO</th><th>Page</th><th>Opened model.suffix</th><th>Status</th><th>Online since</th></tr></thead><tbody>` +
      (online.map((u) => `<tr><td><i class="m-st-dot ${u.idle ? "idle" : "on"}"></i><b>${h(u.name)}</b>${u.you ? ' <span class="m-tag">you</span>' : ""}${u.isAdmin ? ' <span class="m-tag">admin</span>' : ""}</td>` +
        `<td><code>${h(u.sso)}</code></td><td>${h(u.page || "-")}</td><td>${u.viewing ? `<code>${h(u.viewing)}</code>` : "-"}</td><td>${u.idle ? "Idle" : "Active"}</td><td>${h(u.since)} WIB</td></tr>`).join("") ||
        '<tr><td colspan="6" class="m-grey">No SSO session detected.</td></tr>') + "</tbody></table>";
    const t = $("#mOnTitle"); if (t) t.textContent = `Online now (${online.length})`;
  }
  function openOnline() {
    let ov = $("#mOnOverlay");
    if (!ov) {
      ov = document.createElement("div"); ov.id = "mOnOverlay"; ov.className = "modal-overlay";
      ov.innerHTML = '<div class="modal m-on-modal"><div class="modal-head"><h3 id="mOnTitle">Online now</h3><button class="modal-close" type="button">&times;</button></div>' +
        '<div class="m-on-wrap" id="mOnBody"></div><div class="m-on-note">Online = PRISM open in a browser tab (heartbeat every 15 s). Idle = no mouse / keyboard for 3 minutes. Times in WIB.</div></div>';
      document.body.appendChild(ov);
      $(".modal-close", ov).addEventListener("click", () => { ov.hidden = true; });
      ov.addEventListener("mousedown", (e) => { if (e.target === ov) ov.hidden = true; });
    }
    ov.hidden = false; renderOnlineBody(); beat();
  }

  // =========================================================================
  // 11. RECORD HISTORY: Automation + Manual columns, detail, Method Log
  // =========================================================================
  const snapCache = {};
  const snapKey = (id) => `${histTab}|${id}`;
  function snapCells(s) {
    if (!s) return '<td class="m-h-c"><span class="m-grey">–</span></td><td class="m-h-c"><span class="m-grey">–</span></td>';
    const a = s.sim_status === "none" ? '<span class="m-hb idle">Not run</span>' : `<span class="m-hb ${s.sim_status === "match" ? "ok" : "ng"}">${s.sim_status === "match" ? "Match" : "Issues"}</span>`;
    const m = !s.manual_checked ? '<span class="m-hb idle">Not checked</span>' : `<span class="m-hb ${s.manual_result === "NG" ? "ng" : "ok"}" title="${h((s.manual_by || "") + " · " + (s.manual_at || "") + " WIB" + (s.manual_remark ? " · " + s.manual_remark : ""))}">${h(s.manual_result || "OK")}</span>`;
    return `<td class="m-h-c">${a}</td><td class="m-h-c">${m}</td>`;
  }
  async function afterHistoryTable() {
    const hr = $("#histHeadRow");
    if (hr && !$(".m-h-th", hr)) hr.insertAdjacentHTML("beforeend", '<th class="m-h-th">Automation</th><th class="m-h-th">Judgement</th>');
    const tbody = $("#historyTableBody"); if (!tbody) return;
    const empty = $("tr.empty-row td", tbody); if (empty) empty.colSpan = 9;
    const rows = $$("tr[data-recid]", tbody);
    const need = rows.map((tr) => tr.getAttribute("data-recid")).filter((id) => !(snapKey(id) in snapCache));
    if (need.length) {
      const r = await api("GET", `/api/methods/snapshots?stage=${histTab === "compose" ? "compose" : "crosscheck"}&ids=${need.join(",")}`);
      need.forEach((id) => { snapCache[snapKey(id)] = null; });
      ((r && r.rows) || []).forEach((s) => { snapCache[snapKey(s.record_id)] = s; });
    }
    $$("tr[data-recid]", tbody).forEach((tr) => {
      if ($(".m-h-c", tr)) return;
      tr.insertAdjacentHTML("beforeend", snapCells(snapCache[snapKey(tr.getAttribute("data-recid"))]));
    });
    injectMethodLogBtn();
  }
  function afterHistoryDetail(recId, tr) {
    const det = tr && tr.nextElementSibling;
    if (!det || !det.classList.contains("history-detail")) return;
    const td = det.cells[0]; if (td) td.colSpan = 9;
    const box = $(".detail-box", det); if (!box || $(".m-snap", box)) return;
    const s = snapCache[snapKey(recId)];
    const div = document.createElement("div"); div.className = "m-snap";
    div.innerHTML = s
      ? `<b>When this was recorded:</b> Automation <span class="m-hb ${s.sim_status === "match" ? "ok" : s.sim_status === "issue" ? "ng" : "idle"}">${s.sim_status === "none" ? "Not run" : s.sim_status === "match" ? "Match" : "Issues"}</span>${s.sim_counts ? " " + h(s.sim_counts) : ""}${s.sim_at ? " · run " + h(s.sim_at) + " WIB" : ""}` +
        ` &nbsp;|&nbsp; Judgement ${s.manual_checked ? `<span class="m-hb ${s.manual_result === "NG" ? "ng" : "ok"}">${h(s.manual_result || "OK")}</span> ${h(s.manual_by)} · ${h(s.manual_at)} WIB${s.manual_remark ? " · <i>" + h(s.manual_remark) + "</i>" : ""}` : '<span class="m-hb idle">Not checked</span>'}`
      : '<span class="m-grey">No Automation / Manual info was saved with this record (recorded before this feature).</span>';
    box.insertBefore(div, box.firstChild);
  }
  function injectMethodLogBtn() {
    if ($("#mMethodLogBtn")) return;
    const tab = $$(".hist-tab").pop(); if (!tab) return;
    const b = document.createElement("button");
    b.type = "button"; b.id = "mMethodLogBtn"; b.className = "m-mlog-btn"; b.innerHTML = "&#128340; Method Log";
    b.title = "Every Automation run and every Manual change";
    tab.parentNode.insertBefore(b, tab.nextSibling);
    b.addEventListener("click", openMethodLog);
  }
  async function openMethodLog() {
    let ov = $("#mLogOverlay");
    if (!ov) {
      ov = document.createElement("div"); ov.id = "mLogOverlay"; ov.className = "modal-overlay";
      ov.innerHTML = '<div class="modal m-mlog-modal"><div class="modal-head"><h3>Method Log</h3><button class="modal-close" type="button">&times;</button></div>' +
        '<div class="m-mlog-tools"><input type="text" id="mMlQ" placeholder="Search model, person, remark…"/><select id="mMlM"><option value="">All methods</option><option>Automation</option><option value="Manually">Judgement</option></select><span class="m-grey" id="mMlN"></span></div>' +
        '<div class="m-mlog-wrap" id="mMlBody"><div class="m-empty">Loading…</div></div></div>';
      document.body.appendChild(ov);
      $(".modal-close", ov).addEventListener("click", () => { ov.hidden = true; });
      ov.addEventListener("mousedown", (e) => { if (e.target === ov) ov.hidden = true; });
      $("#mMlQ").addEventListener("input", drawMl); $("#mMlM").addEventListener("change", drawMl);
    }
    ov.hidden = false;
    const r = await api("GET", "/api/methods/log?limit=1000");
    PM.mlog = (r && r.rows) || [];
    drawMl();
  }
  function drawMl() {
    const q = ($("#mMlQ").value || "").toLowerCase(), mm = $("#mMlM").value;
    const rows = (PM.mlog || []).filter((x) => (!mm || x.method === mm) && (!q || [x.model, x.by, x.detail, x.result, x.role].join(" ").toLowerCase().includes(q)));
    $("#mMlN").textContent = `${rows.length} entries`;
    const cls = (x) => /fail|NG/.test(x.result) ? "ng" : /Cleared/.test(x.result) ? "idle" : "ok";
    $("#mMlBody").innerHTML = rows.length ? `<table class="m-on-tbl"><thead><tr><th>Time (WIB)</th><th>Method</th><th>Model</th><th>Stage</th><th>Team</th><th>Result</th><th>By</th><th>Detail</th></tr></thead><tbody>` +
      rows.slice(0, 1000).map((x) => `<tr><td>${h(x.at)}</td><td>${h(x.method === "Manually" ? "Judgement" : x.method)}</td><td><code>${h(x.model)}</code></td><td>${h(x.stage === "both" ? "–" : x.stage)}</td><td>${h(ROLE_TITLE[x.role] || "–")}</td><td><span class="m-hb ${cls(x)}">${h(x.result)}</span></td><td>${h(x.by)}</td><td class="m-mlog-d">${h(x.detail)}</td></tr>`).join("") + "</tbody></table>"
      : '<div class="m-empty">Nothing yet.</div>';
  }

  // =========================================================================
  // 12. FEEDBACK like P-One
  // =========================================================================
  const FB_ST = { "Open": ["new", "New"], "In progress": ["in_progress", "In progress"], "Done": ["done", "Done"], "Rejected": ["closed", "Closed"] };
  const FB_C = { new: "#3b82f6", in_progress: "#f59e0b", done: "#22c55e", closed: "#9aa3b8" };
  const FB_IC = { Bug: "&#128027;", Idea: "&#10024;", Question: "&#10067;", Other: "&#128172;" };
  const st1 = (s) => (FB_ST[s] || ["new", s])[0];
  const stLabel = (s) => (FB_ST[s] || ["", s])[1];
  const stChip = (s) => `<span class="m-fst" style="--c:${FB_C[st1(s)] || "#9aa3b8"}">${h(stLabel(s))}</span>`;
  const img = (r) => r.has_image ? `<a class="m-fimg" href="${API_BASE}api/feedback/${r.id}/image" target="_blank" rel="noopener"><img src="${API_BASE}api/feedback/${r.id}/image" loading="lazy" alt=""></a>` : "";
  const avatar = (n) => `<span class="m-fav" style="background:${AV[(String(n).length) % AV.length]}">${h(initials(n))}</span>`;
  function fbCard(r, adminView) {
    const who = r.sender_name || r.sent_by;
    const reply = r.admin_reply ? `<div class="m-freply"><div class="m-freply-h">Reply from admin${r.reply_by ? " · " + h(r.reply_by) : ""}${r.reply_at ? " · " + h(r.reply_at) : ""}</div>${h(r.admin_reply)}</div>` : "";
    const head = `<div class="m-fhead">${avatar(who)}<div class="m-fwho"><b>${h(who)}</b><span>${h(r.sent_at)}${r.page ? " · " + h(r.page) : ""}${r.sender_team ? " · " + h(r.sender_team) : ""}</span></div>` +
      `<span class="m-fcat">${FB_IC[r.type] || ""} ${h(r.type)}</span>` +
      (adminView ? `<select class="m-fsel" data-fid="${r.id}" style="--c:${FB_C[st1(r.status)]}">${["new", "in_progress", "done", "closed"].map((k) => `<option value="${k}" ${st1(r.status) === k ? "selected" : ""}>${{ new: "New", in_progress: "In progress", done: "Done", closed: "Closed" }[k]}</option>`).join("")}</select>` : stChip(r.status)) + `</div>`;
    const title = r.title && r.title !== String(r.message || "").split(/\r?\r\n/)[0].slice(0, 80) ? `<div class="m-ftitle">${h(r.title)}</div>` : "";
    const actions = adminView
      ? `<div class="m-freply-form"><textarea data-frep="${r.id}" placeholder="Write a reply the sender will see…">${h(r.admin_reply || "")}</textarea><button type="button" class="btn-dark m-sm" data-fsend="${r.id}">Send</button><button type="button" class="m-fdel" data-fdel="${r.id}" title="Delete permanently">&#128465;</button></div>`
      : (r.status === "Open" ? `<div class="m-fact"><button type="button" class="m-link" data-fedit="${r.id}">Edit</button><button type="button" class="m-link m-danger-t" data-fdelme="${r.id}">Delete</button></div>` : "");
    return `<div class="m-fcard">${head}${title}<div class="m-fmsg">${h(r.message)}</div>${img(r)}${reply}${actions}</div>`;
  }
  function renderMine() {
    const box = $("#fbList"); if (!box) return;
    const f = ($("#fbFilter") || {}).value || "";
    const rows = (FB.rows || []).filter((r) => !f || r.status === f);
    box.innerHTML = rows.length ? `<div class="m-fmine">${rows.map((r) => fbCard(r, false)).join("")}</div>` : '<div class="m-empty">No feedback yet.</div>';
    $$("[data-fedit]", box).forEach((b) => b.addEventListener("click", () => fbEdit(b.getAttribute("data-fedit"))));
    $$("[data-fdelme]", box).forEach((b) => b.addEventListener("click", () => fbDelete(b.getAttribute("data-fdelme"))));
    api("POST", "/api/feedback/seen", {}).then(loadFbBadge);
  }
  PM.fbFilter = localStorage.getItem("pmFbFilter") || "open";
  async function renderAdminFb() {
    const view = $("#view-feedback"); if (!view) return;
    let root = $("#mFbAdmin");
    if (!root) {
      Array.from(view.children).forEach((c) => { c.classList.add("m-hide-old"); });
      root = document.createElement("div"); root.id = "mFbAdmin"; root.className = "m-fb-admin";
      view.appendChild(root);
    }
    root.innerHTML = '<div class="m-empty">Loading…</div>';
    const res = await api("GET", "/api/feedback?all=1");
    const all = (res && res.rows) || [];
    const counts = { open: all.filter((r) => r.status === "Open" || r.status === "In progress").length, all: all.length, done: all.filter((r) => r.status === "Done" || r.status === "Rejected").length };
    const rows = all.filter((r) => PM.fbFilter === "all" || (PM.fbFilter === "open" ? (r.status === "Open" || r.status === "In progress") : (r.status === "Done" || r.status === "Rejected")));
    const nNew = all.filter((r) => r.status === "Open").length;
    root.innerHTML = `<div class="m-fb-top"><div><h2>Feedback</h2><div class="m-grey">Ideas, bugs and questions from the team${nNew ? ` · <b class="m-fnew">${nNew} new</b>` : ""}</div></div>` +
      `<div class="m-fb-tools"><div class="m-seg2">${[["open", "Open"], ["all", "All"], ["done", "Done"]].map(([k, t]) => `<button type="button" class="${PM.fbFilter === k ? "on" : ""}" data-ff="${k}">${t} <span>${counts[k]}</span></button>`).join("")}</div>` +
      `<a class="btn-light" href="${API_BASE}api/feedback/export" target="_blank" rel="noopener">&#8615; Export CSV</a><button type="button" class="btn-light" id="mFbRefresh">&#8635;</button></div></div>` +
      (rows.length ? `<div class="m-fgrid">${rows.map((r) => fbCard(r, true)).join("")}</div>` : '<div class="panel m-empty">No feedback here.</div>');
    $$("[data-ff]", root).forEach((b) => b.addEventListener("click", () => { PM.fbFilter = b.getAttribute("data-ff"); localStorage.setItem("pmFbFilter", PM.fbFilter); renderAdminFb(); }));
    $("#mFbRefresh", root).addEventListener("click", renderAdminFb);
    $$(".m-fsel", root).forEach((s) => s.addEventListener("change", async () => {
      const r = await api("PUT", `/api/feedback/${s.getAttribute("data-fid")}/p1status`, { status: s.value });
      if (!r || r.ok !== true) { toast((r && r.error) || "Could not update status.", false); return; }
      toast("Status updated.", true); renderAdminFb(); loadFbBadge(); try { loadFeedbackCount(); } catch (_) {}
    }));
    $$("[data-fsend]", root).forEach((b) => b.addEventListener("click", async () => {
      const id = b.getAttribute("data-fsend");
      const txt = ($(`[data-frep="${id}"]`, root) || {}).value || "";
      const r = await api("PUT", `/api/feedback/${id}/reply`, { reply: txt, status: txt.trim() ? "done" : undefined });
      if (!r || r.ok !== true) { toast((r && r.error) || "Could not send.", false); return; }
      toast(txt.trim() ? "Reply sent and marked Done." : "Reply cleared.", true); renderAdminFb(); loadFbBadge(); try { loadFeedbackCount(); } catch (_) {}
    }));
    $$("[data-fdel]", root).forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("Delete this feedback permanently?")) return;
      const r = await api("DELETE", `/api/feedback/${b.getAttribute("data-fdel")}`);
      if (!r || r.ok !== true) { toast((r && r.error) || "Could not delete.", false); return; }
      renderAdminFb(); loadFbBadge();
    }));
  }
  async function loadFbBadge() {
    const btn = $("#chatBtn"); if (!btn) return;
    let b = $(".m-fbadge", btn);
    if (!b) { b = document.createElement("i"); b.className = "m-fbadge"; btn.style.position = "relative"; btn.appendChild(b); }
    const d = await api("GET", "/api/feedback/badge");
    const n = (d && d.count) || 0;
    b.textContent = n > 99 ? "99+" : String(n); b.hidden = !n;
    btn.title = n ? (d.admin ? `${n} new feedback` : `${n} new repl${n === 1 ? "y" : "ies"} to your feedback`) : "Send feedback";
  }
  function patchFeedbackForm() {
    const sel = $("#fbType");
    if (sel && ![...sel.options].some((o) => o.value === "Other")) { const o = document.createElement("option"); o.value = "Other"; o.textContent = "Other"; sel.appendChild(o); }
    const t = $("#fbTitle"); if (t && !t.__pm) { t.__pm = true; t.placeholder = "Title (optional)"; }
    const send = $("#fbSendBtn");
    if (send && !send.__pm) {
      send.__pm = true;
      send.addEventListener("click", () => {
        const ti = $("#fbTitle"), msg = $("#fbMsg");
        if (ti && msg && !ti.value.trim() && msg.value.trim()) ti.value = msg.value.trim().split(/\r?\r\n/)[0].slice(0, 80);
      }, true);
    }
    const ff = $("#fbFilter"); if (ff && !ff.__pm) { ff.__pm = true; ff.addEventListener("change", () => setTimeout(renderMine, 0)); }
  }

  // Excel (Model List export): two extra columns
  PM.exportFields = function (m) {
    const mt = m && m.method;
    const ctx = { _page: (function () { try { return currentTeam; } catch (_) { return ""; } })(), _stage: stage() };
    if (!mt) return ctx;
    const man = mt.manual || {};
    return { ...ctx,
      sim: (AUTO_WORD[mt.sim] || "") + (mt.sim === "issue" && mt.sim_counts ? ` (${issuesOf(mt.sim_counts)})` : "") + (mt.sim_outdated ? " · outdated" : ""),
      manual: man.checked ? `${man.result || "OK"} · ${man.by_name || ""} · ${man.at || ""} WIB${man.remark ? " · " + man.remark : ""}` : (man.partial ? "Partly checked" : "Not yet")
    };
  };

  // =========================================================================
  // 13. WIRING
  // =========================================================================
      // ===== v3.51: Box & Packing Excel export: PIC, Automation and Manually once per team =====
    // Only on the Box & Packing page (isBP). The original fields (sim, manual, ...) are kept, the server picks the new ones.
    (function () {
      const base = PM.exportFields;
      if (typeof base !== "function" || base.__bp) return;
      const simTxt = function (u) { return (AUTO_WORD[u.sim] || "") + (u.sim === "issue" && u.sim_counts ? " (" + issuesOf(u.sim_counts) + ")" : "") + (u.sim_outdated ? " \u00B7 outdated" : ""); };
      const manTxt = function (u) {
        const man = u.manual || {};
        return man.checked ? (man.result || "OK") + " \u00B7 " + (man.by_name || "") + " \u00B7 " + (man.at || "") + " WIB" + (man.remark ? " \u00B7 " + man.remark : "") : (man.partial ? "Partly checked" : "Not yet");
      };
      const wrapped = function (m) {
        const out = base.apply(this, arguments);
        let bp = false; try { bp = !!isBP(); } catch (_) {}
        if (!bp || !m) return out;
        out._bp = 1;
        ["BOX", "PACKING"].forEach(function (R) {
          const k = R.toLowerCase(), r = (m.roles && m.roles[R]) || null;
          if (!r || r.applicable === false) { out["pic_" + k] = "\u2013"; out["sim_" + k] = "\u2013"; out["manual_" + k] = "\u2013"; return; }   // the model has no parts for this team
          const u = r.method || null;
          out["pic_" + k] = r.pic || "";
          out["sim_" + k] = u ? simTxt(u) : "";
          out["manual_" + k] = u ? manTxt(u) : "";
        });
        return out;
      };
      wrapped.__bp = true;
      PM.exportFields = wrapped;
    })();
    // ===== end v3.51 =====

    function wrap(name, after, before) {
    const orig = window[name];
    if (typeof orig !== "function" || orig.__pm) return;
    const w = function () {
      const args = arguments;
      if (before) { try { before.apply(null, args); } catch (e) { console.error("[PM before]", name, e); } }
      const out = orig.apply(this, args);
      const run = () => { try { after && after.apply(null, args); } catch (e) { console.error("[PM]", name, e); } };
      if (out && typeof out.then === "function") return out.then((v2) => { run(); return v2; });
      run(); return out;
    };
    w.__pm = true;
    window[name] = w;
  }
  function replace(name, fn) {
    if (typeof window[name] !== "function" || window[name].__pm) return;
    const r = function () { return fn.apply(this, arguments); };
    r.__pm = true; window[name] = r;
  }
  wrap("buildModelTable", () => PM.decorateList());
  wrap("selectModel", (m) => PM.afterSelect(m));
  wrap("clearPartPanel", () => PM.clearPanel());
  wrap("renderDashboard", null, beforeDashboard);
  wrap("buildHistoryTable", () => { afterHistoryTable(); try { afHistBar(); } catch (e) { afWarn("history bar", e); } });
  wrap("toggleHistoryDetail", (id, tr) => afterHistoryDetail(id, tr));
  // v3.1: checking methods are rows of the existing Settings card, saved by its Save button.
  const IC_CHECK = '<svg class="svg-ic" viewBox="0 0 24 24"><path d="M4 12.5l4.5 4.5L20 6"/></svg>';
  const IC_PAR = '<svg class="svg-ic" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  PM.cfgLoaded = null;
  async function renderMethodRows() {
    const old = $("#mSetCard"); if (old) old.remove();
    const anchor = $("#npdmAdv"); if (!anchor) return;
    const r = await api("GET", "/api/methods/config");
    if (!r || r.ok !== true) return;
    PM.cfgLoaded = r.cfg;
    const dis = r.can_edit ? "" : "disabled";
    const minOf = (c) => (String(c.min) === "3" ? "all" : String(c.min));
    const row = (st, title) => {
      const c = r.cfg[st];
      return `<div class="win-row m-win"><span class="win-icon">${IC_CHECK}</span>` +
        `<div class="win-text"><div class="win-title">${title} complete when</div><div class="win-sub">Every ticked method must be done. A counted method that fails makes the model NG.</div></div>` +
        `<div class="win-control m-win-ctl">` + ["rule", "auto", "manual"].map((k) => `<label class="m-ck"><input type="checkbox" data-st="${st}" data-m="${k}" ${c.methods.includes(k) ? "checked" : ""} ${dis}/>${MNAME[k]}</label>`).join("") +
        `</div></div>`;
    };
    $$(".m-win").forEach((x) => x.remove());
    anchor.insertAdjacentHTML("beforebegin",
      row("compose", "Compose") + row("crosscheck", "Crosscheck") +
      `<div class="win-row m-win"><span class="win-icon">${IC_PAR}</span><div class="win-text"><div class="win-title">Automation runs</div><div class="win-sub">Models run in NPDM at the same time (shared by everyone, 1-20)</div></div>` +
      `<div class="win-control"><input type="number" id="mSetPar" min="1" max="20" value="${r.cfg.parallel}" ${dis}> <span class="set-unit">models</span></div></div>` + fontRowHtml());
    wireFontRow();
  }
  function readMethodRows() {
    if (!PM.cfgLoaded || !$("#mSetPar")) return null;
    const body = { parallel: Number($("#mSetPar").value) || 10 };
    ["compose", "crosscheck"].forEach((st) => {
      const methods = $$(`.m-win input[data-st="${st}"][data-m]`).filter((x) => x.checked).map((x) => x.getAttribute("data-m"));
      body[st] = { methods: methods.length ? methods : ["rule"], min: "all" };
    });
    return body;
  }
  function methodRowsChanged(b) {
    const c = PM.cfgLoaded;
    if (!b || !c) return false;
    if (b.parallel !== c.parallel) return true;
    return ["compose", "crosscheck"].some((st) => b[st].methods.join() !== c[st].methods.join());
  }
  function wrapSettingsSave() {
    const orig = window.saveGeneralSettings;
    if (typeof orig !== "function") return;
    if (!orig.__pm) {
      const w = async function () {
        const body = readMethodRows();
        let changed = false;
        if (methodRowsChanged(body)) {
          const res = await api("PUT", "/api/methods/config", body);
          if (!res || res.ok !== true) { toast((res && res.error) || "Could not save the checking methods.", false); return; }
          changed = true;
        }
        await orig.apply(this, arguments);
        if (changed) { toast("Settings saved.", true); try { clearViewCache(); } catch (_) {} renderMethodRows(); }
      };
      w.__pm = true;
      window.saveGeneralSettings = w;
    }
    const btn = $("#setSaveBtn"); if (btn) btn.onclick = window.saveGeneralSettings;
  }
  // v3.3: text size, 5 levels, per PIC, saved right away
  const FONT_LV = [["XS", 0.88], ["S", 0.94], ["M", 1], ["L", 1.08], ["XL", 1.16]];
  PM.font = (() => { const k = localStorage.getItem("pmFont"); return FONT_LV.some(([x]) => x === k) ? k : "M"; })();
  PM.applyFont = function (k) {
    const lv = FONT_LV.find(([x]) => x === k) || FONT_LV[2];
    PM.font = lv[0];
    document.documentElement.style.zoom = lv[1] === 1 ? "" : String(lv[1]);
    localStorage.setItem("pmFont", PM.font);
    $$("#mFont button").forEach((b) => b.classList.toggle("on", b.getAttribute("data-f") === PM.font));
  };
  PM.applyFont(PM.font);
  function fontRowHtml() {
    return `<div class="win-row m-win"><span class="win-icon m-aa">Aa</span><div class="win-text"><div class="win-title">Text size</div><div class="win-sub">Only for you, saved right away</div></div>` +
      `<div class="win-control"><div class="m-seg2" id="mFont">${FONT_LV.map(([k, v]) => `<button type="button" data-f="${k}" class="${PM.font === k ? "on" : ""}" title="${Math.round(v * 100)}%">${k}</button>`).join("")}</div></div></div>`;
  }
  function wireFontRow() {
    $$("#mFont button").forEach((b) => b.addEventListener("click", () => { PM.applyFont(b.getAttribute("data-f")); api("PUT", "/api/methods/pref/font", { value: PM.font }); }));
  }
  wrapSettingsSave();
  wrap("renderSettings", () => { wrapSettingsSave(); renderMethodRows(); renderAccessCard(); });

  // =========================================================================
  // v3.6: BCP-style date tree filter (Due Date, Recorded At) + Checks filter / sort
  // =========================================================================
  const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const BLANK_KEY = "__blank__";
  const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
  const dateKey = (s) => { const d = String(s || "").slice(0, 10); return isIso(d) ? d : BLANK_KEY; };
  function override(name, mk) {
    const orig = window[name];
    if (typeof orig !== "function" || orig.__pm36) return;
    const f = mk(orig);
    f.__pm36 = true;
    window[name] = f;
  }
  function buildDateTree(values) {
    const years = new Map();
    values.forEach((iso) => {
      const [y, m] = iso.split("-");
      if (!years.has(y)) years.set(y, new Map());
      const mm = years.get(y);
      if (!mm.has(m)) mm.set(m, []);
      mm.get(m).push(iso);
    });
    return [...years.keys()].sort().map((y) => ({
      year: y,
      months: [...years.get(y).keys()].sort().map((m) => ({ month: m, name: MONTH_NAMES[parseInt(m, 10) - 1] || m, days: years.get(y).get(m).sort() }))
    }));
  }
  // cfg: { values:[iso], hasBlank, selected:Set|null, onApply(Set|null) }  (null = no filter)
  function openDateTree(iconEl, cfg) {
    const pop = $("#colpop"); if (!pop) return;
    try { closeColPop(); } catch (_) {}
    pop.onclick = (e) => e.stopPropagation();
    pop.classList.add("wide");
    const values = [...new Set(cfg.values.filter(isIso))].sort();
    const hasBlank = !!cfg.hasBlank;
    const tree = buildDateTree(values);
    const leaf = values.concat(hasBlank ? [BLANK_KEY] : []);
    const selected = cfg.selected ? new Set([...cfg.selected].filter((k) => leaf.includes(k))) : new Set(leaf);
    let html = '<input type="text" id="mDtSearch" placeholder="Search date..."/>' +
      '<div class="m-dt-bulk"><button type="button" class="m-dt-mini" id="mDtExpand">Expand all</button><button type="button" class="m-dt-mini" id="mDtCollapse">Collapse all</button></div>' +
      '<div class="m-dt-wrap" id="mDtTree"><div class="m-dt-node m-dt-root"><input type="checkbox" id="mDtAll"/><label for="mDtAll">(Select All)</label></div>';
    tree.forEach((y) => {
      html += `<div class="m-dt-branch" data-year="${y.year}"><div class="m-dt-node"><button type="button" class="m-dt-tg" data-tg="y-${y.year}">+</button><input type="checkbox" class="m-dt-y" data-year="${y.year}"/><label>${y.year}</label></div>` +
        `<div class="m-dt-children" data-ych="${y.year}" style="display:none">`;
      y.months.forEach((m) => {
        html += `<div class="m-dt-branch" data-year="${y.year}" data-month="${m.month}"><div class="m-dt-node"><button type="button" class="m-dt-tg" data-tg="m-${y.year}-${m.month}">+</button><input type="checkbox" class="m-dt-m" data-year="${y.year}" data-month="${m.month}"/><label>${m.name}</label></div>` +
          `<div class="m-dt-children" data-mch="${y.year}-${m.month}" style="display:none">`;
        m.days.forEach((iso) => { html += `<div class="m-dt-node m-dt-day"><input type="checkbox" class="m-dt-d" data-iso="${iso}"/><label>${iso.split("-")[2]}</label></div>`; });
        html += "</div></div>";
      });
      html += "</div></div>";
    });
    if (hasBlank) html += '<div class="m-dt-node"><input type="checkbox" class="m-dt-b"/><label>(Blank)</label></div>';
    html += '</div><div class="foot"><button type="button" id="mDtClear">Clear</button><button type="button" class="apply" id="mDtApply">Apply</button></div>';
    pop.innerHTML = html;
    positionPop(pop, iconEl);
    const yKeys = (y) => { const n = tree.find((t) => t.year === y); return n ? n.months.flatMap((m) => m.days) : []; };
    const mKeys = (y, m) => { const n = tree.find((t) => t.year === y); const mm = n && n.months.find((x) => x.month === m); return mm ? mm.days : []; };
    function paint() {
      $$(".m-dt-d", pop).forEach((cb) => { cb.checked = selected.has(cb.dataset.iso); });
      $$(".m-dt-m", pop).forEach((cb) => { const k = mKeys(cb.dataset.year, cb.dataset.month), n = k.filter((x) => selected.has(x)).length; cb.checked = n === k.length && k.length > 0; cb.indeterminate = n > 0 && n < k.length; });
      $$(".m-dt-y", pop).forEach((cb) => { const k = yKeys(cb.dataset.year), n = k.filter((x) => selected.has(x)).length; cb.checked = n === k.length && k.length > 0; cb.indeterminate = n > 0 && n < k.length; });
      const b = $(".m-dt-b", pop); if (b) b.checked = selected.has(BLANK_KEY);
      const nAll = leaf.filter((k) => selected.has(k)).length, all = $("#mDtAll", pop);
      all.checked = nAll === leaf.length && leaf.length > 0; all.indeterminate = nAll > 0 && nAll < leaf.length;
    }
    paint();
    const open = (el, on) => { if (el) el.style.display = on ? "" : "none"; };
    const glyph = (btn, on) => { btn.innerHTML = on ? "&minus;" : "+"; };
    $$(".m-dt-tg", pop).forEach((btn) => btn.addEventListener("click", () => {
      const key = btn.dataset.tg;
      const target = key.startsWith("y-") ? pop.querySelector(`[data-ych="${key.slice(2)}"]`) : pop.querySelector(`[data-mch="${key.slice(2)}"]`);
      if (!target) return;
      const on = target.style.display === "none"; open(target, on); glyph(btn, on);
    }));
    $("#mDtExpand", pop).addEventListener("click", () => { $$(".m-dt-children", pop).forEach((c) => open(c, true)); $$(".m-dt-tg", pop).forEach((b) => glyph(b, true)); });
    $("#mDtCollapse", pop).addEventListener("click", () => { $$(".m-dt-children", pop).forEach((c) => open(c, false)); $$(".m-dt-tg", pop).forEach((b) => glyph(b, false)); });
    $("#mDtSearch", pop).addEventListener("input", (e) => {
      const term = e.target.value.trim().toLowerCase();
      $$(".m-dt-day", pop).forEach((row) => { const iso = row.querySelector(".m-dt-d").dataset.iso.toLowerCase(); row.style.display = !term || iso.includes(term) ? "" : "none"; });
      $$(".m-dt-branch[data-month]", pop).forEach((b) => { b.style.display = !term || [...b.querySelectorAll(".m-dt-day")].some((r) => r.style.display !== "none") ? "" : "none"; });
      $$(".m-dt-branch[data-year]:not([data-month])", pop).forEach((b) => { b.style.display = !term || [...b.querySelectorAll(".m-dt-day")].some((r) => r.style.display !== "none") ? "" : "none"; });
      $$(".m-dt-children", pop).forEach((c) => open(c, !!term)); $$(".m-dt-tg", pop).forEach((b) => glyph(b, !!term));
    });
    const set = (keys, on) => keys.forEach((k) => (on ? selected.add(k) : selected.delete(k)));
    $$(".m-dt-d", pop).forEach((cb) => cb.addEventListener("change", () => { set([cb.dataset.iso], cb.checked); paint(); }));
    $$(".m-dt-m", pop).forEach((cb) => cb.addEventListener("change", () => { set(mKeys(cb.dataset.year, cb.dataset.month), cb.checked); paint(); }));
    $$(".m-dt-y", pop).forEach((cb) => cb.addEventListener("change", () => { set(yKeys(cb.dataset.year), cb.checked); paint(); }));
    const bl = $(".m-dt-b", pop); if (bl) bl.addEventListener("change", () => { set([BLANK_KEY], bl.checked); paint(); });
    $("#mDtAll", pop).addEventListener("change", (e) => { set(leaf, e.target.checked); paint(); });
    $("#mDtClear", pop).addEventListener("click", (e) => { e.stopPropagation(); closeColPop(); cfg.onApply(null); });
    $("#mDtApply", pop).addEventListener("click", (e) => {
      e.stopPropagation();
      const n = leaf.filter((k) => selected.has(k)).length;
      closeColPop();
      cfg.onApply(n === leaf.length || n === 0 ? null : new Set(selected));   // everything (or nothing) ticked = no filter
    });
  }

  // ---- Due Date (Model List) ----
  override("openColPop", (orig) => function (iconEl, col) {
    if (col === "due") {
      openDateTree(iconEl, {
        values: MODELS.map((m) => m.due_date), hasBlank: MODELS.some((m) => !isIso(m.due_date)), selected: filters.mdue || null,
        onApply: (set) => { if (set) filters.mdue = set; else delete filters.mdue; currentPage = 1; buildModelTable(); }
      });
      return;
    }
    return orig.apply(this, arguments);
  });
  const passesDue = (m) => !filters.mdue || filters.mdue.has(dateKey(m.due_date));

  // ---- Recorded At (Record History) ----
  PM.histSel = null;
  override("openHistFilter", (orig) => function (iconEl, col) {
    if (col === "recorded_at") {
      const vals = HISTORY.map((r) => String(r.recorded_at || "").slice(0, 10));
      openDateTree(iconEl, { values: vals, hasBlank: vals.some((x) => !isIso(x)), selected: PM.histSel || null,
        onApply: (set) => { PM.histSel = set; hCurrentPage = 1; buildHistoryTable(); } });
      return;
    }
    return orig.apply(this, arguments);
  });
  override("histRowPasses", (orig) => function (r) {
    if (!orig.apply(this, arguments)) return false;
    return !PM.histSel || PM.histSel.has(dateKey(r.recorded_at));
  });
  override("histColActive", (orig) => function (col) { return (col === "recorded_at" && !!PM.histSel) || orig.apply(this, arguments); });
  override("clearHistFilters", (orig) => function () { PM.histSel = null; return orig.apply(this, arguments); });
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest(".hist-tab")) PM.histSel = null; }, true);   // switching Compose / Crosscheck resets it, like the other filters

  // ---- Checks: filter + sort ----
  const SVG_FUNNEL = '<svg class="svg-ic" viewBox="0 0 24 24"><path d="M3 5h18l-7 8v6l-4-2v-4z"/></svg>';
  function chkState(m) {
    const u = unitOf(m), man = (u && u.manual) || {};
    return {
      rule: !u ? "none" : u.rule === "ok" ? "ok" : u.rule === "ng" ? "ng" : "none",
      auto: !u ? "none" : u.sim === "match" ? "match" : u.sim === "issue" ? "issue" : u.sim === "na" ? "na" : "none",
      outdated: !!(u && u.sim_outdated),
      man: man.checked ? (man.result === "NG" ? "ng" : "ok") : "none",
      full: !!(u && u.complete)
    };
  }
  function passesChecks(m) {
    const f = filters.mchk;
    if (!f) return true;
    const s = chkState(m);
    if (f.rule && f.rule.length && !f.rule.includes(s.rule)) return false;
    if (f.auto && f.auto.length && !(f.auto.includes(s.auto) || (f.auto.includes("outdated") && s.outdated))) return false;
    if (f.man && f.man.length && !f.man.includes(s.man)) return false;
    if (f.full && f.full.length && !f.full.includes(s.full ? "yes" : "no")) return false;
    return true;
  }
  const doneN = (m) => { const u = unitOf(m); return (u && u.done_n) || 0; };
  const failN = (m) => { const u = unitOf(m); if (!u) return 0; const man = u.manual || {}; return (u.rule === "ng" ? 1 : 0) + (u.sim === "issue" ? 1 : 0) + (man.checked && man.result === "NG" ? 1 : 0); };
  const issuesN = (m) => { const u = unitOf(m); return u && u.sim === "issue" ? issuesOf(u.sim_counts) : 0; };
  function sortChecks(rows) {
    const k = filters.msort;
    if (!k) return rows;
    const a = rows.slice();
    if (k === "most") a.sort((x, y) => doneN(y) - doneN(x) || failN(x) - failN(y));
    else if (k === "least") a.sort((x, y) => doneN(x) - doneN(y) || failN(y) - failN(x));
    else if (k === "issues") a.sort((x, y) => failN(y) - failN(x) || issuesN(y) - issuesN(x));
    return a;
  }
  override("visibleRows", (orig) => function () {
    return sortChecks(orig.apply(this, arguments).filter((m) => passesDue(m) && passesChecks(m) && passesQuickWeek(m) && passesBulk(m)));
  });
  const CHK_GROUPS = [
    ["rule", "Self Check", [["ok", "Recorded OK"], ["ng", "Recorded NG"], ["none", "Not recorded"]]],
    ["auto", "Automation", [["match", "Match"], ["issue", "Issues"], ["none", "Not run"], ["na", "Not required"], ["outdated", "Outdated"]]],
    ["man", "Judgement", [["ok", "OK"], ["ng", "NG"], ["none", "Not yet"]]],
    ["full", "Complete", [["yes", "Yes"], ["no", "No"]]]
  ];
  const CHK_SORT = [["", "No sort"], ["most", "Most done first"], ["least", "Least done first"], ["issues", "Issues first"]];
  function openChecksPop(iconEl) {
    const pop = $("#colpop"); if (!pop) return;
    try { closeColPop(); } catch (_) {}
    pop.onclick = (e) => e.stopPropagation();
    pop.classList.add("wide");
    const f = filters.mchk || {}, sk = filters.msort || "";
    pop.innerHTML = '<div class="m-ck-sec"><div class="m-ck-h">Sort</div><div class="m-ck-opts">' +
      CHK_SORT.map(([v2, t]) => `<label class="opt"><input type="radio" name="mChkSort" value="${v2}" ${sk === v2 ? "checked" : ""}/> ${t}</label>`).join("") + "</div></div>" +
      CHK_GROUPS.map(([k, t, opts]) => `<div class="m-ck-sec"><div class="m-ck-h">${t}</div><div class="m-ck-opts">` +
        opts.map(([v2, lab]) => `<label class="opt"><input type="checkbox" data-g="${k}" value="${v2}" ${(f[k] || []).includes(v2) ? "checked" : ""}/> ${lab}</label>`).join("") + "</div></div>").join("") +
      '<div class="hint">Different groups = AND, inside one group = OR. Nothing ticked in a group = no limit.</div>' +
      '<div class="foot"><button type="button" id="mChkClear">Clear</button><button type="button" class="apply" id="mChkApply">Apply</button></div>';
    positionPop(pop, iconEl);
    const done = () => { closeColPop(); currentPage = 1; buildModelTable(); };
    $("#mChkApply", pop).addEventListener("click", (e) => {
      e.stopPropagation();
      const next = {};
      CHK_GROUPS.forEach(([k]) => { const v2 = $$(`input[data-g="${k}"]`, pop).filter((x) => x.checked).map((x) => x.value); if (v2.length) next[k] = v2; });
      if (Object.keys(next).length) filters.mchk = next; else delete filters.mchk;
      const s = ($('input[name="mChkSort"]:checked', pop) || {}).value || "";
      if (s) filters.msort = s; else delete filters.msort;
      done();
    });
    $("#mChkClear", pop).addEventListener("click", (e) => { e.stopPropagation(); delete filters.mchk; delete filters.msort; done(); });
  }
  function paintFilterIcons() {
    const d = $('.model-table .th-ic[data-fic="due"]'); if (d) d.classList.toggle("active", !!filters.mdue);
    const c = $(".m-th-ic"); if (c) c.classList.toggle("active", !!(filters.mchk || filters.msort));
  }
  function ensureChecksIcon() {
    const th = $("#view-crosscheck .model-table th.m-th .th-in");
    if (th && !$(".m-th-ic", th)) {
      const s = document.createElement("span");
      s.className = "m-th-ic"; s.title = "Filter / sort Checks"; s.innerHTML = SVG_FUNNEL;
      th.appendChild(s);
      s.addEventListener("click", (e) => { e.stopPropagation(); openChecksPop(s); });
    }
    paintFilterIcons();
  }
  const _decorate = PM.decorateList;
  PM.decorateList = function () { const r = _decorate.apply(this, arguments); ensureChecksIcon(); try { afModelBar(); } catch (e) { afWarn("model bar", e); } try { cpDecorate(); } catch (e) { afWarn("copy button", e); } return r; };
  override("refreshFilterIcons", (orig) => function () { const r = orig.apply(this, arguments); paintFilterIcons(); return r; });
  // "Clear All Filters" (and every other reset) also clears the new filters
  override("resetFilterState", (orig) => function () {
    const r = orig.apply(this, arguments);
    delete filters.mdue; delete filters.mchk; delete filters.msort; PM.quickWeek = false; bmClear();
    return r;
  });
  // =========================================================================
  // v3.10: Manual OK = green rows (rows the auto-check failed keep a yellow warning)
  //        + "active filters" chip bar (Model List, Rule tables, Record History)
  // =========================================================================
  const AF_CHK = { rule: "Self Check", auto: "Automation", man: "Judgement", full: "Complete" };
  const AF_VAL = { ok: "OK", ng: "NG", none: "Not yet", match: "Match", issue: "Issues", na: "Not required", outdated: "Outdated", yes: "Yes", no: "No" };
  const AF_SORT = { most: "Most done first", least: "Least done first", issues: "Issues first" };
  const afShow = (x) => (x === BLANK_KEY ? "(blank)" : String(x));
  const afBrief = (vals) => { const a = Array.from(vals).map(afShow); return a.length <= 2 ? a.join(", ") : a.slice(0, 2).join(", ") + " +" + (a.length - 2); };
  function afWarn(where, e) { try { console.error("[PM af] " + where, e); } catch (_) {} }

  // v3.13: part-row colours (green / yellow / red) are pure CSS in methods.css, driven by each row's own result.

  // ---- Active-filter chip bar ----
  // items: [{ label, text, act(), edit? }]   edit = no "x": the chip opens that column's own filter
  function afPaint(id, before, items, clearAll) {
    let el = document.getElementById(id);
    if (!items.length) { if (el) el.hidden = true; return; }
    if (!before || !before.parentNode) return;
    if (!el) {
      el = document.createElement("div"); el.id = id; el.className = "m-af"; el.setAttribute("role", "status");
      el.addEventListener("click", (e) => {
        const chip = e.target.closest(".m-af-chip"), all = e.target.closest(".m-af-clear");
        if (chip) {
          const it = (el.__items || [])[Number(chip.getAttribute("data-i"))];
          if (it) { if (it.edit) e.stopPropagation(); try { it.act(); } catch (err) { afWarn("chip", err); } }   // stopPropagation: the column popup opens from a click, the page's "click outside" must not close it again
        } else if (all && el.__clearAll) { try { el.__clearAll(); } catch (err) { afWarn("clear all", err); } }
      });
    }
    if (el.nextElementSibling !== before) before.parentNode.insertBefore(el, before);
    el.hidden = false; el.__items = items; el.__clearAll = clearAll;
    el.innerHTML = '<span class="m-af-t">Filters</span>' +
      items.map((it, i) => '<button type="button" class="m-af-chip' + (it.edit ? " edit" : "") + '" data-i="' + i + '" title="' + h(it.edit ? "Click to change this filter" : "Click to remove this filter") + '">' +
        "<b>" + h(it.label) + "</b>" + (it.text ? "<span>" + h(it.text) + "</span>" : "") + (it.edit ? "" : '<i class="m-af-x" aria-hidden="true">&times;</i>') + "</button>").join("") +
      '<button type="button" class="m-af-clear">Clear all</button>';
  }
  // Model List (Compose + Crosscheck)
  function afModelItems() {
    const f = filters, out = [];
    if (!f) return out;
    if (f.suffix) out.push({ label: "Search", text: String(f.suffix), clear: () => { f.suffix = ""; const s = $("#listSearch"); if (s) s.value = ""; } });
    [["buyer", "Buyer"], ["pic", "PIC"], ["status", "Status"]].forEach((p) => { if (f[p[0]] && f[p[0]].size) out.push({ label: p[1], text: afBrief(f[p[0]]), clear: () => { f[p[0]] = new Set(); } }); });
    if (f.mdue && f.mdue.size) out.push({ label: "Due Date", text: afBrief(f.mdue), clear: () => { delete f.mdue; } });
    if (f.mchk && Object.keys(f.mchk).length) out.push({ label: "Checks", text: Object.keys(f.mchk).map((k) => (AF_CHK[k] || k) + ": " + f.mchk[k].map((v) => AF_VAL[v] || v).join("/")).join(" \u00B7 "), clear: () => { delete f.mchk; } });
    if (f.msort) out.push({ label: "Checks sort", text: AF_SORT[f.msort] || f.msort, clear: () => { delete f.msort; } });
    return out;
  }
  function afRebuildModels() { currentPage = 1; buildModelTable(); }
  function afModelBar() {
    const panel = $("#view-crosscheck .panel-left"), scroll = panel && $(".model-scroll", panel);
    if (!scroll) return;
    const raw = afModelItems();
    afPaint("mAfModel", scroll, raw.map((it) => ({ label: it.label, text: it.text, act: () => { it.clear(); afRebuildModels(); } })), () => { raw.forEach((it) => it.clear()); afRebuildModels(); });
  }
  // Rule tables (Master Role / Master Group / Rules / Supply Type)
  function afRuleBar(key) {
    const id = RT_TABLE_ID[key], table = id && document.getElementById(id), st = rtState[key];
    if (!table || !st) return;
    const host = table.closest(".rule-scroll") || table;
    const lab = (c) => { const f = RT_COLS[key].find((x) => x[0] === c); return f ? f[1] : c; };
    const cols = Object.keys(st.filters || {}).filter((c) => st.filters[c] && st.filters[c].size);
    const rebuild = () => RT_REBUILD[key]();
    afPaint("mAfRule_" + key, host, cols.map((c) => ({ label: lab(c), text: afBrief(st.filters[c]), act: () => { delete st.filters[c]; rebuild(); } })), () => { cols.forEach((c) => { delete st.filters[c]; }); rebuild(); });
  }
  // Record History: its filter state lives in script.js, so the chips are read from the highlighted header icons.
  // Clicking a chip opens that column's own filter.
  function afHistBar() {
    const table = $("#view-history .model-table"); if (!table) return;
    const host = table.closest(".model-scroll") || table, items = [];
    $$("thead th", table).forEach((th) => {
      const ic = th.querySelector(".th-ic.active, .hn-fic.active, .pm-th-ic.active, .rt-fic.active"); if (!ic) return;
      const name = (th.textContent || "").replace(/[\u25B2\u25BC\u25BE]/g, "").replace(/\s+/g, " ").trim();
      items.push({ label: name || "Column", text: "", edit: true, act: () => ic.click() });
    });
    afPaint("mAfHist", host, items, () => { clearHistFilters(); hCurrentPage = 1; buildHistoryTable(); });
  }
  wrap("rtRenderHead", (key) => afRuleBar(key));
  // =========================================================================
  // v3.14: Overall Result banner follows Settings (DISPLAY ONLY, Record saves what it always saved)
  //   not recorded yet : a counted method not done -> Pending | all done and one failed -> NG | all done, none failed -> OK
  //   already recorded : "Recorded Result: OK/NG" = the saved result (no recalculation from today's working data)
  // =========================================================================
  const OV_NG_SVG = '<svg class="kpi-svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2l-5.6 5.6M9.2 9.2l5.6 5.6"/></svg>';
  const OV_PEND_SVG = '<svg class="kpi-svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
  const OV_MISS = { rule: "Self Check not recorded", auto: "Automation not run", manual: "Judgement not saved" };
  function ovWarn(where, e) { try { console.error("[PM ov] " + where, e); } catch (_) {} }
  // What the banner should say. null = leave the original banner alone.
  function ovWant(m, bp, role, u) {
    if (!m) return null;
    let recorded = false, saved = "";
    if (bp) { const r = m.roles && m.roles[role]; recorded = !!(r && r.recorded); saved = r && r.result; }
    else { recorded = !!m.recorded; saved = m.recorded_result; }
    if (recorded) {
      saved = String(saved || "").toUpperCase();
      if (saved === "OK" || saved === "NG") return { k: saved === "OK" ? "ok" : "ng", text: "Recorded Result: " + saved, why: "", tip: "" };
      return null;                       // recorded, but the saved result is not known here: keep the original banner
    }
    if (!u || typeof u.complete !== "boolean") return null;
    if (!u.complete) {
      const done = { rule: !!(u.rule && u.rule !== "pending"), auto: !!(u.sim && u.sim !== "none"), manual: !!(u.manual && u.manual.checked) };
      const miss = (u.counted || []).filter((k) => !done[k]).map((k) => OV_MISS[k]).filter(Boolean);
      return { k: "pending", text: "Overall Result: Pending", why: miss.slice(0, 2).join(", "), tip: miss.length ? "Still needed: " + miss.join(", ") : "" };
    }
    return u.fail ? { k: "ng", text: "Overall Result: NG", why: "", tip: "" } : { k: "ok", text: "Overall Result: OK", why: "", tip: "" };
  }
  function ovNorm(html) { const d = document.createElement("div"); d.innerHTML = html; return d.innerHTML; }
  function ovApply() {
    const banner = $("#overallBanner"), bt = $("#overallText");
    if (!banner || !bt || !bt.textContent) return;              // no model selected: script.js left the banner empty
    const m = (typeof selectedModel !== "undefined") ? selectedModel : null;
    if (!m) return;
    let bp = false, role = "";
    try { bp = !!isBP(); role = bp ? partsRole() : ""; } catch (_) {}
    let w = null;
    try { w = ovWant(m, bp, role, unitOf(m)); } catch (e) { ovWarn("want", e); }
    if (!w) return;
    // every write below is guarded by a comparison, so running this twice changes nothing the second time
    const cls = "overall-banner " + w.k;
    if (banner.className !== cls) banner.className = cls;
    const ic = $(".banner-icon", banner);
    const icon = w.k === "ok" ? "&#10003;" : (w.k === "ng" ? OV_NG_SVG : OV_PEND_SVG);
    if (ic && ovNorm(icon) !== ic.innerHTML) ic.innerHTML = icon;
    const txt = w.text + (w.why ? " \u00B7 " + w.why : "");
    if (bt.textContent !== txt) bt.innerHTML = h(w.text) + (w.why ? '<span class="ov-why"> \u00B7 ' + h(w.why) + "</span>" : "");
    if ((banner.getAttribute("title") || "") !== w.tip) { if (w.tip) banner.setAttribute("title", w.tip); else banner.removeAttribute("title"); }
  }
  // script.js redraws the banner whenever a model's parts are drawn, and the pills / judgement bar change when a method
  // changes. Watch them and re-apply (ovApply is idempotent, so this is cheap).
  const ovSeen = new WeakSet();
  function ovWatch(el, opts) { if (!el || ovSeen.has(el)) return; ovSeen.add(el); new MutationObserver(() => { try { ovApply(); } catch (e) { ovWarn("apply", e); } }).observe(el, opts); }
  function ovInit() {
    ovWatch($("#overallBanner"), { attributes: true, attributeFilter: ["class"], childList: true, subtree: true, characterData: true });
    ovWatch($("#partTableBody"), { childList: true });
    ovWatch($("#mChips"), { childList: true });
    ovWatch($("#mManual"), { childList: true });
    ovApply();
  }
  (function () {
    const a = PM.afterSelect;
    PM.afterSelect = function () { const r = a.apply(this, arguments); try { ovInit(); } catch (e) { ovWarn("afterSelect", e); } return r; };
  })();
  // =========================================================================
    // v3.26: SETTINGS -> "Access" card (admin only) + Rule page guard
    //   Ticked PIC List teams may open the Rule page. Admin is always allowed. Everyone else is refused by the server too.
    // =========================================================================
// v3.70: Access popup. Settings shows one compact row; the permission matrix opens in a popup (new column: Automation > Run).
      const APM = { cols: ["rule_view", "rule_edit", "automation_run", "val_view", "val_run", "sync_view", "sync_edit", "feedback", "pic"], state: {}, r: null, dirty: false, focus: null };
      const APM_NAME = { rule_view: "Rule view", rule_edit: "Rule edit", automation_run: "Run Automation", val_view: "Validation view", val_run: "Run Validation", sync_view: "Sync view", sync_edit: "Sync edit", feedback: "Feedback view and edit", pic: "PIC & Region edit" };
      const APM_GS = { rule_view: 1, automation_run: 1, val_view: 1, sync_view: 1, feedback: 1, pic: 1 };   // first column of a group: draws a divider
      const APM_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7.5 12.5l3 3 6-6.5"/></svg>';
      const APM_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M8.6 8.6l6.8 6.8M15.4 8.6l-6.8 6.8"/></svg>';
      async function renderAccessCard() {
        const view = $("#view-settings"); if (!view) return;
        let el = $("#mAccessCard");
        if (!admin()) { if (el) el.remove(); const o = $("#mPmOverlay"); if (o) o.remove(); return; }
        if (!el) { el = document.createElement("div"); el.id = "mAccessCard"; view.appendChild(el); }
        if (el.__apm) return;                                   // built once: the Settings layout moves this row around
        el.__apm = true;
        el.className = "win-row m-pm-entry";
        el.innerHTML = '<span class="win-icon"><svg class="svg-ic" viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></span>' +
          '<div class="win-text"><div class="win-title">Team permissions</div><div class="win-sub">Choose what each team can do: Rule, Automation, Validation, Sync, Feedback and PIC &amp; Region. Admins always have everything.</div></div>' +
          '<div class="win-control"><button type="button" class="btn-dark m-sm" id="mPmOpen">Manage permissions</button></div>';
        $("#mPmOpen", el).addEventListener("click", apmOpen);
      }
      function apmEnsure() {
        let ov = $("#mPmOverlay"); if (ov) return ov;
        ov = document.createElement("div"); ov.id = "mPmOverlay"; ov.className = "modal-overlay"; ov.hidden = true;
        ov.innerHTML = '<div class="modal m-pm-modal" role="dialog" aria-modal="true" aria-labelledby="mPmTitle">' +
          '<div class="modal-head"><h3 id="mPmTitle">Team permissions</h3><button class="modal-close" type="button" aria-label="Close">&times;</button></div>' +
          '<div class="m-pm-body" id="mPmBody"></div>' +
          '<div class="modal-foot m-pm-foot2"><span class="m-grey m-pm-dirty" hidden>Unsaved changes</span>' +
          '<button type="button" class="btn-light" id="mPmReset" disabled>Discard changes</button>' +
          '<button type="button" class="btn-dark" id="mPmSave" disabled>Save permissions</button></div></div>';
        document.body.appendChild(ov);
        const ask = function () { apmClose(false); };
        $(".modal-close", ov).addEventListener("click", ask);
        ov.addEventListener("mousedown", function (e) { if (e.target === ov) ask(); });
        document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !ov.hidden) ask(); });
        $("#mPmSave", ov).addEventListener("click", apmSave);
        $("#mPmReset", ov).addEventListener("click", function () { apmLoad(); });
        return ov;
      }
      function apmClose(force) {
        const ov = $("#mPmOverlay"); if (!ov || ov.hidden) return;
        if (!force && APM.dirty && !confirm("Close without saving your permission changes?")) return;
        ov.hidden = true; APM.dirty = false;
      }
      async function apmOpen() {
        const ov = apmEnsure(); ov.hidden = false; APM.dirty = false;
        await apmLoad();
        const c = $(".modal-close", ov); if (c) c.focus();
      }
      async function apmLoad() {
        const body = $("#mPmBody"); if (!body) return;
        body.innerHTML = '<div class="m-empty">Loading\u2026</div>';
        const r = await api("GET", "/api/settings/perm");
        if (!r || r.ok !== true) { APM.r = null; body.innerHTML = '<div class="m-empty">Could not load the permissions.</div>'; apmFoot(); return; }
        APM.r = r; APM.state = {};
        (r.groups || []).forEach(function (g) {
          const row = (r.matrix || {})[g.team] || {};
          APM.state[g.team] = {}; APM.cols.forEach(function (c) { APM.state[g.team][c] = !!row[c]; });
        });
        APM.dirty = false; APM.focus = null; apmPaint();
      }
      function apmFoot() {
        const ov = $("#mPmOverlay"); if (!ov) return;
        $("#mPmSave", ov).disabled = !APM.dirty || !APM.r;
        $("#mPmReset", ov).disabled = !APM.dirty;
        $(".m-pm-dirty", ov).hidden = !APM.dirty;
      }
      function apmCell(team, col, locked, on) {
        const label = team + " - " + APM_NAME[col] + ": " + (on ? "allowed" : "not allowed");
        const gs = APM_GS[col] ? ' class="gs"' : "";
        if (locked) return "<td" + gs + '><span class="m-pm-b ' + (on ? "on" : "off") + ' locked" title="' + h(label) + '">' + (on ? APM_ON : APM_OFF) + "</span></td>";
        return "<td" + gs + '><button type="button" class="m-pm-b ' + (on ? "on" : "off") + '" data-g="' + h(team) + '" data-c="' + col + '" aria-pressed="' + (on ? "true" : "false") +
          '" aria-label="' + h(label) + '" title="' + h(label) + '">' + (on ? APM_ON : APM_OFF) + "</button></td>";
      }
      function apmFlip(team, col) {
        const row = APM.state[team]; if (!row) return;
        const v = !row[col]; row[col] = v;
        if (v && col === "rule_edit") row.rule_view = true;            // Edit includes View
        if (v && col === "sync_edit") row.sync_view = true;
          if (v && col === "val_run") row.val_view = true;              // Run includes View
          if (!v && col === "val_view") row.val_run = false;
        if (!v && col === "rule_view") row.rule_edit = false;
        if (!v && col === "sync_view") row.sync_edit = false;
        APM.dirty = true; APM.focus = { g: team, c: col }; apmPaint();
      }
      function apmPaint() {
        const r = APM.r, body = $("#mPmBody"); if (!r || !body) return;
        const working = r.working || [];
        const rows = (r.groups || []).map(function (g) {
          const n = g.n || 0, sub = n + (n === 1 ? " person" : " people") + (working.indexOf(g.team) >= 0 ? " \u00B7 working team" : "");
          return '<tr><th scope="row" class="m-pm-g"><b>' + h(g.team) + '</b><span class="m-grey">' + h(sub) + "</span></th>" +
            APM.cols.map(function (c) { return apmCell(g.team, c, false, !!APM.state[g.team][c]); }).join("") + "</tr>";
        }).join("");
        const adminRow = '<tr class="m-pm-lock"><th scope="row" class="m-pm-g"><b>Admin</b><span class="m-grey">always allowed</span></th>' + APM.cols.map(function (c) { return apmCell("Admin", c, true, true); }).join("") + "</tr>";
        const otherRow = '<tr class="m-pm-lock"><th scope="row" class="m-pm-g"><b>Everyone else</b><span class="m-grey">guests and people who are not in the PIC List</span></th>' + APM.cols.map(function (c) { return apmCell("Everyone else", c, true, false); }).join("") + "</tr>";
        const meta = r.meta && r.meta.updated_by ? "Last changed by " + h(r.meta.updated_by) + " at " + h(r.meta.updated_at) + " WIB" : (r.saved ? "" : "Not saved yet: showing today's behaviour");
        body.innerHTML =
          '<div class="m-pm-top"><div class="m-set-note">Tick what each PIC List team may do. <b>Admins</b> always have everything. <b>Edit</b> includes View. A person in two teams gets the most permissive result. The server enforces this, not only the menu.</div>' +
          (meta ? '<span class="m-grey m-pm-meta">' + meta + "</span>" : "") + "</div>" +
          (r.open ? '<div class="m-ac-warn">PRISM_OPEN_ACCESS=1 is set on this server, so Rule checks are switched OFF (testing mode).</div>' : "") +
          '<div class="m-pm-wrap"><table class="m-pm"><thead>' +
            '<tr><th rowspan="2" class="m-pm-g"></th><th colspan="2" class="gs">Rule</th><th class="gs">Automation</th><th colspan="2" class="gs">Validation</th><th colspan="2" class="gs">Sync</th><th class="gs">Feedback</th><th class="gs">PIC &amp; Region</th></tr>' +
            '<tr><th class="gs">View</th><th>Edit</th><th class="gs" title="Can start Run Automation on any model. Does not allow editing rules.">Run</th><th class="gs" title="Sees Validation: Dashboard, the Validation tab and dot, COUNT BY &gt; Validation. Others see Coming soon.">View</th><th title="Can run the Validation step and Pull BOM + rules. Run includes View.">Run</th><th class="gs">View</th><th>Edit</th><th class="gs">View &amp; Edit</th><th class="gs" title="Everyone in the PIC List can always open PIC &amp; Region read-only. The tick adds editing.">Edit</th></tr>' +
          "</thead><tbody>" + adminRow + rows + otherRow + "</tbody></table></div>" +
          '<ul class="m-pm-notes">' +
            "<li><b>Automation &rsaquo; Run</b>: can start Run Automation for any model (Model List and the Automation tab). It does not allow editing Automation rules: that is Rule &rsaquo; Edit. Pull BOM stays with Label / Manual / Box / Packing.</li>" +
            "<li><b>PIC &amp; Region</b>: everyone in the PIC List can always open it to look. The tick lets the team change the mappings.</li>" +
            "<li><b>Validation</b>: View shows every Validation result (others see Coming soon). Run lets the team start the Validation step of Run and Pull BOM + rules. Run includes View. Automatic jobs in Sync stay admin-only.</li><li>Settings, the PIC List roster and Model Master stay admin-only.</li>" +
          "</ul>";
        $$("button[data-g]", body).forEach(function (b) { b.addEventListener("click", function () { apmFlip(b.getAttribute("data-g"), b.getAttribute("data-c")); }); });
        if (APM.focus) { const f = $$("button[data-g]", body).filter(function (x) { return x.getAttribute("data-g") === APM.focus.g && x.getAttribute("data-c") === APM.focus.c; })[0]; if (f) f.focus(); }
        apmFoot();
      }
      async function apmSave() {
        const ov = $("#mPmOverlay"); const sv = ov && $("#mPmSave", ov);
        if (!APM.dirty || (sv && sv.disabled)) return;
        if (sv) sv.disabled = true;
        const res = await api("PUT", "/api/settings/perm", { matrix: APM.state });
        if (!res || res.ok !== true) { toast((res && res.error) || "Could not save.", false); apmFoot(); return; }
        toast("Permissions saved. People see the change after they reload PRISM.", true);
        apmClose(true);
      }
      // The Rule page cannot be opened (not even by a saved link) unless the server said yes (body.rule-ok, set in initAccess).
    (function () {
      const orig = window.showView;
      if (typeof orig !== "function" || orig.__pmRule) return;
      const w = function (name) {
        if (name === "rule" && !document.body.classList.contains("rule-ok")) {
          try { toast("The Rule page is not available for your account.", false); } catch (_) {}
          return orig.call(this, "dashboard");
        }
        return orig.apply(this, arguments);
      };
      w.__pmRule = true;
      window.showView = w;
    })();
    wrap("openSync", () => renderAutoSync());
  wrap("fbRenderList", () => renderMine());
  replace("loadAdminFeedback", () => renderAdminFb());

    // =========================================================================
  // v3.40: Model List copy button + Automation pane: expand, resizable columns, full text on hover
  // =========================================================================
  // --- Model List: a small copy button appears on the hovered row and copies the full model suffix ---
  const CP_ICON = '<svg class="m-cp-i" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>' +
                  '<svg class="m-cp-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
  function cpCopy(text) {
    if (window.PM_copy) return window.PM_copy(text);   /* PM_copy: clipboard -> textarea -> manual box */
      // v3.88: copy falls back. 1) the modern clipboard (https / localhost). 2) If it is missing OR REFUSES (a page shown inside a proxy / frame without the
      // clipboard permission, the page not focused ...) the old way: a hidden text box that is selected and copied. Before, the old way was used only when
      // the modern one was missing, so a browser that has it but refuses it ended in "Could not copy".
      function legacy() {
        return new Promise(function (resolve, reject) {
          var ta = null, keep = document.activeElement;
          try {
            ta = document.createElement("textarea");
            ta.value = text; ta.setAttribute("readonly", ""); ta.setAttribute("aria-hidden", "true");
            ta.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none";
            document.body.appendChild(ta);
            try { ta.focus({ preventScroll: true }); } catch (_) { ta.focus(); }
            ta.select(); try { ta.setSelectionRange(0, ta.value.length); } catch (_) {}
            if (document.execCommand("copy")) resolve(); else reject(new Error("copy blocked"));
          } catch (e) { reject(e); }
          finally {
            if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
            try { if (keep && keep !== document.body && keep.focus) keep.focus({ preventScroll: true }); } catch (_) {}
          }
        });
      }
      if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
        var p;
        try { p = navigator.clipboard.writeText(text); } catch (e) { return legacy(); }
        return Promise.resolve(p).catch(function () { return legacy(); });
      }
      return legacy();
    }
  function cpDecorate() {
    $$("#modelTableBody tr[data-suffix]").forEach(function (tr) {
      const first = tr.cells[0];
      if (!first || $(".m-cp", first)) return;
      const b = document.createElement("button");
      b.type = "button"; b.className = "m-cp"; b.title = "Copy model suffix"; b.setAttribute("aria-label", "Copy model suffix");
      b.innerHTML = CP_ICON;
      b.addEventListener("click", function (e) {
        e.stopPropagation(); e.preventDefault();                              // do not select the row / tick the box
        const txt = tr.getAttribute("data-suffix") || "";
        cpCopy(txt).then(function () {
          b.classList.add("done"); setTimeout(function () { b.classList.remove("done"); }, 1200);
          toast("Copied " + txt, true);
        }, function () { toast("Could not copy. Select the text and press Ctrl+C.", false); });
      });
      first.appendChild(b);
    });
  }
  // --- Automation pane: column widths shared by BOTH sides (so they stay aligned), kept in this browser ---
  const COLW_DEFAULT = [0.26, 0.11, 0.10, 0.20, 0.33];
  const COLW_MIN = 0.07;
  PM.colw = (function () {
    try {
      const a = JSON.parse(localStorage.getItem("pmColW") || "null");
      if (Array.isArray(a) && a.length === 5 && a.every(function (n) { return typeof n === "number" && n >= COLW_MIN / 2 && n <= 0.8; })) {
        const s = a.reduce(function (x, y) { return x + y; }, 0);
        return a.map(function (n) { return n / s; });
      }
    } catch (_) {}
    return COLW_DEFAULT.slice();
  })();
  function colwSave() { try { localStorage.setItem("pmColW", JSON.stringify(PM.colw.map(function (n) { return Math.round(n * 10000) / 10000; }))); } catch (_) {} }
  // --- expand / collapse ---
  const IC_EXPAND = '<svg class="m-xi" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  const IC_COLLAPSE = '<svg class="m-xi" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';
  function cpTipsReset(box) {                                                  // widths changed: hover texts are worked out again on the next hover
    $$("[data-cp-tip]", box).forEach(function (td) { td.removeAttribute("title"); td.removeAttribute("data-cp-tip"); });
  }
  function simFullSet(box, on) {
    if (box.classList.contains("m-full") !== !!on) cpTipsReset(box);
    box.classList.toggle("m-full", !!on);
    const b = $("#mSimExpand", box);
    if (!b) return;
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.innerHTML = on ? IC_COLLAPSE + " Collapse" : IC_EXPAND;
    b.title = on ? "Back to the normal size (Esc)" : "Expand: use the whole screen (Esc closes)";
  }
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    const bx = $("#mSimBox.m-full");
    if (bx) simFullSet(bx, false);
  });
  // --- resize handles on the header cells (Part No | Loc | Qty | Supply | Description, each side) ---
  function colResizeInit(box) {
    $$(".m-pair", box).forEach(function (table) {
      const rows = table.querySelectorAll("thead tr");
      const hr = rows[1];                                                      // the row with the column names
      if (!hr) return;
      Array.prototype.forEach.call(hr.children, function (th, i) {
        const j = i % 5;
        if (j > 3 || $(".m-cres", th)) return;                                 // the last column has no right neighbour
        const g = document.createElement("span");
        g.className = "m-cres"; g.setAttribute("data-j", String(j)); g.title = "Drag to resize · double-click = reset widths";
        th.appendChild(g);
      });
    });
  }
  function simEnhance(box) {
    if (!$(".m-pair", box)) { simFullSet(box, false); return; }               // nothing to compare yet (no Automation)
    const acts = $(".m-sim-actions", box);
    if (acts && !$("#mSimExpand", acts)) {
      const b = document.createElement("button");
      b.type = "button"; b.id = "mSimExpand"; b.className = "btn-light m-sm m-icon-btn";
      const up = $("#mSimUp", acts);
      if (up) up.insertAdjacentElement("afterend", b); else acts.appendChild(b);
      b.addEventListener("click", function () { simFullSet(box, !box.classList.contains("m-full")); });
    }
    simFullSet(box, box.classList.contains("m-full"));
    colResizeInit(box);
    if (box.__cpEnh) return;                                                   // the listeners below are added once per box
    box.__cpEnh = true;
    box.addEventListener("mousedown", function (e) {
      const g = e.target.closest && e.target.closest(".m-cres");
      if (!g) return;
      e.preventDefault(); e.stopPropagation();
      const j = Number(g.getAttribute("data-j")), th = g.parentNode, table = g.closest("table");
      const left = Array.prototype.indexOf.call(th.parentNode.children, th) < 5;
      const tr = table.getBoundingClientRect(), thr = th.getBoundingClientRect();
      const sidePx = tr.width * (left ? PM.split : 100 - PM.split - 1) / 100;
      if (!(sidePx > 60)) return;
      const grab = thr.right - e.clientX, w0 = PM.colw.slice();
      document.body.classList.add("m-resizing");
      const move = function (ev) {
        const d = (ev.clientX + grab - thr.left) / sidePx - w0[j];            // wanted width of this column, minus today's
        const w = w0.slice();
        if (d < 0) {                                                           // narrower: the space goes to the next column
          const dd = Math.max(d, COLW_MIN - w0[j]);
          w[j] = w0[j] + dd; w[j + 1] = w0[j + 1] - dd;
        } else {                                                               // wider: take it from the columns on the right, one after another
          let need = d;
          for (let k = j + 1; k < 5 && need > 0; k++) { const take = Math.min(need, w0[k] - COLW_MIN); if (take > 0) { w[k] = w0[k] - take; need -= take; } }
          w[j] = w0[j] + (d - need);
        }
        PM.colw = w; applySplit(box);
      };
      const up = function () {
        document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up);
        document.body.classList.remove("m-resizing"); colwSave(); cpTipsReset(box);
      };
      document.addEventListener("mousemove", move); document.addEventListener("mouseup", up);
    });
    box.addEventListener("dblclick", function (e) {
      if (!(e.target.closest && e.target.closest(".m-cres"))) return;
      PM.colw = COLW_DEFAULT.slice(); applySplit(box); colwSave(); cpTipsReset(box);
    });
    // A cell that is cut off shows its full text (and the row's issue note) when you hover it
    box.addEventListener("mouseover", function (e) {
      const td = e.target.closest && e.target.closest(".m-pair td");
      if (!td || td.classList.contains("m-mid") || td.classList.contains("m-void")) return;
      const cut = td.scrollWidth > td.clientWidth + 1, mine = td.hasAttribute("data-cp-tip");
      if (cut && (mine || !td.title)) {
        const note = td.parentNode.getAttribute("title");
        td.title = td.textContent.trim() + (note ? "\r\n\r\n" + note : "");
        td.setAttribute("data-cp-tip", "1");
      } else if (!cut && mine) { td.removeAttribute("title"); td.removeAttribute("data-cp-tip"); }
    });
  }
  // ===== end v3.40 =====


      // ===== v3.47: Settings page as category cards (coloured headers). The rows are MOVED, never rebuilt, so every id, value and handler stays. =====
    const ST_ICONS = {
      access: '<rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
      deadlines: '<rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M3 9h18M8 2.5v4M16 2.5v4"/>',
      completion: '<path d="M4 12.5l4.5 4.5L20 6"/>',
      sync: '<path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
      display: '<path d="M4 6h16M4 12h16M4 18h10"/>'
    };
    const ST_CLOSEST = function (v, sel) { const e = v.querySelector(sel); return e ? e.closest(".win-row") : null; };
    const ST_CARDS = [
      { id: "access", cls: "", title: "Access & Permissions", sub: "Who can do what", items: [
        function (v) { return ST_CLOSEST(v, "#setLockToggle"); },
        function (v) { return ST_CLOSEST(v, "#setUnassigned"); },
        function (v) { return v.querySelector("#mAccessCard"); } ] },
      { id: "sync", cls: "", title: "Sync & Automation", sub: "How data comes in from NPDM", items: [
        function (v) { return ST_CLOSEST(v, "#setSyncBefore"); },
        function (v) { return ST_CLOSEST(v, "#setErpBefore"); },
        function (v) { return ST_CLOSEST(v, "#setErpKeep"); },
        function (v) { return ST_CLOSEST(v, ".win-row.m-win #mSetPar"); },
        function (v) { return v.querySelector("#npdmAdv"); } ] },
      { id: "display", cls: "", title: "Model List & Display", sub: "What you see", items: [
        function (v) { return ST_CLOSEST(v, "#setShowBoxes"); },
        function (v) { return ST_CLOSEST(v, "#setLiveRefresh"); },
        function (v) { return ST_CLOSEST(v, ".win-row.m-win #mFont"); } ] },
      { id: "deadlines", cls: "", title: "Deadlines", sub: "When a model is marked Delayed", items: [
        function (v) { return ST_CLOSEST(v, "#setCrossDue"); },
        function (v) { return ST_CLOSEST(v, "#setComposeDue"); } ] },
      { id: "completion", cls: "", title: "Completion Rules", sub: "A counted method that fails makes the model NG", items: [
        function (v) { return ST_CLOSEST(v, '.win-row.m-win input[data-st="compose"]'); },
        function (v) { return ST_CLOSEST(v, '.win-row.m-win input[data-st="crosscheck"]'); } ] }
    ];
    function stCard(grid, c) {
      let el = document.getElementById("stc-" + c.id);
      if (el) return el;
      el = document.createElement("section");
      el.id = "stc-" + c.id; el.className = "st-card st-" + c.id + " " + c.cls;
      el.innerHTML = '<header class="st-head"><span class="st-ic"><svg viewBox="0 0 24 24" aria-hidden="true">' + ST_ICONS[c.id] + '</svg></span>' +
        '<span class="st-ht"><b>' + c.title.replace(/&/g, "&amp;") + '</b><span>' + c.sub + '</span></span></header><div class="st-body"></div>';
      grid.appendChild(el);
      return el;
    }
        // v3.48: find the Danger zone wherever the page drew it (also when it sits inside another card) and keep it last, full width.
    function stFindDanger(view, grid) {
      const known = grid.querySelector(".st-danger");
      if (known) return known;
      const tw = document.createTreeWalker(view, NodeFilter.SHOW_TEXT);
      let n, head = null;
      while ((n = tw.nextNode())) { if (/danger zone/i.test(n.nodeValue || "")) { head = n.parentElement; break; } }
      if (!head) return null;
      let el = head;                                   // climb to the smallest box that holds both delete actions
      while (el && el !== view && !(/delete records/i.test(el.textContent || "") && /delete model list/i.test(el.textContent || ""))) el = el.parentElement;
      if (!el || el === view || el === grid || el.classList.contains("st-card") || el.classList.contains("st-body")) return null;
      if (el.querySelector("#setCrossDue, #setLockToggle, #mFont")) return null;   // climbed too far: never move normal settings
      el.classList.add("st-danger");
      return el;
    }
    function stPlace() {
      const view = document.getElementById("view-settings");
      if (!view) return;
      let grid = document.getElementById("stGrid");
      if (!grid) { grid = document.createElement("div"); grid.id = "stGrid"; grid.className = "st-grid"; view.insertBefore(grid, view.firstChild); }
      ST_CARDS.forEach(function (c) {
        const card = stCard(grid, c), body = card.querySelector(".st-body");
        const want = c.items.map(function (f) { return f(view); }).filter(Boolean);
        want.forEach(function (el, i) { if (body.children[i] !== el) body.insertBefore(el, body.children[i] || null); });
        card.hidden = !body.children.length;
      });
      // the Danger zone (admin only) is drawn by another part of the page: find it, tint it, and keep it last and full width
      const dz = stFindDanger(view, grid);   // v3.48
      if (dz && grid.lastElementChild !== dz) grid.appendChild(dz);
      Array.prototype.forEach.call(view.querySelectorAll(":scope > .win-card"), function (w) { w.hidden = !w.querySelector(".win-row, details"); });
    }
    function stInit() {
      const view = document.getElementById("view-settings");
      if (!view || view.__stOn) return;
      view.__stOn = true;
      let queued = false;
      const run = function () { queued = false; try { stPlace(); } catch (e) { console.error("[PM] settings layout", e); } };
      new MutationObserver(function () { if (!queued) { queued = true; requestAnimationFrame(run); } }).observe(view, { childList: true, subtree: true });
      run();
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", stInit); else stInit();
    // ===== end v3.47 =====

        // ===== v3.54: Model List column filters (Buyer / Crosschecker / Status) list only what the OTHER filters leave =====
    // Works whoever builds the list: it looks at the dropdown after it is drawn and removes values that no listed model has.
    // The column's own filter is left out (so you can still change it) and ticked values always stay.
    (function () {
      const COLS = ["buyer", "pic", "status"];
      function tokens(m, col) {
        const out = [];
        const add = function (v) { const s = String(v == null ? "" : v).trim(); if (s) out.push(s); };
        if (col === "buyer") add(m.buyer_suffix || "-");
        else if (col === "status") add(m.status || "-");
        else {
          const p = String(m.pic == null ? "" : m.pic).trim();
          if (!p) add("(unassigned)");
          else { add(p); p.split(/\s*,\s*/).forEach(add); }
          if (Array.isArray(m.pics)) m.pics.forEach(function (x) { if (x && x.name) add(x.name); });
        }
        return out;
      }
      function allowedFor(col) {
        if (typeof filters === "undefined" || !filters || !(filters[col] instanceof Set)) return null;
        if (typeof visibleRows !== "function") return null;
        const own = filters[col];
        let rows = null;
        filters[col] = new Set();                                    // everything EXCEPT this column's own filter
        try { rows = visibleRows(); } catch (e) { console.error("[filters] cascade", e); rows = null; }
        finally { filters[col] = own; }
        if (!Array.isArray(rows)) return null;
        const set = new Set();
        rows.forEach(function (m) { tokens(m, col).forEach(function (t) { set.add(t); }); });
        return set;
      }
      function prune(pop) {
        const view = document.getElementById("view-crosscheck");
        if (!view || view.hidden || view.offsetParent === null) return;      // only the Model List (not Record History, the Dashboard ...)
        const s = pop.querySelector("#cpSearch");
        const mm = s && /^search\s+(buyer|pic|status)\b/i.exec(s.getAttribute("placeholder") || "");
        if (!mm) return;
        const col = mm[1].toLowerCase();
        if (COLS.indexOf(col) < 0) return;
        const list = pop.querySelector("#cpList");
        if (!list) return;
        const allowed = allowedFor(col);
        if (!allowed) return;                                                // could not work it out: leave the list as it is
        let kept = 0;
        Array.prototype.slice.call(list.querySelectorAll(".opt")).forEach(function (opt) {
          const inp = opt.querySelector("input");
          const v = inp ? String(inp.value) : String(opt.textContent || "").trim();
          if ((inp && inp.checked) || allowed.has(v)) kept++; else opt.remove();
        });
        if (!kept && !list.querySelector(".hint")) { const h = document.createElement("div"); h.className = "hint"; h.textContent = "No values"; list.appendChild(h); }
      }
      function init() {
        const pop = document.getElementById("colpop");
        if (!pop) return false;
        if (pop.__cx) return true;
        pop.__cx = true;
        let busy = false;
        const obs = new MutationObserver(function () {
          if (busy) return;
          busy = true;
          try { prune(pop); } catch (e) { console.error("[filters] cascade", e); }
          finally { try { obs.takeRecords(); } catch (_) {} busy = false; }
        });
        obs.observe(pop, { childList: true, subtree: true });
        return true;
      }
      if (!init()) {
        document.addEventListener("DOMContentLoaded", init);
        let n = 0; const iv = setInterval(function () { if (init() || ++n > 40) clearInterval(iv); }, 500);
      }
    })();
    // ===== end v3.54 =====

        // ===== v3.55: Rule page > "Export to Excel" on the four rule tables =====
    // Exports every rule the table lists right now: the search box, the column sort / filters and "Show inactive" are respected,
    // and all pages are included (not just the page on screen). Same rows as the table, same column order.
    (function () {
      const by = function (r) { return r.edited_by || r.added_by || ""; };
      const at = function (r) { return r.edited_at || r.added_at || ""; };
      const stat = function (r) { return r.active === false ? "Inactive" : "Active"; };
      const T = [
        { id: "part", title: "Part Number Rules", tag: "ruleCountTag", body: "ruleTableBody", search: "ruleSearch",
          inactive: function () { return rShowInactive; }, rows: function () { return ruleVisibleRows(); },
          cols: [["Role", "role"], ["Group Name", "group_name"], ["Part No", "part_no"], ["Parent Part No", "parent_part_no"], ["Qty", "qty"], ["Part Desc/Spec", "part_desc"], ["Part Desc Exc", "part_desc_exception"], ["Region", "region"], ["Inch", "inch"], ["Inch Exc", "inch_exception"], ["Model", "model_name"], ["Model Exc", "model_name_exception"], ["Suffix", "suffix"], ["Suffix Exc", "suffix_exception"], ["Remark", "remark"], ["Effective From", "effective_from"]] },
        { id: "role", title: "Role Rules", tag: "mrCountTag", body: "mrBody", search: "mrSearch",
          inactive: function () { return mrShowInactive; }, rows: function () { return masterVisible(MASTER_ROLE, "mrSearch", MROLE_COLS.concat(["added_by", "edited_by"]), mrShowInactive, "mr"); },
          cols: [["Role", "role"], ["Part No", "part_no"], ["Part Desc", "part_desc"], ["Part Desc Exc", "part_desc_exception"], ["Parent", "parent_part_no"], ["Parent Desc", "parent_desc"], ["Level", "level"], ["Model", "model_name"], ["Model Exc", "model_name_exception"], ["Suffix", "suffix"], ["Suffix Exc", "suffix_exception"], ["Remark", "remark"]] },
        { id: "group", title: "Group Name Rules", tag: "mgCountTag", body: "mgBody", search: "mgSearch",
          inactive: function () { return mgShowInactive; }, rows: function () { return masterVisible(MASTER_GROUP, "mgSearch", MGROUP_COLS.concat(["added_by", "edited_by"]), mgShowInactive, "mg"); },
          cols: [["Role", "role"], ["Group Name", "group_name"], ["Part No", "part_no"], ["Part Desc", "part_desc"], ["Part Desc Exc", "part_desc_exception"], ["Parent", "parent_part_no"], ["Parent Desc", "parent_desc"], ["Level", "level"], ["Model", "model_name"], ["Model Exc", "model_name_exception"], ["Suffix", "suffix"], ["Suffix Exc", "suffix_exception"], ["Shared Key", "shared_key"], ["Remark", "remark"]] },
        { id: "supply", title: "Supply Type Rules", tag: "sfCountTag", body: "sfBody", search: "sfSearch",
          inactive: function () { return sfShowInactive; }, rows: function () { return supplyVisibleRows(); },
          cols: [["Role", "role"], ["Group Name", "group_name"], ["Part No", "part_no"], ["Part No Exc", "part_no_exception"], ["Parent Part No", "parent_part_no"], ["Level", "level"], ["Description", "part_desc"], ["Desc Exc", "part_desc_exception"], ["Parent Desc", "parent_desc"], ["Specification", "specification"], ["Model", "model_name"], ["Model Exc", "model_name_exception"], ["Suffix", "suffix"], ["Suffix Exc", "suffix_exception"], ["Result (UIT)", "result_uit"], ["Result (SUPPLY)", "result_supply"], ["Remark", "remark"]] }
      ];
      function rxPrepare(t) {
        const list = t.rows();
        if (!Array.isArray(list)) throw new Error("rows");
        const headers = t.cols.map(function (c) { return c[0]; }).concat(["Edited By", "Edited At", "Status"]);
        const rows = list.map(function (r) {
          return t.cols.map(function (c) { const v = r[c[1]]; return v == null ? "" : String(v); }).concat([String(by(r)), String(at(r)), stat(r)]);
        });
        const term = String(((document.getElementById(t.search) || {}).value) || "").trim();
        const note = [term ? 'search "' + term + '"' : "", t.inactive() ? "including inactive" : "active only"].filter(Boolean).join(", ");
        return { title: t.title, note: note, headers: headers, rows: rows };
      }
      async function rxExport(t, btn) {
        if (btn.disabled) return;
        let body;
        try { body = rxPrepare(t); } catch (e) { console.error("[rule export]", e); toast("The table could not be read, so nothing was exported.", false); return; }
        if (!body.rows.length) { toast("Nothing to export: no rules are listed.", false); return; }
        const label = btn.innerHTML;
        btn.disabled = true; btn.textContent = "Exporting\u2026";
        try {
          const base = (typeof API_BASE === "string") ? API_BASE : "/";
          const res = await fetch(base + "api/export/rules", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
          if (!res.ok) {
            let msg = ""; try { msg = ((await res.json()) || {}).error || ""; } catch (_) {}
            toast(msg || (res.status === 413 ? "Too many rules for one export. Narrow the list first." : "The export failed (" + res.status + ")."), false);
            return;
          }
          const blob = await res.blob();
          const m = /filename="?([^";]+)"?/i.exec(res.headers.get("Content-Disposition") || "");
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob); a.download = m ? m[1] : "PRISM_Rules.xlsx";
          document.body.appendChild(a); a.click();
          setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (_) {} }, 1500);
          toast("Exported " + body.rows.length + (body.rows.length === 1 ? " rule." : " rules."), true);
        } catch (e) { console.error("[rule export]", e); toast("The export failed. Check your connection and try again.", false); }
        finally { btn.disabled = false; btn.innerHTML = label; }
      }
      function rxInstall() {
        T.forEach(function (t) {
          const tag = document.getElementById(t.tag), body = document.getElementById(t.body);
          if (!tag || !body) return;
          const card = (function () { let e = tag.parentNode; while (e && e !== document.body && !e.contains(body)) e = e.parentNode; return e; })();
          if (!card || card.querySelector('[data-rx="' + t.id + '"]')) return;
          const btn = document.createElement("button");
          btn.type = "button"; btn.className = "btn-light m-sm m-rx"; btn.setAttribute("data-rx", t.id);
          btn.innerHTML = "&#8615; Export to Excel"; btn.title = "Export the " + t.title.toLowerCase() + " listed here to Excel (all pages, with the search and filters applied)";
          btn.addEventListener("click", function () { rxExport(t, btn); });
          const clear = Array.prototype.slice.call(card.querySelectorAll("button")).filter(function (x) { return /clear\s+sort/i.test(x.textContent || ""); })[0];
          if (clear && clear.parentNode) clear.parentNode.insertBefore(btn, clear);
          else { const hd = (tag.closest && tag.closest("h1,h2,h3,h4,h5")) || tag.parentNode; if (hd && hd.parentNode) hd.parentNode.insertBefore(btn, hd.nextSibling); }
        });
      }
      PM.rxInstall = rxInstall;
      document.addEventListener("click", function (e) { if (e.target && e.target.closest && e.target.closest(".rule-tab, .master-subtab")) setTimeout(rxInstall, 0); });
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", rxInstall); else rxInstall();
      let n = 0; const iv = setInterval(function () { rxInstall(); if (++n > 20) clearInterval(iv); }, 500);
    })();
    // ===== end v3.55 =====

    const boot = () => {
    injectListUi(); ensurePanelUi(); ensureLog(); renderLog(null, []);
    PM.applyLayout(); loadLayout();
    mountOnline(); patchFeedbackForm(); loadFbBadge(); setInterval(loadFbBadge, 60000);
    PM.pollJob(false);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) PM.pollJob(false); });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
