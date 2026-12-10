/* P-One v1.2.0 — client bundle */
(function () {
/* P-One client — core */
"use strict";
const P = {
  me: null, d: null, ix: null, sig: "", route: { name: "home", id: null }, pendingRender: false,
  ui: {
    taskView: "list", taskSort: "due", tf: { project: "", mine: false, prio: "", q: "" }, collapsed: { done: true },
    calCursor: null, calMode: "month", calSel: null, range: 30, insightUser: "", teamGrp: "all",
    projFilter: "active", rightTab: "team", focusPreset: 25, setSec: "profile", adminTab: "members", fbFilter: "open",
  },
};
const GROUPS = ["Box", "Packing", "Manual", "Label", "Other"];
const TASK_STATUS = ["todo", "in_progress", "review", "on_hold", "done"];
const STATUS_C = { todo: "#9aa3b8", in_progress: "#3b82f6", review: "#f59e0b", on_hold: "#a78bfa", done: "#22c55e" };
const PROJ_STATUS = ["planning", "in_progress", "review", "on_hold", "done"];
const PRIOS = ["urgent", "high", "medium", "low"];
const PRIO_W = { urgent: 0, high: 1, medium: 2, low: 3 };
const COLORS = { blue: "#3b82f6", indigo: "#6366f1", purple: "#8b5cf6", pink: "#ec4899", red: "#ef4444", orange: "#f97316", green: "#22c55e", teal: "#14b8a6" };
const ICON_SET = ["sparkle", "rocket", "box", "package", "book", "tag", "flag", "star", "leaf", "chart"];
const EVENT_KINDS = ["meeting", "review", "focus", "team", "other"];
const KIND_C = { meeting: "#3b82f6", review: "#8b5cf6", focus: "#6366f1", team: "#ec4899", other: "#14b8a6" };
const KIND_I = { meeting: "users", review: "sparkle", focus: "moon", team: "message", other: "calendar" };
const ACCENTS = { blue: "#2f7bff", purple: "#7c4dff", pink: "#e83e8c", orange: "#f26b1d", green: "#16a34a", graphite: "#5b6070" };
const LOCALES = { en: "en-US", id: "id-ID", ko: "ko-KR" };
const DEF_PREFS = { theme: "dark", accent: "blue", wallpaper: "aurora", glass: "tinted", reduce: false, lang: "en", focusSession: 25, focusBreak: 5, shortcuts: true, notif: {} };

/* ---------- utils ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
const sum = (arr, f) => arr.reduce((s, x) => s + (f ? f(x) : x), 0);
const fmtH = (h) => (Math.round(h * 10) / 10).toString().replace(/\.0$/, "");
function prefs() { return Object.assign({}, DEF_PREFS, (P.me && P.me.prefs) || {}); }
function lang() { return prefs().lang in LOCALES ? prefs().lang : "en"; }
function t(key, params) {
  const L = window.P1_I18N || {};
  let s = (L[lang()] && L[lang()][key]) || (L.en && L.en[key]) || key;
  if (params) s = s.replace(/\{(\w+)\}/g, (_, k) => (params[k] != null ? params[k] : ""));
  return s;
}
const tStatus = (s) => t("st_" + s);
const tPrio = (p) => t("pr_" + p);

/* ---------- icons ---------- */
const ICONS = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  tasks: "M9 11l3 3 8-8 M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
  calendar: "M8 2v4 M16 2v4 M3 9h18 M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  chart: "M3 3v18h18 M8 17v-5 M13 17V8 M18 17v-8",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.3-4.3",
  plus: "M12 5v14 M5 12h14",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 1v2 M12 21v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M1 12h2 M21 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9 M13.7 21a2 2 0 0 1-3.4 0",
  globe: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M2 12h20 M12 2a15 15 0 0 1 4 10 15 15 0 0 1-4 10 15 15 0 0 1-4-10 15 15 0 0 1 4-10z",
  chevL: "M15 18l-6-6 6-6", chevR: "M9 18l6-6-6-6", chevD: "M6 9l6 6 6-6", chevU: "M18 15l-6-6-6 6",
  x: "M18 6 6 18 M6 6l12 12", check: "M20 6 9 17l-5-5",
  pin: "M12 17v5 M9 10.8V4h6v6.8l3 3.2v2H6v-2z",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2",
  mapPin: "M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  play: "M6 4l14 8-14 8z", stop: "M6 6h12v12H6z",
  trash: "M3 6h18 M8 6V4h8v2 M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6",
  edit: "M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7 M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
  upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12",
  download: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5 M12 15V3",
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  flag: "M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z M4 22v-7",
  list: "M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01",
  board: "M4 3h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M11 3h4a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M18 3h2a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z",
  sparkle: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z M19 17l.7 1.8 1.8.7-1.8.7L19 22l-.7-1.8-1.8-.7 1.8-.7z",
  rocket: "M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1z M12 15l-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2z M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0 M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5",
  box: "M21 8 12 3 3 8v8l9 5 9-5z M3 8l9 5 9-5 M12 13v8",
  package: "M16.5 9.4 7.5 4.2 M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z M3.3 7 12 12l8.7-5 M12 22V12",
  book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20 M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z",
  tag: "M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z M7 7h.01",
  star: "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2L7 14.2 2 9.3l6.9-1z",
  leaf: "M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z M2 21c0-3 1.9-5.4 5.1-6",
  message: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
  video: "M23 7l-7 5 7 5z M14 5H3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z",
  arrowUR: "M7 17 17 7 M7 7h10v10",
  camera: "M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  layers: "M12 2 2 7l10 5 10-5z M2 17l10 5 10-5 M2 12l10 5 10-5",
  drop: "M12 2.7l5.7 5.6a8 8 0 1 1-11.3 0z",
  mail: "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M22 6l-10 7L2 6",
  logo: "M7 20V5h6a5 5 0 0 1 0 10H7",
  refresh: "M23 4v6h-6 M1 20v-6h6 M3.5 9a9 9 0 0 1 14.9-3.4L23 10 M1 14l4.6 4.4A9 9 0 0 0 20.5 15",
  eye: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  half: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 2v20",
  undo: "M3 7v6h6 M21 17a9 9 0 0 0-15-6.7L3 13",
  keyboard: "M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z M6 10h.01 M10 10h.01 M14 10h.01 M18 10h.01 M7 14h10",
  feedback: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z M8 9h8 M8 13h5",
  grip: "M9 6h.01 M15 6h.01 M9 12h.01 M15 12h.01 M9 18h.01 M15 18h.01",
  steps: "M3 6h2 M3 12h2 M3 18h2 M8 6h13 M8 12h13 M8 18h13",
  slides: "M3 4h18v12H3z M8 20h8 M12 16v4",
  online: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M20 8v6 M23 11h-6",
  file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6",
};
function ic(name, cls) {
  const d = ICONS[name] || ICONS.sparkle;
  return `<svg class="i ${cls || ""}" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
}

/* ---------- api ---------- */
async function api(method, path, body) {
  const opt = { method, credentials: "include", headers: {} };
  if (body !== undefined) { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
  let r, j = null;
  try { r = await fetch("api/" + path, opt); } catch (e) { throw new Error(t("err_network")); }
  try { j = await r.json(); } catch (_) {}
  if (!r.ok || (j && j.ok === false)) {
    const code = (j && j.error) || "HTTP " + r.status;
    const err = new Error(t("err_" + code) !== "err_" + code ? t("err_" + code) : code);
    err.code = code; err.status = r.status;
    throw err;
  }
  return j || {};
}
async function act(promise, okMsg) {
  try { const r = await promise; if (okMsg) toast(okMsg, "ok"); return r; }
  catch (e) { toast(e.message, "err"); throw e; }
}

/* ---------- toast (with optional action) ---------- */
function toast(msg, kind, action) {
  const el = document.createElement("div");
  el.className = "toast " + (kind || "") + (action ? " has-act" : "");
  const iconHtml = kind === "ok" ? ic("check") : kind === "undo" ? `<span class="tico">${ic(action && action.icon || "board")}</span>` : "";
  el.innerHTML = iconHtml + `<span class="tmsg">${esc(msg)}</span>` + (action ? `<button class="tact">${esc(action.label)}</button>` : "");
  if (action) el.querySelector(".tact").addEventListener("click", (e) => { e.stopPropagation(); close(); action.run(); });
  $("#toasts").appendChild(el);
  const life = action ? 6500 : 2600;
  let gone = false;
  function close() {
    if (gone) return; gone = true;
    el.style.transition = "opacity .3s, transform .3s"; el.style.opacity = "0"; el.style.transform = "translateY(10px) scale(.97)";
    setTimeout(() => el.remove(), 320);
  }
  setTimeout(close, life);
  const all = $$("#toasts .toast"); if (all.length > 3) all[0].remove();
  return close;
}

/* ---------- undo ---------- */
const UNDO = [];
function pushUndo(label, run, icon) {
  const entry = { label, run, done: false };
  UNDO.push(entry); if (UNDO.length > 30) UNDO.shift();
  entry.close = toast(label, "undo", { label: t("undo"), icon: icon || "board", run: () => runUndo(entry) });
}
async function runUndo(entry) {
  if (!entry) entry = [...UNDO].reverse().find((x) => !x.done);
  if (!entry || entry.done) { toast(t("nothingToUndo")); return; }
  entry.done = true;
  const i = UNDO.indexOf(entry); if (i >= 0) UNDO.splice(i, 1);
  if (entry.close) entry.close();
  try { await entry.run(); toast(t("undone"), "ok"); } catch (e) { toast(e.message, "err"); }
  await refresh(true);
}

/* ---------- dates ---------- */
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => { if (!s) return null; const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const todayS = () => ymd(new Date());
const dayDiff = (a, b) => Math.round((sod(a) - sod(b)) / 86400000);
const weekStart = (d) => { const x = sod(d); const wd = (x.getDay() + 6) % 7; return addDays(x, -wd); };
function fmt(d, opts) { try { return new Intl.DateTimeFormat(LOCALES[lang()], opts).format(d); } catch (_) { return d.toDateString(); } }
const fmtTime = (d) => fmt(d, { hour: "numeric", minute: "2-digit" });
const fmtDay = (d) => fmt(d, { month: "short", day: "numeric" });
const fmtFull = (d) => fmt(d, { weekday: "long", month: "long", day: "numeric" });
const wdShort = (d) => fmt(d, { weekday: "short" });
function dueInfo(s, done) {
  if (!s) return { txt: "", cls: "" };
  const d = parseYmd(s); const diff = dayDiff(d, new Date());
  let txt;
  if (diff === 0) txt = t("today"); else if (diff === 1) txt = t("tomorrow"); else if (diff === -1) txt = t("yesterday");
  else if (diff > 1 && diff < 7) txt = wdShort(d); else txt = fmtDay(d);
  return { txt, cls: done ? "" : diff < 0 ? "due-over" : diff === 0 ? "due-today" : "" };
}
function ago(ts) {
  const s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60) return t("justNow");
  if (s < 3600) return t("mAgo", { n: Math.floor(s / 60) });
  if (s < 86400) return t("hAgo", { n: Math.floor(s / 3600) });
  return t("dAgo", { n: Math.floor(s / 86400) });
}

/* ---------- data index ---------- */
function buildIndex() {
  const d = P.d;
  const ix = { users: new Map(), projects: new Map(), tasks: new Map(), members: new Map(), supp: new Map(), att: new Map(), active: new Map(), events: new Map(), steps: new Map(), comments: new Map(), details: new Map() };
  d.users.forEach((u) => ix.users.set(u.id, u));
  d.projects.forEach((p) => { ix.projects.set(p.id, p); ix.members.set(p.id, new Set()); });
  d.members.forEach((m) => { if (ix.members.has(m.project_id)) ix.members.get(m.project_id).add(m.user_id); });
  d.tasks.forEach((tk) => { tk.estimate = Number(tk.estimate) || 0; ix.tasks.set(tk.id, tk); ix.supp.set(tk.id, []); ix.steps.set(tk.id, []); });
  d.supporters.forEach((s) => { if (ix.supp.has(s.task_id)) ix.supp.get(s.task_id).push(s.user_id); });
  (d.steps || []).forEach((s) => { if (ix.steps.has(s.task_id)) ix.steps.get(s.task_id).push(s); });
  (d.commentCounts || []).forEach((c) => ix.comments.set(c.task_id, c.n));
  (d.detailCounts || []).forEach((c) => ix.details.set(c.owner_type + ":" + c.owner_id, c.n));
  d.events.forEach((e) => { ix.events.set(e.id, e); ix.att.set(e.id, []); });
  d.attendees.forEach((a) => { if (ix.att.has(a.event_id)) ix.att.get(a.event_id).push(a.user_id); });
  d.activeFocus.forEach((f) => ix.active.set(f.user_id, f));
  P.ix = ix;
  P.me = d.me;
}
const U = (id) => P.ix.users.get(id);
const PJ = (id) => P.ix.projects.get(id);
const activeUsers = () => P.d.users.filter((u) => u.active);
const projMembers = (pid) => Array.from(P.ix.members.get(pid) || []);
const isMember = (pid, uid) => (P.ix.members.get(pid) || new Set()).has(uid || P.me.id);
const isMgr = () => P.me.role === "ADMIN" || P.me.role === "LEADER";
const isAdmin = () => P.me.role === "ADMIN";
const canManage = (p) => isMgr() || p.lead_id === P.me.id;
const liveProjects = () => P.d.projects.filter((p) => !p.archived);
const liveTasks = () => P.d.tasks.filter((tk) => { const p = PJ(tk.project_id); return p && !p.archived && !tk.archived_at; });
const openTasks = (uid) => liveTasks().filter((tk) => tk.status !== "done" && !tk.safe && (!uid || tk.assignee_id === uid));
const openHours = (uid) => sum(openTasks(uid), (tk) => tk.estimate);
const stepsOf = (tid) => P.ix.steps.get(tid) || [];
const detailCount = (type, id) => P.ix.details.get(type + ":" + id) || 0;
function stepInfo(tid) {
  const s = stepsOf(tid); if (!s.length) return null;
  const done = s.filter((x) => x.done).length; const today = todayS();
  return { total: s.length, done, late: s.some((x) => !x.done && x.due_date && x.due_date < today) };
}
function projProgress(pid) {
  const ts = P.d.tasks.filter((tk) => tk.project_id === pid && !tk.safe);
  const done = ts.filter((tk) => tk.status === "done").length;
  return { total: ts.length, done, open: ts.length - done, pct: pct(done, ts.length) };
}
const firstName = (u) => (u ? String(u.full_name || "").split(" ")[0] : "");
function initials(name) {
  const w = String(name || "?").trim().split(/\s+/);
  return ((w[0] || "?")[0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase();
}
function hue(str) { let h = 0; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }

/* ---------- events / presence / focus ---------- */
function occurrences(from, to, list) {
  const out = [];
  (list || P.d.events).forEach((e) => {
    const b = new Date(e.starts_at); const dur = e.duration_min * 60000;
    if (e.recurrence === "none") { if (b < to && b.getTime() + dur > from.getTime()) out.push({ e, s: b, en: new Date(b.getTime() + dur) }); return; }
    let day = sod(new Date(Math.max(sod(b).getTime(), sod(from).getTime())));
    for (let guard = 0; day < to && guard < 400; day = addDays(day, 1), guard++) {
      const wd = day.getDay();
      if (e.recurrence === "daily" && (wd === 0 || wd === 6)) continue;
      if (e.recurrence === "weekly" && wd !== b.getDay()) continue;
      const s = new Date(day); s.setHours(b.getHours(), b.getMinutes(), 0, 0);
      if (s < b && ymd(s) !== ymd(b)) continue;
      if (s.getTime() + dur <= from.getTime() || s >= to) continue;
      out.push({ e, s, en: new Date(s.getTime() + dur) });
    }
  });
  return out.sort((a, b) => a.s - b.s);
}
const attendees = (eid) => P.ix.att.get(eid) || [];
function focusRemaining(f) { return Math.max(0, new Date(f.started_at).getTime() + f.planned_min * 60000 - Date.now()); }
function myActiveFocus() { const f = P.ix.active.get(P.me.id); return f && focusRemaining(f) > 0 ? f : null; }
function focusMinutes(f) {
  const s = new Date(f.started_at).getTime(); const planEnd = s + f.planned_min * 60000;
  const end = f.ended_at ? Math.min(new Date(f.ended_at).getTime(), planEnd) : Math.min(Date.now(), planEnd);
  return Math.max(0, (end - s) / 60000);
}
const tsOf = (v) => (v ? new Date(v).getTime() : 0);
const CONNECTED_MS = 150000, IDLE_MS = 10 * 60000;
const isConnected = (u) => { const ls = tsOf(u.last_seen); return !!ls && Date.now() - ls < CONNECTED_MS; };
function presence(u) {
  const now = Date.now(); const ls = tsOf(u.last_seen); const la = tsOf(u.last_active) || ls;
  const connected = isConnected(u);
  const f = P.ix.active.get(u.id);
  if (f && focusRemaining(f) > 0) return { k: "focus", c: "#8b5cf6", txt: t("inFocus"), sub: t("until", { t: fmtTime(new Date(now + focusRemaining(f))) }) };
  const cur = occurrences(new Date(now - 86400000), new Date(now + 60000)).find((o) => o.s.getTime() <= now && o.en.getTime() > now && attendees(o.e.id).includes(u.id));
  if (cur) return { k: "meeting", c: "#f59e0b", txt: t("inMeeting"), sub: cur.e.title };
  if (connected) {
    if (u.status_manual === "away") return { k: "away", c: "#9aa3b8", txt: t("away") };
    if (now - la > IDLE_MS) return { k: "away", c: "#9aa3b8", txt: t("away"), sub: t("idleFor", { t: ago(la).replace(/^-/, "") }) };
    return { k: "online", c: "#22c55e", txt: t("online") };
  }
  if (ls) return { k: "offline", c: "#5b6070", txt: t("offline"), sub: t("lastSeen", { t: ago(ls) }) };
  return { k: "offline", c: "#5b6070", txt: t("offline") };
}

/* ---------- small components ---------- */
function avatar(u, size, withStatus) {
  if (!u) return `<span class="av ${size || ""}" style="--avc:#667">?</span>`;
  const st = withStatus ? `<span class="pd" data-pu="${u.id}" style="--c:${presence(u).c}"></span>` : "";
  const inner = u.photo_v > 0 ? `<img src="api/photo/${u.id}?v=${u.photo_v}" alt="" loading="lazy" onerror="this.remove()">` : esc(initials(u.full_name));
  return `<span class="av ${size || ""}" style="--avc:hsl(${hue(u.full_name)} 55% 45%)" title="${esc(u.full_name)}">${inner}${st}</span>`;
}
function stack(ids, max) {
  max = max || 3; const list = ids.map(U).filter(Boolean);
  return `<span class="stack">${list.slice(0, max).map((u) => avatar(u, "s")).join("")}${list.length > max ? `<span class="more">+${list.length - max}</span>` : ""}</span>`;
}
const pColor = (p) => COLORS[(p && p.color) || "blue"] || COLORS.blue;
function projChip(p) { if (!p) return ""; return `<span class="chip"><span class="dot" style="background:${pColor(p)}"></span>${esc(p.name)}</span>`; }
function ptile(p, big) { return `<span class="ptile ${big ? "l" : ""}" style="--pc:${pColor(p)}">${ic(p.icon || "sparkle")}</span>`; }
const prioBadge = (p) => `<span class="prio prio-${p}">${p === "urgent" ? ic("flag") : ""}${esc(tPrio(p))}</span>`;
const statusBadge = (s) => `<span class="st" style="--c:${STATUS_C[s] || "#999"}">${esc(tStatus(s))}</span>`;
function bar(p, color, cap) { return `<div class="bar"><i style="width:${clamp(p, 0, 100)}%;--c:${color || "var(--acc2)"}"></i>${cap != null ? `<span class="cap" style="left:${clamp(cap, 0, 100)}%"></span>` : ""}</div>`; }
function ring(r, stroke, frac, color) {
  const c = 2 * Math.PI * r; const off = c * (1 - clamp(frac, 0, 1));
  return `<circle cx="0" cy="0" r="${r}" fill="none" stroke="${color}" stroke-opacity=".18" stroke-width="${stroke}"/>
  <circle class="ring-arc" cx="0" cy="0" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" style="--len:${c}" transform="rotate(-90)"/>`;
}
function empty(icon, msg) { return `<div class="empty">${ic(icon)}${esc(msg)}</div>`; }
function stat(k, v, extra) { return `<div class="stat"><div class="k">${esc(k)}</div><div class="v">${v}${extra || ""}</div></div>`; }
function stepBar(tk, p) {
  const si = stepInfo(tk.id); if (!si) return "";
  return `<div class="stepbar ${si.late ? "late" : ""}"><div class="bar"><i style="width:${pct(si.done, si.total)}%;--c:${si.late ? "var(--red)" : pColor(p)}"></i></div><span>${si.done}/${si.total}</span></div>`;
}

/* ---------- images ---------- */
function compressImage(blob, maxSide, quality) {
  maxSide = maxSide || 1600; quality = quality || 0.85;
  return new Promise((resolve, reject) => {
    const img = new Image(); const url = URL.createObjectURL(blob);
    img.onload = () => {
      let w = img.naturalWidth, h = img.naturalHeight; const k = Math.min(1, maxSide / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      const png = blob.type === "image/png" && blob.size < 600 * 1024;
      if (!png) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); }
      ctx.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      resolve({ data: png ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", quality), w, h });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(t("err_invalid_image"))); };
    img.src = url;
  });
}
function clipboardImage(e) {
  const items = (e.clipboardData && e.clipboardData.items) || [];
  for (const it of items) if (it.kind === "file" && /^image\//.test(it.type)) return it.getAsFile();
  return null;
}

/* ---------- theme ---------- */
const mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
function applyTheme() {
  const p = prefs(); const h = document.documentElement;
  const theme = p.theme === "auto" ? (mq && !mq.matches ? "light" : "dark") : p.theme;
  h.dataset.theme = theme === "light" ? "light" : "dark";
  h.dataset.accent = p.accent in ACCENTS ? p.accent : "blue";
  h.dataset.wall = ["aurora", "ash", "tide"].includes(p.wallpaper) ? p.wallpaper : "aurora";
  h.dataset.glass = p.glass === "clear" ? "clear" : "tinted";
  h.dataset.reduce = p.reduce ? "1" : "0";
  h.lang = lang();
  try { localStorage.setItem("p1_theme", JSON.stringify({ theme: p.theme, accent: p.accent, wallpaper: p.wallpaper, glass: p.glass, reduce: p.reduce, lang: p.lang })); } catch (_) {}
}
if (mq && mq.addEventListener) mq.addEventListener("change", () => { if (P.me && prefs().theme === "auto") applyTheme(); });
async function setPref(patch, rerender) {
  const oldNotif = ((P.me.prefs || {}).notif) || {};
  P.me.prefs = Object.assign({}, P.me.prefs || {}, patch);
  if (patch.notif) P.me.prefs.notif = Object.assign({}, oldNotif, patch.notif);
  P.d.me = P.me;
  applyTheme();
  if (rerender) renderAll(true);
  try { await api("PATCH", "me", { prefs: patch }); } catch (e) { toast(e.message, "err"); }
}
(function earlyTheme() {
  try {
    const s = JSON.parse(localStorage.getItem("p1_theme") || "null");
    if (s) { P.me = { prefs: s }; applyTheme(); P.me = null; }
  } catch (_) {}
})();
/* P-One client — shell, routing, home */
const NAV = [
  ["home", "home"], ["tasks", "tasks"], ["calendar", "calendar"], ["projects", "folder"], ["insights", "chart"], ["team", "users"], ["settings", "settings"],
];
function parseRoute() {
  const h = (location.hash || "#/home").replace(/^#\/?/, "").split("/");
  const name = h[0] || "home";
  const id = h[1] && /^\d+$/.test(h[1]) ? parseInt(h[1], 10) : null;
  return { name, id, sub: h[1] && !/^\d+$/.test(h[1]) ? h[1] : null };
}
function go(hash) { if (location.hash === hash) renderAll(); else location.hash = hash; }

function renderSide() {
  const r = P.route.name;
  const myOpen = openTasks(P.me.id).length;
  const pins = P.d.pins.map(PJ).filter((p) => p && !p.archived);
  const navs = NAV.slice();
  if (isAdmin()) navs.push(["admin", "shield"]);
  return `
  <div class="brand"><span class="logo">${ic("logo")}</span><span>P-One</span></div>
  <nav class="nav">${navs.map(([k, i]) => `<a href="#/${k}" class="${r === k || (k === "projects" && r === "project") ? "on" : ""}">${ic(i)}<span>${esc(t("nav_" + k))}</span>${k === "tasks" && myOpen ? `<span class="count">${myOpen}</span>` : ""}</a>`).join("")}</nav>
  <div class="side-label">${esc(t("pinned"))}</div>
  <div class="pinned">${pins.length ? pins.map((p) => `<a href="#/projects/${p.id}"><span class="dot" style="background:${pColor(p)}"></span><span class="ell">${esc(p.name)}</span></a>`).join("") : `<div class="faint" style="padding:4px 12px;font-size:12px">${esc(t("noPins"))}</div>`}</div>
  <div class="side-foot"><button class="me-btn" data-act="userMenu">${avatar(P.me, "m", true)}<span class="grow"><div class="nm">${esc(P.me.full_name)}</div><div class="rl">${esc(P.me.position || t("role_" + P.me.role))}</div></span>${ic("chevD")}</button></div>`;
}

function onlineUsers() { return activeUsers().filter((u) => isConnected(u)); }
function renderTopbar() {
  const f = myActiveFocus();
  const unread = P.d.notifications.filter((n) => !n.read_at).length;
  const theme = document.documentElement.dataset.theme;
  const on = onlineUsers().length;
  return `${f ? `<div class="focus-pill" data-act="goHome"><span class="spin"></span>${esc(t("focus"))}<b data-focus-clock>--:--</b></div>` : ""}
  <div class="topbar glass">
    <button class="search-btn" data-act="palette">${ic("search")}<span>${esc(t("search"))}</span><kbd>Ctrl K</kbd></button>
    <button class="ibtn" data-act="createMenu" title="${esc(t("create"))} (N)">${ic("plus")}</button>
    <button class="ibtn online-btn" data-act="onlineMenu" title="${esc(t("whoOnline"))}">${ic("users")}<span class="obadge" id="onlineCount">${on}</span></button>
    <button class="ibtn" data-act="feedback" title="${esc(t("feedback"))}">${ic("feedback")}</button>
    <button class="ibtn" data-act="toggleTheme" title="${esc(t("theme"))}">${ic(theme === "dark" ? "sun" : "moon")}</button>
    <button class="lang-btn" data-act="langMenu" title="${esc(t("language"))}">${ic("globe")}${lang().toUpperCase()}</button>
    <button class="ibtn" data-act="notifs" title="${esc(t("notifications"))}">${ic("bell")}${unread ? `<span class="badge-dot"></span>` : ""}</button>
  </div>`;
}

function renderAll(noAnim) {
  if (!P.d) return;
  let shell = $("#shell");
  if (!shell) {
    $("#app").innerHTML = `<div class="shell" id="shell"><aside class="side glass" id="side"></aside><main class="main" id="main"></main></div>`;
    shell = $("#shell");
  }
  $("#side").innerHTML = renderSide();
  const fn = VIEWS[P.route.name] || VIEWS.home;
  let v;
  try { v = fn(); } catch (e) { console.error(e); v = { title: "Oops", body: `<div class="card">${esc(e.message)}</div>` }; }
  const main = $("#main");
  const sy = window.scrollY;
  main.classList.toggle("no-anim", !!noAnim);
  main.innerHTML = `
    <div class="head"><div class="grow" style="min-width:0"><h1 class="ell">${v.title}</h1>${v.sub ? `<div class="sub">${v.sub}</div>` : ""}</div><div class="row gap-s" style="align-items:center">${renderTopbar()}</div></div>
    ${v.stats || v.actions ? `<div class="row wrap" style="margin:-2px 0 18px;align-items:flex-end;gap:12px"><div class="stats" style="margin:0">${v.stats || ""}</div><div class="right row gap-s wrap">${v.actions || ""}</div></div>` : ""}
    <div class="view">${v.body}</div>`;
  if (noAnim) window.scrollTo(0, sy);
  if (v.after) try { v.after(); } catch (e) { console.error(e); }
  tickFocus();
  P.pendingRender = false;
  P.presSig = presenceSig();
}

/* ---------------- HOME ---------------- */
function greet() { const h = new Date().getHours(); return h < 11 ? "goodMorning" : h < 15 ? "goodAfternoon" : h < 19 ? "goodEvening" : "goodNight"; }
function viewHome() {
  const me = P.me; const today = todayS(); const now = new Date();
  const mine = countTasks().filter((tk) => tk.assignee_id === me.id);
  const doneToday = mine.filter((tk) => tk.completed_at && ymd(new Date(tk.completed_at)) === today).length;
  const dueToday = mine.filter((tk) => tk.status !== "done" && tk.due_date && tk.due_date <= today).length;
  const overdue = mine.filter((tk) => tk.status !== "done" && tk.due_date && tk.due_date < today).length;
  const focusToday = sum(P.d.focus.filter((f) => f.user_id === me.id && ymd(new Date(f.started_at)) === today), focusMinutes) / 60;
  const sessionsToday = P.d.focus.filter((f) => f.user_id === me.id && ymd(new Date(f.started_at)) === today).length;
  const occToday = occurrences(sod(now), addDays(sod(now), 1)).filter((o) => attendees(o.e.id).includes(me.id));
  const meetPast = occToday.filter((o) => o.en <= now).length;
  const left = occToday.filter((o) => o.en > now);
  const upcoming = occurrences(new Date(now.getTime() - 3600000), addDays(sod(now), 2)).filter((o) => o.en > now && attendees(o.e.id).includes(me.id));
  const nxt = upcoming[0];
  const tasksTarget = doneToday + dueToday;

  const ringsCard = `<div class="card"><div class="card-h"><div><h3>${esc(t("today"))}</h3><div class="sub">${esc(t("closeRings"))}</div></div></div>
    <div class="rings"><svg width="150" height="150" viewBox="-75 -75 150 150">${ring(64, 13, tasksTarget ? doneToday / tasksTarget : 0, "#ff375f")}${ring(47, 13, focusToday / 2, "#30d158")}${ring(30, 13, occToday.length ? meetPast / occToday.length : 0, "#40c8e0")}</svg>
    <div class="legend"><div class="li" style="--c:#ff375f"><div class="k">${esc(t("tasks"))}</div><div class="v">${doneToday}<small> / ${tasksTarget}</small></div></div>
    <div class="li" style="--c:#30d158"><div class="k">${esc(t("focus"))}</div><div class="v">${fmtH(focusToday)}h<small> / 2h</small></div></div>
    <div class="li" style="--c:#40c8e0"><div class="k">${esc(t("meetings"))}</div><div class="v">${meetPast}<small> / ${occToday.length}</small></div></div></div></div></div>`;

  const isNow = nxt && nxt.s <= now;
  const upCard = `<div class="card"><div class="card-h"><h3>${esc(t("upNext"))}</h3><a href="#/calendar" class="link">${esc(t("nav_calendar"))}</a></div>
    ${nxt ? `<div class="next-card" data-act="openEvent" data-id="${nxt.e.id}" style="cursor:pointer"><div class="tag" style="${isNow ? "" : "color:var(--acc2)"}">${isNow ? "● " + esc(t("now")) : esc(t("inMin", { n: Math.max(1, Math.round((nxt.s - now) / 60000)) }))}</div>
      <h4>${esc(nxt.e.title)}</h4><div class="muted" style="font-size:12.5px">${fmtTime(nxt.s)} – ${fmtTime(nxt.en)}${nxt.e.location ? " · " + esc(nxt.e.location) : ""}</div>
      <div class="row" style="margin-top:10px">${stack(attendees(nxt.e.id), 5)}</div></div>` : empty("calendar", t("noUpcoming"))}
    ${upcoming.slice(1, 4).map((o) => `<div class="evline" style="--c:${KIND_C[o.e.kind]}" data-act="openEvent" data-id="${o.e.id}"><span class="ell">${esc(o.e.title)}</span><span class="tm">${ymd(o.s) === today ? "" : wdShort(o.s) + " "}${fmtTime(o.s)}</span></div>`).join("")}</div>`;

  const f = myActiveFocus();
  const preset = P.ui.focusPreset;
  const myOpen = openTasks(me.id);
  const focusCard = `<div class="card"><div class="card-h"><div><h3>${esc(t("focus"))}</h3><div class="sub">${esc(t("focusSub"))}</div></div>
    ${f ? "" : `<div class="seg">${[15, 25, 50].map((m) => `<button class="${preset === m ? "on" : ""}" data-act="focusPreset" data-v="${m}">${m}m</button>`).join("")}</div>`}</div>
    <div class="focus-wrap"><div class="focus-dial"><svg width="116" height="116" viewBox="-58 -58 116 116">${ring(50, 7, f ? focusRemaining(f) / (f.planned_min * 60000) : 1, f ? "#f59e0b" : "var(--acc2)")}</svg>
      <div class="tx"><b data-focus-clock data-idle="${pad(preset)}:00">${f ? "--:--" : pad(preset) + ":00"}</b><span>${esc(f ? t("focusing") : t("ready"))}</span></div></div>
      <div class="grow">${f ? `<div class="muted" style="font-size:12px">${esc(t("focusingOn"))}</div><div style="font-weight:700;margin:3px 0 12px" class="ell">${esc(f.task_id && P.ix.tasks.get(f.task_id) ? P.ix.tasks.get(f.task_id).title : t("minBlock", { n: f.planned_min }))}</div>
        <button class="btn" style="width:100%;justify-content:center" data-act="focusStop">${ic("stop")}${esc(t("end"))}</button>`
      : `<div class="muted" style="font-size:12px;margin-bottom:5px">${esc(t("focusOn"))}</div><select id="focusTask"><option value="">${esc(t("justFocus"))}</option>${myOpen.map((tk) => `<option value="${tk.id}">${esc(tk.title)}</option>`).join("")}</select>
        <button class="btn primary" style="width:100%;justify-content:center;margin-top:10px" data-act="focusStart">${ic("play")}${esc(t("startFocus"))}</button>`}</div></div>
    <div class="focus-today"><div class="row" style="font-size:12.5px;margin-bottom:7px"><span class="muted">${esc(t("focusedToday"))}</span><b class="right">${fmtH(focusToday)}h · ${t("sessions", { n: sessionsToday })}</b></div>${bar(pct(focusToday, 2), "linear-gradient(90deg,#f59e0b,#fb923c)")}</div></div>`;

  const myList = myOpen.slice().sort(sortDue).slice(0, 7);
  const tasksCard = `<div class="card"><div class="card-h"><div><h3>${esc(t("myTasks"))}</h3><div class="sub">${esc(t("dueTodayLate"))}</div></div><a href="#/tasks" class="link">${esc(t("allTasks"))}</a></div>
    <div class="tl">${myList.length ? myList.map(taskLine).join("") : empty("tasks", t("noMyTasks"))}</div></div>`;

  const ws = weekStart(now); const lws = addDays(ws, -7);
  const doneAll = countTasks().filter((tk) => tk.completed_at);
  const perDay = [0, 1, 2, 3, 4, 5, 6].map((i) => { const d = ymd(addDays(ws, i)); return doneAll.filter((tk) => ymd(new Date(tk.completed_at)) === d).length; });
  const thisWeek = sum(perDay);
  const lastWeek = doneAll.filter((tk) => { const c = new Date(tk.completed_at); return c >= lws && c < addDays(lws, dayDiff(now, ws) + 1); }).length;
  const delta = lastWeek ? Math.round(((thisWeek - lastWeek) / lastWeek) * 100) : (thisWeek ? 100 : 0);
  const maxD = Math.max(4, ...perDay);
  const weekCard = `<div class="card"><div class="card-h"><div><h3>${esc(t("thisWeek"))}</h3><div class="sub">${esc(t("teamFinished"))}</div></div><a href="#/insights" class="ibtn" style="width:28px;height:28px">${ic("arrowUR")}</a></div>
    <div class="row"><span class="big" style="font-size:24px">${thisWeek}</span><span class="muted">${esc(t("finishedSoFar"))}</span><span style="color:${delta >= 0 ? "var(--green)" : "var(--red)"};font-size:12px;font-weight:700">${delta >= 0 ? "+" : ""}${delta}% ${esc(t("vsLastWeek"))}</span></div>
    <div class="weekbars">${perDay.map((n, i) => `<div class="wb"><div class="track">${n ? `<span class="nv">${n}</span>` : ""}<div class="fill colbar" style="height:${(n / maxD) * 100}%;animation-delay:${i * 0.05}s"></div></div><div class="lb">${wdShort(addDays(ws, i))}</div></div>`).join("")}</div></div>`;

  let projs = liveProjects().filter((p) => isMember(p.id) && p.status !== "done");
  if (!projs.length) projs = liveProjects();
  const projCard = `<div class="card"><div class="card-h"><h3>${esc(t("nav_projects"))}</h3><a href="#/projects" class="link">${esc(t("seeAll"))}</a></div>
    ${projs.length ? projs.slice(0, 5).map(projRow).join("") : empty("folder", t("noProjects"))}</div>`;

  const tab = P.ui.rightTab;
  const ranked = activeUsers().filter((u) => u.sso).map((u) => ({ u, p: presence(u) })).filter((x) => x.p.k !== "offline")
    .sort((a, b) => ["online", "focus", "meeting", "away"].indexOf(a.p.k) - ["online", "focus", "meeting", "away"].indexOf(b.p.k));
  const rightCard = `<div class="card"><div class="card-h"><h3>${esc(t("rightNow"))}</h3><div class="seg"><button class="${tab === "team" ? "on" : ""}" data-act="rightTab" data-v="team">${esc(t("nav_team"))}</button><button class="${tab === "activity" ? "on" : ""}" data-act="rightTab" data-v="activity">${esc(t("activity"))}</button></div></div>
    ${tab === "team" ? (ranked.length ? ranked.slice(0, 8).map(({ u, p }) => `<div class="pres" data-act="openProfile" data-id="${u.id}">${avatar(u, "", true)}<div class="grow"><div class="nm ell">${esc(u.full_name)}</div><div class="sb ell">${esc(p.txt)}${p.sub ? " · " + esc(p.sub) : u.position ? " · " + esc(u.position) : ""}</div></div></div>`).join("") : empty("users", t("nobodyOnline")))
      : activityList(P.d.activity.slice(0, 8))}</div>`;

  return {
    title: esc(t(greet(), { name: firstName(me) })),
    sub: esc(fmtFull(now)) + " · " + esc(t("homeSub", { m: left.length, n: dueToday })),
    stats: stat(t("doneToday"), `${doneToday}<small> / ${tasksTarget}</small>`) + stat(t("focusToday"), fmtH(focusToday) + "h") + stat(t("overdue"), overdue),
    actions: `<button class="btn" data-act="newTask">${ic("plus")}${esc(t("newTask"))}</button>${nxt ? `<button class="btn primary" data-act="openEvent" data-id="${nxt.e.id}">${ic("video")}${esc(t("next"))}: ${fmtTime(nxt.s)}</button>` : ""}`,
    body: `<div class="grid g-home">${ringsCard}${upCard}${focusCard}</div>
      <div class="grid g-12" style="margin-top:18px">${tasksCard}${weekCard}</div>
      <div class="grid g-21" style="margin-top:18px">${projCard}${rightCard}</div>`,
  };
}
function sortDue(a, b) {
  const ad = a.due_date || "9999", bd = b.due_date || "9999";
  return ad < bd ? -1 : ad > bd ? 1 : PRIO_W[a.priority] - PRIO_W[b.priority];
}
function taskLine(tk) {
  const p = PJ(tk.project_id); const d = dueInfo(tk.due_date, tk.status === "done"); const si = stepInfo(tk.id);
  return `<div class="trow ${tk.status === "done" ? "done" : ""}" data-act="openTask" data-id="${tk.id}">
    <button class="chk ${tk.status === "done" ? "on" : ""}" data-act="toggleDone" data-id="${tk.id}">${ic("check")}</button>
    <div class="grow"><div class="tt ell">${esc(tk.title)}</div><div class="meta">${projChip(p)}<span class="${d.cls}">${esc(d.txt)}</span>${si ? `<span class="${si.late ? "due-over" : ""}">${ic("steps")} ${si.done}/${si.total}</span>` : ""}</div></div>
    ${tk.priority === "urgent" || tk.priority === "high" ? prioBadge(tk.priority) : ""}</div>`;
}
function projRow(p) {
  const pr = projProgress(p.id); const d = p.target_date ? fmtDay(parseYmd(p.target_date)) : "—";
  return `<div class="prow" data-act="goProject" data-id="${p.id}">${ptile(p)}<div style="min-width:0"><div class="nm ell">${esc(p.name)}</div><div class="sb ell">${esc(t("pst_" + p.status))} · ${esc(t("dueOn", { d }))}</div></div>
    ${bar(pr.pct, pColor(p))}<b style="font-size:13px">${pr.pct}%</b>${stack(projMembers(p.id), 3)}</div>`;
}
function activityText(a) {
  const u = U(a.user_id); const pr = a.params || {};
  return t("act_" + a.action, { who: u ? firstName(u) : "?", title: pr.title || pr.name || "", n: pr.count || "", st: pr.status ? tStatus(pr.status) : "", task: pr.task || "" });
}
function activityList(list) {
  if (!list.length) return empty("refresh", t("noActivity"));
  return list.map((a) => `<div class="act">${avatar(U(a.user_id), "s")}<div class="grow"><div>${esc(activityText(a))}</div><div class="tm">${esc(ago(a.created_at))}</div></div></div>`).join("");
}
/* P-One client — tasks, calendar, projects */

/* ---------------- TASKS ---------------- */
function filteredTasks() {
  const f = P.ui.tf; const q = f.q.trim().toLowerCase();
  return liveTasks().filter((tk) => {
    if (f.project && String(tk.project_id) !== String(f.project)) return false;
    if (f.mine && tk.assignee_id !== P.me.id && !(P.ix.supp.get(tk.id) || []).includes(P.me.id) && !stepsOf(tk.id).some((s) => s.assignee_id === P.me.id)) return false;
    if (f.prio && tk.priority !== f.prio) return false;
    if (q) {
      const p = PJ(tk.project_id); const u = U(tk.assignee_id);
      const hay = [tk.title, p && p.name, u && u.full_name, tk.description, ...stepsOf(tk.id).map((s) => s.title)].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
const bySort = (a, b) => a.sort_order - b.sort_order || a.id - b.id;
function boardCard(tk) {
  const p = PJ(tk.project_id); const d = dueInfo(tk.due_date, tk.status === "done"); const cc = P.ix.comments.get(tk.id) || 0; const dc = detailCount("task", tk.id);
  return `<div class="bcard ${tk.status === "done" ? "is-done" : ""}" data-drag="${tk.id}" data-act="openTask" data-id="${tk.id}">
    <div class="row" style="gap:6px">${projChip(p)}<span class="right"></span>${tk.priority === "urgent" || tk.priority === "high" ? prioBadge(tk.priority) : ""}<span class="grip" title="${esc(t("dragToMove"))}">${ic("grip")}</span></div>
    <div class="tt">${tk.status === "done" ? `<span class="donechk">${ic("check")}</span>` : ""}${esc(tk.title)}</div>
    ${stepBar(tk, p)}
    <div class="row meta2"><span class="${d.cls}">${d.txt ? ic("calendar") + esc(d.txt) : ""}</span>${cc ? `<span>${ic("message")}${cc}</span>` : ""}${dc ? `<span>${ic("slides")}${dc}</span>` : ""}<span class="right">${avatar(U(tk.assignee_id), "s")}</span></div></div>`;
}
function viewTasks() {
  const all = liveTasks(); const today = todayS(); const ws = weekStart(new Date()); const we = ymd(addDays(ws, 6));
  const open = all.filter((tk) => tk.status !== "done");
  const list = filteredTasks();
  const f = P.ui.tf;
  const filters = `<div class="card" style="padding:10px;margin-bottom:18px"><div class="row wrap gap-s">
    <select style="width:auto;min-width:170px" data-change="tfProject"><option value="">${esc(t("allProjects"))}</option>${liveProjects().map((p) => `<option value="${p.id}" ${String(f.project) === String(p.id) ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
    <button class="btn ${f.mine ? "primary" : ""}" data-act="tfMine">${avatar(P.me, "s")}${esc(t("mineOnly"))}</button>
    <select style="width:auto;min-width:140px" data-change="tfPrio"><option value="">${esc(t("anyPriority"))}</option>${PRIOS.map((p) => `<option value="${p}" ${f.prio === p ? "selected" : ""}>${esc(tPrio(p))}</option>`).join("")}</select>
    <div class="grow" style="min-width:200px"><input type="search" id="tfq" placeholder="${esc(t("filterPh"))}" value="${esc(f.q)}" data-input="tfQ"></div></div></div>`;
  let body;
  if (P.ui.taskView === "board") {
    body = `<div class="board">${TASK_STATUS.map((s) => {
      const items = list.filter((tk) => tk.status === s).sort(bySort);
      return `<div class="bcol" data-drop="${s}"><h4><span class="st" style="--c:${STATUS_C[s]}">${esc(tStatus(s))}</span><span class="faint">${items.length}</span>
        <button class="ibtn right" style="width:26px;height:26px" data-act="newTask" data-status="${s}">${ic("plus")}</button></h4>
        ${items.map(boardCard).join("")}</div>`;
    }).join("")}</div>`;
  } else {
    const sk = P.ui.taskSort;
    const sorter = sk === "priority" ? (a, b) => PRIO_W[a.priority] - PRIO_W[b.priority] || sortDue(a, b) : sk === "manual" ? bySort : sortDue;
    body = `<div class="card"><div class="card-h"><div><h3>${esc(t("allTasks"))}</h3><div class="sub">${esc(t("nOnBoard", { n: list.length }))} · ${esc(t("dragHint"))}</div></div>
      <div class="seg">${["due", "priority", "manual"].map((k) => `<button class="${sk === k ? "on" : ""}" data-act="taskSort" data-v="${k}">${esc(t("sort_" + k))}</button>`).join("")}</div></div>
      ${TASK_STATUS.map((s) => {
        const items = list.filter((tk) => tk.status === s).sort(sorter);
        const closed = !!P.ui.collapsed[s];
        return `<div class="grp-h ${closed ? "closed" : ""}" data-act="collapse" data-v="${s}">${ic("chevD")}<span class="st" style="--c:${STATUS_C[s]}">${esc(tStatus(s))}</span><span class="n">${items.length}</span></div>
          ${closed ? "" : `<div class="tl dropzone" data-drop="${s}">${items.map(taskRowFull).join("")}${items.length ? "" : `<div class="empty-drop">${esc(t("dropHere"))}</div>`}</div>`}`;
      }).join("")}</div>`;
  }
  return {
    title: esc(t("nav_tasks")),
    sub: esc(t("tasksSub", { n: open.length, p: new Set(open.map((tk) => tk.project_id)).size })),
    stats: stat(t("open"), open.length) + stat(t("dueThisWeek"), open.filter((tk) => tk.due_date && tk.due_date >= ymd(ws) && tk.due_date <= we).length)
      + stat(t("overdue"), open.filter((tk) => tk.due_date && tk.due_date < today).length)
      + stat(t("doneThisWeek"), all.filter((tk) => tk.completed_at && new Date(tk.completed_at) >= ws).length),
    actions: `<div class="seg"><button class="${P.ui.taskView === "board" ? "on" : ""}" data-act="taskView" data-v="board">${ic("board")}${esc(t("board"))}</button><button class="${P.ui.taskView === "list" ? "on" : ""}" data-act="taskView" data-v="list">${ic("list")}${esc(t("list"))}</button></div>
      <button class="btn primary" data-act="newTask">${ic("plus")}${esc(t("newTask"))}</button>`,
    body: filters + body,
  };
}
function taskRowFull(tk) {
  const d = dueInfo(tk.due_date, tk.status === "done"); const sup = P.ix.supp.get(tk.id) || []; const si = stepInfo(tk.id); const p = PJ(tk.project_id);
  return `<div class="trow cols ${tk.status === "done" ? "done" : ""}" data-drag="${tk.id}" data-drag-mode="handle" data-act="openTask" data-id="${tk.id}">
    <div class="row" style="min-width:0"><span class="grip" title="${esc(t("dragToMove"))}">${ic("grip")}</span><button class="chk ${tk.status === "done" ? "on" : ""}" data-act="toggleDone" data-id="${tk.id}">${ic("check")}</button><span class="tt ell">${esc(tk.title)}</span>
      ${si ? `<span class="stepmini ${si.late ? "late" : ""}">${si.done}/${si.total}</span>` : ""}</div>
    <div class="hide-s" style="min-width:0">${projChip(p)}</div>
    <div class="hide-s ${d.cls}" style="font-size:12.5px">${d.txt ? `<span class="dcal">${ic("calendar")}</span>` + esc(d.txt) : "—"}</div>
    <div>${prioBadge(tk.priority)}</div>
    <div class="row" style="justify-content:flex-end">${sup.length ? stack([tk.assignee_id, ...sup].filter(Boolean), 2) : avatar(U(tk.assignee_id), "s")}</div></div>`;
}
async function updateTaskLocal(tk, patch, label, extraUndo) {
  const prev = {}; Object.keys(patch).forEach((k) => { prev[k] = tk[k]; });
  const prevCompleted = tk.completed_at;
  Object.assign(tk, patch);
  if (patch.status) tk.completed_at = patch.status === "done" ? (prevCompleted || new Date().toISOString()) : null;
  renderAll(true);
  try {
    await api("PATCH", "tasks/" + tk.id, patch);
    if (label !== false) {
      const msg = label || (patch.status && patch.status !== prev.status ? (patch.status === "done" ? t("markedDone") : t("movedTo", { s: tStatus(patch.status) })) : t("reordered"));
      pushUndo(msg, async () => { await api("PATCH", "tasks/" + tk.id, prev); if (extraUndo) await extraUndo(); }, patch.status === "done" ? "check" : "board");
    }
    refresh();
  } catch (e) { Object.assign(tk, prev); tk.completed_at = prevCompleted; renderAll(true); toast(e.message, "err"); }
}

/* ---------------- CALENDAR ---------------- */
function dayItems(d) {
  const s = sod(d), e = addDays(s, 1); const ds = ymd(d);
  const ev = occurrences(s, e).map((o) => ({ type: "ev", o }));
  const tk = liveTasks().filter((x) => x.due_date === ds).map((x) => ({ type: "task", tk: x }));
  return { ev, tk };
}
function viewCalendar() {
  if (!P.ui.calCursor) P.ui.calCursor = sod(new Date());
  if (!P.ui.calSel) P.ui.calSel = todayS();
  const cur = P.ui.calCursor; const mode = P.ui.calMode; const today = todayS();
  let days;
  if (mode === "week") { const ws = weekStart(cur); days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(ws, i)); }
  else { const first = new Date(cur.getFullYear(), cur.getMonth(), 1); const gs = weekStart(first); days = Array.from({ length: 42 }, (_, i) => addDays(gs, i)); }
  const wsAll = weekStart(new Date());
  const weekCount = occurrences(wsAll, addDays(wsAll, 7)).length;
  const cells = days.map((d) => {
    const ds = ymd(d); const { ev, tk } = dayItems(d);
    const items = [...ev.map((x) => `<div class="ev" style="--c:${KIND_C[x.o.e.kind]}" title="${esc(x.o.e.title)}">${esc(x.o.e.title)}</div>`), ...tk.map((x) => `<div class="ev task" style="--c:${pColor(PJ(x.tk.project_id))}" title="${esc(x.tk.title)}">${x.tk.status === "done" ? "✓ " : "○ "}${esc(x.tk.title)}</div>`)];
    const max = mode === "week" ? 14 : 3;
    return `<div class="cday ${mode === "week" ? "week" : ""} ${mode === "month" && d.getMonth() !== cur.getMonth() ? "out" : ""} ${ds === today ? "today" : ""} ${ds === P.ui.calSel ? "sel" : ""}" data-act="calSel" data-v="${ds}">
      <div class="dn"><span>${d.getDate()}</span>${items.length > max ? `<span class="more">+${items.length - max} ${esc(t("more"))}</span>` : ""}</div>${items.slice(0, max).join("")}</div>`;
  }).join("");
  const title = mode === "week" ? `${fmtDay(days[0])} – ${fmtDay(days[6])}` : fmt(cur, { month: "long", year: "numeric" });
  const head = (mode === "week" ? days : days.slice(0, 7)).map((d) => `<div>${esc(wdShort(d).toUpperCase())}${mode === "week" ? " " + d.getDate() : ""}</div>`).join("");
  return {
    title: esc(title), sub: esc(t("eventsThisWeek", { n: weekCount })),
    actions: `<div class="seg"><button data-act="calNav" data-v="-1">${ic("chevL")}</button><button data-act="calToday">${esc(t("today"))}</button><button data-act="calNav" data-v="1">${ic("chevR")}</button></div>
      <div class="seg"><button class="${mode === "month" ? "on" : ""}" data-act="calMode" data-v="month">${esc(t("month"))}</button><button class="${mode === "week" ? "on" : ""}" data-act="calMode" data-v="week">${esc(t("week"))}</button></div>
      <button class="btn primary" data-act="newEvent">${ic("calendar")}${esc(t("newEvent"))}</button>`,
    body: `<div class="grid" style="grid-template-columns:minmax(0,1fr) 340px;align-items:start"><div class="card cal"><div class="cal-head">${head}</div><div class="cal-grid">${cells}</div></div>${dayPanel(parseYmd(P.ui.calSel))}</div>`,
  };
}
function dayPanel(d) {
  const { ev, tk } = dayItems(d); const now = new Date(); const isToday = ymd(d) === todayS();
  let nowShown = !isToday;
  const lines = ev.map(({ o }) => {
    let pre = "";
    if (!nowShown && o.s > now) { pre = `<div class="nowline">${fmtTime(now)}</div>`; nowShown = true; }
    const att = attendees(o.e.id);
    return pre + `<div class="tlx" data-act="openEvent" data-id="${o.e.id}"><div><div class="tm">${fmtTime(o.s)}</div><div class="du">${o.e.duration_min >= 60 ? fmtH(o.e.duration_min / 60) + " h" : o.e.duration_min + " min"}</div></div>
      <div class="bx" style="--c:${KIND_C[o.e.kind]}"><b>${esc(o.e.title)}</b>${o.e.location ? `<div class="sb">${ic("mapPin")}${esc(o.e.location)}</div>` : `<div class="sb"></div>`}
      <div class="row gap-s">${stack(att, 4)}<span class="chip">${ic(KIND_I[o.e.kind])}${esc(t("kind_" + o.e.kind))}</span></div></div></div>`;
  }).join("") + (!nowShown && ev.length ? `<div class="nowline">${fmtTime(now)}</div>` : "");
  return `<div class="card day-panel"><div class="card-h"><div><h3 style="font-size:20px">${esc(isToday ? t("today") : fmt(d, { weekday: "long" }))}</h3><div class="sub">${esc(fmt(d, { month: "long", day: "numeric" }))} · ${esc(t("nEvents", { n: ev.length }))}</div></div>
    <button class="btn sm" data-act="newEvent" data-date="${ymd(d)}">${ic("plus")}${esc(t("addEvent"))}</button></div>
    ${ev.length ? lines : empty("calendar", t("noEventsDay"))}
    <div style="border-top:1px solid var(--line);margin-top:12px;padding-top:12px"><div class="row" style="font-weight:700;margin-bottom:6px">${esc(t("dueThisDay"))}<span class="chip">${tk.length}</span></div>
    <div class="tl">${tk.length ? tk.map((x) => taskLine(x.tk)).join("") : `<div class="faint" style="font-size:12.5px;padding:6px 0">${esc(t("nothingDue"))}</div>`}</div></div></div>`;
}

/* ---------------- PROJECTS ---------------- */
function viewProjects() {
  if (P.route.id) return viewProject(P.route.id);
  const f = P.ui.projFilter;
  let list = P.d.projects.filter((p) => (f === "archived" ? p.archived : !p.archived));
  if (f === "mine") list = list.filter((p) => isMember(p.id));
  const live = liveProjects();
  return {
    title: esc(t("nav_projects")), sub: esc(t("projectsSub", { n: live.length, m: live.filter((p) => isMember(p.id)).length })),
    actions: `<div class="seg">${["active", "mine", "archived"].map((k) => `<button class="${f === k ? "on" : ""}" data-act="projFilter" data-v="${k}">${esc(t("pf_" + k))}</button>`).join("")}</div>
      <button class="btn primary" data-act="newProject">${ic("plus")}${esc(t("newProject"))}</button>`,
    body: list.length ? `<div class="grid g-auto">${list.map((p) => {
      const pr = projProgress(p.id); const lead = U(p.lead_id);
      return `<div class="card pcard" data-act="goProject" data-id="${p.id}"><div class="row">${ptile(p)}<span class="chip">${esc(t("grp_" + p.category))}</span><span class="right st" style="--c:${STATUS_C[p.status] || "#999"}">${esc(t("pst_" + p.status))}</span></div>
        <div class="nm ell">${esc(p.name)}</div><div class="ds">${esc(p.description || t("noDescription"))}</div>
        <div class="row" style="margin-bottom:8px;font-size:12.5px"><span class="muted">${esc(t("progress"))}</span><b class="right">${pr.pct}%</b></div>${bar(pr.pct, pColor(p))}
        <div class="row" style="margin-top:14px;font-size:12.5px">${stack(projMembers(p.id), 4)}<span class="right muted">${lead ? esc(t("leadBy", { n: firstName(lead) })) + " · " : ""}${p.target_date ? esc(fmtDay(parseYmd(p.target_date))) : "—"}</span></div></div>`;
    }).join("")}</div>` : `<div class="card">${empty("folder", t("noProjects"))}</div>`,
  };
}
function detailsCard(type, id, title) {
  const n = detailCount(type, id);
  return `<div class="card"><div class="card-h"><div><h3>${esc(t("details"))}</h3><div class="sub">${esc(t("detailsSub", { n }))}</div></div>
    <button class="btn primary sm" data-act="openDetails" data-type="${type}" data-id="${id}" data-title="${esc(title)}">${ic("slides")}${esc(n ? t("openDetails") : t("addSlides"))}</button></div>
    <div class="thumbs" data-thumbs="${type}:${id}">${n ? `<div class="faint" style="font-size:12px">…</div>` : `<div class="thumb-empty" data-act="openDetails" data-type="${type}" data-id="${id}" data-title="${esc(title)}">${ic("plus")}<span>${esc(t("detailsEmpty"))}</span></div>`}</div></div>`;
}
async function loadThumbs(type, id) {
  const box = $(`[data-thumbs="${type}:${id}"]`); if (!box || !window.P1Details) return;
  if (!detailCount(type, id)) { if (box.classList.contains("sm")) box.innerHTML = ""; return; }
  try {
    const r = await api("GET", `details/${type}/${id}`);
    const el = $(`[data-thumbs="${type}:${id}"]`); if (!el) return;
    el.innerHTML = r.slides.slice(0, 8).map((s, i) => `<div class="thumb" data-act="openDetails" data-type="${type}" data-id="${id}" data-slide="${s.id}" title="${esc(s.title || t("slideN", { n: i + 1 }))}">${window.P1Details.thumb(s.data, el.classList.contains("sm") ? 128 : 176)}<span>${i + 1}</span></div>`).join("")
      + (r.slides.length > 8 ? `<div class="thumb more">+${r.slides.length - 8}</div>` : "");
  } catch (_) {}
}
function viewProject(id) {
  const p = PJ(id);
  if (!p) return { title: esc(t("nav_projects")), body: `<div class="card">${empty("folder", t("projectNotFound"))}</div>` };
  const pr = projProgress(id); const lead = U(p.lead_id); const mem = projMembers(id); const member = isMember(id); const mgr = canManage(p);
  const pinned = P.d.pins.includes(id);
  const daysLeft = p.target_date ? dayDiff(parseYmd(p.target_date), new Date()) : null;
  const start = p.start_date ? parseYmd(p.start_date) : sod(new Date(p.created_at));
  const end = p.target_date ? parseYmd(p.target_date) : null;
  const tpos = end && end > start ? clamp(((Date.now() - start) / (end - start)) * 100, 0, 100) : null;
  const tasks = P.d.tasks.filter((tk) => tk.project_id === id && !tk.archived_at);
  const groups = TASK_STATUS.map((s) => {
    const items = tasks.filter((tk) => tk.status === s).sort(bySort);
    if (!items.length) return "";
    if (s === "done" && P.ui.collapsed["p_done"] !== false) return `<div class="tg-h"><span class="st" style="--c:${STATUS_C.done}">${esc(tStatus("done"))}</span><span class="faint">${items.length}</span><button class="link right" data-act="showDone">${esc(t("show"))}</button></div>`;
    return `<div class="tgroup"><div class="tg-h"><span class="st" style="--c:${STATUS_C[s]}">${esc(tStatus(s))}</span><span class="faint">${items.length}</span></div><div class="tbox">${items.map((tk) => {
      const d = dueInfo(tk.due_date, s === "done"); const si = stepInfo(tk.id);
      return `<div class="tr" data-act="openTask" data-id="${tk.id}"><span class="grow ell">${esc(tk.title)}</span>${si ? `<span class="stepmini ${si.late ? "late" : ""}">${si.done}/${si.total}</span>` : ""}${prioBadge(tk.priority)}<span class="${d.cls} muted" style="font-size:12px;min-width:54px;text-align:right">${esc(d.txt)}</span>${avatar(U(tk.assignee_id), "s")}</div>`;
    }).join("")}</div></div>`;
  }).join("");
  const now = new Date();
  const evs = occurrences(now, addDays(now, 45), P.d.events.filter((e) => e.project_id === id)).slice(0, 4);
  const acts = P.d.activity.filter((a) => a.project_id === id).slice(0, 6);
  const overview = `<div class="card"><div class="card-h"><h3>${esc(t("overview"))}</h3>${mgr ? `<button class="btn sm" data-act="editProject" data-id="${id}">${ic("edit")}${esc(t("edit"))}</button>` : ""}</div>
    <div class="grid g-2" style="gap:10px"><div class="kv"><div class="k">${esc(t("lead"))}</div><div class="row">${avatar(lead, "s")}<b class="ell" style="color:var(--acc2)">${esc(lead ? lead.full_name : "—")}</b></div></div>
    <div class="kv"><div class="k">${esc(t("status"))}</div><span class="st" style="--c:${STATUS_C[p.status]}">${esc(t("pst_" + p.status))}</span></div></div>
    <div class="timeline" style="--pc:${pColor(p)}"><i style="width:${tpos == null ? pr.pct : tpos}%"></i>${tpos != null ? `<span class="today" style="left:${tpos}%"><span>${esc(t("today"))}</span></span>` : ""}</div>
    <div class="row" style="font-size:12px"><div><div class="muted">${esc(t("started"))}</div><b>${esc(fmtDay(start))}</b></div><div class="right" style="text-align:right"><div class="muted">${esc(t("due"))}</div><b>${end ? esc(fmtDay(end)) : "—"}</b></div></div>
    <div class="row" style="margin:18px 0 10px"><b>${esc(t("people"))}</b><span class="chip">${mem.length}</span>${mgr ? `<button class="link right" data-act="addMembers" data-id="${id}">+ ${esc(t("addPeople"))}</button>` : ""}</div>
    <div class="people">${mem.map(U).filter(Boolean).map((u) => { const ps = presence(u); return `<div class="person" data-act="openProfile" data-id="${u.id}">${avatar(u, "", true)}<div style="min-width:0"><div class="ell" style="font-weight:650;font-size:13px">${esc(u.full_name)}</div><div class="faint" style="font-size:11.5px">${u.id === p.lead_id ? esc(t("lead")) + " · " : ""}${esc(ps.txt)}</div></div>${mgr && u.id !== p.lead_id ? `<button class="ibtn x" style="width:24px;height:24px" data-act="removeMember" data-pid="${id}" data-id="${u.id}" title="${esc(t("remove"))}">${ic("x")}</button>` : ""}</div>`; }).join("")}</div></div>`;
  const coming = `<div class="card"><div class="card-h"><h3>${esc(t("comingUp"))}</h3><button class="link" data-act="newEvent" data-project="${id}">+ ${esc(t("newEvent"))}</button></div>
    ${evs.length ? evs.map((o) => `<div class="row" style="padding:7px 0;cursor:pointer" data-act="openEvent" data-id="${o.e.id}"><div class="datebox"><div class="m">${esc(fmt(o.s, { month: "short" }))}</div><div class="d">${o.s.getDate()}</div></div><div class="grow"><b class="ell" style="display:block">${esc(o.e.title)}</b><span class="muted" style="font-size:12px">${esc(fmt(o.s, { weekday: "short" }))} · ${fmtTime(o.s)}${o.e.location ? " · " + esc(o.e.location) : ""}</span></div>${stack(attendees(o.e.id), 3)}</div>`).join("") : `<div class="faint" style="font-size:12.5px">${esc(t("noUpcoming"))}</div>`}
    <div style="font-weight:700;margin:16px 0 4px">${esc(t("recentActivity"))}</div>${activityList(acts)}</div>`;
  const tcard = `<div class="card"><div class="card-h"><div><h3>${esc(t("tasks"))}</h3><div class="sub">${esc(t("openDone", { o: pr.open, d: pr.done }))}</div></div>${member || isMgr() ? `<button class="btn primary sm" data-act="newTask" data-project="${id}">${ic("plus")}${esc(t("addTask"))}</button>` : ""}</div>
    ${tasks.length ? groups : empty("tasks", t("noTasksYet"))}</div>`;
  return {
    title: `<span class="row" style="gap:14px"><button class="ibtn glass" style="width:38px;height:38px" data-act="back">${ic("chevL")}</button>${ptile(p, true)}<span class="ell">${esc(p.name)}</span></span>`,
    sub: esc(p.description || "") + (p.archived ? ` · <b>${esc(t("archived"))}</b>` : ""),
    stats: stat(t("progress"), pr.pct + "%") + stat(t("openTasks"), pr.open) + stat(t("done"), pr.done) + stat(t("daysLeft"), daysLeft == null ? "—" : daysLeft) + stat(t("category"), `<span style="font-size:15px">${esc(t("grp_" + p.category))}</span>`),
    actions: `<button class="btn ${pinned ? "primary" : ""}" data-act="pin" data-id="${id}">${ic("pin")}${esc(pinned ? t("pinned1") : t("pin"))}</button>
      ${member ? (p.lead_id !== P.me.id ? `<button class="btn" data-act="leave" data-id="${id}">${esc(t("leave"))}</button>` : "") : `<button class="btn primary" data-act="join" data-id="${id}">${ic("plus")}${esc(t("join"))}</button>`}
      <button class="btn" data-act="openDetails" data-type="project" data-id="${id}" data-title="${esc(p.name)}">${ic("slides")}${esc(t("details"))}</button>
      <button class="btn" data-act="newEvent" data-project="${id}">${ic("calendar")}${esc(t("newEvent"))}</button>`,
    body: `<div class="grid g-2" style="align-items:start"><div class="grid">${overview}${detailsCard("project", id, p.name)}${coming}</div>${tcard}</div>`,
    after: () => loadThumbs("project", id),
  };
}
/* P-One client — insights, team, settings, admin */

/* ---------------- INSIGHTS ---------------- */
function smoothPath(pts, yMax) {
  if (pts.length < 2) return "";
  const cy = (v) => (yMax != null ? Math.min(v, yMax) : v);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = cy(p1[1] + (p2[1] - p0[1]) / 6);
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = cy(p2[1] - (p3[1] - p1[1]) / 6);
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}
function lineChart(cur, prev, labels) {
  const W = 640, H = 220, L = 30, R = 10, T = 12, B = 26;
  const max = Math.max(4, ...cur, ...prev); const n = cur.length;
  const x = (i) => L + (n > 1 ? (i / (n - 1)) * (W - L - R) : 0); const y = (v) => T + (1 - v / max) * (H - T - B);
  const pc = cur.map((v, i) => [x(i), y(v)]), pp = prev.map((v, i) => [x(i), y(v)]);
  const area = smoothPath(pc, H - B) + ` L${x(n - 1)},${H - B} L${x(0)},${H - B} Z`;
  const step = Math.max(1, Math.ceil(n / 8));
  return `<svg class="chart" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="lg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--acc2)" stop-opacity=".35"/><stop offset="1" stop-color="var(--acc2)" stop-opacity="0"/></linearGradient></defs>
    ${[0, 0.5, 1].map((f) => `<line class="gl" x1="${L}" x2="${W - R}" y1="${y(max * f)}" y2="${y(max * f)}"/><text x="${L - 8}" y="${y(max * f) + 4}" text-anchor="end">${Math.round(max * f)}</text>`).join("")}
    <path d="${area}" fill="url(#lg1)"/><path d="${smoothPath(pp, H - B)}" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 4"/>
    <path d="${smoothPath(pc, H - B)}" fill="none" stroke="var(--acc2)" stroke-width="2.5" stroke-linecap="round"/>
    ${labels.map((l, i) => ((i % step === 0 && n - 1 - i >= step / 2) || i === n - 1 ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(l)}</text>` : "")).join("")}</svg>`;
}
function colChart(vals, labels, unit) {
  const W = 640, H = 200, L = 42, B = 24, T = 10; const n = vals.length; const max = Math.max(1, ...vals);
  const bw = (W - L) / n;
  const step = Math.max(1, Math.ceil(n / 8));
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${[0, 0.5, 1].map((f) => `<line class="gl" x1="${L}" x2="${W}" y1="${T + (1 - f) * (H - T - B)}" y2="${T + (1 - f) * (H - T - B)}"/><text x="${L - 8}" y="${T + (1 - f) * (H - T - B) + 4}" text-anchor="end">${fmtH(max * f)}${unit}</text>`).join("")}
    ${vals.map((v, i) => { const h = (v / max) * (H - T - B); return `<rect class="colbar" style="animation-delay:${i * 0.015}s;transform-box:fill-box" x="${L + i * bw + bw * 0.18}" y="${H - B - h}" width="${bw * 0.64}" height="${Math.max(h, v ? 2 : 0)}" rx="3" fill="${i === n - 1 ? "var(--acc2)" : "color-mix(in srgb, var(--purple) 80%, transparent)"}"/>`; }).join("")}
    ${labels.map((l, i) => ((i % step === 0 && n - 1 - i >= step / 2) || i === n - 1 ? `<text x="${L + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle">${esc(l)}</text>` : "")).join("")}</svg>`;
}
function donut(parts, total, label) {
  const r = 52, c = 2 * Math.PI * r; let acc = 0;
  const segs = parts.map((p) => { const len = total ? (p.v / total) * c : 0; const s = `<circle r="${r}" fill="none" stroke="${p.c}" stroke-width="16" stroke-dasharray="${Math.max(0, len - 2)} ${c}" stroke-dashoffset="${-acc}" transform="rotate(-90)"/>`; acc += len; return s; }).join("");
  return `<svg width="150" height="150" viewBox="-75 -75 150 150"><circle r="${r}" fill="none" stroke="var(--glass-3)" stroke-width="16"/>${segs}
    <text y="2" text-anchor="middle" style="font-size:24px;font-weight:850;fill:var(--text)">${total}</text><text y="20" text-anchor="middle" style="font-size:11px;fill:var(--muted)">${esc(label)}</text></svg>`;
}
function viewInsights() {
  const R = P.ui.range; const now = new Date(); const s0 = sod(addDays(now, -(R - 1))); const p0 = addDays(s0, -R);
  const mgr = isMgr();
  const who = mgr ? (P.ui.insightUser ? parseInt(P.ui.insightUser, 10) : null) : P.me.id;
  const scope = liveTasks().filter((tk) => !who || tk.assignee_id === who);
  const done = scope.filter((tk) => tk.completed_at && new Date(tk.completed_at) >= s0);
  const donePrev = scope.filter((tk) => tk.completed_at && new Date(tk.completed_at) >= p0 && new Date(tk.completed_at) < s0);
  const onTime = done.filter((tk) => !tk.due_date || ymd(new Date(tk.completed_at)) <= tk.due_date);
  const onTimePrev = donePrev.filter((tk) => !tk.due_date || ymd(new Date(tk.completed_at)) <= tk.due_date);
  const cyc = (arr) => (arr.length ? sum(arr, (tk) => (new Date(tk.completed_at) - new Date(tk.created_at)) / 86400000) / arr.length : 0);
  const fs = P.d.focus.filter((f) => !who || f.user_id === who);
  const fCur = fs.filter((f) => new Date(f.started_at) >= s0); const fPrev = fs.filter((f) => new Date(f.started_at) >= p0 && new Date(f.started_at) < s0);
  const fH = sum(fCur, focusMinutes) / 60, fHp = sum(fPrev, focusMinutes) / 60;
  const days = Array.from({ length: R }, (_, i) => addDays(s0, i));
  const perDay = (arr, base) => days.map((d, i) => { const ds = ymd(addDays(base, i)); return arr.filter((tk) => ymd(new Date(tk.completed_at)) === ds).length; });
  const cur = perDay(done, s0), prev = perDay(donePrev, p0);
  const labels = days.map((d) => fmtDay(d));
  const focusDays = days.map((d) => { const ds = ymd(d); return sum(fCur.filter((f) => ymd(new Date(f.started_at)) === ds), focusMinutes) / 60; });
  const byProj = {}; done.forEach((tk) => { byProj[tk.project_id] = (byProj[tk.project_id] || 0) + 1; });
  const projParts = Object.entries(byProj).map(([pid, v]) => ({ p: PJ(+pid), v })).filter((x) => x.p).sort((a, b) => b.v - a.v);
  const top = projParts.slice(0, 5); const otherV = sum(projParts.slice(5), (x) => x.v);
  const parts = top.map((x) => ({ c: pColor(x.p), v: x.v, n: x.p.name })); if (otherV) parts.push({ c: "#8b91a3", v: otherV, n: t("others") });
  const delta = (a, b, inv) => { if (!b) return ""; const d = Math.round(((a - b) / b) * 100); const good = inv ? d <= 0 : d >= 0; return ` <span class="${good ? "up" : "down"}">${d >= 0 ? "+" : ""}${d}%</span>`; };
  const people = (who ? [U(who)] : activeUsers()).filter(Boolean).map((u) => ({ u, h: openHours(u.id) })).sort((a, b) => b.h / b.u.capacity - a.h / a.u.capacity);
  const over = people.filter((x) => x.h > x.u.capacity).length;
  const slow = scope.filter((tk) => tk.status !== "done").sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).slice(0, 4);
  const otPct = pct(onTime.length, done.length);
  const otPrev = pct(onTimePrev.length, donePrev.length);
  return {
    title: esc(t("nav_insights")), sub: esc(t(who && !mgr ? "insightsSubMe" : "insightsSub", { n: R })) + (who && mgr ? " · " + esc(U(who) ? U(who).full_name : "") : ""),
    stats: stat(t("completed"), done.length, delta(done.length, donePrev.length)) + stat(t("onTimeRate"), otPct + "%", donePrev.length ? ` <span class="${otPct >= otPrev ? "up" : "down"}">${otPct - otPrev >= 0 ? "+" : ""}${otPct - otPrev} pts</span>` : "")
      + stat(t("focusHours"), fmtH(fH) + "h", delta(fH, fHp)) + stat(t("avgCycle"), fmtH(cyc(done)) + "d", delta(cyc(done), cyc(donePrev), true)),
    actions: `${mgr ? `<select style="width:auto;min-width:180px" data-change="insightUser"><option value="">${esc(t("wholeTeam"))}</option>${activeUsers().map((u) => `<option value="${u.id}" ${String(P.ui.insightUser) === String(u.id) ? "selected" : ""}>${esc(u.full_name)}</option>`).join("")}</select>` : ""}
      <div class="seg">${[7, 30, 90].map((r) => `<button class="${R === r ? "on" : ""}" data-act="range" data-v="${r}">${r}D</button>`).join("")}</div>
      <button class="btn" data-act="exportCsv">${ic("download")}${esc(t("exportCsv"))}</button>`,
    body: `<div class="grid g-21">
      <div class="card"><div class="card-h"><div><h3>${esc(t("throughput"))}</h3><div class="sub">${esc(t("throughputSub"))}</div></div><div class="row" style="font-size:11.5px;gap:14px"><span class="row gap-s"><i style="width:14px;height:2px;background:var(--acc2);display:inline-block"></i>${esc(t("lastNDays", { n: R }))}</span><span class="row gap-s muted"><i style="width:14px;border-top:2px dashed var(--muted);display:inline-block"></i>${esc(t("previous"))}</span></div></div>
        <div class="row" style="margin-bottom:6px"><span class="big">${done.length}</span><span class="muted">${esc(t("finished"))}</span><span class="dlt">${delta(done.length, donePrev.length)}</span></div>${lineChart(cur, prev, labels)}</div>
      <div class="card"><div class="card-h"><div><h3>${esc(t("byProject"))}</h3><div class="sub">${esc(t("byProjectSub"))}</div></div></div>
        ${parts.length ? `<div class="donut-wrap">${donut(parts, done.length, t("finished"))}<div class="dleg">${parts.map((p) => `<div class="r"><span class="dot" style="background:${p.c}"></span><span class="ell">${esc(p.n)}</span><span class="n">${p.v}</span><span class="p">${pct(p.v, done.length)}%</span></div>`).join("")}</div></div>` : empty("chart", t("noData"))}</div>
      <div class="card"><div class="card-h"><div><h3>${esc(t("focus"))}</h3><div class="sub">${esc(t("focusChartSub"))}</div></div></div>
        <div class="row" style="margin-bottom:6px"><span class="big">${fmtH(fH)}</span><span class="muted">${esc(t("hoursAbout", { n: fmtH(fH / R) }))}</span></div>${colChart(focusDays, labels, "h")}</div>
      <div class="card" style="grid-row:span 2"><div class="card-h"><div><h3>${esc(t("workload"))}</h3><div class="sub">${esc(t("workloadSub"))}</div></div><span class="chip">${over ? esc(t("nOver", { n: over })) : esc(t("allWithin"))}</span></div>
        <div class="row" style="font-size:11.5px;gap:14px;margin-bottom:8px"><span class="row gap-s"><span class="dot" style="background:var(--acc2)"></span>${esc(t("openWork"))}</span><span class="row gap-s"><i style="width:2px;height:10px;background:var(--text);display:inline-block"></i>${esc(t("capacity"))}</span><span class="row gap-s"><span class="dot" style="background:var(--red)"></span>${esc(t("overCapacity"))}</span></div>
        ${people.map(({ u, h }) => { const scale = Math.max(u.capacity * 1.25, h); return `<div class="wl" data-act="openProfile" data-id="${u.id}" style="cursor:pointer"><div class="row" style="min-width:0">${avatar(u, "")}<div style="min-width:0"><div class="nm ell">${esc(u.full_name)}</div><div class="sb ell">${esc(u.position || t("grp_" + u.grp))}</div></div></div>${bar((h / scale) * 100, h > u.capacity ? "var(--red)" : "var(--acc2)", (u.capacity / scale) * 100)}<div class="h">${fmtH(h)}h<small> / ${u.capacity}h</small></div></div>`; }).join("")}</div>
      <div class="card"><div class="card-h"><div><h3>${esc(t("onTime"))}</h3><div class="sub">${esc(t("onTimeSub", { n: R }))}</div></div></div>
        <div class="row" style="margin-bottom:10px"><span class="big" style="font-size:44px">${otPct}<small>%</small></span><span class="muted">${esc(t("onOrBefore"))}</span></div>
        <div class="bar" style="height:10px;display:flex;gap:3px;background:none"><i style="position:relative;flex:${onTime.length || 0.001};--c:var(--green)"></i><i style="position:relative;flex:${done.length - onTime.length || 0.001};--c:var(--red)"></i></div>
        <div class="row" style="font-size:12px;margin:8px 0 14px"><span class="dot" style="background:var(--green)"></span>${onTime.length} ${esc(t("onTimeLower"))}<span class="dot" style="background:var(--red);margin-left:8px"></span>${done.length - onTime.length} ${esc(t("late"))}</div>
        <div style="font-weight:700;font-size:12.5px;margin-bottom:4px" class="muted">${esc(t("slowestOpen"))}</div>
        ${slow.length ? slow.map((tk) => `<div class="row" style="padding:7px 0;cursor:pointer" data-act="openTask" data-id="${tk.id}">${avatar(U(tk.assignee_id), "s")}<div class="grow"><div class="ell" style="font-weight:650">${esc(tk.title)}</div><div class="row gap-s" style="font-size:12px">${projChip(PJ(tk.project_id))}<span class="muted">${esc(U(tk.assignee_id) ? firstName(U(tk.assignee_id)) : "")}</span></div></div><div style="text-align:right"><b>${dayDiff(new Date(), new Date(tk.created_at))}d</b><div class="faint" style="font-size:11px">${esc(t("open").toLowerCase())}</div></div></div>`).join("") : `<div class="faint">${esc(t("noData"))}</div>`}</div>
    </div>`,
  };
}

/* ---------------- TEAM ---------------- */
const PRES_ORDER = { online: 0, focus: 1, meeting: 2, away: 3, offline: 4 };
function teamsChat(u) { return u && u.email ? `https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(u.email)}` : ""; }
function viewTeam() {
  const g = P.ui.teamGrp;
  const users = activeUsers().filter((u) => g === "all" || u.grp === g);
  const pres = activeUsers().map((u) => presence(u));
  const online = pres.filter((p) => p.k !== "offline").length;
  const inFocus = pres.filter((p) => p.k === "focus").length;
  const loads = activeUsers().map((u) => openHours(u.id) / (u.capacity || 40));
  const avgLoad = loads.length ? Math.round((sum(loads) / loads.length) * 100) : 0;
  users.sort((a, b) => (b.id === P.me.id) - (a.id === P.me.id) || PRES_ORDER[presence(a).k] - PRES_ORDER[presence(b).k] || a.full_name.localeCompare(b.full_name));
  if (P.route.id) setTimeout(() => openProfile(P.route.id), 0);
  return {
    title: esc(t("nav_team")), sub: esc(t("teamSub", { n: activeUsers().length, g: GROUPS.length })) + ` · <span class="live-dot"></span>${esc(t("live"))}`,
    stats: stat(t("onlineNow"), `${online}<small> / ${activeUsers().length}</small>`) + stat(t("inFocus"), inFocus) + stat(t("avgLoad"), avgLoad + "%"),
    actions: `<div class="seg pills">${["all", ...GROUPS].map((k) => `<button class="${g === k ? "on" : ""}" data-act="teamGrp" data-v="${k}">${esc(k === "all" ? t("all") : t("grp_" + k))}</button>`).join("")}</div>`,
    body: users.length ? `<div class="grid g-auto">${users.map((u) => {
      const ps = presence(u); const h = openHours(u.id); const n = openTasks(u.id).length; const isMe = u.id === P.me.id;
      return `<div class="card tcard ${isMe ? "me" : ""}" data-tcard="${u.id}"><div class="top">${avatar(u, "m", true)}<div class="grow" style="min-width:0"><div class="nm ell">${esc(u.full_name)}${isMe ? ` <span class="you">${esc(t("you"))}</span>` : ""}</div><div class="ps ell">${esc(u.position || "—")}</div></div><span class="chip">${esc(t("grp_" + u.grp))}</span></div>
        <div class="row pres-line" style="margin-top:12px;font-size:12.5px"><span class="dot" data-pu="${u.id}" style="background:${ps.c}"></span><span data-pt="${u.id}">${esc(ps.txt)}</span><span class="muted ell" data-ps="${u.id}">${ps.sub ? "· " + esc(ps.sub) : ""}</span>${!u.sso ? `<span class="right chip faint">${esc(t("notJoined"))}</span>` : ""}</div>
        <div class="wlbox"><div class="row" style="font-size:12px;margin-bottom:8px"><span class="muted">${esc(t("workload"))}</span><b class="right">${fmtH(h)}h <span class="muted" style="font-weight:500">/ ${u.capacity}h</span></b></div>${bar(pct(h, u.capacity), h > u.capacity ? "var(--red)" : "var(--green)")}</div>
        <div class="row"><span class="muted" style="font-size:12.5px">${ic("tasks")} ${esc(t("nOpenTasks", { n }))}</span><button class="btn sm right" data-act="openProfile" data-id="${u.id}">${esc(t("profile"))}</button>${!isMe && u.email ? `<a class="ibtn glass" style="width:30px;height:30px" href="${teamsChat(u)}" target="_blank" rel="noopener" title="${esc(t("chatTeams"))}">${ic("message")}</a>` : ""}</div></div>`;
    }).join("")}</div>` : `<div class="card">${empty("users", t("noMembersGroup"))}</div>`,
  };
}

/* ---------------- SETTINGS ---------------- */
function viewSettings() {
  const p = prefs(); const me = P.me; const n = Object.assign({ assigned: true, comments: true, due: true, meetings: true }, p.notif || {});
  const sec = (id, icon, c) => `<div class="mi ${P.ui.setSec === id ? "on" : ""}" data-act="setSec" data-v="${id}"><span class="sq" style="--c:${c}">${ic(icon)}</span><span>${esc(t("set_" + id))}</span>${ic("chevR", "right")}</div>`;
  const sw = (key, on) => `<label class="switch"><input type="checkbox" data-change="notif" data-k="${key}" ${on ? "checked" : ""}><i></i></label>`;
  const srow = (icon, c, t1, t2, right) => `<div class="srow"><span class="sq" style="--c:${c}">${ic(icon)}</span><div class="grow"><div class="t1">${esc(t1)}</div>${t2 ? `<div class="t2">${esc(t2)}</div>` : ""}</div>${right}</div>`;
  const profile = `<div class="card" id="sec-profile"><div class="card-h"><div><h3>${esc(t("set_profile"))}</h3><div class="sub">${esc(t("profileSub"))}</div></div></div>
    <div class="row" style="gap:18px;margin-bottom:10px"><div class="photo-edit">${avatar(me, "xl", true)}<label class="cam" title="${esc(t("changePhoto"))}">${ic("camera")}<input type="file" accept="image/*" hidden data-change="photo" data-uid="${me.id}"></label></div>
    <div><div style="font-size:22px;font-weight:800">${esc(me.full_name)}</div><div class="muted">${esc(me.position || t("role_" + me.role))}</div><div class="faint" style="font-size:12.5px">${esc(me.email)}</div>
    ${me.photo_v > 0 ? `<button class="link" style="margin-top:6px;color:var(--red)" data-act="removePhoto" data-id="${me.id}">${esc(t("removePhoto"))}</button>` : ""}</div></div>
    ${srow("online", "#22c55e", t("yourStatus"), t("yourStatusSub"), statusSeg())}
    ${srow("user", "#3b82f6", t("name"), t("nameFromSso"), `<span class="muted">${esc(me.full_name)}</span>`)}
    ${srow("mail", "#6366f1", t("email"), "", `<span class="muted">${esc(me.email)}</span>`)}
    ${srow("shield", "#14b8a6", t("role"), "", `<span class="tag-role tag-${me.role}">${esc(t("role_" + me.role))}</span>`)}
    ${srow("layers", "#f97316", t("group"), t("groupSub"), `<select style="width:auto" data-change="myGrp">${GROUPS.map((g) => `<option value="${g}" ${me.grp === g ? "selected" : ""}>${esc(t("grp_" + g))}</option>`).join("")}</select>`)}
    ${srow("tag", "#ec4899", t("position"), "", `<input type="text" style="width:180px" value="${esc(me.position)}" data-change="myPos" placeholder="${esc(t("positionPh"))}">`)}</div>`;
  const notif = `<div class="card" id="sec-notifications"><div class="card-h"><div><h3>${esc(t("set_notifications"))}</h3><div class="sub">${esc(t("notifSub"))}</div></div></div>
    ${srow("user", "#3b82f6", t("n_assigned"), t("n_assignedSub"), sw("assigned", n.assigned))}
    ${srow("message", "#8b5cf6", t("n_comments"), t("n_commentsSub"), sw("comments", n.comments))}
    ${srow("flag", "#f97316", t("n_due"), t("n_dueSub"), sw("due", n.due))}
    ${srow("calendar", "#ec4899", t("n_meetings"), t("n_meetingsSub"), sw("meetings", n.meetings))}
    ${srow("keyboard", "#14b8a6", t("shortcuts"), t("shortcutsSub"), `<button class="btn sm" data-act="shortcuts">${esc(t("view"))}</button><label class="switch"><input type="checkbox" data-change="shortcutsPref" ${p.shortcuts !== false ? "checked" : ""}><i></i></label>`)}</div>`;
  const appearance = `<div class="card span-2" id="sec-appearance"><div class="card-h"><div><h3>${esc(t("set_appearance"))}</h3><div class="sub">${esc(t("appearanceSub"))}</div></div></div>
    ${srow("moon", "#6366f1", t("theme"), t("themeSub"), `<div class="seg">${[["light", "sun"], ["dark", "moon"], ["auto", "half"]].map(([k, i]) => `<button class="${p.theme === k ? "on" : ""}" data-act="setTheme" data-v="${k}">${ic(i)}${esc(t("th_" + k))}</button>`).join("")}</div>`)}
    ${srow("globe", "#14b8a6", t("language"), "", `<div class="seg">${["en", "id", "ko"].map((k) => `<button class="${lang() === k ? "on" : ""}" data-act="setLang" data-v="${k}">${esc(t("lang_" + k))}</button>`).join("")}</div>`)}
    <div class="srow" style="align-items:flex-start"><span class="sq" style="--c:#ec4899">${ic("drop")}</span><div class="grow"><div class="t1">${esc(t("wallpaper"))}</div><div class="t2" style="margin-bottom:10px">${esc(t("wall_" + p.wallpaper))}</div>
      <div class="walls">${["aurora", "ash", "tide"].map((w) => `<div class="wall ${p.wallpaper === w ? "on" : ""}" data-act="setWall" data-v="${w}"><div class="pv pv-${w}"></div><div style="margin-top:6px">${esc(t("wall_" + w))}</div></div>`).join("")}</div></div></div>
    <div class="srow"><span class="sq" style="--c:#f97316">${ic("sparkle")}</span><div class="grow"><div class="t1">${esc(t("accent"))}</div><div class="t2" style="margin-bottom:10px">${esc(t("acc_" + p.accent))}</div>
      <div class="accents">${Object.entries(ACCENTS).map(([k, c]) => `<button class="acc-dot ${p.accent === k ? "on" : ""}" style="background:${c};color:${c}" data-act="setAccent" data-v="${k}" title="${esc(t("acc_" + k))}">${p.accent === k ? `<span style="color:#fff">${ic("check")}</span>` : ""}</button>`).join("")}</div></div></div>
    ${srow("layers", "#3b82f6", t("glass"), t("glassSub"), `<div class="seg">${["clear", "tinted"].map((k) => `<button class="${p.glass === k ? "on" : ""}" data-act="setGlass" data-v="${k}">${esc(t("gl_" + k))}</button>`).join("")}</div>`)}
    ${srow("eye", "#22c55e", t("reduceTr"), t("reduceTrSub"), `<label class="switch"><input type="checkbox" data-change="reduce" ${p.reduce ? "checked" : ""}><i></i></label>`)}</div>`;
  const focus = `<div class="card" id="sec-focus"><div class="card-h"><div><h3>${esc(t("focus"))}</h3><div class="sub">${esc(t("focusSettingsSub"))}</div></div></div>
    <div class="grid g-2" style="gap:10px">${[["focusSession", t("session"), 5, 120], ["focusBreak", t("break"), 1, 30]].map(([k, l, mn, mx]) => `<div class="stepper"><div><div class="muted" style="font-size:12px">${esc(l)}</div><div class="v">${p[k]}<small> min</small></div></div><div class="row gap-s"><button class="ibtn glass" data-act="step" data-k="${k}" data-d="-5" data-min="${mn}" data-max="${mx}">−</button><button class="ibtn glass" data-act="step" data-k="${k}" data-d="5" data-min="${mn}" data-max="${mx}">+</button></div></div>`).join("")}</div>
    <div class="srow" style="margin-top:6px"><span class="sq" style="--c:#f97316">${ic("play")}</span><div class="grow"><div class="t1">${esc(t("startSessionNow"))}</div><div class="t2">${esc(t("startSessionSub", { s: p.focusSession, b: p.focusBreak }))}</div></div><button class="btn primary sm" data-act="focusStartPref">${ic("play")}${esc(t("start"))}</button></div></div>`;
  const data = `<div class="card" id="sec-data"><div class="card-h"><div><h3>${esc(t("set_data"))}</h3><div class="sub">${esc(t("dataSub"))}</div></div></div>
    <div class="srow" style="cursor:pointer" data-act="exportTasks"><span class="sq" style="--c:#22c55e">${ic("download")}</span><div class="grow"><div class="t1">${esc(t("exportTasks"))}</div><div class="t2">${esc(t("exportTasksSub", { n: liveTasks().length }))}</div></div>${ic("chevR")}</div>
    <div class="srow" style="cursor:pointer" data-act="exportMine"><span class="sq" style="--c:#3b82f6">${ic("download")}</span><div class="grow"><div class="t1">${esc(t("exportMine"))}</div><div class="t2">${esc(t("exportMineSub"))}</div></div>${ic("chevR")}</div>
    <div class="srow" style="cursor:pointer" data-act="feedbackMine"><span class="sq" style="--c:#ec4899">${ic("feedback")}</span><div class="grow"><div class="t1">${esc(t("myFeedback"))}</div><div class="t2">${esc(t("myFeedbackSub"))}</div></div>${ic("chevR")}</div></div>`;
  return {
    title: esc(t("nav_settings")), sub: esc(t("settingsSub")),
    body: `<div class="grid" style="grid-template-columns:250px minmax(0,1fr);align-items:start"><div class="card set-menu" style="position:sticky;top:90px"><div class="row" style="padding:4px 4px 12px;border-bottom:1px solid var(--line);margin-bottom:8px">${avatar(me, "m")}<div style="min-width:0"><b class="ell" style="display:block">${esc(me.full_name)}</b><span class="faint ell" style="font-size:12px;display:block">${esc(me.email)}</span></div></div>
      ${sec("profile", "user", "#3b82f6")}${sec("notifications", "bell", "#ec4899")}${sec("appearance", "sparkle", "#8b5cf6")}${sec("focus", "clock", "#f97316")}${sec("data", "layers", "#14b8a6")}</div>
      <div class="grid g-2" style="align-items:start">${profile}${notif}${appearance}${focus}${data}</div></div>`,
  };
}
function myStatusKey() {
  if (myActiveFocus()) return "focus";
  if (P.me.status_manual === "away") return "away";
  return "online";
}
function statusSeg() {
  const k = myStatusKey();
  return `<div class="seg status-seg">${[["online", "#22c55e"], ["focus", "#8b5cf6"], ["away", "#9aa3b8"]].map(([s, c]) => `<button class="${k === s ? "on" : ""}" data-act="setStatus" data-v="${s}"><span class="dot" style="background:${c}"></span>${esc(t("status_" + s))}</button>`).join("")}</div>`;
}

/* ---------------- ADMIN ---------------- */
function viewAdmin() {
  if (P.route.sub === "feedback" && !P._fbRouted) { P.ui.adminTab = "feedback"; P._fbRouted = true; }
  if (!isAdmin()) return { title: esc(t("nav_admin")), body: `<div class="card">${empty("shield", t("err_admin_only"))}</div>` };
  const tab = P.ui.adminTab;
  const users = P.d.users.slice().sort((a, b) => (b.active - a.active) || a.full_name.localeCompare(b.full_name));
  const tabs = `<div class="seg">${[["members", "users"], ["feedback", "feedback"]].map(([k, i]) => `<button class="${tab === k ? "on" : ""}" data-act="adminTab" data-v="${k}">${ic(i)}${esc(t("adm_" + k))}${k === "feedback" && P.fbNew ? `<span class="nbadge">${P.fbNew}</span>` : ""}</button>`).join("")}</div>`;
  if (tab === "feedback") {
    return {
      title: esc(t("nav_admin")), sub: esc(t("feedbackHistorySub")),
      actions: tabs + `<div class="seg">${["open", "all", "done"].map((k) => `<button class="${P.ui.fbFilter === k ? "on" : ""}" data-act="fbFilter" data-v="${k}">${esc(t("fbf_" + k))}</button>`).join("")}</div><button class="btn" data-act="fbExport">${ic("download")}${esc(t("exportCsv"))}</button>`,
      body: `<div id="fbList">${P.fbList ? feedbackListHtml(true) : `<div class="card"><div class="faint">…</div></div>`}</div>`,
      after: () => loadFeedback(true),
    };
  }
  const sel = (u, k, opts, lab) => `<select data-change="admUser" data-id="${u.id}" data-k="${k}">${opts.map((o) => `<option value="${o}" ${u[k] === o ? "selected" : ""}>${esc(lab(o))}</option>`).join("")}</select>`;
  return {
    title: esc(t("nav_admin")), sub: esc(t("adminSub", { n: users.filter((u) => u.active).length, j: users.filter((u) => u.sso).length })),
    stats: stat(t("role_ADMIN"), users.filter((u) => u.role === "ADMIN" && u.active).length) + stat(t("role_LEADER"), users.filter((u) => u.role === "LEADER" && u.active).length) + stat(t("role_MEMBER"), users.filter((u) => u.role === "MEMBER" && u.active).length) + stat(t("notJoined"), users.filter((u) => !u.sso && u.active).length),
    actions: tabs + `<button class="btn" data-act="templateMenu">${ic("download")}${esc(t("downloadTemplate"))}${ic("chevD")}</button><button class="btn" data-act="importRoster">${ic("upload")}${esc(t("importData"))}</button><button class="btn primary" data-act="addUser">${ic("plus")}${esc(t("addMember"))}</button>`,
    body: `<div class="card" style="overflow:auto"><div class="sub muted" style="margin-bottom:10px;font-size:12.5px">${esc(t("adminHint"))}</div><table class="adm"><thead><tr><th></th><th>${esc(t("name"))}</th><th>${esc(t("ssoUser"))}</th><th>${esc(t("position"))}</th><th>${esc(t("role"))}</th><th>${esc(t("group"))}</th><th>${esc(t("capacityH"))}</th><th>${esc(t("lastSeen0"))}</th><th>${esc(t("active"))}</th></tr></thead><tbody>
      ${users.map((u) => `<tr style="${u.active ? "" : "opacity:.5"}"><td><div class="photo-edit">${avatar(u, "m", true)}<label class="cam" style="width:22px;height:22px" title="${esc(t("changePhoto"))}">${ic("camera")}<input type="file" accept="image/*" hidden data-change="photo" data-uid="${u.id}"></label></div></td>
        <td><input type="text" value="${esc(u.full_name)}" data-change="admUser" data-id="${u.id}" data-k="full_name" style="min-width:190px"></td>
        <td><input type="text" value="${esc(u.sso || "")}" placeholder="${esc(t("notJoined"))}" data-change="admUser" data-id="${u.id}" data-k="sso" style="min-width:140px"></td>
        <td><input type="text" value="${esc(u.position)}" data-change="admUser" data-id="${u.id}" data-k="position" style="min-width:120px"></td>
        <td>${sel(u, "role", ["ADMIN", "LEADER", "MEMBER"], (o) => t("role_" + o))}</td>
        <td>${sel(u, "grp", GROUPS, (o) => t("grp_" + o))}</td>
        <td><input type="number" min="1" max="80" value="${u.capacity}" data-change="admUser" data-id="${u.id}" data-k="capacity" style="width:70px"></td>
        <td class="faint" style="white-space:nowrap">${u.last_seen ? esc(ago(u.last_seen)) : "—"}</td>
        <td><label class="switch"><input type="checkbox" data-change="admUser" data-id="${u.id}" data-k="active" ${u.active ? "checked" : ""}><i></i></label></td></tr>`).join("")}
      </tbody></table></div>`,
  };
}
async function loadFeedback(admin) {
  try {
    const r = await api("GET", "feedback");
    P.fbList = r.feedback;
    if (admin) P.fbNew = r.feedback.filter((f) => f.status === "new").length;
    const box = $(admin ? "#fbList" : "#fbMine"); if (box) box.innerHTML = feedbackListHtml(admin);
  } catch (e) { toast(e.message, "err"); }
}
const FB_C = { new: "#3b82f6", in_progress: "#f59e0b", done: "#22c55e", closed: "#9aa3b8" };
const FB_I = { bug: "flag", idea: "sparkle", question: "message", other: "feedback" };
function feedbackListHtml(admin) {
  let list = P.fbList || [];
  if (admin && P.ui.fbFilter === "open") list = list.filter((f) => f.status === "new" || f.status === "in_progress");
  if (admin && P.ui.fbFilter === "done") list = list.filter((f) => f.status === "done" || f.status === "closed");
  if (!list.length) return `<div class="card">${empty("feedback", t("noFeedback"))}</div>`;
  return `<div class="${admin ? "grid g-fb" : "fb-mine"}">${list.map((f) => {
    const u = U(f.user_id); const r = U(f.replied_by);
    return `<div class="card fbcard"><div class="row">${avatar(u, "")}<div class="grow" style="min-width:0"><b class="ell" style="display:block">${esc(u ? u.full_name : "—")}</b><span class="faint" style="font-size:12px">${esc(fmt(new Date(f.created_at), { dateStyle: "medium", timeStyle: "short" }))}${f.page ? " · #/" + esc(f.page) : ""}</span></div>
      <span class="chip">${ic(FB_I[f.category] || "feedback")}${esc(t("fbc_" + f.category))}</span>
      ${admin ? `<select class="fbst" data-change="fbStatus" data-id="${f.id}" style="width:auto;--c:${FB_C[f.status]}">${["new", "in_progress", "done", "closed"].map((s) => `<option value="${s}" ${f.status === s ? "selected" : ""}>${esc(t("fbs_" + s))}</option>`).join("")}</select>` : `<span class="st" style="--c:${FB_C[f.status]}">${esc(t("fbs_" + f.status))}</span>`}</div>
      <div class="fbmsg">${esc(f.message)}</div>
      ${f.has_image ? `<a href="api/feedback/${f.id}/image" target="_blank" rel="noopener" class="fbimg"><img src="api/feedback/${f.id}/image" alt="" loading="lazy"></a>` : ""}
      ${admin ? `<div class="row" style="align-items:flex-end;margin-top:10px"><textarea id="fbr${f.id}" style="min-height:42px" placeholder="${esc(t("replyPh"))}">${esc(f.reply)}</textarea><button class="btn primary sm" data-act="fbReply" data-id="${f.id}">${esc(t("send"))}</button>${`<button class="ibtn" data-act="fbDelete" data-id="${f.id}" title="${esc(t("delete"))}">${ic("trash")}</button>`}</div>`
        : (f.reply ? `<div class="fbreply"><b>${esc(t("adminReply"))}${r ? " · " + esc(r.full_name) : ""}</b><div>${esc(f.reply)}</div></div>` : "")}
      ${admin && f.reply && f.replied_at ? `<div class="faint" style="font-size:11.5px;margin-top:6px">${esc(t("repliedBy", { n: r ? r.full_name : "—", d: ago(f.replied_at) }))}</div>` : ""}</div>`;
  }).join("")}</div>`;
}
const VIEWS = { home: viewHome, tasks: viewTasks, task: viewTasks, calendar: viewCalendar, projects: viewProjects, project: viewProjects, insights: viewInsights, team: viewTeam, settings: viewSettings, admin: viewAdmin };
/* P-One client — modals, drawers, popovers, palette */
function closeLayer() {
  if (P.route.name === "task" || (P.route.name === "team" && P.route.id)) {
    const base = P.route.name === "task" ? "tasks" : "team";
    history.replaceState(null, "", "#/" + base); P.route = { name: base, id: null };
  }
  $("#layer").innerHTML = ""; P.modalSubmit = null; P.modalPaste = null; P.taskModal = null;
  if (P.pendingRender) renderAll(true);
}
function layerOpen() { return !!$("#layer").firstChild; }
function closePop() { $$(".pop").forEach((p) => p.remove()); }
function openModal(title, bodyHtml, opts) {
  opts = opts || {};
  closePop();
  $("#layer").innerHTML = `<div class="scrim" data-act="closeLayer"></div><div class="modal ${opts.wide ? "wide" : ""} ${opts.cls || ""}" role="dialog">
    <div class="modal-h"><button class="closebtn" data-act="closeLayer">${ic("x")}</button><h3>${esc(title)}</h3>${opts.submit ? `<button class="btn primary" data-act="modalSubmit">${esc(opts.submit)}</button>` : "<span></span>"}</div>
    <form id="mform" onsubmit="return false">${bodyHtml}</form></div>`;
  P.modalSubmit = opts.onSubmit || null;
  P.modalPaste = opts.onPaste || null;
  const first = $("#mform [autofocus]") || $("#mform input[type=text]");
  if (first) setTimeout(() => first.focus(), 60);
  if (opts.after) opts.after();
}
function openDrawer(html, cls) {
  closePop();
  $("#layer").innerHTML = `<div class="scrim" data-act="closeLayer" style="background:rgba(5,8,25,.18)"></div><div class="drawer ${cls || ""}"><button class="closebtn close-abs" data-act="closeLayer">${ic("x")}</button>${html}</div>`;
}
function formData() {
  const f = $("#mform"); const o = {};
  $$("[name]", f).forEach((el) => { if (el.type === "checkbox") return; o[el.name] = el.value; });
  $$(".ms", f).forEach((ms) => { o[ms.dataset.name] = $$("input[type=checkbox]:checked", ms).map((c) => parseInt(c.value, 10)); });
  return o;
}
function multiSel(name, users, selected, ph) {
  return `<div class="ms" data-name="${name}"><input type="search" placeholder="${esc(ph || t("searchPeople"))}" data-input="msFilter"><div class="ml">${users.map((u) => `<label data-n="${esc(u.full_name.toLowerCase())}"><input type="checkbox" value="${u.id}" ${selected.includes(u.id) ? "checked" : ""}>${avatar(u, "s")}<span class="ell">${esc(u.full_name)}</span><span class="faint right" style="font-size:11px">${esc(t("grp_" + u.grp))}</span></label>`).join("") || `<div class="faint" style="padding:6px">${esc(t("noPeople"))}</div>`}</div></div>`;
}
function popover(anchor, html, cls) {
  closePop();
  const el = document.createElement("div");
  el.className = "pop " + (cls || ""); el.innerHTML = html;
  document.body.appendChild(el);
  const r = anchor.getBoundingClientRect(); const w = el.offsetWidth, h = el.offsetHeight;
  let left = Math.min(window.innerWidth - w - 10, Math.max(10, r.right - w));
  let top = r.bottom + 8;
  if (top + h > window.innerHeight - 10) top = Math.max(10, r.top - h - 8);
  if (anchor.closest(".side-foot")) left = Math.max(10, r.left);
  el.style.left = left + "px"; el.style.top = top + "px";
  el.dataset.anchor = anchor.dataset.act || "";
  return el;
}

/* ---------- task modal ---------- */
function openTaskModal(tk, defaults) {
  defaults = defaults || {};
  const isNew = !tk;
  const live = liveProjects();
  const myProjects = live.filter((p) => isMember(p.id) || isMgr());
  if (isNew && !myProjects.length) { toast(t("joinOrCreateFirst"), "err"); go("#/projects"); return; }
  const pid = tk ? tk.project_id : defaults.project || (P.ui.tf.project && isMember(+P.ui.tf.project) ? +P.ui.tf.project : myProjects[0].id);
  const projOpts = (isNew ? myProjects : live.concat(tk && PJ(tk.project_id) && PJ(tk.project_id).archived ? [PJ(tk.project_id)] : []));
  const v = tk || { title: "", description: "", assignee_id: P.me.id, priority: "medium", status: defaults.status || "todo", due_date: todayS(), estimate: 2, link: "" };
  const sup = tk ? P.ix.supp.get(tk.id) || [] : [];
  const p = PJ(pid);
  const canDel = tk && (isMgr() || tk.created_by === P.me.id || (p && p.lead_id === P.me.id));
  P.taskModal = { id: tk ? tk.id : null, pid, newSteps: [] };
  const body = `<div class="form">
    <label class="f full"><span>${esc(t("title"))}</span><input type="text" name="title" value="${esc(v.title)}" placeholder="${esc(t("whatNeedsDoing"))}" autofocus maxlength="300"></label>
    <label class="f"><span>${esc(t("project"))}</span><select name="project_id" ${isNew ? "" : "disabled"} data-change="taskProject">${projOpts.map((x) => `<option value="${x.id}" ${x.id === pid ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
    <label class="f"><span>${esc(t("assignee"))}</span><select name="assignee_id" id="tAssignee">${assigneeOpts(pid, v.assignee_id)}</select></label>
    <label class="f"><span>${esc(t("priority"))}</span><select name="priority">${PRIOS.map((x) => `<option value="${x}" ${v.priority === x ? "selected" : ""}>${esc(tPrio(x))}</option>`).join("")}</select></label>
    <label class="f"><span>${esc(t("due"))}</span><input type="date" name="due_date" value="${esc(v.due_date || "")}"></label>
    <label class="f"><span>${esc(t("status"))}</span><select name="status">${TASK_STATUS.map((x) => `<option value="${x}" ${v.status === x ? "selected" : ""}>${esc(tStatus(x))}</option>`).join("")}</select></label>
    <label class="f"><span>${esc(t("estimateH"))}</span><input type="number" name="estimate" min="0" max="999" step="0.5" value="${v.estimate}"></label>
    <div class="f full"><span class="flabel">${esc(t("supporters"))}</span><div id="tSupp">${multiSel("supporters", projMembers(pid).map(U).filter((u) => u && u.active), sup)}</div></div>
    <label class="f full"><span>${esc(t("linkRef"))}</span><input type="text" name="link" value="${esc(v.link)}" placeholder="https://..."></label>
    <label class="f full"><span>${esc(t("description"))}</span><textarea name="description" placeholder="${esc(t("descPh"))}">${esc(v.description)}</textarea></label></div>
    ${tk && tk.link ? `<div style="margin-top:8px"><a href="${esc(/^https?:\/\//i.test(tk.link) ? tk.link : "#")}" target="_blank" rel="noopener" class="row gap-s">${ic("link")}${esc(tk.link)}</a></div>` : ""}
    <div class="steps-box"><div class="row"><b>${ic("steps")} ${esc(t("steps"))}</b><span class="faint" id="stepsCount" style="font-size:12px"></span><span class="right faint" style="font-size:11.5px">${esc(t("stepsHint"))}</span></div>
      <div id="stepsBar"></div><div id="stepsList" class="steps-list"></div>
      <div class="step-add"><input type="text" id="stepNew" placeholder="${esc(t("addStepPh"))}" maxlength="300"><input type="date" id="stepNewDue"><select id="stepNewWho">${assigneeOpts(pid, null, t("noPic"))}</select><button class="btn sm" data-act="stepAdd">${ic("plus")}${esc(t("add"))}</button></div></div>
    ${tk ? `<div class="details-strip"><div class="row"><b>${ic("slides")} ${esc(t("details"))}</b><span class="faint" style="font-size:12px">${esc(t("detailsSub", { n: detailCount("task", tk.id) }))}</span><button class="btn sm right" data-act="openDetails" data-type="task" data-id="${tk.id}" data-title="${esc(tk.title)}">${ic("slides")}${esc(detailCount("task", tk.id) ? t("openDetails") : t("addSlides"))}</button></div>
        <div class="thumbs sm" data-thumbs="task:${tk.id}"></div></div>
      <div class="row" style="margin-top:12px">${canDel ? `<button class="btn danger sm" data-act="deleteTask" data-id="${tk.id}">${ic("trash")}${esc(t("delete"))}</button>` : ""}<button class="btn sm" data-act="focusTask" data-id="${tk.id}">${ic("play")}${esc(t("focusOnThis"))}</button></div>
      <div class="metaline">${esc(t("createdBy", { n: U(tk.created_by) ? U(tk.created_by).full_name : "—", d: fmt(new Date(tk.created_at), { dateStyle: "medium" }) }))} · ${esc(t("updated", { d: ago(tk.updated_at) }))}</div>
      <div class="comments"><b>${esc(t("comments"))}</b><div id="cmts" style="margin-top:10px"><div class="faint">…</div></div>
      <div class="row" style="align-items:flex-end">${avatar(P.me, "")}<textarea id="cmtBody" style="min-height:44px" placeholder="${esc(t("writeComment"))}"></textarea><button class="btn primary" data-act="addComment" data-id="${tk.id}">${esc(t("send"))}</button></div></div>` : ""}`;
  openModal(isNew ? t("newTask") : t("editTask"), body, {
    wide: true, submit: isNew ? t("add") : t("save"),
    onSubmit: async () => {
      const d = formData();
      if (!d.title.trim()) { toast(t("err_title_required"), "err"); return; }
      const payload = { title: d.title, assignee_id: d.assignee_id ? +d.assignee_id : null, priority: d.priority, due_date: d.due_date || null, status: d.status, estimate: +d.estimate || 0, link: d.link, description: d.description, supporters: d.supporters || [] };
      if (isNew) {
        payload.project_id = +d.project_id; payload.steps = P.taskModal.newSteps;
        const r = await act(api("POST", "tasks", payload));
        pushUndo(t("taskAdded"), () => api("DELETE", "tasks/" + r.task.id), "plus");
      } else {
        const prev = {}; const cur = P.ix.tasks.get(tk.id) || tk;
        Object.keys(payload).forEach((k) => { prev[k] = k === "supporters" ? (P.ix.supp.get(tk.id) || []).slice() : cur[k]; });
        await act(api("PATCH", "tasks/" + tk.id, payload));
        pushUndo(t("taskSaved"), () => api("PATCH", "tasks/" + tk.id, prev), "edit");
      }
      closeLayer(); await refresh(true);
    },
  });
  renderSteps();
  if (tk) { loadComments(tk.id); loadThumbs("task", tk.id); }
}
function assigneeOpts(pid, sel, emptyLabel) {
  const mem = projMembers(pid).map(U).filter((u) => u && (u.active || u.id === sel));
  return `<option value="">${esc(emptyLabel || t("unassigned"))}</option>` + mem.map((u) => `<option value="${u.id}" ${u.id === sel ? "selected" : ""}>${esc(u.full_name)}</option>`).join("");
}
function currentSteps() { const m = P.taskModal; if (!m) return []; return m.id ? stepsOf(m.id).slice().sort((a, b) => a.sort_order - b.sort_order || a.id - b.id) : m.newSteps; }
function renderSteps() {
  const box = $("#stepsList"); if (!box || !P.taskModal) return;
  const m = P.taskModal; const list = currentSteps(); const today = todayS();
  const done = list.filter((s) => s.done).length;
  $("#stepsCount").textContent = list.length ? `${done}/${list.length}` : "";
  $("#stepsBar").innerHTML = list.length ? bar(pct(done, list.length), done === list.length ? "var(--green)" : "var(--acc2)") : "";
  box.innerHTML = list.length ? list.map((s, i) => {
    const key = m.id ? s.id : "n" + i; const late = !s.done && s.due_date && s.due_date < today;
    return `<div class="step ${s.done ? "done" : ""} ${late ? "late" : ""}" data-step="${key}">
      <button class="chk sm ${s.done ? "on" : ""}" data-act="stepToggle" data-k="${key}">${ic("check")}</button>
      <input type="text" class="st-title" value="${esc(s.title)}" data-change="stepEdit" data-k="${key}" data-f="title" maxlength="300">
      <input type="date" class="st-due ${late ? "due-over" : ""}" value="${esc(s.due_date || "")}" data-change="stepEdit" data-k="${key}" data-f="due_date" title="${esc(t("deadline"))}">
      <select class="st-who" data-change="stepEdit" data-k="${key}" data-f="assignee_id">${assigneeOpts(m.pid, s.assignee_id, t("noPic"))}</select>
      <span class="st-mv"><button class="ibtn" data-act="stepMove" data-k="${key}" data-d="-1" ${i === 0 ? "disabled" : ""}>${ic("chevU")}</button><button class="ibtn" data-act="stepMove" data-k="${key}" data-d="1" ${i === list.length - 1 ? "disabled" : ""}>${ic("chevD")}</button></span>
      <button class="ibtn" data-act="stepDel" data-k="${key}" title="${esc(t("delete"))}">${ic("trash")}</button></div>`;
  }).join("") : `<div class="faint" style="font-size:12.5px;padding:4px 2px">${esc(t("noSteps"))}</div>`;
  if (list.length && done === list.length && m.id) {
    const tk = P.ix.tasks.get(m.id);
    if (tk && tk.status !== "done") box.insertAdjacentHTML("beforeend", `<div class="step-suggest">${ic("sparkle")}<span>${esc(t("allStepsDone"))}</span><button class="btn sm primary right" data-act="stepsComplete">${esc(t("markTaskDone"))}</button></div>`);
  }
}
function stepByKey(k) { const m = P.taskModal; if (!m) return null; if (String(k).startsWith("n")) return m.newSteps[+String(k).slice(1)]; return (P.d.steps || []).find((s) => s.id === +k); }
async function stepPatch(s, patch, undoLabel) {
  const m = P.taskModal;
  if (!m.id) { Object.assign(s, patch); renderSteps(); return; }
  const prev = {}; Object.keys(patch).forEach((k) => { prev[k] = s[k]; });
  Object.assign(s, patch); renderSteps();
  try {
    await api("PATCH", "steps/" + s.id, patch);
    if (undoLabel) pushUndo(undoLabel, () => api("PATCH", "steps/" + s.id, prev), "steps");
    refresh();
  } catch (e) { Object.assign(s, prev); renderSteps(); toast(e.message, "err"); }
}
async function stepAdd() {
  const m = P.taskModal; const inp = $("#stepNew"); if (!m || !inp || !inp.value.trim()) { if (inp) inp.focus(); return; }
  const s = { title: inp.value.trim(), due_date: $("#stepNewDue").value || null, assignee_id: $("#stepNewWho").value ? +$("#stepNewWho").value : null, done: false };
  inp.value = ""; $("#stepNewDue").value = "";
  if (!m.id) { m.newSteps.push(s); renderSteps(); inp.focus(); return; }
  try {
    const r = await api("POST", `tasks/${m.id}/steps`, s);
    P.d.steps.push(r.step); stepsOf(m.id).push(r.step); renderSteps(); inp.focus(); refresh();
  } catch (e) { toast(e.message, "err"); }
}
async function stepDel(k) {
  const m = P.taskModal; const s = stepByKey(k); if (!s) return;
  if (!m.id) { m.newSteps.splice(+String(k).slice(1), 1); renderSteps(); return; }
  try {
    await api("DELETE", "steps/" + s.id);
    P.d.steps = P.d.steps.filter((x) => x.id !== s.id); const arr = stepsOf(m.id); arr.splice(arr.indexOf(s), 1); renderSteps();
    const tid = m.id;
    pushUndo(t("stepDeleted"), () => api("POST", `tasks/${tid}/steps`, { title: s.title, due_date: s.due_date, assignee_id: s.assignee_id, done: s.done, sort_order: s.sort_order }), "trash");
    refresh();
  } catch (e) { toast(e.message, "err"); }
}
function stepMove(k, d) {
  const m = P.taskModal; const list = currentSteps(); const s = stepByKey(k); const i = list.indexOf(s); const j = i + d;
  if (i < 0 || j < 0 || j >= list.length) return;
  if (!m.id) { list.splice(i, 1); list.splice(j, 0, s); renderSteps(); return; }
  const other = list[j];
  const a = other.sort_order, b = s.sort_order === a ? a + d : s.sort_order;
  stepPatch(s, { sort_order: a }); stepPatch(other, { sort_order: b });
}
async function loadComments(id) {
  try {
    const r = await api("GET", `tasks/${id}/comments`);
    const box = $("#cmts"); if (!box) return;
    const list = r.comments || [];
    box.innerHTML = list.length ? list.map((c) => { const u = U(c.user_id); return `<div class="cmt">${avatar(u, "s")}<div class="bd"><div class="who">${esc(u ? u.full_name : "?")}<span>${esc(ago(c.created_at))}</span></div>${esc(c.body)}</div></div>`; }).join("") : `<div class="faint" style="font-size:12.5px;margin-bottom:10px">${esc(t("noComments"))}</div>`;
  } catch (e) { const box = $("#cmts"); if (box) box.innerHTML = `<div class="faint">${esc(e.message)}</div>`; }
}

/* ---------- project modal ---------- */
function openProjectModal(p) {
  const isNew = !p;
  const v = p || { name: "", description: "", lead_id: P.me.id, color: "indigo", icon: "sparkle", category: P.me.grp || "Other", start_date: todayS(), target_date: ymd(addDays(new Date(), 30)), status: "planning" };
  const users = activeUsers();
  const leadOpts = (isNew ? users : projMembers(p.id).map(U).filter(Boolean));
  const body = `<div class="form">
    <label class="f full"><span>${esc(t("name"))}</span><input type="text" name="name" value="${esc(v.name)}" placeholder="${esc(t("projectNamePh"))}" autofocus maxlength="200"></label>
    <label class="f full"><span>${esc(t("whatFor"))}</span><textarea name="description" placeholder="${esc(t("whatForPh"))}">${esc(v.description)}</textarea></label>
    <label class="f"><span>${esc(t("lead"))}</span><select name="lead_id">${leadOpts.map((u) => `<option value="${u.id}" ${u.id === v.lead_id ? "selected" : ""}>${esc(u.full_name)}</option>`).join("")}</select></label>
    <label class="f"><span>${esc(t("category"))}</span><select name="category">${GROUPS.map((g) => `<option value="${g}" ${v.category === g ? "selected" : ""}>${esc(t("grp_" + g))}</option>`).join("")}</select></label>
    <label class="f"><span>${esc(t("colour"))}</span><select name="color">${Object.keys(COLORS).map((c) => `<option value="${c}" ${v.color === c ? "selected" : ""}>${esc(t("col_" + c))}</option>`).join("")}</select></label>
    <label class="f"><span>${esc(t("icon"))}</span><select name="icon">${ICON_SET.map((c) => `<option value="${c}" ${v.icon === c ? "selected" : ""}>${esc(t("ico_" + c))}</option>`).join("")}</select></label>
    <label class="f"><span>${esc(t("startDate"))}</span><input type="date" name="start_date" value="${esc(v.start_date || "")}"></label>
    <label class="f"><span>${esc(t("targetDate"))}</span><input type="date" name="target_date" value="${esc(v.target_date || "")}"></label>
    <label class="f ${isNew ? "full" : ""}"><span>${esc(t("status"))}</span><select name="status">${PROJ_STATUS.map((s) => `<option value="${s}" ${v.status === s ? "selected" : ""}>${esc(t("pst_" + s))}</option>`).join("")}</select></label>
    ${isNew ? `<div class="f full"><span class="flabel">${esc(t("members"))}</span>${multiSel("members", users.filter((u) => u.id !== P.me.id), [])}</div>`
      : `<div class="f" style="display:flex;align-items:flex-end"><button class="btn ${p.archived ? "" : "danger"}" style="width:100%;justify-content:center" data-act="archiveProject" data-id="${p.id}" data-v="${p.archived ? 0 : 1}">${esc(p.archived ? t("restore") : t("archive"))}</button></div>`}</div>`;
  openModal(isNew ? t("newProject") : t("editProject"), body, {
    submit: isNew ? t("create") : t("save"),
    onSubmit: async () => {
      const d = formData();
      if (!d.name.trim()) { toast(t("err_name_required"), "err"); return; }
      const payload = { name: d.name, description: d.description, lead_id: +d.lead_id, category: d.category, color: d.color, icon: d.icon, start_date: d.start_date || null, target_date: d.target_date || null, status: d.status };
      if (isNew) {
        payload.members = d.members || [];
        const r = await act(api("POST", "projects", payload), t("projectCreated"));
        closeLayer(); await refresh(true); go("#/projects/" + r.project.id);
      } else {
        const prev = {}; Object.keys(payload).forEach((k) => { prev[k] = p[k]; });
        await act(api("PATCH", "projects/" + p.id, payload));
        pushUndo(t("projectSaved"), () => api("PATCH", "projects/" + p.id, prev), "edit");
        closeLayer(); await refresh(true);
      }
    },
  });
}
function openMembersModal(pid) {
  const cur = projMembers(pid);
  const users = activeUsers().filter((u) => !cur.includes(u.id));
  openModal(t("addPeople"), multiSel("user_ids", users, []), {
    submit: t("add"),
    onSubmit: async () => {
      const ids = formData().user_ids || [];
      if (!ids.length) { closeLayer(); return; }
      await act(api("POST", `projects/${pid}/members`, { user_ids: ids }), t("saved"));
      closeLayer(); await refresh(true);
    },
  });
}

/* ---------- event modal / drawer ---------- */
function openEventModal(e, defaults) {
  defaults = defaults || {};
  const isNew = !e;
  let start;
  if (e) start = new Date(e.starts_at);
  else { start = defaults.date ? parseYmd(defaults.date) : new Date(); const n = new Date(); start.setHours(n.getHours() + 1, 0, 0, 0); }
  const att = e ? attendees(e.id) : [P.me.id];
  const v = e || { title: "", kind: "meeting", duration_min: 30, location: "", project_id: defaults.project || "", recurrence: "none", notes: "" };
  const body = `<div class="form">
    <label class="f full"><span>${esc(t("title"))}</span><input type="text" name="title" value="${esc(v.title)}" placeholder="${esc(t("eventTitlePh"))}" autofocus maxlength="200"></label>
    <label class="f"><span>${esc(t("date"))}</span><input type="date" name="date" value="${ymd(start)}"></label>
    <label class="f"><span>${esc(t("time"))}</span><input type="time" name="time" value="${pad(start.getHours())}:${pad(start.getMinutes())}"></label>
    <label class="f"><span>${esc(t("durationMin"))}</span><select name="duration_min">${[15, 30, 45, 60, 90, 120, 180, 240, 480].map((m) => `<option value="${m}" ${+v.duration_min === m ? "selected" : ""}>${m >= 60 ? fmtH(m / 60) + " h" : m + " min"}</option>`).join("")}</select></label>
    <label class="f"><span>${esc(t("type"))}</span><select name="kind">${EVENT_KINDS.map((k) => `<option value="${k}" ${v.kind === k ? "selected" : ""}>${esc(t("kind_" + k))}</option>`).join("")}</select></label>
    <label class="f"><span>${esc(t("where"))}</span><input type="text" name="location" value="${esc(v.location)}" placeholder="${esc(t("wherePh"))}"></label>
    <label class="f"><span>${esc(t("repeat"))}</span><select name="recurrence">${["none", "daily", "weekly"].map((k) => `<option value="${k}" ${v.recurrence === k ? "selected" : ""}>${esc(t("rec_" + k))}</option>`).join("")}</select></label>
    <label class="f full"><span>${esc(t("project"))}</span><select name="project_id"><option value="">${esc(t("noProject"))}</option>${liveProjects().map((p) => `<option value="${p.id}" ${String(v.project_id) === String(p.id) ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>
    <div class="f full"><span class="flabel">${esc(t("people"))}</span>${multiSel("attendees", activeUsers(), att)}</div>
    <label class="f full"><span>${esc(t("notes"))}</span><textarea name="notes">${esc(v.notes)}</textarea></label></div>`;
  openModal(isNew ? t("newEvent") : t("editEvent"), body, {
    submit: isNew ? t("create") : t("save"),
    onSubmit: async () => {
      const d = formData();
      if (!d.title.trim()) { toast(t("err_title_required"), "err"); return; }
      const [hh, mm] = (d.time || "09:00").split(":").map(Number); const dt = parseYmd(d.date) || new Date(); dt.setHours(hh || 0, mm || 0, 0, 0);
      const payload = { title: d.title, kind: d.kind, starts_at: dt.toISOString(), duration_min: +d.duration_min, location: d.location, recurrence: d.recurrence, project_id: d.project_id ? +d.project_id : null, notes: d.notes, attendees: d.attendees || [] };
      if (isNew) {
        const r = await act(api("POST", "events", payload));
        pushUndo(t("eventCreated"), () => api("DELETE", "events/" + r.event.id), "calendar");
      } else {
        const prev = { title: e.title, kind: e.kind, starts_at: e.starts_at, duration_min: e.duration_min, location: e.location, recurrence: e.recurrence, project_id: e.project_id, notes: e.notes, attendees: attendees(e.id).slice() };
        await act(api("PATCH", "events/" + e.id, payload));
        pushUndo(t("saved"), () => api("PATCH", "events/" + e.id, prev), "calendar");
      }
      closeLayer(); await refresh(true);
    },
  });
}
function openEventDrawer(id) {
  const e = P.ix.events.get(id); if (!e) return;
  const att = attendees(id).map(U).filter(Boolean); const s = new Date(e.starts_at); const p = PJ(e.project_id);
  const can = isMgr() || e.created_by === P.me.id;
  openDrawer(`<span class="chip" style="background:color-mix(in srgb, ${KIND_C[e.kind]} 25%, transparent)">${esc(t("kind_" + e.kind))}</span>
    <h2 style="margin:12px 0 14px;font-size:26px">${esc(e.title)}</h2>
    <div class="grid g-2" style="gap:8px"><div class="kv"><div class="k">${esc(t("when"))}</div><b>${ic("clock")} ${esc(fmt(s, { weekday: "short", month: "short", day: "numeric" }))} · ${fmtTime(s)}</b><div class="faint" style="font-size:12px;margin-top:3px">${e.duration_min} min · ${esc(t("rec_" + e.recurrence))}</div></div>
    <div class="kv"><div class="k">${esc(t("where"))}</div><b>${ic("mapPin")} ${esc(e.location || "—")}</b></div>
    <div class="kv"><div class="k">${esc(t("people"))}</div><div class="row">${stack(att.map((u) => u.id), 6)}<b>${att.length}</b></div></div>
    <div class="kv"><div class="k">${esc(t("project"))}</div>${p ? `<a href="#/projects/${p.id}">${projChip(p)}</a>` : "—"}</div></div>
    ${e.notes ? `<div class="kv" style="margin-top:8px;white-space:pre-wrap">${esc(e.notes)}</div>` : ""}
    <div style="margin-top:14px">${att.map((u) => `<div class="pres" data-act="openProfile" data-id="${u.id}">${avatar(u, "", true)}<div><div class="nm">${esc(u.full_name)}</div><div class="sb">${esc(presence(u).txt)}</div></div></div>`).join("")}</div>
    <div class="faint" style="font-size:12px;margin-top:10px">${esc(t("createdBy", { n: U(e.created_by) ? U(e.created_by).full_name : "—", d: fmt(new Date(e.created_at), { dateStyle: "medium" }) }))}</div>
    ${can ? `<div class="row" style="margin-top:16px"><button class="btn" data-act="editEvent" data-id="${id}">${ic("edit")}${esc(t("edit"))}</button><button class="btn danger" data-act="deleteEvent" data-id="${id}">${ic("trash")}${esc(t("remove"))}</button></div>` : ""}`);
}

/* ---------- profile drawer ---------- */
function openProfile(id, force) {
  const u = U(id); if (!u) return;
  const cur = $(".drawer[data-profile]");
  if (cur && cur.dataset.profile === String(id) && !force) return;
  const scroll = cur ? cur.scrollTop : 0;
  const ps = presence(u); const h = openHours(u.id); const load = pct(h, u.capacity); const ot = openTasks(u.id).sort(sortDue);
  const now = new Date(); const ws = weekStart(now);
  const week = occurrences(sod(now), addDays(ws, 7)).filter((o) => attendees(o.e.id).includes(u.id)).slice(0, 6);
  const projs = liveProjects().filter((p) => isMember(p.id, u.id));
  const fWeek = sum(P.d.focus.filter((f) => f.user_id === u.id && new Date(f.started_at) >= ws), focusMinutes) / 60;
  const canPhoto = u.id === P.me.id || isAdmin(); const isMe = u.id === P.me.id;
  const html = `<div class="kv phead">
      <div class="photo-edit">${avatar(u, "l", true)}${canPhoto ? `<label class="cam" style="width:24px;height:24px">${ic("camera")}<input type="file" accept="image/*" hidden data-change="photo" data-uid="${u.id}"></label>` : ""}</div>
      <div style="min-width:0"><div style="font-size:21px;font-weight:800" class="ell">${esc(u.full_name)}${isMe ? ` <span class="you">${esc(t("you"))}</span>` : ""}</div><div class="muted ell">${esc(u.position || "—")}</div>
      <div class="row gap-s" style="margin-top:6px"><span class="chip">${esc(t("grp_" + u.grp))}</span><span class="row gap-s" style="font-size:12px"><span class="dot" style="background:${ps.c}"></span>${esc(ps.txt)}${ps.sub ? ` <span class="faint">· ${esc(ps.sub)}</span>` : ""}</span></div></div></div>
    ${isMe ? `<div class="kv" style="margin-top:8px"><div class="k">${esc(t("yourStatus"))}</div>${statusSeg()}</div>` : ""}
    <div class="grid g-2" style="gap:8px;margin-top:8px"><div class="kv"><div class="k">${esc(t("email"))}</div><a class="ell" style="display:block;font-weight:650" href="mailto:${esc(u.email)}">${esc(u.email || "—")}</a></div>
      <div class="kv"><div class="k">${esc(t("role"))}</div><span class="tag-role tag-${u.role}">${esc(t("role_" + u.role))}</span>${u.last_seen ? `<div class="faint" style="font-size:11.5px;margin-top:4px">${esc(t("lastSeen", { t: ago(u.last_seen) }))}</div>` : ""}</div></div>
    ${!isMe && u.email ? `<a class="btn" style="width:100%;justify-content:center;margin-top:8px" href="${teamsChat(u)}" target="_blank" rel="noopener">${ic("message")}${esc(t("chatTeams"))}</a>` : ""}
    <div class="kv" style="margin-top:8px;display:flex;align-items:center;gap:16px"><svg width="80" height="80" viewBox="-40 -40 80 80">${ring(30, 7, load / 100, load > 100 ? "#ef4444" : "#22c55e")}<text y="2" text-anchor="middle" style="font-size:15px;font-weight:800;fill:var(--text)">${load}%</text><text y="15" text-anchor="middle" style="font-size:9px;fill:var(--muted)">${esc(t("load"))}</text></svg>
      <div class="grow" style="font-size:13px"><div class="row"><span class="muted">${esc(t("workload"))}</span><b class="right">${fmtH(h)}h <span class="faint">/ ${u.capacity}h</span></b></div><div class="row" style="margin-top:6px"><span class="muted">${esc(t("focusThisWeek"))}</span><b class="right">${fmtH(fWeek)}h</b></div><div class="row" style="margin-top:6px"><span class="muted">${esc(t("openTasks"))}</span><b class="right">${ot.length}</b></div></div></div>
    <div class="row" style="margin:16px 0 6px"><b>${esc(t("openTasks"))}</b><span class="chip right">${ot.length}</span></div>
    ${ot.length ? ot.slice(0, 8).map((tk) => { const d = dueInfo(tk.due_date); const p = PJ(tk.project_id); return `<div class="row" style="padding:7px 0;cursor:pointer" data-act="openTask" data-id="${tk.id}">${p ? ptile(p) : ""}<div class="grow" style="min-width:0"><div class="ell" style="font-weight:650">${esc(tk.title)}</div><div class="faint ell" style="font-size:12px"><span class="${d.cls}">${esc(d.txt || "—")}</span> · ${esc(p ? p.name : "")}</div></div>${tk.priority === "urgent" || tk.priority === "high" ? prioBadge(tk.priority) : ""}</div>`; }).join("") : `<div class="faint" style="font-size:12.5px">${esc(t("noOpenTasks"))}</div>`}
    <div class="row" style="margin:16px 0 6px"><b>${esc(t("thisWeek"))}</b><span class="chip right">${week.length}</span></div>
    ${week.length ? week.map((o) => `<div class="row" style="padding:6px 0;cursor:pointer" data-act="openEvent" data-id="${o.e.id}"><div class="datebox"><div class="m">${esc(fmt(o.s, { weekday: "short" }))}</div><div class="d">${o.s.getDate()}</div></div><div class="grow"><b class="ell" style="display:block">${esc(o.e.title)}</b><span class="faint" style="font-size:12px">${esc(fmt(o.s, { month: "short", day: "numeric" }))} · ${fmtTime(o.s)}</span></div></div>`).join("") : `<div class="faint" style="font-size:12.5px">${esc(t("noEventsWeek"))}</div>`}
    <div class="row" style="margin:16px 0 6px"><b>${esc(t("nav_projects"))}</b><span class="chip right">${projs.length}</span></div>
    ${projs.map((p) => `<div class="prow" style="grid-template-columns:34px minmax(0,1fr) auto" data-act="goProject" data-id="${p.id}">${ptile(p)}<div class="nm ell">${esc(p.name)}</div><span class="faint" style="font-size:12px">${p.lead_id === u.id ? esc(t("lead")) : esc(t("member"))}</span></div>`).join("") || `<div class="faint" style="font-size:12.5px">—</div>`}`;
  if (cur && force) { cur.innerHTML = `<button class="closebtn close-abs" data-act="closeLayer">${ic("x")}</button>` + html; cur.scrollTop = scroll; return; }
  openDrawer(html);
  const dr = $(".drawer"); if (dr) dr.dataset.profile = String(id);
}

/* ---------- popovers ---------- */
function userMenu(anchor) {
  const th = prefs().theme;
  popover(anchor, `<div style="padding:6px 6px 8px">${statusSeg()}</div><hr>
    <button class="mi" data-act="openProfile" data-id="${P.me.id}">${ic("user")}${esc(t("profile"))}</button>
    <button class="mi" data-act="goSettings">${ic("settings")}${esc(t("nav_settings"))}</button>
    ${isAdmin() ? `<button class="mi" data-act="goAdmin">${ic("shield")}${esc(t("nav_admin"))}</button>` : ""}
    <button class="mi" data-act="shortcuts">${ic("keyboard")}${esc(t("shortcuts"))}<span class="ck faint">?</span></button><hr>
    ${["light", "dark", "auto"].map((k) => `<button class="mi" data-act="setTheme" data-v="${k}">${ic(k === "light" ? "sun" : k === "dark" ? "moon" : "half")}${esc(t("th_" + k))}${th === k ? `<span class="ck">${ic("check")}</span>` : ""}</button>`).join("")}<hr>
    <div class="faint" style="font-size:11.5px;padding:6px 11px">${esc(t("signedInAs", { n: P.me.sso || "" }))}</div>`);
}
function langMenu(anchor) {
  popover(anchor, ["en", "id", "ko"].map((k) => `<button class="mi" data-act="setLang" data-v="${k}"><b style="width:22px">${k.toUpperCase()}</b>${esc(t("lang_" + k))}${lang() === k ? `<span class="ck">${ic("check")}</span>` : ""}</button>`).join(""));
}
function createMenu(anchor) {
  popover(anchor, `<button class="mi" data-act="newTask">${ic("tasks")}${esc(t("newTask"))}<span class="ck faint">T</span></button>
    <button class="mi" data-act="newProject">${ic("folder")}${esc(t("newProject"))}</button>
    <button class="mi" data-act="newEvent">${ic("calendar")}${esc(t("newEvent"))}<span class="ck faint">E</span></button><hr>
    <button class="mi" data-act="focusStartPref">${ic("moon")}${esc(t("startFocus"))}<span class="ck faint">F</span></button>
    <button class="mi" data-act="feedback">${ic("feedback")}${esc(t("sendFeedback"))}</button>`);
}
function onlineMenuHtml() {
  const list = onlineUsers().map((u) => ({ u, p: presence(u) })).sort((a, b) => PRES_ORDER[a.p.k] - PRES_ORDER[b.p.k] || a.u.full_name.localeCompare(b.u.full_name));
  return `<div class="row" style="padding:4px 6px 10px"><b>${esc(t("whoOnline"))}</b><span class="chip">${list.length}</span><span class="right faint" style="font-size:11px"><span class="live-dot"></span>${esc(t("live"))}</span></div>
    ${list.length ? list.map(({ u, p }) => `<div class="nitem" data-act="openProfile" data-id="${u.id}">${avatar(u, "", true)}<div class="grow" style="min-width:0"><div class="ell" style="font-weight:650">${esc(u.full_name)}${u.id === P.me.id ? ` <span class="you">${esc(t("you"))}</span>` : ""}</div>
      <div class="tm ell">${esc(p.txt)}${u.last_page ? " · " + esc(t("nav_" + u.last_page) !== "nav_" + u.last_page ? t("nav_" + u.last_page) : u.last_page) : ""} · ${esc(ago(u.last_active || u.last_seen))}</div></div></div>`).join("") : empty("users", t("nobodyOnline"))}`;
}
function onlineMenu(anchor) { popover(anchor, onlineMenuHtml(), "notif-pop online-pop"); }
function templateMenu(anchor) {
  popover(anchor, `<a class="mi" href="api/admin/template/members" download>${ic("users")}${esc(t("tplMembers"))}</a>
    <a class="mi" href="api/admin/template/tasks" download>${ic("tasks")}${esc(t("tplTasks"))}</a>`);
}
function notifText(n) {
  const p = n.params || {};
  return t("nt_" + n.kind, { by: p.by || "", task: p.task || "", project: p.project || "", event: p.event || "" });
}
function notifMenu(anchor) {
  const list = P.d.notifications;
  popover(anchor, `<div class="row" style="padding:4px 6px 10px"><b>${esc(t("notifications"))}</b>${list.some((n) => !n.read_at) ? `<button class="link right" data-act="readAll">${esc(t("markAllRead"))}</button>` : ""}</div>
    ${list.length ? list.map((n) => `<div class="nitem ${n.read_at ? "" : "unread"}" data-act="openNotif" data-id="${n.id}"><span class="sq" style="width:30px;height:30px;border-radius:10px;display:grid;place-items:center;background:var(--glass-3);flex:none">${ic({ assigned: "user", comment: "message", due: "flag", event: "calendar", project: "folder", feedback: "feedback", feedback_new: "feedback" }[n.kind] || "bell")}</span><div class="grow"><div>${esc(notifText(n))}</div><div class="tm">${esc(ago(n.created_at))}</div></div></div>`).join("") : empty("bell", t("noNotifs"))}`, "notif-pop");
}

/* ---------- shortcuts drawer ---------- */
const SHORTCUTS = [["sc_search", ["Ctrl K", "/"]], ["sc_create", ["N"]], ["sc_newTask", ["T"]], ["sc_newEvent", ["E"]], ["sc_focus", ["F"]], ["sc_goto", ["G", "H/T/C/P/I/M/S/A"]], ["sc_undo", ["Ctrl Z"]], ["sc_feedback", ["B"]], ["sc_close", ["Esc"]], ["sc_list", ["?"]]];
function openShortcuts() {
  openDrawer(`<h2 style="margin:4px 0 16px;font-size:26px">${esc(t("shortcuts"))}</h2>
    ${SHORTCUTS.map(([k, keys]) => `<div class="srow"><div class="grow t1">${esc(t(k))}</div><div class="row gap-s">${keys.map((x, i) => (i && k !== "sc_goto" ? `<span class="faint" style="font-size:11px">${esc(t("or"))}</span>` : "") + `<kbd class="kbd">${esc(x)}</kbd>`).join("")}</div></div>`).join("")}
    <div class="faint" style="font-size:12px;margin-top:14px">${esc(t("shortcutsNote"))}</div>
    <div class="srow" style="margin-top:8px"><div class="grow t1">${esc(t("shortcutsEnable"))}</div><label class="switch"><input type="checkbox" data-change="shortcutsPref" ${prefs().shortcuts !== false ? "checked" : ""}><i></i></label></div>`);
}

/* ---------- feedback ---------- */
function openFeedback(tab) {
  tab = tab || "send";
  P.fbImage = null;
  const body = `<div class="seg" style="margin-bottom:14px"><button class="${tab === "send" ? "on" : ""}" data-act="fbTab" data-v="send">${ic("feedback")}${esc(t("sendFeedback"))}</button><button class="${tab === "mine" ? "on" : ""}" data-act="fbTab" data-v="mine">${ic("list")}${esc(t("myFeedback"))}</button></div>
    ${tab === "send" ? `<div class="form">
      <div class="f full"><span class="flabel">${esc(t("category"))}</span><div class="seg fbcats">${["bug", "idea", "question", "other"].map((c, i) => `<button class="${i === 1 ? "on" : ""}" data-act="fbCat" data-v="${c}">${ic(FB_I[c])}${esc(t("fbc_" + c))}</button>`).join("")}</div><input type="hidden" name="category" value="idea"></div>
      <label class="f full"><span>${esc(t("message"))}</span><textarea name="message" style="min-height:120px" placeholder="${esc(t("feedbackPh"))}" autofocus></textarea></label>
      <div class="f full"><span class="flabel">${esc(t("screenshot"))}</span><div class="pastebox" id="fbPaste" tabindex="0">${ic("camera")}<span>${esc(t("pasteHint"))}</span></div>
        <div class="row" style="margin-top:6px"><label class="btn sm">${ic("upload")}${esc(t("chooseImage"))}<input type="file" accept="image/*" hidden data-change="fbFile"></label><button class="btn sm danger hidden" id="fbClear" data-act="fbClear">${ic("x")}${esc(t("remove"))}</button></div></div>
      <div class="faint full" style="font-size:12px">${esc(t("feedbackNote", { p: "#/" + P.route.name }))}</div></div>`
    : `<div id="fbMine">${P.fbList ? feedbackListHtml(false) : `<div class="faint">…</div>`}</div>`}`;
  openModal(t("feedback"), body, {
    wide: tab === "mine", submit: tab === "send" ? t("send") : null,
    onSubmit: async () => {
      const d = formData();
      if (!d.message.trim()) { toast(t("err_message_required"), "err"); return; }
      await act(api("POST", "feedback", { category: d.category, message: d.message, page: P.route.name + (P.route.id ? "/" + P.route.id : ""), image: P.fbImage }), t("feedbackSent"));
      P.fbList = null; openFeedback("mine");
    },
    onPaste: async (e) => { const f = clipboardImage(e); if (f) { e.preventDefault(); await setFbImage(f); } },
  });
  if (tab === "mine") loadFeedback(false);
}
async function setFbImage(file) {
  try {
    const r = await compressImage(file, 1600, 0.85);
    P.fbImage = r.data;
    const box = $("#fbPaste"); if (box) box.innerHTML = `<img src="${r.data}" alt="">`;
    const c = $("#fbClear"); if (c) c.classList.remove("hidden");
  } catch (e) { toast(e.message, "err"); }
}

/* ---------- admin import ---------- */
const IMPORT_COLS = {
  members: ["full_name", "sso", "grp", "role", "position", "capacity", "active"],
  tasks: ["project", "title", "pic", "priority", "status", "due", "estimate", "description", "steps"],
};
function openImport(kind) {
  kind = kind || "members";
  P.importKind = kind; P.importRows = null;
  const body = `<div class="row wrap" style="margin-bottom:12px"><div class="seg">${["members", "tasks"].map((k) => `<button class="${kind === k ? "on" : ""}" data-act="importKind" data-v="${k}">${ic(k === "members" ? "users" : "tasks")}${esc(t("imp_" + k))}</button>`).join("")}</div>
      <a class="btn sm right" href="api/admin/template/${kind}" download>${ic("download")}${esc(t("downloadTemplate"))}</a>
      <label class="btn sm">${ic("upload")}${esc(t("uploadXlsx"))}<input type="file" accept=".xlsx" hidden data-change="importFile"></label></div>
    <div class="muted" style="font-size:12.5px;margin-bottom:8px">${esc(t("importHint_" + kind))}</div>
    <textarea name="rows" id="impText" style="min-height:150px;font-family:Consolas,monospace;font-size:12px;white-space:pre" placeholder="${esc(IMPORT_COLS[kind].join("\t"))}" data-input="impText"></textarea>
    <div class="row" style="margin:10px 0"><button class="btn" data-act="importPreview">${ic("eye")}${esc(t("preview"))}</button><span class="faint" id="impSum" style="font-size:12.5px"></span></div>
    <div id="impPrev"></div>`;
  openModal(t("importData"), body, {
    wide: true, cls: "xwide", submit: t("import"),
    onSubmit: async () => {
      const rows = parseImportText();
      if (!rows.length) { toast(t("nothingToImport"), "err"); return; }
      const r = await act(api("POST", kind === "members" ? "admin/import" : "admin/import-tasks", { rows }));
      toast(t("importDone", { c: r.created, u: r.updated }) + (r.errors ? " · " + t("nErrors", { n: r.errors }) : ""), r.errors ? "" : "ok");
      if (r.errors) { showImportReport(r); await refresh(true); return; }
      closeLayer(); await refresh(true);
    },
  });
}
function parseImportText() {
  const txt = ($("#impText") || {}).value || "";
  const cols = IMPORT_COLS[P.importKind];
  let lines = txt.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const first = lines[0].toLowerCase();
  if (/^(name|nama|project|proyek|full_name)\b/.test(first.trim())) lines = lines.slice(1);
  return lines.map((l) => { const c = l.split(/\t|\|/).map((x) => x.trim()); const o = {}; cols.forEach((k, i) => { o[k] = c[i] != null ? c[i] : ""; }); return o; });
}
async function importPreview() {
  const rows = parseImportText();
  if (!rows.length) { toast(t("nothingToImport"), "err"); return; }
  try {
    const r = await api("POST", P.importKind === "members" ? "admin/import" : "admin/import-tasks", { rows, dry: true });
    showImportReport(r);
  } catch (e) { toast(e.message, "err"); }
}
function showImportReport(r) {
  $("#impSum").textContent = t("previewSum", { c: r.created, u: r.updated, e: r.errors });
  const tasks = P.importKind === "tasks";
  const AC = { create: "#22c55e", update: "#3b82f6", error: "#ef4444" };
  $("#impPrev").innerHTML = `<div class="imp-table"><table class="adm"><thead><tr><th>#</th><th>${esc(t("action"))}</th>${tasks ? `<th>${esc(t("project"))}</th><th>${esc(t("title"))}</th><th>${esc(t("assignee"))}</th>` : `<th>${esc(t("name"))}</th><th>${esc(t("ssoUser"))}</th><th>${esc(t("group"))}</th><th>${esc(t("role"))}</th>`}<th>${esc(t("note"))}</th></tr></thead><tbody>
    ${r.report.map((x) => `<tr><td class="faint">${x.row}</td><td><span class="st" style="--c:${AC[x.action] || "#999"}">${esc(t("ia_" + x.action))}</span></td>${tasks ? `<td>${esc(x.project)}</td><td>${esc(x.title)}</td><td>${esc(x.pic)}</td>` : `<td>${esc(x.name)}</td><td>${esc(x.sso)}</td><td>${esc(x.grp)}</td><td>${esc(x.role)}</td>`}<td class="${x.action === "error" ? "due-over" : "faint"}">${esc(x.msg.split(", ").map((m) => (t("im_" + m) !== "im_" + m ? t("im_" + m) : m)).join(", "))}</td></tr>`).join("")}</tbody></table></div>`;
}
async function importFile(file) {
  if (!file) return;
  const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
  try {
    const r = await api("POST", "admin/xlsx-parse", { data });
    const want = P.importKind === "members" ? "members" : "tasks";
    const sh = r.sheets.find((s) => s.name.toLowerCase() === want) || r.sheets.find((s) => !s.hidden && s.name.toLowerCase() !== "how to use") || r.sheets[0];
    if (!sh) { toast(t("nothingToImport"), "err"); return; }
    let rows = sh.rows.filter((row) => row.some((c) => String(c).trim() !== ""));
    const cols = IMPORT_COLS[P.importKind].length;
    $("#impText").value = rows.map((row) => Array.from({ length: cols }, (_, i) => String(row[i] == null ? "" : row[i]).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
    toast(t("fileLoaded", { n: Math.max(0, rows.length - 1), s: sh.name }), "ok");
    importPreview();
  } catch (e) { toast(e.message, "err"); }
}

/* ---------- command palette ---------- */
function openPalette() {
  closePop();
  $("#layer").innerHTML = `<div class="scrim" data-act="closeLayer"></div><div class="palette"><div class="in">${ic("search")}<input type="text" id="palQ" placeholder="${esc(t("paletteSearch"))}" autocomplete="off"><kbd class="chip">esc</kbd></div><div class="res" id="palRes"></div></div>`;
  P.palIdx = 0; renderPalette(); setTimeout(() => $("#palQ") && $("#palQ").focus(), 30);
}
function paletteItems(q) {
  q = String(q || "").trim().toLowerCase(); const items = [];
  const pages = ["home", "tasks", "calendar", "projects", "insights", "team", "settings"].concat(isAdmin() ? ["admin"] : []);
  const icons = { home: "home", tasks: "tasks", calendar: "calendar", projects: "folder", insights: "chart", team: "users", settings: "settings", admin: "shield" };
  pages.filter((p) => !q || t("nav_" + p).toLowerCase().includes(q)).forEach((p) => items.push({ sec: t("pages"), icon: icons[p], t1: t("nav_" + p), t2: t("goToPage"), run: () => go("#/" + p) }));
  const actions = [{ k: "newTask", i: "plus", run: () => openTaskModal(null) }, { k: "newProject", i: "folder", run: () => openProjectModal(null) }, { k: "newEvent", i: "calendar", run: () => openEventModal(null) }, { k: "startFocus", i: "moon", run: () => startFocus(null, prefs().focusSession) }, { k: "sendFeedback", i: "feedback", run: () => openFeedback() }, { k: "shortcuts", i: "keyboard", run: () => openShortcuts() }];
  actions.filter((a) => !q || t(a.k).toLowerCase().includes(q)).forEach((a) => items.push({ sec: t("actions"), icon: a.i, t1: t(a.k), t2: "", run: a.run }));
  if (q) {
    liveProjects().filter((p) => p.name.toLowerCase().includes(q)).slice(0, 5).forEach((p) => items.push({ sec: t("nav_projects"), html: ptile(p), t1: p.name, t2: t("pst_" + p.status), run: () => go("#/projects/" + p.id) }));
    liveTasks().filter((tk) => tk.title.toLowerCase().includes(q)).slice(0, 7).forEach((tk) => items.push({ sec: t("tasks"), icon: "tasks", t1: tk.title, t2: (PJ(tk.project_id) || {}).name || "", run: () => openTaskModal(tk) }));
    activeUsers().filter((u) => u.full_name.toLowerCase().includes(q)).slice(0, 5).forEach((u) => items.push({ sec: t("people"), html: avatar(u, "s"), t1: u.full_name, t2: u.position || t("grp_" + u.grp), run: () => openProfile(u.id) }));
  }
  return items;
}
function renderPalette() {
  const q = $("#palQ") ? $("#palQ").value : ""; const items = paletteItems(q); P.palItems = items;
  P.palIdx = clamp(P.palIdx, 0, Math.max(0, items.length - 1));
  let sec = ""; let html = "";
  items.forEach((it, i) => {
    if (it.sec !== sec) { sec = it.sec; html += `<div class="sec">${esc(sec)}</div>`; }
    html += `<div class="it ${i === P.palIdx ? "on" : ""}" data-act="palRun" data-i="${i}"><span class="ic">${it.html || ic(it.icon)}</span><div class="grow"><div class="t1 ell">${esc(it.t1)}</div>${it.t2 ? `<div class="t2 ell">${esc(it.t2)}</div>` : ""}</div>${i === P.palIdx ? ic("chevR") : ""}</div>`;
  });
  $("#palRes").innerHTML = html || empty("search", t("noResults"));
  const on = $("#palRes .it.on"); if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest" });
}
function runPalette(i) { const it = P.palItems && P.palItems[i]; if (!it) return; closeLayer(); setTimeout(it.run, 10); }

/* ---------- focus ---------- */
async function startFocus(taskId, minutes) {
  await act(api("POST", "focus/start", { task_id: taskId || null, minutes }), t("focusStarted", { n: minutes }));
  P.me.status_manual = null;
  await refresh(true);
}
let focusEnding = false;
function tickFocus() {
  const f = P.me && P.ix ? myActiveFocus() : null;
  $$("[data-focus-clock]").forEach((el) => {
    if (!f) { if (el.dataset.idle) el.textContent = el.dataset.idle; return; }
    const ms = focusRemaining(f); const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
    el.textContent = `${pad(m)}:${pad(s)}`;
  });
  if (!f && P.ix && P.ix.active.get(P.me.id) && !focusEnding) {
    focusEnding = true; P.ix.active.delete(P.me.id);
    toast(t("focusFinished"), "ok");
    api("POST", "focus/stop").catch(() => {}).finally(() => { focusEnding = false; refresh(true); });
  }
}

/* ---------- photo ---------- */
function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const S = 256; const c = document.createElement("canvas"); c.width = S; c.height = S;
      const m = Math.min(img.width, img.height); const sx = (img.width - m) / 2, sy = (img.height - m) / 2;
      const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, S, S); ctx.drawImage(img, sx, sy, m, m, 0, 0, S, S);
      URL.revokeObjectURL(url); resolve(c.toDataURL("image/jpeg", 0.86));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(t("err_invalid_image"))); };
    img.src = url;
  });
}
async function uploadPhoto(uid, file) {
  if (!file) return;
  const data = await resizeImage(file);
  const path = uid === P.me.id ? "me/photo" : `admin/users/${uid}/photo`;
  await act(api("PUT", path, { data }), t("photoUpdated"));
  const keepProfile = $(".drawer[data-profile]");
  if (!keepProfile) closeLayer();
  await refresh(true);
  if (keepProfile) openProfile(uid, true);
}

/* ---------- csv ---------- */
function downloadCsv(name, rows) {
  const csv = "\ufeff" + rows.map((r) => r.map((c) => { const s = String(c == null ? "" : c); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function exportTasks(list, name) {
  const rows = [["ID", "Project", "Category", "Title", "Status", "Priority", "Assignee", "Supporters", "Due", "Estimate (h)", "Subtasks done", "Subtasks total", "Created", "Completed", "Link", "Description"]];
  list.forEach((tk) => { const p = PJ(tk.project_id) || {}; const si = stepInfo(tk.id) || { done: 0, total: 0 }; rows.push([tk.id, p.name, p.category, tk.title, tStatus(tk.status), tPrio(tk.priority), (U(tk.assignee_id) || {}).full_name || "", (P.ix.supp.get(tk.id) || []).map((i) => (U(i) || {}).full_name).join("; "), tk.due_date || "", tk.estimate, si.done, si.total, ymd(new Date(tk.created_at)), tk.completed_at ? ymd(new Date(tk.completed_at)) : "", tk.link, tk.description]); });
  downloadCsv(name, rows);
}
/* P-One client — actions, drag & drop, presence, shortcuts, init */
async function load() {
  const d = await api("GET", "bootstrap");
  P.d = d; buildIndex();
  const sig = JSON.stringify([d.users.map((u) => [u.id, u.full_name, u.role, u.grp, u.capacity, u.active, u.photo_v, u.position, u.sso]), d.projects, d.members, d.pins, d.tasks, d.supporters, d.events, d.attendees, d.activity.slice(0, 10), d.activeFocus, d.notifications.map((n) => [n.id, n.read_at]), d.steps, d.commentCounts, d.detailCounts]);
  const changed = sig !== P.sig; P.sig = sig;
  return changed;
}
async function refresh(force) {
  try {
    const changed = await load();
    if (!changed && !force) return;
    if (layerOpen() || isTyping() || P.dragging) { P.pendingRender = true; if (P.taskModal) renderSteps(); return; }
    renderAll(true);
  } catch (e) { if (e.status === 401 || e.status === 403) gate(e.code); }
}
function isTyping() { const a = document.activeElement; return a && (/INPUT|TEXTAREA|SELECT/.test(a.tagName) || a.isContentEditable) && !a.closest(".modal") && a.id !== "palQ"; }
function detailsOpen() { return !!(window.P1Details && window.P1Details.isOpen()); }

/* ---------- presence (real-time, every 10s) ---------- */
let lastInput = Date.now(), lastPing = 0;
["pointerdown", "keydown", "wheel", "pointermove", "touchstart"].forEach((ev) => document.addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true, capture: true }));
function presenceSig() { if (!P.d) return ""; return activeUsers().map((u) => u.id + ":" + presence(u).k).join(",") + "|" + onlineUsers().length; }
async function pingPresence() {
  if (!P.d) return;
  const active = lastInput > lastPing - 1000;
  lastPing = Date.now();
  try {
    const r = await api("POST", "presence", { page: P.route.name, active });
    r.users.forEach((x) => { const u = U(x.id); if (u) Object.assign(u, x); });
    if (P.me) { const mine = r.users.find((x) => x.id === P.me.id); if (mine) Object.assign(P.me, mine); }
    P.ix.active = new Map(r.activeFocus.map((f) => [f.user_id, f])); P.d.activeFocus = r.activeFocus;
    const unreadNow = P.d.notifications.filter((n) => !n.read_at).length;
    const newNotif = r.lastNotif && !P.d.notifications.some((n) => n.id === r.lastNotif);
    if (newNotif || r.unread !== unreadNow) { refresh(true); return; }
    applyPresence();
  } catch (e) { if (e.status === 401 || e.status === 403) gate(e.code); }
}
function applyPresence() {
  const sig = presenceSig();
  const oc = $("#onlineCount"); if (oc) oc.textContent = onlineUsers().length;
  const pop = $(".pop.online-pop"); if (pop) pop.innerHTML = onlineMenuHtml();
  if (sig === P.presSig) return;
  P.presSig = sig;
  $$("[data-pu]").forEach((el) => { const u = U(+el.dataset.pu); if (!u) return; const p = presence(u); if (el.classList.contains("dot")) el.style.background = p.c; else el.style.setProperty("--c", p.c); });
  $$("[data-pt]").forEach((el) => { const u = U(+el.dataset.pt); if (u) el.textContent = presence(u).txt; });
  $$("[data-ps]").forEach((el) => { const u = U(+el.dataset.ps); if (u) { const p = presence(u); el.textContent = p.sub ? "· " + p.sub : ""; } });
  const dr = $(".drawer[data-profile]"); if (dr) openProfile(+dr.dataset.profile, true);
  if (!layerOpen() && !isTyping() && !P.dragging && ["home", "team"].includes(P.route.name)) renderAll(true);
}

/* ---------- drag & drop (pointer based, board + list) ---------- */
const DND = { s: null };
function dndDown(e) {
  if (e.button !== 0 || detailsOpen()) return;
  const card = e.target.closest("[data-drag]"); if (!card) return;
  const handleMode = card.dataset.dragMode === "handle";
  if (handleMode && !e.target.closest(".grip")) return;
  if (!handleMode && e.target.closest("button:not(.grip), a, input, select, textarea, .chk")) return;
  DND.s = { card, id: +card.dataset.drag, sx: e.clientX, sy: e.clientY, started: false };
  document.addEventListener("pointermove", dndMove);
  document.addEventListener("pointerup", dndUp);
  document.addEventListener("pointercancel", dndCancel);
}
function dndStart(e) {
  const s = DND.s; const r = s.card.getBoundingClientRect();
  s.ox = e.clientX - r.left; s.oy = e.clientY - r.top;
  const g = s.card.cloneNode(true); g.classList.add("dnd-ghost"); g.removeAttribute("data-drag"); g.removeAttribute("data-act");
  g.style.width = r.width + "px"; g.style.height = r.height + "px"; g.style.left = r.left + "px"; g.style.top = r.top + "px";
  document.body.appendChild(g); s.ghost = g;
  requestAnimationFrame(() => g.classList.add("lift"));
  const ph = document.createElement("div"); ph.className = "dnd-ph" + (s.card.classList.contains("trow") ? " row-ph" : ""); ph.style.height = r.height + "px";
  s.card.after(ph); s.ph = ph; s.card.classList.add("dnd-hidden");
  s.origin = s.card.closest("[data-drop]");
  document.body.classList.add("dragging"); P.dragging = true;
  s.started = true;
}
function flip(container, mutate) {
  const items = $$("[data-drag]:not(.dnd-hidden), .dnd-ph", container.ownerDocument).filter((x) => x.offsetParent);
  const before = new Map(items.map((x) => [x, x.getBoundingClientRect().top]));
  mutate();
  items.forEach((x) => {
    const b = before.get(x); const a = x.getBoundingClientRect().top; const dy = b - a;
    if (!dy || x.classList.contains("dnd-ph")) return;
    x.style.transition = "none"; x.style.transform = `translateY(${dy}px)`;
    requestAnimationFrame(() => { x.style.transition = "transform .22s cubic-bezier(.2,.8,.2,1)"; x.style.transform = ""; });
  });
}
function dndMove(e) {
  const s = DND.s; if (!s) return;
  if (!s.started) { if (Math.hypot(e.clientX - s.sx, e.clientY - s.sy) < 6) return; dndStart(e); }
  e.preventDefault();
  s.ghost.style.left = e.clientX - s.ox + "px"; s.ghost.style.top = e.clientY - s.oy + "px";
  const edge = 70;
  if (e.clientY < edge) window.scrollBy(0, -14); else if (e.clientY > window.innerHeight - edge) window.scrollBy(0, 14);
  const board = $(".board");
  if (board) { const br = board.getBoundingClientRect(); if (e.clientX > br.right - 50) board.scrollLeft += 16; else if (e.clientX < br.left + 50) board.scrollLeft -= 16; }
  const under = document.elementFromPoint(e.clientX, e.clientY);
  const zone = under && under.closest("[data-drop]");
  if (!zone || (s.card.classList.contains("trow") !== !zone.classList.contains("bcol"))) return;
  const items = $$(":scope > [data-drag]", zone).filter((x) => x !== s.card);
  let before = null;
  for (const it of items) { const r = it.getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) { before = it; break; } }
  if (before ? s.ph.nextElementSibling === before && s.ph.parentElement === zone : s.ph.parentElement === zone && !s.ph.nextElementSibling) return;
  if (!before && items.length && s.ph === items[items.length - 1].nextElementSibling) return;
  flip(zone, () => {
    const emp = $(".empty-drop", zone); if (emp) emp.remove();
    if (before) zone.insertBefore(s.ph, before);
    else { const last = items[items.length - 1]; if (last) last.after(s.ph); else zone.appendChild(s.ph); }
  });
}
function dndCleanup() {
  document.removeEventListener("pointermove", dndMove);
  document.removeEventListener("pointerup", dndUp);
  document.removeEventListener("pointercancel", dndCancel);
  document.body.classList.remove("dragging");
}
function dndCancel() {
  const s = DND.s; dndCleanup(); DND.s = null; P.dragging = false;
  if (s && s.started) { s.ghost.remove(); s.ph.remove(); s.card.classList.remove("dnd-hidden"); }
}
function dndUp() {
  const s = DND.s; dndCleanup();
  if (!s || !s.started) { DND.s = null; return; }
  DND.justDragged = Date.now();
  const zone = s.ph.parentElement && s.ph.parentElement.closest("[data-drop]");
  const status = zone ? zone.dataset.drop : null;
  const sib = (el, dir) => { let x = el; do { x = dir < 0 ? x.previousElementSibling : x.nextElementSibling; } while (x && !(x.dataset && x.dataset.drag && x !== s.card)); return x; };
  const prev = sib(s.ph, -1), next = sib(s.ph, 1);
  const tp = prev && P.ix.tasks.get(+prev.dataset.drag), tn = next && P.ix.tasks.get(+next.dataset.drag);
  const order = zone ? $$(":scope > [data-drag], :scope > .dnd-ph", zone).filter((el) => el !== s.card).map((el) => (el === s.ph ? s.id : +el.dataset.drag)) : [];
  const listMode = s.card.classList.contains("trow");
  const consistent = (!tp || !tn || tp.sort_order < tn.sort_order) && (!listMode || P.ui.taskSort === "manual");
  let so; const others = [];
  if (consistent) {
    if (tp && tn) so = (tp.sort_order + tn.sort_order) / 2;
    else if (tp) so = tp.sort_order + 1;
    else if (tn) so = tn.sort_order - 1;
    else so = Date.now() / 1000;
  } else {
    order.forEach((id, i) => {
      const x = P.ix.tasks.get(id); if (!x) return;
      const v = i + 1;
      if (id === s.id) so = v; else if (x.sort_order !== v) others.push({ id, sort_order: v, prev: x.sort_order });
    });
    if (so == null) so = Date.now() / 1000;
  }
  const r = s.ph.getBoundingClientRect();
  s.ghost.classList.remove("lift"); s.ghost.classList.add("drop");
  s.ghost.style.left = r.left + "px"; s.ghost.style.top = r.top + "px";
  setTimeout(() => {
    s.ghost.remove(); s.ph.replaceWith(s.card); s.card.classList.remove("dnd-hidden");
    DND.s = null; P.dragging = false;
    const tk = P.ix.tasks.get(s.id); if (!tk || !status) { renderAll(true); return; }
    if (listMode) P.ui.taskSort = "manual";
    if (tk.status === status && tk.sort_order === so && !others.length) { renderAll(true); return; }
    const patch = { sort_order: so }; if (tk.status !== status) patch.status = status;
    if (others.length) {
      others.forEach((o) => { const x = P.ix.tasks.get(o.id); if (x) x.sort_order = o.sort_order; });
      api("POST", "tasks/reorder", { items: others.map((o) => ({ id: o.id, sort_order: o.sort_order })) }).catch((e) => toast(e.message, "err"));
    }
    updateTaskLocal(tk, patch, undefined, others.length ? () => api("POST", "tasks/reorder", { items: others.map((o) => ({ id: o.id, sort_order: o.prev })) }) : null);
  }, 180);
}
document.addEventListener("pointerdown", dndDown);

/* ---------- actions ---------- */
async function setStatus(v) {
  closePop();
  const f = myActiveFocus();
  if (v === "focus") { if (!f) await startFocus(null, prefs().focusSession); return; }
  if (f) await api("POST", "focus/stop").catch(() => {});
  P.me.status_manual = v === "away" ? "away" : null;
  const u = U(P.me.id); if (u) u.status_manual = P.me.status_manual;
  try { await api("PATCH", "me", { status: v }); } catch (e) { toast(e.message, "err"); }
  toast(t("statusSet", { s: t("status_" + v) }), "ok");
  await refresh(true);
  const dr = $(".drawer[data-profile]"); if (dr) openProfile(+dr.dataset.profile, true);
}
const ACT = {
  closeLayer: () => closeLayer(),
  modalSubmit: async (el) => { if (!P.modalSubmit) return; el.disabled = true; try { await P.modalSubmit(); } catch (_) {} finally { el.disabled = false; } },
  userMenu: (el) => userMenu(el),
  langMenu: (el) => langMenu(el),
  notifs: (el) => notifMenu(el),
  createMenu: (el) => createMenu(el),
  onlineMenu: (el) => onlineMenu(el),
  templateMenu: (el) => templateMenu(el),
  palette: () => openPalette(),
  palRun: (el) => runPalette(+el.dataset.i),
  shortcuts: () => { closePop(); openShortcuts(); },
  setStatus: (el) => setStatus(el.dataset.v),
  goHome: () => go("#/home"), goSettings: () => { closePop(); go("#/settings"); }, goAdmin: () => { closePop(); go("#/admin"); },
  back: () => { if (history.length > 1) history.back(); else go("#/projects"); },
  toggleTheme: () => setPref({ theme: document.documentElement.dataset.theme === "dark" ? "light" : "dark" }, true),
  setTheme: (el) => { closePop(); setPref({ theme: el.dataset.v }, true); },
  setLang: (el) => { closePop(); setPref({ lang: el.dataset.v }, true); },
  setWall: (el) => setPref({ wallpaper: el.dataset.v }, true),
  setAccent: (el) => setPref({ accent: el.dataset.v }, true),
  setGlass: (el) => setPref({ glass: el.dataset.v }, true),
  setSec: (el) => { P.ui.setSec = el.dataset.v; $$(".set-menu .mi").forEach((m) => m.classList.toggle("on", m === el)); const s = $("#sec-" + el.dataset.v); if (s) s.scrollIntoView({ behavior: "smooth", block: "start" }); },
  step: (el) => { const k = el.dataset.k; const v = clamp(prefs()[k] + +el.dataset.d, +el.dataset.min, +el.dataset.max); setPref({ [k]: v }, true); },
  rightTab: (el) => { P.ui.rightTab = el.dataset.v; renderAll(true); },
  focusPreset: (el) => { P.ui.focusPreset = +el.dataset.v; renderAll(true); },
  focusStart: () => { const sel = $("#focusTask"); startFocus(sel && sel.value ? +sel.value : null, P.ui.focusPreset); },
  focusStartPref: () => { closePop(); startFocus(null, prefs().focusSession); },
  focusTask: (el) => { closeLayer(); startFocus(+el.dataset.id, prefs().focusSession); },
  focusStop: async () => { await act(api("POST", "focus/stop")); await refresh(true); },
  newTask: (el) => { closePop(); openTaskModal(null, { project: el.dataset.project ? +el.dataset.project : null, status: el.dataset.status }); },
  openTask: (el) => { if (DND.justDragged && Date.now() - DND.justDragged < 400) return; const tk = P.ix.tasks.get(+el.dataset.id); if (tk) openTaskModal(tk); },
  toggleDone: (el) => { const tk = P.ix.tasks.get(+el.dataset.id); if (tk) updateTaskLocal(tk, { status: tk.status === "done" ? "todo" : "done" }); },
  deleteTask: async (el) => {
    const id = +el.dataset.id; const tk = P.ix.tasks.get(id);
    await act(api("DELETE", "tasks/" + id)); closeLayer(); await refresh(true);
    pushUndo(t("taskDeleted", { n: tk ? tk.title : "" }), () => api("POST", `tasks/${id}/restore`), "trash");
  },
  addComment: async (el) => { const b = $("#cmtBody"); if (!b || !b.value.trim()) return; el.disabled = true; try { await act(api("POST", `tasks/${el.dataset.id}/comments`, { body: b.value })); b.value = ""; loadComments(+el.dataset.id); refresh(); } finally { el.disabled = false; } },
  stepAdd: () => stepAdd(),
  stepToggle: (el) => { const s = stepByKey(el.dataset.k); if (s) stepPatch(s, { done: !s.done }, !s.done ? t("stepDone") : t("stepReopened")); },
  stepDel: (el) => stepDel(el.dataset.k),
  stepMove: (el) => stepMove(el.dataset.k, +el.dataset.d),
  stepsComplete: () => { const tk = P.taskModal && P.ix.tasks.get(P.taskModal.id); if (tk) { closeLayer(); updateTaskLocal(tk, { status: "done" }); } },
  taskView: (el) => { P.ui.taskView = el.dataset.v; renderAll(); },
  taskSort: (el) => { P.ui.taskSort = el.dataset.v; renderAll(true); },
  tfMine: () => { P.ui.tf.mine = !P.ui.tf.mine; renderAll(true); },
  collapse: (el) => { const k = el.dataset.v; P.ui.collapsed[k] = !P.ui.collapsed[k]; renderAll(true); },
  showDone: () => { P.ui.collapsed["p_done"] = false; renderAll(true); },
  calNav: (el) => { const c = P.ui.calCursor; const n = +el.dataset.v; P.ui.calCursor = P.ui.calMode === "week" ? addDays(c, 7 * n) : new Date(c.getFullYear(), c.getMonth() + n, 1); renderAll(); },
  calToday: () => { P.ui.calCursor = sod(new Date()); P.ui.calSel = todayS(); renderAll(); },
  calMode: (el) => { P.ui.calMode = el.dataset.v; P.ui.calCursor = P.ui.calSel ? parseYmd(P.ui.calSel) : sod(new Date()); renderAll(); },
  calSel: (el) => { P.ui.calSel = el.dataset.v; renderAll(true); },
  newEvent: (el) => { closePop(); openEventModal(null, { date: el.dataset.date || (P.route.name === "calendar" ? P.ui.calSel : null), project: el.dataset.project ? +el.dataset.project : "" }); },
  openEvent: (el) => openEventDrawer(+el.dataset.id),
  editEvent: (el) => { const e = P.ix.events.get(+el.dataset.id); if (e) openEventModal(e); },
  deleteEvent: async (el) => { const id = +el.dataset.id; const e = P.ix.events.get(id); await act(api("DELETE", "events/" + id)); closeLayer(); await refresh(true); pushUndo(t("eventDeleted", { n: e ? e.title : "" }), () => api("POST", `events/${id}/restore`), "calendar"); },
  projFilter: (el) => { P.ui.projFilter = el.dataset.v; renderAll(); },
  newProject: () => { closePop(); openProjectModal(null); },
  goProject: (el) => { closeLayer(); go("#/projects/" + el.dataset.id); },
  editProject: (el) => openProjectModal(PJ(+el.dataset.id)),
  archiveProject: async (el) => {
    const id = +el.dataset.id; const v = el.dataset.v === "1";
    await act(api("PATCH", "projects/" + id, { archived: v })); closeLayer(); await refresh(true);
    pushUndo(v ? t("projectArchived") : t("projectRestored"), () => api("PATCH", "projects/" + id, { archived: !v }), "folder");
    if (v) go("#/projects");
  },
  addMembers: (el) => openMembersModal(+el.dataset.id),
  removeMember: async (el) => { const pid = +el.dataset.pid, uid = +el.dataset.id; await act(api("DELETE", `projects/${pid}/members/${uid}`)); await refresh(true); pushUndo(t("memberRemoved"), () => api("POST", `projects/${pid}/members`, { user_ids: [uid] }), "users"); },
  join: async (el) => { await act(api("POST", `projects/${el.dataset.id}/join`), t("joined")); await refresh(true); },
  leave: async (el) => { const id = +el.dataset.id; await act(api("POST", `projects/${id}/leave`)); await refresh(true); pushUndo(t("leftProject"), () => api("POST", `projects/${id}/join`), "folder"); },
  pin: async (el) => { await act(api("POST", `projects/${el.dataset.id}/pin`)); await refresh(true); },
  openDetails: (el) => { closePop(); if (!window.P1Details) { toast("Details module not loaded", "err"); return; } window.P1Details.open({ type: el.dataset.type, id: +el.dataset.id, title: el.dataset.title || "", slide: el.dataset.slide ? +el.dataset.slide : null }); },
  range: (el) => { P.ui.range = +el.dataset.v; renderAll(); },
  exportCsv: () => exportTasks(liveTasks(), `p-one-tasks-${todayS()}.csv`),
  exportTasks: () => exportTasks(liveTasks(), `p-one-tasks-${todayS()}.csv`),
  exportMine: () => exportTasks(liveTasks().filter((tk) => tk.assignee_id === P.me.id), `p-one-my-tasks-${todayS()}.csv`),
  teamGrp: (el) => { P.ui.teamGrp = el.dataset.v; renderAll(); },
  openProfile: (el) => { closePop(); openProfile(+el.dataset.id); },
  removePhoto: async () => { await act(api("DELETE", "me/photo"), t("saved")); await refresh(true); },
  readAll: async () => { closePop(); await api("POST", "notifications/read", {}).catch(() => {}); await refresh(true); },
  openNotif: async (el) => {
    const n = P.d.notifications.find((x) => x.id === +el.dataset.id); closePop();
    if (!n) return;
    api("POST", "notifications/read", { id: n.id }).then(() => refresh(true)).catch(() => {});
    const m = /^#\/task\/(\d+)/.exec(n.link || "");
    if (m) { const tk = P.ix.tasks.get(+m[1]); if (tk) { openTaskModal(tk); return; } }
    if (n.link === "#/feedback") { openFeedback("mine"); return; }
    if (n.link) go(n.link);
  },
  feedback: () => { closePop(); openFeedback("send"); },
  feedbackMine: () => openFeedback("mine"),
  fbTab: (el) => openFeedback(el.dataset.v),
  fbCat: (el) => { $$(".fbcats button").forEach((b) => b.classList.toggle("on", b === el)); const h = $("#mform [name=category]"); if (h) h.value = el.dataset.v; },
  fbClear: () => { P.fbImage = null; const b = $("#fbPaste"); if (b) b.innerHTML = `${ic("camera")}<span>${esc(t("pasteHint"))}</span>`; const c = $("#fbClear"); if (c) c.classList.add("hidden"); },
  adminTab: (el) => { P.ui.adminTab = el.dataset.v; if (P.route.sub) { history.replaceState(null, "", "#/admin"); P.route = parseRoute(); } renderAll(); },
  fbFilter: (el) => { P.ui.fbFilter = el.dataset.v; renderAll(true); },
  fbReply: async (el) => { const id = +el.dataset.id; const ta = $("#fbr" + id); await act(api("PATCH", "admin/feedback/" + id, { reply: ta ? ta.value : "", status: "done" }), t("saved")); loadFeedback(true); },
  fbDelete: async (el) => { if (!confirm(t("confirmDeleteFeedback"))) return; await act(api("DELETE", "admin/feedback/" + el.dataset.id), t("deleted")); loadFeedback(true); },
  fbExport: () => {
    const rows = [["ID", "Date", "User", "Category", "Status", "Page", "Message", "Reply"]];
    (P.fbList || []).forEach((f) => rows.push([f.id, ymd(new Date(f.created_at)), (U(f.user_id) || {}).full_name || "", f.category, f.status, f.page, f.message, f.reply]));
    downloadCsv(`p-one-feedback-${todayS()}.csv`, rows);
  },
  importRoster: () => openImport("members"),
  importKind: (el) => openImport(el.dataset.v),
  importPreview: () => importPreview(),
  addUser: () => {
    openModal(t("addMember"), `<div class="form"><label class="f full"><span>${esc(t("name"))}</span><input type="text" name="full_name" autofocus></label>
      <label class="f"><span>${esc(t("ssoUser"))}</span><input type="text" name="sso" placeholder="firstname.lastname"></label>
      <label class="f"><span>${esc(t("position"))}</span><input type="text" name="position"></label>
      <label class="f"><span>${esc(t("role"))}</span><select name="role">${["MEMBER", "LEADER", "ADMIN"].map((r) => `<option value="${r}">${esc(t("role_" + r))}</option>`).join("")}</select></label>
      <label class="f"><span>${esc(t("group"))}</span><select name="grp">${GROUPS.map((g) => `<option value="${g}">${esc(t("grp_" + g))}</option>`).join("")}</select></label>
      <label class="f"><span>${esc(t("capacityH"))}</span><input type="number" name="capacity" value="40" min="1" max="80"></label></div>`, {
      submit: t("add"), onSubmit: async () => { await act(api("POST", "admin/users", formData()), t("saved")); closeLayer(); await refresh(true); },
    });
  },
};

const CHANGE = {
  tfProject: (el) => { P.ui.tf.project = el.value; renderAll(true); },
  tfPrio: (el) => { P.ui.tf.prio = el.value; renderAll(true); },
  insightUser: (el) => { P.ui.insightUser = el.value; renderAll(); },
  notif: (el) => setPref({ notif: { [el.dataset.k]: el.checked } }),
  reduce: (el) => setPref({ reduce: el.checked }, true),
  shortcutsPref: (el) => setPref({ shortcuts: el.checked }),
  myGrp: async (el) => { await act(api("PATCH", "me", { grp: el.value }), t("saved")); await refresh(true); },
  myPos: async (el) => { await act(api("PATCH", "me", { position: el.value }), t("saved")); await refresh(true); },
  photo: (el) => { const f = el.files && el.files[0]; if (f) uploadPhoto(+el.dataset.uid, f).catch(() => {}); },
  fbFile: (el) => { const f = el.files && el.files[0]; if (f) setFbImage(f); },
  fbStatus: async (el) => { await act(api("PATCH", "admin/feedback/" + el.dataset.id, { status: el.value }), t("saved")); loadFeedback(true); },
  importFile: (el) => { const f = el.files && el.files[0]; if (f) importFile(f); el.value = ""; },
  stepEdit: (el) => {
    const s = stepByKey(el.dataset.k); if (!s) return; const f = el.dataset.f;
    let v = el.value; if (f === "assignee_id") v = v ? +v : null; if (f === "due_date") v = v || null;
    if (f === "title" && !String(v).trim()) { el.value = s.title; return; }
    stepPatch(s, { [f]: v }, t("stepUpdated"));
  },
  taskProject: (el) => {
    const pid = +el.value; if (P.taskModal) P.taskModal.pid = pid;
    const a = $("#tAssignee"); if (a) a.innerHTML = assigneeOpts(pid, P.me.id);
    const s = $("#tSupp"); if (s) s.innerHTML = multiSel("supporters", projMembers(pid).map(U).filter((u) => u && u.active), []);
    const w = $("#stepNewWho"); if (w) w.innerHTML = assigneeOpts(pid, null, t("noPic"));
    renderSteps();
  },
  admUser: async (el) => {
    const k = el.dataset.k; let v = el.type === "checkbox" ? el.checked : el.value;
    if (k === "capacity") v = +v;
    try { await act(api("PATCH", "admin/users/" + el.dataset.id, { [k]: v }), t("saved")); } catch (_) {}
    await refresh(true);
  },
};
const INPUT = {
  tfQ: (el) => { P.ui.tf.q = el.value; clearTimeout(P._tfT); P._tfT = setTimeout(() => { const pos = el.selectionStart; renderAll(true); const n = $("#tfq"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) {} } }, 220); },
  msFilter: (el) => { const q = el.value.toLowerCase(); $$("label", el.closest(".ms")).forEach((l) => { l.style.display = !q || (l.dataset.n || "").includes(q) ? "" : "none"; }); },
  impText: () => { const p = $("#impPrev"); if (p) p.innerHTML = ""; const s = $("#impSum"); if (s) s.textContent = ""; },
};

document.addEventListener("click", (e) => {
  if (detailsOpen() && e.target.closest("#dz")) return;
  const el = e.target.closest("[data-act]");
  if (!e.target.closest(".pop") && !(el && /userMenu|langMenu|notifs|createMenu|onlineMenu|templateMenu/.test(el.dataset.act))) closePop();
  if (!el) return;
  const fn = ACT[el.dataset.act]; if (!fn) return;
  e.preventDefault(); e.stopPropagation();
  Promise.resolve(fn(el, e)).catch((err) => console.warn(err));
});
document.addEventListener("change", (e) => { if (detailsOpen() && e.target.closest("#dz")) return; const el = e.target.closest("[data-change]"); if (el && CHANGE[el.dataset.change]) Promise.resolve(CHANGE[el.dataset.change](el)).catch(() => {}); });
document.addEventListener("input", (e) => {
  if (detailsOpen() && e.target.closest("#dz")) return;
  const el = e.target.closest("[data-input]"); if (el && INPUT[el.dataset.input]) INPUT[el.dataset.input](el);
  if (e.target.id === "palQ") { P.palIdx = 0; renderPalette(); }
});
document.addEventListener("paste", (e) => {
  if (detailsOpen()) return;
  if (P.modalPaste && $(".modal")) { P.modalPaste(e); return; }
});

/* ---------- keyboard ---------- */
let gPending = 0;
const GOTO = { h: "home", t: "tasks", c: "calendar", p: "projects", i: "insights", m: "team", s: "settings", a: "admin" };
document.addEventListener("keydown", (e) => {
  if (detailsOpen()) return;
  const k = e.key; const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && k.toLowerCase() === "k") { e.preventDefault(); if (P.d) openPalette(); return; }
  if (k === "Escape") { if ($(".pop")) closePop(); else if (layerOpen()) closeLayer(); return; }
  if ($("#palQ") && document.activeElement === $("#palQ")) {
    if (k === "ArrowDown") { e.preventDefault(); P.palIdx++; renderPalette(); }
    else if (k === "ArrowUp") { e.preventDefault(); P.palIdx = Math.max(0, P.palIdx - 1); renderPalette(); }
    else if (k === "Enter") { e.preventDefault(); runPalette(P.palIdx); }
    return;
  }
  if (k === "Enter" && ctrl && $(".modal") && P.modalSubmit) { const b = $("[data-act=modalSubmit]"); if (b) b.click(); return; }
  if (k === "Enter" && document.activeElement && document.activeElement.id === "stepNew") { e.preventDefault(); stepAdd(); return; }
  const a = document.activeElement; const typing = a && (/INPUT|TEXTAREA|SELECT/.test(a.tagName) || a.isContentEditable);
  if (typing || !P.d) return;
  if (ctrl && k.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); runUndo(); return; }
  if (ctrl || e.altKey || prefs().shortcuts === false) return;
  if (layerOpen() && k !== "?") return;
  const lk = k.toLowerCase();
  if (gPending && Date.now() - gPending < 1200 && GOTO[lk]) { e.preventDefault(); gPending = 0; if (GOTO[lk] !== "admin" || isAdmin()) go("#/" + GOTO[lk]); return; }
  gPending = 0;
  if (k === "/") { e.preventDefault(); openPalette(); }
  else if (k === "?") { e.preventDefault(); openShortcuts(); }
  else if (lk === "g") { gPending = Date.now(); }
  else if (lk === "n") { e.preventDefault(); const b = $("[data-act=createMenu]"); if (b) createMenu(b); }
  else if (lk === "t") { e.preventDefault(); openTaskModal(null); }
  else if (lk === "e") { e.preventDefault(); openEventModal(null); }
  else if (lk === "b") { e.preventDefault(); openFeedback("send"); }
  else if (lk === "f") { e.preventDefault(); if (myActiveFocus()) ACT.focusStop(); else startFocus(null, prefs().focusSession); }
});

window.addEventListener("hashchange", () => {
  P.route = parseRoute(); closePop();
  if (P.route.name === "admin") P.ui.adminTab = P.route.sub === "feedback" ? "feedback" : "members";
  if (layerOpen()) { $("#layer").innerHTML = ""; P.modalSubmit = null; P.modalPaste = null; P.taskModal = null; }
  if (P.route.name === "feedback") { history.replaceState(null, "", "#/home"); P.route = parseRoute(); renderAll(); openFeedback("mine"); return; }
  renderAll();
  if (P.route.name === "task") { const tk = P.ix.tasks.get(P.route.id); if (tk) openTaskModal(tk); }
  window.scrollTo({ top: 0, behavior: "smooth" });
});

function gate(code) {
  const msg = code === "inactive" ? t("gateInactive") : code === "db_not_ready" ? t("gateDb") : t("gateNoSso");
  $("#app").innerHTML = `<div class="gate"><div class="card"><span class="logo" style="width:54px;height:54px;margin:0 auto;border-radius:16px">${ic("logo")}</span>
    <h2>P-One</h2><div class="muted" style="margin-bottom:18px">${esc(msg)}</div><button class="btn primary" onclick="location.reload()">${ic("refresh")}${esc(t("retry"))}</button></div></div>`;
}

window.P1 = { api, toast, t, esc, ic, U, P: () => P, compressImage, clipboardImage, refresh: (f) => refresh(f), isMgr: () => isMgr(), fmt, ago, avatar, loadThumbs: (ty, id) => loadThumbs(ty, id) };

async function init() {
  P.route = parseRoute();
  try { await load(); }
  catch (e) { gate(e.code); if (e.code === "db_not_ready") setTimeout(() => location.reload(), 8000); return; }
  applyTheme();
  if (P.route.name === "feedback") { history.replaceState(null, "", "#/home"); P.route = parseRoute(); }
  renderAll();
  if (P.route.name === "task") { const tk = P.ix.tasks.get(P.route.id); if (tk) openTaskModal(tk); }
  pingPresence();
  setInterval(() => { if (!document.hidden) refresh(); }, 30000);
  setInterval(pingPresence, 10000);
  setInterval(tickFocus, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { lastInput = Date.now(); pingPresence(); refresh(); } });
  if (isAdmin()) api("GET", "feedback").then((r) => { P.fbNew = r.feedback.filter((f) => f.status === "new").length; if (P.fbNew && P.route.name === "admin") renderAll(true); }).catch(() => {});
}
/* ===== P-One v1.2.0 additions (task side panel, subtasks, burn-up) ===== */
/* Appended inside the main IIFE: rebinding function declarations below overrides v1.1 behaviour. */
(function addI18n() {
  const D = {
    steps: ["Subtasks", "Subtask", "하위 작업"],
    stepsHint: ["Break the task into small activities, each with an optional deadline", "Pecah tugas jadi kegiatan kecil, masing-masing boleh punya deadline", "작업을 작은 활동으로 나누고 각각 마감을 지정할 수 있습니다"],
    addStepPh: ["Add a subtask… (Enter)", "Tambah subtask… (Enter)", "하위 작업 추가… (Enter)"],
    noSteps: ["No subtasks yet.", "Belum ada subtask.", "하위 작업이 없습니다."],
    allStepsDone: ["All subtasks are done", "Semua subtask selesai", "모든 하위 작업 완료"],
    stepDone: ["Subtask done", "Subtask selesai", "하위 작업 완료"], stepReopened: ["Subtask reopened", "Subtask dibuka lagi", "하위 작업 재개"],
    stepUpdated: ["Subtask updated", "Subtask diperbarui", "하위 작업 수정"], stepDeleted: ["Subtask deleted", "Subtask dihapus", "하위 작업 삭제"],
    act_step_done: ["{who} finished subtask “{title}” in “{task}”", "{who} menyelesaikan subtask “{title}” di “{task}”", "{who}님이 “{task}”의 “{title}” 하위 작업을 완료했습니다"],
    n_assignedSub: ["Tasks, subtasks and projects you're added to", "Tugas, subtask dan proyek yang menambahkanmu", "배정된 작업·하위 작업·프로젝트"],
    filterPh: ["Filter by title, project, person or subtask", "Filter judul, proyek, orang atau subtask", "제목, 프로젝트, 담당자, 하위 작업으로 필터"],
    importHint_tasks: ["Upload the edited template, or copy rows from Excel and paste below. Columns: Project · Title · PIC · Priority · Status · Due · Estimate · Description · Subtasks (; separated, @date optional).", "Upload template yang sudah diedit, atau copy baris dari Excel lalu paste. Kolom: Proyek · Judul · PIC · Prioritas · Status · Tenggat · Estimasi · Deskripsi · Subtask (pisahkan dengan ;, @tanggal opsional).", "편집한 템플릿을 업로드하거나 엑셀 행을 붙여넣으세요. 열: 프로젝트 · 제목 · 담당자 · 우선순위 · 상태 · 마감 · 예상 · 설명 · 하위 작업(; 구분)"],
    subtasks: ["Subtasks", "Subtask", "하위 작업"], addSubtask: ["Add a subtask", "Tambah subtask", "하위 작업 추가"], noSubtasks: ["No subtasks yet", "Belum ada subtask", "하위 작업 없음"],
    allSubtasksDone: ["All subtasks are done", "Semua subtask selesai", "모든 하위 작업 완료"],
    pn_more: ["More details", "Detail lainnya", "상세 더보기"], pn_less: ["Hide details", "Sembunyikan detail", "상세 숨기기"],
    pn_markDone: ["Mark done", "Tandai selesai", "완료 처리"], pn_reopen: ["Reopen", "Buka lagi", "다시 열기"], pn_close: ["Close", "Tutup", "닫기"],
    pn_moveUp: ["Move up", "Naik", "위로"], pn_moveDown: ["Move down", "Turun", "아래로"], pn_details: ["Details", "Details", "상세"],
    burnUp: ["Burn-up", "Burn-up", "번업"],
    burnSub: ["Tasks done against the total, over the project's life", "Tugas selesai dibanding total, sepanjang umur proyek", "프로젝트 기간 동안 전체 대비 완료된 작업"],
    burnSubH: ["Estimated hours done against the total", "Jam estimasi selesai dibanding total", "전체 대비 완료된 예상 시간"],
    bu_tasks: ["Tasks", "Tugas", "작업"], bu_hours: ["Hours", "Jam", "시간"], bu_done: ["Done", "Selesai", "완료"], bu_total: ["Total", "Total", "전체"],
    bu_summary: ["{d} of {t} {u} done · {p}%", "{d} dari {t} {u} selesai · {p}%", "{t}{u} 중 {d}{u} 완료 · {p}%"],
    bu_unitTasks: ["tasks", "tugas", "개"], bu_unitHours: ["h", "jam", "시간"], bu_nTasks: ["{n} tasks", "{n} tugas", "작업 {n}개"], bu_nHours: ["{n} h", "{n} jam", "{n}시간"],
    bu_today: ["Today", "Hari ini", "오늘"], bu_empty: ["Add tasks to see the burn-up", "Tambah tugas untuk melihat burn-up", "작업을 추가하면 번업이 표시됩니다"],
  };
  const L = window.P1_I18N || (window.P1_I18N = { en: {}, id: {}, ko: {} });
  Object.keys(D).forEach((k) => { L.en[k] = D[k][0]; L.id[k] = D[k][1]; L.ko[k] = D[k][2]; });
})();

/* ---------- subtasks (data helpers) ---------- */
function reindexSteps() {
  P.ix.steps = new Map();
  P.d.tasks.forEach((tk) => P.ix.steps.set(tk.id, []));
  (P.d.steps || []).forEach((s) => { if (P.ix.steps.has(s.task_id)) P.ix.steps.get(s.task_id).push(s); });
}
const subSorted = (tid) => stepsOf(tid).slice().sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
function subById(id) { return (P.d.steps || []).find((s) => s.id === id); }

/* ---------- task side panel ---------- */
P.panel = null; P.pnComments = null; P.pnThumbs = null;
P.ui.subOpen = {}; P.ui.pnMore = false; P.ui.burnMode = "tasks";
const panelTask = () => (P.panel ? P.ix.tasks.get(P.panel.id) : null);

function openTaskPanel(tk) {
  if (layerOpen()) closeLayer();
  const same = P.panel && P.panel.id === tk.id;
  P.panel = { id: tk.id, hash: location.hash };
  if (!same) { P.pnComments = null; P.ui.subOpen = {}; P.ui.pnMore = false; }
  renderAll(true);
  if (!same) pnLoadComments(tk.id);
}
function closeTaskPanel() {
  if (!P.panel) return;
  P.panel = null;
  if (P.route.name === "task") { history.replaceState(null, "", "#/tasks"); P.route = parseRoute(); }
  renderAll(true);
}
const __openTaskModal = openTaskModal;
openTaskModal = function (tk, defaults) { if (tk) return openTaskPanel(tk); return __openTaskModal(tk, defaults); };

async function pnLoadComments(id) {
  try {
    const r = await api("GET", `tasks/${id}/comments`);
    P.pnComments = { id, list: r.comments || [] };
    pnPaintComments();
  } catch (e) { const b = $("#cmts"); if (b) b.innerHTML = `<div class="faint">${esc(e.message)}</div>`; }
}
function pnCommentsHtml() {
  const c = P.pnComments;
  if (!c || !P.panel || c.id !== P.panel.id) return `<div class="faint">…</div>`;
  if (!c.list.length) return `<div class="faint" style="font-size:12.5px;margin-bottom:10px">${esc(t("noComments"))}</div>`;
  return c.list.map((m) => { const u = U(m.user_id); return `<div class="cmt">${avatar(u, "s")}<div class="bd"><div class="who">${esc(u ? u.full_name : "?")}<span>${esc(ago(m.created_at))}</span></div>${esc(m.body)}</div></div>`; }).join("");
}
function pnPaintComments() { const b = $("#cmts"); if (b && P.panel) b.innerHTML = pnCommentsHtml(); }

async function pnLoadThumbs(tk) {
  const key = tk.id + ":" + detailCount("task", tk.id);
  const box = $(`[data-thumbs="task:${tk.id}"]`); if (!box) return;
  if (!detailCount("task", tk.id)) { box.innerHTML = `<div class="thumb-empty" data-act="openDetails" data-type="task" data-id="${tk.id}" data-title="${esc(tk.title)}">${ic("plus")}<span>${esc(t("detailsEmpty"))}</span></div>`; return; }
  if (P.pnThumbs && P.pnThumbs.key === key) { box.innerHTML = P.pnThumbs.html; return; }
  if (!window.P1Details) return;
  try {
    const r = await api("GET", `details/task/${tk.id}`);
    const html = r.slides.slice(0, 8).map((s, i) => `<div class="thumb" data-act="openDetails" data-type="task" data-id="${tk.id}" data-slide="${s.id}" data-title="${esc(tk.title)}" title="${esc(s.title || t("slideN", { n: i + 1 }))}">${window.P1Details.thumb(s.data, 128)}<span>${i + 1}</span></div>`).join("") + (r.slides.length > 8 ? `<div class="thumb more">+${r.slides.length - 8}</div>` : "");
    P.pnThumbs = { key, html };
    const b2 = $(`[data-thumbs="task:${tk.id}"]`); if (b2) b2.innerHTML = html;
  } catch (_) {}
}

function pnSubRow(s) {
  const late = !s.done && s.due_date && s.due_date < todayS();
  const open = !!P.ui.subOpen[s.id]; const who = U(s.assignee_id); const d = s.due_date ? dueInfo(s.due_date, s.done) : null;
  const tk = panelTask();
  return `<div class="pnsub ${s.done ? "done" : ""} ${late ? "late" : ""} ${open ? "open" : ""}" data-sub="${s.id}">
    <button class="chk ${s.done ? "on" : ""}" data-act="subToggle" data-id="${s.id}">${ic("check")}</button>
    <input type="text" class="sub-title" value="${esc(s.title)}" maxlength="300" data-change="subEdit" data-id="${s.id}" data-f="title">
    ${d ? `<span class="sub-due ${d.cls}" data-act="subExpand" data-id="${s.id}">${ic("calendar")}${esc(d.txt)}</span>` : ""}
    ${who ? `<span data-act="subExpand" data-id="${s.id}" style="cursor:pointer">${avatar(who, "s")}</span>` : ""}
    <button class="ibtn sub-x" data-act="subExpand" data-id="${s.id}" title="${esc(t("deadline"))}">${ic(open ? "chevU" : "chevD")}</button>
  </div>
  ${open ? `<div class="sub-ex">
    <label><span>${esc(t("deadline"))}</span><input type="date" value="${esc(s.due_date || "")}" data-change="subEdit" data-id="${s.id}" data-f="due_date"></label>
    <label><span>${esc(t("assignee"))}</span><select data-change="subEdit" data-id="${s.id}" data-f="assignee_id">${assigneeOpts(tk ? tk.project_id : 0, s.assignee_id, t("noPic"))}</select></label>
    <div class="sub-ex-b"><button class="ibtn" data-act="subMove" data-id="${s.id}" data-d="-1" title="${esc(t("pn_moveUp"))}">${ic("chevU")}</button><button class="ibtn" data-act="subMove" data-id="${s.id}" data-d="1" title="${esc(t("pn_moveDown"))}">${ic("chevD")}</button><button class="ibtn" data-act="subDel" data-id="${s.id}" title="${esc(t("delete"))}">${ic("trash")}</button></div>
  </div>` : ""}`;
}

function renderTaskPanel() {
  const shell = $("#shell"); const el = $("#tpanel"); if (!shell || !el) return;
  const tk = panelTask();
  if (!tk || !PJ(tk.project_id)) { P.panel = null; shell.classList.remove("has-panel"); el.innerHTML = ""; return; }
  const keep = el.scrollTop; const cm = $("#cmtBody"); const draft = cm ? cm.value : ""; const hadFocus = document.activeElement && document.activeElement.id === "cmtBody";
  const p = PJ(tk.project_id); const sup = P.ix.supp.get(tk.id) || []; const subs = subSorted(tk.id);
  const done = subs.filter((s) => s.done).length; const canDel = isMgr() || tk.created_by === P.me.id || (p && p.lead_id === P.me.id);
  const mem = projMembers(tk.project_id).map(U).filter((u) => u && u.active);
  const isDone = tk.status === "done";
  const more = P.ui.pnMore;
  el.innerHTML = `
    <div class="pn-top"><div class="row gap-s wrap" style="min-width:0">${projChip(p)}${prioBadge(tk.priority)}</div><button class="closebtn" data-act="panelClose" title="${esc(t("pn_close"))}">${ic("x")}</button></div>
    <input type="text" class="pn-title" value="${esc(tk.title)}" maxlength="300" data-change="pnField" data-f="title">
    <div class="pn-status">${TASK_STATUS.map((s) => `<button class="${tk.status === s ? "on" : ""}" data-act="pnStatus" data-v="${s}" style="--c:${STATUS_C[s]}"><i></i>${esc(tStatus(s))}</button>`).join("")}</div>
    <div class="pn-grid">
      <label class="pn-k"><span>${esc(t("assignee"))}</span><div class="row gap-s">${avatar(U(tk.assignee_id), "s")}<select data-change="pnField" data-f="assignee_id">${assigneeOpts(tk.project_id, tk.assignee_id)}</select></div></label>
      <label class="pn-k"><span>${esc(t("due"))}</span><input type="date" value="${esc(tk.due_date || "")}" data-change="pnField" data-f="due_date"></label>
      <label class="pn-k"><span>${esc(t("priority"))}</span><select data-change="pnField" data-f="priority">${PRIOS.map((x) => `<option value="${x}" ${tk.priority === x ? "selected" : ""}>${esc(tPrio(x))}</option>`).join("")}</select></label>
      <label class="pn-k"><span>${esc(t("estimateH"))}</span><input type="number" min="0" max="999" step="0.5" value="${tk.estimate}" data-change="pnField" data-f="estimate"></label>
      <div class="pn-k full"><span>${esc(t("project"))}</span><a href="#/projects/${p.id}" data-act="goProject" data-id="${p.id}" class="ell" style="display:block;font-weight:700">${esc(p.name)}</a></div>
    </div>
    <button class="link pn-morebtn" data-act="pnMore">${ic(more ? "chevU" : "chevD")}${esc(more ? t("pn_less") : t("pn_more"))}</button>
    ${more ? `<div class="pn-more">
      <label class="f"><span>${esc(t("linkRef"))}</span><input type="text" value="${esc(tk.link)}" placeholder="https://..." data-change="pnField" data-f="link"></label>
      ${tk.link && /^https?:\/\//i.test(tk.link) ? `<a href="${esc(tk.link)}" target="_blank" rel="noopener" class="row gap-s" style="margin:-4px 0 8px 2px;font-size:12.5px">${ic("link")}${esc(tk.link)}</a>` : ""}
      <label class="f"><span>${esc(t("description"))}</span><textarea placeholder="${esc(t("descPh"))}" data-change="pnField" data-f="description">${esc(tk.description)}</textarea></label>
      <div class="f"><span class="flabel">${esc(t("supporters"))}</span><div data-change="pnSupp">${multiSel("pnsupp", mem.filter((u) => u.id !== tk.assignee_id), sup)}</div></div>
    </div>` : ""}
    <div class="pn-sec"><div class="row"><h4>${esc(t("subtasks"))}</h4><span class="faint" style="font-size:12px">${subs.length ? done + "/" + subs.length : ""}</span></div>
      ${subs.length ? `<div style="margin:8px 0 6px">${bar(pct(done, subs.length), done === subs.length ? "var(--green)" : "var(--acc2)")}</div>` : ""}
      <div class="sub-list">${subs.length ? subs.map(pnSubRow).join("") : `<div class="faint" style="font-size:12.5px;padding:4px 2px">${esc(t("noSubtasks"))}</div>`}</div>
      ${subs.length && done === subs.length && !isDone ? `<div class="step-suggest">${ic("sparkle")}<span>${esc(t("allSubtasksDone"))}</span><button class="btn sm primary right" data-act="pnStatus" data-v="done">${esc(t("pn_markDone"))}</button></div>` : ""}
      <div class="sub-add"><input type="text" id="pnSubNew" placeholder="${esc(t("addSubtask"))}" maxlength="300"><button class="btn sm" data-act="subAdd">${esc(t("add"))}</button></div>
    </div>
    <div class="pn-sec"><div class="row"><h4>${esc(t("pn_details"))}</h4><span class="faint" style="font-size:12px">${esc(t("detailsSub", { n: detailCount("task", tk.id) }))}</span>
      <button class="btn sm right" data-act="openDetails" data-type="task" data-id="${tk.id}" data-title="${esc(tk.title)}">${ic("slides")}${esc(detailCount("task", tk.id) ? t("openDetails") : t("addSlides"))}</button></div>
      <div class="thumbs sm" data-thumbs="task:${tk.id}" style="margin-top:10px"></div></div>
    <div class="pn-sec"><h4>${esc(t("comments"))}</h4><div id="cmts" style="margin-top:10px">${pnCommentsHtml()}</div>
      <div class="row" style="align-items:flex-end"><textarea id="cmtBody" style="min-height:42px" placeholder="${esc(t("writeComment"))}"></textarea><button class="btn primary sm" data-act="addComment" data-id="${tk.id}">${esc(t("send"))}</button></div></div>
    <div class="pn-foot"><button class="btn" data-act="focusTask" data-id="${tk.id}">${ic("play")}${esc(t("focusOnThis"))}</button>
      <button class="btn primary" data-act="pnStatus" data-v="${isDone ? "todo" : "done"}">${ic("check")}${esc(isDone ? t("pn_reopen") : t("pn_markDone"))}</button>
      ${canDel ? `<button class="ibtn right" data-act="deleteTask" data-id="${tk.id}" title="${esc(t("delete"))}">${ic("trash")}</button>` : ""}</div>
    <div class="metaline">${esc(t("createdBy", { n: U(tk.created_by) ? U(tk.created_by).full_name : "—", d: fmt(new Date(tk.created_at), { dateStyle: "medium" }) }))} · ${esc(t("updated", { d: ago(tk.updated_at) }))}</div>`;
  shell.classList.add("has-panel");
  const nc = $("#cmtBody"); if (nc && draft) { nc.value = draft; if (hadFocus) nc.focus(); }
  el.scrollTop = keep;
  pnLoadThumbs(tk);
}
function markOpenTask() { $$("[data-act=openTask]").forEach((el) => el.classList.toggle("is-open", !!P.panel && +el.dataset.id === P.panel.id)); }

const __renderAll = renderAll;
renderAll = function (noAnim) {
  if (P.panel && P.panel.hash !== location.hash) P.panel = null;
  __renderAll(noAnim);
  const shell = $("#shell");
  if (shell && !$("#tpanel")) { const a = document.createElement("aside"); a.id = "tpanel"; a.className = "tpanel glass"; shell.appendChild(a); }
  renderTaskPanel();
  markOpenTask();
};

/* ---------- panel actions ---------- */
Object.assign(ACT, {
  panelClose: () => closeTaskPanel(),
  pnStatus: (el) => { const tk = panelTask(); if (tk && tk.status !== el.dataset.v) updateTaskLocal(tk, { status: el.dataset.v }); },
  pnMore: () => { P.ui.pnMore = !P.ui.pnMore; renderTaskPanel(); },
  subExpand: (el) => { const id = +el.dataset.id; P.ui.subOpen[id] = !P.ui.subOpen[id]; renderTaskPanel(); },
  subAdd: async () => {
    const tk = panelTask(); const inp = $("#pnSubNew"); if (!tk || !inp) return;
    const title = inp.value.trim(); if (!title) { inp.focus(); return; }
    inp.value = "";
    try {
      const r = await api("POST", `tasks/${tk.id}/steps`, { title });
      P.d.steps.push(r.step); reindexSteps(); renderAll(true);
      const n = $("#pnSubNew"); if (n) n.focus(); refresh();
    } catch (e) { toast(e.message, "err"); }
  },
  subToggle: async (el) => {
    const s = subById(+el.dataset.id); if (!s) return;
    const prev = { done: s.done, done_at: s.done_at }; const nd = !s.done;
    s.done = nd; s.done_at = nd ? new Date().toISOString() : null; renderAll(true);
    try {
      await api("PATCH", "steps/" + s.id, { done: nd });
      pushUndo(nd ? t("stepDone") : t("stepReopened"), () => api("PATCH", "steps/" + s.id, { done: prev.done }), "steps");
      refresh();
    } catch (e) { Object.assign(s, prev); renderAll(true); toast(e.message, "err"); }
  },
  subDel: async (el) => {
    const s = subById(+el.dataset.id); if (!s) return; const tid = s.task_id;
    try {
      await api("DELETE", "steps/" + s.id);
      P.d.steps = P.d.steps.filter((x) => x.id !== s.id); reindexSteps(); renderAll(true);
      pushUndo(t("stepDeleted"), () => api("POST", `tasks/${tid}/steps`, { title: s.title, due_date: s.due_date, assignee_id: s.assignee_id, done: s.done, sort_order: s.sort_order }), "trash");
      refresh();
    } catch (e) { toast(e.message, "err"); }
  },
  subMove: async (el) => {
    const s = subById(+el.dataset.id); if (!s) return; const d = +el.dataset.d;
    const list = subSorted(s.task_id); const i = list.indexOf(s); const j = i + d; if (j < 0 || j >= list.length) return;
    const other = list[j]; const a = other.sort_order; let b = s.sort_order; if (b === a) b = a + d;
    const pa = s.sort_order, pb = other.sort_order; s.sort_order = a; other.sort_order = b; renderAll(true);
    try { await Promise.all([api("PATCH", "steps/" + s.id, { sort_order: a }), api("PATCH", "steps/" + other.id, { sort_order: b })]); refresh(); }
    catch (e) { s.sort_order = pa; other.sort_order = pb; renderAll(true); toast(e.message, "err"); }
  },
  addComment: async (el) => {
    const b = $("#cmtBody"); if (!b || !b.value.trim()) return; el.disabled = true;
    try { await act(api("POST", `tasks/${el.dataset.id}/comments`, { body: b.value })); b.value = ""; await pnLoadComments(+el.dataset.id); refresh(true); }
    finally { el.disabled = false; }
  },
  burnMode: (el) => { P.ui.burnMode = el.dataset.v; renderAll(true); },
});
Object.assign(CHANGE, {
  pnField: (el) => {
    const tk = panelTask(); if (!tk) return; const f = el.dataset.f; let v = el.value;
    if (f === "title") { v = v.trim(); if (!v) { el.value = tk.title; return; } if (v === tk.title) return; }
    else if (f === "assignee_id") v = v ? +v : null;
    else if (f === "due_date") v = v || null;
    else if (f === "estimate") v = Math.max(0, Math.min(999, +v || 0));
    if (String(tk[f] == null ? "" : tk[f]) === String(v == null ? "" : v)) return;
    return updateTaskLocal(tk, { [f]: v }, t("taskSaved"));
  },
  pnSupp: async (el) => {
    const tk = panelTask(); if (!tk) return;
    const ids = $$("input[type=checkbox]:checked", el).map((c) => +c.value);
    const prev = (P.ix.supp.get(tk.id) || []).slice();
    if (ids.slice().sort().join() === prev.slice().sort().join()) return;
    try {
      await api("PATCH", "tasks/" + tk.id, { supporters: ids });
      pushUndo(t("taskSaved"), () => api("PATCH", "tasks/" + tk.id, { supporters: prev }), "edit");
      await refresh(true);
    } catch (e) { toast(e.message, "err"); }
  },
  subEdit: (el) => {
    const s = subById(+el.dataset.id); if (!s) return; const f = el.dataset.f; let v = el.value;
    if (f === "title") { v = v.trim(); if (!v) { el.value = s.title; return; } }
    if (f === "assignee_id") v = v ? +v : null;
    if (f === "due_date") v = v || null;
    if (s[f] === v) return;
    const prev = s[f]; s[f] = v; renderAll(true);
    api("PATCH", "steps/" + s.id, { [f]: v })
      .then(() => { pushUndo(t("stepUpdated"), () => api("PATCH", "steps/" + s.id, { [f]: prev }), "steps"); refresh(); })
      .catch((e) => { s[f] = prev; renderAll(true); toast(e.message, "err"); });
  },
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && document.activeElement && document.activeElement.id === "pnSubNew") { e.preventDefault(); ACT.subAdd(); return; }
  if (e.key === "Enter" && document.activeElement && document.activeElement.classList.contains("sub-title")) { e.preventDefault(); document.activeElement.blur(); return; }
  if (e.key === "Escape" && P.panel && !$(".pop") && !layerOpen() && !(window.P1Details && window.P1Details.isOpen())) {
    const a = document.activeElement; if (a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && /^(text|search|number|date)$/.test(a.type)))) { a.blur(); return; }
    closeTaskPanel();
  }
});
document.addEventListener("focusout", () => setTimeout(() => { if (P.pendingRender && !layerOpen() && !isTyping() && !P.dragging) renderAll(true); }, 150));

/* ---------- burn-up (project page) ---------- */
function burnSeries(pid, mode) {
  const p = PJ(pid); const tasks = P.d.tasks.filter((tk) => tk.project_id === pid && !tk.safe);
  const w = (tk) => (mode === "hours" ? Number(tk.estimate) || 0 : 1);
  const today = sod(new Date());
  let start = p.start_date ? parseYmd(p.start_date) : null;
  tasks.forEach((tk) => { const c = sod(new Date(tk.created_at)); if (!start || c < start) start = c; });
  if (!start) start = sod(new Date(p.created_at));
  if (start > addDays(today, -6)) start = addDays(today, -6);
  if (dayDiff(today, start) > 365) start = addDays(today, -365);
  const n = dayDiff(today, start) + 1; const total = [], done = [], days = [];
  const cr = tasks.map((tk) => new Date(tk.created_at).getTime()); const dn = tasks.map((tk) => (tk.completed_at ? new Date(tk.completed_at).getTime() : null));
  for (let i = 0; i < n; i++) {
    const lim = addDays(start, i + 1).getTime(); let tt = 0, dd = 0;
    tasks.forEach((tk, k) => { if (cr[k] < lim) { tt += w(tk); if (dn[k] != null && dn[k] < lim) dd += w(tk); } });
    total.push(tt); done.push(dd); days.push(addDays(start, i));
  }
  return { total, done, days };
}
function niceMax(v) { const base = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1)))); const f = v / base; const m = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => f <= x) || 10; return m * base; }
function burnChart(s, color, unit) {
  const W = 640, H = 250, L = 46, R = 14, T = 16, B = 28; const n = s.done.length;
  const raw = Math.max(...s.total, 1); const max = niceMax(Math.max(raw, 4));
  const x = (i) => L + (n > 1 ? (i / (n - 1)) * (W - L - R) : 0); const y = (v) => T + (1 - v / max) * (H - T - B);
  const line = (a) => a.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const step = Math.max(1, Math.ceil(n / 7));
  const fmtV = (v) => (unit === "h" ? fmtH(v) : Math.round(v));
  return `<svg class="chart" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="bu1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    ${[0, 0.5, 1].map((f) => `<line class="gl" x1="${L}" x2="${W - R}" y1="${y(max * f)}" y2="${y(max * f)}"/><text x="${L - 8}" y="${y(max * f) + 4}" text-anchor="end">${fmtV(max * f)}${f === 1 ? " " + (unit === "h" ? "h" : t("bu_unitTasks")) : ""}</text>`).join("")}
    <path d="${line(s.done)} L${x(n - 1)},${H - B} L${x(0)},${H - B} Z" fill="url(#bu1)"/>
    <path d="${line(s.total)}" fill="none" stroke="var(--muted)" stroke-width="1.6" stroke-dasharray="5 4" stroke-linejoin="round"/>
    <path d="${line(s.done)}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="${x(n - 1)}" x2="${x(n - 1)}" y1="${T}" y2="${H - B}" stroke="var(--text)" stroke-opacity=".35" stroke-dasharray="3 3"/>
    <circle cx="${x(n - 1)}" cy="${y(s.done[n - 1])}" r="4" fill="${color}" stroke="var(--solid)" stroke-width="2"/>
    ${s.days.map((d, i) => ((i % step === 0 && n - 1 - i >= step / 2) || i === n - 1 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="${i === n - 1 ? "end" : "middle"}">${esc(i === n - 1 ? t("bu_today") : fmtDay(d))}</text>` : "")).join("")}</svg>`;
}
function burnCard(p) {
  const mode = P.ui.burnMode === "hours" ? "hours" : "tasks"; const s = burnSeries(p.id, mode); const n = s.done.length;
  const d = s.done[n - 1], tt = s.total[n - 1]; const unit = mode === "hours" ? "h" : "tasks";
  const toggle = `<div class="seg">${["tasks", "hours"].map((k) => `<button class="${mode === k ? "on" : ""}" data-act="burnMode" data-v="${k}">${esc(t("bu_" + k))}</button>`).join("")}</div>`;
  const body = tt > 0 ? `<div class="row" style="margin:6px 0 4px;font-size:12.5px;gap:16px"><span class="row gap-s"><i style="width:16px;height:3px;border-radius:3px;background:${pColor(p)};display:inline-block"></i>${esc(t("bu_done"))}</span><span class="row gap-s muted"><i style="width:16px;border-top:2px dashed var(--muted);display:inline-block"></i>${esc(t("bu_total"))}</span>
      <span class="right muted">${esc(t("bu_summary", { d: mode === "hours" ? fmtH(d) : d, t: mode === "hours" ? fmtH(tt) : tt, u: mode === "hours" ? t("bu_unitHours") : t("bu_unitTasks"), p: pct(d, tt) }))}</span></div>${burnChart(s, pColor(p), mode === "hours" ? "h" : "t")}` : empty("chart", t("bu_empty"));
  return `<div class="card"><div class="card-h"><div><h3>${esc(t("burnUp"))}</h3><div class="sub">${esc(t(mode === "hours" ? "burnSubH" : "burnSub"))}</div></div>${toggle}</div>${body}</div>`;
}
const __viewProject = viewProject;
viewProject = function (id) {
  const v = __viewProject(id); const p = PJ(id);
  if (!p || typeof v.body !== "string") return v;
  try {
    const marker = `<div class="card"><div class="card-h"><div><h3>${esc(t("tasks"))}</h3>`;
    const i = v.body.lastIndexOf(marker);
    if (i > 0 && v.body.endsWith("</div>")) {
      const tcard = v.body.slice(i, v.body.length - 6);
      v.body = v.body.slice(0, i) + `<div class="grid">${burnCard(p)}${tcard}</div></div>`;
    } else v.body += `<div style="margin-top:18px">${burnCard(p)}</div>`;
  } catch (e) { console.error(e); }
  return v;
};

/* ===== P-One v1.3.0 additions (team picker, slide preview, resizable panel, team insights, safe mode, archive, task qty) ===== */
(function addI18n13() {
  const D = {
    safe: ["Safe", "Safe", "세이프"],
    safeHint: ["Draft: only creator, PIC, supporters & Admin can see it. Not counted.", "Draft: hanya pembuat, PIC, supporter & Admin yang bisa lihat. Tidak dihitung.", "초안: 작성자·담당자·지원자·관리자만 볼 수 있으며 집계되지 않습니다."],
    safeLocked: ["Safe — hidden from leaders, not counted", "Safe — tidak terlihat leader, tidak dihitung", "세이프 — 리더에게 숨김, 집계 제외"],
    safeOnly: ["Safe only", "Hanya Safe", "세이프만"],
    safeBanner: ["You have {n} Safe task(s) not published yet — leaders can't see them and they are not counted.", "Kamu punya {n} task Safe yang belum dipublish — leader tidak bisa lihat dan tidak dihitung.", "게시되지 않은 세이프 작업 {n}개 — 리더에게 보이지 않고 집계되지 않습니다."],
    review: ["Review", "Tinjau", "검토"],
    safeOnMsg: ["Safe mode on", "Safe mode aktif", "세이프 모드 켜짐"], publishedMsg: ["Published — visible to leaders", "Dipublish — terlihat oleh leader", "게시됨 — 리더에게 표시"],
    readOnly: ["Read only — you can see this Safe task through a subtask", "Hanya baca — kamu melihat task Safe ini lewat subtask", "읽기 전용 — 하위 작업으로 이 세이프 작업을 볼 수 있습니다"],
    archive: ["Archive", "Arsipkan", "보관"], unarchive: ["Unarchive", "Keluarkan dari arsip", "보관 해제"],
    archivedLbl: ["Archived", "Diarsipkan", "보관됨"], archivedOn: ["Archived {d}", "Diarsipkan {d}", "{d} 보관"],
    archiveAllDone: ["Archive all done ({n})", "Arsipkan semua yang selesai ({n})", "완료 모두 보관 ({n})"],
    confirmArchive: ["Archive {n} done task(s) in this view?", "Arsipkan {n} task selesai di tampilan ini?", "현재 보기의 완료 작업 {n}개를 보관할까요?"],
    nArchived: ["{n} task(s) archived", "{n} task diarsipkan", "작업 {n}개 보관됨"], nUnarchived: ["{n} task(s) restored", "{n} task dikembalikan", "작업 {n}개 복원됨"],
    viewActive: ["Active", "Aktif", "진행"], viewArchived: ["Archived", "Arsip", "보관함"],
    noArchived: ["No archived tasks", "Tidak ada task yang diarsipkan", "보관된 작업 없음"],
    autoArchiveNote: ["Done tasks are archived automatically 2 days after completion", "Task selesai otomatis diarsipkan 2 hari setelah Done", "완료 작업은 2일 후 자동 보관됩니다"],
    archivedN: ["Archived ({n})", "Arsip ({n})", "보관 ({n})"],
    taskQty: ["Open tasks", "Task aktif", "진행 작업"], avgTasks: ["Avg tasks / person", "Rata-rata task / orang", "인당 평균 작업"],
    workloadQtySub: ["Open tasks per person (done & Safe excluded)", "Task aktif per orang (Done & Safe tidak dihitung)", "인당 진행 작업 (완료·세이프 제외)"],
    workloadTeamSub: ["Open tasks per team", "Task aktif per tim", "팀별 진행 작업"],
    byPerson: ["Per person", "Per orang", "개인별"], byTeam: ["Per team", "Per tim", "팀별"],
    insFilter: ["Teams & people", "Tim & orang", "팀·사람"], clearFilter: ["Clear", "Hapus filter", "초기화"],
    teamsLbl: ["Teams", "Tim", "팀"], nPeopleSel: ["{n} selected", "{n} dipilih", "{n}개 선택"],
    quickAdd: ["Quick add:", "Pilih cepat:", "빠른 선택:"], nMembers: ["{n} people", "{n} orang", "{n}명"],
    formerMember: ["former member", "mantan anggota", "전 구성원"],
    deleteMember: ["Delete member", "Hapus anggota", "구성원 삭제"],
    confirmDeleteMember: ["Delete {n}? They can no longer sign in. Their tasks keep the name. You can restore later.", "Hapus {n}? Dia tidak bisa login lagi. Nama tetap tampil di task lama. Bisa di-restore.", "{n}님을 삭제할까요? 로그인할 수 없게 되며 나중에 복원할 수 있습니다."],
    memberDeleted: ["Member deleted", "Anggota dihapus", "구성원 삭제됨"], memberRestored: ["Member restored", "Anggota dikembalikan", "구성원 복원됨"],
    deletedMembers: ["Deleted members ({n})", "Anggota terhapus ({n})", "삭제된 구성원 ({n})"], deletedOn: ["Deleted {d}", "Dihapus {d}", "{d} 삭제"],
    editSlide: ["Edit", "Edit", "편집"], slidePreview: ["Preview", "Preview", "미리보기"],
    slideDeletedOut: ["Slide deleted", "Slide dihapus", "슬라이드 삭제됨"], copyLink: ["Copy link", "Salin link", "링크 복사"],
    linkCopied: ["Link copied", "Link disalin", "링크 복사됨"], noSlides: ["No slides yet", "Belum ada slide", "슬라이드 없음"],
    exportPptx: ["Export .pptx", "Export .pptx", ".pptx 내보내기"],
    resizeHint: ["Drag to resize · double-click to reset", "Tarik untuk ubah ukuran · klik dua kali untuk reset", "드래그로 크기 조절 · 더블클릭 초기화"],
    act_task_published: ["{who} published “{title}”", "{who} mempublish “{title}”", "{who}님이 “{title}”을(를) 게시했습니다"],
    act_tasks_archived: ["{who} archived {n} task(s)", "{who} mengarsipkan {n} task", "{who}님이 작업 {n}개를 보관했습니다"],
    act_tasks_unarchived: ["{who} restored {n} archived task(s)", "{who} mengembalikan {n} task dari arsip", "{who}님이 보관 작업 {n}개를 복원했습니다"],
    err_read_only: ["You can view this but not change it", "Kamu hanya bisa melihat, tidak bisa mengubah", "보기만 가능합니다"],
    err_cannot_toggle_safe: ["Only the creator, PIC or Admin can change Safe", "Hanya pembuat, PIC atau Admin yang bisa ubah Safe", "작성자·담당자·관리자만 세이프를 변경할 수 있습니다"],
    err_cannot_delete_self: ["You can't delete yourself", "Tidak bisa menghapus diri sendiri", "자신은 삭제할 수 없습니다"],
    err_cannot_delete_boot_admin: ["The main admin can't be deleted", "Admin utama tidak bisa dihapus", "기본 관리자는 삭제할 수 없습니다"],
    importHint_members: ["Upload the edited template, or copy rows from Excel and paste below. Columns: Name · SSO user · Group · Role · Position · Active (Y/N). Old files with a Capacity column still work (it is ignored).", "Upload template yang sudah diedit, atau copy baris dari Excel lalu paste. Kolom: Nama · SSO · Grup · Role · Posisi · Aktif (Y/N). File lama dengan kolom Capacity tetap bisa (kolom itu diabaikan).", "편집한 템플릿을 업로드하거나 엑셀 행을 붙여넣으세요. 열: 이름 · SSO · 그룹 · 역할 · 직책 · 활성(Y/N). Capacity 열이 있는 이전 파일도 가능합니다(무시됨)."],
    importHint_tasks: ["Upload the edited template, or copy rows from Excel and paste below. Columns: Project · Title · PIC · Priority · Status · Due · Estimate · Description · Subtasks (; separated, @date optional) · Safe (Y/N, empty = Y).", "Upload template yang sudah diedit, atau copy baris dari Excel lalu paste. Kolom: Proyek · Judul · PIC · Prioritas · Status · Tenggat · Estimasi · Deskripsi · Subtask · Safe (Y/N, kosong = Y).", "편집한 템플릿을 업로드하거나 엑셀 행을 붙여넣으세요. 열: 프로젝트 · 제목 · 담당자 · 우선순위 · 상태 · 마감 · 예상 · 설명 · 하위 작업 · 세이프(Y/N, 빈칸=Y)"],
    dz_shapes: ["Shapes", "Bentuk", "도형"], dz_recent: ["Recently used", "Terakhir dipakai", "최근 사용"], dz_basic: ["Basic shapes", "Bentuk dasar", "기본 도형"],
    dz_arrowsG: ["Block arrows", "Panah blok", "블록 화살표"], dz_lines: ["Lines", "Garis", "선"], dz_textbox: ["Text box", "Kotak teks", "텍스트 상자"],
    dz_select: ["Select", "Pilih", "선택"], dz_drawHint: ["Click and drag on the slide to draw · Esc to cancel", "Klik lalu drag di slide untuk menggambar · Esc untuk batal", "슬라이드에서 클릭·드래그하여 그리기 · Esc 취소"],
    dz_rotation: ["Rotation", "Rotasi", "회전"], dz_arrowStart: ["Start arrow", "Panah awal", "시작 화살표"],
  };
  const L = window.P1_I18N || (window.P1_I18N = { en: {}, id: {}, ko: {} });
  Object.keys(D).forEach((k) => { L.en[k] = D[k][0]; L.id[k] = D[k][1]; L.ko[k] = D[k][2]; });
})();
ICONS.lock = "M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4";
ICONS.archive = "M3 4h18v4H3z M5 8v12h14V8 M10 12h4";
ICONS.filter = "M3 4h18l-7 9v6l-4 2v-8z";
IMPORT_COLS.members = ["full_name", "sso", "grp", "role", "position", "active"];
IMPORT_COLS.tasks = ["project", "title", "pic", "priority", "status", "due", "estimate", "description", "steps", "safe"];
P.ui.taskArch = "active"; P.ui.insSel = []; P.ui.insBy = "person"; P.slideCache = {};
/* ---------- helpers ---------- */
function countTasks() { return P.d.tasks.filter((tk) => { const p = PJ(tk.project_id); return p && !p.archived && !tk.safe; }); }
function archivedList() { return P.d.tasks.filter((tk) => { const p = PJ(tk.project_id); return p && !p.archived && tk.archived_at; }); }
function canToggleSafe(tk) { return isAdmin() || tk.created_by === P.me.id || tk.assignee_id === P.me.id; }
function canEditTaskC(tk) {
  const p = PJ(tk.project_id); const sup = (P.ix.supp.get(tk.id) || []).includes(P.me.id);
  const own = tk.created_by === P.me.id || tk.assignee_id === P.me.id;
  return isAdmin() || own || sup || (!tk.safe && (isMgr() || (p && p.lead_id === P.me.id)));
}
function canEditOwner(type, id) {
  if (type === "task") { const tk = P.ix.tasks.get(id); return !!tk && canEditTaskC(tk); }
  const p = PJ(id); return !!p && (isMgr() || p.lead_id === P.me.id || isMember(id));
}
const lockIc = (tk) => (tk && tk.safe ? `<span class="safe-ic" title="${esc(t("safeLocked"))}">${ic("lock")}</span>` : "");
const openQty = (uid) => openTasks(uid).length;
function teamMaxQty() { return Math.max(1, ...activeUsers().map((u) => openQty(u.id))); }
/* ---------- task rows with Safe lock ---------- */
function taskLine(tk) {
  const p = PJ(tk.project_id); const d = dueInfo(tk.due_date, tk.status === "done"); const si = stepInfo(tk.id);
  return `<div class="trow ${tk.status === "done" ? "done" : ""}" data-act="openTask" data-id="${tk.id}">
    <button class="chk ${tk.status === "done" ? "on" : ""}" data-act="toggleDone" data-id="${tk.id}">${ic("check")}</button>
    <div class="grow"><div class="tt ell">${lockIc(tk)}${esc(tk.title)}</div><div class="meta">${projChip(p)}<span class="${d.cls}">${esc(d.txt)}</span>${si ? `<span class="${si.late ? "due-over" : ""}">${ic("steps")} ${si.done}/${si.total}</span>` : ""}</div></div>
    ${tk.priority === "urgent" || tk.priority === "high" ? prioBadge(tk.priority) : ""}</div>`;
}
function boardCard(tk) {
  const p = PJ(tk.project_id); const d = dueInfo(tk.due_date, tk.status === "done"); const cc = P.ix.comments.get(tk.id) || 0; const dc = detailCount("task", tk.id);
  return `<div class="bcard ${tk.status === "done" ? "is-done" : ""} ${tk.safe ? "is-safe" : ""}" data-drag="${tk.id}" data-act="openTask" data-id="${tk.id}">
    <div class="row" style="gap:6px">${projChip(p)}<span class="right"></span>${lockIc(tk)}${tk.priority === "urgent" || tk.priority === "high" ? prioBadge(tk.priority) : ""}<span class="grip" title="${esc(t("dragToMove"))}">${ic("grip")}</span></div>
    <div class="tt">${tk.status === "done" ? `<span class="donechk">${ic("check")}</span>` : ""}${esc(tk.title)}</div>
    ${stepBar(tk, p)}
    <div class="row meta2"><span class="${d.cls}">${d.txt ? ic("calendar") + esc(d.txt) : ""}</span>${cc ? `<span>${ic("message")}${cc}</span>` : ""}${dc ? `<span>${ic("slides")}${dc}</span>` : ""}<span class="right">${avatar(U(tk.assignee_id), "s")}</span></div></div>`;
}
function taskRowFull(tk) {
  const d = dueInfo(tk.due_date, tk.status === "done"); const sup = P.ix.supp.get(tk.id) || []; const si = stepInfo(tk.id); const p = PJ(tk.project_id);
  return `<div class="trow cols ${tk.status === "done" ? "done" : ""}" data-drag="${tk.id}" data-drag-mode="handle" data-act="openTask" data-id="${tk.id}">
    <div class="row" style="min-width:0"><span class="grip" title="${esc(t("dragToMove"))}">${ic("grip")}</span><button class="chk ${tk.status === "done" ? "on" : ""}" data-act="toggleDone" data-id="${tk.id}">${ic("check")}</button>${lockIc(tk)}<span class="tt ell">${esc(tk.title)}</span>
      ${si ? `<span class="stepmini ${si.late ? "late" : ""}">${si.done}/${si.total}</span>` : ""}</div>
    <div class="hide-s" style="min-width:0">${projChip(p)}</div>
    <div class="hide-s ${d.cls}" style="font-size:12.5px">${d.txt ? `<span class="dcal">${ic("calendar")}</span>` + esc(d.txt) : "—"}</div>
    <div>${prioBadge(tk.priority)}</div>
    <div class="row" style="justify-content:flex-end">${sup.length ? stack([tk.assignee_id, ...sup].filter(Boolean), 2) : avatar(U(tk.assignee_id), "s")}</div></div>`;
}
/* ---------- (1) people picker with team / all ---------- */
function multiSel(name, users, selected, ph) {
  const grps = GROUPS.filter((g) => users.some((u) => u.grp === g));
  const chips = users.length > 1 ? `<div class="ms-g"><span class="faint">${esc(t("quickAdd"))}</span><button type="button" class="chip" data-act="msGroup" data-g="*">${esc(t("all"))} · ${users.length}</button>${grps.map((g) => `<button type="button" class="chip" data-act="msGroup" data-g="${g}">${esc(t("grp_" + g))} · ${users.filter((u) => u.grp === g).length}</button>`).join("")}</div>` : "";
  return `<div class="ms" data-name="${name}">${chips}<input type="search" placeholder="${esc(ph || t("searchPeople"))}" data-input="msFilter"><div class="ml">${users.map((u) => `<label data-n="${esc(u.full_name.toLowerCase())}" data-g="${esc(u.grp)}"><input type="checkbox" value="${u.id}" ${selected.includes(u.id) ? "checked" : ""}>${avatar(u, "s")}<span class="ell">${esc(u.full_name)}</span><span class="faint right" style="font-size:11px">${esc(t("grp_" + u.grp))}</span></label>`).join("") || `<div class="faint" style="padding:6px">${esc(t("noPeople"))}</div>`}</div></div>`;
}
function assigneeOpts(pid, sel, emptyLabel) {
  const mem = projMembers(pid).map(U).filter((u) => u && (u.active || u.id === sel));
  return `<option value="">${esc(emptyLabel || t("unassigned"))}</option>` + mem.map((u) => `<option value="${u.id}" ${u.id === sel ? "selected" : ""}>${esc(u.full_name)}${!u.active && u.deleted_at ? " · " + esc(t("formerMember")) : ""}</option>`).join("");
}
/* ---------- new task modal (Safe ON by default) ---------- */
function openTaskModal(tk, defaults) {
  if (tk) return openTaskPanel(tk);
  defaults = defaults || {};
  const live = liveProjects();
  const myProjects = live.filter((p) => isMember(p.id) || isMgr());
  if (!myProjects.length) { toast(t("joinOrCreateFirst"), "err"); go("#/projects"); return; }
  const pid = defaults.project || (P.ui.tf.project && isMember(+P.ui.tf.project) ? +P.ui.tf.project : myProjects[0].id);
  const v = { title: "", description: "", assignee_id: P.me.id, priority: "medium", status: defaults.status || "todo", due_date: todayS(), estimate: 2, link: "" };
  P.taskModal = { id: null, pid, newSteps: [] };
  const body = `<div class="form">
    <label class="f full"><span>${esc(t("title"))}</span><input type="text" name="title" value="" placeholder="${esc(t("whatNeedsDoing"))}" autofocus maxlength="300"></label>
    <label class="f"><span>${esc(t("project"))}</span><select name="project_id" data-change="taskProject">${myProjects.map((x) => `<option value="${x.id}" ${x.id === pid ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
    <label class="f"><span>${esc(t("assignee"))}</span><select name="assignee_id" id="tAssignee">${assigneeOpts(pid, v.assignee_id)}</select></label>
    <label class="f"><span>${esc(t("priority"))}</span><select name="priority">${PRIOS.map((x) => `<option value="${x}" ${v.priority === x ? "selected" : ""}>${esc(tPrio(x))}</option>`).join("")}</select></label>
    <label class="f"><span>${esc(t("due"))}</span><input type="date" name="due_date" value="${esc(v.due_date)}"></label>
    <label class="f"><span>${esc(t("status"))}</span><select name="status">${TASK_STATUS.map((x) => `<option value="${x}" ${v.status === x ? "selected" : ""}>${esc(tStatus(x))}</option>`).join("")}</select></label>
    <label class="f"><span>${esc(t("estimateH"))}</span><input type="number" name="estimate" min="0" max="999" step="0.5" value="${v.estimate}"></label>
    <div class="f full pn-safe on" id="tSafeBox"><span class="safe-ic">${ic("lock")}</span><div class="grow"><b>${esc(t("safe"))}</b><div class="t2">${esc(t("safeHint"))}</div></div><label class="switch"><input type="checkbox" id="tSafe" checked onchange="this.closest('.pn-safe').classList.toggle('on', this.checked)"><i></i></label></div>
    <div class="f full"><span class="flabel">${esc(t("supporters"))}</span><div id="tSupp">${multiSel("supporters", projMembers(pid).map(U).filter((u) => u && u.active), [])}</div></div>
    <label class="f full"><span>${esc(t("linkRef"))}</span><input type="text" name="link" value="" placeholder="https://..."></label>
    <label class="f full"><span>${esc(t("description"))}</span><textarea name="description" placeholder="${esc(t("descPh"))}"></textarea></label></div>
    <div class="steps-box"><div class="row"><b>${ic("steps")} ${esc(t("steps"))}</b><span class="faint" id="stepsCount" style="font-size:12px"></span><span class="right faint" style="font-size:11.5px">${esc(t("stepsHint"))}</span></div>
      <div id="stepsBar"></div><div id="stepsList" class="steps-list"></div>
      <div class="step-add"><input type="text" id="stepNew" placeholder="${esc(t("addStepPh"))}" maxlength="300"><input type="date" id="stepNewDue"><select id="stepNewWho">${assigneeOpts(pid, null, t("noPic"))}</select><button class="btn sm" data-act="stepAdd">${ic("plus")}${esc(t("add"))}</button></div></div>`;
  openModal(t("newTask"), body, {
    wide: true, submit: t("add"),
    onSubmit: async () => {
      const d = formData();
      if (!d.title.trim()) { toast(t("err_title_required"), "err"); return; }
      const sf = $("#tSafe");
      const payload = { title: d.title, assignee_id: d.assignee_id ? +d.assignee_id : null, priority: d.priority, due_date: d.due_date || null, status: d.status, estimate: +d.estimate || 0, link: d.link, description: d.description, supporters: d.supporters || [], project_id: +d.project_id, steps: P.taskModal.newSteps, safe: sf ? sf.checked : true };
      const r = await act(api("POST", "tasks", payload));
      pushUndo(t("taskAdded"), () => api("DELETE", "tasks/" + r.task.id), "plus");
      closeLayer(); await refresh(true);
    },
  });
  renderSteps();
}
/* ---------- (11) tasks view: active / archived, archive all done, safe filter ---------- */
function filteredTasks(src) {
  const f = P.ui.tf; const q = f.q.trim().toLowerCase();
  return (src || liveTasks()).filter((tk) => {
    if (f.project && String(tk.project_id) !== String(f.project)) return false;
    if (f.mine && tk.assignee_id !== P.me.id && !(P.ix.supp.get(tk.id) || []).includes(P.me.id) && !stepsOf(tk.id).some((s) => s.assignee_id === P.me.id)) return false;
    if (f.prio && tk.priority !== f.prio) return false;
    if (f.safe && !tk.safe) return false;
    if (q) {
      const p = PJ(tk.project_id); const u = U(tk.assignee_id);
      const hay = [tk.title, p && p.name, u && u.full_name, tk.description, ...stepsOf(tk.id).map((s) => s.title)].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
function viewTasks() {
  const all = liveTasks(); const cnt = countTasks(); const today = todayS(); const ws = weekStart(new Date()); const we = ymd(addDays(ws, 6));
  const open = cnt.filter((tk) => tk.status !== "done" && !tk.archived_at);
  const arch = P.ui.taskArch === "archived";
  const list = arch ? filteredTasks(archivedList()) : filteredTasks();
  const f = P.ui.tf;
  const filters = `<div class="card" style="padding:10px;margin-bottom:18px"><div class="row wrap gap-s">
    <select style="width:auto;min-width:170px" data-change="tfProject"><option value="">${esc(t("allProjects"))}</option>${liveProjects().map((p) => `<option value="${p.id}" ${String(f.project) === String(p.id) ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
    <button class="btn ${f.mine ? "primary" : ""}" data-act="tfMine">${avatar(P.me, "s")}${esc(t("mineOnly"))}</button>
    <button class="btn ${f.safe ? "primary" : ""}" data-act="tfSafe">${ic("lock")}${esc(t("safeOnly"))}</button>
    <select style="width:auto;min-width:140px" data-change="tfPrio"><option value="">${esc(t("anyPriority"))}</option>${PRIOS.map((p) => `<option value="${p}" ${f.prio === p ? "selected" : ""}>${esc(tPrio(p))}</option>`).join("")}</select>
    <div class="grow" style="min-width:200px"><input type="search" id="tfq" placeholder="${esc(t("filterPh"))}" value="${esc(f.q)}" data-input="tfQ"></div></div></div>`;
  let body;
  if (arch) {
    const rows = list.slice().sort((a, b) => tsOf(b.archived_at) - tsOf(a.archived_at));
    body = `<div class="card"><div class="card-h"><div><h3>${esc(t("viewArchived"))}</h3><div class="sub">${esc(t("autoArchiveNote"))}</div></div></div>
      <div class="tl">${rows.length ? rows.map((tk) => { const p = PJ(tk.project_id); return `<div class="trow arch-row" data-act="openTask" data-id="${tk.id}">${ic("archive")}<div class="grow" style="min-width:0"><div class="tt ell">${lockIc(tk)}${esc(tk.title)}</div><div class="meta">${projChip(p)}<span>${esc(t("archivedOn", { d: ago(tk.archived_at) }))}</span></div></div>${avatar(U(tk.assignee_id), "s")}<button class="btn sm" data-act="unarchiveTask" data-id="${tk.id}">${ic("undo")}${esc(t("unarchive"))}</button></div>`; }).join("") : empty("archive", t("noArchived"))}</div></div>`;
  } else if (P.ui.taskView === "board") {
    body = `<div class="board">${TASK_STATUS.map((s) => {
      const items = list.filter((tk) => tk.status === s).sort(bySort);
      return `<div class="bcol" data-drop="${s}"><h4><span class="st" style="--c:${STATUS_C[s]}">${esc(tStatus(s))}</span><span class="faint">${items.length}</span>
        <button class="ibtn right" style="width:26px;height:26px" data-act="newTask" data-status="${s}">${ic("plus")}</button></h4>
        ${items.map(boardCard).join("")}</div>`;
    }).join("")}</div>`;
  } else {
    const sk = P.ui.taskSort;
    const sorter = sk === "priority" ? (a, b) => PRIO_W[a.priority] - PRIO_W[b.priority] || sortDue(a, b) : sk === "manual" ? bySort : sortDue;
    body = `<div class="card"><div class="card-h"><div><h3>${esc(t("allTasks"))}</h3><div class="sub">${esc(t("nOnBoard", { n: list.length }))} · ${esc(t("dragHint"))}</div></div>
      <div class="seg">${["due", "priority", "manual"].map((k) => `<button class="${sk === k ? "on" : ""}" data-act="taskSort" data-v="${k}">${esc(t("sort_" + k))}</button>`).join("")}</div></div>
      ${TASK_STATUS.map((s) => {
        const items = list.filter((tk) => tk.status === s).sort(sorter);
        const closed = !!P.ui.collapsed[s];
        return `<div class="grp-h ${closed ? "closed" : ""}" data-act="collapse" data-v="${s}">${ic("chevD")}<span class="st" style="--c:${STATUS_C[s]}">${esc(tStatus(s))}</span><span class="n">${items.length}</span></div>
          ${closed ? "" : `<div class="tl dropzone" data-drop="${s}">${items.map(taskRowFull).join("")}${items.length ? "" : `<div class="empty-drop">${esc(t("dropHere"))}</div>`}</div>`}`;
      }).join("")}</div>`;
  }
  const doneN = arch ? 0 : list.filter((tk) => tk.status === "done").length;
  const archN = archivedList().length;
  return {
    title: esc(t("nav_tasks")),
    sub: esc(t("tasksSub", { n: open.length, p: new Set(open.map((tk) => tk.project_id)).size })),
    stats: stat(t("open"), open.length) + stat(t("dueThisWeek"), open.filter((tk) => tk.due_date && tk.due_date >= ymd(ws) && tk.due_date <= we).length)
      + stat(t("overdue"), open.filter((tk) => tk.due_date && tk.due_date < today).length)
      + stat(t("doneThisWeek"), cnt.filter((tk) => tk.completed_at && new Date(tk.completed_at) >= ws).length),
    actions: `<div class="seg"><button class="${!arch ? "on" : ""}" data-act="taskArch" data-v="active">${ic("tasks")}${esc(t("viewActive"))}</button><button class="${arch ? "on" : ""}" data-act="taskArch" data-v="archived">${ic("archive")}${esc(t("archivedN", { n: archN }))}</button></div>
      ${arch ? "" : `<div class="seg"><button class="${P.ui.taskView === "board" ? "on" : ""}" data-act="taskView" data-v="board">${ic("board")}${esc(t("board"))}</button><button class="${P.ui.taskView === "list" ? "on" : ""}" data-act="taskView" data-v="list">${ic("list")}${esc(t("list"))}</button></div>`}
      ${doneN ? `<button class="btn" data-act="archiveAllDone" title="${esc(t("autoArchiveNote"))}">${ic("archive")}${esc(t("archiveAllDone", { n: doneN }))}</button>` : ""}
      <button class="btn primary" data-act="newTask">${ic("plus")}${esc(t("newTask"))}</button>`,
    body: filters + body,
  };
}
/* ---------- (5) insights: filter by team and/or person ---------- */
function insWho() {
  if (!isMgr()) return new Set([P.me.id]);
  const sel = P.ui.insSel || []; if (!sel.length) return null;
  const ids = new Set();
  sel.forEach((k) => { if (k.startsWith("g:")) activeUsers().filter((u) => u.grp === k.slice(2)).forEach((u) => ids.add(u.id)); else ids.add(+k.slice(2)); });
  return ids;
}
function insLabel() {
  const sel = P.ui.insSel || []; if (!sel.length) return t("wholeTeam");
  return sel.map((k) => (k.startsWith("g:") ? t("grp_" + k.slice(2)) : (U(+k.slice(2)) || {}).full_name || "?")).join(", ");
}
function insFilterPop(anchor) {
  const sel = P.ui.insSel || [];
  const ck = (v) => (sel.includes(v) ? "checked" : "");
  popover(anchor, `<div class="ins-f"><div class="row" style="padding:4px 6px 6px"><b>${esc(t("insFilter"))}</b><button class="link right" data-act="insClear">${esc(t("clearFilter"))}</button></div>
    <div class="sec">${esc(t("teamsLbl"))}</div>${GROUPS.map((g) => `<label><input type="checkbox" data-change="insSel" value="g:${g}" ${ck("g:" + g)}><span class="grow">${esc(t("grp_" + g))}</span><span class="faint" style="font-size:11px">${esc(t("nMembers", { n: activeUsers().filter((u) => u.grp === g).length }))}</span></label>`).join("")}
    <div class="sec">${esc(t("people"))}</div>${activeUsers().map((u) => `<label><input type="checkbox" data-change="insSel" value="u:${u.id}" ${ck("u:" + u.id)}>${avatar(u, "s")}<span class="grow ell">${esc(u.full_name)}</span></label>`).join("")}</div>`, "ins-pop");
}
function viewInsights() {
  const R = P.ui.range; const now = new Date(); const s0 = sod(addDays(now, -(R - 1))); const p0 = addDays(s0, -R);
  const mgr = isMgr(); const who = insWho(); const inW = (id) => !who || who.has(id);
  const scope = countTasks().filter((tk) => inW(tk.assignee_id));
  const done = scope.filter((tk) => tk.completed_at && new Date(tk.completed_at) >= s0);
  const donePrev = scope.filter((tk) => tk.completed_at && new Date(tk.completed_at) >= p0 && new Date(tk.completed_at) < s0);
  const onTime = done.filter((tk) => !tk.due_date || ymd(new Date(tk.completed_at)) <= tk.due_date);
  const onTimePrev = donePrev.filter((tk) => !tk.due_date || ymd(new Date(tk.completed_at)) <= tk.due_date);
  const cyc = (arr) => (arr.length ? sum(arr, (tk) => (new Date(tk.completed_at) - new Date(tk.created_at)) / 86400000) / arr.length : 0);
  const fs = P.d.focus.filter((f) => inW(f.user_id));
  const fCur = fs.filter((f) => new Date(f.started_at) >= s0); const fPrev = fs.filter((f) => new Date(f.started_at) >= p0 && new Date(f.started_at) < s0);
  const fH = sum(fCur, focusMinutes) / 60, fHp = sum(fPrev, focusMinutes) / 60;
  const days = Array.from({ length: R }, (_, i) => addDays(s0, i));
  const perDay = (arr, base) => days.map((d, i) => { const ds = ymd(addDays(base, i)); return arr.filter((tk) => ymd(new Date(tk.completed_at)) === ds).length; });
  const cur = perDay(done, s0), prev = perDay(donePrev, p0);
  const labels = days.map((d) => fmtDay(d));
  const focusDays = days.map((d) => { const ds = ymd(d); return sum(fCur.filter((f) => ymd(new Date(f.started_at)) === ds), focusMinutes) / 60; });
  const byProj = {}; done.forEach((tk) => { byProj[tk.project_id] = (byProj[tk.project_id] || 0) + 1; });
  const projParts = Object.entries(byProj).map(([pid, v]) => ({ p: PJ(+pid), v })).filter((x) => x.p).sort((a, b) => b.v - a.v);
  const top = projParts.slice(0, 5); const otherV = sum(projParts.slice(5), (x) => x.v);
  const parts = top.map((x) => ({ c: pColor(x.p), v: x.v, n: x.p.name })); if (otherV) parts.push({ c: "#8b91a3", v: otherV, n: t("others") });
  const delta = (a, b, inv) => { if (!b) return ""; const d = Math.round(((a - b) / b) * 100); const good = inv ? d <= 0 : d >= 0; return ` <span class="${good ? "up" : "down"}">${d >= 0 ? "+" : ""}${d}%</span>`; };
  const users = activeUsers().filter((u) => inW(u.id));
  const byTeam = mgr && P.ui.insBy === "team";
  let rows;
  if (byTeam) {
    rows = GROUPS.map((g) => { const us = users.filter((u) => u.grp === g); return { g, us, n: sum(us, (u) => openQty(u.id)) }; }).filter((x) => x.us.length).sort((a, b) => b.n - a.n);
  } else rows = users.map((u) => ({ u, n: openQty(u.id) })).sort((a, b) => b.n - a.n || a.u.full_name.localeCompare(b.u.full_name));
  const maxN = Math.max(1, ...rows.map((x) => x.n));
  const totalOpen = sum(rows, (x) => x.n);
  const slow = scope.filter((tk) => tk.status !== "done").sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).slice(0, 4);
  const otPct = pct(onTime.length, done.length); const otPrev = pct(onTimePrev.length, donePrev.length);
  const nSel = (P.ui.insSel || []).length;
  const wlRows = byTeam
    ? rows.map((x) => `<div class="wl" data-act="insPick" data-v="g:${x.g}" style="cursor:pointer"><div class="row" style="min-width:0">${stack(x.us.map((u) => u.id), 3)}<div style="min-width:0"><div class="nm ell">${esc(t("grp_" + x.g))}</div><div class="sb ell">${esc(t("nMembers", { n: x.us.length }))}</div></div></div>${bar((x.n / maxN) * 100, "var(--acc2)")}<div class="h">${x.n}<small> ${esc(t("tasks").toLowerCase())}</small></div></div>`).join("")
    : rows.map((x) => `<div class="wl" data-act="openProfile" data-id="${x.u.id}" style="cursor:pointer"><div class="row" style="min-width:0">${avatar(x.u, "")}<div style="min-width:0"><div class="nm ell">${esc(x.u.full_name)}</div><div class="sb ell">${esc(x.u.position || t("grp_" + x.u.grp))}</div></div></div>${bar((x.n / maxN) * 100, "var(--acc2)")}<div class="h">${x.n}<small> ${esc(t("tasks").toLowerCase())}</small></div></div>`).join("");
  return {
    title: esc(t("nav_insights")), sub: esc(t(!mgr ? "insightsSubMe" : "insightsSub", { n: R })) + (mgr && nSel ? " · " + esc(insLabel()) : ""),
    stats: stat(t("completed"), done.length, delta(done.length, donePrev.length)) + stat(t("onTimeRate"), otPct + "%", donePrev.length ? ` <span class="${otPct >= otPrev ? "up" : "down"}">${otPct - otPrev >= 0 ? "+" : ""}${otPct - otPrev} pts</span>` : "")
      + stat(t("focusHours"), fmtH(fH) + "h", delta(fH, fHp)) + stat(t("avgCycle"), fmtH(cyc(done)) + "d", delta(cyc(done), cyc(donePrev), true)),
    actions: `${mgr ? `<button class="btn ${nSel ? "primary" : ""}" data-act="insFilter">${ic("filter")}${esc(nSel ? t("nPeopleSel", { n: nSel }) : t("insFilter"))}${ic("chevD")}</button>
      <div class="seg">${["person", "team"].map((k) => `<button class="${P.ui.insBy === k ? "on" : ""}" data-act="insBy" data-v="${k}">${esc(t(k === "person" ? "byPerson" : "byTeam"))}</button>`).join("")}</div>` : ""}
      <div class="seg">${[7, 30, 90].map((r) => `<button class="${R === r ? "on" : ""}" data-act="range" data-v="${r}">${r}D</button>`).join("")}</div>
      <button class="btn" data-act="exportCsv">${ic("download")}${esc(t("exportCsv"))}</button>`,
    body: `<div class="grid g-21">
      <div class="card"><div class="card-h"><div><h3>${esc(t("throughput"))}</h3><div class="sub">${esc(t("throughputSub"))}</div></div><div class="row" style="font-size:11.5px;gap:14px"><span class="row gap-s"><i style="width:14px;height:2px;background:var(--acc2);display:inline-block"></i>${esc(t("lastNDays", { n: R }))}</span><span class="row gap-s muted"><i style="width:14px;border-top:2px dashed var(--muted);display:inline-block"></i>${esc(t("previous"))}</span></div></div>
        <div class="row" style="margin-bottom:6px"><span class="big">${done.length}</span><span class="muted">${esc(t("finished"))}</span><span class="dlt">${delta(done.length, donePrev.length)}</span></div>${lineChart(cur, prev, labels)}</div>
      <div class="card"><div class="card-h"><div><h3>${esc(t("byProject"))}</h3><div class="sub">${esc(t("byProjectSub"))}</div></div></div>
        ${parts.length ? `<div class="donut-wrap">${donut(parts, done.length, t("finished"))}<div class="dleg">${parts.map((p) => `<div class="r"><span class="dot" style="background:${p.c}"></span><span class="ell">${esc(p.n)}</span><span class="n">${p.v}</span><span class="p">${pct(p.v, done.length)}%</span></div>`).join("")}</div></div>` : empty("chart", t("noData"))}</div>
      <div class="card"><div class="card-h"><div><h3>${esc(t("focus"))}</h3><div class="sub">${esc(t("focusChartSub"))}</div></div></div>
        <div class="row" style="margin-bottom:6px"><span class="big">${fmtH(fH)}</span><span class="muted">${esc(t("hoursAbout", { n: fmtH(fH / R) }))}</span></div>${colChart(focusDays, labels, "h")}</div>
      <div class="card" style="grid-row:span 2"><div class="card-h"><div><h3>${esc(t("workload"))}</h3><div class="sub">${esc(t(byTeam ? "workloadTeamSub" : "workloadQtySub"))}</div></div><span class="chip">${totalOpen} ${esc(t("tasks").toLowerCase())}</span></div>
        ${rows.length ? wlRows : empty("users", t("noData"))}</div>
      <div class="card"><div class="card-h"><div><h3>${esc(t("onTime"))}</h3><div class="sub">${esc(t("onTimeSub", { n: R }))}</div></div></div>
        <div class="row" style="margin-bottom:10px"><span class="big" style="font-size:44px">${otPct}<small>%</small></span><span class="muted">${esc(t("onOrBefore"))}</span></div>
        <div class="bar" style="height:10px;display:flex;gap:3px;background:none"><i style="position:relative;flex:${onTime.length || 0.001};--c:var(--green)"></i><i style="position:relative;flex:${done.length - onTime.length || 0.001};--c:var(--red)"></i></div>
        <div class="row" style="font-size:12px;margin:8px 0 14px"><span class="dot" style="background:var(--green)"></span>${onTime.length} ${esc(t("onTimeLower"))}<span class="dot" style="background:var(--red);margin-left:8px"></span>${done.length - onTime.length} ${esc(t("late"))}</div>
        <div style="font-weight:700;font-size:12.5px;margin-bottom:4px" class="muted">${esc(t("slowestOpen"))}</div>
        ${slow.length ? slow.map((tk) => `<div class="row" style="padding:7px 0;cursor:pointer" data-act="openTask" data-id="${tk.id}">${avatar(U(tk.assignee_id), "s")}<div class="grow"><div class="ell" style="font-weight:650">${esc(tk.title)}</div><div class="row gap-s" style="font-size:12px">${projChip(PJ(tk.project_id))}<span class="muted">${esc(U(tk.assignee_id) ? firstName(U(tk.assignee_id)) : "")}</span></div></div><div style="text-align:right"><b>${dayDiff(new Date(), new Date(tk.created_at))}d</b><div class="faint" style="font-size:11px">${esc(t("open").toLowerCase())}</div></div></div>`).join("") : `<div class="faint">${esc(t("noData"))}</div>`}</div>
    </div>`,
  };
}
/* ---------- (6) team: whole card clickable, (8) task qty ---------- */
function viewTeam() {
  const g = P.ui.teamGrp;
  const users = activeUsers().filter((u) => g === "all" || u.grp === g);
  const pres = activeUsers().map((u) => presence(u));
  const online = pres.filter((p) => p.k !== "offline").length;
  const inFocus = pres.filter((p) => p.k === "focus").length;
  const qtys = activeUsers().map((u) => openQty(u.id));
  const avg = qtys.length ? Math.round((sum(qtys) / qtys.length) * 10) / 10 : 0;
  const maxN = teamMaxQty();
  users.sort((a, b) => (b.id === P.me.id) - (a.id === P.me.id) || PRES_ORDER[presence(a).k] - PRES_ORDER[presence(b).k] || a.full_name.localeCompare(b.full_name));
  if (P.route.id) setTimeout(() => openProfile(P.route.id), 0);
  return {
    title: esc(t("nav_team")), sub: esc(t("teamSub", { n: activeUsers().length, g: GROUPS.length })) + ` · <span class="live-dot"></span>${esc(t("live"))}`,
    stats: stat(t("onlineNow"), `${online}<small> / ${activeUsers().length}</small>`) + stat(t("inFocus"), inFocus) + stat(t("avgTasks"), avg),
    actions: `<div class="seg pills">${["all", ...GROUPS].map((k) => `<button class="${g === k ? "on" : ""}" data-act="teamGrp" data-v="${k}">${esc(k === "all" ? t("all") : t("grp_" + k))}</button>`).join("")}</div>`,
    body: users.length ? `<div class="grid g-auto">${users.map((u) => {
      const ps = presence(u); const n = openQty(u.id); const isMe = u.id === P.me.id;
      return `<div class="card tcard click ${isMe ? "me" : ""}" data-tcard="${u.id}" data-act="openProfile" data-id="${u.id}"><div class="top">${avatar(u, "m", true)}<div class="grow" style="min-width:0"><div class="nm ell">${esc(u.full_name)}${isMe ? ` <span class="you">${esc(t("you"))}</span>` : ""}</div><div class="ps ell">${esc(u.position || "—")}</div></div><span class="chip">${esc(t("grp_" + u.grp))}</span></div>
        <div class="row pres-line" style="margin-top:12px;font-size:12.5px"><span class="dot" data-pu="${u.id}" style="background:${ps.c}"></span><span data-pt="${u.id}">${esc(ps.txt)}</span><span class="muted ell" data-ps="${u.id}">${ps.sub ? "· " + esc(ps.sub) : ""}</span>${!u.sso ? `<span class="right chip faint">${esc(t("notJoined"))}</span>` : ""}</div>
        <div class="wlbox"><div class="row" style="font-size:12px;margin-bottom:8px"><span class="muted">${esc(t("taskQty"))}</span><b class="right">${n}</b></div>${bar((n / maxN) * 100, "var(--acc2)")}</div>
        <div class="row"><span class="muted" style="font-size:12.5px">${ic("tasks")} ${esc(t("nOpenTasks", { n }))}</span>${!isMe && u.email ? `<button class="ibtn glass right" style="width:30px;height:30px" data-act="extLink" data-href="${esc(teamsChat(u))}" title="${esc(t("chatTeams"))}">${ic("message")}</button>` : ""}</div></div>`;
    }).join("")}</div>` : `<div class="card">${empty("users", t("noMembersGroup"))}</div>`,
  };
}
function openProfile(id, force) {
  const u = U(id); if (!u) return;
  const cur = $(".drawer[data-profile]");
  if (cur && cur.dataset.profile === String(id) && !force) return;
  const scroll = cur ? cur.scrollTop : 0;
  const ps = presence(u); const ot = openTasks(u.id).sort(sortDue); const n = ot.length; const maxN = teamMaxQty();
  const now = new Date(); const ws = weekStart(now);
  const week = occurrences(sod(now), addDays(ws, 7)).filter((o) => attendees(o.e.id).includes(u.id)).slice(0, 6);
  const projs = liveProjects().filter((p) => isMember(p.id, u.id));
  const fWeek = sum(P.d.focus.filter((f) => f.user_id === u.id && new Date(f.started_at) >= ws), focusMinutes) / 60;
  const canPhoto = u.id === P.me.id || isAdmin(); const isMe = u.id === P.me.id;
  const html = `<div class="kv phead">
      <div class="photo-edit">${avatar(u, "l", true)}${canPhoto ? `<label class="cam" style="width:24px;height:24px">${ic("camera")}<input type="file" accept="image/*" hidden data-change="photo" data-uid="${u.id}"></label>` : ""}</div>
      <div style="min-width:0"><div style="font-size:21px;font-weight:800" class="ell">${esc(u.full_name)}${isMe ? ` <span class="you">${esc(t("you"))}</span>` : ""}</div><div class="muted ell">${esc(u.position || "—")}</div>
      <div class="row gap-s" style="margin-top:6px"><span class="chip">${esc(t("grp_" + u.grp))}</span><span class="row gap-s" style="font-size:12px"><span class="dot" style="background:${ps.c}"></span>${esc(ps.txt)}${ps.sub ? ` <span class="faint">· ${esc(ps.sub)}</span>` : ""}</span></div></div></div>
    ${isMe ? `<div class="kv" style="margin-top:8px"><div class="k">${esc(t("yourStatus"))}</div>${statusSeg()}</div>` : ""}
    <div class="grid g-2" style="gap:8px;margin-top:8px"><div class="kv"><div class="k">${esc(t("email"))}</div><a class="ell" style="display:block;font-weight:650" href="mailto:${esc(u.email)}">${esc(u.email || "—")}</a></div>
      <div class="kv"><div class="k">${esc(t("role"))}</div><span class="tag-role tag-${u.role}">${esc(t("role_" + u.role))}</span>${u.last_seen ? `<div class="faint" style="font-size:11.5px;margin-top:4px">${esc(t("lastSeen", { t: ago(u.last_seen) }))}</div>` : ""}</div></div>
    ${!isMe && u.email ? `<a class="btn" style="width:100%;justify-content:center;margin-top:8px" href="${teamsChat(u)}" target="_blank" rel="noopener">${ic("message")}${esc(t("chatTeams"))}</a>` : ""}
    <div class="kv" style="margin-top:8px;display:flex;align-items:center;gap:16px"><svg width="80" height="80" viewBox="-40 -40 80 80">${ring(30, 7, n / maxN, "#3b82f6")}<text y="5" text-anchor="middle" style="font-size:20px;font-weight:800;fill:var(--text)">${n}</text></svg>
      <div class="grow" style="font-size:13px"><div class="row"><span class="muted">${esc(t("taskQty"))}</span><b class="right">${n}</b></div><div class="row" style="margin-top:6px"><span class="muted">${esc(t("focusThisWeek"))}</span><b class="right">${fmtH(fWeek)}h</b></div><div class="row" style="margin-top:6px"><span class="muted">${esc(t("nav_projects"))}</span><b class="right">${projs.length}</b></div></div></div>
    <div class="row" style="margin:16px 0 6px"><b>${esc(t("openTasks"))}</b><span class="chip right">${n}</span></div>
    ${n ? ot.slice(0, 8).map((tk) => { const d = dueInfo(tk.due_date); const p = PJ(tk.project_id); return `<div class="row" style="padding:7px 0;cursor:pointer" data-act="openTask" data-id="${tk.id}">${p ? ptile(p) : ""}<div class="grow" style="min-width:0"><div class="ell" style="font-weight:650">${esc(tk.title)}</div><div class="faint ell" style="font-size:12px"><span class="${d.cls}">${esc(d.txt || "—")}</span> · ${esc(p ? p.name : "")}</div></div>${tk.priority === "urgent" || tk.priority === "high" ? prioBadge(tk.priority) : ""}</div>`; }).join("") : `<div class="faint" style="font-size:12.5px">${esc(t("noOpenTasks"))}</div>`}
    <div class="row" style="margin:16px 0 6px"><b>${esc(t("thisWeek"))}</b><span class="chip right">${week.length}</span></div>
    ${week.length ? week.map((o) => `<div class="row" style="padding:6px 0;cursor:pointer" data-act="openEvent" data-id="${o.e.id}"><div class="datebox"><div class="m">${esc(fmt(o.s, { weekday: "short" }))}</div><div class="d">${o.s.getDate()}</div></div><div class="grow"><b class="ell" style="display:block">${esc(o.e.title)}</b><span class="faint" style="font-size:12px">${esc(fmt(o.s, { month: "short", day: "numeric" }))} · ${fmtTime(o.s)}</span></div></div>`).join("") : `<div class="faint" style="font-size:12.5px">${esc(t("noEventsWeek"))}</div>`}
    <div class="row" style="margin:16px 0 6px"><b>${esc(t("nav_projects"))}</b><span class="chip right">${projs.length}</span></div>
    ${projs.map((p) => `<div class="prow" style="grid-template-columns:34px minmax(0,1fr) auto" data-act="goProject" data-id="${p.id}">${ptile(p)}<div class="nm ell">${esc(p.name)}</div><span class="faint" style="font-size:12px">${p.lead_id === u.id ? esc(t("lead")) : esc(t("member"))}</span></div>`).join("") || `<div class="faint" style="font-size:12.5px">—</div>`}`;
  if (cur && force) { cur.innerHTML = `<button class="closebtn close-abs" data-act="closeLayer">${ic("x")}</button>` + html; cur.scrollTop = scroll; return; }
  openDrawer(html);
  const dr = $(".drawer"); if (dr) dr.dataset.profile = String(id);
}
/* ---------- (7) admin: delete / restore members, no capacity ---------- */
function viewAdmin() {
  if (P.route.sub === "feedback" && !P._fbRouted) { P.ui.adminTab = "feedback"; P._fbRouted = true; }
  if (!isAdmin()) return { title: esc(t("nav_admin")), body: `<div class="card">${empty("shield", t("err_admin_only"))}</div>` };
  const tab = P.ui.adminTab;
  const all = P.d.users.slice();
  const users = all.filter((u) => !u.deleted_at).sort((a, b) => (b.active - a.active) || a.full_name.localeCompare(b.full_name));
  const gone = all.filter((u) => u.deleted_at).sort((a, b) => tsOf(b.deleted_at) - tsOf(a.deleted_at));
  const tabs = `<div class="seg">${[["members", "users"], ["feedback", "feedback"]].map(([k, i]) => `<button class="${tab === k ? "on" : ""}" data-act="adminTab" data-v="${k}">${ic(i)}${esc(t("adm_" + k))}${k === "feedback" && P.fbNew ? `<span class="nbadge">${P.fbNew}</span>` : ""}</button>`).join("")}</div>`;
  if (tab === "feedback") {
    return {
      title: esc(t("nav_admin")), sub: esc(t("feedbackHistorySub")),
      actions: tabs + `<div class="seg">${["open", "all", "done"].map((k) => `<button class="${P.ui.fbFilter === k ? "on" : ""}" data-act="fbFilter" data-v="${k}">${esc(t("fbf_" + k))}</button>`).join("")}</div><button class="btn" data-act="fbExport">${ic("download")}${esc(t("exportCsv"))}</button>`,
      body: `<div id="fbList">${P.fbList ? feedbackListHtml(true) : `<div class="card"><div class="faint">…</div></div>`}</div>`,
      after: () => loadFeedback(true),
    };
  }
  const sel = (u, k, opts, lab) => `<select data-change="admUser" data-id="${u.id}" data-k="${k}">${opts.map((o) => `<option value="${o}" ${u[k] === o ? "selected" : ""}>${esc(lab(o))}</option>`).join("")}</select>`;
  const boot = (u) => u.id === P.me.id;
  return {
    title: esc(t("nav_admin")), sub: esc(t("adminSub", { n: users.filter((u) => u.active).length, j: users.filter((u) => u.sso).length })),
    stats: stat(t("role_ADMIN"), users.filter((u) => u.role === "ADMIN" && u.active).length) + stat(t("role_LEADER"), users.filter((u) => u.role === "LEADER" && u.active).length) + stat(t("role_MEMBER"), users.filter((u) => u.role === "MEMBER" && u.active).length) + stat(t("notJoined"), users.filter((u) => !u.sso && u.active).length),
    actions: tabs + `<button class="btn" data-act="templateMenu">${ic("download")}${esc(t("downloadTemplate"))}${ic("chevD")}</button><button class="btn" data-act="importRoster">${ic("upload")}${esc(t("importData"))}</button><button class="btn primary" data-act="addUser">${ic("plus")}${esc(t("addMember"))}</button>`,
    body: `<div class="card" style="overflow:auto"><div class="sub muted" style="margin-bottom:10px;font-size:12.5px">${esc(t("adminHint"))}</div><table class="adm"><thead><tr><th></th><th>${esc(t("name"))}</th><th>${esc(t("ssoUser"))}</th><th>${esc(t("position"))}</th><th>${esc(t("role"))}</th><th>${esc(t("group"))}</th><th>${esc(t("taskQty"))}</th><th>${esc(t("lastSeen0"))}</th><th>${esc(t("active"))}</th><th></th></tr></thead><tbody>
      ${users.map((u) => `<tr style="${u.active ? "" : "opacity:.5"}"><td><div class="photo-edit">${avatar(u, "m", true)}<label class="cam" style="width:22px;height:22px" title="${esc(t("changePhoto"))}">${ic("camera")}<input type="file" accept="image/*" hidden data-change="photo" data-uid="${u.id}"></label></div></td>
        <td><input type="text" value="${esc(u.full_name)}" data-change="admUser" data-id="${u.id}" data-k="full_name" style="min-width:190px"></td>
        <td><input type="text" value="${esc(u.sso || "")}" placeholder="${esc(t("notJoined"))}" data-change="admUser" data-id="${u.id}" data-k="sso" style="min-width:140px"></td>
        <td><input type="text" value="${esc(u.position)}" data-change="admUser" data-id="${u.id}" data-k="position" style="min-width:120px"></td>
        <td>${sel(u, "role", ["ADMIN", "LEADER", "MEMBER"], (o) => t("role_" + o))}</td>
        <td>${sel(u, "grp", GROUPS, (o) => t("grp_" + o))}</td>
        <td style="text-align:center;font-weight:700">${openQty(u.id)}</td>
        <td class="faint" style="white-space:nowrap">${u.last_seen ? esc(ago(u.last_seen)) : "—"}</td>
        <td><label class="switch"><input type="checkbox" data-change="admUser" data-id="${u.id}" data-k="active" ${u.active ? "checked" : ""}><i></i></label></td>
        <td>${boot(u) ? "" : `<button class="ibtn" data-act="admDelete" data-id="${u.id}" title="${esc(t("deleteMember"))}">${ic("trash")}</button>`}</td></tr>`).join("")}
      </tbody></table></div>
      ${gone.length ? `<div class="card" style="margin-top:18px"><div class="card-h"><h3>${esc(t("deletedMembers", { n: gone.length }))}</h3></div>${gone.map((u) => `<div class="row" style="padding:7px 4px;border-bottom:1px solid var(--line)">${avatar(u, "s")}<div class="grow" style="min-width:0"><b class="ell" style="display:block">${esc(u.full_name)}</b><span class="faint" style="font-size:12px">${esc(u.sso || t("notJoined"))} · ${esc(t("deletedOn", { d: ago(u.deleted_at) }))}</span></div><button class="btn sm" data-act="admRestore" data-id="${u.id}">${ic("undo")}${esc(t("restore"))}</button></div>`).join("")}</div>` : ""}`,
  };
}
/* ---------- import: Capacity column tolerated (old files), Safe column for tasks ---------- */
function parseImportText() {
  const txt = ($("#impText") || {}).value || "";
  const kind = P.importKind; const cols = IMPORT_COLS[kind];
  const legacy = ["full_name", "sso", "grp", "role", "position", "capacity", "active"];
  let lines = txt.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  let legacyHdr = false;
  const first = lines[0].toLowerCase();
  if (/^(name|nama|project|proyek|full_name)\b/.test(first.trim())) { legacyHdr = /capacity|kapasitas/.test(first); lines = lines.slice(1); }
  return lines.map((l) => {
    const c = l.split(/\t|\|/).map((x) => x.trim());
    const use = kind === "members" && (legacyHdr || c.length >= 7) ? legacy : cols;
    const o = {}; use.forEach((k, i) => { o[k] = c[i] != null ? c[i] : ""; }); return o;
  });
}
async function importFile(file) {
  if (!file) return;
  const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
  try {
    const r = await api("POST", "admin/xlsx-parse", { data });
    const want = P.importKind === "members" ? "members" : "tasks";
    const sh = r.sheets.find((s) => s.name.toLowerCase() === want) || r.sheets.find((s) => !s.hidden && s.name.toLowerCase() !== "how to use") || r.sheets[0];
    if (!sh) { toast(t("nothingToImport"), "err"); return; }
    const rows = sh.rows.filter((row) => row.some((c) => String(c).trim() !== ""));
    const cols = Math.min(12, Math.max(IMPORT_COLS[P.importKind].length, ...(rows[0] ? [rows[0].length] : [0])));
    $("#impText").value = rows.map((row) => Array.from({ length: cols }, (_, i) => String(row[i] == null ? "" : row[i]).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
    toast(t("fileLoaded", { n: Math.max(0, rows.length - 1), s: sh.name }), "ok");
    importPreview();
  } catch (e) { toast(e.message, "err"); }
}
/* ---------- (2)(3) slide thumbnails: preview, edit, delete from outside ---------- */
function ownerTitle(type, id) { if (type === "task") { const tk = P.ix.tasks.get(id); return tk ? tk.title : ""; } const p = PJ(id); return p ? p.name : ""; }
function thumbsHtml(type, id, slides, w) {
  const can = canEditOwner(type, id); const title = ownerTitle(type, id);
  const a = `data-type="${type}" data-id="${id}" data-title="${esc(title)}"`;
  return slides.slice(0, 8).map((s, i) => `<div class="thumb" data-act="slidePreview" ${a} data-i="${i}" title="${esc(s.title || t("slideN", { n: i + 1 }))}">${window.P1Details.thumb(s.data, w)}<span>${i + 1}</span>
    <div class="th-act"><button data-act="slidePreview" ${a} data-i="${i}" title="${esc(t("slidePreview"))}">${ic("eye")}</button>${can ? `<button data-act="openDetails" ${a} data-slide="${s.id}" title="${esc(t("editSlide"))}">${ic("edit")}</button><button data-act="slideDelete" ${a} data-sid="${s.id}" title="${esc(t("delete"))}">${ic("trash")}</button>` : ""}</div></div>`).join("")
    + (slides.length > 8 ? `<div class="thumb more" data-act="slidePreview" ${a} data-i="8" style="width:${w}px">+${slides.length - 8}</div>` : "");
}
async function loadThumbs(type, id) {
  const box = $(`[data-thumbs="${type}:${id}"]`); if (!box || !window.P1Details) return;
  if (!detailCount(type, id)) { if (box.classList.contains("sm")) box.innerHTML = ""; return; }
  try {
    const r = await api("GET", `details/${type}/${id}`);
    P.slideCache[type + ":" + id] = r.slides;
    const el = $(`[data-thumbs="${type}:${id}"]`); if (!el) return;
    el.innerHTML = thumbsHtml(type, id, r.slides, el.classList.contains("sm") ? 128 : 176);
  } catch (_) {}
}
async function pnLoadThumbs(tk) {
  const key = tk.id + ":" + detailCount("task", tk.id) + ":" + (canEditTaskC(tk) ? 1 : 0);
  const box = $(`[data-thumbs="task:${tk.id}"]`); if (!box) return;
  if (!detailCount("task", tk.id)) { box.innerHTML = canEditTaskC(tk) ? `<div class="thumb-empty" data-act="openDetails" data-type="task" data-id="${tk.id}" data-title="${esc(tk.title)}">${ic("plus")}<span>${esc(t("detailsEmpty"))}</span></div>` : ""; return; }
  if (P.pnThumbs && P.pnThumbs.key === key) { box.innerHTML = P.pnThumbs.html; return; }
  if (!window.P1Details) return;
  try {
    const r = await api("GET", `details/task/${tk.id}`);
    P.slideCache["task:" + tk.id] = r.slides;
    const html = thumbsHtml("task", tk.id, r.slides, 128);
    P.pnThumbs = { key, html };
    const b2 = $(`[data-thumbs="task:${tk.id}"]`); if (b2) b2.innerHTML = html;
  } catch (_) {}
}
async function openSlideViewer(type, id, idx, sid) {
  let slides;
  try { slides = (await api("GET", `details/${type}/${id}`)).slides; P.slideCache[type + ":" + id] = slides; }
  catch (e) { toast(e.message, "err"); return; }
  if (!slides.length) { toast(t("noSlides")); return; }
  let i = idx || 0; if (sid) { const k = slides.findIndex((s) => s.id === sid); if (k >= 0) i = k; }
  P.viewer = { type, id, i: clamp(i, 0, slides.length - 1), slides, title: ownerTitle(type, id), canEdit: canEditOwner(type, id) };
  closePop(); renderViewer();
}
function renderViewer() {
  const v = P.viewer; if (!v) return;
  let el = $("#svw"); if (!el) { el = document.createElement("div"); el.id = "svw"; el.className = "svw"; document.body.appendChild(el); }
  const s = v.slides[v.i];
  const w = Math.round(Math.max(320, Math.min(window.innerWidth - 150, ((window.innerHeight - 200) * 16) / 9, 1500)));
  el.innerHTML = `<div class="svw-top"><div class="grow" style="min-width:0"><div class="svw-k">${ic("slides")} ${esc(t("details"))} · ${esc(t(v.type === "task" ? "task" : "project"))}</div><b class="ell" style="display:block">${esc(v.title)}${s.title ? ` <span class="muted" style="font-weight:500">· ${esc(s.title)}</span>` : ""}</b></div>
      <span class="muted" style="font-weight:700">${v.i + 1} / ${v.slides.length}</span>
      <button class="btn sm" data-act="svCopy">${ic("link")}${esc(t("copyLink"))}</button>
      <button class="btn sm" data-act="svExport">${ic("download")}.pptx</button>
      ${v.canEdit ? `<button class="btn sm primary" data-act="svEdit">${ic("edit")}${esc(t("editSlide"))}</button>` : ""}
      <button class="closebtn" data-act="svClose">${ic("x")}</button></div>
    <div class="svw-body"><button class="svw-nav" data-act="svNav" data-d="-1" ${v.i === 0 ? "disabled" : ""}>${ic("chevL")}</button><div class="svw-slide">${window.P1Details.thumb(s.data, w)}</div><button class="svw-nav" data-act="svNav" data-d="1" ${v.i >= v.slides.length - 1 ? "disabled" : ""}>${ic("chevR")}</button></div>
    <div class="svw-strip">${v.slides.map((x, i) => `<div class="svw-th ${i === v.i ? "on" : ""}" data-act="svGo" data-i="${i}">${window.P1Details.thumb(x.data, 112)}</div>`).join("")}</div>`;
  const on = $(".svw-th.on", el); if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest", inline: "center" });
}
function closeViewer() { P.viewer = null; const el = $("#svw"); if (el) el.remove(); }
function slideLink(type, id, sid) { return location.href.split("#")[0] + `#/slides/${type}/${id}` + (sid ? "/" + sid : ""); }
function handleSlideLink() {
  const m = /^#\/slides\/(task|project)\/(\d+)(?:\/(\d+))?/.exec(location.hash || ""); if (!m || !P.d) return false;
  const type = m[1], id = +m[2], sid = m[3] ? +m[3] : null;
  history.replaceState(null, "", type === "project" ? "#/projects/" + id : "#/tasks");
  P.route = parseRoute(); renderAll();
  if (type === "task" && !P.ix.tasks.get(id)) { toast(t("err_task_not_found"), "err"); return true; }
  openSlideViewer(type, id, 0, sid);
  return true;
}
VIEWS.slides = () => VIEWS.home();
window.addEventListener("hashchange", () => { if (/^#\/slides\//.test(location.hash)) handleSlideLink(); });
(function waitSlideLink() { let n = 0; const iv = setInterval(() => { n++; if (P.d) { clearInterval(iv); if (/^#\/slides\//.test(location.hash)) handleSlideLink(); } else if (n > 150) clearInterval(iv); }, 200); })();
window.addEventListener("resize", () => { if (P.viewer) renderViewer(); applyPanelW(); });
document.addEventListener("keydown", (e) => {
  if (!P.viewer) return;
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeViewer(); }
  else if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); e.stopPropagation(); ACT.svNav({ dataset: { d: 1 } }); }
  else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); e.stopPropagation(); ACT.svNav({ dataset: { d: -1 } }); }
}, true);
/* ---------- (4) resizable task panel ---------- */
function panelW() { const w = +(prefs().panelW || 0); return w ? clamp(w, 360, Math.max(360, Math.round(window.innerWidth * 0.7))) : 420; }
function applyPanelW() { const s = $("#shell"); if (s) s.style.setProperty("--pw", panelW() + "px"); }
function nearEdge(e) { const tp = $("#tpanel"); if (!tp || !P.panel || !tp.offsetWidth || window.innerWidth <= 1000) return null; const r = tp.getBoundingClientRect(); return Math.abs(e.clientX - r.left) < 8 && e.clientY > r.top && e.clientY < r.bottom ? { tp, r } : null; }
document.addEventListener("pointermove", (e) => {
  if (P._rs) { const w = clamp(P._rs.w + (P._rs.x - e.clientX), 360, Math.round(window.innerWidth * 0.7)); P._rs.cur = w; const s = $("#shell"); if (s) s.style.setProperty("--pw", w + "px"); return; }
  const tp = $("#tpanel"); if (tp) tp.classList.toggle("rs-hot", !!nearEdge(e));
}, { passive: true });
document.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return; const h = nearEdge(e); if (!h) return;
  e.preventDefault(); e.stopPropagation();
  P._rs = { x: e.clientX, w: h.r.width, cur: h.r.width }; document.body.classList.add("rs-drag");
  const up = () => { document.removeEventListener("pointerup", up); document.body.classList.remove("rs-drag"); const w = Math.round(P._rs.cur); P._rs = null; setPref({ panelW: w }); };
  document.addEventListener("pointerup", up);
}, true);
document.addEventListener("dblclick", (e) => { if (nearEdge(e)) { e.preventDefault(); setPref({ panelW: 0 }); applyPanelW(); } }, true);
/* ---------- task panel (Safe switch, archive, read-only note) ---------- */
function renderTaskPanel() {
  const shell = $("#shell"); const el = $("#tpanel"); if (!shell || !el) return;
  const tk = panelTask();
  if (!tk || !PJ(tk.project_id)) { P.panel = null; shell.classList.remove("has-panel"); el.innerHTML = ""; return; }
  const keep = el.scrollTop; const cm = $("#cmtBody"); const draft = cm ? cm.value : ""; const hadFocus = document.activeElement && document.activeElement.id === "cmtBody";
  const p = PJ(tk.project_id); const sup = P.ix.supp.get(tk.id) || []; const subs = subSorted(tk.id);
  const done = subs.filter((s) => s.done).length; const canDel = isMgr() || tk.created_by === P.me.id || (p && p.lead_id === P.me.id);
  const mem = projMembers(tk.project_id).map(U).filter((u) => u && u.active);
  const isDone = tk.status === "done"; const more = P.ui.pnMore; const ro = tk.safe && !canEditTaskC(tk);
  el.title = t("resizeHint");
  el.innerHTML = `
    <div class="pn-top"><div class="row gap-s wrap" style="min-width:0">${projChip(p)}${prioBadge(tk.priority)}${lockIc(tk)}</div><button class="closebtn" data-act="panelClose" title="${esc(t("pn_close"))}">${ic("x")}</button></div>
    ${tk.archived_at ? `<div class="pn-arch">${ic("archive")}<span class="grow">${esc(t("archivedOn", { d: ago(tk.archived_at) }))}</span><button class="btn sm" data-act="unarchiveTask" data-id="${tk.id}">${ic("undo")}${esc(t("unarchive"))}</button></div>` : ""}
    ${ro ? `<div class="pn-arch">${ic("eye")}<span>${esc(t("readOnly"))}</span></div>` : ""}
    <input type="text" class="pn-title" value="${esc(tk.title)}" maxlength="300" data-change="pnField" data-f="title" ${ro ? "disabled" : ""}>
    <div class="pn-status">${TASK_STATUS.map((s) => `<button class="${tk.status === s ? "on" : ""}" data-act="pnStatus" data-v="${s}" style="--c:${STATUS_C[s]}" ${ro ? "disabled" : ""}><i></i>${esc(tStatus(s))}</button>`).join("")}</div>
    <div class="pn-safe ${tk.safe ? "on" : ""}"><span class="safe-ic">${ic("lock")}</span><div class="grow"><b>${esc(t("safe"))}</b><div class="t2">${esc(t("safeHint"))}</div></div><label class="switch" title="${esc(canToggleSafe(tk) ? "" : t("err_cannot_toggle_safe"))}"><input type="checkbox" data-change="pnSafe" ${tk.safe ? "checked" : ""} ${canToggleSafe(tk) ? "" : "disabled"}><i></i></label></div>
    <div class="pn-grid">
      <label class="pn-k"><span>${esc(t("assignee"))}</span><div class="row gap-s">${avatar(U(tk.assignee_id), "s")}<select data-change="pnField" data-f="assignee_id" ${ro ? "disabled" : ""}>${assigneeOpts(tk.project_id, tk.assignee_id)}</select></div></label>
      <label class="pn-k"><span>${esc(t("due"))}</span><input type="date" value="${esc(tk.due_date || "")}" data-change="pnField" data-f="due_date" ${ro ? "disabled" : ""}></label>
      <label class="pn-k"><span>${esc(t("priority"))}</span><select data-change="pnField" data-f="priority" ${ro ? "disabled" : ""}>${PRIOS.map((x) => `<option value="${x}" ${tk.priority === x ? "selected" : ""}>${esc(tPrio(x))}</option>`).join("")}</select></label>
      <label class="pn-k"><span>${esc(t("estimateH"))}</span><input type="number" min="0" max="999" step="0.5" value="${tk.estimate}" data-change="pnField" data-f="estimate" ${ro ? "disabled" : ""}></label>
      <div class="pn-k full"><span>${esc(t("project"))}</span><a href="#/projects/${p.id}" data-act="goProject" data-id="${p.id}" class="ell" style="display:block;font-weight:700">${esc(p.name)}</a></div>
    </div>
    <button class="link pn-morebtn" data-act="pnMore">${ic(more ? "chevU" : "chevD")}${esc(more ? t("pn_less") : t("pn_more"))}</button>
    ${more ? `<div class="pn-more">
      <label class="f"><span>${esc(t("linkRef"))}</span><input type="text" value="${esc(tk.link)}" placeholder="https://..." data-change="pnField" data-f="link" ${ro ? "disabled" : ""}></label>
      ${tk.link && /^https?:\/\//i.test(tk.link) ? `<a href="${esc(tk.link)}" target="_blank" rel="noopener" class="row gap-s" style="margin:-4px 0 8px 2px;font-size:12.5px">${ic("link")}${esc(tk.link)}</a>` : ""}
      <label class="f"><span>${esc(t("description"))}</span><textarea placeholder="${esc(t("descPh"))}" data-change="pnField" data-f="description" ${ro ? "disabled" : ""}>${esc(tk.description)}</textarea></label>
      ${ro ? "" : `<div class="f"><span class="flabel">${esc(t("supporters"))}</span><div data-change="pnSupp">${multiSel("pnsupp", mem.filter((u) => u.id !== tk.assignee_id), sup)}</div></div>`}
    </div>` : ""}
    <div class="pn-sec"><div class="row"><h4>${esc(t("subtasks"))}</h4><span class="faint" style="font-size:12px">${subs.length ? done + "/" + subs.length : ""}</span></div>
      ${subs.length ? `<div style="margin:8px 0 6px">${bar(pct(done, subs.length), done === subs.length ? "var(--green)" : "var(--acc2)")}</div>` : ""}
      <div class="sub-list">${subs.length ? subs.map(pnSubRow).join("") : `<div class="faint" style="font-size:12.5px;padding:4px 2px">${esc(t("noSubtasks"))}</div>`}</div>
      ${subs.length && done === subs.length && !isDone && !ro ? `<div class="step-suggest">${ic("sparkle")}<span>${esc(t("allSubtasksDone"))}</span><button class="btn sm primary right" data-act="pnStatus" data-v="done">${esc(t("pn_markDone"))}</button></div>` : ""}
      ${ro ? "" : `<div class="sub-add"><input type="text" id="pnSubNew" placeholder="${esc(t("addSubtask"))}" maxlength="300"><button class="btn sm" data-act="subAdd">${esc(t("add"))}</button></div>`}
    </div>
    <div class="pn-sec"><div class="row"><h4>${esc(t("pn_details"))}</h4><span class="faint" style="font-size:12px">${esc(t("detailsSub", { n: detailCount("task", tk.id) }))}</span>
      ${detailCount("task", tk.id) ? `<button class="btn sm right" data-act="slidePreview" data-type="task" data-id="${tk.id}" data-i="0">${ic("eye")}${esc(t("slidePreview"))}</button>` : ""}
      ${canEditTaskC(tk) ? `<button class="btn sm ${detailCount("task", tk.id) ? "" : "right"}" data-act="openDetails" data-type="task" data-id="${tk.id}" data-title="${esc(tk.title)}">${ic("slides")}${esc(detailCount("task", tk.id) ? t("openDetails") : t("addSlides"))}</button>` : ""}</div>
      <div class="thumbs sm" data-thumbs="task:${tk.id}" style="margin-top:10px"></div></div>
    <div class="pn-sec"><h4>${esc(t("comments"))}</h4><div id="cmts" style="margin-top:10px">${pnCommentsHtml()}</div>
      ${ro ? "" : `<div class="row" style="align-items:flex-end"><textarea id="cmtBody" style="min-height:42px" placeholder="${esc(t("writeComment"))}"></textarea><button class="btn primary sm" data-act="addComment" data-id="${tk.id}">${esc(t("send"))}</button></div>`}</div>
    <div class="pn-foot"><button class="btn" data-act="focusTask" data-id="${tk.id}">${ic("play")}${esc(t("focusOnThis"))}</button>
      ${ro ? "" : `<button class="btn primary" data-act="pnStatus" data-v="${isDone ? "todo" : "done"}">${ic("check")}${esc(isDone ? t("pn_reopen") : t("pn_markDone"))}</button>`}
      ${isDone && !tk.archived_at && !ro ? `<button class="btn" data-act="archiveTask" data-id="${tk.id}">${ic("archive")}${esc(t("archive"))}</button>` : ""}
      ${canDel ? `<button class="ibtn right" data-act="deleteTask" data-id="${tk.id}" title="${esc(t("delete"))}">${ic("trash")}</button>` : ""}</div>
    <div class="metaline">${esc(t("createdBy", { n: U(tk.created_by) ? U(tk.created_by).full_name : "—", d: fmt(new Date(tk.created_at), { dateStyle: "medium" }) }))} · ${esc(t("updated", { d: ago(tk.updated_at) }))}</div>`;
  shell.classList.add("has-panel");
  const nc = $("#cmtBody"); if (nc && draft) { nc.value = draft; if (hadFocus) nc.focus(); }
  el.scrollTop = keep;
  pnLoadThumbs(tk);
}
/* ---------- wrappers ---------- */
const __renderAll13 = renderAll;
renderAll = function (noAnim) { applyPanelW(); __renderAll13(noAnim); applyPanelW(); };
const __home13 = VIEWS.home;
VIEWS.home = function () {
  const v = __home13();
  const mine = liveTasks().filter((tk) => tk.safe && (tk.created_by === P.me.id || tk.assignee_id === P.me.id));
  if (mine.length) v.body = `<div class="card safe-banner"><span class="safe-ic">${ic("lock")}</span><div class="grow">${esc(t("safeBanner", { n: mine.length }))}</div><button class="btn sm" data-act="safeReview">${ic("eye")}${esc(t("review"))}</button></div>` + v.body;
  return v;
};
const __viewProject13 = viewProject;
viewProject = function (id) {
  const v = __viewProject13(id); const n = archivedList().filter((tk) => tk.project_id === id).length;
  if (n && typeof v.actions === "string") v.actions += `<button class="btn" data-act="projArchived" data-id="${id}">${ic("archive")}${esc(t("archivedN", { n }))}</button>`;
  return v;
};
async function archiveIds(ids, on) {
  if (!ids.length) return;
  const r = await act(api("POST", "tasks/archive", { ids, archived: on }));
  const got = r.ids || [];
  if (got.length) pushUndo(t(on ? "nArchived" : "nUnarchived", { n: got.length }), () => api("POST", "tasks/archive", { ids: got, archived: !on }), "archive");
  await refresh(true);
}
Object.assign(ACT, {
  msGroup: (el) => {
    const ms = el.closest(".ms"); if (!ms) return; const g = el.dataset.g;
    const boxes = $$("label", ms).filter((l) => g === "*" || l.dataset.g === g).map((l) => $("input", l)).filter(Boolean);
    if (!boxes.length) return;
    const allOn = boxes.every((b) => b.checked);
    boxes.forEach((b) => { b.checked = !allOn; });
    boxes[0].dispatchEvent(new Event("change", { bubbles: true }));
  },
  extLink: (el) => { if (el.dataset.href) window.open(el.dataset.href, "_blank", "noopener"); },
  tfSafe: () => { P.ui.tf.safe = !P.ui.tf.safe; renderAll(true); },
  taskArch: (el) => { P.ui.taskArch = el.dataset.v; renderAll(); },
  safeReview: () => { P.ui.tf.safe = true; P.ui.taskArch = "active"; go("#/tasks"); },
  projArchived: (el) => { P.ui.tf.project = el.dataset.id; P.ui.taskArch = "archived"; go("#/tasks"); },
  archiveAllDone: async () => {
    const ids = filteredTasks().filter((tk) => tk.status === "done").map((tk) => tk.id);
    if (!ids.length || !confirm(t("confirmArchive", { n: ids.length }))) return;
    await archiveIds(ids, true);
  },
  archiveTask: (el) => archiveIds([+el.dataset.id], true),
  unarchiveTask: (el) => archiveIds([+el.dataset.id], false),
  insFilter: (el) => insFilterPop(el),
  insClear: () => { P.ui.insSel = []; closePop(); renderAll(true); },
  insBy: (el) => { P.ui.insBy = el.dataset.v; renderAll(true); },
  insPick: (el) => { P.ui.insSel = [el.dataset.v]; P.ui.insBy = "person"; renderAll(true); },
  admDelete: async (el) => {
    const id = +el.dataset.id; const u = U(id); if (!u) return;
    if (!confirm(t("confirmDeleteMember", { n: u.full_name }))) return;
    await act(api("DELETE", "admin/users/" + id));
    pushUndo(t("memberDeleted"), () => api("POST", `admin/users/${id}/restore`), "users");
    await refresh(true);
  },
  admRestore: async (el) => { await act(api("POST", `admin/users/${el.dataset.id}/restore`), t("memberRestored")); await refresh(true); },
  addUser: () => {
    openModal(t("addMember"), `<div class="form"><label class="f full"><span>${esc(t("name"))}</span><input type="text" name="full_name" autofocus></label>
      <label class="f"><span>${esc(t("ssoUser"))}</span><input type="text" name="sso" placeholder="firstname.lastname"></label>
      <label class="f"><span>${esc(t("position"))}</span><input type="text" name="position"></label>
      <label class="f"><span>${esc(t("role"))}</span><select name="role">${["MEMBER", "LEADER", "ADMIN"].map((r) => `<option value="${r}">${esc(t("role_" + r))}</option>`).join("")}</select></label>
      <label class="f"><span>${esc(t("group"))}</span><select name="grp">${GROUPS.map((g) => `<option value="${g}">${esc(t("grp_" + g))}</option>`).join("")}</select></label></div>`, {
      submit: t("add"), onSubmit: async () => { await act(api("POST", "admin/users", formData()), t("saved")); closeLayer(); await refresh(true); },
    });
  },
  slidePreview: (el) => openSlideViewer(el.dataset.type, +el.dataset.id, +el.dataset.i || 0),
  slideDelete: async (el) => {
    const sid = +el.dataset.sid, type = el.dataset.type, id = +el.dataset.id;
    await act(api("DELETE", "details/" + sid));
    delete P.slideCache[type + ":" + id]; P.pnThumbs = null;
    pushUndo(t("slideDeletedOut"), async () => { await api("POST", `details/${sid}/restore`); P.pnThumbs = null; }, "slides");
    await refresh(true); loadThumbs(type, id);
  },
  svClose: () => closeViewer(),
  svNav: (el) => { const v = P.viewer; if (!v) return; const j = v.i + +el.dataset.d; if (j < 0 || j >= v.slides.length) return; v.i = j; renderViewer(); },
  svGo: (el) => { const v = P.viewer; if (!v) return; v.i = +el.dataset.i; renderViewer(); },
  svEdit: () => { const v = P.viewer; if (!v || !window.P1Details) return; const s = v.slides[v.i]; closeViewer(); window.P1Details.open({ type: v.type, id: v.id, title: v.title, slide: s.id }); },
  svCopy: async () => {
    const v = P.viewer; if (!v) return; const link = slideLink(v.type, v.id, v.slides[v.i].id);
    try { await navigator.clipboard.writeText(link); toast(t("linkCopied"), "ok"); } catch (_) { window.prompt(t("copyLink"), link); }
  },
  svExport: () => { const v = P.viewer; if (!v) return; const a = document.createElement("a"); a.href = `api/details/${v.type}/${v.id}/pptx`; a.download = ""; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 300); },
});
Object.assign(CHANGE, {
  pnSafe: (el) => { const tk = panelTask(); if (!tk) return; updateTaskLocal(tk, { safe: el.checked }, el.checked ? t("safeOnMsg") : t("publishedMsg")); },
  insSel: (el) => {
    const v = el.value; const s = new Set(P.ui.insSel || []);
    if (el.checked) s.add(v); else s.delete(v);
    P.ui.insSel = Array.from(s); renderAll(true);
  },
});

init();
})();

/* ===== Details editor (merged from details/details.js) ===== */
/* P-One — Details editor (slides with images, text, shapes, align & distribute).
   Separate module: public/details/details.js + details.css. Uses window.P1 helpers from app.js. */
(function () {
  "use strict";
  const W = 1280, H = 720;
  const S = { open: false };
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const P1 = () => window.P1;
  const t = (k, p) => P1().t(k, p);
  const esc = (s) => P1().esc(s);
  const ic = (n) => P1().ic(n);
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const SWATCH = ["#111827", "#ffffff", "#ef4444", "#f97316", "#f59e0b", "#22c55e", "#14b8a6", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899", "#94a3b8", "transparent"];

  /* ---------- geometry ---------- */
  function bbox(o) {
    if (o.type === "line") { const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2); return { x, y, w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) }; }
    return { x: o.x, y: o.y, w: o.w, h: o.h };
  }
  function moveBy(o, dx, dy) { if (o.type === "line") { o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; } else { o.x += dx; o.y += dy; } }
  function unionBox(list) {
    if (!list.length) return null;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    list.forEach((o) => { const b = bbox(o); x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.w); y2 = Math.max(y2, b.y + b.h); });
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }
  const r1 = (v) => Math.round(v * 10) / 10;

  /* ---------- rendering ---------- */
  function textHtml(o, editable) {
    if (o.text == null && o.type !== "text") return "";
    const st = `font-size:${o.fontSize || 28}px;color:${o.color || "#111827"};font-weight:${o.bold ? 800 : 400};font-style:${o.italic ? "italic" : "normal"};text-align:${o.align || (o.type === "text" ? "left" : "center")};text-decoration:${o.underline ? "underline" : "none"}`;
    return `<div class="dz-txt ${o.type === "text" ? "" : "mid"} v-${o.valign || (o.type === "text" ? "top" : "middle")}"><div class="dz-tin" style="${st}" ${editable ? 'spellcheck="false"' : ""}>${esc(o.text || "")}</div></div>`;
  }
  function objHtml(o, interactive) {
    const a = interactive ? `data-oid="${o.id}"` : "";
    if (o.type === "line") {
      const ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1); const sw = o.width || 4; const L = 10 + sw * 3; const Wd = 6 + sw * 2;
      const head = o.arrow !== false ? (() => {
        const bx = o.x2 - Math.cos(ang) * L, by = o.y2 - Math.sin(ang) * L;
        const px = Math.cos(ang + Math.PI / 2) * Wd / 2, py = Math.sin(ang + Math.PI / 2) * Wd / 2;
        return `<polygon points="${r1(o.x2)},${r1(o.y2)} ${r1(bx + px)},${r1(by + py)} ${r1(bx - px)},${r1(by - py)}" fill="${o.color || "#111827"}"/>`;
      })() : "";
      const ex = o.arrow !== false ? o.x2 - Math.cos(ang) * L * 0.8 : o.x2, ey = o.arrow !== false ? o.y2 - Math.sin(ang) * L * 0.8 : o.y2;
      return `<svg class="dz-obj dz-line" ${a} viewBox="0 0 ${W} ${H}" style="opacity:${o.opacity == null ? 1 : o.opacity}"><line x1="${r1(o.x1)}" y1="${r1(o.y1)}" x2="${r1(ex)}" y2="${r1(ey)}" stroke="${o.color || "#111827"}" stroke-width="${sw}" stroke-linecap="round" ${o.dash ? 'stroke-dasharray="12 10"' : ""}/>${head}${interactive ? `<line class="hit" ${a} x1="${o.x1}" y1="${o.y1}" x2="${o.x2}" y2="${o.y2}" stroke="transparent" stroke-width="${Math.max(18, sw + 12)}"/>` : ""}</svg>`;
    }
    const base = `left:${r1(o.x)}px;top:${r1(o.y)}px;width:${r1(o.w)}px;height:${r1(o.h)}px;opacity:${o.opacity == null ? 1 : o.opacity}`;
    if (o.type === "image") return `<div class="dz-obj dz-img" ${a} style="${base};border-radius:${o.radius || 0}px"><img src="api/details/images/${o.imageId}" alt="" draggable="false"></div>`;
    const fill = o.fill || "transparent"; const stroke = o.stroke && o.stroke !== "transparent" ? `border:${o.strokeWidth || 3}px solid ${o.stroke};` : "";
    const radius = o.type === "ellipse" ? "50%" : (o.radius || 0) + "px";
    return `<div class="dz-obj dz-${o.type}" ${a} style="${base};background:${fill};${stroke}border-radius:${radius}">${textHtml(o, interactive)}</div>`;
  }
  function slideHtml(data, interactive) {
    const d = data || {};
    return `<div class="dz-canvas" style="background:${d.bg || "#ffffff"}">${(d.objects || []).map((o) => objHtml(o, interactive)).join("")}</div>`;
  }
  function thumb(data, w) {
    w = w || 176; const k = w / W;
    return `<div class="dz-thumb" style="width:${w}px;height:${Math.round(w * 9 / 16)}px"><div class="dz-scale" style="transform:scale(${k})">${slideHtml(data, false)}</div></div>`;
  }

  /* ---------- state ---------- */
  function cur() { return S.slides[S.idx]; }
  function objs() { return cur() ? cur().data.objects : []; }
  function byId(id) { return objs().find((o) => o.id === id); }
  function selected() { return objs().filter((o) => S.sel.includes(o.id)); }

  /* ---------- history ---------- */
  function snapshot() { const s = cur(); if (!s) return; s.hist = s.hist || { undo: [], redo: [] }; s.hist.undo.push(JSON.stringify(s.data)); if (s.hist.undo.length > 60) s.hist.undo.shift(); s.hist.redo = []; }
  function undo() { const s = cur(); if (!s || !s.hist || !s.hist.undo.length) return; s.hist.redo.push(JSON.stringify(s.data)); s.data = JSON.parse(s.hist.undo.pop()); S.sel = S.sel.filter((id) => byId(id)); commit(true); }
  function redo() { const s = cur(); if (!s || !s.hist || !s.hist.redo.length) return; s.hist.undo.push(JSON.stringify(s.data)); s.data = JSON.parse(s.hist.redo.pop()); S.sel = S.sel.filter((id) => byId(id)); commit(true); }

  /* ---------- save ---------- */
  function setSaveState(st) { S.saveState = st; const el = $("#dzSave"); if (el) { el.className = "dz-save " + st; el.innerHTML = st === "saving" ? `<span class="dz-spin"></span>${esc(t("dz_saving"))}` : st === "error" ? `${ic("x")}${esc(t("dz_saveError"))}` : `${ic("check")}${esc(t("dz_saved"))}`; } }
  function scheduleSave(s) {
    s = s || cur(); if (!s) return; s.dirty = true; setSaveState("saving");
    clearTimeout(s.timer); s.timer = setTimeout(() => saveNow(s), 700);
  }
  async function saveNow(s) {
    if (!s || !s.dirty) return;
    clearTimeout(s.timer); s.dirty = false;
    try { await P1().api("PATCH", "details/" + s.id, { data: s.data, title: s.title }); if (!S.slides.some((x) => x.dirty)) setSaveState("saved"); }
    catch (e) { s.dirty = true; setSaveState("error"); P1().toast(e.message, "err"); }
  }
  async function flushAll() { await Promise.all(S.slides.filter((s) => s.dirty).map(saveNow)); }

  function commit(noSnap) { renderStage(); renderThumbs(true); renderProps(); scheduleSave(); }

  /* ---------- open / close ---------- */
  async function open(opts) {
    if (S.open) await close(true);
    Object.assign(S, { open: true, type: opts.type, id: opts.id, title: opts.title || "", slides: [], idx: 0, sel: [], editing: null, clip: null, saveState: "saved" });
    const root = document.createElement("div"); root.id = "dz"; root.className = "dz";
    root.innerHTML = `<div class="dz-top"><button class="dz-ib" data-dz="close" title="${esc(t("dz_close"))}">${ic("chevL")}</button>
      <div class="dz-ttl"><div class="dz-kicker">${ic("slides")} ${esc(t("details"))} · ${esc(t(S.type === "task" ? "task" : "project"))}</div><div class="dz-name">${esc(S.title)}</div></div>
      <input class="dz-stitle" id="dzTitle" placeholder="${esc(t("dz_slideTitle"))}" maxlength="200">
      <span class="dz-save saved" id="dzSave"></span>
      <button class="dz-ib" data-dz="undo" title="${esc(t("undo"))} (Ctrl+Z)">${ic("undo")}</button><button class="dz-ib flip" data-dz="redo" title="${esc(t("dz_redo"))} (Ctrl+Y)">${ic("undo")}</button>
      <button class="dz-ib" data-dz="help" title="${esc(t("shortcuts"))}">${ic("keyboard")}</button>
      <button class="dz-btn primary" data-dz="close">${esc(t("dz_done"))}</button></div>
      <div class="dz-body"><aside class="dz-slides"><div class="dz-sl" id="dzSlides"></div><button class="dz-add" data-dz="addSlide">${ic("plus")}${esc(t("dz_addSlide"))}</button></aside>
      <div class="dz-main"><div class="dz-tools" id="dzTools"></div><div class="dz-wrap" id="dzWrap"><div class="dz-stage" id="dzStage"></div><div class="dz-empty hidden" id="dzEmpty"></div></div></div>
      <aside class="dz-props" id="dzProps"></aside></div>
      <input type="file" id="dzFile" accept="image/*" multiple hidden>`;
    document.body.appendChild(root);
    document.documentElement.classList.add("dz-on");
    setSaveState("saved");
    renderTools();
    bind(root);
    try {
      const r = await P1().api("GET", `details/${S.type}/${S.id}`);
      S.slides = r.slides.map((s) => ({ ...s, data: { bg: (s.data && s.data.bg) || "#ffffff", objects: (s.data && s.data.objects) || [] } }));
      if (!S.slides.length) await addSlide(true);
      if (opts.slide) { const i = S.slides.findIndex((s) => s.id === opts.slide); if (i >= 0) S.idx = i; }
      renderAll();
    } catch (e) { P1().toast(e.message, "err"); close(); }
  }
  async function close(silent) {
    if (!S.open) return;
    if (S.editing) stopEdit();
    await flushAll();
    S.open = false;
    const root = $("#dz"); if (root) { root.classList.add("out"); setTimeout(() => root.remove(), 220); }
    document.documentElement.classList.remove("dz-on");
    window.removeEventListener("resize", fit);
    if (!silent) { await P1().refresh(true); if (P1().loadThumbs) P1().loadThumbs(S.type, S.id); }
  }

  /* ---------- slides ---------- */
  async function addSlide(silent, data, after) {
    const so = after != null ? after : (S.slides.length ? S.slides[S.slides.length - 1].sort_order + 1 : 1);
    const r = await P1().api("POST", `details/${S.type}/${S.id}`, { data: data || { bg: "#ffffff", objects: [] }, sort_order: so });
    const s = { ...r.slide, data: { bg: r.slide.data.bg || "#ffffff", objects: r.slide.data.objects || [] } };
    S.slides.push(s); S.slides.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    S.idx = S.slides.indexOf(s); S.sel = [];
    if (!silent) renderAll();
    return s;
  }
  async function duplicateSlide(i) {
    const s = S.slides[i]; const next = S.slides[i + 1];
    const so = next ? (s.sort_order + next.sort_order) / 2 : s.sort_order + 1;
    const d = clone(s.data); d.objects.forEach((o) => { o.id = uid(); });
    await addSlide(false, d, so);
  }
  async function deleteSlide(i) {
    const s = S.slides[i]; if (!s) return;
    if (!confirm(t("dz_confirmDelete"))) return;
    try {
      await P1().api("DELETE", "details/" + s.id);
      S.slides.splice(i, 1); if (S.idx >= S.slides.length) S.idx = Math.max(0, S.slides.length - 1); S.sel = [];
      if (!S.slides.length) await addSlide(true);
      renderAll();
      P1().toast(t("dz_slideDeleted"), "undo", { label: t("undo"), icon: "slides", run: async () => { await addSlide(false, s.data, s.sort_order); } });
    } catch (e) { P1().toast(e.message, "err"); }
  }
  async function moveSlide(i, d) {
    const j = i + d; if (j < 0 || j >= S.slides.length) return;
    const a = S.slides[i], b = S.slides[j];
    let so1 = b.sort_order, so2 = a.sort_order; if (so1 === so2) { so1 = so2 + d; }
    a.sort_order = so1; b.sort_order = so2;
    S.slides.sort((x, y) => x.sort_order - y.sort_order || x.id - y.id); S.idx = S.slides.indexOf(a);
    renderAll();
    try { await Promise.all([P1().api("PATCH", "details/" + a.id, { sort_order: so1 }), P1().api("PATCH", "details/" + b.id, { sort_order: so2 })]); } catch (e) { P1().toast(e.message, "err"); }
  }
  function goSlide(i) { if (S.editing) stopEdit(); S.idx = Math.max(0, Math.min(S.slides.length - 1, i)); S.sel = []; renderAll(); }

  /* ---------- render ---------- */
  function renderAll() { renderThumbs(); renderStage(); renderProps(); const ti = $("#dzTitle"); if (ti && cur()) ti.value = cur().title || ""; fit(); }
  function renderThumbs(onlyCurrent) {
    const box = $("#dzSlides"); if (!box) return;
    if (onlyCurrent && box.children.length === S.slides.length) {
      const el = box.children[S.idx]; if (el) { const th = el.querySelector(".dz-thumbbox"); if (th) th.innerHTML = thumb(cur().data, 168); }
      return;
    }
    box.innerHTML = S.slides.map((s, i) => `<div class="dz-si ${i === S.idx ? "on" : ""}" data-dz="go" data-i="${i}"><span class="dz-num">${i + 1}</span>
      <div class="dz-thumbbox">${thumb(s.data, 168)}</div>
      <div class="dz-sact"><button data-dz="slideUp" data-i="${i}" title="${esc(t("dz_moveUp"))}" ${i === 0 ? "disabled" : ""}>${ic("chevU")}</button><button data-dz="slideDown" data-i="${i}" title="${esc(t("dz_moveDown"))}" ${i === S.slides.length - 1 ? "disabled" : ""}>${ic("chevD")}</button><button data-dz="dupSlide" data-i="${i}" title="${esc(t("dz_duplicate"))}">${ic("layers")}</button><button data-dz="delSlide" data-i="${i}" title="${esc(t("delete"))}">${ic("trash")}</button></div></div>`).join("");
  }
  function renderStage() {
    const st = $("#dzStage"); if (!st || !cur()) return;
    const sel = selected();
    let overlay = "";
    sel.forEach((o) => {
      if (o.type === "line") { overlay += `<div class="dz-h ep" data-h="p1" data-oid="${o.id}" style="left:${o.x1}px;top:${o.y1}px"></div><div class="dz-h ep" data-h="p2" data-oid="${o.id}" style="left:${o.x2}px;top:${o.y2}px"></div>`; return; }
      overlay += `<div class="dz-selbox" style="left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px"></div>`;
      if (sel.length === 1) ["nw", "n", "ne", "e", "se", "s", "sw", "w"].forEach((h) => { const hx = h.includes("w") ? o.x : h.includes("e") ? o.x + o.w : o.x + o.w / 2; const hy = h.includes("n") ? o.y : h.includes("s") ? o.y + o.h : o.y + o.h / 2; overlay += `<div class="dz-h ${h}" data-h="${h}" data-oid="${o.id}" style="left:${hx}px;top:${hy}px"></div>`; });
    });
    if (sel.length > 1) { const u = unionBox(sel); overlay += `<div class="dz-groupbox" style="left:${u.x}px;top:${u.y}px;width:${u.w}px;height:${u.h}px"></div>`; }
    st.innerHTML = slideHtml(cur().data, true) + `<div class="dz-overlay">${overlay}<div id="dzGuides"></div><div id="dzMarquee" class="dz-marquee hidden"></div></div>`;
    $$(".dz-obj", st).forEach((el) => { if (S.sel.includes(el.dataset.oid)) el.classList.add("sel"); });
    const em = $("#dzEmpty"); if (em) { em.classList.toggle("hidden", objs().length > 0); em.innerHTML = `${ic("camera")}<b>${esc(t("dz_emptyTitle"))}</b><span>${esc(t("dz_emptyHint"))}</span>`; }
    if (S.editing) { const el = $(`.dz-obj[data-oid="${S.editing}"] .dz-tin`, st); if (el) startEditEl(el, !!S.editSelAll); S.editSelAll = false; }
  }
  function fit() {
    const wrap = $("#dzWrap"), st = $("#dzStage"); if (!wrap || !st) return;
    const k = Math.min((wrap.clientWidth - 40) / W, (wrap.clientHeight - 40) / H);
    S.k = Math.max(0.1, k);
    st.style.transform = `translate(-50%, -50%) scale(${S.k})`;
    st.style.setProperty("--k", S.k);
  }

  function btn(act, icon, title, extra) { return `<button class="dz-tb" data-dz="${act}" title="${esc(title)}" ${extra || ""}>${icon}</button>`; }
  const SVG = {
    text: '<svg viewBox="0 0 24 24"><path d="M5 6V4h14v2 M12 4v16 M9 20h6"/></svg>',
    rect: '<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="12" rx="2"/></svg>',
    ellipse: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="8" ry="6"/></svg>',
    line: '<svg viewBox="0 0 24 24"><path d="M5 19 19 5 M12 5h7v7"/></svg>',
    image: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/></svg>',
    al: '<svg viewBox="0 0 24 24"><path d="M4 3v18 M8 7h10 M8 15h6"/></svg>',
    ac: '<svg viewBox="0 0 24 24"><path d="M12 3v18 M6 7h12 M8 15h8"/></svg>',
    ar: '<svg viewBox="0 0 24 24"><path d="M20 3v18 M6 7h10 M10 15h6"/></svg>',
    at: '<svg viewBox="0 0 24 24"><path d="M3 4h18 M7 8v10 M15 8v6"/></svg>',
    am: '<svg viewBox="0 0 24 24"><path d="M3 12h18 M7 6v12 M15 8v8"/></svg>',
    ab: '<svg viewBox="0 0 24 24"><path d="M3 20h18 M7 6v10 M15 10v6"/></svg>',
    dh: '<svg viewBox="0 0 24 24"><path d="M3 4v16 M21 4v16 M9 8h6v8H9z"/></svg>',
    dv: '<svg viewBox="0 0 24 24"><path d="M4 3h16 M4 21h16 M8 9h8v6H8z"/></svg>',
    front: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2" fill="currentColor" fill-opacity=".35"/><path d="M4 16V4h12"/></svg>',
    back: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="12" height="12" rx="2"/><path d="M8 20h12V8" /></svg>',
    dup: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M3 6h18 M8 6V4h8v2 M19 6l-1 14H6L5 6"/></svg>',
  };
  function renderTools() {
    const el = $("#dzTools"); if (!el) return;
    el.innerHTML = `<div class="dz-group">${btn("addText", SVG.text, t("dz_text") + " (T)")}${btn("addRect", SVG.rect, t("dz_rect") + " (R)")}${btn("addEllipse", SVG.ellipse, t("dz_ellipse") + " (O)")}${btn("addLine", SVG.line, t("dz_arrow") + " (L)")}${btn("addImage", SVG.image, t("dz_image"))}</div>
      <div class="dz-sep"></div>
      <div class="dz-group" id="dzAlign"><span class="dz-lbl">${esc(t("dz_align"))}</span>${btn("al", SVG.al, t("dz_alignLeft"))}${btn("ac", SVG.ac, t("dz_alignCenter"))}${btn("ar", SVG.ar, t("dz_alignRight"))}${btn("at", SVG.at, t("dz_alignTop"))}${btn("am", SVG.am, t("dz_alignMiddle"))}${btn("ab", SVG.ab, t("dz_alignBottom"))}${btn("dh", SVG.dh, t("dz_distH"))}${btn("dv", SVG.dv, t("dz_distV"))}</div>
      <div class="dz-sep"></div>
      <div class="dz-group">${btn("front", SVG.front, t("dz_front"))}${btn("back", SVG.back, t("dz_back"))}${btn("dup", SVG.dup, t("dz_duplicate") + " (Ctrl+D)")}${btn("del", SVG.del, t("delete") + " (Del)")}</div>
      <div class="dz-hint">${ic("camera")} ${esc(t("dz_pasteHint"))}</div>`;
  }
  function updateToolState() {
    const n = S.sel.length;
    $$("#dzAlign .dz-tb").forEach((b) => { const a = b.dataset.dz; b.disabled = n === 0 || ((a === "dh" || a === "dv") && n < 3); });
    ["front", "back", "dup", "del"].forEach((a) => { const b = $(`.dz-tb[data-dz="${a}"]`); if (b) b.disabled = n === 0; });
  }
  function swatches(prop, val) {
    return `<div class="dz-sw">${SWATCH.map((c) => `<button class="${val === c ? "on" : ""} ${c === "transparent" ? "none" : ""}" style="--c:${c}" data-dz="prop" data-p="${prop}" data-v="${c}" title="${c}"></button>`).join("")}<label class="dz-cpick" title="${esc(t("dz_custom"))}"><input type="color" value="${/^#[0-9a-f]{6}$/i.test(val || "") ? val : "#3b82f6"}" data-dzc="${prop}"></label></div>`;
  }
  function renderProps() {
    const el = $("#dzProps"); if (!el || !cur()) return;
    updateToolState();
    const sel = selected(); const o = sel[0];
    if (!sel.length) {
      el.innerHTML = `<div class="dz-ph">${esc(t("dz_slide"))}</div><div class="dz-pl">${esc(t("dz_background"))}</div>${swatches("bg", cur().data.bg)}
        <div class="dz-tip">${esc(t("dz_tips"))}</div>`;
      return;
    }
    const types = new Set(sel.map((x) => x.type));
    const hasText = sel.some((x) => x.type === "text" || x.type === "rect" || x.type === "ellipse");
    const hasFill = sel.some((x) => x.type === "rect" || x.type === "ellipse" || x.type === "text");
    const isLine = types.size === 1 && types.has("line");
    let h = `<div class="dz-ph">${esc(sel.length > 1 ? t("dz_nSelected", { n: sel.length }) : t("dz_t_" + o.type))}</div>`;
    if (hasFill) h += `<div class="dz-pl">${esc(t("dz_fill"))}</div>${swatches("fill", o.fill)}`;
    if (hasText) {
      h += `<div class="dz-pl">${esc(t("dz_textStyle"))}</div>${swatches("color", o.color)}
        <div class="dz-row"><button class="dz-tb sm" data-dz="fs" data-v="-4">A−</button><input type="number" class="dz-num-in" value="${o.fontSize || 28}" min="8" max="200" data-dzn="fontSize"><button class="dz-tb sm" data-dz="fs" data-v="4">A+</button></div>
        <div class="dz-row">${["bold", "italic", "underline"].map((k) => `<button class="dz-tb sm ${o[k] ? "on" : ""}" data-dz="toggle" data-p="${k}" style="${k === "bold" ? "font-weight:900" : k === "italic" ? "font-style:italic" : "text-decoration:underline"}">${k[0].toUpperCase()}</button>`).join("")}
        <span class="dz-vs"></span>${["left", "center", "right"].map((a) => `<button class="dz-tb sm ${(o.align || (o.type === "text" ? "left" : "center")) === a ? "on" : ""}" data-dz="prop" data-p="align" data-v="${a}">${a === "left" ? SVG.al : a === "center" ? SVG.ac : SVG.ar}</button>`).join("")}</div>
        <div class="dz-row">${["top", "middle", "bottom"].map((a) => `<button class="dz-tb sm ${(o.valign || (o.type === "text" ? "top" : "middle")) === a ? "on" : ""}" data-dz="prop" data-p="valign" data-v="${a}">${a === "top" ? SVG.at : a === "middle" ? SVG.am : SVG.ab}</button>`).join("")}</div>`;
    }
    if (types.has("rect") || types.has("ellipse") || types.has("image")) {
      h += `<div class="dz-pl">${esc(t("dz_border"))}</div>${swatches("stroke", o.stroke || "transparent")}`;
      if (types.has("rect") || types.has("image")) h += `<div class="dz-row"><span class="dz-mini">${esc(t("dz_radius"))}</span><input type="range" min="0" max="80" value="${o.radius || 0}" data-dzn="radius"></div>`;
    }
    if (isLine) {
      h += `<div class="dz-pl">${esc(t("dz_lineColor"))}</div>${swatches("color", o.color)}
        <div class="dz-row"><span class="dz-mini">${esc(t("dz_thickness"))}</span><input type="range" min="1" max="24" value="${o.width || 4}" data-dzn="width"></div>
        <div class="dz-row"><button class="dz-tb sm ${o.arrow !== false ? "on" : ""}" data-dz="toggleArrow">${esc(t("dz_arrowHead"))}</button><button class="dz-tb sm ${o.dash ? "on" : ""}" data-dz="toggle" data-p="dash">${esc(t("dz_dashed"))}</button></div>`;
    }
    h += `<div class="dz-row"><span class="dz-mini">${esc(t("dz_opacity"))}</span><input type="range" min="10" max="100" value="${Math.round((o.opacity == null ? 1 : o.opacity) * 100)}" data-dzn="opacity"></div>`;
    if (sel.length === 1 && o.type !== "line") {
      h += `<div class="dz-pl">${esc(t("dz_position"))}</div><div class="dz-xywh">${["x", "y", "w", "h"].map((k) => `<label><span>${k.toUpperCase()}</span><input type="number" value="${Math.round(o[k])}" data-dzn="${k}"></label>`).join("")}</div>`;
      if (o.type === "image") h += `<button class="dz-btn sm" data-dz="resetImg" style="margin-top:8px">${esc(t("dz_fitSlide"))}</button>`;
    }
    el.innerHTML = h;
  }

  /* ---------- create objects ---------- */
  function placeNew(w, h) { const n = objs().length % 8; return { x: (W - w) / 2 + n * 18 - 60, y: (H - h) / 2 + n * 18 - 40 }; }
  function addObj(o) { snapshot(); o.id = uid(); objs().push(o); S.sel = [o.id]; commit(); return o; }
  function addText(text) { const p = placeNew(520, 90); const o = addObj({ type: "text", x: p.x, y: p.y, w: 520, h: 90, text: text || t("dz_newText"), fontSize: 36, color: "#111827", bold: !text, fill: "transparent" }); if (!text) setTimeout(() => startEdit(o.id, true), 30); }
  function addShape(type) { const p = placeNew(300, 180); addObj({ type, x: p.x, y: p.y, w: type === "ellipse" ? 220 : 300, h: type === "ellipse" ? 220 : 180, fill: "#3b82f6", color: "#ffffff", fontSize: 26, radius: type === "rect" ? 16 : 0, text: "" }); }
  function addLine() { const p = placeNew(360, 0); addObj({ type: "line", x1: p.x, y1: p.y + 40, x2: p.x + 360, y2: p.y + 40, color: "#ef4444", width: 5, arrow: true }); }
  async function addImageFile(file, at) {
    if (!file || !/^image\//.test(file.type)) return;
    setSaveState("saving");
    try {
      const img = await P1().compressImage(file, 1600, 0.86);
      const r = await P1().api("POST", "details/images", { data: img.data });
      const k = Math.min(1, (W * 0.7) / img.w, (H * 0.7) / img.h);
      const w = Math.round(img.w * k), h = Math.round(img.h * k);
      const pos = at ? { x: at.x - w / 2, y: at.y - h / 2 } : placeNew(w, h);
      addObj({ type: "image", imageId: r.id, x: Math.round(pos.x), y: Math.round(pos.y), w, h, nw: img.w, nh: img.h, radius: 0 });
    } catch (e) { P1().toast(e.message, "err"); setSaveState("error"); }
  }

  /* ---------- align / distribute ---------- */
  function align(kind) {
    const sel = selected(); if (!sel.length) return;
    snapshot();
    const ref = sel.length === 1 ? { x: 0, y: 0, w: W, h: H } : unionBox(sel);
    if (kind === "dh" || kind === "dv") {
      if (sel.length < 3) return;
      const horiz = kind === "dh";
      const items = sel.map((o) => ({ o, b: bbox(o) })).sort((a, b) => (horiz ? a.b.x - b.b.x : a.b.y - b.b.y));
      const total = items.reduce((s, x) => s + (horiz ? x.b.w : x.b.h), 0);
      const span = horiz ? ref.w : ref.h; const gap = (span - total) / (items.length - 1);
      let pos = horiz ? ref.x : ref.y;
      items.forEach(({ o, b }) => { if (horiz) moveBy(o, pos - b.x, 0); else moveBy(o, 0, pos - b.y); pos += (horiz ? b.w : b.h) + gap; });
    } else {
      sel.forEach((o) => {
        const b = bbox(o);
        if (kind === "al") moveBy(o, ref.x - b.x, 0);
        if (kind === "ac") moveBy(o, ref.x + ref.w / 2 - (b.x + b.w / 2), 0);
        if (kind === "ar") moveBy(o, ref.x + ref.w - (b.x + b.w), 0);
        if (kind === "at") moveBy(o, 0, ref.y - b.y);
        if (kind === "am") moveBy(o, 0, ref.y + ref.h / 2 - (b.y + b.h / 2));
        if (kind === "ab") moveBy(o, 0, ref.y + ref.h - (b.y + b.h));
      });
    }
    commit();
  }
  function zorder(front) {
    const list = objs(); const sel = selected(); if (!sel.length) return;
    snapshot();
    const rest = list.filter((o) => !S.sel.includes(o.id));
    cur().data.objects = front ? rest.concat(sel) : sel.concat(rest);
    commit();
  }
  function duplicate() {
    const sel = selected(); if (!sel.length) return;
    snapshot();
    const copies = sel.map((o) => { const c = clone(o); c.id = uid(); moveBy(c, 24, 24); return c; });
    cur().data.objects.push(...copies); S.sel = copies.map((c) => c.id); commit();
  }
  function removeSel() {
    if (!S.sel.length) return;
    snapshot(); cur().data.objects = objs().filter((o) => !S.sel.includes(o.id)); S.sel = []; commit();
  }
  function setProp(p, v) {
    if (p === "bg") { snapshot(); cur().data.bg = v; commit(); return; }
    const sel = selected(); if (!sel.length) return;
    snapshot();
    sel.forEach((o) => {
      if (p === "fill" && (o.type === "line" || o.type === "image")) return;
      if (p === "color" || p === "fill" || p === "stroke" || p === "align" || p === "valign") o[p] = v;
      else if (p === "radius" && (o.type === "rect" || o.type === "image")) o.radius = v;
      else if (p === "width" && o.type === "line") o.width = v;
      else if (p === "fontSize" && o.type !== "line" && o.type !== "image") o.fontSize = Math.max(8, Math.min(200, v));
      else if (p === "opacity") o.opacity = Math.max(0.1, Math.min(1, v));
      else if (["x", "y", "w", "h"].includes(p) && o.type !== "line") { o[p] = (p === "w" || p === "h") ? Math.max(10, v) : v; }
    });
    commit();
  }

  /* ---------- text editing ---------- */
  function startEdit(id, selectAll) {
    const o = byId(id); if (!o || o.type === "line" || o.type === "image") return;
    if (o.text == null) o.text = "";
    S.editing = id; S.sel = [id]; S.editSelAll = !!selectAll;
    renderStage(); renderProps();
  }
  function startEditEl(el, selectAll) {
    el.contentEditable = "true"; el.closest(".dz-obj").classList.add("editing");
    S.editText = el.innerText; S.editSnap = JSON.stringify(cur().data);
    el.focus({ preventScroll: true });
    const r = document.createRange(); r.selectNodeContents(el); if (!selectAll) r.collapse(false);
    const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    el.onblur = () => setTimeout(() => { if (S.editing) stopEdit(); }, 0);
  }
  function stopEdit() {
    const id = S.editing; if (!id) return;
    const el = $(`#dzStage .dz-obj[data-oid="${id}"] .dz-tin`);
    S.editing = null;
    const o = byId(id);
    if (o && el) {
      const txt = el.innerText.replace(/\n$/, "");
      if (txt !== (o.text || "")) { const s = cur(); s.hist = s.hist || { undo: [], redo: [] }; s.hist.undo.push(S.editSnap); s.hist.redo = []; o.text = txt; }
      if (o.type === "text" && !txt.trim()) { cur().data.objects = objs().filter((x) => x.id !== id); S.sel = []; }
    }
    commit();
  }

  /* ---------- pointer interaction ---------- */
  function toStage(e) { const r = $("#dzStage").getBoundingClientRect(); return { x: (e.clientX - r.left) / S.k, y: (e.clientY - r.top) / S.k }; }
  function snapLines(exclude) {
    const xs = [0, W / 2, W], ys = [0, H / 2, H];
    objs().forEach((o) => { if (exclude.includes(o.id)) return; const b = bbox(o); xs.push(b.x, b.x + b.w / 2, b.x + b.w); ys.push(b.y, b.y + b.h / 2, b.y + b.h); });
    return { xs, ys };
  }
  function snapDelta(box, lines) {
    const th = 6 / Math.max(0.3, S.k);
    let bx = null, by = null, gx = null, gy = null;
    [box.x, box.x + box.w / 2, box.x + box.w].forEach((v) => lines.xs.forEach((L) => { const d = L - v; if (Math.abs(d) <= th && (bx == null || Math.abs(d) < Math.abs(bx))) { bx = d; gx = L; } }));
    [box.y, box.y + box.h / 2, box.y + box.h].forEach((v) => lines.ys.forEach((L) => { const d = L - v; if (Math.abs(d) <= th && (by == null || Math.abs(d) < Math.abs(by))) { by = d; gy = L; } }));
    return { dx: bx || 0, dy: by || 0, gx, gy };
  }
  function showGuides(gx, gy) {
    const g = $("#dzGuides"); if (!g) return;
    g.innerHTML = (gx != null ? `<div class="dz-guide v" style="left:${gx}px"></div>` : "") + (gy != null ? `<div class="dz-guide h" style="top:${gy}px"></div>` : "");
  }
  function onDown(e) {
    if (e.button !== 0) return;
    const stage = $("#dzStage"); if (!stage) return;
    if (!stage.contains(e.target)) {
      if (e.target.closest("#dzWrap") && S.sel.length) { if (S.editing) stopEdit(); S.sel = []; renderStage(); renderProps(); }
      return;
    }
    if (S.editing && e.target.closest(".dz-obj.editing")) return;
    if (S.editing) stopEdit();
    e.preventDefault();
    const pt = toStage(e);
    const hEl = e.target.closest(".dz-h");
    if (hEl) {
      const o = byId(hEl.dataset.oid); if (!o) return;
      snapshot();
      S.drag = { mode: "resize", h: hEl.dataset.h, o, start: pt, orig: clone(o), lines: snapLines([o.id]) };
    } else {
      const oEl = e.target.closest("[data-oid]");
      if (oEl) {
        const id = oEl.dataset.oid;
        const nowT = Date.now();
        if (S.lastDown && S.lastDown.id === id && nowT - S.lastDown.t < 450 && !e.shiftKey) { S.lastDown = null; startEdit(id, true); return; }
        S.lastDown = { id, t: nowT };
        if (e.shiftKey || e.ctrlKey || e.metaKey) { S.sel = S.sel.includes(id) ? S.sel.filter((x) => x !== id) : S.sel.concat(id); renderStage(); renderProps(); return; }
        if (!S.sel.includes(id)) S.sel = [id];
        const sel = selected();
        S.drag = { mode: "move", start: pt, origs: sel.map((o) => ({ o, c: clone(o) })), box: unionBox(sel), lines: snapLines(S.sel), moved: false };
        renderStage(); renderProps();
      } else {
        S.sel = e.shiftKey ? S.sel : []; renderStage(); renderProps();
        S.drag = { mode: "marquee", start: pt, base: S.sel.slice() };
      }
    }
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp, { once: true });
  }
  function onMove(e) {
    const d = S.drag; if (!d) return;
    const pt = toStage(e); let dx = pt.x - d.start.x, dy = pt.y - d.start.y;
    if (d.mode === "move") {
      if (!d.moved && Math.hypot(dx, dy) < 2) return;
      if (!d.moved) { d.moved = true; snapshot(); }
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const sn = e.altKey ? { dx: 0, dy: 0 } : snapDelta({ x: d.box.x + dx, y: d.box.y + dy, w: d.box.w, h: d.box.h }, d.lines);
      dx += sn.dx; dy += sn.dy; showGuides(sn.gx, sn.gy);
      d.origs.forEach(({ o, c }) => { Object.assign(o, clone(c)); moveBy(o, Math.round(dx), Math.round(dy)); });
      liveUpdate();
    } else if (d.mode === "resize") {
      const o = d.o, c = d.orig;
      if (o.type === "line") {
        let x = pt.x, y = pt.y;
        if (e.shiftKey) { const ox = d.h === "p1" ? c.x2 : c.x1, oy = d.h === "p1" ? c.y2 : c.y1; const ang = Math.round(Math.atan2(y - oy, x - ox) / (Math.PI / 4)) * (Math.PI / 4); const len = Math.hypot(x - ox, y - oy); x = ox + Math.cos(ang) * len; y = oy + Math.sin(ang) * len; }
        if (d.h === "p1") { o.x1 = Math.round(x); o.y1 = Math.round(y); } else { o.x2 = Math.round(x); o.y2 = Math.round(y); }
      } else {
        let x1 = c.x, y1 = c.y, x2 = c.x + c.w, y2 = c.y + c.h; const h = d.h;
        if (h.includes("w")) x1 = c.x + dx; if (h.includes("e")) x2 = c.x + c.w + dx;
        if (h.includes("n")) y1 = c.y + dy; if (h.includes("s")) y2 = c.y + c.h + dy;
        const keep = (o.type === "image" && h.length === 2 && !e.shiftKey) || (o.type !== "image" && e.shiftKey && h.length === 2);
        if (keep) {
          const ratio = c.w / c.h; let w = Math.abs(x2 - x1), hh = Math.abs(y2 - y1);
          if (w / ratio > hh) hh = w / ratio; else w = hh * ratio;
          if (h.includes("w")) x1 = x2 - w; else x2 = x1 + w;
          if (h.includes("n")) y1 = y2 - hh; else y2 = y1 + hh;
        }
        o.x = Math.round(Math.min(x1, x2)); o.y = Math.round(Math.min(y1, y2)); o.w = Math.max(10, Math.round(Math.abs(x2 - x1))); o.h = Math.max(10, Math.round(Math.abs(y2 - y1)));
      }
      liveUpdate();
    } else if (d.mode === "marquee") {
      const x = Math.min(pt.x, d.start.x), y = Math.min(pt.y, d.start.y), w = Math.abs(pt.x - d.start.x), h = Math.abs(pt.y - d.start.y);
      const m = $("#dzMarquee"); if (m) { m.classList.remove("hidden"); Object.assign(m.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" }); }
      const hit = objs().filter((o) => { const b = bbox(o); return b.x < x + w && b.x + b.w > x && b.y < y + h && b.y + b.h > y; }).map((o) => o.id);
      S.sel = Array.from(new Set(d.base.concat(hit)));
      $$("#dzStage .dz-obj").forEach((el) => el.classList.toggle("sel", S.sel.includes(el.dataset.oid)));
    }
  }
  function liveUpdate() {
    const st = $("#dzStage"); if (!st) return;
    const canvas = $(".dz-canvas", st); if (!canvas) return;
    canvas.outerHTML = slideHtml(cur().data, true);
    $$(".dz-obj", st).forEach((el) => { if (S.sel.includes(el.dataset.oid)) el.classList.add("sel"); });
    const ov = $(".dz-overlay", st); const g = $("#dzGuides"); const gh = g ? g.innerHTML : "";
    const sel = selected(); let overlay = "";
    sel.forEach((o) => {
      if (o.type === "line") { overlay += `<div class="dz-h ep" data-h="p1" data-oid="${o.id}" style="left:${o.x1}px;top:${o.y1}px"></div><div class="dz-h ep" data-h="p2" data-oid="${o.id}" style="left:${o.x2}px;top:${o.y2}px"></div>`; return; }
      overlay += `<div class="dz-selbox" style="left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px"></div>`;
    });
    if (ov) ov.innerHTML = overlay + `<div id="dzGuides">${gh}</div><div id="dzMarquee" class="dz-marquee hidden"></div>`;
  }
  function onUp() {
    document.removeEventListener("pointermove", onMove);
    const d = S.drag; S.drag = null; showGuides(null, null);
    if (!d) return;
    if (d.mode === "move" && !d.moved) { renderStage(); return; }
    if (d.mode === "marquee") { renderStage(); renderProps(); return; }
    commit();
  }

  /* ---------- clipboard / keys ---------- */
  function onPaste(e) {
    if (!S.open) return;
    const img = P1().clipboardImage(e);
    if (S.editing && !img) {
      e.preventDefault();
      const txt = (e.clipboardData && e.clipboardData.getData("text/plain")) || "";
      document.execCommand("insertText", false, txt);
      return;
    }
    if (img) { e.preventDefault(); addImageFile(img); return; }
    const tag = (document.activeElement || {}).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const txt = (e.clipboardData && e.clipboardData.getData("text/plain")) || "";
    e.preventDefault();
    if (txt === "p1-objects" && S.clip) {
      snapshot();
      const copies = S.clip.map((o) => { const c = clone(o); c.id = uid(); moveBy(c, 24, 24); return c; });
      S.clip = copies.map(clone);
      cur().data.objects.push(...copies); S.sel = copies.map((c) => c.id); commit();
    } else if (txt.trim()) addText(txt.trim().slice(0, 4000));
  }
  function onCopy(e, cut) {
    if (!S.open || S.editing) return;
    const tag = (document.activeElement || {}).tagName; if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (!S.sel.length) return;
    e.preventDefault();
    S.clip = selected().map(clone);
    e.clipboardData.setData("text/plain", "p1-objects");
    if (cut) removeSel();
  }
  function onKey(e) {
    if (!S.open) return;
    const k = e.key; const ctrl = e.ctrlKey || e.metaKey;
    if (S.editing) {
      if (k === "Escape") { e.preventDefault(); const el = $(`#dzStage .dz-obj[data-oid="${S.editing}"] .dz-tin`); if (el) el.blur(); stopEdit(); }
      e.stopPropagation();
      return;
    }
    const tag = (document.activeElement || {}).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") { if (k === "Escape") document.activeElement.blur(); return; }
    e.stopPropagation();
    if (ctrl && k.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); return; }
    if (ctrl && (k.toLowerCase() === "y" || (k.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); redo(); return; }
    if (ctrl && k.toLowerCase() === "d") { e.preventDefault(); duplicate(); return; }
    if (ctrl && k.toLowerCase() === "a") { e.preventDefault(); S.sel = objs().map((o) => o.id); renderStage(); renderProps(); return; }
    if (ctrl && k.toLowerCase() === "s") { e.preventDefault(); flushAll(); return; }
    if (k === "Delete" || k === "Backspace") { if (S.sel.length) { e.preventDefault(); removeSel(); } return; }
    if (k === "Escape") { e.preventDefault(); if (S.sel.length) { S.sel = []; renderStage(); renderProps(); } else close(); return; }
    if (k.startsWith("Arrow") && S.sel.length) {
      e.preventDefault(); const st = e.shiftKey ? 10 : 1;
      if (!S.nudging) { snapshot(); S.nudging = true; } clearTimeout(S.nudgeT); S.nudgeT = setTimeout(() => { S.nudging = false; }, 600);
      selected().forEach((o) => moveBy(o, k === "ArrowLeft" ? -st : k === "ArrowRight" ? st : 0, k === "ArrowUp" ? -st : k === "ArrowDown" ? st : 0));
      commit(); return;
    }
    if (k === "Enter" && S.sel.length === 1) { e.preventDefault(); startEdit(S.sel[0], true); return; }
    if (k === "PageDown") { e.preventDefault(); goSlide(S.idx + 1); return; }
    if (k === "PageUp") { e.preventDefault(); goSlide(S.idx - 1); return; }
    if (ctrl || e.altKey) return;
    const lk = k.toLowerCase();
    if (lk === "t") { e.preventDefault(); addText(); } else if (lk === "r") { e.preventDefault(); addShape("rect"); }
    else if (lk === "o") { e.preventDefault(); addShape("ellipse"); } else if (lk === "l") { e.preventDefault(); addLine(); }
    else if (k === "?") { e.preventDefault(); help(); }
  }
  function help() {
    P1().toast(t("dz_helpText"));
  }

  /* ---------- binding ---------- */
  function bind(root) {
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-dz]"); if (!b || b.disabled) return;
      const a = b.dataset.dz; const i = b.dataset.i != null ? +b.dataset.i : null;
      e.stopPropagation();
      ({
        close: () => close(), undo, redo, help,
        addSlide: () => addSlide(false, null).catch((err) => P1().toast(err.message, "err")),
        go: () => goSlide(i), slideUp: () => moveSlide(i, -1), slideDown: () => moveSlide(i, 1), dupSlide: () => duplicateSlide(i), delSlide: () => deleteSlide(i),
        addText: () => addText(), addRect: () => addShape("rect"), addEllipse: () => addShape("ellipse"), addLine, addImage: () => $("#dzFile").click(),
        al: () => align("al"), ac: () => align("ac"), ar: () => align("ar"), at: () => align("at"), am: () => align("am"), ab: () => align("ab"), dh: () => align("dh"), dv: () => align("dv"),
        front: () => zorder(true), back: () => zorder(false), dup: duplicate, del: removeSel,
        prop: () => setProp(b.dataset.p, b.dataset.v),
        toggle: () => { const sel = selected(); if (!sel.length) return; snapshot(); const v = !sel[0][b.dataset.p]; sel.forEach((o) => { o[b.dataset.p] = v; }); commit(); },
        toggleArrow: () => { const sel = selected(); snapshot(); const v = sel[0].arrow === false; sel.forEach((o) => { if (o.type === "line") o.arrow = v; }); commit(); },
        fs: () => { const sel = selected(); if (!sel.length) return; snapshot(); sel.forEach((o) => { if (o.type !== "line" && o.type !== "image") o.fontSize = Math.max(8, Math.min(200, (o.fontSize || 28) + +b.dataset.v)); }); commit(); },
        resetImg: () => { const o = selected()[0]; if (!o) return; snapshot(); const r = Math.min(W / (o.nw || o.w), H / (o.nh || o.h)); o.w = Math.round((o.nw || o.w) * r); o.h = Math.round((o.nh || o.h) * r); o.x = Math.round((W - o.w) / 2); o.y = Math.round((H - o.h) / 2); commit(); },
      }[a] || (() => {}))();
    });
    root.addEventListener("change", (e) => {
      const n = e.target.closest("[data-dzn]"); if (n) { let v = +n.value; if (n.dataset.dzn === "opacity") v = v / 100; setProp(n.dataset.dzn, v); return; }
      const c = e.target.closest("[data-dzc]"); if (c) setProp(c.dataset.dzc, c.value);
      if (e.target.id === "dzFile") { Array.from(e.target.files || []).forEach((f) => addImageFile(f)); e.target.value = ""; }
    });
    root.addEventListener("input", (e) => {
      if (e.target.id === "dzTitle" && cur()) { cur().title = e.target.value; scheduleSave(); }
    });
    root.addEventListener("dblclick", (e) => {
      if (S.editing) return;
      let o = e.target.closest("#dzStage [data-oid]");
      if (!o) { const hit = document.elementFromPoint(e.clientX, e.clientY); o = hit && hit.closest("#dzStage [data-oid]"); }
      if (o) startEdit(o.dataset.oid, true);
    });
    root.addEventListener("pointerdown", onDown);
    const wrap = $("#dzWrap", root);
    wrap.addEventListener("dragover", (e) => { e.preventDefault(); wrap.classList.add("drop"); });
    wrap.addEventListener("dragleave", () => wrap.classList.remove("drop"));
    wrap.addEventListener("drop", (e) => { e.preventDefault(); wrap.classList.remove("drop"); const at = $("#dzStage") ? toStage(e) : null; Array.from(e.dataTransfer.files || []).forEach((f) => addImageFile(f, at)); });
    window.addEventListener("resize", fit);
    root.addEventListener("scroll", (e) => {
      const el = e.target; if (!el || el === document || !el.classList) return;
      if (el.classList.contains("dz-sl") || el.classList.contains("dz-props")) return;
      if (el.scrollTop || el.scrollLeft) { el.scrollTop = 0; el.scrollLeft = 0; }
    }, true);
  }
  document.addEventListener("paste", onPaste);
  document.addEventListener("copy", (e) => onCopy(e, false));
  document.addEventListener("cut", (e) => onCopy(e, true));
  document.addEventListener("keydown", onKey, true);
  window.addEventListener("beforeunload", () => { if (S.open) flushAll(); });

    /* ===== P-One v1.3.0: shapes gallery, click-and-drag drawing, rotation, .pptx export ===== */
  /* Function declarations below intentionally replace the v1.2 ones of the same name (last declaration wins). */
  const SHP = {
    rect: { d: "M0 0H100V100H0Z", n: "Rectangle" },
    roundRect: { d: "M15 0H85Q100 0 100 15V85Q100 100 85 100H15Q0 100 0 85V15Q0 0 15 0Z", n: "Rounded rectangle" },
    ellipse: { d: "M0 50A50 50 0 1 0 100 50A50 50 0 1 0 0 50Z", n: "Oval" },
    triangle: { d: "M50 0L100 100H0Z", n: "Triangle" },
    rtTriangle: { d: "M0 0L100 100H0Z", n: "Right triangle" },
    diamond: { d: "M50 0L100 50L50 100L0 50Z", n: "Diamond" },
    pentagon: { d: "M50 0L100 38L81 100H19L0 38Z", n: "Pentagon" },
    hexagon: { d: "M25 0H75L100 50L75 100H25L0 50Z", n: "Hexagon" },
    octagon: { d: "M29 0H71L100 29V71L71 100H29L0 71V29Z", n: "Octagon" },
    parallelogram: { d: "M25 0H100L75 100H0Z", n: "Parallelogram" },
    trapezoid: { d: "M25 0H75L100 100H0Z", n: "Trapezoid" },
    plus: { d: "M35 0H65V35H100V65H65V100H35V65H0V35H35Z", n: "Plus" },
    star4: { d: "M50 0L62 38L100 50L62 62L50 100L38 62L0 50L38 38Z", n: "4-point star" },
    star5: { d: "M50 0L61 35H98L68 57L79 92L50 70L21 92L32 57L2 35H39Z", n: "5-point star" },
    chevron: { d: "M0 0H70L100 50L70 100H0L30 50Z", n: "Chevron" },
    homePlate: { d: "M0 0H75L100 50L75 100H0Z", n: "Pentagon arrow" },
    heart: { d: "M50 100C20 75 0 55 0 30C0 12 13 0 28 0C38 0 46 6 50 15C54 6 62 0 72 0C87 0 100 12 100 30C100 55 80 75 50 100Z", n: "Heart" },
    can: { d: "M0 12A50 12 0 0 1 100 12V88A50 12 0 0 1 0 88Z", d2: "M0 12A50 12 0 0 0 100 12", n: "Cylinder" },
    cube: { d: "M0 25L25 0H100V75L75 100H0Z", d2: "M0 25H75V100 M75 25L100 0", n: "Cube" },
    donut: { d: "M0 50A50 50 0 1 0 100 50A50 50 0 1 0 0 50Z M25 50A25 25 0 1 1 75 50A25 25 0 1 1 25 50Z", n: "Donut" },
    frame: { d: "M0 0H100V100H0Z M12 12V88H88V12Z", n: "Frame" },
    wedgeRectCallout: { d: "M0 0H100V70H45L20 100L25 70H0Z", n: "Callout" },
    rightArrow: { d: "M0 25H60V0L100 50L60 100V75H0Z", n: "Right arrow" },
    leftArrow: { d: "M100 25H40V0L0 50L40 100V75H100Z", n: "Left arrow" },
    upArrow: { d: "M25 100V40H0L50 0L100 40H75V100Z", n: "Up arrow" },
    downArrow: { d: "M25 0V60H0L50 100L100 60H75V0Z", n: "Down arrow" },
    leftRightArrow: { d: "M0 50L25 0V25H75V0L100 50L75 100V75H25V100Z", n: "Left-right arrow" },
    upDownArrow: { d: "M50 0L100 25H75V75H100L50 100L0 75H25V25H0Z", n: "Up-down arrow" },
    quadArrow: { d: "M50 0L65 15H57V43H85V35L100 50L85 65V57H57V85H65L50 100L35 85H43V57H15V65L0 50L15 35V43H43V15H35Z", n: "Quad arrow" },
    notchedRightArrow: { d: "M0 25H60V0L100 50L60 100V75H0L12 50Z", n: "Notched arrow" },
  };
  const GAL = {
    basic: ["rect", "roundRect", "ellipse", "triangle", "rtTriangle", "diamond", "pentagon", "hexagon", "octagon", "parallelogram", "trapezoid", "plus", "star4", "star5", "chevron", "homePlate", "heart", "can", "cube", "donut", "frame", "wedgeRectCallout"],
    arrows: ["rightArrow", "leftArrow", "upArrow", "downArrow", "leftRightArrow", "upDownArrow", "quadArrow", "notchedRightArrow"],
    lines: ["line", "arrow", "dblArrow", "dashLine"],
  };
  const LINE_N = { line: "Line", arrow: "Arrow", dblArrow: "Double arrow", dashLine: "Dashed line" };
  const LINE_I = { line: "M10 90L90 10", arrow: "M10 90L90 10 M60 10H90V40", dblArrow: "M10 90L90 10 M60 10H90V40 M10 60V90H40", dashLine: "M10 90L25 75 M37 63L52 48 M64 36L79 21" };
  const isNone2 = (c) => !c || c === "transparent" || c === "none";
  function galIcon(k) {
    if (LINE_I[k]) return `<svg viewBox="0 0 100 100"><path d="${LINE_I[k]}" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/></svg>`;
    const s = SHP[k]; return `<svg viewBox="-6 -6 112 112"><path d="${s.d}" fill="none" fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round"/></svg>`;
  }
  function recent() { try { return (JSON.parse(localStorage.getItem("p1_recent_shapes") || "[]") || []).filter((k) => SHP[k] || LINE_I[k]).slice(0, 10); } catch (_) { return []; } }
  function pushRecent(k) { try { const r = recent().filter((x) => x !== k); r.unshift(k); localStorage.setItem("p1_recent_shapes", JSON.stringify(r.slice(0, 10))); } catch (_) {} }
  const rad = (d) => ((d || 0) * Math.PI) / 180;
  function rotPt(cx, cy, lx, ly, deg) { const a = rad(deg), c = Math.cos(a), s = Math.sin(a); return { x: cx + lx * c - ly * s, y: cy + lx * s + ly * c }; }
  function lineSvg(o, a, interactive) {
    const ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1); const sw = o.width || 4; const L = 10 + sw * 3; const Wd = 6 + sw * 2; const col = o.color || "#111827";
    const head = (x, y, an) => { const bx = x - Math.cos(an) * L, by = y - Math.sin(an) * L; const px = Math.cos(an + Math.PI / 2) * Wd / 2, py = Math.sin(an + Math.PI / 2) * Wd / 2; return `<polygon points="${r1(x)},${r1(y)} ${r1(bx + px)},${r1(by + py)} ${r1(bx - px)},${r1(by - py)}" fill="${col}"/>`; };
    const endA = o.arrow !== false, startA = !!o.arrowStart;
    const ex = endA ? o.x2 - Math.cos(ang) * L * 0.8 : o.x2, ey = endA ? o.y2 - Math.sin(ang) * L * 0.8 : o.y2;
    const sx = startA ? o.x1 + Math.cos(ang) * L * 0.8 : o.x1, sy = startA ? o.y1 + Math.sin(ang) * L * 0.8 : o.y1;
    return `<svg class="dz-obj dz-line" ${a} viewBox="0 0 ${W} ${H}" style="opacity:${o.opacity == null ? 1 : o.opacity}"><line x1="${r1(sx)}" y1="${r1(sy)}" x2="${r1(ex)}" y2="${r1(ey)}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" ${o.dash ? 'stroke-dasharray="12 10"' : ""}/>${endA ? head(o.x2, o.y2, ang) : ""}${startA ? head(o.x1, o.y1, ang + Math.PI) : ""}${interactive ? `<line class="hit" ${a} x1="${o.x1}" y1="${o.y1}" x2="${o.x2}" y2="${o.y2}" stroke="transparent" stroke-width="${Math.max(18, sw + 12)}"/>` : ""}</svg>`;
  }
  function objHtml(o, interactive) {
    const a = interactive ? `data-oid="${o.id}"` : "";
    if (o.type === "line") return lineSvg(o, a, interactive);
    const rot = o.rot ? `;transform:rotate(${r1(o.rot)}deg)` : "";
    const base = `left:${r1(o.x)}px;top:${r1(o.y)}px;width:${r1(o.w)}px;height:${r1(o.h)}px;opacity:${o.opacity == null ? 1 : o.opacity}${rot}`;
    if (o.type === "image") return `<div class="dz-obj dz-img" ${a} style="${base};border-radius:${o.radius || 0}px"><img src="api/details/images/${o.imageId}" alt="" draggable="false"></div>`;
    if (o.type === "shape") {
      const sp = SHP[o.shape] || SHP.rect; const fill = isNone2(o.fill) ? "none" : o.fill; const st = isNone2(o.stroke) ? "none" : o.stroke; const sw = o.strokeWidth || 3;
      return `<div class="dz-obj dz-shape" ${a} style="${base}"><svg class="dz-shp" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${sp.d}" fill="${fill}" fill-rule="evenodd" stroke="${st}" stroke-width="${sw}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>${sp.d2 ? `<path d="${sp.d2}" fill="none" stroke="${st !== "none" ? st : "rgba(0,0,0,.28)"}" stroke-width="${st !== "none" ? sw : 1.5}" vector-effect="non-scaling-stroke"/>` : ""}</svg>${textHtml(o, interactive)}</div>`;
    }
    const fill = o.fill || "transparent"; const stroke = o.stroke && o.stroke !== "transparent" ? `border:${o.strokeWidth || 3}px solid ${o.stroke};` : "";
    const radius = o.type === "ellipse" ? "50%" : (o.radius || 0) + "px";
    return `<div class="dz-obj dz-${o.type}" ${a} style="${base};background:${fill};${stroke}border-radius:${radius}">${textHtml(o, interactive)}</div>`;
  }
  /* ---------- overlay (selection, rotated handles) ---------- */
  function overlayHtml(withHandles) {
    const sel = selected(); let h = "";
    const k = S.k || 1;
    sel.forEach((o) => {
      if (o.type === "line") { h += `<div class="dz-h ep" data-h="p1" data-oid="${o.id}" style="left:${o.x1}px;top:${o.y1}px"></div><div class="dz-h ep" data-h="p2" data-oid="${o.id}" style="left:${o.x2}px;top:${o.y2}px"></div>`; return; }
      h += `<div class="dz-selbox" style="left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px;${o.rot ? `transform:rotate(${o.rot}deg)` : ""}"></div>`;
      if (sel.length === 1 && withHandles) {
        const cx = o.x + o.w / 2, cy = o.y + o.h / 2, hw = o.w / 2, hh = o.h / 2;
        ["nw", "n", "ne", "e", "se", "s", "sw", "w"].forEach((hd) => {
          const lx = hd.includes("w") ? -hw : hd.includes("e") ? hw : 0; const ly = hd.includes("n") ? -hh : hd.includes("s") ? hh : 0;
          const p = rotPt(cx, cy, lx, ly, o.rot || 0);
          h += `<div class="dz-h ${hd}" data-h="${hd}" data-oid="${o.id}" style="left:${p.x}px;top:${p.y}px"></div>`;
        });
        const rp = rotPt(cx, cy, 0, -hh - 30 / k, o.rot || 0);
        h += `<div class="dz-h rot" data-h="rot" data-oid="${o.id}" title="${esc(t("dz_rotation"))}" style="left:${rp.x}px;top:${rp.y}px"></div>`;
      }
    });
    if (sel.length > 1) { const u = unionBox(sel); h += `<div class="dz-groupbox" style="left:${u.x}px;top:${u.y}px;width:${u.w}px;height:${u.h}px"></div>`; }
    return h;
  }
  function renderStage() {
    const st = $("#dzStage"); if (!st || !cur()) return;
    st.innerHTML = slideHtml(cur().data, true) + `<div class="dz-overlay">${overlayHtml(true)}<div id="dzGuides"></div><div id="dzMarquee" class="dz-marquee hidden"></div></div>`;
    $$(".dz-obj", st).forEach((el) => { if (S.sel.includes(el.dataset.oid)) el.classList.add("sel"); });
    const em = $("#dzEmpty"); if (em) { em.classList.toggle("hidden", objs().length > 0); em.innerHTML = `${ic("camera")}<b>${esc(t("dz_emptyTitle"))}</b><span>${esc(t("dz_emptyHint"))}</span>`; }
    const wrap = $("#dzWrap"); if (wrap) wrap.classList.toggle("drawing", !!S.tool);
    if (S.editing) { const el = $(`.dz-obj[data-oid="${S.editing}"] .dz-tin`, st); if (el) startEditEl(el, !!S.editSelAll); S.editSelAll = false; }
  }
  function liveUpdate() {
    const st = $("#dzStage"); if (!st) return;
    const canvas = $(".dz-canvas", st); if (!canvas) return;
    canvas.outerHTML = slideHtml(cur().data, true);
    $$(".dz-obj", st).forEach((el) => { if (S.sel.includes(el.dataset.oid)) el.classList.add("sel"); });
    const ov = $(".dz-overlay", st); const g = $("#dzGuides"); const gh = g ? g.innerHTML : "";
    if (ov) ov.innerHTML = overlayHtml(false) + `<div id="dzGuides">${gh}</div><div id="dzMarquee" class="dz-marquee hidden"></div>`;
  }
  /* ---------- toolbar + gallery ---------- */
  const TI = {
    select: '<svg viewBox="0 0 24 24"><path d="M5 3l14 8-6 2-3 6z"/></svg>',
    shapes: '<svg viewBox="0 0 24 24"><rect x="3" y="11" width="9" height="9" rx="1.5"/><circle cx="16.5" cy="7.5" r="4.5"/></svg>',
    pptx: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M9 18v-6h2.5a2 2 0 0 1 0 4H9"/></svg>',
  };
  function toolOn(kind, shape) { const x = S.tool; return !!x && x.kind === kind && (!shape || x.shape === shape); }
  function renderTools() {
    const el = $("#dzTools"); if (!el) return;
    const tb = (attr, icon, title, on, extra) => `<button class="dz-tb ${on ? "on" : ""} ${extra || ""}" ${attr} title="${esc(title)}">${icon}</button>`;
    el.innerHTML = `<div class="dz-group">${tb('data-dzx="select"', TI.select, t("dz_select") + " (V)", !S.tool)}${tb('data-dzx="tool" data-k="text"', SVG.text, t("dz_textbox") + " (T)", toolOn("text"))}
        ${tb('data-dzx="gal"', TI.shapes + `<span>${esc(t("dz_shapes"))}</span>` + '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>', t("dz_shapes"), toolOn("shape") || S.gal, "wide")}
        ${tb('data-dzx="tool" data-k="line" data-v="arrow"', SVG.line, t("dz_arrow") + " (L)", toolOn("line"))}${btn("addImage", SVG.image, t("dz_image"))}</div>
      <div class="dz-sep"></div>
      <div class="dz-group" id="dzAlign"><span class="dz-lbl">${esc(t("dz_align"))}</span>${btn("al", SVG.al, t("dz_alignLeft"))}${btn("ac", SVG.ac, t("dz_alignCenter"))}${btn("ar", SVG.ar, t("dz_alignRight"))}${btn("at", SVG.at, t("dz_alignTop"))}${btn("am", SVG.am, t("dz_alignMiddle"))}${btn("ab", SVG.ab, t("dz_alignBottom"))}${btn("dh", SVG.dh, t("dz_distH"))}${btn("dv", SVG.dv, t("dz_distV"))}</div>
      <div class="dz-sep"></div>
      <div class="dz-group">${btn("front", SVG.front, t("dz_front"))}${btn("back", SVG.back, t("dz_back"))}${btn("dup", SVG.dup, t("dz_duplicate") + " (Ctrl+D)")}${btn("del", SVG.del, t("delete") + " (Del)")}</div>
      <div class="dz-hint">${S.tool ? esc(t("dz_drawHint")) : `${ic("camera")} ${esc(t("dz_pasteHint"))}`}</div>
      ${tb('data-dzx="pptx"', TI.pptx + `<span>${esc(t("exportPptx"))}</span>`, t("exportPptx"), false, "wide")}
      ${S.gal ? galleryHtml() : ""}`;
    updateToolState();
  }
  function galleryHtml() {
    const cell = (k) => `<button data-dzx="pick" data-k="${k}" class="${(S.tool && (S.tool.shape === k || S.tool.v === k)) ? "on" : ""}" title="${esc(SHP[k] ? SHP[k].n : LINE_N[k])}">${galIcon(k)}</button>`;
    const r = recent();
    return `<div class="dz-gal" id="dzGal">${r.length ? `<div class="gl">${esc(t("dz_recent"))}</div><div class="gg">${r.map(cell).join("")}</div>` : ""}
      <div class="gl">${esc(t("dz_lines"))}</div><div class="gg">${GAL.lines.map(cell).join("")}</div>
      <div class="gl">${esc(t("dz_basic"))}</div><div class="gg">${GAL.basic.map(cell).join("")}</div>
      <div class="gl">${esc(t("dz_arrowsG"))}</div><div class="gg">${GAL.arrows.map(cell).join("")}</div></div>`;
  }
  function setTool(tool) { S.tool = tool; S.gal = false; if (S.editing) stopEdit(); renderTools(); const wrap = $("#dzWrap"); if (wrap) wrap.classList.toggle("drawing", !!tool); }
  function pickKey(k) {
    pushRecent(k);
    if (LINE_I[k]) setTool({ kind: "line", v: k });
    else setTool({ kind: "shape", shape: k });
  }
  async function exportPptx() {
    await flushAll();
    const a = document.createElement("a"); a.href = `api/details/${S.type}/${S.id}/pptx`; a.download = ""; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 300);
  }
  document.addEventListener("click", (e) => {
    if (!S.open) return;
    const b = e.target.closest("#dz [data-dzx]");
    if (!b) { if (S.gal && !e.target.closest("#dzGal")) { S.gal = false; renderTools(); } return; }
    e.stopPropagation();
    const x = b.dataset.dzx;
    if (x === "select") setTool(null);
    else if (x === "tool") setTool(toolOn(b.dataset.k, null) && b.dataset.k !== "line" ? null : { kind: b.dataset.k, v: b.dataset.v || null });
    else if (x === "gal") { S.gal = !S.gal; renderTools(); }
    else if (x === "pick") pickKey(b.dataset.k);
    else if (x === "pptx") exportPptx();
  });
  /* ---------- drawing ---------- */
  function newObjFor(tool, x, y, w, h) {
    if (tool.kind === "text") return { type: "text", x, y, w, h, text: "", fontSize: 32, color: "#111827", fill: "transparent" };
    if (tool.kind === "line") {
      const v = tool.v || "arrow";
      return { type: "line", x1: x, y1: y, x2: x + w, y2: y + h, color: "#111827", width: 4, arrow: v === "arrow" || v === "dblArrow", arrowStart: v === "dblArrow", dash: v === "dashLine" };
    }
    return { type: "shape", shape: tool.shape || "rect", x, y, w, h, fill: "#3b82f6", stroke: "transparent", strokeWidth: 3, color: "#ffffff", fontSize: 24, text: "" };
  }
  function drawGeom(o, d, pt, shift) {
    let dx = pt.x - d.start.x, dy = pt.y - d.start.y;
    if (o.type === "line") {
      if (shift) { const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4); const len = Math.hypot(dx, dy); dx = Math.cos(ang) * len; dy = Math.sin(ang) * len; }
      o.x1 = Math.round(d.start.x); o.y1 = Math.round(d.start.y); o.x2 = Math.round(d.start.x + dx); o.y2 = Math.round(d.start.y + dy); return;
    }
    if (shift) { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * m; dy = Math.sign(dy || 1) * m; }
    o.x = Math.round(Math.min(d.start.x, d.start.x + dx)); o.y = Math.round(Math.min(d.start.y, d.start.y + dy));
    o.w = Math.max(4, Math.round(Math.abs(dx))); o.h = Math.max(4, Math.round(Math.abs(dy)));
  }
  /* ---------- pointer ---------- */
  function onDown(e) {
    if (e.button !== 0) return;
    const stage = $("#dzStage"); if (!stage) return;
    const inWrap = e.target.closest("#dzWrap");
    if (S.tool && inWrap) {
      if (S.editing) stopEdit();
      e.preventDefault();
      S.drag = { mode: "draw", start: toStage(e), tool: S.tool, temp: null };
      document.addEventListener("pointermove", onMove);
      document.addEventListener("pointerup", onUp, { once: true });
      return;
    }
    if (!stage.contains(e.target)) {
      if (inWrap && S.sel.length) { if (S.editing) stopEdit(); S.sel = []; renderStage(); renderProps(); }
      return;
    }
    if (S.editing && e.target.closest(".dz-obj.editing")) return;
    if (S.editing) stopEdit();
    e.preventDefault();
    const pt = toStage(e);
    const hEl = e.target.closest(".dz-h");
    if (hEl) {
      const o = byId(hEl.dataset.oid); if (!o) return;
      snapshot();
      if (hEl.dataset.h === "rot") S.drag = { mode: "rotate", o, c: { x: o.x + o.w / 2, y: o.y + o.h / 2 } };
      else S.drag = { mode: "resize", h: hEl.dataset.h, o, start: pt, orig: clone(o), lines: snapLines([o.id]) };
    } else {
      const oEl = e.target.closest("[data-oid]");
      if (oEl) {
        const id = oEl.dataset.oid; const nowT = Date.now();
        if (S.lastDown && S.lastDown.id === id && nowT - S.lastDown.t < 450 && !e.shiftKey) { S.lastDown = null; startEdit(id, true); return; }
        S.lastDown = { id, t: nowT };
        if (e.shiftKey || e.ctrlKey || e.metaKey) { S.sel = S.sel.includes(id) ? S.sel.filter((x) => x !== id) : S.sel.concat(id); renderStage(); renderProps(); return; }
        if (!S.sel.includes(id)) S.sel = [id];
        const sel = selected();
        S.drag = { mode: "move", start: pt, origs: sel.map((o) => ({ o, c: clone(o) })), box: unionBox(sel), lines: snapLines(S.sel), moved: false };
        renderStage(); renderProps();
      } else {
        S.sel = e.shiftKey ? S.sel : []; renderStage(); renderProps();
        S.drag = { mode: "marquee", start: pt, base: S.sel.slice() };
      }
    }
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp, { once: true });
  }
  function onMove(e) {
    const d = S.drag; if (!d) return;
    const pt = toStage(e); let dx = pt.x - d.start.x, dy = pt.y - d.start.y;
    if (d.mode === "draw") {
      if (!d.temp) {
        if (Math.hypot(dx, dy) < 4) return;
        snapshot(); const o = newObjFor(d.tool, d.start.x, d.start.y, 1, 1); o.id = uid(); objs().push(o); d.temp = o; S.sel = [o.id];
      }
      drawGeom(d.temp, d, pt, e.shiftKey); liveUpdate(); return;
    }
    if (d.mode === "rotate") {
      let ang = (Math.atan2(pt.y - d.c.y, pt.x - d.c.x) * 180) / Math.PI + 90;
      if (e.shiftKey) ang = Math.round(ang / 15) * 15; else { const sn = Math.round(ang / 90) * 90; if (Math.abs(ang - sn) < 4) ang = sn; }
      d.o.rot = Math.round(((ang % 360) + 360) % 360); liveUpdate(); return;
    }
    if (d.mode === "move") {
      if (!d.moved && Math.hypot(dx, dy) < 2) return;
      if (!d.moved) { d.moved = true; snapshot(); }
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const sn = e.altKey ? { dx: 0, dy: 0 } : snapDelta({ x: d.box.x + dx, y: d.box.y + dy, w: d.box.w, h: d.box.h }, d.lines);
      dx += sn.dx; dy += sn.dy; showGuides(sn.gx, sn.gy);
      d.origs.forEach(({ o, c }) => { Object.assign(o, clone(c)); moveBy(o, Math.round(dx), Math.round(dy)); });
      liveUpdate();
    } else if (d.mode === "resize") {
      const o = d.o, c = d.orig;
      if (o.type === "line") {
        let x = pt.x, y = pt.y;
        if (e.shiftKey) { const ox = d.h === "p1" ? c.x2 : c.x1, oy = d.h === "p1" ? c.y2 : c.y1; const ang = Math.round(Math.atan2(y - oy, x - ox) / (Math.PI / 4)) * (Math.PI / 4); const len = Math.hypot(x - ox, y - oy); x = ox + Math.cos(ang) * len; y = oy + Math.sin(ang) * len; }
        if (d.h === "p1") { o.x1 = Math.round(x); o.y1 = Math.round(y); } else { o.x2 = Math.round(x); o.y2 = Math.round(y); }
      } else {
        const r = rad(-(c.rot || 0)); const lx = dx * Math.cos(r) - dy * Math.sin(r); const ly = dx * Math.sin(r) + dy * Math.cos(r);
        const hw = c.w / 2, hh = c.h / 2; const h = d.h;
        let x1 = -hw, x2 = hw, y1 = -hh, y2 = hh;
        if (h.includes("w")) x1 += lx; if (h.includes("e")) x2 += lx; if (h.includes("n")) y1 += ly; if (h.includes("s")) y2 += ly;
        const keep = (o.type === "image" && h.length === 2 && !e.shiftKey) || (o.type !== "image" && e.shiftKey && h.length === 2);
        if (keep) {
          const ratio = c.w / c.h; let w = Math.abs(x2 - x1), hh2 = Math.abs(y2 - y1);
          if (w / ratio > hh2) hh2 = w / ratio; else w = hh2 * ratio;
          if (h.includes("w")) x1 = x2 - w; else x2 = x1 + w;
          if (h.includes("n")) y1 = y2 - hh2; else y2 = y1 + hh2;
        }
        const nw = Math.max(10, Math.abs(x2 - x1)), nh = Math.max(10, Math.abs(y2 - y1));
        const ctr = rotPt(c.x + hw, c.y + hh, (x1 + x2) / 2, (y1 + y2) / 2, c.rot || 0);
        o.w = Math.round(nw); o.h = Math.round(nh); o.x = Math.round(ctr.x - nw / 2); o.y = Math.round(ctr.y - nh / 2);
      }
      liveUpdate();
    } else if (d.mode === "marquee") {
      const x = Math.min(pt.x, d.start.x), y = Math.min(pt.y, d.start.y), w = Math.abs(pt.x - d.start.x), h = Math.abs(pt.y - d.start.y);
      const m = $("#dzMarquee"); if (m) { m.classList.remove("hidden"); Object.assign(m.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" }); }
      const hit = objs().filter((o) => { const b = bbox(o); return b.x < x + w && b.x + b.w > x && b.y < y + h && b.y + b.h > y; }).map((o) => o.id);
      S.sel = Array.from(new Set(d.base.concat(hit)));
      $$("#dzStage .dz-obj").forEach((el) => el.classList.toggle("sel", S.sel.includes(el.dataset.oid)));
    }
  }
  function onUp() {
    document.removeEventListener("pointermove", onMove);
    const d = S.drag; S.drag = null; showGuides(null, null);
    if (!d) return;
    if (d.mode === "draw") {
      let o = d.temp;
      if (!o) {
        snapshot();
        const tool = d.tool; const p = d.start;
        if (tool.kind === "line") o = newObjFor(tool, p.x, p.y, 240, 0);
        else if (tool.kind === "text") o = newObjFor(tool, p.x, p.y - 30, 420, 70);
        else { const sq = ["ellipse", "star4", "star5", "octagon", "hexagon", "pentagon", "plus", "donut", "heart", "quadArrow", "diamond", "cube"].includes(tool.shape); const w = sq ? 160 : 220, h = sq ? 160 : 140; o = newObjFor(tool, p.x - w / 2, p.y - h / 2, w, h); }
        o.id = uid(); objs().push(o);
      } else if (o.type !== "line" && (o.w < 8 || o.h < 8)) { o.w = Math.max(o.w, 40); o.h = Math.max(o.h, 40); }
      S.sel = [o.id]; const wasText = o.type === "text";
      setTool(null); commit();
      if (wasText) setTimeout(() => startEdit(o.id, true), 30);
      return;
    }
    if (d.mode === "rotate") { commit(); return; }
    if (d.mode === "move" && !d.moved) { renderStage(); return; }
    if (d.mode === "marquee") { renderStage(); renderProps(); return; }
    commit();
  }
  /* ---------- props (shape + rotation) ---------- */
  function renderProps() {
    const el = $("#dzProps"); if (!el || !cur()) return;
    updateToolState();
    const sel = selected(); const o = sel[0];
    if (!sel.length) {
      el.innerHTML = `<div class="dz-ph">${esc(t("dz_slide"))}</div><div class="dz-pl">${esc(t("dz_background"))}</div>${swatches("bg", cur().data.bg)}<div class="dz-tip">${esc(t("dz_drawHint"))}\n\n${esc(t("dz_tips"))}</div>`;
      return;
    }
    const types = new Set(sel.map((x) => x.type));
    const boxy = (x) => x.type === "text" || x.type === "rect" || x.type === "ellipse" || x.type === "shape";
    const hasText = sel.some(boxy); const hasFill = sel.some(boxy);
    const isLine = types.size === 1 && types.has("line");
    let h = `<div class="dz-ph">${esc(sel.length > 1 ? t("dz_nSelected", { n: sel.length }) : o.type === "shape" ? ((SHP[o.shape] || {}).n || t("dz_t_rect")) : t("dz_t_" + o.type))}</div>`;
    if (hasFill) h += `<div class="dz-pl">${esc(t("dz_fill"))}</div>${swatches("fill", o.fill)}`;
    if (hasText) {
      h += `<div class="dz-pl">${esc(t("dz_textStyle"))}</div>${swatches("color", o.color)}
        <div class="dz-row"><button class="dz-tb sm" data-dz="fs" data-v="-4">A−</button><input type="number" class="dz-num-in" value="${o.fontSize || 28}" min="8" max="200" data-dzn="fontSize"><button class="dz-tb sm" data-dz="fs" data-v="4">A+</button></div>
        <div class="dz-row">${["bold", "italic", "underline"].map((k) => `<button class="dz-tb sm ${o[k] ? "on" : ""}" data-dz="toggle" data-p="${k}" style="${k === "bold" ? "font-weight:900" : k === "italic" ? "font-style:italic" : "text-decoration:underline"}">${k[0].toUpperCase()}</button>`).join("")}
        <span class="dz-vs"></span>${["left", "center", "right"].map((a) => `<button class="dz-tb sm ${(o.align || (o.type === "text" ? "left" : "center")) === a ? "on" : ""}" data-dz="prop" data-p="align" data-v="${a}">${a === "left" ? SVG.al : a === "center" ? SVG.ac : SVG.ar}</button>`).join("")}</div>
        <div class="dz-row">${["top", "middle", "bottom"].map((a) => `<button class="dz-tb sm ${(o.valign || (o.type === "text" ? "top" : "middle")) === a ? "on" : ""}" data-dz="prop" data-p="valign" data-v="${a}">${a === "top" ? SVG.at : a === "middle" ? SVG.am : SVG.ab}</button>`).join("")}</div>`;
    }
    if (types.has("rect") || types.has("ellipse") || types.has("image") || types.has("shape")) {
      h += `<div class="dz-pl">${esc(t("dz_border"))}</div>${swatches("stroke", o.stroke || "transparent")}
        <div class="dz-row"><span class="dz-mini">${esc(t("dz_thickness"))}</span><input type="range" min="1" max="20" value="${o.strokeWidth || 3}" data-dzn="strokeWidth"></div>`;
      if (types.has("rect") || types.has("image")) h += `<div class="dz-row"><span class="dz-mini">${esc(t("dz_radius"))}</span><input type="range" min="0" max="80" value="${o.radius || 0}" data-dzn="radius"></div>`;
    }
    if (isLine) {
      h += `<div class="dz-pl">${esc(t("dz_lineColor"))}</div>${swatches("color", o.color)}
        <div class="dz-row"><span class="dz-mini">${esc(t("dz_thickness"))}</span><input type="range" min="1" max="24" value="${o.width || 4}" data-dzn="width"></div>
        <div class="dz-row"><button class="dz-tb sm ${o.arrow !== false ? "on" : ""}" data-dz="toggleArrow">${esc(t("dz_arrowHead"))}</button><button class="dz-tb sm ${o.arrowStart ? "on" : ""}" data-dz="toggle" data-p="arrowStart">${esc(t("dz_arrowStart"))}</button><button class="dz-tb sm ${o.dash ? "on" : ""}" data-dz="toggle" data-p="dash">${esc(t("dz_dashed"))}</button></div>`;
    }
    h += `<div class="dz-row"><span class="dz-mini">${esc(t("dz_opacity"))}</span><input type="range" min="10" max="100" value="${Math.round((o.opacity == null ? 1 : o.opacity) * 100)}" data-dzn="opacity"></div>`;
    if (sel.length === 1 && o.type !== "line") {
      h += `<div class="dz-pl">${esc(t("dz_position"))}</div><div class="dz-xywh">${["x", "y", "w", "h"].map((k) => `<label><span>${k.toUpperCase()}</span><input type="number" value="${Math.round(o[k])}" data-dzn="${k}"></label>`).join("")}<label><span>°</span><input type="number" value="${Math.round(o.rot || 0)}" data-dzn="rot" title="${esc(t("dz_rotation"))}"></label></div>`;
      if (o.type === "image") h += `<button class="dz-btn sm" data-dz="resetImg" style="margin-top:8px">${esc(t("dz_fitSlide"))}</button>`;
    }
    el.innerHTML = h;
  }
  function setProp(p, v) {
    if (p === "bg") { snapshot(); cur().data.bg = v; commit(); return; }
    const sel = selected(); if (!sel.length) return;
    snapshot();
    sel.forEach((o) => {
      if (p === "fill" && (o.type === "line" || o.type === "image")) return;
      if (p === "color" || p === "fill" || p === "stroke" || p === "align" || p === "valign") o[p] = v;
      else if (p === "radius" && (o.type === "rect" || o.type === "image")) o.radius = v;
      else if (p === "width" && o.type === "line") o.width = v;
      else if (p === "strokeWidth" && o.type !== "line") o.strokeWidth = Math.max(1, Math.min(20, v));
      else if (p === "rot" && o.type !== "line") o.rot = Math.round(((v % 360) + 360) % 360);
      else if (p === "fontSize" && o.type !== "line" && o.type !== "image") o.fontSize = Math.max(8, Math.min(200, v));
      else if (p === "opacity") o.opacity = Math.max(0.1, Math.min(1, v));
      else if (["x", "y", "w", "h"].includes(p) && o.type !== "line") { o[p] = (p === "w" || p === "h") ? Math.max(10, v) : v; }
    });
    commit();
  }
  /* ---------- keys: T/R/O/L pick a drawing tool instead of dropping a default object ---------- */
  function onKey(e) {
    if (!S.open) return;
    const k = e.key; const ctrl = e.ctrlKey || e.metaKey;
    if (S.editing) {
      if (k === "Escape") { e.preventDefault(); const el = $(`#dzStage .dz-obj[data-oid="${S.editing}"] .dz-tin`); if (el) el.blur(); stopEdit(); }
      e.stopPropagation();
      return;
    }
    const tag = (document.activeElement || {}).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") { if (k === "Escape") document.activeElement.blur(); return; }
    e.stopPropagation();
    if (k === "Escape" && (S.tool || S.gal)) { e.preventDefault(); if (S.drag && S.drag.mode === "draw") return; setTool(null); return; }
    if (ctrl && k.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); return; }
    if (ctrl && (k.toLowerCase() === "y" || (k.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); redo(); return; }
    if (ctrl && k.toLowerCase() === "d") { e.preventDefault(); duplicate(); return; }
    if (ctrl && k.toLowerCase() === "a") { e.preventDefault(); S.sel = objs().map((o) => o.id); renderStage(); renderProps(); return; }
    if (ctrl && k.toLowerCase() === "s") { e.preventDefault(); flushAll(); return; }
    if (k === "Delete" || k === "Backspace") { if (S.sel.length) { e.preventDefault(); removeSel(); } return; }
    if (k === "Escape") { e.preventDefault(); if (S.sel.length) { S.sel = []; renderStage(); renderProps(); } else close(); return; }
    if (k.startsWith("Arrow") && S.sel.length) {
      e.preventDefault(); const st = e.shiftKey ? 10 : 1;
      if (!S.nudging) { snapshot(); S.nudging = true; } clearTimeout(S.nudgeT); S.nudgeT = setTimeout(() => { S.nudging = false; }, 600);
      selected().forEach((o) => moveBy(o, k === "ArrowLeft" ? -st : k === "ArrowRight" ? st : 0, k === "ArrowUp" ? -st : k === "ArrowDown" ? st : 0));
      commit(); return;
    }
    if (k === "Enter" && S.sel.length === 1) { e.preventDefault(); startEdit(S.sel[0], true); return; }
    if (k === "PageDown") { e.preventDefault(); goSlide(S.idx + 1); return; }
    if (k === "PageUp") { e.preventDefault(); goSlide(S.idx - 1); return; }
    if (ctrl || e.altKey) return;
    const lk = k.toLowerCase();
    if (lk === "t") { e.preventDefault(); setTool({ kind: "text" }); }
    else if (lk === "r") { e.preventDefault(); pickKey("rect"); }
    else if (lk === "o") { e.preventDefault(); pickKey("ellipse"); }
    else if (lk === "l") { e.preventDefault(); pickKey("arrow"); }
    else if (lk === "v") { e.preventDefault(); setTool(null); }
    else if (k === "?") { e.preventDefault(); help(); }
  }
  function goSlide(i) { if (S.editing) stopEdit(); S.tool = null; S.gal = false; S.idx = Math.max(0, Math.min(S.slides.length - 1, i)); S.sel = []; renderTools(); renderAll(); }

  window.P1Details = { open: (o) => { S.tool = null; S.gal = false; return open(o); }, close, isOpen: () => !!S.open, thumb, slideHtml, _state: S };
})();
