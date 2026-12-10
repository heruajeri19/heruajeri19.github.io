/* MPS Approval System — frontend (vanilla JS, hash router, dynamic sidebar) */
"use strict";

let ME = null;
let COUNTS = { urgent: 0, pending: 0, done: 0, final_approval: 0 };
let DEPTS = [];
let TEAMS = [];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
window.escHtml = esc; // exposed so editor.js (Template list) can reuse the same escaping
const fdate = (d) => (d ? String(d).slice(0, 10) : "—");
const fdt = (d) => (d ? String(d).replace("T", " ").slice(0, 16) : "—");

// Ticket display prefix (renamed from MPS- to MPSRC-; numbers were kept).
const CODE_PREFIX = "MPSRC-";
// PATCH 2026-10-08 — the approval round is now called "Approval Rev" (Apprv Rev-1, -2, …) so it no longer
// clashes with the Drawing Rev (Documents → Rev). Change the wording in this one place if needed.
const apprvRev = (n) => `Apprv Rev-${Number(n) || 0}`;
window.onDashPicChange = (v) => { location.hash = "#/dashboard" + (v ? "?pic=" + encodeURIComponent(v) : ""); }; // PATCH 2026-10-08

function safeUrl(u) { const s = String(u || "").trim(); return /^https?:\/\//i.test(s) ? s : ""; }
function linkOr(text, url, cls) {
  const t = esc(text || "—"); const u = safeUrl(url);
  return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer" class="${cls || ""}">${t} ↗</a>` : t;
}

/**
 * Point 10: shareable ticket links use the ticket code (e.g. #/mps/mpsrc-1)
 * instead of the raw numeric id. The backend accepts BOTH forms, so old
 * numeric links keep working — this only changes what NEW links look like.
 */
function mpsHash(row) {
  const code = row && row.ticket_code ? String(row.ticket_code).toLowerCase() : "";
  return "#/mps/" + (code || (row && (row.id ?? row.mps_id)));
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" }, credentials: "same-origin",
    ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch (_) {}
  if (!res.ok || data.ok === false) throw new Error(data.message || data.error || `HTTP ${res.status}`);
  return data;
}
window.api = api; // exposed so editor.js (Template button) can call the same helper

function toast(msg, isErr) {
  const el = document.createElement("div");
  el.className = "toast" + (isErr ? " err" : "");
  el.textContent = msg;
  $("#toastHost").appendChild(el);
  setTimeout(() => el.remove(), 4600);
}

function modal(title, bodyHtml, onMount, wide) {
  const host = $("#modalHost");
  host.innerHTML = `<div class="modal-bg"><div class="modal${wide ? " wide" : ""}">
      <h3>${esc(title)}</h3><div id="modalBody">${bodyHtml}</div></div></div>`;
  // PATCH 2026-10-08: close only on a real click on the backdrop (mouse pressed AND released there).
  // Selecting text in the editor and releasing the mouse outside the popup used to close it.
  const bg = host.querySelector(".modal-bg");
  let downOnBg = false;
  bg.addEventListener("mousedown", (e) => { downOnBg = e.target === bg; });
  bg.addEventListener("click", (e) => { if (downOnBg && e.target === bg) closeModal(); downOnBg = false; });
  if (onMount) onMount(host);
}
window.modal = modal; // exposed so editor.js (colour picker / template manager) can reuse it
const closeModal = () => { $("#modalHost").innerHTML = ""; if (window.closeRteColorPop) window.closeRteColorPop(); }; // PATCH 2026-10-08
window.closeModal = closeModal;

function openRichModal(title, html) {
  modal(title, `<div class="rich-view">${html || '<span class="muted">No content.</span>'}</div>
    <div class="flex" style="margin-top:14px"><button class="btn" onclick="closeModal()">Close</button></div>`, null, true);
}
window.openRichModal = openRichModal;

document.addEventListener("click", (e) => {
  const img = e.target.closest(".rich-view img, .rte-area img");
  if (!img || e.target.closest(".annotate-btn")) return;
  const box = document.createElement("div");
  box.className = "lightbox-bg";
  box.innerHTML = `<img src="${img.src}">`;
  box.onclick = () => box.remove();
  document.body.appendChild(box);
});

const has = (r) => ME && ME.appRoles && ME.appRoles.includes(r);
const isPic = () => has("ADMIN") || has("MANUAL_PIC");
const canAddFaq = () => has("ENGINEER") || has("ADMIN");

function initTheme() {
  const t = localStorage.getItem("mps_theme") || "light";
  document.documentElement.setAttribute("data-theme", t);
  $("#themeBtn").textContent = t === "dark" ? "Light" : "Dark";
  $("#themeBtn").onclick = () => {
    const n = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", n);
    localStorage.setItem("mps_theme", n);
    $("#themeBtn").textContent = n === "dark" ? "Light" : "Dark";
  };
}

function buildSidebar() {
  const cur = location.hash.replace("#/", "").split(/[/?]/)[0] || "dashboard";
  const items = [];
  items.push({ g: "Overview" });
  items.push({ k: "dashboard", i: "▦", t: "Dashboard" });
  items.push({ k: "list", i: "☰", t: "All MPS" });
  items.push({ k: "todo", i: "📋", t: "Team To-Do" });
  items.push({ k: "faq", i: "❓", t: "FAQ" });

  if (isPic()) {
    items.push({ g: "Manual PIC" });
    items.push({ k: "create", i: "＋", t: "Create MPS" });
    items.push({ k: "pn", i: "🧩", t: "P/N List" });
    items.push({ k: "delegation", i: "⇄", t: "Delegation" });
    items.push({ k: "export", i: "⇩", t: "Export Report" });
  }
  items.push({ g: "My Work" });
  items.push({ k: "approvals", i: "✓", t: "My Approvals", b: COUNTS.pending });
  if (COUNTS.final_approval > 0 || has("PART_LEADER")) items.push({ k: "final", i: "★", t: "Final Approval", b: COUNTS.final_approval });
  items.push({ k: "urgent", i: "!", t: "Urgent / Overdue", b: COUNTS.urgent });
  items.push({ k: "history", i: "↺", t: "History" });
  items.push({ k: "notif", i: "◔", t: "Notification Setting" });
  if (has("ADMIN")) {
    items.push({ g: "Admin" });
    items.push({ k: "admin", i: "⚙", t: "Users & Departments" });
    items.push({ k: "options", i: "🎛", t: "Options" });
  }

  $("#nav").innerHTML = items.map((it) =>
    it.g ? `<div class="nav-group">${esc(it.g)}</div>`
         : `<a href="#/${it.k}" class="${cur === it.k ? "active" : ""}">
              <span class="ico">${it.i}</span><span>${esc(it.t)}</span>
              ${it.b ? `<span class="badge">${it.b}</span>` : ""}</a>`
  ).join("");
}

async function refreshCounts() {
  try { const r = await api("/api/approvals/mine/counts"); COUNTS = r.counts; buildSidebar(); } catch (_) {}
}

async function refreshDepts() {
  try { DEPTS = (await api("/api/meta/departments")).departments; } catch (_) {}
}

function setPage(title, actionsHtml = "") { $("#pageTitle").textContent = title; $("#topActions").innerHTML = actionsHtml; }
const render = (html) => ($("#view").innerHTML = html);
const loading = () => render(`<div class="empty">Loading…</div>`);

/* ---------------------------------------------------- generic sortable table */
function makeSortable(tableEl) {
  const ths = $$("th[data-sort-key]", tableEl);
  let curKey = null, dir = 1;
  ths.forEach((th) => {
    th.classList.add("sortable");
    if (!$(".arrow", th)) th.insertAdjacentHTML("beforeend", ' <span class="arrow">▲</span>');
    th.onclick = () => {
      const key = th.dataset.sortKey;
      dir = curKey === key ? -dir : 1;
      curKey = key;
      ths.forEach((x) => x.classList.remove("sort-asc", "sort-desc"));
      th.classList.add(dir > 0 ? "sort-asc" : "sort-desc");
      const tbody = $("tbody", tableEl);
      const rows = $$("tr", tbody);
      rows.sort((a, b) => {
        const va = (a.dataset[key] || "").toLowerCase();
        const vb = (b.dataset[key] || "").toLowerCase();
        const na = parseFloat(va), nb = parseFloat(vb);
        if (!isNaN(na) && !isNaN(nb)) return (na - nb) * dir;
        return va < vb ? -dir : va > vb ? dir : 0;
      });
      rows.forEach((r) => tbody.appendChild(r));
    };
  });
}

/* ------------------------------------------------------- searchable picker */
function mountPicker(container, { placeholder, fetchFn, onPick }) {
  container.classList.add("picker");
  container.innerHTML = `<input type="text" class="p-input" placeholder="${esc(placeholder || "Search…")}" autocomplete="off">
    <div class="picker-list hidden"></div>`;
  const input = $(".p-input", container);
  const list = $(".picker-list", container);
  let items = [];
  let timer = null;

  const paint = () => {
    if (!items.length) { list.innerHTML = `<div class="picker-empty">No match</div>`; }
    else {
      list.innerHTML = items.map((it, i) =>
        `<div class="picker-item" data-i="${i}">${esc(it.label)}${it.sub ? `<div class="sub">${esc(it.sub)}</div>` : ""}</div>`
      ).join("");
      $$(".picker-item", list).forEach((el) => {
        el.onclick = () => { onPick(items[Number(el.dataset.i)]); list.classList.add("hidden"); input.value = ""; };
      });
    }
    list.classList.remove("hidden");
  };

  input.addEventListener("input", () => {
    clearTimeout(timer);
    const val = input.value.trim();
    timer = setTimeout(async () => {
      items = val ? await fetchFn(val) : await fetchFn("");
      paint();
    }, 180);
  });
  input.addEventListener("focus", async () => { items = await fetchFn(input.value.trim()); paint(); });
  document.addEventListener("click", (e) => { if (!container.contains(e.target)) list.classList.add("hidden"); });

  return { input, refresh: async () => { items = await fetchFn(input.value.trim()); paint(); } };
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(",")[1]);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(file);
  });
}

window.copyMpsLink = (row, evt) => {
  if (evt) evt.stopPropagation();
  const url = `${location.origin}${location.pathname}${mpsHash(row)}`;
  const done = () => toast("Link copied to clipboard");
  const fail = () => toast("Could not copy the link — copy manually: " + url, true);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(done).catch(fail);
  } else {
    try {
      const ta = document.createElement("textarea");
      ta.value = url; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
      done();
    } catch (_) { fail(); }
  }
};
/** row must contain at least {id} and ideally {ticket_code} for the copy-link + href to use the code form. */
const copyLinkBtn = (row) => `<button class="copylink" onclick='copyMpsLink(${esc(JSON.stringify({ id: row.id, ticket_code: row.ticket_code }))}, event)' title="Copy shareable link">🔗</button>`;

/* ===========================================================================
 * APPROVAL ACTIONS — Approve / Reject / Reassign / Admin override
 * =========================================================================== */
window.openApprovalAction = function (approvalId, ctx) {
  const c = ctx || {};
  const own = !!c.own;
  modal("Approval Action", `
    <div class="muted" style="margin-bottom:14px">
      ${c.ticket_code ? `<b>${esc(c.ticket_code)}</b>` : ""}${c.dept_name ? ` · ${esc(c.dept_name)}` : ""}
      ${!own && c.pic_name ? `<br>Assigned to <b>${esc(c.pic_name)}</b> — as Administrator you can reject this on their
        behalf or reassign it; only they can approve it.` : ""}
    </div>
    <div class="action-choices">
      ${own ? `<button class="btn ok" id="actOK">✅ Approve (OK)</button>` : ""}
      <button class="btn danger" id="actNG">❌ ${own ? "Reject (NG)" : "Reject (Administrator override)"}</button>
      <button class="btn" id="actRe">⇄ Reassign to someone else</button>
    </div>
    <div class="muted" style="margin-top:12px">Reassign moves this approval permanently to another person —
      they become the approver of record and it leaves the current holder's list.</div>
    <div class="flex" style="margin-top:14px"><button class="btn" onclick="closeModal()">Cancel</button></div>`,
    () => {
      if ($("#actOK")) $("#actOK").onclick = () => { closeModal(); decide(approvalId, "OK"); };
      $("#actNG").onclick = () => { closeModal(); decide(approvalId, "NG", !own); };
      $("#actRe").onclick = () => { closeModal(); openReassignModal(approvalId, c); };
    });
};

window.openReassignModal = function (approvalId, ctx) {
  const c = ctx || {};
  let picked = null;
  modal("Reassign Approval", `
    <div class="muted" style="margin-bottom:14px">
      ${c.ticket_code ? `<b>${esc(c.ticket_code)}</b>` : ""}${c.dept_name ? ` · ${esc(c.dept_name)}` : ""}
      ${c.pic_name ? `<br>Currently assigned to <b>${esc(c.pic_name)}</b>` : ""}
    </div>
    <div class="field"><label class="req">Reassign to</label>
      <div id="reassignPicker"></div>
      <div class="muted" style="margin-top:6px">Type a name or SSO username to search.</div></div>
    <div id="reassignChosen"></div>
    <div class="field"><label>Note (optional)</label>
      <textarea id="reassignNote" placeholder="e.g. handing over — I am on leave next week"></textarea></div>
    <div class="flex"><button class="btn primary" id="reassignGo" disabled>⇄ Reassign</button>
      <button class="btn" onclick="closeModal()">Cancel</button></div>`,
    () => {
      const paintChosen = () => {
        $("#reassignChosen").innerHTML = picked
          ? `<div class="field"><label>Selected</label>
               <span class="chip sel">${esc(picked.full_name)} <span class="mono">${esc(picked.sso_username)}</span>
                 <a href="#" onclick="window.__clearReassign();return false" title="Clear">×</a></span></div>`
          : "";
        $("#reassignGo").disabled = !picked;
      };
      window.__clearReassign = () => { picked = null; paintChosen(); };
      mountPicker($("#reassignPicker"), {
        placeholder: "Search by name or SSO…",
        fetchFn: async (query) => {
          const r = await api(`/api/meta/users?search=${encodeURIComponent(query)}&limit=15`);
          return r.users
            .filter((u) => u.id !== c.pic_user_id)
            .map((u) => ({
              id: u.id, label: u.full_name,
              sub: `${u.sso_username}${u.dept_name ? " · " + u.dept_name : ""}${u.team_name ? " · " + u.team_name : ""}`,
              raw: u,
            }));
        },
        onPick: (item) => { picked = item.raw; paintChosen(); },
      });
      $("#reassignGo").onclick = async () => {
        if (!picked) return toast("Pick a person first", true);
        $("#reassignGo").disabled = true;
        try {
          const r = await api(`/api/approvals/${approvalId}/reassign`, {
            method: "POST", body: { user_id: picked.id, comment: $("#reassignNote").value.trim() },
          });
          closeModal();
          toast(`Reassigned to ${r.to}`);
          refreshCounts();
          route();
        } catch (e) { toast(e.message, true); $("#reassignGo").disabled = false; }
      };
    });
};

window.openFinalAction = function (mpsId, ctx) {
  const c = ctx || {};
  const own = !!c.own;
  modal("Final Approval Action", `
    <div class="muted" style="margin-bottom:14px">${c.ticket_code ? `<b>${esc(c.ticket_code)}</b>` : ""}
      ${!own && c.approver_name ? `<br>Assigned to <b>${esc(c.approver_name)}</b> — as Administrator you can reject on
        their behalf; only they can approve it.` : ""}</div>
    <div class="action-choices">
      ${own ? `<button class="btn ok" id="factOK">✅ Approve (OK)</button>` : ""}
      <button class="btn danger" id="factNG">❌ ${own ? "Reject (NG)" : "Reject (Administrator override)"}</button>
    </div>
    <div class="flex" style="margin-top:14px"><button class="btn" onclick="closeModal()">Cancel</button></div>`,
    () => {
      if ($("#factOK")) $("#factOK").onclick = () => { closeModal(); finalDecide(mpsId, "OK"); };
      $("#factNG").onclick = () => { closeModal(); finalDecide(mpsId, "NG", own ? null : c.user_id); };
    });
};

/* Hybrid dropdowns (Stage is a strict DV/MP select and not listed here). */
const OPTION_FIELD_MAP = {
  YEAR: "optYear", MANUAL_TYPE: "optManualType", LANGUAGE: "optLanguage",
  REGION: "optRegion", RELATED_CATEGORY: "optRelCat",
};
async function loadOptionDatalists() {
  for (const [type, elId] of Object.entries(OPTION_FIELD_MAP)) {
    try {
      const r = await api(`/api/meta/options?type=${type}`);
      const dl = document.getElementById(elId);
      if (dl) dl.innerHTML = r.options.map((o) => `<option value="${esc(o.value)}">`).join("");
    } catch (_) {}
  }
}
function rememberOption(type, value) {
  const v = String(value || "").trim();
  if (!v) return;
  api("/api/meta/options", { method: "POST", body: { type, value: v } }).catch(() => {});
}

const toneCls = (tone) => `tone-${tone || "white"}`;
const TONE_LEGEND = `<div class="tone-legend">
    <span class="tone-chip tone-white">No MPS</span>
    <span class="tone-chip tone-green">Completed / nothing running</span>
    <span class="tone-chip tone-yellow">MPS running</span>
    <span class="tone-chip tone-red">Running &amp; urgent (due ≤ 2 days)</span>
  </div>`;

/** Groups tickets by Region (case-insensitive, trimmed). Used for both the
 *  Dev MPS column and the MP MPS list in the P/N tree popup. */
function groupByRegion(list) {
  const byKey = new Map();
  for (const t of list) {
    const raw = String(t.region || "").trim();
    const key = raw ? raw.toLowerCase() : "\u0000no-region";
    if (!byKey.has(key)) byKey.set(key, { label: raw || "No region", tickets: [] });
    byKey.get(key).tickets.push(t);
  }
  const out = [];
  for (const { label, tickets } of byKey.values()) {
    if (tickets.length >= 2) out.push({ type: "group", region: label, tickets });
    else out.push({ type: "single", ticket: tickets[0] });
  }
  return out;
}

/** Point 8: derive a file name from a pasted Jira attachment link — the last
 *  path segment, without its extension. E.g. .../16393395/MFL...ENG_260922.pdf
 *  -> "MFL...ENG_260922". Still fully editable afterwards (point 9). */
function deriveFileNameFromLink(url) {
  try {
    const clean = String(url || "").split(/[?#]/)[0];
    const seg = clean.split("/").filter(Boolean).pop() || "";
    const dot = seg.lastIndexOf(".");
    return decodeURIComponent(dot > 0 ? seg.slice(0, dot) : seg);
  } catch (_) { return ""; }
}

/* ------------------------------------------------------- view: DASHBOARD */
async function viewDashboard(params) {
  setPage("Dashboard");
  loading();
  // PATCH 2026-10-08: Manual PIC now sees ALL MPS by default; the selector below picks a single PIC (#/dashboard?pic=<user id>)
  const picId = Number((params || {}).pic) || 0;
  const picQs = picId ? `?pic=${picId}` : "";
  const [d, bottleneck, trendResp, picList] = await Promise.all([
    api("/api/dashboard" + picQs),
    api("/api/dashboard/bottleneck" + picQs).catch(() => ({ rows: [] })),
    api("/api/dashboard/trend" + picQs).catch(() => ({ trend: {} })),
    isPic() ? api("/api/dashboard/pics").catch(() => ({ rows: [] })) : Promise.resolve({ rows: [] }),
  ]);
  const picRows = picList.rows || [];
  const picOptions = [`<option value=""${picId ? "" : " selected"}>All MPS (every PIC)</option>`]
    .concat(picRows.map((p) => `<option value="${p.id}"${p.id === picId ? " selected" : ""}>${esc(p.full_name || p.sso_username)}${ME && p.id === ME.id ? " (me)" : ""} — ${p.tickets} MPS</option>`));
  if (picId && !picRows.some((p) => p.id === picId)) picOptions.push(`<option value="${picId}" selected>PIC #${picId}</option>`);
  const picBar = isPic() ? `<div class="card" style="padding:12px 16px">
      <div class="flex" style="flex-wrap:wrap">
        <label style="margin:0">View dashboard for</label>
        <select style="max-width:340px" onchange="onDashPicChange(this.value)">${picOptions.join("")}</select>
        <span class="muted">${picId ? "Showing only the MPS created by this PIC." : "Showing every MPS."}</span>
      </div></div>` : "";
  const k = d.kpi;
  const aging = d.aging || { d0_2: 0, d3_5: 0, d6_plus: 0 };
  const tr = trendResp.trend || {};

  let banner = "";
  if (aging.d6_plus > 0) {
    banner = `<div class="banner danger"><span class="ico">⚠️</span> ${aging.d6_plus} approval item(s) have been pending for <b>6+ days</b> — needs attention now.</div>`;
  } else if (k.overdue > 0) {
    banner = `<div class="banner warn"><span class="ico">⏰</span> ${k.overdue} ticket(s) are past their due date.</div>`;
  }

  const kpi = (n, l, cls, href) => `<div class="kpi ${cls}" onclick="location.hash='${href}'">
       <div class="n">${n}</div><div class="l">${l}</div></div>`;

  const deptRows = (d.per_dept || []).map((x) => {
      const pct = x.total ? Math.round((x.ok / x.total) * 100) : 0;
      return `<tr class="clickable-row" onclick="openRolePending(${x.dept_id},'${esc(x.dept_name).replace(/'/g, "\\'")}')">
        <td><b>${esc(x.dept_name)}</b></td>
        <td style="width:40%"><div class="bar"><i style="width:${pct}%"></i></div></td><td>${pct}%</td>
        <td><span class="pill OK">${x.ok} OK</span></td><td><span class="pill PENDING">${x.pending} pending</span></td>
        <td>${x.overdue ? `<span class="pill overdue">${x.overdue} overdue</span>` : ""}</td></tr>`;
    }).join("") || `<tr><td colspan="6" class="muted">No active approvals.</td></tr>`;

  const teamRows = (d.per_team || []).map((x) => {
      const pct = x.total ? Math.round((x.ok / x.total) * 100) : 0;
      return `<tr class="clickable-row" onclick="openTeamPending(${x.team_id},'${esc(x.team_name).replace(/'/g, "\\'")}')">
        <td><b>${esc(x.team_name)}</b></td>
        <td style="width:40%"><div class="bar"><i style="width:${pct}%"></i></div></td><td>${pct}%</td>
        <td><span class="pill OK">${x.ok} OK</span></td><td><span class="pill PENDING">${x.pending} pending</span></td>
        <td>${x.overdue ? `<span class="pill overdue">${x.overdue} overdue</span>` : ""}</td></tr>`;
    }).join("") || `<tr><td colspan="6" class="muted">No team data — assign users to a Team in Users &amp; Departments.</td></tr>`;

  const modelRows = (d.per_model || []).map((x) => `<tr><td>${esc(x.model_name)}</td><td>${x.tickets}</td><td>${x.revisions}</td></tr>`)
    .join("") || `<tr><td colspan="3" class="muted">No data.</td></tr>`;

  const attn = (d.attention || []).map((x) => `<tr onclick="location.hash='${mpsHash(x)}'" style="cursor:pointer">
        <td class="mono">${esc(x.ticket_code)}</td><td>${esc(x.model_name)}</td>
        <td><span class="pill ${x.status}">${x.status}</span></td>
        <td>${fdate(x.due_date)} ${x.is_overdue ? '<span class="pill overdue">OVERDUE</span>' : ""}</td>
        <td class="muted">${esc(x.pending_depts || "—")}</td></tr>`).join("") ||
    `<tr><td colspan="5" class="muted">Nothing needs attention.</td></tr>`;

  const bottleneckRows = (bottleneck.rows || []).slice(0, 10).map((r) => `<tr>
      <td>${esc(r.full_name)}</td><td class="muted">${esc(r.dept_name)} · ${esc(r.team_name)}</td>
      <td><span class="pill PENDING">${r.pending_count}</span></td>
      <td>${r.oldest_days >= 6 ? `<span class="pill overdue">${r.oldest_days}d</span>` : `${r.oldest_days}d`}</td>
      <td class="muted">${r.avg_days}d avg</td></tr>`).join("") ||
    `<tr><td colspan="5" class="muted">No pending bottlenecks right now — nice!</td></tr>`;

  render(`
    ${picBar}
    ${banner}
    <div class="grid kpis" style="margin-bottom:16px">
      ${kpi(k.total, "Total", "", "#/list")} ${kpi(k.open, "Open", "blue", "#/list?status=OPEN")}
      ${kpi(k.reflect, "Reflect", "orange", "#/list?status=REFLECT")} ${kpi(k.resolved, "Resolved", "green", "#/list?status=RESOLVED")}
      ${kpi(k.closed, "Closed", "green", "#/list?status=CLOSED")} ${kpi(k.overdue, "Overdue", "red", "#/list")}
      ${kpi(k.this_month, "This Month", "", "#/list")}
    </div>

    <div class="card"><h3>Aging — Pending Department Approvals</h3>
      <div class="grid kpis">
        <div class="kpi"><div class="n">${aging.d0_2}</div><div class="l">0–2 days</div></div>
        <div class="kpi orange"><div class="n">${aging.d3_5}</div><div class="l">3–5 days</div></div>
        <div class="kpi red"><div class="n">${aging.d6_plus}</div><div class="l">6+ days (critical)</div></div>
      </div>
    </div>

    <div class="row">
      <div class="card"><h3>Progress per Role (department)</h3>
        <div class="muted" style="margin-bottom:8px">Click a row to see exactly who hasn't approved yet.</div>
        <div class="table-wrap"><table><tbody>${deptRows}</tbody></table></div></div>
      <div class="card"><h3>Progress per Team</h3>
        <div class="muted" style="margin-bottom:8px">Click a row to see exactly who hasn't approved yet.</div>
        <div class="table-wrap"><table><tbody>${teamRows}</tbody></table></div></div>
    </div>

    <div class="row">
      <div class="card"><h3>Bottleneck — Longest Waiting</h3>
        <div class="muted" style="margin-bottom:8px">Who currently holds the most / oldest pending approvals.</div>
        <div class="table-wrap"><table>
          <thead><tr><th>PIC</th><th>Role · Team</th><th>Pending</th><th>Oldest</th><th>Average</th></tr></thead>
          <tbody>${bottleneckRows}</tbody></table></div></div>
      <div class="card"><h3>Trend — This Week vs Last Week</h3>
        <div class="row">
          <div><label>Created</label><div style="font-size:22px"><b>${tr.created_this_week || 0}</b> <span class="muted" style="font-size:14px">vs ${tr.created_last_week || 0} last week</span></div></div>
          <div><label>Closed</label><div style="font-size:22px"><b>${tr.closed_this_week || 0}</b> <span class="muted" style="font-size:14px">vs ${tr.closed_last_week || 0} last week</span></div></div>
        </div></div>
    </div>

    <div class="row">
      <div class="card"><h3>Revisions per Model</h3><div class="table-wrap"><table>
        <thead><tr><th>Model</th><th>Tickets</th><th>Revisions</th></tr></thead>
        <tbody>${modelRows}</tbody></table></div></div>
      <div class="card"><h3>Needs Attention</h3><div class="table-wrap"><table>
        <thead><tr><th>Ticket</th><th>Model</th><th>Status</th><th>Due</th><th>Pending Dept</th></tr></thead>
        <tbody>${attn}</tbody></table></div></div>
    </div>`);
}

function renderPendingListModal(rows) {
  if (!rows.length) return `<p class="muted">Nobody is pending here right now — everything is caught up.</p>`;
  return `<div class="table-wrap"><table><thead><tr><th>PIC</th><th>MPS No</th><th>Model</th><th>Due</th></tr></thead>
    <tbody>${rows.map((r) => `<tr class="clickable-row" onclick="closeModal();location.hash='${mpsHash(r)}'">
      <td>${esc(r.full_name || r.sso_username || "—")}</td><td class="mono">${esc(r.ticket_code)}</td>
      <td>${esc(r.model_name)}</td><td>${fdate(r.due_date)}</td></tr>`).join("")}</tbody></table></div>`;
}
window.openRolePending = async (deptId, name) => {
  try { const r = await api(`/api/meta/departments/${deptId}/pending`); modal(`Pending — ${name}`, renderPendingListModal(r.rows), null, true); }
  catch (e) { toast(e.message, true); }
};
window.openTeamPending = async (teamId, name) => {
  try { const r = await api(`/api/meta/teams/${teamId}/pending`); modal(`Pending — ${name}`, renderPendingListModal(r.rows), null, true); }
  catch (e) { toast(e.message, true); }
};

/* --------------------------------------------------- view: TEAM TO-DO */
async function viewTodo() {
  setPage("Team To-Do", `<a class="btn" href="/api/dashboard/todo/export">⇩ Export</a>`);
  loading();
  const d = await api("/api/dashboard/todo");
  if (!d.rows.length) return render(`<div class="empty"><div class="ico">✓</div>Nobody has a pending approval right now.</div>`);

  render(d.rows.map((u) => `
    <div class="card">
      <div class="flex-between"><h3 style="margin:0">${esc(u.full_name)} <span class="muted mono">${esc(u.sso_username)}</span></h3>
        <div class="flex">
          <span class="pill PENDING">${u.pending_count} pending</span>
          ${u.overdue_count ? `<span class="pill overdue">${u.overdue_count} overdue</span>` : ""}
        </div></div>
      <div class="muted" style="margin-bottom:10px">${esc(u.dept_name)} · ${esc(u.team_name)}</div>
      <div class="table-wrap"><table>
        <thead><tr><th>MPS No</th><th>Model</th><th>Due</th><th>Status</th></tr></thead>
        <tbody>${u.tickets.map((t) => `<tr class="clickable-row" onclick="location.hash='${mpsHash(t)}'">
          <td class="mono">${esc(t.ticket_code)} ${copyLinkBtn({ id: t.mps_id, ticket_code: t.ticket_code })}</td><td>${esc(t.model_name)}</td>
          <td>${fdate(t.due_date)} ${t.is_overdue ? '<span class="pill overdue">!</span>' : ""}</td>
          <td><span class="pill ${t.ticket_status}">${t.ticket_status}</span></td>
        </tr>`).join("")}</tbody></table></div>
    </div>`).join(""));
}

/* ------------------------------------------------------------ view: LIST */
async function viewListLegacy(params) {
  setPage("All MPS", isPic() ? `<a class="btn primary" href="#/create">＋ Create MPS</a>` : "");
  loading();
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.search) qs.set("search", params.search);
  if (params.dept_id) qs.set("dept_id", params.dept_id);
  const d = await api("/api/mps?" + qs.toString());
  const deptOpts = DEPTS.map((x) => `<option value="${x.id}" ${String(params.dept_id) === String(x.id) ? "selected" : ""}>${esc(x.dept_name)}</option>`).join("");

  const rows = d.tickets.map((t) => `
      <tr onclick="location.hash='${mpsHash(t)}'" style="cursor:pointer">
        <td class="mono">${esc(t.ticket_code)} ${copyLinkBtn(t)}</td>
        <td class="mono">${esc(t.part_no || "—")}</td><td><b>${esc(t.model_name)}</b></td>
        <td>${esc(t.year || "—")}</td><td>${esc(t.stage || "—")}</td><td>${esc(t.region || "—")}</td>
        <td><span class="pill ${t.status}">${t.status}</span></td>
        <td>${fdate(t.due_date)} ${t.is_overdue ? '<span class="pill overdue">!</span>' : ""}</td>
        <td>${t.ok_approvers}/${t.total_approvers}</td><td>${apprvRev(t.current_revision_number)}</td>
        <td class="muted">${esc(t.pending_depts || "—")}</td></tr>`).join("") ||
    `<tr><td colspan="11" class="muted">No tickets found.</td></tr>`;

  render(`
    <div class="card">
      <div class="row" style="margin-bottom:12px">
        <div><label>Status</label><select id="fStatus"><option value="">All</option>
          ${["DRAFT","OPEN","REFLECT","RESOLVED","CLOSED"].map(s=>`<option ${params.status===s?"selected":""}>${s}</option>`).join("")}
        </select></div>
        <div><label>Department</label><select id="fDept"><option value="">All</option>${deptOpts}</select></div>
        <div><label>Search</label><input id="fSearch" placeholder="MPS no, P/N, model, ECO…" value="${esc(params.search||"")}"></div>
        <div style="display:flex;align-items:flex-end"><button class="btn primary" id="fGo">Apply</button></div>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>MPS No</th><th>P/N</th><th>Model</th><th>Year</th><th>Stage</th><th>Region</th>
          <th>Status</th><th>Due</th><th>Approved</th><th>Rev</th><th>Pending</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      <div class="muted" style="margin-top:10px">${d.total} ticket(s)</div>
    </div>`);

  $("#fGo").onclick = () => {
    const p = new URLSearchParams();
    if ($("#fStatus").value) p.set("status", $("#fStatus").value);
    if ($("#fDept").value) p.set("dept_id", $("#fDept").value);
    if ($("#fSearch").value) p.set("search", $("#fSearch").value);
    location.hash = "#/list?" + p.toString();
  };
}

/* ------------------------------------------------------- view: FAQ */
let FAQ_ROWS = [];
async function viewFaq() {
  setPage("❓ FAQ", canAddFaq() ? `<button class="btn primary" id="faqAddBtn">＋ Add FAQ</button>` : "");
  loading();
  const r = await api("/api/faq");
  FAQ_ROWS = r.rows;

  const cards = FAQ_ROWS.map((f) => {
    const mine = ME && f.created_by === ME.id;
    const canEdit = mine || has("ADMIN");
    return `<div class="card">
      <div class="flex-between"><h3 style="margin:0">${esc(f.question)}</h3>
        ${canEdit ? `<div class="flex">
            <button class="btn sm" onclick="editFaq(${f.id})">✎ Edit</button>
            <button class="btn sm danger" onclick="deleteFaq(${f.id})">🗑</button></div>` : ""}
      </div>
      <div class="rich-view" style="margin-top:8px">${f.answer || '<span class="muted">No answer yet.</span>'}</div>
      <div class="muted" style="margin-top:10px">Added by ${esc(f.created_by_name || "—")} · ${fdt(f.created_at)}</div>
    </div>`;
  }).join("") || `<div class="empty"><div class="ico">❓</div>No FAQ entries yet.${canAddFaq() ? " Click “+ Add FAQ” to create the first one." : ""}</div>`;

  render(`<div class="muted" style="margin-bottom:14px">Frequently asked questions — added by Engineers and Administrators, visible to everyone.</div>${cards}`);

  if ($("#faqAddBtn")) $("#faqAddBtn").onclick = () => openFaqModal();
}

function openFaqModal(existing) {
  modal(existing ? "Edit FAQ" : "Add FAQ", `
    <div class="field"><label class="req">Question</label>
      <input id="faqQ" placeholder="e.g. How do I request a delegation?" value="${esc(existing ? existing.question : "")}"></div>
    <div class="field"><label>Answer</label><textarea id="faqA" rows="5" placeholder="Explain the answer…">${esc(existing ? (existing.answer || "").replace(/<[^>]+>/g, "") : "")}</textarea></div>
    <div class="flex"><button class="btn primary" id="faqGo">${existing ? "Save changes" : "Add FAQ"}</button>
      <button class="btn" onclick="closeModal()">Cancel</button></div>`,
    () => {
      $("#faqGo").onclick = async () => {
        const question = $("#faqQ").value.trim();
        const answer = $("#faqA").value.trim();
        if (!question) return toast("Question is required", true);
        try {
          if (existing) await api(`/api/faq/${existing.id}`, { method: "PUT", body: { question, answer } });
          else await api("/api/faq", { method: "POST", body: { question, answer } });
          closeModal(); toast(existing ? "Saved" : "Added"); viewFaq();
        } catch (e) { toast(e.message, true); }
      };
    });
}
window.editFaq = (id) => { const f = FAQ_ROWS.find((x) => x.id === id); if (f) openFaqModal(f); };
window.deleteFaq = async (id) => {
  if (!confirm("Delete this FAQ entry?")) return;
  try { await api(`/api/faq/${id}`, { method: "DELETE" }); toast("Deleted"); viewFaq(); }
  catch (e) { toast(e.message, true); }
};

/* ------------------------------------------------------- view: P/N LIST */
let PN_ROWS = [];
let PN_YEARS = [];

async function viewPartNumbers() {
  if (!isPic()) return render(`<div class="empty">P/N List is available to Manual PIC only.</div>`);
  setPage("🧩 P/N List");
  loading();
  const [d, years] = await Promise.all([
    api("/api/partnumbers"),
    api("/api/meta/options?type=YEAR").catch(() => ({ options: [] })),
  ]);
  PN_ROWS = d.rows;
  PN_YEARS = years.options.map((o) => o.value);

  const yearsPresent = [...new Set(PN_ROWS.map((p) => p.year).filter(Boolean))].sort();

  const yearSelect = (p) => {
    const vals = [...new Set([...PN_YEARS, p.year].filter(Boolean))];
    return `<select class="pn-year ${p.year ? "" : "needs"}" data-id="${p.id}" onclick="event.stopPropagation()">
        <option value="">— select —</option>
        ${vals.map((y) => `<option ${y === p.year ? "selected" : ""}>${esc(y)}</option>`).join("")}</select>`;
  };

  const rows = PN_ROWS.map((p) => {
    const linked = p.mps_count + p.draft_count;
    return `<tr class="${toneCls(p.tone)} clickable-row" data-hay="${esc((p.part_no + " " + p.tech_spec + " " + p.year).toLowerCase())}"
               data-tone="${p.tone}" data-year="${esc(p.year || "")}" onclick="openPnTree(${p.id})">
      <td class="mono"><b>${esc(p.part_no)}</b></td>
      <td>${p.tech_spec ? `<span class="pn-spec">${esc(p.tech_spec)}</span>` : `<span class="chip warn">Tech spec needed</span>`}</td>
      <td style="width:140px">${yearSelect(p)}</td>
      <td style="white-space:nowrap">${p.mps_count} MPS${p.draft_count ? ` <span class="muted">(+${p.draft_count} draft)</span>` : ""}</td>
      <td style="white-space:nowrap" onclick="event.stopPropagation()">
        <button class="btn sm" onclick="editPnSpec(${p.id})">✎ Spec</button>
        ${linked ? "" : `<button class="btn sm danger" onclick="deletePn(${p.id})">🗑</button>`}
      </td></tr>`;
  }).join("") || `<tr><td colspan="5" class="muted">No P/N yet — add one above or paste from Excel.</td></tr>`;

  render(`
    <div class="card">
      <h3>Add P/N</h3>
      <div class="row" style="margin-bottom:10px">
        <div class="field"><label class="req">Part No.</label><input id="pnNew" placeholder="e.g. MFL05904571"></div>
        <div class="field" style="grid-column:span 2"><label>Technical Specification</label>
          <input id="pnNewSpec" placeholder="PRINTING N USER -(none) LG [B2C][Q][27Y][100QNED75] ..."></div>
        <div style="display:flex;align-items:flex-end;margin-bottom:14px"><button class="btn primary" id="pnAddGo">＋ Add</button></div>
      </div>
      <div class="field"><label>Or paste from Excel — 2 columns: Part No. / Technical Specification (header row optional)</label>
        <textarea id="pnPaste" rows="5" placeholder="Part No.&#9;Technical Specification&#10;MFL05904571&#9;PRINTING N USER -(none) LG [B2C][Q][27Y][100QNED75] ..."></textarea></div>
      <button class="btn" id="pnPasteGo">📋 Import pasted rows</button>
      <div class="muted" style="margin-top:8px">The Year is detected automatically from the spec (e.g. <span class="mono">[27Y]</span>).
        If none is found it stays empty — pick it from the Year column below.</div>
    </div>

    <div class="card">
      <div class="flex-between" style="margin-bottom:10px">
        <h3 style="margin:0">🧩 P/N (${PN_ROWS.length})</h3>
      </div>
      <div class="row" style="margin-bottom:10px">
        <div><label>Search</label><input id="pnSearch" placeholder="Filter by P/N, spec or year…"></div>
        <div><label>Colour filter</label><select id="pnFilterTone">
            <option value="">All</option>
            <option value="white">⬜ No MPS</option>
            <option value="green">🟩 Completed / nothing running</option>
            <option value="yellow">🟨 MPS running</option>
            <option value="red">🟥 Running &amp; urgent</option>
          </select></div>
        <div><label>Year</label><select id="pnFilterYear"><option value="">All</option>
            ${yearsPresent.map((y) => `<option>${esc(y)}</option>`).join("")}</select></div>
      </div>
      ${TONE_LEGEND}
      <div class="muted" style="margin:6px 0 10px">Click a row to see its Dev MPS → MP MPS tree.</div>
      <div class="table-wrap"><table id="pnTable">
        <thead><tr><th>Part No.</th><th>Technical Specification</th><th>Year</th><th>MPS</th><th></th></tr></thead>
        <tbody>${rows}</tbody></table></div>
    </div>`);

  const applyPnFilter = () => {
    const needle = $("#pnSearch").value.trim().toLowerCase();
    const tone = $("#pnFilterTone").value;
    const year = $("#pnFilterYear").value;
    $$("#pnTable tbody tr[data-hay]").forEach((tr) => {
      const okText = !needle || tr.dataset.hay.includes(needle);
      const okTone = !tone || tr.dataset.tone === tone;
      const okYear = !year || tr.dataset.year === year;
      tr.style.display = (okText && okTone && okYear) ? "" : "none";
    });
  };
  $("#pnSearch").addEventListener("input", applyPnFilter);
  $("#pnFilterTone").addEventListener("change", applyPnFilter);
  $("#pnFilterYear").addEventListener("change", applyPnFilter);

  $$(".pn-year").forEach((sel) => {
    sel.onchange = async () => {
      try { await api(`/api/partnumbers/${sel.dataset.id}`, { method: "PUT", body: { year: sel.value } }); sel.classList.toggle("needs", !sel.value); toast("Year saved"); }
      catch (e) { toast(e.message, true); }
    };
  });

  $("#pnAddGo").onclick = async () => {
    const part_no = $("#pnNew").value.trim();
    if (!part_no) return toast("Part No. is required", true);
    try {
      const r = await api("/api/partnumbers", { method: "POST", body: { part_no, tech_spec: $("#pnNewSpec").value } });
      toast(`Saved ${r.part_number.part_no}${r.part_number.year ? ` (year ${r.part_number.year})` : ""}`);
      viewPartNumbers();
    } catch (e) { toast(e.message, true); }
  };

  $("#pnPasteGo").onclick = async () => {
    const text = $("#pnPaste").value;
    if (!text.trim()) return toast("Paste some rows first", true);
    try {
      const r = await api("/api/partnumbers/bulk", { method: "POST", body: { text } });
      toast(`Imported ${r.total}: ${r.added} new, ${r.updated} updated · year found for ${r.year_detected}, missing for ${r.year_missing}`);
      viewPartNumbers();
    } catch (e) { toast(e.message, true); }
  };
}

window.editPnSpec = (id) => {
  const p = PN_ROWS.find((x) => x.id === id);
  if (!p) return;
  modal(`Technical Specification — ${p.part_no}`, `
    <div class="field"><textarea id="pnSpecEdit" rows="5">${esc(p.tech_spec)}</textarea></div>
    <div class="muted" style="margin-bottom:12px">${p.year ? `Year: <b>${esc(p.year)}</b>` : "Year is empty — it will be filled automatically if the spec contains one (e.g. [27Y])."}</div>
    <div class="flex"><button class="btn primary" id="pnSpecGo">Save</button><button class="btn" onclick="closeModal()">Cancel</button></div>`,
    () => {
      $("#pnSpecGo").onclick = async () => {
        try {
          const r = await api(`/api/partnumbers/${id}`, { method: "PUT", body: { tech_spec: $("#pnSpecEdit").value } });
          closeModal();
          toast(`Saved${!p.year && r.part_number.year ? ` — year ${r.part_number.year} detected` : ""}`);
          viewPartNumbers();
        } catch (e) { toast(e.message, true); }
      };
    }, true);
};

window.deletePn = async (id) => {
  const p = PN_ROWS.find((x) => x.id === id);
  if (!confirm(`Delete P/N ${p ? p.part_no : ""}?`)) return;
  try { await api(`/api/partnumbers/${id}`, { method: "DELETE" }); toast("Deleted"); viewPartNumbers(); }
  catch (e) { toast(e.message, true); }
};

/* ---------------------------------------------------------------------------
 * P/N tree popup — P/N | Dev MPS | MP MPS. Both columns group same-region
 * tickets (2+) into a collapsible folder; a lone ticket is shown directly.
 * --------------------------------------------------------------------------- */
let PN_TREE_UID = 0;

function pnTicketCard(t) {
  const hay = esc((t.ticket_code + " " + (t.title || "") + " " + (t.region || "")).toLowerCase());
  return `<div class="pn-card ${toneCls(t.tone)}" data-hay="${hay}" onclick="closeModal();location.hash='${mpsHash(t)}'">
      <div class="flex" style="gap:6px"><b class="mono">${esc(t.ticket_code)}</b><span class="pill ${t.status}">${t.status}</span></div>
      <div class="tree-title">${esc(t.title || "")}</div>
      <div class="muted">${t.region ? esc(t.region) : "No region"}${t.due_date ? ` · Due ${fdate(t.due_date)}` : ""}</div>
    </div>`;
}

function renderMpList(tickets) {
  if (!tickets.length) return `<div class="muted pn-empty">No MP MPS yet</div>`;
  return groupByRegion(tickets).map((it) => {
    if (it.type === "single") return pnTicketCard(it.ticket);
    const gid = `pnrg${PN_TREE_UID++}`;
    return `<div class="region-group">
        <button type="button" class="region-head" data-target="${gid}">
          <span class="region-arrow">▾</span> 🌍 ${esc(it.region)} <span class="chip">${it.tickets.length}</span>
        </button>
        <div class="region-body" id="${gid}">${it.tickets.map(pnTicketCard).join("")}</div>
      </div>`;
  }).join("");
}

function devCellHtml(g, inGroup) {
  const devHay = g.dev ? esc((g.dev.ticket_code + " " + (g.dev.title || "") + " " + (g.dev.region || "")).toLowerCase()) : "no parent dev mps";
  if (!g.dev) return `<td class="muted dev-cell" data-hay="${devHay}"><i>${esc(g.label)}</i></td>`;
  return `<td class="${toneCls(g.dev.tone)} tree-cell dev-cell${inGroup ? " in-group" : ""}" data-hay="${devHay}" onclick="closeModal();location.hash='${mpsHash(g.dev)}'">
      <div class="flex" style="gap:6px"><b class="mono">${esc(g.dev.ticket_code)}</b><span class="pill ${g.dev.status}">${g.dev.status}</span></div>
      <div class="tree-title">${esc(g.dev.title || "")}</div>
      ${g.dev.region ? `<div class="muted">${esc(g.dev.region)}</div>` : ""}
      ${g.note ? `<div class="chip warn">${esc(g.note)}</div>` : ""}
    </td>`;
}

function renderPnTreeTable(pn, tree) {
  const pnInner = `<b class="mono">${esc(pn.part_no)}</b>
      ${pn.tech_spec ? `<div class="tree-title">${esc(pn.tech_spec)}</div>` : `<div class="muted">No tech spec yet</div>`}
      ${pn.year ? `<div class="muted">Year ${esc(pn.year)}</div>` : ""}`;

  const items = [];
  for (const it of groupByRegion(tree.devs)) {
    if (it.type === "single") {
      items.push({ kind: "dev", g: { dev: it.ticket, kids: it.ticket.children || [] } });
    } else {
      const gid = `pndg${PN_TREE_UID++}`;
      items.push({ kind: "head", gid, region: it.region, count: it.tickets.length });
      for (const d of it.tickets) items.push({ kind: "dev", gid, g: { dev: d, kids: d.children || [] } });
    }
  }
  if (tree.unassigned.length) items.push({ kind: "dev", g: { label: "No parent Dev MPS", kids: tree.unassigned } });
  for (const o of tree.other) items.push({ kind: "dev", g: { dev: o, kids: [], note: "Stage not set" } });

  if (!items.length) {
    return `<table class="pn-tree"><thead><tr><th>P/N</th><th>Dev MPS</th><th>MP MPS</th></tr></thead>
      <tbody><tr><td class="pn-root">${pnInner}</td><td colspan="2" class="muted">No MPS linked to this P/N yet.</td></tr></tbody></table>`;
  }

  const pnCell = `<td class="pn-root" rowspan="${items.length}">${pnInner}</td>`;

  const body = items.map((it, i) => {
    const first = i === 0 ? pnCell : "";
    if (it.kind === "head") {
      return `<tr class="dev-group-head" data-dghead="${it.gid}">${first}
          <td colspan="2" class="dev-group-cell">
            <button type="button" class="region-head" data-dev-target="${it.gid}">
              <span class="region-arrow">▾</span> 🌍 ${esc(it.region)} <span class="chip">${it.count} Dev MPS</span>
            </button></td></tr>`;
    }
    return `<tr data-row="1"${it.gid ? ` data-dgrp="${it.gid}"` : ""}>${first}${devCellHtml(it.g, !!it.gid)}<td class="mp-cell">${renderMpList(it.g.kids)}</td></tr>`;
  }).join("");

  return `<table class="pn-tree"><thead><tr><th>P/N</th><th>Dev MPS</th><th>MP MPS</th></tr></thead><tbody>${body}</tbody></table>`;
}

function wireTreeInteractions(root) {
  root.querySelectorAll(".region-head[data-target]").forEach((btn) => {
    btn.onclick = () => {
      const body = root.querySelector("#" + btn.dataset.target);
      const collapsed = body.classList.toggle("collapsed");
      btn.querySelector(".region-arrow").textContent = collapsed ? "▸" : "▾";
    };
  });

  const collapsedDev = new Set();
  const input = root.querySelector("#pnTreeSearch");

  function apply() {
    const needle = input ? input.value.trim().toLowerCase() : "";
    const groupHasMatch = {};

    root.querySelectorAll("tr[data-row]").forEach((tr) => {
      const devCell = tr.querySelector(".dev-cell");
      const devMatch = !needle || (devCell && devCell.dataset.hay.includes(needle));
      let anyCard = false;
      tr.querySelectorAll(".mp-cell > .pn-card").forEach((card) => {
        const m = devMatch || card.dataset.hay.includes(needle);
        card.style.display = m ? "" : "none";
        if (m) anyCard = true;
      });
      tr.querySelectorAll(".region-group").forEach((grp) => {
        let any = false;
        grp.querySelectorAll(".pn-card").forEach((card) => {
          const m = devMatch || card.dataset.hay.includes(needle);
          card.style.display = m ? "" : "none";
          if (m) any = true;
        });
        grp.style.display = any ? "" : "none";
        if (any) anyCard = true;
        if (needle && any) {
          grp.querySelector(".region-body").classList.remove("collapsed");
          grp.querySelector(".region-arrow").textContent = "▾";
        }
      });

      const holdsPn = !!tr.querySelector(".pn-root");
      const match = !needle || devMatch || anyCard;
      const gid = tr.dataset.dgrp;
      if (gid && match) groupHasMatch[gid] = true;
      const hiddenByCollapse = !!gid && collapsedDev.has(gid) && !needle;
      tr.style.display = holdsPn || (match && !hiddenByCollapse) ? "" : "none";
    });

    root.querySelectorAll("tr[data-dghead]").forEach((tr) => {
      const gid = tr.dataset.dghead;
      const holdsPn = !!tr.querySelector(".pn-root");
      tr.style.display = holdsPn || !needle || groupHasMatch[gid] ? "" : "none";
      const expanded = !!needle || !collapsedDev.has(gid);
      tr.querySelector(".region-arrow").textContent = expanded ? "▾" : "▸";
    });
  }

  root.querySelectorAll(".region-head[data-dev-target]").forEach((btn) => {
    btn.onclick = () => {
      const gid = btn.dataset.devTarget;
      if (collapsedDev.has(gid)) collapsedDev.delete(gid); else collapsedDev.add(gid);
      apply();
    };
  });

  if (input) input.addEventListener("input", apply);
}

window.openPnTree = async (id) => {
  try {
    const d = await api(`/api/partnumbers/${id}/tree`);
    modal(`🧩 P/N ${d.part_number.part_no}`, `
      <div class="field" style="margin-bottom:10px"><input id="pnTreeSearch" placeholder="🔎 Search by MPS No, title, or region…"></div>
      ${TONE_LEGEND}
      <div class="table-wrap" style="margin-top:10px">${renderPnTreeTable(d.part_number, d)}</div>
      <div class="flex" style="margin-top:14px">
        <a class="btn primary" href="#/create?pn=${encodeURIComponent(d.part_number.part_no)}" onclick="closeModal()">＋ Create MPS for this P/N</a>
        <button class="btn" onclick="closeModal()">Close</button></div>`,
      (host) => wireTreeInteractions(host), true);
  } catch (e) { toast(e.message, true); }
};

/* ---------------------------------------------------------- CREATE / EDIT */
let EDITOR = null;
let DOC_ROWS = [], REL_ROWS = [];
let ASSIGN_DEPTS = [];
let ASSIGN = {};
let ALL_USERS = [];
let FINALS = [];
let EDITING_STATUS = "DRAFT";
let CURRENT_APPR_BY_DEPT = [];
let PN_LOOKUP = [];
let PARENT_SEL = null;
let MPS_LOOKUP = [];

let AUTOSAVE_ID = null;
let AUTOSAVE_DIRTY = false;
let AUTOSAVE_TIMER = null;
let AUTOSAVE_ENABLED = false;
let AUTOSAVE_SUPPRESS = false;
let GATHER_FORM = null;

function markDirty() {
  if (AUTOSAVE_SUPPRESS || !AUTOSAVE_ENABLED) return;
  AUTOSAVE_DIRTY = true;
  clearTimeout(AUTOSAVE_TIMER);
  AUTOSAVE_TIMER = setTimeout(doAutosave, 2500);
}

async function doAutosave() {
  if (!AUTOSAVE_ENABLED || !AUTOSAVE_DIRTY || !GATHER_FORM) return;
  if (EDITING_STATUS !== "DRAFT") return; // live tickets are saved only with the Save button (autosave must never delete approvers)
  if (!isPic()) return;
  let b;
  try { b = GATHER_FORM(); } catch (_) { return; }

  const hasAnything = (b.ticket_code && !/^$/.test(b.ticket_code)) || b.model_name || b.part_no || b.description
    || b.eco_no || b.jira_link || (b.documents || []).some((d) => d.file_label || d.file_link)
    || (b.related || []).length || (b.approvals || []).length || (b.final_approvers || []).length;
  if (!hasAnything) return;

  try {
    if (AUTOSAVE_ID) {
      await api("/api/mps/" + AUTOSAVE_ID, { method: "PUT", body: b });
    } else {
      const r = await api("/api/mps", { method: "POST", body: { ...b, submit: 0 } });
      AUTOSAVE_ID = r.ticket.id;
      toast("Draft auto-saved — you'll find it in All MPS if you don't finish now.");
    }
    AUTOSAVE_DIRTY = false;
    const stamp = $("#autosaveStamp");
    if (stamp) stamp.textContent = "Auto-saved " + new Date().toLocaleTimeString();
  } catch (e) {
    console.warn("[autosave] failed:", e.message);
  }
}

document.addEventListener("visibilitychange", () => { if (document.hidden) doAutosave(); });
window.addEventListener("pagehide", () => { doAutosave(); });

function docRowHtml(d, i) {
  return `<div class="doc-row" data-i="${i}">
    <select class="d-event">${["DV","MP"].map(e=>`<option ${d.event_type===e?"selected":""}>${e}</option>`).join("")}</select>
    <input class="d-rev" placeholder="Rev" value="${esc(d.revision_number||"")}">
    <input class="d-file" placeholder="File name (auto-filled from link)" value="${esc(d.file_label||"")}">
    <input class="d-filelink" placeholder="File link (Jira PDF)" value="${esc(d.file_link||"")}">
    <input class="d-rem" placeholder="Remarks" value="${esc(d.remarks||"")}">
    <input class="d-reg" placeholder="e.g. EU/VS/PH" value="${esc(d.buyer_region||"")}">
    <button type="button" class="btn sm danger" onclick="rmDoc(${i})">×</button></div>`;
}
window.rmDoc = (i) => { collectDocs(); DOC_ROWS.splice(i, 1); paintDocs(); markDirty(); };
window.addDoc = () => { collectDocs(); DOC_ROWS.push({ event_type: "DV" }); paintDocs(); markDirty(); };
function paintDocs() {
  $("#docList").innerHTML = `<div class="doc-row doc-head">
       <div>Event</div><div>Rev</div><div class="req">File name</div><div class="req">File link</div>
       <div>Remarks</div><div>Buyer Suffix</div><div></div>
     </div>` + DOC_ROWS.map(docRowHtml).join("");
}
function collectDocs() {
  DOC_ROWS = $$("#docList .doc-row:not(.doc-head)").map((r) => ({
    event_type: $(".d-event", r).value, revision_number: $(".d-rev", r).value,
    file_label: $(".d-file", r).value, file_link: $(".d-filelink", r).value,
    remarks: $(".d-rem", r).value, buyer_region: $(".d-reg", r).value,
  }));
  return DOC_ROWS;
}
const docIsBlank = (d) => !String(d.file_label || "").trim() && !String(d.file_link || "").trim()
  && !String(d.revision_number || "").trim() && !String(d.remarks || "").trim() && !String(d.buyer_region || "").trim();

function relRowHtml(r, i) {
  return `<div class="rel-row" data-i="${i}">
    <div class="relpick"><input class="r-no" placeholder="MPS No — pick or type" autocomplete="off" value="${esc(r.related_no||"")}"><span class="relpick-caret" title="Pick an existing MPS">▾</span></div>
    <input class="r-title" placeholder="Title" value="${esc(r.related_title||"")}">
    <input class="r-link" placeholder="Link to ticket" value="${esc(r.related_link||"")}">
    <input class="r-cat" list="optRelCat" placeholder="e.g. Different region" value="${esc(r.category||"")}">
    <button type="button" class="btn sm danger" onclick="rmRel(${i})">×</button></div>`;
}
window.rmRel = (i) => { collectRel(); REL_ROWS.splice(i, 1); paintRel(); markDirty(); };
window.addRel = () => { collectRel(); REL_ROWS.push({}); paintRel(); markDirty(); };
function paintRel() {
  $("#relList").innerHTML = REL_ROWS.length
    ? `<div class="rel-row rel-head"><div>MPS No</div><div>Title</div><div>Link</div><div>Category (optional)</div><div></div></div>` + REL_ROWS.map(relRowHtml).join("")
    : `<div class="muted">No related MPS. Click “＋ Add related” if this ticket continues another one.</div>`;
}
function collectRel() {
  REL_ROWS = $$("#relList .rel-row:not(.rel-head)").map((r) => ({
    related_no: $(".r-no", r).value, related_title: $(".r-title", r).value,
    related_link: $(".r-link", r).value, category: $(".r-cat", r).value.trim(),
  }));
  return REL_ROWS;
}

function paintAssign() {
  const body = $("#assignBody");
  if (!ASSIGN_DEPTS.length) {
    body.innerHTML = `<div class="empty" style="padding:24px"><div class="ico">＋</div>
      No department added yet. Use “Add Department” below.</div>`;
    return;
  }
  body.innerHTML = ASSIGN_DEPTS.map((d) => {
    const chosen = ASSIGN[d.dept_id] || [];
    const chips = chosen.map((u) => `<span class="chip sel">${esc(u.full_name)}
        ${assignChipTail(d.dept_id, u)}</span>`).join("")
      || `<span class="muted">none assigned</span>`;
    return `<div class="dept-block" data-dept="${d.dept_id}">
      <div class="dept-title"><span>${esc(d.dept_name)}</span>
        <button type="button" class="btn sm danger" onclick="rmDeptBlock(${d.dept_id})">Remove department</button></div>
      <div style="margin-bottom:8px">${chips}</div>
      <div class="picker-host" data-dept="${d.dept_id}"></div>
    </div>`;
  }).join("");

  $$(".picker-host", body).forEach((host) => {
    const deptId = Number(host.dataset.dept);
    mountPicker(host, {
      placeholder: "Search approver by name or SSO…",
      fetchFn: async (query) => {
        const r = await api(`/api/meta/users?dept_id=${deptId}&search=${encodeURIComponent(query)}&limit=15`);
        const chosenIds = (ASSIGN[deptId] || []).map((u) => u.id);
        return r.users.filter((u) => !chosenIds.includes(u.id))
          .map((u) => ({ id: u.id, label: u.full_name, sub: u.sso_username, raw: u }));
      },
      onPick: (item) => {
        ASSIGN[deptId] = [...(ASSIGN[deptId] || []), { id: item.raw.id, full_name: item.raw.full_name, sso_username: item.raw.sso_username }];
        paintAssign(); markDirty();
      },
    });
  });
}
window.rmAssign = (deptId, uid) => {
  const who = (ASSIGN[deptId] || []).find((x) => x.id === uid);
  if (apprLocked(who)) return toast(who.status === "OK" ? "This approver already approved, so they cannot be removed." : "To remove this approver use Action → Remove Approval on the MPS page (a comment is required).", true);
  ASSIGN[deptId] = (ASSIGN[deptId] || []).filter((x) => x.id !== uid); paintAssign(); markDirty();
};
window.rmDeptBlock = (deptId) => {
  if ((ASSIGN[deptId] || []).some(apprLocked)) return toast("This department has approvers that are locked (already approved, or the MPS is submitted). Use Action → Remove Approval on the MPS page.", true);
  ASSIGN_DEPTS = ASSIGN_DEPTS.filter((d) => d.dept_id !== deptId);
  delete ASSIGN[deptId];
  paintAssign(); markDirty();
};

function openAddDeptModal() {
  const already = new Set(ASSIGN_DEPTS.map((d) => d.dept_id));
  const opts = DEPTS.filter((d) => !already.has(d.id));
  if (!opts.length) return toast("Every department is already added", true);
  modal("Add Department", `
    <div class="field"><label>Department</label>
      <select id="addDeptSel">${opts.map((d) => `<option value="${d.id}">${esc(d.dept_name)}</option>`).join("")}</select></div>
    <div class="flex"><button class="btn primary" id="addDeptGo">Add</button>
      <button class="btn" onclick="closeModal()">Cancel</button></div>`,
    () => {
      $("#addDeptGo").onclick = () => {
        const id = Number($("#addDeptSel").value);
        const d = DEPTS.find((x) => x.id === id);
        ASSIGN_DEPTS.push({ dept_id: id, dept_name: d.dept_name });
        ASSIGN[id] = [];
        closeModal(); paintAssign(); markDirty();
      };
    });
}

function applyMatchedAssignmentRows(matched) {
  for (const m of matched) {
    if (!ASSIGN_DEPTS.find((d) => d.dept_id === m.dept_id)) {
      ASSIGN_DEPTS.push({ dept_id: m.dept_id, dept_name: DEPTS.find((d) => d.id === m.dept_id)?.dept_name || "?" });
    }
    ASSIGN[m.dept_id] = ASSIGN[m.dept_id] || [];
    if (!ASSIGN[m.dept_id].some((u) => u.id === m.pic_user_id))
      ASSIGN[m.dept_id].push({ id: m.pic_user_id, full_name: m.full_name, sso_username: m.sso });
  }
  paintAssign(); markDirty();
}

function renderUnmatchedTable(unmatched) {
  return unmatched.length ? `<div class="table-wrap"><table><thead><tr><th>Row</th><th>SSO</th><th>Reason</th></tr></thead>
      <tbody>${unmatched.map((u) => `<tr><td>${u.row}</td><td class="mono">${esc(u.sso||"")}</td><td>${esc(u.reason)}</td></tr>`).join("")}</tbody></table></div>` : "";
}

function openImportAssignModal() {
  modal("Add Approvers from Excel", `
    <div class="tabs" id="impTabs">
      <div class="tab active" data-tab="paste">📋 Paste from Excel</div>
      <div class="tab" data-tab="file">⇧ Upload file</div>
    </div>
    <div class="muted" style="margin-bottom:12px">Matched by <b>SSO</b> only.</div>

    <div id="impPasteTab">
      <div class="muted" style="margin-bottom:8px">Select cells in Excel (Department + SSO columns, header row optional), copy, then paste below.</div>
      <textarea id="impPasteArea" rows="8" placeholder="Department&#9;SSO&#10;Mechanical&#9;athallah.faza&#10;Hardware&#9;dwi.bailey"></textarea>
      <button class="btn primary" id="impPasteGo" style="margin-top:10px">Import pasted rows</button>
    </div>

    <div id="impFileTab" class="hidden">
      <a class="btn" href="/api/mps/assignment-template" style="margin-bottom:14px;display:inline-flex">⇩ Download Template</a>
      <div class="field"><label>Upload filled-in file</label><input type="file" id="impFile" accept=".xlsx"></div>
      <button class="btn primary" id="impFileGo">Import file</button>
    </div>

    <div id="impResult" style="margin-top:14px"></div>`,
    () => {
      $$("#impTabs .tab").forEach((tb) => {
        tb.onclick = () => {
          $$("#impTabs .tab").forEach((x) => x.classList.remove("active"));
          tb.classList.add("active");
          $("#impPasteTab").classList.toggle("hidden", tb.dataset.tab !== "paste");
          $("#impFileTab").classList.toggle("hidden", tb.dataset.tab !== "file");
        };
      });
      $("#impPasteGo").onclick = async () => {
        const text = $("#impPasteArea").value;
        if (!text.trim()) return toast("Paste some rows first", true);
        try {
          const r = await api("/api/mps/assignment-import-text", { method: "POST", body: { text } });
          applyMatchedAssignmentRows(r.matched);
          $("#impResult").innerHTML = `<div class="muted">Matched ${r.matched.length}, unmatched ${r.unmatched.length}.</div>` + renderUnmatchedTable(r.unmatched);
          toast(`Imported ${r.matched.length} approver(s)`);
        } catch (e) { toast(e.message, true); }
      };
      $("#impFileGo").onclick = async () => {
        const f = $("#impFile").files[0];
        if (!f) return toast("Choose a file first", true);
        try {
          const b64 = await fileToBase64(f);
          const r = await api("/api/mps/assignment-import", { method: "POST", body: { file_base64: b64 } });
          applyMatchedAssignmentRows(r.matched);
          $("#impResult").innerHTML = `<div class="muted">Matched ${r.matched.length}, unmatched ${r.unmatched.length}.</div>` + renderUnmatchedTable(r.unmatched);
          toast(`Imported ${r.matched.length} approver(s)`);
        } catch (e) { toast(e.message, true); }
      };
    }, true);
}

function paintFinals() {
  const rows = FINALS.map((f, i) => `<tr>
      <td>${esc(f.full_name)} <span class="muted mono">${esc(f.sso_username||"")}</span></td>
      <td><select class="f-stage" data-i="${i}" ${finalLocked(f) ? "disabled" : ""}>
        <option value="1" ${f.stage === 1 ? "selected" : ""}>1st approver</option>
        <option value="2" ${f.stage === 2 ? "selected" : ""}>2nd approver</option>
      </select></td>
      <td>${finalRemoveCell(f, i)}</td>
    </tr>`).join("") || `<tr><td colspan="3" class="muted">No final approver assigned yet.</td></tr>`;
  $("#finalBody").innerHTML = rows;
  $$(".f-stage").forEach((sel) => { sel.onchange = () => { FINALS[Number(sel.dataset.i)].stage = Number(sel.value); paintFinals(); markDirty(); }; });
}
window.rmFinal = (i) => {
  if (finalLocked(FINALS[i])) return toast("This final approver is locked (already approved, or the MPS is submitted). Use Action → Remove Approval on the MPS page.", true);
  FINALS.splice(i, 1); paintFinals(); markDirty();
};

/** Point 6: the [REVxx] segment now comes from the Documents' Rev field
 *  (see collectDocs()), not from an internal auto-incrementing counter. */
function autoTitle() {
  if ($("#cTitleManual").checked) return;
  const p = (v) => `[${String(v || "").trim()}]`;
  const docs = collectDocs();
  const vals = docs.map((d) => String(d.revision_number || "").trim()).filter(Boolean);
  const revLabel = vals.length ? vals[0] : "00";
  $("#cTitle").value = "[MPS]" + p($("#cType").value) + p($("#cModel").value) +
    p($("#cYear").value) + p($("#cStage").value) + p($("#cRegion").value) + `[REV${revLabel}]`;
}

const normPn = (s) => String(s || "").trim().replace(/\s+/g, "").toUpperCase();

function paintPnHint() {
  const el = $("#pnHint");
  if (!el) return;
  const pn = normPn($("#cPn").value);
  if (!pn) { el.innerHTML = "Pick from the P/N List or type a new one."; return; }
  const hit = PN_LOOKUP.find((p) => p.part_no === pn);
  el.innerHTML = hit
    ? (hit.tech_spec ? esc(hit.tech_spec) : `<span class="chip warn">This P/N has no Technical Specification yet — complete it in P/N List.</span>`)
    : `<span class="chip warn">New P/N — it will be added to the P/N List on save; fill in its Technical Specification there.</span>`;
}

async function refreshParentOptions(selfId) {
  const wrap = $("#parentWrap");
  if (!wrap) return;
  const isMp = $("#cStage").value === "MP";
  wrap.classList.toggle("hidden", !isMp);
  if (!isMp) return;
  const pn = normPn($("#cPn").value);
  const sel = $("#cParent");
  const note = $("#parentNote");
  if (!pn) {
    sel.innerHTML = `<option value="">— pick a P/N first —</option>`;
    note.textContent = "";
    return;
  }
  try {
    const r = await api(`/api/partnumbers/dev-mps?part_no=${encodeURIComponent(pn)}&exclude=${selfId || 0}`);
    if (!r.rows.length) {
      sel.innerHTML = `<option value="">— no Dev MPS on this P/N —</option>`;
      note.innerHTML = `<span class="chip warn">This P/N has no Dev (DV) MPS yet — create the Dev MPS first, then link this MP MPS to it.</span>`;
      return;
    }
    sel.innerHTML = `<option value="">— select parent Dev MPS —</option>` + r.rows.map((d) =>
      `<option value="${d.id}" ${Number(PARENT_SEL) === d.id ? "selected" : ""}>${esc(d.ticket_code)} — ${esc(d.title || "")} (${d.status})</option>`).join("");
    note.textContent = "";
  } catch (e) { note.textContent = e.message; }
}

/* PATCH 2026-10-08 — Create Revision: for each approver choose who must re-approve:
 *   PIC only  /  PIC's team (same Role + same Team)  /  whole department.
 * Anyone who answered NG is always included (the server enforces it too). */
let REV_APPROVERS = [];
function revTargets(item) {
  const base = REV_APPROVERS.find((x) => x.dept_id === item.dept_id && x.pic_user_id === item.pic_user_id);
  if (!base) return [];
  if (item.scope === "DEPT") return REV_APPROVERS.filter((x) => x.dept_id === base.dept_id);
  if (item.scope === "TEAM" && base.team_id) return REV_APPROVERS.filter((x) => x.dept_id === base.dept_id && x.team_id === base.team_id);
  return [base];
}
function revCollect() {
  return $$("#revApprList .rev-row").filter((r) => $(".rv-chk", r).checked).map((r) => ({
    dept_id: Number(r.dataset.dept), pic_user_id: Number(r.dataset.user), scope: $(".rv-scope", r).value,
  }));
}
function revPaintSummary() {
  const el = $("#revSummary");
  if (!el) return;
  const hit = new Map();
  revCollect().forEach((it) => revTargets(it).forEach((t) => hit.set(`${t.dept_id}:${t.pic_user_id}`, t)));
  el.innerHTML = hit.size
    ? `<b>${hit.size}</b> approver(s) will be asked to re-approve: ${[...hit.values()].map((t) => esc(t.full_name || t.sso_username || "—")).join(", ")}. Approvers not listed keep their current answer.`
    : "Select at least one approver.";
}
function wireRevRow(row) {
  const cb = $(".rv-chk", row), sc = $(".rv-scope", row), lab = $(".check-item", row);
  const sync = () => { lab.classList.toggle("sel", cb.checked); sc.disabled = !cb.checked; revPaintSummary(); };
  cb.onchange = sync;
  sc.onchange = revPaintSummary;
  sync();
}
function revApprHtml() {
  const byDept = new Map();
  REV_APPROVERS.forEach((a) => {
    if (!byDept.has(a.dept_id)) byDept.set(a.dept_id, { name: a.dept_name, rows: [] });
    byDept.get(a.dept_id).rows.push(a);
  });
  return [...byDept.values()].map((g) => `<div class="dept-block">
      <div class="dept-title"><span>${esc(g.name)}</span></div>` + g.rows.map((a) => {
    const ng = a.status === "NG";
    const teamN = a.team_id ? g.rows.filter((x) => x.team_id === a.team_id).length : 0;
    return `<div class="rev-row" data-dept="${a.dept_id}" data-user="${a.pic_user_id}">
        <label class="check-item ${ng ? "sel" : ""}"><input type="checkbox" class="rv-chk" ${ng ? "checked disabled" : ""}>
          <span>${esc(a.full_name || a.sso_username || "—")} <span class="pill ${a.status}">${a.status}</span></span></label>
        <div class="muted">${a.team_name ? "Team: " + esc(a.team_name) : "No team set"}</div>
        <select class="rv-scope" ${ng ? "" : "disabled"} title="Who must re-approve because of this approver">
          <option value="PIC">PIC only</option>
          <option value="TEAM">${a.team_id ? `PIC's team — ${esc(a.team_name)} (${teamN})` : "PIC's team — no team set (PIC only)"}</option>
          <option value="DEPT">Whole ${esc(g.name)} (${g.rows.length})</option>
        </select></div>`;
  }).join("") + `</div>`).join("") || `<div class="muted">No approvers on this round.</div>`;
}
async function viewCreate(editId, copyId, presetPn) {
  if (!isPic()) return render(`<div class="empty">Only a Manual PIC (Administrator) can create MPS tickets.</div>`);
  AUTOSAVE_ENABLED = false;
  setPage(editId ? "Edit MPS" : copyId ? "Create MPS (copy)" : "Create MPS");
  loading();

  const [users, models, pnLookup, mpsLookup] = await Promise.all([
    api("/api/meta/users?limit=500"), api("/api/meta/models"),
    api("/api/partnumbers/lookup").catch(() => ({ rows: [] })),
    api("/api/mps/lookup?exclude=" + (Number(editId) || 0)).catch(() => ({ rows: [] })),
  ]);
  ALL_USERS = users.users;
  PN_LOOKUP = pnLookup.rows;
  MPS_LOOKUP = mpsLookup.rows || [];

  let existing = null;
  let nextNumberPreview = null;
  DOC_ROWS = [{ event_type: "DV" }]; REL_ROWS = []; ASSIGN_DEPTS = []; ASSIGN = {}; FINALS = [];
  EDITING_STATUS = "DRAFT"; AUTOSAVE_ID = editId ? Number(editId) : null; CURRENT_APPR_BY_DEPT = []; REV_APPROVERS = [];
  PARENT_SEL = null;

  const sourceId = editId || copyId;
  if (sourceId) {
    const d = await api("/api/mps/" + sourceId);
    existing = d.ticket;
    if (editId) { EDITING_STATUS = existing.status; AUTOSAVE_ID = existing.id; }
    DOC_ROWS = d.documents.length
      ? d.documents.map((x) => ({ event_type: x.event_type, revision_number: x.revision_number, file_label: x.file_label,
          file_link: x.file_link, remarks: x.remarks, buyer_region: x.buyer_region }))
      : [{ event_type: "DV" }];
    REL_ROWS = d.related.map((r) => ({ related_no: r.related_no, related_title: r.related_title, related_link: r.related_link, category: r.category }));
    const byDept = new Map();
    d.approvals.filter((a) => a.revision_round === existing.current_revision_number).forEach((a) => {
      if (!a.pic_user_id) return;
      if (!byDept.has(a.dept_id)) byDept.set(a.dept_id, { dept_id: a.dept_id, dept_name: a.dept_name, rows: [] });
      byDept.get(a.dept_id).rows.push(a);
      ASSIGN[a.dept_id] = [...(ASSIGN[a.dept_id] || []), { id: a.pic_user_id, full_name: a.pic_name, sso_username: a.pic_sso, status: copyId ? "PENDING" : a.status }];
    });
    ASSIGN_DEPTS = [...byDept.values()].map(({ dept_id, dept_name }) => ({ dept_id, dept_name }));
    CURRENT_APPR_BY_DEPT = [...byDept.values()].map((g) => ({
      dept_id: g.dept_id, dept_name: g.dept_name,
      status: g.rows.every((r) => r.status === "OK") ? "OK" : g.rows.some((r) => r.status === "NG") ? "NG" : "PENDING",
    }));
    FINALS = d.final_approvers.filter((f) => f.revision_round === existing.current_revision_number)
      .map((f) => ({ user_id: f.user_id, stage: f.stage, full_name: f.full_name, sso_username: f.sso_username, status: copyId ? "PENDING" : f.status }));
    PARENT_SEL = existing.parent_dev_mps_id || null;
    // PATCH 2026-10-08: per-approver list for the Create Revision card (team info comes from GET /api/mps/:id)
    REV_APPROVERS = d.approvals
      .filter((a) => a.revision_round === existing.current_revision_number && a.pic_user_id)
      .map((a) => ({
        dept_id: a.dept_id, dept_name: a.dept_name, pic_user_id: a.pic_user_id,
        full_name: a.pic_name, sso_username: a.pic_sso, status: a.status,
        team_id: a.pic_team_id || null, team_name: a.pic_team_name || "",
      }));
  }
  if (!editId && !AUTOSAVE_ID) {
    try { nextNumberPreview = (await api("/api/mps/next-number")).next_number; } catch (_) {}
  }

  const v = (k, dflt = "") => esc(existing ? (existing[k] ?? dflt) : dflt);
  const codeShort = existing ? String(existing.ticket_code).replace(new RegExp(`^${CODE_PREFIX}`), "") : "";
  const notDraft = editId && EDITING_STATUS !== "DRAFT";
  const isReflect = editId && EDITING_STATUS === "REFLECT";
  const codePlaceholder = existing ? "" : (nextNumberPreview ? `auto: ${nextNumberPreview}` : "auto-assigned on save");
  const stageVal = existing ? String(existing.stage || "").toUpperCase() : "";
  const pnVal = existing ? (existing.part_no || "") : (presetPn || "");

  render(`
  ${copyId ? `<div class="banner info"><span class="ico">📋</span> Copying <b>${esc(existing.ticket_code)}</b> — everything is pre-filled and
      editable. It will be saved as a <b>new</b> MPS with a new number; all approvals start again as PENDING.</div>` : ""}
  <div class="card">
    <div class="flex-between"><div></div><span id="autosaveStamp" class="muted"></span></div>
    <div class="row">
      <div class="field"><label>MPS No</label>
        <div class="prefixed"><span class="prefix">${CODE_PREFIX}</span><input id="cCode" placeholder="${esc(codePlaceholder)}" value="${esc(codeShort)}"></div>
        <div class="muted" style="margin-top:5px">${editId ? "Must be unique." : "Assigned automatically — leave blank unless you need a specific number for a special case."}</div></div>
      <div class="field"><label class="req">P/N</label>
        <input id="cPn" list="pnList" placeholder="e.g. MFL05904571" value="${esc(pnVal)}" autocomplete="off">
        <datalist id="pnList">${PN_LOOKUP.map((p) => `<option value="${esc(p.part_no)}">${esc(p.tech_spec || "")}</option>`).join("")}</datalist>
        <div class="muted pn-hint" id="pnHint" style="margin-top:5px"></div></div>
      <div class="field"><label class="req">Stage</label>
        <select id="cStage">
          <option value="" ${!stageVal ? "selected" : ""}>— select —</option>
          <option value="DV" ${stageVal === "DV" ? "selected" : ""}>DV (Development)</option>
          <option value="MP" ${stageVal === "MP" ? "selected" : ""}>MP (Mass Production)</option>
        </select></div>
      <div class="field hidden" id="parentWrap"><label class="req">Parent Dev MPS</label>
        <select id="cParent"><option value="">—</option></select>
        <div class="muted" id="parentNote" style="margin-top:5px"></div></div>
    </div>
    <div class="row">
      <div class="field"><label class="req">Model</label>
        <input id="cModel" list="modelList" placeholder="e.g. QNED86" value="${v("model_name")}">
        <datalist id="modelList">${models.models.map((m) => `<option value="${esc(m.model_name)}">`).join("")}</datalist></div>
      <div class="field"><label>Year</label>
        <input id="cYear" list="optYear" placeholder="e.g. 26Y" value="${v("year")}"><datalist id="optYear"></datalist></div>
      <div class="field"><label class="req">Manual Type</label>
        <input id="cType" list="optManualType" placeholder="e.g. QSG" value="${v("manual_type","QSG")}"><datalist id="optManualType"></datalist></div>
      <div class="field"><label>Language</label>
        <input id="cLang" list="optLanguage" placeholder="e.g. ENGLISH-US" value="${v("language")}"><datalist id="optLanguage"></datalist></div>
    </div>
    <div class="row">
      <div class="field"><label class="req">Region</label>
        <input id="cRegion" list="optRegion" placeholder="e.g. Asia/Hongkong, EU" value="${v("region")}"><datalist id="optRegion"></datalist></div>
      <div class="field"><label>ECO No.</label><input id="cEco" placeholder="e.g. EKLQ900329" value="${v("eco_no")}"></div>
      <div class="field"><label>Due Date</label>
        <input type="date" id="cDue" value="${existing && existing.due_date ? String(existing.due_date).slice(0,10) : ""}"></div>
      <div class="field"><label>Jira Link (optional)</label><input id="cJira" placeholder="https://internal.example.local/browse/MPS-XXXX" value="${v("jira_link")}"></div>
    </div>
    <div class="field"><label>Title</label><input id="cTitle" value="${v("title")}">
      <label class="check-inline" style="margin-top:6px"><input type="checkbox" id="cTitleManual" ${existing && existing.title_manual ? "checked" : ""}>
        <span class="muted">Edit title manually (otherwise it is generated from the fields above; the [REVxx] part follows the Rev you enter under Documents)</span></label></div>
  </div>

  <div class="card"><h3>Description</h3>
    <div class="muted" style="margin-bottom:10px">Supports formatting, tables, links, pasted images, colored marker boxes on images, and reusable templates.</div>
    <div id="descEditor"></div></div>

  <div class="card"><div class="flex-between"><h3 style="margin:0">Documents</h3>
      <button type="button" class="btn sm" onclick="addDoc()">＋ Add row</button></div>
    <div class="muted" style="margin:6px 0 12px">At least one document with a <b>file name</b> and <b>file link</b> is required to submit.
      Paste the Jira file link and the file name is filled in automatically (still editable). The title's [REVxx] follows this Rev field.</div>
    <div id="docList"></div></div>

  <div class="card"><div class="flex-between"><h3 style="margin:0">Related MPS</h3>
      <button type="button" class="btn sm" onclick="addRel()">＋ Add related</button></div>
    <div class="muted" style="margin:6px 0 0">Category tells readers why it is related (e.g. different region, different model series) — pick one or type a new one.</div>
    <datalist id="optRelCat"></datalist>
    <div id="relList" style="margin-top:10px"></div></div>

  <div class="card">
    <div class="flex-between"><h3 style="margin:0">Approval Assignment</h3>
      <div class="flex"><button type="button" class="btn sm" id="btnImportAssign">📋 Paste / Import Excel</button>
        <button type="button" class="btn sm primary" id="btnAddDept">＋ Add Department</button></div></div>
    <div class="muted" style="margin:8px 0 12px">Only departments you add here require approval for this ticket.
      Each may have several approvers — <b>all of them must approve</b>.</div>
    ${notDraft ? `<div class="muted" style="margin-bottom:10px;padding:8px 12px;background:var(--surface-2);border-radius:7px">
        ℹ️ This ticket is already <b>${esc(EDITING_STATUS)}</b>: you can <b>add</b> approvers here; to remove one use <b>Action → Remove Approval</b> on the MPS page (comment required), and
        the changes are saved when you click <b>Save changes</b>.</div>` : ""}
    <div id="assignBody"></div>
  </div>

  <div class="card"><h3>Final Approval</h3>
    <div class="muted" style="margin-bottom:12px">Only people registered with the <b>Part Leader</b> role (Users &amp; Departments) appear here.
      Sequential: every <b>1st approver</b> must approve before the <b>2nd approvers</b> are notified.</div>
    <div class="row" style="margin-bottom:12px">
      <div class="field" style="margin:0"><label>Add final approver</label><div id="finalPicker"></div></div>
      <div class="field" style="margin:0"><label>Stage</label><select id="fAddStage">
          <option value="1">1st approver</option><option value="2">2nd approver</option></select></div>
    </div>
    <div class="table-wrap"><table><thead><tr><th>Approver</th><th style="width:180px">Stage</th><th style="width:60px"></th></tr></thead>
      <tbody id="finalBody"></tbody></table></div>
  </div>

  ${isReflect ? `
  <div class="card" style="border:2px solid var(--warn)">
    <h3>🔁 Create Revision</h3>
    <div class="muted" style="margin-bottom:12px">This ticket is in <b>REFLECT</b>. Everyone who answered NG must re-approve —
      for each person choose whether only that <b>PIC</b>, the <b>PIC's team</b> or the <b>whole department</b> re-approves.
      Tick other approvers only if they should re-approve too. Then describe what changed and use <b>Save &amp; Create Revision</b> below.</div>
    <div id="revApprList">${revApprHtml()}</div>
    <div class="muted" id="revSummary" style="margin-top:6px"></div>
    <div class="field" style="margin-top:14px"><label>Reason / what changed</label>
      <input id="revReason" placeholder="e.g. dimension table corrected"></div>
  </div>` : ""}

  <div class="flex" style="margin-bottom:30px">
    ${isReflect
      ? `<button class="btn primary" id="btnRevisionSave">🔁 Save &amp; Create Revision</button>`
      : `<button class="btn" id="btnDraft">${editId ? "Save changes" : "Save as Draft"}</button>
         ${!editId || (existing && existing.status === "DRAFT") ? `<button class="btn primary" id="btnSubmit">Submit for Approval</button>` : ""}`}
    ${editId ? `<a class="btn" href="${mpsHash(existing)}">Cancel</a>` : copyId ? `<a class="btn" href="${mpsHash(existing)}">Cancel</a>` : ""}
  </div>`);

  AUTOSAVE_SUPPRESS = true;
  EDITOR = window.createEditor($("#descEditor"), existing ? existing.description : "", { templates: true });
  paintDocs(); paintRel(); paintAssign(); paintFinals(); wireRelPicker();
  await loadOptionDatalists();
  paintPnHint();
  await refreshParentOptions(editId);
  AUTOSAVE_SUPPRESS = false;

  mountPicker($("#finalPicker"), {
    placeholder: "Search Part Leader…",
    fetchFn: async (query) => {
      const r = await api(`/api/meta/users?role=PART_LEADER&search=${encodeURIComponent(query)}&limit=15`);
      if (!r.users.length) return [{ id: 0, label: "No Part Leader registered yet", sub: "Add one in Users & Departments", raw: null }];
      return r.users.map((u) => ({ id: u.id, label: u.full_name, sub: u.sso_username, raw: u }));
    },
    onPick: (item) => {
      if (!item.raw) return;
      const stage = Number($("#fAddStage").value) || 1;
      if (FINALS.some((f) => f.user_id === item.raw.id && f.stage === stage)) return toast("Already in this stage", true);
      FINALS.push({ user_id: item.raw.id, stage, full_name: item.raw.full_name, sso_username: item.raw.sso_username });
      paintFinals(); markDirty();
    },
  });

  $("#btnAddDept").onclick = openAddDeptModal;
  $("#btnImportAssign").onclick = openImportAssignModal;

  if ($("#revApprList")) {
    $$("#revApprList .rev-row").forEach(wireRevRow);
    revPaintSummary();
  }
  ["cType", "cModel", "cYear", "cStage", "cRegion"].forEach((id) => {
    $("#" + id).addEventListener("input", () => { autoTitle(); markDirty(); });
    $("#" + id).addEventListener("change", () => { autoTitle(); markDirty(); });
  });
  ["cCode", "cLang", "cEco", "cDue", "cJira", "cTitle"].forEach((id) => {
    $("#" + id).addEventListener("input", markDirty);
    $("#" + id).addEventListener("change", markDirty);
  });
  $("#cStage").addEventListener("change", () => refreshParentOptions(editId));
  let pnTimer = null;
  $("#cPn").addEventListener("input", () => {
    paintPnHint();
    clearTimeout(pnTimer);
    pnTimer = setTimeout(() => { PARENT_SEL = null; refreshParentOptions(editId); }, 350);
  });
  $("#cParent").addEventListener("change", () => { PARENT_SEL = $("#cParent").value ? Number($("#cParent").value) : null; markDirty(); });

  $("#cTitleManual").onchange = () => { $("#cTitle").readOnly = !$("#cTitleManual").checked; if (!$("#cTitleManual").checked) autoTitle(); markDirty(); };
  $("#cTitle").readOnly = !$("#cTitleManual").checked;
  if (!existing || !existing.title_manual) autoTitle();

  // Point 6 (live update) + point 8 (auto file name from Jira link)
  $("#docList").addEventListener("input", (e) => {
    if (e.target.classList.contains("d-rev")) autoTitle();
    if (e.target.classList.contains("d-filelink")) {
      const row = e.target.closest(".doc-row");
      const fileInput = row && row.querySelector(".d-file");
      if (fileInput && !fileInput.value.trim()) {
        const derived = deriveFileNameFromLink(e.target.value);
        if (derived) fileInput.value = derived;
      }
    }
  });

  $("#view").addEventListener("input", markDirty);
  $("#view").addEventListener("change", markDirty);

  const gather = () => {
    const approvals = [];
    Object.entries(ASSIGN).forEach(([deptId, list]) => list.forEach((u) => approvals.push({ dept_id: Number(deptId), pic_user_id: u.id })));
    const stage = $("#cStage").value;
    return {
      ticket_code: $("#cCode").value, part_no: normPn($("#cPn").value),
      stage, parent_dev_mps_id: stage === "MP" ? (PARENT_SEL || null) : null,
      model_name: $("#cModel").value.trim(), year: $("#cYear").value.trim(),
      manual_type: $("#cType").value.trim(), language: $("#cLang").value.trim(),
      region: $("#cRegion").value.trim(), eco_no: $("#cEco").value.trim(), due_date: $("#cDue").value || null,
      jira_link: $("#cJira").value.trim(), title: $("#cTitle").value.trim(), title_manual: $("#cTitleManual").checked,
      description: EDITOR.getHTML(), documents: collectDocs(), related: collectRel(), approvals,
      final_approvers: FINALS.map((f) => ({ user_id: f.user_id, stage: f.stage })),
      copied_from: copyId && existing ? existing.ticket_code : undefined,
    };
  };
  GATHER_FORM = gather;

  const submitProblem = (b) => {
    if (!b.part_no) return "P/N is required";
    if (!b.stage) return "Stage (DV or MP) is required";
    if (b.stage === "MP" && !b.parent_dev_mps_id) return "Select the parent Dev MPS for this MP MPS";
    if (!b.model_name) return "Model is required";
    if (!b.manual_type) return "Manual Type is required";
    if (!b.region) return "Region is required";
    const docs = b.documents.filter((d) => !docIsBlank(d));
    if (!docs.length) return "Add at least one document with a file name and file link";
    if (docs.some((d) => !String(d.file_label).trim() || !String(d.file_link).trim())) return "Every document row needs both a file name and a file link";
    if (!b.approvals.length) return "Assign at least one department approver";
    if (!b.final_approvers.length) return "Assign at least one final approver";
    return "";
  };

  const save = async (submit) => {
    const b = gather();
    const targetId = editId || AUTOSAVE_ID;
    if (submit) { const p = submitProblem(b); if (p) return toast(p, true); }
    try {
      if (b.model_name) api("/api/meta/models", { method: "POST", body: { model_name: b.model_name } }).catch(() => {});
      rememberOption("YEAR", b.year); rememberOption("MANUAL_TYPE", b.manual_type);
      rememberOption("LANGUAGE", b.language); rememberOption("REGION", b.region);
      b.related.forEach((r) => rememberOption("RELATED_CATEGORY", r.category));

      if (targetId) {
        await api("/api/mps/" + targetId, { method: "PUT", body: b });
        if (submit) await api(`/api/mps/${targetId}/submit`, { method: "POST" });
        AUTOSAVE_DIRTY = false;
        toast(submit ? "Submitted for approval" : "Saved");
        location.hash = `#/mps/${targetId}`;
      } else {
        const r = await api("/api/mps", { method: "POST", body: { ...b, submit: submit ? 1 : 0 } });
        AUTOSAVE_DIRTY = false;
        toast(submit ? "Submitted for approval" : `Saved as draft (${r.ticket.ticket_code})`);
        location.hash = r.ticket ? mpsHash(r.ticket) : "#/list";
      }
      refreshCounts();
    } catch (e) { toast(e.message, true); }
  };
  if ($("#btnDraft")) $("#btnDraft").onclick = () => save(false);
  if ($("#btnSubmit")) $("#btnSubmit").onclick = () => save(true);

  if ($("#btnRevisionSave")) {
    $("#btnRevisionSave").onclick = async () => {
      const resetItems = revCollect();
      if (!resetItems.length) return toast("Select at least one approver that must re-approve", true);
      const b = gather();
      b.related.forEach((r) => rememberOption("RELATED_CATEGORY", r.category));
      try {
        await api(`/api/mps/${editId}/revision`, { method: "POST", body: {
          ...b, reset_items: resetItems, reason: $("#revReason").value,
          triggered_by: EDITING_STATUS === "REFLECT" ? "DEPT_NG" : "PART_LEADER_REJECT",
        } });
        AUTOSAVE_DIRTY = false;
        toast("Revision created — re-approval requested");
        location.hash = `#/mps/${editId}`;
        refreshCounts();
      } catch (e) { toast(e.message, true); }
    };
  }

  AUTOSAVE_ENABLED = true;
}

/* ---------------------------------------------------------- view: DETAIL */
let DETAIL_HISTORY = [];
let DETAIL_REVISIONS = [];

const HISTORY_ACTION_LABEL = { ADMIN_REJECT: "Rejected (Administrator override)", REAPPROVE_REQUEST: "Re-approval requested", FINAL_REVOKE: "Final approval revoked", FILE_UPDATE: "File updated (bulk per P/N)" };
const labelForAction = (a) => HISTORY_ACTION_LABEL[a] || a;

async function viewDetail(idOrCode) {
  setPage("MPS Detail");
  loading();
  const d = await api("/api/mps/" + idOrCode);
  const t = d.ticket;
  DETAIL_HISTORY = d.history;
  DETAIL_REVISIONS = d.revisions;

  const cur = d.approvals.filter((a) => a.revision_round === t.current_revision_number);
  const finals = d.final_approvers.filter((f) => f.revision_round === t.current_revision_number);
  const mine = ME && t.created_by === ME.id;
  const canManage = mine || has("ADMIN");
  const allOk = cur.length > 0 && cur.every((a) => a.status === "OK");
  const ticketLive = ["OPEN", "REFLECT"].includes(t.status);
  const stage = String(t.stage || "").toUpperCase();

  const docs = d.documents.map((x) => `<tr><td>${esc(x.event_type)}</td>
      <td>${esc(x.revision_number)}</td>
      <td>${linkOr(x.file_label, x.file_link)}</td><td class="muted">${esc(x.remarks)}</td><td>${esc(x.buyer_region)}</td></tr>`
  ).join("") || `<tr><td colspan="5" class="muted">No documents listed.</td></tr>`;

  const related = d.related.map((r) => `<tr><td class="mono">${esc(r.related_no || "—")}</td>
      <td>${esc(r.related_title || "—")}</td>
      <td>${r.category ? `<span class="chip">${esc(r.category)}</span>` : `<span class="muted">—</span>`}</td>
      <td>${linkOr("Open ticket", r.related_link)}</td></tr>`
  ).join("") || `<tr><td colspan="4" class="muted">No related MPS.</td></tr>`;

  const byDept = new Map();
  cur.forEach((a) => { if (!byDept.has(a.dept_id)) byDept.set(a.dept_id, { name: a.dept_name, rows: [] }); byDept.get(a.dept_id).rows.push(a); });

  const apprHtml = [...byDept.values()].map((g) => g.rows.map((a, i) => {
      const isOwn = !!(ME && a.pic_user_id === ME.id);
      const canRm = a.status === "PENDING" && ["OPEN", "REFLECT", "RESOLVED"].includes(t.status) && canManage; // PATCH 2026-11-03 approval-flow
        const canAct = (a.status === "PENDING" && ticketLive && (isOwn || has("ADMIN"))) || canRm;
      const ctx = esc(JSON.stringify({
        ticket_code: t.ticket_code, dept_name: g.name, own: isOwn,
        pic_user_id: a.pic_user_id, pic_name: a.pic_name || a.pic_sso || "",
      }));
      return `
      <tr>${i === 0 ? `<td rowspan="${g.rows.length}"><b>${esc(g.name)}</b></td>` : ""}
        <td>${esc(a.pic_name || a.pic_sso || "—")}${isOwn ? ` <span class="chip">you</span>` : ""}</td>
        <td><span class="pill ${a.status}">${a.status}</span></td>
        <td>${canAct
          ? `<button class="btn sm primary" onclick='openApprovalAction(${a.id}, ${ctx}, ${canRm ? 1 : 0}, ${has("ADMIN") ? 1 : 0})'>⚡ Action</button>`
          : `<span class="muted">—</span>`}</td>
        <td class="muted">${a.comment ? `<div class="rich-view">${a.comment}</div>` : ""}</td>
        <td class="muted">${fdt(a.responded_at)}
          ${a.is_delegated ? `<br><span class="chip">by ${esc(a.responded_by_name||"")} on behalf of ${esc(a.delegate_from_name||"")}</span>` : ""}</td>
        <td>${a.status === "PENDING" && a.pic_user_id ? `<button class="btn sm" onclick="notifyOne(${t.id},${a.pic_user_id},'${esc(a.pic_name||"")}')">🔔 Notify</button>` : ""}</td>
      </tr>`;
  }).join("")).join("") || `<tr><td colspan="7" class="muted">No approvers assigned.</td></tr>`;

  const stageRows = [1, 2].map((s) => {
    const rows = finals.filter((f) => f.stage === s);
    if (!rows.length) return "";
    const active = t.status === "RESOLVED" && t.final_stage === s;
    return `<tr class="stage-band"><td colspan="6"><b>Stage ${s}</b> — ${s === 1 ? "1st approver(s)" : "2nd approver(s)"}
        ${active ? `<span class="pill PENDING">IN PROGRESS</span>` : t.final_stage > s ? `<span class="pill OK">DONE</span>` : `<span class="pill DRAFT">WAITING</span>`}
      </td></tr>` + rows.map((f) => {
        const isOwn = !!(ME && f.user_id === ME.id);
        const canRmF = f.status === "PENDING" && ["OPEN", "REFLECT", "RESOLVED"].includes(t.status) && canManage; // PATCH 2026-11-03 approval-flow
          const canAct = (active && f.status === "PENDING" && (isOwn || has("ADMIN"))) || canRmF;
        const canRevokeFinal = t.status === "REFLECT" && f.status === "NG" && (isOwn || has("ADMIN")); // PATCH 2026-10-19
        const ctx = esc(JSON.stringify({ ticket_code: t.ticket_code, own: isOwn, user_id: f.user_id, stage: f.stage, approver_name: f.full_name }));
        return `<tr>
        <td>${esc(f.full_name)} <span class="muted mono">${esc(f.sso_username)}</span>${isOwn ? ` <span class="chip">you</span>` : ""}
          ${f.overridden_by_name ? `<br><span class="chip">rejected by Administrator ${esc(f.overridden_by_name)}</span>` : ""}</td>
        <td><span class="pill ${f.status}">${f.status}</span></td>
        <td>${canAct
          ? `<button class="btn sm primary" onclick='openFinalAction(${t.id}, ${ctx}, ${canRmF ? 1 : 0}, ${has("ADMIN") ? 1 : 0}, ${active ? 1 : 0})'>⚡ Action</button>`
          : (canRevokeFinal ? `<button class="btn sm" onclick="revokeFinal(${t.id},${f.user_id})">↺ Revoke NG</button>` : `<span class="muted">—</span>`)}</td>
        <td class="muted">${f.comment ? `<div class="rich-view">${f.comment}</div>` : ""}</td>
        <td class="muted">${fdt(f.responded_at)}</td>
        <td>${f.status === "PENDING" && active ? `<button class="btn sm" onclick="notifyOne(${t.id},${f.user_id},'${esc(f.full_name)}')">🔔 Notify</button>` : ""}</td>
      </tr>`;
      }).join("");
  }).join("") || `<tr><td colspan="6" class="muted">No final approver assigned.</td></tr>`;

  const revs = d.revisions.map((r) => `<div class="ev" style="cursor:pointer" onclick="viewOldRevision(${t.id},${r.revision_number})">
      <b>${apprvRev(r.revision_number)}</b> — ${esc(r.triggered_by)} <span class="muted">(view old MPS ↗)</span>
      <div class="muted">${esc(r.reason || "")} · ${fdt(r.created_at)} · ${esc(r.created_by_name||"")}</div></div>`
  ).join("") || `<div class="muted">No revisions yet.</div>`;

  const hist = d.history.slice(0, 25).map((h, i) => `<div class="ev"><b>${esc(labelForAction(h.action))}</b>
      ${h.from_status ? `${esc(h.from_status)} → ${esc(h.to_status)}` : esc(h.to_status)} ${h.dept_name ? ` · ${esc(h.dept_name)}` : ""}
      <div class="muted">${esc(h.user_name||"")} · ${fdt(h.created_at)}
        ${h.comment ? ` · <a href="#" onclick="viewHistoryComment(${i});return false">View details</a>` : ""}</div></div>`
  ).join("") || `<div class="muted">No approval activity yet.</div>`;

  const parentHtml = stage === "MP"
    ? (t.parent_dev_mps_id
        ? `<a href="#/mps/${(t.parent_dev_code||t.parent_dev_mps_id).toLowerCase()}" class="mono">${esc(t.parent_dev_code)}</a> <span class="pill ${t.parent_dev_status}">${t.parent_dev_status}</span>`
        : `<span class="chip warn">Not linked</span>`)
    : "";
  const childrenCard = stage === "DV" && d.mp_children.length ? `
    <div class="card"><h3>MP MPS from this Dev MPS (${d.mp_children.length})</h3><div class="table-wrap"><table>
      <thead><tr><th>MPS No</th><th>Title</th><th>Status</th><th>Due</th></tr></thead>
      <tbody>${d.mp_children.map((c) => `<tr class="clickable-row" onclick="location.hash='${mpsHash(c)}'">
        <td class="mono">${esc(c.ticket_code)}</td><td>${esc(c.title || "")}</td>
        <td><span class="pill ${c.status}">${c.status}</span></td><td>${fdate(c.due_date)}</td></tr>`).join("")}</tbody>
    </table></div></div>` : "";

  let actions = "";
  if (canManage) {
    if (t.status === "DRAFT") { actions += `<a class="btn" href="#/edit/${t.id}">Edit</a>`; actions += `<button class="btn primary" id="aSubmit">Submit for Approval</button>`; }
    else actions += `<a class="btn" href="#/edit/${t.id}">Edit</a>`;
    if (t.status === "OPEN" && allOk) actions += `<button class="btn ok" id="aResolve">Resolve (request to close)</button>`;
    if (t.status === "REFLECT") actions += `<a class="btn primary" href="#/edit/${t.id}">🔁 Create Revision</a>`;
    if (!["CLOSED", "DRAFT"].includes(t.status)) actions += `<button class="btn" id="aStop">Stop Progress</button>`;
    if (!["CLOSED", "DRAFT"].includes(t.status)) actions += `<button class="btn" id="aNotifyAll">🔔 Notify pending</button>`;
  }
  if (isPic()) actions += `<a class="btn" href="#/create?copy=${t.id}" title="Create a new MPS pre-filled from this one">📋 Copy MPS</a>`;
  actions += `<button class="btn" onclick="window.print()" title="Print or save as PDF (Ctrl+P)">🖨️ Print</button>`;
  if (has("ADMIN")) actions += `<button class="btn danger" id="aDelete">🗑 Delete</button>`;

  render(`
  <div class="card">
    <div class="flex-between">
      <div><h3 style="margin:0">${esc(t.ticket_code)} ${copyLinkBtn(t)} <span class="pill ${t.status}">${t.status}</span></h3>
        <div class="muted">${esc(t.title || "")}</div></div>
      <div class="flex no-print" style="flex-wrap:wrap">${t.jira_link ? `<a class="btn" href="${esc(safeUrl(t.jira_link))}" target="_blank" rel="noopener">Open Jira Ticket ↗</a>` : ""}${actions}</div>
    </div>
    <div class="row" style="margin-top:16px">
      <div><label>P/N</label><div><b class="mono">${esc(t.part_no || "—")}</b>
        ${t.part_tech_spec ? `<div class="muted" style="font-size:11.5px">${esc(t.part_tech_spec)}</div>` : ""}</div></div>
      <div><label>Stage</label><div>${esc(stage || "—")}</div></div>
      ${stage === "MP" ? `<div><label>Parent Dev MPS</label><div>${parentHtml}</div></div>` : ""}
      <div><label>Model</label><div><b>${esc(t.model_name)}</b></div></div>
      <div><label>Year</label><div>${esc(t.year || "—")}</div></div>
      <div><label>Manual Type / Language</label><div>${esc(t.manual_type||"—")} / ${esc(t.language||"—")}</div></div>
      <div><label>Region</label><div>${esc(t.region || "—")}</div></div>
      <div><label>ECO No.</label><div>${esc(t.eco_no || "—")}</div></div>
      <div><label>Due Date</label><div>${fdate(t.due_date)}</div></div>
      <div><label>Approval Rev</label><div><b>${apprvRev(t.current_revision_number)}</b></div></div>
      <div><label>Manual PIC</label><div>${esc(t.created_by_name || "—")}</div></div>
      <div><label>First Response</label><div>${fdt(t.first_response_at)}</div></div>
    </div>
    ${t.description ? `<div class="desc-box"><div class="desc-label">Description</div><div class="rich-view">${t.description}</div></div>` : ""}
  </div>

  ${childrenCard}

  <div class="card"><h3>Documents</h3><div class="table-wrap"><table>
    <thead><tr><th>Event</th><th>Rev</th><th>File</th><th>Remarks</th><th>Buyer Suffix</th></tr></thead>
    <tbody>${docs}</tbody></table></div></div>

  <div class="card"><h3>Related MPS</h3><div class="table-wrap"><table>
    <thead><tr><th>MPS No</th><th>Title</th><th>Category</th><th>Link</th></tr></thead><tbody>${related}</tbody></table></div></div>

  <div class="card"><h3>Approval Matrix — ${apprvRev(t.current_revision_number)}</h3>
    <div class="muted no-print" style="margin-bottom:8px">Use the <b>Action</b> column to approve, reject, or reassign an item to someone else.
      Administrators may reject anyone's pending item.</div>
    <div class="table-wrap"><table>
      <thead><tr><th>Department</th><th>PIC</th><th>Status</th><th>Action</th><th>Comment</th><th>Responded</th><th>Notify</th></tr></thead>
      <tbody>${apprHtml}</tbody></table></div></div>

  <div class="card"><h3>Final Approval</h3><div class="table-wrap"><table>
      <thead><tr><th>Approver</th><th>Status</th><th>Action</th><th>Comment</th><th>Responded</th><th>Notify</th></tr></thead>
      <tbody>${stageRows}</tbody></table></div></div>

  <div class="row no-print">
    <div class="card"><h3>Revision History</h3><div class="muted" style="margin-bottom:8px">Click an entry to see the MPS as it looked before that revision.</div><div class="timeline">${revs}</div></div>
    <div class="card"><h3>Approval Activity</h3><div class="timeline">${hist}</div></div>
  </div>`);

  if ($("#aSubmit")) $("#aSubmit").onclick = async () => { try { await api(`/api/mps/${t.id}/submit`, { method: "POST" }); toast("Submitted"); viewDetail(t.id); refreshCounts(); } catch (e) { toast(e.message, true); } };
  if ($("#aResolve")) $("#aResolve").onclick = async () => { try { await api(`/api/mps/${t.id}/resolve`, { method: "POST" }); toast("Resolved — waiting for final approval"); viewDetail(t.id); } catch (e) { toast(e.message, true); } };
  if ($("#aStop")) $("#aStop").onclick = async () => { if (!confirm("Return this ticket to OPEN?")) return; try { await api(`/api/mps/${t.id}/stop-progress`, { method: "POST" }); toast("Back to OPEN"); viewDetail(t.id); } catch (e) { toast(e.message, true); } };
  if ($("#aDelete")) $("#aDelete").onclick = async () => {
    const warn = stage === "DV" && d.mp_children.length ? `\n\n${d.mp_children.length} MP MPS linked to it will become "No parent Dev MPS".` : "";
    if (!confirm(`Permanently delete ${t.ticket_code}? This cannot be undone.${warn}`)) return;
    try { await api(`/api/mps/${t.id}`, { method: "DELETE" }); toast("Deleted"); location.hash = "#/list"; } catch (e) { toast(e.message, true); }
  };
  if ($("#aNotifyAll")) $("#aNotifyAll").onclick = () => openNotifyModal(t.id, null, null);
}

window.viewHistoryComment = (i) => {
  const h = DETAIL_HISTORY[i];
  if (!h) return;
  openRichModal(`${labelForAction(h.action)} — ${h.user_name || ""} (${fdt(h.created_at)})`, h.comment);
};

window.viewOldRevision = async (mpsId, revNumber) => {
  try {
    const d = await api(`/api/mps/${mpsId}/revision/${revNumber}`);
    const snap = d.revision.snapshot || {};
    const docsHtml = (snap.documents || []).map((x) => `<tr><td>${esc(x.event_type)}</td>
        <td>${esc(x.revision_number)}</td>
        <td>${linkOr(x.file_label, x.file_link)}</td><td class="muted">${esc(x.remarks)}</td></tr>`).join("")
      || `<tr><td colspan="4" class="muted">No documents in this snapshot.</td></tr>`;
    const apprHtml = d.approvals.map((a) => `<tr><td><b>${esc(a.dept_name)}</b></td><td>${esc(a.pic_name||a.pic_sso||"—")}</td>
        <td><span class="pill ${a.status}">${a.status}</span></td>
        <td class="muted">${a.comment ? `<div class="rich-view">${a.comment}</div>` : ""}</td></tr>`).join("")
      || `<tr><td colspan="4" class="muted">No approval data for that round.</td></tr>`;
    const finalHtml = d.final_approvers.map((f) => `<tr><td>${esc(f.full_name)}</td><td>${f.stage}</td>
        <td><span class="pill ${f.status}">${f.status}</span></td></tr>`).join("")
      || `<tr><td colspan="3" class="muted">No final approver data for that round.</td></tr>`;

    modal(`${apprvRev(d.old_round)} — MPS as it looked before ${apprvRev(revNumber)}`, `
      <div class="field"><label>Title</label><div>${esc(snap.title || "—")}</div></div>
      <div class="field"><label>P/N / Model / ECO / Due</label><div>${esc(snap.part_no||"—")} · ${esc(snap.model_name||"—")} · ${esc(snap.eco_no||"—")} · ${fdate(snap.due_date)}</div></div>
      ${snap.description ? `<div class="desc-box"><div class="desc-label">Description</div><div class="rich-view">${snap.description}</div></div>` : ""}
      <div class="field"><label>Documents</label><div class="table-wrap"><table>
        <thead><tr><th>Event</th><th>Rev</th><th>File</th><th>Remarks</th></tr></thead>
        <tbody>${docsHtml}</tbody></table></div></div>
      <div class="field"><label>Approval Matrix (${apprvRev(d.old_round)})</label><div class="table-wrap"><table>
        <thead><tr><th>Department</th><th>PIC</th><th>Status</th><th>Comment</th></tr></thead>
        <tbody>${apprHtml}</tbody></table></div></div>
      <div class="field"><label>Final Approval (${apprvRev(d.old_round)})</label><div class="table-wrap"><table>
        <thead><tr><th>Approver</th><th>Stage</th><th>Status</th></tr></thead>
        <tbody>${finalHtml}</tbody></table></div></div>
      <div class="flex" style="margin-top:14px"><button class="btn" onclick="closeModal()">Close</button></div>`,
      null, true);
  } catch (e) { toast(e.message, true); }
};

window.notifyOne = (mpsId, userId, name) => openNotifyModal(mpsId, userId, name);
async function openNotifyModal(mpsId, userId, name) {
  let list = [];
  if (!userId) { try { list = (await api(`/api/mps/${mpsId}/pending-approvers`)).rows; } catch (_) {} }
  const who = userId ? `<p>Send a reminder to <b>${esc(name || "this approver")}</b>.</p>`
    : list.length ? `<p>Send a reminder to everyone still pending:</p>
         <div class="check-list" id="nTargets">${list.map((r) => `<label class="check-item sel">
              <input type="checkbox" value="${r.user_id}" checked><span>${esc(r.full_name || r.sso_username)}<br>
                <span class="muted">${esc(r.scope)}</span></span></label>`).join("")}</div>`
      : `<p class="muted">Nobody is pending on this ticket right now.</p>`;

  modal("Send reminder", `${who}
    <div class="field" style="margin-top:14px"><label>Channel</label>
      <label class="check-item sel" style="margin-bottom:8px"><input type="checkbox" id="chEmail" checked><span>E-mail</span></label>
      <label class="check-item sel"><input type="checkbox" id="chTeams" checked><span>Microsoft Teams</span></label>
      <div class="muted" style="margin-top:8px">Each person's own notification preference still applies.</div></div>
    <div class="field"><label>Extra message (optional)</label><textarea id="nMsg" placeholder="e.g. Please review before Friday"></textarea></div>
    <div class="flex"><button class="btn primary" id="nGo">Send reminder</button><button class="btn" onclick="closeModal()">Cancel</button></div>`,
    () => {
      $$("#nTargets .check-item").forEach((el) => { const cb = $("input", el); cb.onchange = () => el.classList.toggle("sel", cb.checked); });
      $("#nGo").onclick = async () => {
        const channels = []; if ($("#chEmail").checked) channels.push("EMAIL"); if ($("#chTeams").checked) channels.push("TEAMS");
        if (!channels.length) return toast("Pick at least one channel", true);
        const ids = userId ? [userId] : $$("#nTargets input:checked").map((x) => Number(x.value));
        if (!ids.length) return toast("Pick at least one person", true);
        try {
          const r = await api(`/api/mps/${mpsId}/notify`, { method: "POST", body: { user_ids: ids, channels, message: $("#nMsg").value } });
          const okCount = r.sent.filter((s) => s.email || s.teams).length;
          const failed = r.sent.length - okCount;
          closeModal();
          toast(failed ? `Sent to ${okCount}; ${failed} could not be delivered — check Notification settings / SMTP.` : `Reminder sent to ${okCount} person(s).`, failed > 0);
        } catch (e) { toast(e.message, true); }
      };
    });
}

/* ------------------------------------------------------- view: APPROVALS */
async function viewApprovals(bucket) {
  const titles = { pending: "My Approvals", urgent: "Urgent / Overdue", done: "History" };
  setPage(titles[bucket] || "My Approvals");
  loading();
  const d = await api("/api/approvals/mine?bucket=" + bucket);
  const tabs = `<div class="tabs">
    <a class="tab ${bucket==="urgent"?"active":""}" href="#/urgent">Urgent (${COUNTS.urgent})</a>
    <a class="tab ${bucket==="pending"?"active":""}" href="#/approvals">Pending (${COUNTS.pending})</a>
    <a class="tab ${bucket==="done"?"active":""}" href="#/history">Done (${COUNTS.done})</a></div>`;

  if (!d.rows.length) return render(tabs + `<div class="empty"><div class="ico">✓</div>Nothing here. You're all caught up.</div>`);

  const hint = bucket === "pending"
    ? `<div class="muted" style="margin-bottom:12px">Click any card to open the ticket — approve or reject from its
         <b>Approval Matrix</b>. Use <b>Reassign</b> here to hand an item to someone else.</div>`
    : "";

  const cards = d.rows.map((r, i) => {
    const cls = r.status !== "PENDING" ? "done" : r.is_urgent || r.is_overdue ? "urgent" : "pending";
    const flag = `<span class="pill ${r.status}">${r.status}</span>`;
    const urgentFlag = r.status === "PENDING" && (r.is_overdue || r.is_urgent)
      ? (r.is_overdue ? `<span class="pill overdue">OVERDUE</span>` : `<span class="pill PENDING">URGENT</span>`) : "";
    const canReassign = r.status === "PENDING" && ["OPEN", "REFLECT"].includes(r.ticket_status);
    const ctx = esc(JSON.stringify({
      ticket_code: r.ticket_code, dept_name: r.dept_name,
      own: !!(ME && r.pic_user_id === ME.id),
      pic_user_id: r.pic_user_id, pic_name: r.pic_name || r.pic_sso || "",
    }));
    return `<div class="appr-card clickable-card ${cls}" onclick="location.hash='${mpsHash(r)}'">
      <div class="flex-between"><h4>${esc(r.ticket_code)} — ${esc(r.model_name)}</h4><div class="flex">${urgentFlag}${flag}</div></div>
      <div class="appr-meta">Department: <b>${esc(r.dept_name)}</b> · Due: ${fdate(r.due_date)} · ${apprvRev(r.revision_round)}
        · Ticket: <span class="pill ${r.ticket_status}">${r.ticket_status}</span>
        ${r.is_delegated ? ` · <span class="chip">delegated</span>` : ""}
        ${r.pic_sso && ME && r.pic_user_id !== ME.id ? ` · <span class="chip">on behalf of ${esc(r.pic_name||r.pic_sso)}</span>` : ""}</div>
      ${r.comment ? `<a href="#" onclick="event.stopPropagation();viewMineComment(${bucket==='done'?i:-1});return false" class="muted">View comment</a>` : ""}
      <div class="appr-actions" onclick="event.stopPropagation()">
        ${r.jira_link ? `<a class="btn sm" href="${esc(safeUrl(r.jira_link))}" target="_blank" rel="noopener">Open Jira Ticket ↗</a>` : ""}
        ${canReassign ? `<button class="btn sm" onclick='openReassignModal(${r.approval_id}, ${ctx})'>⇄ Reassign</button>` : ""}
        ${r.status !== "PENDING" && r.can_revoke ? `<button class="btn sm" onclick="revokeApproval(${r.approval_id},'${r.status}')">↺ Revoke my ${r.status}</button>` : ""}
        ${r.status !== "PENDING" && !r.can_revoke ? `<span class="muted">Revoke is only possible while the ticket is OPEN or REFLECT.</span>` : ""}
      </div></div>`;
  }).join("");
  window.MINE_ROWS = d.rows;
  render(tabs + hint + cards);
}
window.viewMineComment = (i) => {
  if (i < 0 || !window.MINE_ROWS || !window.MINE_ROWS[i]) return;
  const r = window.MINE_ROWS[i];
  openRichModal(`${r.ticket_code} — ${r.dept_name}`, r.comment);
};

function commentEditorModal(title, requireReason, onSubmit) {
  modal(title, `
    <div class="field"><label class="${requireReason ? "req" : ""}">Comment</label>
      <div id="cmtEditor"></div>
      ${requireReason ? `<div class="muted" style="margin-top:6px">Explain what must be corrected — you can paste a screenshot, mark it up with colored boxes, or build a table.</div>` : ""}</div>
    <div class="flex" style="margin-top:12px"><button class="btn primary" id="cmtGo">Confirm</button><button class="btn" onclick="closeModal()">Cancel</button></div>`,
    () => {
      const ed = window.createEditor($("#cmtEditor"), "");
      $("#cmtEditor .rte-area").classList.add("compact");
      $("#cmtGo").onclick = async () => {
        const html = ed.getHTML();
        // MPS-COMBINED-PICREP-2026-11:APP — reject blank rich text, NBSP and zero-width characters; text or pasted image is valid.
        const plain = html.replace(/<[^>]+>/g, "").replace(/&nbsp;|&#160;/gi, " ").replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
        if (requireReason && !plain && !/<img\b/i.test(html)) return toast("A note is required (minimum 1 character, or paste an image)", true);
        await onSubmit(html);
      };
    }, true);
}

window.decide = function (approvalId, decision, isAdminOverride) {
  const isNg = decision === "NG";
  const title = isNg
    ? (isAdminOverride ? "Reject (Administrator override) — reason required" : "Reject (NG) — reason required")
    : "Approve (OK)";
  commentEditorModal(title, true, async (comment) => {
    try {
      const r = await api(`/api/approvals/${approvalId}/decide`, { method: "POST", body: { decision, comment } });
      closeModal();
      toast(r.admin_override ? "Recorded: NG (Administrator override)" : `Recorded: ${decision}`);
      refreshCounts(); route();
    } catch (e) { toast(e.message, true); }
  });
};

window.revokeApproval = function (approvalId, from) {
  modal(`Revoke your ${from}`, `
    <p>This withdraws your previous <b>${esc(from)}</b> answer and puts the item back to <b>PENDING</b>.</p>
    <p class="muted">Allowed while the ticket is OPEN or REFLECT. It is recorded in the approval history, and the Manual PIC is notified.</p>
    <div class="field"><label>Reason (optional)</label><textarea id="rvC" placeholder="e.g. answered the wrong ticket"></textarea></div>
    <div class="flex"><button class="btn danger" id="rvGo">Revoke</button><button class="btn" onclick="closeModal()">Cancel</button></div>`,
    () => { $("#rvGo").onclick = async () => {
      try { const rv = await api(`/api/approvals/${approvalId}/revoke`, { method: "POST", body: { comment: $("#rvC").value.trim() } });
        closeModal(); toast("Approval revoked — it is pending again" + (typeof rv !== "undefined" && rv && rv.ticket_changed ? ` · ticket is now ${rv.ticket_status}` : "")); refreshCounts(); route();
      } catch (e) { toast(e.message, true); } };
    });
};

/* ----------------------------------------------------- view: FINAL APPR. */
async function viewFinal() {
  setPage("Final Approval");
  loading();
  const d = await api("/api/approvals/final/queue");
  if (!d.rows.length) return render(`<div class="empty"><div class="ico">★</div>No tickets are waiting for your final approval.</div>`);

  render(d.rows.map((r) => `
    <div class="card"><div class="flex-between"><h3 style="margin:0">${esc(r.ticket_code)} — ${esc(r.model_name)}</h3>
        <span class="pill RESOLVED">STAGE ${r.stage}</span></div>
      <div class="muted" style="margin:6px 0 12px">Resolved by ${esc(r.created_by_name||"")} on ${fdt(r.resolved_at)} · Due ${fdate(r.due_date)} · ${apprvRev(r.current_revision_number)}</div>
      <div class="row">
        <div class="table-wrap"><table><thead><tr><th>Department</th><th>Status</th><th>Approved by</th><th>When</th></tr></thead>
          <tbody>${r.dept_summary.map((s) => `<tr><td><b>${esc(s.dept_name)}</b></td><td><span class="pill ${s.status}">${s.status}</span></td>
            <td>${esc(s.pic_name || "—")}${s.is_delegated ? `<br><span class="chip">on behalf of ${esc(s.delegate_from_name||"")}</span>` : ""}</td>
            <td class="muted">${fdt(s.responded_at)}</td></tr>`).join("")}</tbody></table></div>
        <div class="table-wrap"><table><thead><tr><th>Final approver</th><th>Stage</th><th>Status</th><th>When</th></tr></thead>
          <tbody>${r.final_summary.map((s) => `<tr><td>${esc(s.full_name)}</td><td>${s.stage}</td>
            <td><span class="pill ${s.status}">${s.status}</span></td><td class="muted">${fdt(s.responded_at)}</td></tr>`).join("")}</tbody></table></div>
      </div>
      <div class="appr-actions">
        ${r.jira_link ? `<a class="btn sm" href="${esc(safeUrl(r.jira_link))}" target="_blank" rel="noopener">Open Jira Ticket ↗</a>` : ""}
        <a class="btn sm" href="${mpsHash(r)}">Details</a>
        <button class="btn sm ok" onclick="finalDecide(${r.mps_id},'OK')">Approve</button>
        <button class="btn sm danger" onclick="finalDecide(${r.mps_id},'NG')">Reject → REFLECT</button>
      </div></div>`).join(""));
}

window.finalDecide = function (mpsId, decision, overrideUserId) {
  const isNg = decision === "NG";
  const title = isNg ? (overrideUserId ? "Reject (Administrator override) — reason required" : "Reject final approval") : "Approve";
  commentEditorModal(title, true, async (comment) => {
    try {
      const body = { decision, comment };
      if (overrideUserId) body.user_id = overrideUserId;
      const r = await api(`/api/approvals/final/${mpsId}`, { method: "POST", body });
      closeModal();
      toast(r.admin_override ? "Recorded: NG (Administrator override)"
        : isNg ? "Sent back for revision"
        : r.status === "CLOSED" ? "Ticket closed"
        : r.next_stage ? `Stage complete — stage ${r.next_stage} notified`
        : `Recorded — waiting for ${r.waiting} more approver(s)`);
      refreshCounts(); route();
    } catch (e) { toast(e.message, true); }
  });
};

/* ------------------------------------------------------- view: DELEGATION */
async function viewDelegation() {
  setPage("Delegation");
  loading();
  const [d, users] = await Promise.all([api("/api/delegations"), api("/api/meta/users?limit=500")]);
  const uOpts = users.users.map((u) => `<option value="${u.id}">${esc(u.full_name)} (${esc(u.sso_username)})</option>`).join("");
  render(`
    <div class="card"><h3>New Delegation</h3>
      <div class="muted" style="margin-bottom:12px">Delegation lets someone answer <b>on behalf of</b> a PIC without changing
        the assignment. To move an approval to someone else permanently, use <b>Reassign</b> on the approval itself instead.</div>
      <div class="row">
        <div class="field"><label>Original PIC</label><select id="dOrig"><option value="${ME.id}">Myself — ${esc(ME.fullName)}</option>${isPic() ? uOpts : ""}</select></div>
        <div class="field"><label class="req">Delegate to</label><select id="dTo"><option value="">— select —</option>${uOpts}</select></div>
        <div class="field"><label>Scope</label><select id="dScope"><option value="GENERAL">General (all tickets)</option><option value="SPECIFIC_TICKET">Specific ticket</option></select></div>
      </div>
      <div class="row">
        <div class="field hidden" id="dTicketWrap"><label>Ticket</label><select id="dTicket"><option value="">— select —</option></select></div>
        <div class="field"><label>Start date</label><input type="date" id="dStart"></div>
        <div class="field"><label>End date (blank = until revoked)</label><input type="date" id="dEnd"></div>
        <div class="field"><label>Reason</label><input id="dReason" placeholder="e.g. on leave, access restricted"></div>
      </div>
      <button class="btn primary" id="dSave">Create Delegation</button></div>
    <div class="card"><h3>Delegations</h3><div class="table-wrap"><table>
      <thead><tr><th>Original PIC</th><th>Delegate</th><th>Scope</th><th>Period</th><th>Reason</th><th>Status</th><th></th></tr></thead>
      <tbody>${d.rows.map((r) => `<tr><td>${esc(r.original_name)}</td><td>${esc(r.delegate_name)}</td>
        <td>${esc(r.scope)}${r.ticket_code ? ` <span class="chip">${esc(r.ticket_code)}</span>` : ""}</td>
        <td class="muted">${fdate(r.start_date)} → ${r.end_date ? fdate(r.end_date) : "∞"}</td><td class="muted">${esc(r.reason||"")}</td>
        <td><span class="pill ${r.is_active ? "OK" : "DRAFT"}">${r.is_active ? "ACTIVE" : "REVOKED"}</span></td>
        <td>${r.is_active ? `<button class="btn sm danger" onclick="revokeDel(${r.id})">Revoke</button>` : ""}</td>
      </tr>`).join("") || `<tr><td colspan="7" class="muted">No delegations.</td></tr>`}</tbody></table></div></div>`);

  $("#dScope").onchange = async () => {
    const spec = $("#dScope").value === "SPECIFIC_TICKET";
    $("#dTicketWrap").classList.toggle("hidden", !spec);
    if (spec && $("#dTicket").options.length <= 1) {
      const t = await api("/api/mps?page_size=200");
      $("#dTicket").innerHTML = `<option value="">— select —</option>` + t.tickets.map((x) => `<option value="${x.id}">${esc(x.ticket_code)} — ${esc(x.model_name)}</option>`).join("");
    }
  };
  $("#dSave").onclick = async () => {
    try {
      await api("/api/delegations", { method: "POST", body: { original_user_id: Number($("#dOrig").value), delegate_user_id: Number($("#dTo").value),
        scope: $("#dScope").value, mps_id: $("#dTicket").value ? Number($("#dTicket").value) : null,
        start_date: $("#dStart").value || null, end_date: $("#dEnd").value || null, reason: $("#dReason").value } });
      toast("Delegation created"); viewDelegation();
    } catch (e) { toast(e.message, true); }
  };
}
window.revokeDel = async (id) => { if (!confirm("Revoke this delegation?")) return; try { await api("/api/delegations/" + id, { method: "DELETE" }); toast("Revoked"); viewDelegation(); } catch (e) { toast(e.message, true); } };

/* ------------------------------------------------- view: NOTIF / EXPORT */
async function viewNotif() {
  setPage("Notification Setting");
  loading();
  const r = await api("/api/meta/notif-prefs");
  const p = r.prefs;
  render(`<div class="card" style="max-width:620px"><h3>How would you like to be notified?</h3>
    <div class="muted" style="margin-bottom:16px">Applies to new approval requests, reminders, escalations and status changes.</div>
    <label class="check-item" style="margin-bottom:10px"><input type="checkbox" id="nEmail" ${p.email_enabled ? "checked" : ""}><span>E-mail</span></label>
    <label class="check-item" style="margin-bottom:14px"><input type="checkbox" id="nTeams" ${p.teams_enabled ? "checked" : ""}><span>Microsoft Teams</span></label>
    <div class="field"><label>Teams webhook URL (optional)</label><input id="nTeamsId" value="${esc(p.teams_identifier||"")}" placeholder="https://…webhook.office.com/…"></div>
    <button class="btn primary" id="nSave">Save</button></div>`);
  $("#nSave").onclick = async () => {
    try { await api("/api/meta/notif-prefs", { method: "POST", body: { email_enabled: $("#nEmail").checked, teams_enabled: $("#nTeams").checked, teams_identifier: $("#nTeamsId").value } }); toast("Saved"); }
    catch (e) { toast(e.message, true); }
  };
}

function viewExport() {
  setPage("Export Report");
  render(`<div class="card" style="max-width:680px"><h3>Export approval data</h3>
    <div class="muted" style="margin-bottom:16px">Downloads a formatted Excel workbook (.xlsx) with seven sheets:
      <b>Summary</b>, <b>Approval Matrix</b>, <b>Final Approval</b>, <b>History</b> (including revokes, reassigns and
      Administrator overrides), <b>Bottleneck</b>, <b>Part Numbers</b> (one row per P/N) and
      <b>P/N - MPS Detail</b> (every MPS linked to a P/N, with its Dev/MP relationship and Region).</div>
    <a class="btn primary" href="/api/dashboard/export">⇩ Download Excel (.xlsx)</a></div>`);
}

/* -------------------------------------------------------- view: OPTIONS (Admin) */
let OPT_CURRENT_TYPE = "YEAR";
const isModelTab = () => OPT_CURRENT_TYPE === "MODEL";

async function reloadOptionsTable() {
  const tbody = $("#optTableBody");
  if (!tbody) return;
  let rows;
  if (isModelTab()) {
    const r = await api("/api/meta/models");
    rows = r.models.map((m) => ({ id: m.id, value: m.model_name }));
  } else {
    const r = await api(`/api/meta/options?type=${OPT_CURRENT_TYPE}`);
    rows = r.options;
  }
  $("#optCount").textContent = rows.length;
  tbody.innerHTML = rows.map((o) => `<tr><td>${esc(o.value)}</td>
      <td><button class="btn sm danger" onclick="delOption(${o.id})">Remove</button></td></tr>`).join("")
    || `<tr><td colspan="2" class="muted">No values yet.</td></tr>`;
}
window.delOption = async (id) => {
  if (!confirm("Remove this value?")) return;
  try {
    await api(isModelTab() ? `/api/meta/models/${id}` : `/api/meta/options/${id}`, { method: "DELETE" });
    toast("Removed"); reloadOptionsTable();
  } catch (e) { toast(e.message, true); }
};

async function viewOptions() {
  if (!has("ADMIN")) return render(`<div class="empty">Administrator only.</div>`);
  setPage("Options");
  loading();

  const TYPES = [["YEAR", "Year"], ["MODEL", "Model"], ["MANUAL_TYPE", "Manual Type"], ["LANGUAGE", "Language"],
                 ["REGION", "Region"], ["RELATED_CATEGORY", "Related Category"]];
  OPT_CURRENT_TYPE = TYPES[0][0];

  const nn = await api("/api/meta/settings/mps-number").catch(() => ({ start: 1, next_number: 1 }));

  render(`
    <div class="card">
      <h3>MPS Number</h3>
      <div class="muted" style="margin-bottom:10px">Ticket numbers are generated automatically as ${CODE_PREFIX}XXX when a
        new MPS is created (leave the MPS No field blank). Set the starting point below — existing tickets never change; this
        only affects future auto-generated numbers.</div>
      <div class="row">
        <div class="field"><label>Starting number</label><input id="mpsStart" type="number" min="1" value="${nn.start}"></div>
        <div class="field"><label>Next number that will be used</label><input id="mpsNext" readonly value="${CODE_PREFIX}${nn.next_number}"></div>
        <div style="display:flex;align-items:flex-end"><button class="btn primary" id="mpsStartSave">Save</button></div>
      </div>
    </div>

    <div class="card">
      <h3>Dropdown Lists</h3>
      <div class="muted" style="margin-bottom:12px">These feed the suggestion lists in Create MPS. Users can pick a suggestion
        <b>or</b> type a brand-new value — new values are added here automatically. <b>Stage</b> is fixed to DV / MP.</div>
      <div class="tabs" id="optTabs">${TYPES.map(([code, label], i) => `<div class="tab ${i === 0 ? "active" : ""}" data-type="${code}">${label}</div>`).join("")}</div>

      <div class="row" style="margin-bottom:12px">
        <div class="field"><label>Add one value</label><input id="optNewValue" placeholder="e.g. 27Y"></div>
        <div style="display:flex;align-items:flex-end;margin-bottom:14px"><button class="btn primary" id="optAddGo">Add</button></div>
      </div>
      <div class="field"><label>Paste multiple values (one per line, or copy a column from Excel)</label>
        <textarea id="optBulkText" rows="4" placeholder="26Y&#10;27Y&#10;28Y"></textarea></div>
      <button class="btn" id="optBulkGo">Import pasted values</button>

      <div class="flex-between" style="margin-top:18px"><h4 style="margin:0">Current values — <span id="optTypeLabel">Year</span> (<span id="optCount">0</span>)</h4>
        <button class="btn sm danger" id="optDeleteAll">🗑 Delete All (this type)</button></div>
      <div class="table-wrap"><table><thead><tr><th>Value</th><th></th></tr></thead><tbody id="optTableBody"></tbody></table></div>
    </div>`);

  const PLACEHOLDERS = { YEAR: "e.g. 27Y", MODEL: "e.g. QNED86", MANUAL_TYPE: "e.g. QSG", LANGUAGE: "e.g. ENGLISH-US",
    REGION: "e.g. EU", RELATED_CATEGORY: "e.g. Different region" };
  $$("#optTabs .tab").forEach((tb) => {
    tb.onclick = () => {
      $$("#optTabs .tab").forEach((x) => x.classList.remove("active"));
      tb.classList.add("active");
      OPT_CURRENT_TYPE = tb.dataset.type;
      $("#optTypeLabel").textContent = tb.textContent;
      $("#optNewValue").placeholder = PLACEHOLDERS[OPT_CURRENT_TYPE] || "";
      reloadOptionsTable();
    };
  });

  $("#optAddGo").onclick = async () => {
    const v = $("#optNewValue").value.trim();
    if (!v) return toast("Type a value first", true);
    try {
      if (isModelTab()) await api("/api/meta/models", { method: "POST", body: { model_name: v } });
      else await api("/api/meta/options", { method: "POST", body: { type: OPT_CURRENT_TYPE, value: v } });
      $("#optNewValue").value = ""; toast("Added"); reloadOptionsTable();
    } catch (e) { toast(e.message, true); }
  };
  $("#optBulkGo").onclick = async () => {
    const text = $("#optBulkText").value;
    if (!text.trim()) return toast("Paste some values first", true);
    try {
      const r = isModelTab()
        ? await api("/api/meta/models/bulk", { method: "POST", body: { text } })
        : await api("/api/meta/options/bulk", { method: "POST", body: { type: OPT_CURRENT_TYPE, text } });
      toast(`Added ${r.added} new value(s) out of ${r.total} pasted`);
      $("#optBulkText").value = ""; reloadOptionsTable();
    } catch (e) { toast(e.message, true); }
  };
  $("#optDeleteAll").onclick = () => confirmDeleteAll(
    `Delete ALL ${$("#optTypeLabel").textContent} values`,
    "Every suggestion for this dropdown will be removed. Tickets that already used a value keep it as-is — only future suggestions are affected.",
    "DELETE ALL",
    async () => {
      await api(isModelTab() ? "/api/meta/models" : `/api/meta/options?type=${OPT_CURRENT_TYPE}`, { method: "DELETE" });
      toast("Deleted"); reloadOptionsTable();
    }
  );

  $("#mpsStartSave").onclick = async () => {
    const v = Number($("#mpsStart").value);
    try {
      await api("/api/meta/settings/mps-number", { method: "POST", body: { start: v } });
      const r2 = await api("/api/meta/settings/mps-number");
      $("#mpsNext").value = `${CODE_PREFIX}${r2.next_number}`;
      toast("Saved");
    } catch (e) { toast(e.message, true); }
  };

  reloadOptionsTable();
}

/* -------------------------------------------------------- view: ADMIN */
let ADMIN_DEPT_SEL = {};

async function viewAdmin() {
  if (!has("ADMIN")) return render(`<div class="empty">Administrator only.</div>`);
  setPage("Users & Departments");
  loading();
  const [ur, roles, teamsResp, deptsResp] = await Promise.all([
    api("/api/meta/user-roles"), api("/api/meta/roles"), api("/api/meta/teams"), api("/api/meta/departments"),
  ]);
  TEAMS = teamsResp.teams;
  DEPTS = deptsResp.departments;
  ADMIN_DEPT_SEL = {};
  ur.users.forEach((u) => { ADMIN_DEPT_SEL[u.id] = (u.dept_ids || []).map(Number); });

  const deptOpts = DEPTS.map((d) => `<option value="${d.id}">${esc(d.dept_name)}</option>`).join("");
  const teamOpts = TEAMS.map((t) => `<option value="${t.id}">${esc(t.team_name)}</option>`).join("");
  const roleOpts = roles.roles.map((r) => `<option value="${esc(r.role_code)}">${esc(r.role_name)}</option>`).join("");
  const roleCols = roles.roles;

  const deptCellHtml = (uid) => {
    const ids = ADMIN_DEPT_SEL[uid] || [];
    const chips = ids.map((id) => DEPTS.find((d) => d.id === id)?.dept_name).filter(Boolean)
      .map((n) => `<span class="chip">${esc(n)}</span>`).join(" ") || `<span class="muted">none</span>`;
    return `<div class="dept-cell" data-uid="${uid}">${chips} <button type="button" class="btn sm" onclick="openUserDeptModal(${uid})">✎</button></div>`;
  };

  render(`
    <div class="card">
      <div class="flex-between"><h3 style="margin:0">Add PIC</h3>
        <div class="flex">
          <a class="btn sm" href="/api/meta/users/template">⇩ Template</a>
          <a class="btn sm" href="/api/meta/users/export">⇩ Export current</a>
        </div></div>

      <div class="tabs" id="addPicTabs">
        <div class="tab active" data-tab="simple">Simple (one Role/Team for everyone)</div>
        <div class="tab" data-tab="table">📋 Paste full table (per-row Role/Team/roles)</div>
      </div>

      <div id="addPicSimple">
        <div class="muted" style="margin:6px 0 14px">Paste a column of SSO usernames. Everyone gets the same Role, Team and System Role.
          A 2nd Role can be added afterwards per-user in the table below (✎ next to Department).</div>
        <div class="row">
          <div class="field"><label class="req">Role</label><select id="apDept"><option value="">— select role —</option>${deptOpts}</select>
            <div class="muted" style="margin-top:5px">Administrators are not tied to a Role.</div></div>
          <div class="field"><label>Team</label><select id="apTeam"><option value="">— none —</option>${teamOpts}</select></div>
          <div class="field"><label class="req">System Role</label><select id="apRole">${roleOpts}</select></div>
        </div>
        <div class="field"><label class="req">SSO usernames</label>
          <textarea id="apList" rows="5" placeholder="athallah.faza&#10;dwi.bailey&#10;norman.firdaus"></textarea></div>
        <button class="btn primary" id="apGo">＋ Add PIC</button>
      </div>

      <div id="addPicTable" class="hidden">
        <div class="muted" style="margin:6px 0 14px">
          Select the columns <b>Full Name, SSO, Role, Team, Engineer/Approver, Part Leader, Administrator</b> in Excel
          (same order as the Template), copy, and paste below — including the header row.
          Unknown Role/Team names are created automatically. Nobody is ever deactivated by this.
          <br><b>Tip:</b> merged cells are fine — the importer fills the value down automatically.</div>
        <textarea id="apTableText" rows="8" placeholder="Full Name&#9;SSO&#9;Role&#9;Team&#9;Engineer/Approver&#9;Part Leader&#9;Administrator"></textarea>
        <button class="btn primary" id="apTableGo" style="margin-top:10px">Import pasted rows</button>
        <div id="apTableResult" style="margin-top:12px"></div>
      </div>
    </div>

    <div class="card">
      <div class="flex-between"><h3 style="margin:0">User Roles</h3>
        <div class="flex">
          <button class="btn sm primary" id="btnSaveAll">💾 Save All Changes</button>
          <button class="btn sm danger" id="btnDeleteAllUsers">🗑 Delete All Users</button>
        </div></div>
      <div class="muted" style="margin-bottom:12px">Department (Role) now supports <b>multiple</b> per user — click ✎ to
        add a second one. Team stays single.
        <br>Change as many rows as you like, then click <b>Save All Changes</b> once.
        <br>“Delete All” deactivates every non-Administrator user — Administrators are always kept.</div>
      <div class="field" style="max-width:340px"><input id="urSearch" placeholder="Filter by name, SSO, role or team…"></div>
      <div class="table-wrap"><table id="urTable">
        <thead><tr>
          <th class="sortable" data-sort-key="name">User <span class="arrow">▲</span></th>
          <th class="sortable" data-sort-key="sso">SSO</th>
          <th>Department (Role)</th>
          <th class="sortable" data-sort-key="team">Team</th>
          ${roleCols.map((r)=>`<th>${esc(r.role_name)}</th>`).join("")}<th>Actions</th></tr></thead>
        <tbody>${ur.users.map((u)=>`<tr data-uid="${u.id}" data-name="${esc(u.full_name)}" data-sso="${esc(u.sso_username)}" data-role="${esc(u.dept_names||"")}" data-team="${esc(u.team_name||"")}">
          <td>${esc(u.full_name)}</td><td class="mono">${esc(u.sso_username)}</td>
          <td>${deptCellHtml(u.id)}</td>
          <td><select class="u-team" data-u="${u.id}"><option value="">— none —</option>
                ${TEAMS.map((tm)=>`<option value="${tm.id}" ${u.primary_team_id===tm.id?"selected":""}>${esc(tm.team_name)}</option>`).join("")}</select></td>
          ${roleCols.map((r)=>`<td style="text-align:center"><input type="checkbox" style="width:auto" class="r-${u.id}" value="${esc(r.role_code)}" ${(u.roles||[]).includes(r.role_code) ? "checked" : ""}></td>`).join("")}
          <td><div class="flex">
            <button class="btn sm" onclick="saveRoles(${u.id})">Save</button>
            <button class="btn sm danger" onclick="removeUser(${u.id},'${esc(u.sso_username)}')">Remove</button>
          </div></td></tr>`).join("") || `<tr><td colspan="${roleCols.length+5}" class="muted">No users yet.</td></tr>`}
        </tbody></table></div></div>

    <div class="row">
      <div class="card"><div class="flex-between"><h3 style="margin:0">Roles (Departments)</h3>
          <button class="btn sm danger" id="btnDeleteAllRoles">🗑 Delete All</button></div>
        <div class="row" style="margin-bottom:12px">
          <div><label>Code</label><input id="adCode" placeholder="EMC"></div>
          <div><label>Name</label><input id="adName" placeholder="EMC"></div>
          <div style="display:flex;align-items:flex-end"><button class="btn primary" id="adAdd">Add / Update</button></div>
        </div>
        <div class="table-wrap"><table><thead><tr><th>Code</th><th>Name</th><th></th></tr></thead>
          <tbody>${DEPTS.map((d)=>`<tr><td class="mono">${esc(d.dept_code)}</td><td>${esc(d.dept_name)}</td>
            <td><button class="btn sm danger" onclick="delDept(${d.id})">Deactivate</button></td></tr>`).join("")}</tbody></table></div></div>

      <div class="card"><div class="flex-between"><h3 style="margin:0">Teams</h3>
          <button class="btn sm danger" id="btnDeleteAllTeams">🗑 Delete All</button></div>
        <div class="row" style="margin-bottom:12px">
          <div><label>Code</label><input id="tmCode" placeholder="LCD1"></div>
          <div><label>Name</label><input id="tmName" placeholder="LCD Device 1"></div>
          <div style="display:flex;align-items:flex-end"><button class="btn primary" id="tmAdd">Add / Update</button></div>
        </div>
        <div class="table-wrap"><table><thead><tr><th>Code</th><th>Name</th><th></th></tr></thead>
          <tbody>${TEAMS.map((t)=>`<tr><td class="mono">${esc(t.team_code)}</td><td>${esc(t.team_name)}</td>
            <td><button class="btn sm danger" onclick="delTeam(${t.id})">Deactivate</button></td></tr>`).join("")}</tbody></table></div></div>
    </div>`);

  makeSortable($("#urTable"));
  $("#urSearch").addEventListener("input", () => {
    const query = $("#urSearch").value.toLowerCase();
    $$("#urTable tbody tr").forEach((tr) => {
      const hay = [tr.dataset.name, tr.dataset.sso, tr.dataset.role, tr.dataset.team].join(" ").toLowerCase();
      tr.style.display = hay.includes(query) ? "" : "none";
    });
  });

  $$("#addPicTabs .tab").forEach((tb) => {
    tb.onclick = () => {
      $$("#addPicTabs .tab").forEach((x) => x.classList.remove("active"));
      tb.classList.add("active");
      $("#addPicSimple").classList.toggle("hidden", tb.dataset.tab !== "simple");
      $("#addPicTable").classList.toggle("hidden", tb.dataset.tab !== "table");
    };
  });

  const syncDeptEnabled = () => { const isAdminRole = $("#apRole").value === "ADMIN"; $("#apDept").disabled = isAdminRole; if (isAdminRole) $("#apDept").value = ""; };
  $("#apRole").onchange = syncDeptEnabled; syncDeptEnabled();

  $("#apGo").onclick = async () => {
    const role = $("#apRole").value, dept = $("#apDept").value, team = $("#apTeam").value, list = $("#apList").value;
    if (!list.trim()) return toast("Paste at least one SSO username", true);
    if (role !== "ADMIN" && !dept) return toast("Select a Role", true);
    try {
      const r = await api("/api/meta/users/bulk", { method: "POST", body: { dept_id: dept || null, team_id: team || null, role_code: role, sso_list: list } });
      toast(`Added / updated ${r.added} user(s)`); $("#apList").value = ""; viewAdmin();
    } catch (e) { toast(e.message, true); }
  };

  $("#apTableGo").onclick = async () => {
    const text = $("#apTableText").value;
    if (!text.trim()) return toast("Paste some rows first", true);
    try {
      const r = await api("/api/meta/users/import-text", { method: "POST", body: { text } });
      $("#apTableResult").innerHTML = `<div class="muted">Added ${r.added}, updated ${r.updated}, skipped ${r.skipped.length}.
        ${r.rolesCreated.length ? `New roles created: ${r.rolesCreated.map(esc).join(", ")}.` : ""}
        ${r.teamsCreated.length ? `New teams created: ${r.teamsCreated.map(esc).join(", ")}.` : ""}</div>` +
        (r.skipped.length ? `<div class="table-wrap"><table><thead><tr><th>Row</th><th>Reason</th></tr></thead>
          <tbody>${r.skipped.map((s) => `<tr><td>${s.row}</td><td>${esc(s.reason)}</td></tr>`).join("")}</tbody></table></div>` : "");
      toast(`Imported: ${r.added} added, ${r.updated} updated`);
      if (r.added || r.updated) setTimeout(() => viewAdmin(), 1200);
    } catch (e) { toast(e.message, true); }
  };

  $("#adAdd").onclick = async () => {
    try {
      await api("/api/meta/departments", { method: "POST", body: { dept_code: $("#adCode").value, dept_name: $("#adName").value, sort_order: 100 } });
      toast("Role saved"); viewAdmin();
    } catch (e) { toast(e.message, true); }
  };
  $("#tmAdd").onclick = async () => {
    try {
      await api("/api/meta/teams", { method: "POST", body: { team_code: $("#tmCode").value, team_name: $("#tmName").value, sort_order: 100 } });
      toast("Team saved"); viewAdmin();
    } catch (e) { toast(e.message, true); }
  };

  $("#btnSaveAll").onclick = async () => {
    const rows = $$("#urTable tbody tr[data-uid]").map((tr) => {
      const uid = Number(tr.dataset.uid);
      const roles2 = $$(`.r-${uid}:checked`, tr).map((x) => x.value);
      const teamSel = $(`.u-team[data-u="${uid}"]`, tr);
      return { user_id: uid, roles: roles2, dept_ids: ADMIN_DEPT_SEL[uid] || [], team_id: teamSel ? teamSel.value : undefined };
    });
    if (!rows.length) return toast("Nothing to save", true);

    $("#btnSaveAll").disabled = true;
    $("#btnSaveAll").textContent = "Saving…";
    try {
      const r = await api("/api/meta/user-roles/bulk", { method: "POST", body: { rows } });
      if (r.failed.length) {
        toast(`Saved ${r.saved} of ${rows.length}; ${r.failed.length} skipped (see below)`, true);
        modal("Some rows could not be saved", `
          <div class="table-wrap"><table><thead><tr><th>User</th><th>Reason</th></tr></thead>
            <tbody>${r.failed.map((f) => `<tr><td>${esc(String(f.user_id))}</td><td>${esc(f.reason)}</td></tr>`).join("")}</tbody></table></div>
          <div class="flex" style="margin-top:14px"><button class="btn" onclick="closeModal()">Close</button></div>`);
      } else {
        toast(`Saved all ${r.saved} row(s)`);
      }
    } catch (e) { toast(e.message, true); }
    finally { $("#btnSaveAll").disabled = false; $("#btnSaveAll").textContent = "💾 Save All Changes"; }
  };

  $("#btnDeleteAllUsers").onclick = () => confirmDeleteAll(
    "Delete ALL users", "Every non-Administrator user will be deactivated. Administrators are kept, so nobody is locked out. Past approvals stay in history.",
    "DELETE ALL", async () => { const r = await api("/api/meta/users", { method: "DELETE" }); toast(`Deactivated ${r.deactivated} user(s)`); viewAdmin(); }
  );
  $("#btnDeleteAllRoles").onclick = () => confirmDeleteAll(
    "Delete ALL Roles", "Every Role (department) will be deactivated. Existing approval history is kept, but you will need to re-create Roles before assigning new approvers.",
    "DELETE ALL", async () => { const r = await api("/api/meta/departments", { method: "DELETE" }); toast(`Deactivated ${r.deactivated} role(s)`); viewAdmin(); }
  );
  $("#btnDeleteAllTeams").onclick = () => confirmDeleteAll(
    "Delete ALL Teams", "Every Team will be deactivated. Users keep their Role, only the Team grouping is cleared.",
    "DELETE ALL", async () => { const r = await api("/api/meta/teams", { method: "DELETE" }); toast(`Deactivated ${r.deactivated} team(s)`); viewAdmin(); }
  );
}

/** Point 7: pick multiple Departments (Roles) for one user; Team stays single elsewhere. */
window.openUserDeptModal = (uid) => {
  const selected = new Set(ADMIN_DEPT_SEL[uid] || []);
  modal("Departments (Role) for this user", `
    <div class="muted" style="margin-bottom:12px">A user can now hold more than one department — check as many as apply.</div>
    <div class="check-list" id="userDeptChecks">
      ${DEPTS.map((d) => `<label class="check-item ${selected.has(d.id) ? "sel" : ""}">
          <input type="checkbox" value="${d.id}" ${selected.has(d.id) ? "checked" : ""}><span>${esc(d.dept_name)}</span></label>`).join("")}
    </div>
    <div class="flex" style="margin-top:14px"><button class="btn primary" id="userDeptGo">Apply</button>
      <button class="btn" onclick="closeModal()">Cancel</button></div>`,
    (host) => {
      host.querySelectorAll("#userDeptChecks .check-item").forEach((el) => {
        const cb = el.querySelector("input");
        cb.onchange = () => el.classList.toggle("sel", cb.checked);
      });
      host.querySelector("#userDeptGo").onclick = () => {
        ADMIN_DEPT_SEL[uid] = $$("#userDeptChecks input:checked").map((x) => Number(x.value));
        const cell = document.querySelector(`.dept-cell[data-uid="${uid}"]`);
        if (cell) {
          const chips = ADMIN_DEPT_SEL[uid].map((id) => DEPTS.find((d) => d.id === id)?.dept_name).filter(Boolean)
            .map((n) => `<span class="chip">${esc(n)}</span>`).join(" ") || `<span class="muted">none</span>`;
          cell.innerHTML = `${chips} <button type="button" class="btn sm" onclick="openUserDeptModal(${uid})">✎</button>`;
        }
        closeModal();
        toast("Updated locally — click Save (row) or Save All Changes to persist.");
      };
    });
};

function confirmDeleteAll(title, warning, typedPhrase, onConfirm) {
  modal(title, `
    <p>${esc(warning)}</p>
    <p class="muted">This cannot be undone from the UI. Type <b>${esc(typedPhrase)}</b> below to confirm.</p>
    <div class="field"><input id="delAllConfirm" placeholder="${esc(typedPhrase)}"></div>
    <div class="flex"><button class="btn danger" id="delAllGo">Confirm</button><button class="btn" onclick="closeModal()">Cancel</button></div>`,
    () => {
      $("#delAllGo").onclick = async () => {
        if ($("#delAllConfirm").value.trim() !== typedPhrase) return toast(`Type "${typedPhrase}" exactly to confirm`, true);
        try { closeModal(); await onConfirm(); } catch (e) { toast(e.message, true); }
      };
    });
}

window.delDept = async (id) => { if (!confirm("Deactivate this Role?")) return; try { await api("/api/meta/departments/" + id, { method: "DELETE" }); toast("Deactivated"); viewAdmin(); } catch (e) { toast(e.message, true); } };
window.delTeam = async (id) => { if (!confirm("Deactivate this Team?")) return; try { await api("/api/meta/teams/" + id, { method: "DELETE" }); toast("Deactivated"); viewAdmin(); } catch (e) { toast(e.message, true); } };
window.saveRoles = async (userId) => {
  const roles = $$(`.r-${userId}:checked`).map((x) => x.value);
  const teamSel = $(`.u-team[data-u="${userId}"]`);
  try {
    await api("/api/meta/user-roles", { method: "POST", body: {
      user_id: userId, roles, dept_ids: ADMIN_DEPT_SEL[userId] || [], team_id: teamSel ? teamSel.value : undefined,
    } });
    toast("Saved");
  } catch (e) { toast(e.message, true); }
};
window.removeUser = async (userId, sso) => { if (!confirm(`Remove ${sso} from the system?\n\nTheir past approvals stay in the history.`)) return; try { await api("/api/meta/users/" + userId, { method: "DELETE" }); toast("Removed"); viewAdmin(); } catch (e) { toast(e.message, true); } };

/* ----------------------------------------------------------------- router */
/* =====================================================================
 * PATCH 2026-10-06 (inserted by apply-patch.js)
 *  (1) All MPS  : column-header Sort / Search (wildcard) / Filter (value + date tree)
 *  (2) Create MPS: Related MPS picker (pick an existing MPS -> auto-fill, still editable)
 *  (3) Create/Edit MPS: approver lock helpers (already-approved approvers cannot be removed)
 * ===================================================================== */
(function injectPatchStyles() {
  if (document.getElementById("patch20261006Css")) return;
  const s = document.createElement("style");
  s.id = "patch20261006Css";
  s.textContent = `
  th.lh{white-space:nowrap;user-select:none}
  th.lh .lh-in{display:inline-flex;align-items:center;gap:5px}
  th.lh .lh-label{cursor:pointer}
  th.lh .lh-label:hover{text-decoration:underline}
  th.lh .lh-sort{font-size:10px;color:#e8445a;min-width:9px;display:inline-block}
  th.lh .lh-btn{background:none;border:0;padding:2px 3px;cursor:pointer;color:inherit;opacity:.55;font-size:11px;line-height:1;border-radius:4px}
  th.lh .lh-btn:hover{opacity:1;background:rgba(128,128,128,.2)}
  th.lh .lh-btn.on{opacity:1;color:#e8445a;background:rgba(232,68,90,.14)}
  .lf-pop{position:fixed;z-index:10000;width:270px;max-width:94vw;box-sizing:border-box;background:var(--surface-2,#1e2633);border:1px solid var(--border,#33405a);border-radius:10px;padding:10px;box-shadow:0 12px 32px rgba(0,0,0,.4);font-size:12.5px;text-transform:none;letter-spacing:normal;font-weight:400}
  .lf-pop input[type=text]{width:100%;box-sizing:border-box}
  .lf-pop .lf-hint{margin:8px 2px 2px;opacity:.7;font-size:12px}
  .lf-pop .lf-list{max-height:230px;overflow:auto;border:1px solid var(--border,#33405a);border-radius:8px;padding:4px;margin-top:8px}
  .lf-pop .lf-row{display:flex;align-items:center;gap:6px;padding:3px 6px;border-radius:5px}
  .lf-pop .lf-row:hover{background:rgba(128,128,128,.14)}
  .lf-pop label.lf-row,.lf-pop .lf-lab{cursor:pointer}
  .lf-pop .lf-lab{display:flex;align-items:center;gap:7px;flex:1}
  .lf-pop input[type=checkbox]{width:auto;margin:0}
  .lf-pop .lf-exp{width:16px;height:16px;line-height:14px;text-align:center;border:1px solid var(--border,#33405a);border-radius:4px;cursor:pointer;font-size:12px;flex:none}
  .lf-pop .lf-exp.ph{border-color:transparent;cursor:default}
  .lf-pop .lf-mini{display:flex;gap:6px;margin-top:8px}
  .lf-pop .lf-mini button{flex:1;padding:4px 6px;font-size:12px;border:1px solid var(--border,#33405a);background:transparent;color:inherit;border-radius:6px;cursor:pointer}
  .lf-pop .lf-mini button:hover{background:rgba(128,128,128,.16)}
  .lf-pop .lf-od{margin-top:10px;padding:4px 2px;color:#e8445a;align-items:flex-start;cursor:pointer}
  .lf-pop .lf-foot{display:flex;justify-content:space-between;align-items:center;margin-top:10px}
  .lf-link{color:#e8445a;cursor:pointer;background:none;border:0;padding:0;font-weight:600;font-size:12.5px}
  .lf-bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 10px;padding:7px 12px;border-radius:8px;background:rgba(232,68,90,.12);font-size:12.5px}
  .relpick{position:relative;display:block}
  .relpick .r-no{padding-right:24px}
  .relpick-caret{position:absolute;right:8px;top:50%;transform:translateY(-50%);cursor:pointer;opacity:.6;font-size:11px;user-select:none}
  .relpick-caret:hover{opacity:1}
  .relpick-list{position:fixed;z-index:10000;box-sizing:border-box;overflow:auto;background:var(--surface-2,#1e2633);border:1px solid var(--border,#33405a);border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.4);padding:4px}
  .relpick-list.hidden{display:none}
  .relpick-item{padding:6px 9px;border-radius:6px;cursor:pointer}
  .relpick-item:hover{background:rgba(232,68,90,.16)}
  .relpick-sub{font-size:12px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  `;
  document.head.appendChild(s);
})();

/* ---------------------------------------------------------------------------
 * (3) approver lock helpers — an approver who already answered OK cannot be
 *     removed from the Edit screen (the server enforces the same rule).
 *     In REFLECT (Create Revision) nothing is locked: the new round resets them.
 * --------------------------------------------------------------------------- */
const apprLocked = (u) => !!u && EDITING_STATUS !== "REFLECT" && (u.status === "OK" || (EDITING_STATUS !== "DRAFT" && !!u.status)); // PATCH 2026-11-03 approval-flow
const finalLocked = apprLocked;
function assignChipTail(deptId, u) {
  return apprLocked(u)
    ? `${u.status === "OK" ? '<span class="pill OK" title="Already approved — locked">OK</span>' : '<span class="pill PENDING" title="Locked — use Action → Remove Approval on the MPS page">🔒</span>'}`
    : `<a href="#" onclick="rmAssign(${deptId},${u.id});return false" title="Remove">×</a>`;
}
function finalRemoveCell(f, i) {
  return finalLocked(f)
    ? `<span title="Already approved — locked">🔒</span>`
    : `<button type="button" class="btn sm danger" onclick="rmFinal(${i})">×</button>`;
}

/* ---------------------------------------------------------------------------
 * (2) Related MPS picker
 * --------------------------------------------------------------------------- */
const RELPICK = { row: null, items: [], filling: false, shownAt: 0 };

function relAppLink(m) { return `${location.origin}${location.pathname}${mpsHash(m)}`; }

function relPickEl() {
  let el = document.getElementById("relPickList");
  if (!el) {
    el = document.createElement("div");
    el.id = "relPickList";
    el.className = "relpick-list hidden";
    document.body.appendChild(el);
  }
  return el;
}
function relPickHide() {
  const el = document.getElementById("relPickList");
  if (el) el.classList.add("hidden");
}
function relPickFill(row, m) {
  const set = (cls, val) => {
    const el = row.querySelector("." + cls);
    if (!el) return;
    el.value = val;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  set("r-no", m.ticket_code);
  set("r-title", m.title || "");
  set("r-link", m.jira_link || relAppLink(m));
}
function relPickMatchExact(value) {
  let v = String(value || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!v) return null;
  if (/^\d+$/.test(v)) v = CODE_PREFIX + v;
  return MPS_LOOKUP.find((m) => String(m.ticket_code).toUpperCase() === v) || null;
}
function relPickShow(inp, showAll) {
  const list = relPickEl();
  const needle = showAll ? "" : inp.value.trim().toLowerCase();
  const items = MPS_LOOKUP.filter((m) => !needle ||
    [m.ticket_code, m.title, m.part_no, m.model_name, m.region].some((x) => String(x || "").toLowerCase().includes(needle))
  ).slice(0, 60);
  RELPICK.row = inp.closest(".rel-row");
  RELPICK.items = items;
  if (!items.length) { list.classList.add("hidden"); return; }
  list.innerHTML = items.map((m, i) => `<div class="relpick-item" data-i="${i}">
      <b class="mono">${esc(m.ticket_code)}</b> <span class="pill ${esc(m.status)}">${esc(m.status)}</span>
      <span class="muted">${esc([m.part_no, m.model_name, m.region].filter(Boolean).join(" · "))}</span>
      <div class="relpick-sub">${esc(m.title || "")}</div></div>`).join("");
  list.classList.remove("hidden");
  RELPICK.shownAt = Date.now();
  const r = inp.getBoundingClientRect();
  const w = Math.min(Math.max(r.width, 400), window.innerWidth - 16);
  list.style.width = w + "px";
  list.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + "px";
  const room = window.innerHeight - r.bottom;
  if (room < 220 && r.top > room) {
    list.style.top = "auto";
    list.style.bottom = (window.innerHeight - r.top + 4) + "px";
    list.style.maxHeight = Math.max(120, Math.min(300, r.top - 12)) + "px";
  } else {
    list.style.bottom = "auto";
    list.style.top = (r.bottom + 4) + "px";
    list.style.maxHeight = Math.max(120, Math.min(300, room - 12)) + "px";
  }
}
function wireRelPicker() {
  const host = $("#relList");
  if (!host) return;
  const list = relPickEl();
  if (!list._bound) {            // shared dropdown element: bind its listeners only once
    list._bound = true;
    list.addEventListener("mousedown", (e) => {
      const it = e.target.closest(".relpick-item");
      if (!it) return;
      e.preventDefault();         // keep focus in the input
      const m = RELPICK.items[Number(it.dataset.i)];
      if (m && RELPICK.row && RELPICK.row.isConnected) {
        RELPICK.filling = true;
        relPickFill(RELPICK.row, m);
        RELPICK.filling = false;
      }
      relPickHide();
    });
    window.addEventListener("scroll", (e) => {
      if (list.contains(e.target) || Date.now() - RELPICK.shownAt < 350) return;
      relPickHide();
    }, true);
    window.addEventListener("resize", relPickHide);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") relPickHide(); });
  }
  const isNo = (el) => el && el.classList && el.classList.contains("r-no");
  host.addEventListener("focusin", (e) => { if (isNo(e.target)) relPickShow(e.target, false); });
  host.addEventListener("click", (e) => {
    if (isNo(e.target)) return relPickShow(e.target, false);
    const caret = e.target.closest(".relpick-caret");
    if (caret) {
      const inp = caret.parentNode.querySelector(".r-no");
      if (inp) { inp.focus(); relPickShow(inp, true); }
    }
  });
  host.addEventListener("input", (e) => {
    if (RELPICK.filling || !isNo(e.target)) return;
    relPickShow(e.target, false);
  });
  host.addEventListener("focusout", (e) => {
    if (!isNo(e.target)) return;
    const row = e.target.closest(".rel-row");
    const typed = e.target.value;
    setTimeout(() => {
      if (RELPICK.row === row) relPickHide();
      if (!row || !row.isConnected) return;
      // pasted / typed an exact existing MPS No and left Title+Link empty -> fill them in
      const m = relPickMatchExact(typed);
      const t = row.querySelector(".r-title"), l = row.querySelector(".r-link");
      if (m && t && l && !t.value.trim() && !l.value.trim()) {
        RELPICK.filling = true;
        relPickFill(row, m);
        RELPICK.filling = false;
      }
    }, 150);
  });
}

/* ---------------------------------------------------------------------------
 * (1) All MPS: header Sort / Search / Filter   (client-side, on the loaded rows)
 * --------------------------------------------------------------------------- */
const BLANK_LABEL = "(Blank)";
const LF_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LIST_COLS = [
  { key: "ticket_code", label: "MPS No", type: "text" },
  { key: "part_no", label: "P/N", type: "text" },
  { key: "model_name", label: "Model", type: "text" },
  { key: "year", label: "Year", type: "set" },
  { key: "stage", label: "Stage", type: "set" },
  { key: "region", label: "Region", type: "set" },
  { key: "status", label: "Status", type: "set" },
  { key: "due_date", label: "Due", type: "date" },
  { key: "approved", label: "Approved", type: "set" },
  { key: "rev", label: "Apprv Rev", type: "set" },
  { key: "pending_depts", label: "Pending", type: "set", multi: true },
];
let LIST_DATA = [];
let LIST_STATE = { sort: null, text: {}, set: {}, date: {} };   // survives navigation until "Clear"
let LF_POP = null;

/* ---- pure helpers (no DOM) ---- */
function lfCell(t, key) {
  switch (key) {
    case "approved": return `${t.ok_approvers}/${t.total_approvers}`;
    case "rev": return apprvRev(t.current_revision_number);
    case "due_date": return t.due_date ? String(t.due_date).slice(0, 10) : "";
    default: return String(t[key] == null ? "" : t[key]).trim();
  }
}
function lfValues(t, col) {
  const raw = lfCell(t, col.key);
  const parts = col.multi ? raw.split(",").map((s) => s.trim()).filter(Boolean) : (raw ? [raw] : []);
  return parts.length ? parts : [BLANK_LABEL];
}
/** "*" = any characters, "_" = exactly one character. No wildcard = "contains". Min 2 chars. */
function wildMatch(pattern, value) {
  const p = String(pattern || "").trim();
  if (p.length < 2) return true;
  const v = String(value == null ? "" : value);
  if (!/[*_]/.test(p)) return v.toLowerCase().includes(p.toLowerCase());
  const re = new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/_/g, ".") + "$", "i");
  return re.test(v);
}
function lfSortKey(t, key) {
  if (key === "approved") return Number(t.total_approvers) > 0 ? Number(t.ok_approvers) / Number(t.total_approvers) : -1;
  if (key === "rev") return Number(t.current_revision_number) || 0;
  if (key === "due_date") return t.due_date ? String(t.due_date).slice(0, 10) : "";
  return String(t[key] == null ? "" : t[key]).trim().toLowerCase();
}
function lfCompare(a, b, key, dir) {
  const va = lfSortKey(a, key), vb = lfSortKey(b, key);
  if (va === "" && vb !== "") return 1;      // blanks always last
  if (vb === "" && va !== "") return -1;
  if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
  return String(va).localeCompare(String(vb), undefined, { numeric: true }) * dir;
}
function listFiltered(rows, st) {
  rows = rows || LIST_DATA;
  st = st || LIST_STATE;
  const out = rows.filter((t) => {
    for (const k of Object.keys(st.text)) {
      if (st.text[k] && !wildMatch(st.text[k], lfCell(t, k))) return false;
    }
    for (const k of Object.keys(st.set)) {
      const col = LIST_COLS.find((c) => c.key === k);
      if (st.set[k] && col && !lfValues(t, col).some((v) => st.set[k].has(v))) return false;
    }
    for (const k of Object.keys(st.date)) {
      const f = st.date[k];
      if (f.sel && !f.sel.has(lfCell(t, k) || BLANK_LABEL)) return false;
      if (f.overdue && !t.is_overdue) return false;
    }
    return true;
  });
  if (st.sort) out.sort((a, b) => lfCompare(a, b, st.sort.key, st.sort.dir));
  return out;
}
function lfBuildTree(dates, query) {
  const needle = String(query || "").trim().toLowerCase();
  const vis = dates.filter((d) => !needle ||
    `${d} ${LF_MONTHS[Number(d.slice(5, 7)) - 1] || ""}`.toLowerCase().includes(needle));
  const years = new Map();
  for (const d of vis) {
    const y = d.slice(0, 4), m = d.slice(5, 7);
    if (!years.has(y)) years.set(y, new Map());
    const ms = years.get(y);
    if (!ms.has(m)) ms.set(m, []);
    ms.get(m).push(d);
  }
  return { vis, years };
}
const lfColActive = (key) => !!(LIST_STATE.text[key] || LIST_STATE.set[key] || LIST_STATE.date[key]);
const lfActiveCount = () => LIST_COLS.filter((c) => lfColActive(c.key)).length;
function lfNaturalSort(vals) {
  return vals.slice().sort((a, b) => {
    if (a === BLANK_LABEL) return 1;
    if (b === BLANK_LABEL) return -1;
    return a.localeCompare(b, undefined, { numeric: true });
  });
}
/* ---- end pure helpers ---- */

function lfClose() {
  if (LF_POP) { LF_POP.remove(); LF_POP = null; }
  document.removeEventListener("mousedown", lfOutside, true);
  document.removeEventListener("keydown", lfKey, true);
}
function lfOutside(e) {
  if (LF_POP && !LF_POP.contains(e.target) && !e.target.closest(".lh-btn")) lfClose();
}
function lfKey(e) { if (e.key === "Escape") lfClose(); }
function lfOpen(btn, key, html, mount) {
  lfClose();
  const pop = document.createElement("div");
  pop.className = "lf-pop";
  pop.dataset.col = key;
  pop.innerHTML = html;
  document.body.appendChild(pop);
  LF_POP = pop;
  const r = btn.getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + "px";
  pop.style.top = (r.bottom + 6 + h > window.innerHeight - 8 ? Math.max(8, window.innerHeight - h - 8) : r.bottom + 6) + "px";
  document.addEventListener("mousedown", lfOutside, true);
  document.addEventListener("keydown", lfKey, true);
  mount(pop);
}

function lfOpenText(btn, col) {
  lfOpen(btn, col.key, `
    <input type="text" id="lfTxt" placeholder="Search ${esc(col.label.toLowerCase())}… (min. 2 chars)" autocomplete="off">
    <div class="lf-hint">Support wildcard: * (any), _ (one char)</div>
    <div class="lf-foot"><button type="button" class="lf-link" id="lfClear">Clear</button></div>`,
    (pop) => {
      const inp = pop.querySelector("#lfTxt");
      inp.value = LIST_STATE.text[col.key] || "";
      inp.focus();
      let tm = null;
      inp.addEventListener("input", () => {
        clearTimeout(tm);
        tm = setTimeout(() => {
          const v = inp.value.trim();
          if (v.length >= 2) LIST_STATE.text[col.key] = v; else delete LIST_STATE.text[col.key];
          listRefresh();
        }, 150);
      });
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") lfClose(); });
      pop.querySelector("#lfClear").onclick = () => { delete LIST_STATE.text[col.key]; listRefresh(); lfClose(); };
    });
}

function lfOpenSet(btn, col) {
  const vals = lfNaturalSort([...new Set(LIST_DATA.flatMap((t) => lfValues(t, col)))]);
  const cur = LIST_STATE.set[col.key];
  const sel = new Set(cur ? [...cur] : vals);
  lfOpen(btn, col.key, `
    <input type="text" id="lfSearch" placeholder="Search…" autocomplete="off">
    <div class="lf-list" id="lfList"></div>
    <div class="lf-foot"><button type="button" class="lf-link" id="lfClear">Clear</button>
      <button type="button" class="btn sm primary" id="lfApply">Apply</button></div>`,
    (pop) => {
      const list = pop.querySelector("#lfList");
      const search = pop.querySelector("#lfSearch");
      const visible = () => {
        const q = search.value.trim().toLowerCase();
        return vals.filter((v) => !q || v.toLowerCase().includes(q));
      };
      const syncAll = (vis) => {
        const all = list.querySelector("#lfAll");
        if (!all) return;
        const n = vis.filter((v) => sel.has(v)).length;
        all.checked = vis.length > 0 && n === vis.length;
        all.indeterminate = n > 0 && n < vis.length;
      };
      const paint = () => {
        const keep = list.scrollTop;
        const vis = visible();
        list.innerHTML = vis.length
          ? `<label class="lf-row"><input type="checkbox" id="lfAll"><b>(Select All)</b></label>` +
            vis.map((v, i) => `<label class="lf-row"><input type="checkbox" data-v="${i}" ${sel.has(v) ? "checked" : ""}><span>${esc(v)}</span></label>`).join("")
          : `<div class="muted" style="padding:8px">No match</div>`;
        syncAll(vis);
        const all = list.querySelector("#lfAll");
        if (all) all.onchange = () => { vis.forEach((v) => (all.checked ? sel.add(v) : sel.delete(v))); paint(); };
        list.querySelectorAll("[data-v]").forEach((cb) => {
          cb.onchange = () => {
            const v = vis[Number(cb.dataset.v)];
            if (cb.checked) sel.add(v); else sel.delete(v);
            syncAll(vis);
          };
        });
        list.scrollTop = keep;
      };
      search.addEventListener("input", () => {      // Excel-like: typing selects the matches
        const q = search.value.trim();
        sel.clear();
        (q ? visible() : vals).forEach((v) => sel.add(v));
        paint();
      });
      pop.querySelector("#lfClear").onclick = () => { delete LIST_STATE.set[col.key]; listRefresh(); lfClose(); };
      pop.querySelector("#lfApply").onclick = () => {
        if (!sel.size) return toast("Select at least one value (or use Clear)", true);
        if (vals.every((v) => sel.has(v))) delete LIST_STATE.set[col.key];
        else LIST_STATE.set[col.key] = new Set(sel);
        listRefresh(); lfClose();
      };
      paint();
      search.focus();
    });
}

function lfOpenDate(btn, col) {
  const hasBlank = LIST_DATA.some((t) => !lfCell(t, col.key));
  const dates = [...new Set(LIST_DATA.map((t) => lfCell(t, col.key)).filter(Boolean))].sort();
  const all = hasBlank ? [...dates, BLANK_LABEL] : dates.slice();
  const cur = LIST_STATE.date[col.key] || {};
  const sel = new Set(cur.sel ? [...cur.sel] : all);
  const open = new Set();
  lfOpen(btn, col.key, `
    <input type="text" id="lfSearch" placeholder="Search date…" autocomplete="off">
    <div class="lf-mini"><button type="button" id="lfExpAll">Expand all</button><button type="button" id="lfColAll">Collapse all</button></div>
    <div class="lf-list" id="lfList"></div>
    <label class="lf-row lf-od"><input type="checkbox" id="lfOverdue"><span>Overdue (due date passed &amp; ticket still running)</span></label>
    <div class="lf-foot"><button type="button" class="lf-link" id="lfClear">Clear</button>
      <button type="button" class="btn sm primary" id="lfApply">Apply</button></div>`,
    (pop) => {
      const list = pop.querySelector("#lfList");
      const search = pop.querySelector("#lfSearch");
      pop.querySelector("#lfOverdue").checked = !!cur.overdue;
      let nodes = new Map();
      const stateOf = (ds) => {
        const n = ds.filter((x) => sel.has(x)).length;
        return n === 0 ? 0 : n === ds.length ? 2 : 1;
      };
      const row = (id, depth, label, ds, expandable, isOpen) => {
        nodes.set(id, ds);
        const st = stateOf(ds);
        return `<div class="lf-row" style="padding-left:${4 + depth * 16}px">` +
          (expandable ? `<span class="lf-exp" data-exp="${id}">${isOpen ? "−" : "+"}</span>` : `<span class="lf-exp ph"></span>`) +
          `<label class="lf-lab"><input type="checkbox" data-chk="${id}" data-st="${st}" ${st === 2 ? "checked" : ""}><span>${esc(label)}</span></label></div>`;
      };
      const paint = () => {
        const keep = list.scrollTop;
        const needle = search.value.trim();
        const { vis, years } = lfBuildTree(dates, needle);
        const showBlank = hasBlank && (!needle || BLANK_LABEL.toLowerCase().includes(needle.toLowerCase()));
        const scope = showBlank ? [...vis, BLANK_LABEL] : vis;
        nodes = new Map();
        let html = "";
        if (scope.length) {
          html += row("all", 0, "(Select All)", scope, false, false);
          for (const [y, ms] of years) {
            const yDates = [].concat(...ms.values());
            const yOpen = !!needle || open.has("y" + y);
            html += row("y" + y, 0, y, yDates, true, yOpen);
            if (!yOpen) continue;
            for (const [m, ds] of ms) {
              const mid = `m${y}-${m}`;
              const mOpen = !!needle || open.has(mid);
              html += row(mid, 1, LF_MONTHS[Number(m) - 1] || m, ds, true, mOpen);
              if (!mOpen) continue;
              for (const d of ds) html += row("d" + d, 2, d, [d], false, false);
            }
          }
          if (showBlank) html += row("blank", 0, BLANK_LABEL, [BLANK_LABEL], false, false);
        }
        list.innerHTML = html || `<div class="muted" style="padding:8px">No match</div>`;
        list.querySelectorAll('input[data-st="1"]').forEach((c) => (c.indeterminate = true));
        list.scrollTop = keep;
      };
      list.onclick = (e) => {
        const x = e.target.closest("[data-exp]");
        if (!x) return;
        const id = x.dataset.exp;
        if (open.has(id)) open.delete(id); else open.add(id);
        paint();
      };
      list.onchange = (e) => {
        const cb = e.target.closest("[data-chk]");
        if (!cb) return;
        const ds = nodes.get(cb.dataset.chk) || [];
        const allIn = ds.length > 0 && ds.every((x) => sel.has(x));
        ds.forEach((x) => (allIn ? sel.delete(x) : sel.add(x)));
        paint();
      };
      search.addEventListener("input", () => {      // Excel-like: typing selects the matches
        const needle = search.value.trim();
        const { vis } = lfBuildTree(dates, needle);
        sel.clear();
        if (!needle) all.forEach((x) => sel.add(x));
        else {
          vis.forEach((x) => sel.add(x));
          if (hasBlank && BLANK_LABEL.toLowerCase().includes(needle.toLowerCase())) sel.add(BLANK_LABEL);
        }
        paint();
      });
      pop.querySelector("#lfExpAll").onclick = () => {
        const { years } = lfBuildTree(dates, "");
        for (const [y, ms] of years) { open.add("y" + y); for (const m of ms.keys()) open.add(`m${y}-${m}`); }
        paint();
      };
      pop.querySelector("#lfColAll").onclick = () => { open.clear(); paint(); };
      pop.querySelector("#lfClear").onclick = () => { delete LIST_STATE.date[col.key]; listRefresh(); lfClose(); };
      pop.querySelector("#lfApply").onclick = () => {
        if (!sel.size) return toast("Select at least one date (or use Clear)", true);
        const f = {};
        if (!all.every((x) => sel.has(x))) f.sel = new Set(sel);
        if (pop.querySelector("#lfOverdue").checked) f.overdue = true;
        if (f.sel || f.overdue) LIST_STATE.date[col.key] = f; else delete LIST_STATE.date[col.key];
        listRefresh(); lfClose();
      };
      paint();
      search.focus();
    });
}

function listHeadHtml() {
  return LIST_COLS.map((c) => {
    const s = LIST_STATE.sort && LIST_STATE.sort.key === c.key ? (LIST_STATE.sort.dir > 0 ? "▲" : "▼") : "";
    const icon = c.type === "text" ? "🔍" : c.type === "date" ? "📅" : "▽";
    return `<th class="lh"><span class="lh-in">
        <span class="lh-label" data-sort="${c.key}" title="Click to sort">${esc(c.label)}</span><span class="lh-sort">${s}</span>
        <button type="button" class="lh-btn ${lfColActive(c.key) ? "on" : ""}" data-filter="${c.key}" title="${c.type === "text" ? "Search" : "Filter"}">${icon}</button>
      </span></th>`;
  }).join("");
}
function listRowHtml(t) {
  return `
      <tr onclick="location.hash='${mpsHash(t)}'" style="cursor:pointer">
        <td class="mono">${esc(t.ticket_code)} ${copyLinkBtn(t)}</td>
        <td class="mono">${esc(t.part_no || "—")}</td><td><b>${esc(t.model_name)}</b></td>
        <td>${esc(t.year || "—")}</td><td>${esc(t.stage || "—")}</td><td>${esc(t.region || "—")}</td>
        <td><span class="pill ${t.status}">${t.status}</span></td>
        <td>${fdate(t.due_date)} ${t.is_overdue ? '<span class="pill overdue">!</span>' : ""}</td>
        <td>${t.ok_approvers}/${t.total_approvers}</td><td>${apprvRev(t.current_revision_number)}</td>
        <td class="muted">${esc(t.pending_depts || "—")}</td></tr>`;
}
function listRefresh() {
  const head = $("#listHead");
  if (!head) return;                       // user already left the list page
  const rows = listFiltered();
  const n = lfActiveCount();
  head.innerHTML = listHeadHtml();
  $("#listBody").innerHTML = rows.map(listRowHtml).join("") ||
    `<tr><td colspan="${LIST_COLS.length}" class="muted">No tickets found.</td></tr>`;
  $("#listCount").textContent = n ? `${rows.length} of ${LIST_DATA.length} ticket(s) shown` : `${LIST_DATA.length} ticket(s)`;
  $("#lfBar").innerHTML = n
    ? `<div class="lf-bar"><span><b>${n}</b> column filter(s) active — showing ${rows.length} of ${LIST_DATA.length}.</span>
         <button type="button" class="lf-link" id="lfClearAll">✕ Clear all column filters</button></div>`
    : "";
  const ca = $("#lfClearAll");
  if (ca) ca.onclick = () => { LIST_STATE.text = {}; LIST_STATE.set = {}; LIST_STATE.date = {}; lfClose(); listRefresh(); };
}
function onListHeadClick(e) {
  const f = e.target.closest("[data-filter]");
  if (f) {
    const col = LIST_COLS.find((c) => c.key === f.dataset.filter);
    if (!col) return;
    if (LF_POP && LF_POP.dataset.col === col.key) return lfClose();
    if (col.type === "text") lfOpenText(f, col);
    else if (col.type === "date") lfOpenDate(f, col);
    else lfOpenSet(f, col);
    return;
  }
  const s = e.target.closest("[data-sort]");
  if (s) {
    const key = s.dataset.sort, cur = LIST_STATE.sort;
    if (!cur || cur.key !== key) LIST_STATE.sort = { key, dir: 1 };
    else if (cur.dir === 1) cur.dir = -1;
    else LIST_STATE.sort = null;
    listRefresh();
  }
}

async function viewList(params) {
  setPage("All MPS", isPic() ? `<a class="btn primary" href="#/create">＋ Create MPS</a>` : "");
  loading();
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.search) qs.set("search", params.search);
  if (params.dept_id) qs.set("dept_id", params.dept_id);
  qs.set("page_size", "2000");               // header filters work on the loaded rows, so load them all
  const d = await api("/api/mps?" + qs.toString());
  LIST_DATA = d.tickets;
  lfClose();
  const deptOpts = DEPTS.map((x) => `<option value="${x.id}" ${String(params.dept_id) === String(x.id) ? "selected" : ""}>${esc(x.dept_name)}</option>`).join("");
  render(`
    <div class="card">
      <div class="row" style="margin-bottom:12px">
        <div><label>Status</label><select id="fStatus"><option value="">All</option>
          ${["DRAFT", "OPEN", "REFLECT", "RESOLVED", "CLOSED"].map((s) => `<option ${params.status === s ? "selected" : ""}>${s}</option>`).join("")}
        </select></div>
        <div><label>Department</label><select id="fDept"><option value="">All</option>${deptOpts}</select></div>
        <div><label>Search</label><input id="fSearch" placeholder="MPS no, P/N, model, ECO…" value="${esc(params.search || "")}"></div>
        <div style="display:flex;align-items:flex-end"><button class="btn primary" id="fGo">Apply</button></div>
      </div>
      <div id="lfBar"></div>
      <div class="table-wrap"><table>
        <thead><tr id="listHead"></tr></thead>
        <tbody id="listBody"></tbody></table></div>
      <div class="muted" id="listCount" style="margin-top:10px"></div>
    </div>`);
  $("#fGo").onclick = () => {
    const p = new URLSearchParams();
    if ($("#fStatus").value) p.set("status", $("#fStatus").value);
    if ($("#fDept").value) p.set("dept_id", $("#fDept").value);
    if ($("#fSearch").value) p.set("search", $("#fSearch").value);
    location.hash = "#/list?" + p.toString();
  };
  $("#listHead").onclick = onListHeadClick;
  listRefresh();
}

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [pathPart, queryPart] = raw.split("?");
  const seg = pathPart.split("/").filter(Boolean);
  const params = {};
  new URLSearchParams(queryPart || "").forEach((v, k) => (params[k] = v));
  return { seg, params };
}

async function route() {
  const { seg, params } = parseHash();
  const page = seg[0] || "dashboard";
  if (AUTOSAVE_ENABLED) {
    await doAutosave();
    AUTOSAVE_ENABLED = false;
  }
  buildSidebar();
  try {
    switch (page) {
      case "dashboard": await viewDashboard(params); break;
      case "create": await viewCreate(null, params.copy || null, params.pn || null); break;
      case "edit": await viewCreate(seg[1], null, null); break;
      case "list": await viewList(params); break;
      case "todo": await viewTodo(); break;
      case "faq": await viewFaq(); break;
      case "pn": await viewPartNumbers(); break;
      case "mps": await viewDetail(seg[1]); break;
      case "approvals": await viewApprovals("pending"); break;
      case "urgent": await viewApprovals("urgent"); break;
      case "history": await viewApprovals("done"); break;
      case "final": await viewFinal(); break;
      case "delegation": await viewDelegation(); break;
      case "notif": await viewNotif(); break;
      case "export": viewExport(); break;
      case "admin": await viewAdmin(); break;
      case "options": await viewOptions(); break;
      default: render(`<div class="empty">Page not found.</div>`);
    }
  } catch (e) { render(`<div class="empty"><div class="ico">⚠</div>${esc(e.message)}</div>`); }
}

(async function boot() {
  initTheme();
  $("#menuBtn").onclick = () => $("#sidebar").classList.toggle("open");
  if (window.innerWidth <= 900) $("#menuBtn").style.display = "";

  try {
    const w = await fetch("/api/whoami").then((r) => r.json());
    if (!w.found) { $("#whoami").textContent = "Not signed in"; return render(`<div class="empty"><div class="ico">⚠</div>Could not read your SSO session.<br>Please reload the page or sign in again.</div>`); }
    ME = { ...w.identity, appRoles: w.identity.appRoles || [] };
    $("#whoami").innerHTML = `<b>${esc(ME.fullName)}</b><br><span class="mono">${esc(ME.sso)}</span>`;
    $("#roleChips").textContent = ME.appRoles.join(" · ") || "no role";
    await refreshDepts();
    await refreshCounts();
  } catch (e) { return render(`<div class="empty">Startup failed: ${esc(e.message)}</div>`); }

  window.addEventListener("hashchange", route);
  route();
  setInterval(refreshCounts, 120000);
})();
/* PATCH 2026-10-19 — revoke a final approver's NG (ticket returns to RESOLVED, or OPEN if a department is not OK) */
window.revokeFinal = function (mpsId, userId) {
  modal("Revoke final-approval NG", `
    <p>This withdraws the <b>NG</b> and puts the final approval back to <b>PENDING</b>.</p>
    <p class="muted">The ticket returns to <b>RESOLVED</b> (every department is OK) or to <b>OPEN</b> otherwise. It is recorded in the history and the Manual PIC is notified.</p>
    <div class="field"><label>Reason (optional)</label><textarea id="rvfC" placeholder="e.g. rejected by mistake"></textarea></div>
    <div class="flex"><button class="btn danger" id="rvfGo">Revoke NG</button><button class="btn" onclick="closeModal()">Cancel</button></div>`,
    () => {
      $("#rvfGo").onclick = async () => {
        try {
          const r = await api(`/api/approvals/final/${mpsId}/revoke`, { method: "POST", body: { user_id: userId, comment: $("#rvfC").value.trim() } });
          closeModal();
          toast(`Final NG revoked — ticket is now ${r.ticket_status}`);
          refreshCounts(); route();
        } catch (e) { toast(e.message, true); }
      };
    });
};
