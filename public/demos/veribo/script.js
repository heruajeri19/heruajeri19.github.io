// script.js  -  PRISM / BOM Management frontend
// ===========================================================================
const API_BASE = (function () {
  try { const src = document.currentScript && document.currentScript.src; if (src) return src.slice(0, src.lastIndexOf("/") + 1); } catch (e) {}
  let p = window.location.pathname; if (!p.endsWith("/")) p = p.slice(0, p.lastIndexOf("/") + 1); return p;
})();
// ===========================================================================
// IDENTITY (AX Studio session)
// Resolved server-side from the internal.example.local JWT (see
// routes/whoami.js). Same-origin, so no CORS/preflight problem.
//   STORED in the database : IDENTITY.sso       e.g. "feri.scott"
//   SHOWN in the UI        : IDENTITY.fullName  e.g. "NATASHA ANGELINE HANSEN"
// ===========================================================================
let IDENTITY = { sso:"", fullName:"", department:"", email:"", userId:"", roles:[],
                 rosterName:"", rosterTeam:"", resolved:false, error:"" };
// Whatever gets written to added_by / recorded_by / uploaded_by. Empty string
// when identity could not be resolved -- the server then stamps "unknown"
// rather than silently attributing the action to someone else.
function currentUserSso(){ return IDENTITY.sso || ""; }
let ACCESS = { isAdmin:false, admins:[] };
async function initAccess(){
  const r = await api("GET","/api/whoami/access");
  ACCESS = { isAdmin: !!(r && r.ok && r.isAdmin), admins: (r && r.admins) || [] };
  document.body.classList.toggle("is-admin", !!ACCESS.isAdmin);
    // Rule page / view-only (Settings -> Access). The Rule menu item stays hidden until the server says yes.
    const me = await api("GET","/api/settings/me");
    ACCESS.rule = !!(me && me.ok && me.pages && me.pages.rule);
    ACCESS.canRecord = !!(me && me.ok && me.can_record);
    document.body.classList.toggle("rule-ok", ACCESS.rule);
    // v3.68: permission matrix -> body classes (perm-rule-edit, perm-sync-view, perm-sync-edit, perm-feedback, perm-pic ...)
    ACCESS.perm = (me && me.ok && me.perm) || {};
    ["rule_view","rule_edit","sync_view","sync_edit","feedback","pic"].forEach(function(p){ document.body.classList.toggle("perm-"+p.replace("_","-"), hasPerm(p)); });
  await loadSettings();
}
let SETTINGS = { rules_locked:false, team:"", updated_by:"", updated_at:"", values:{}, meta:{} };
async function loadSettings(){
  const s = await api("GET","/api/settings");
  if(s && s.ok) SETTINGS = { rules_locked:!!s.rules_locked, team:s.team||"", updated_by:s.updated_by||"", updated_at:s.updated_at||"", values:s.values||{}, meta:s.meta||{} };
  applySettings();
}
// Settings page field id -> setting key
const GEN_FIELDS = { setCrossDue:"crosscheck_due_days", setComposeDue:"compose_due_days", setSyncBefore:"sync_days_before", setSyncAfter:"sync_days_after", setErpBefore:"sync_erp_days_before", setErpKeep:"sync_erp_keep_days", setUnassigned:"record_unassigned", setNpdmDiv:"npdm_division", setNpdmPlant:"npdm_plant", setLiveRefresh:"model_refresh_seconds", setModelPageSize:"model_page_size", setShowStatuses:"crosscheck_show_statuses" };
function renderGeneralSettings(){
  const v=SETTINGS.values||{};
  Object.entries(GEN_FIELDS).forEach(([id,key])=>{ const el=document.getElementById(id); if(el) el.value = v[key]!=null ? v[key] : ""; });
  // v3.34: tick boxes <-> the hidden field that is saved with the other General settings ("ok,ng,pending,delayed,waiting")
  { const hid=document.getElementById("setShowStatuses");
    if(hid){
      if(!String(hid.value||"").trim()) hid.value="ok,ng,pending,delayed,waiting";       // nothing saved yet: every status is listed
      const boxes=Array.from(document.querySelectorAll("#setShowBoxes input[data-show]"));
      const names={ ok:"OK", ng:"NG", pending:"Pending", delayed:"Delayed", waiting:"Waiting for Release" };
      const note=()=>{
        const off=boxes.filter(b=>!b.checked).map(b=>names[b.getAttribute("data-show")]);
        const n=document.getElementById("setShowNote");
        if(n) n.textContent = !boxes.some(b=>b.checked) ? "Tick at least one status." : (off.length ? "Not listed: "+off.join(", ") : "Every status is listed.");
      };
      const on=new Set(String(hid.value).split(",").map(s=>s.trim().toLowerCase()).filter(Boolean));
      boxes.forEach(b=>{ b.checked=on.has(b.getAttribute("data-show")); b.onchange=()=>{ hid.value=boxes.filter(x=>x.checked).map(x=>x.getAttribute("data-show")).join(","); note(); }; });
      note();
    } }
  // Newest change among the General settings
  let last=null;
  Object.values(GEN_FIELDS).forEach(k=>{ const m=(SETTINGS.meta||{})[k]; if(m && m.updated_at && (!last || m.updated_at>last.updated_at)) last=m; });
  const gm=document.getElementById("setGenMeta"); if(gm) gm.textContent = last ? ("Last changed by "+last.updated_by+" at "+last.updated_at) : "";
  const btn=document.getElementById("setSaveBtn"); if(btn) btn.onclick = saveGeneralSettings;
    ["setSyncBefore","setSyncAfter"].forEach(id=>{ const e=document.getElementById(id); if(e) e.oninput=syncWindowPreview; });
      { const e=document.getElementById("setErpBefore"); if(e) e.oninput=erpWindowPreview; }
      erpWindowPreview();
    syncWindowPreview();
}
async function saveGeneralSettings(){
  const v=SETTINGS.values||{}; const errors=[]; let saved=0;
  for(const [id,key] of Object.entries(GEN_FIELDS)){
    const el=document.getElementById(id); if(!el) continue;
    const val=String(el.value||"").trim();
    if(val===String(v[key]??"")) continue;               // unchanged
    const res=await api("PUT","/api/settings/"+key,{ value:val });
    if(res && res.ok) saved++; else errors.push(res&&res.error ? res.error : key);
  }
  await loadSettings(); renderGeneralSettings();
    ["syncFrom","syncTo","syncErpFrom","syncErpTo"].forEach(id=>{ const e=document.getElementById(id); if(e) e.value=""; });   // sync window may have changed: the Sync dialog refills its dates
  if(errors.length) showToast(errors[0], false);
  else if(!saved) showToast("Nothing changed.", true);
  else { showToast("Settings saved.", true); if(DB_ON) await reloadModels(); }
}
function applySettings(){
  // v3.64: one server-backed default for Daily and Audit. A damaged value safely falls back to 50.
  const savedPageSize=parseInt((SETTINGS.values||{}).model_page_size,10);
  pageSize=[25,50,100].includes(savedPageSize)?savedPageSize:50;
  const pageSizeEl=document.getElementById("pgSize"); if(pageSizeEl) pageSizeEl.value=String(pageSize);
  scheduleModelLiveRefresh();   // v3.34: the interval is a Setting
  document.body.classList.toggle("rules-locked", !!SETTINGS.rules_locked);
  const b=document.getElementById("ruleLockBanner");
  if(b) b.innerHTML = isAdminUser()
    ? "&#128274; Rules are locked. As an admin you can still change everything."
    : "&#128274; Rules are locked. You can change "+(SETTINGS.team?("<b>"+esc(SETTINGS.team)+"</b> Part Number and Supply Type rules only"):"no rules (you are not in the PIC List)")+". Contact: <b>"+esc(adminContactText())+"</b>";
}
// While locked, a user may only touch rules belonging to their own team.
function canEditRule(r){
  if(isAdminUser() || !SETTINGS.rules_locked) return true;
  return !!SETTINGS.team && String(r.role||"").toUpperCase()===SETTINGS.team;
}
const LOCKED_ACTIONS = '<span class="rule-actions"><span class="rule-lock-ic" title="Locked. Only your own team\'s rules can be changed.">&#128274;</span></span>';
function renderSettings(){
  const t=document.getElementById("setLockToggle"), m=document.getElementById("setLockMeta");
  if(t){
    t.checked = !!SETTINGS.rules_locked;
    t.onchange = async ()=>{
      const want=t.checked;
      if(!confirm(want ? "Lock rules? Users will only be able to edit their own team's Part Number and Supply Type rules." : "Unlock rules? Everyone will be able to add and edit all rules.")){ t.checked=!want; return; }
      const res=await api("PUT","/api/settings/rules-lock",{ locked:want });
      if(!res || res.ok!==true){ t.checked=!want; showToast(res&&res.error?res.error:"Could not change the setting.", false); return; }
      await loadSettings(); renderSettings();
      showToast(want?"Rules locked.":"Rules unlocked.", true);
    };
  }
  if(m) m.textContent = SETTINGS.updated_by ? ("Last changed by "+SETTINGS.updated_by+" at "+SETTINGS.updated_at) : "";
  renderGeneralSettings();
}
function isAdminUser(){ return !!ACCESS.isAdmin; }
function hasPerm(k){ return !!(ACCESS.isAdmin || (ACCESS.perm && ACCESS.perm[k])); }   // v3.68: Settings -> Access matrix
function adminContactText(){
  if(!ACCESS.admins.length) return "an admin";
  return ACCESS.admins.map(x=> (x.name || x.sso) + (x.team ? " ("+x.team+")" : "")).join(", ");
}
function initialsOf(fullName){
  const parts = String(fullName||"").trim().split(/\s+/).filter(Boolean);
  if(!parts.length) return "?";
  if(parts.length===1) return parts[0].slice(0,2).toUpperCase();
  return (parts[0][0]+parts[1][0]).toUpperCase();
}
function renderProfile(state){
  const box=document.getElementById("profileBox"), av=document.getElementById("profileAvatar"), nm=document.getElementById("profileName");
  if(!box||!av||!nm) return;
  box.classList.remove("identity-pending","identity-error");
  if(state==="pending"){
    box.classList.add("identity-pending");
    av.textContent="\u00B7\u00B7"; nm.textContent="Signing in\u2026";
    box.title="Reading your identity from your AX Studio session\u2026"; return;
  }
  if(state==="error"){
    box.classList.add("identity-error");
    av.textContent="!"; nm.textContent="Not signed in";
    box.title=(IDENTITY.error||"Could not read your AX Studio session.")+
      "\nReload the page. Until this resolves, your actions are recorded as \"unknown\".";
    return;
  }
  const disp = IDENTITY.fullName || IDENTITY.rosterName || IDENTITY.sso || "Unknown";
  av.textContent = initialsOf(IDENTITY.fullName || IDENTITY.rosterName || IDENTITY.sso);
  if(IDENTITY.photoUrl){
    const img=new Image(); img.alt=""; img.className="avatar-img";
    img.onload=()=>{ av.textContent=""; av.appendChild(img); };   // initials stay if the photo fails
    img.src=IDENTITY.photoUrl;
  }
  nm.textContent = disp;
  const tm=document.getElementById("profileTeam"); if(tm) tm.textContent = IDENTITY.rosterTeam || "Guest";
  const bits=[];
  if(IDENTITY.sso) bits.push("SSO: "+IDENTITY.sso);
  if(IDENTITY.email) bits.push(IDENTITY.email);
  if(IDENTITY.department) bits.push(IDENTITY.department);
  if(IDENTITY.roles && IDENTITY.roles.length) bits.push("Roles: "+IDENTITY.roles.join(", "));
  if(IDENTITY.rosterName) bits.push("PIC roster: "+IDENTITY.rosterName+(IDENTITY.rosterTeam?" ("+IDENTITY.rosterTeam+")":""));
  else bits.push("Not in the PIC roster");
  box.title=bits.join("\n");
}
async function initIdentity(){
  renderProfile("pending");
  const res = await api("GET","/api/whoami");
  if(!res || !res.found || !res.identity || !res.identity.sso){
    IDENTITY = { sso:"", fullName:"", department:"", email:"", userId:"", roles:[],
                 rosterName:"", rosterTeam:"", resolved:false,
                 error:"Could not read your AX Studio session." };
    renderProfile("error"); return;
  }
  const i = res.identity;
  IDENTITY = { sso:i.sso||"", fullName:i.fullName||"", department:i.department||"",
               email:i.email||"", userId:i.userId||"",
               roles:Array.isArray(i.roles)?i.roles:[],
               rosterName:"", rosterTeam:"", resolved:true, error:"" };
  // Match against the PIC roster (nice-to-have; failure is not fatal).
  try{
    const r = await api("GET", `/api/whoami/roster?sso=${encodeURIComponent(IDENTITY.sso)}`);
    if(r && r.ok && r.found){ IDENTITY.rosterName=r.name||""; IDENTITY.rosterTeam=r.team||""; }
  }catch(_){}
  try{
    const p = await api("GET","/api/whoami/profile");
    if(p && p.ok){ if(!IDENTITY.fullName && p.fullName) IDENTITY.fullName=p.fullName; IDENTITY.photoUrl=p.photoUrl||""; }
  }catch(_){}
  renderProfile("ok");
}
function fillProfileMenu(){
  const s=(id,v)=>{ const e=document.getElementById(id); if(e) e.textContent=v; };
  s("pfName", IDENTITY.fullName || IDENTITY.rosterName || IDENTITY.sso || "Unknown");
  s("pfSso", IDENTITY.sso || "Not signed in");
  s("pfTeam", IDENTITY.rosterTeam || "Guest");
  s("pfRole", isAdminUser() ? "Admin" : "User");
}
const LABEL_MAP = { RIBBON:"PRINTING RIBBON", ID_LABEL:"ID LABEL", BOX_LABEL:"BOX LABEL", ENERGY_SET:"ENERGY LABEL SET", ENERGY_BOX:"ENERGY LABEL BOX" };
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const LABEL_GROUPS = ["Printing Ribbon","ID Label","Box Label","Energy Label Set","Energy Label Box"];
const ROLES = ["LABEL","MANUAL","BOX","PACKING"];
const ROLE_KEY = { LABEL:"label", MANUAL:"manual", BOX:"box", PACKING:"packing" };
const ROLE_UP = { label:"LABEL", manual:"MANUAL", box:"BOX", packing:"PACKING" };
const NOPIC_VALUE = "__NOPIC__", NOPIC_LABEL = "No PIC";
function picName(n){ return (n===NOPIC_VALUE) ? NOPIC_LABEL : n; }
function picValueFromLabel(label, teamList, priorRaw){
  let t = (label||"").trim();
  if(!t) return "";                                   // empty box = no one assigned
  if(t.toLowerCase()===NOPIC_LABEL.toLowerCase()) return NOPIC_VALUE;  // typed "No PIC"
  const suf=" (inactive)";
  if(t.toLowerCase().endsWith(suf)) t=t.slice(0,-suf.length).trim();   // strip the "(inactive)" tag if present
  const exact = teamList.find(n=>n===t); if(exact) return exact;       // exact name match
  const ci = teamList.find(n=>n.toLowerCase()===t.toLowerCase()); if(ci) return ci; // case-insensitive match
  if(priorRaw && priorRaw!==NOPIC_VALUE && priorRaw.toLowerCase()===t.toLowerCase()) return priorRaw; // unchanged inactive name
  return null; // not recognized — reject
}
const EDIT_SVG = '<svg viewBox="0 0 24 24"><path d="M4 20h4L18 10l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
const DUP_SVG = '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>';
const DEACT_SVG = '<svg viewBox="0 0 24 24"><path d="M12 3v9"/><path d="M7.5 6.5a7 7 0 1 0 9 0"/></svg>';
const REACT_SVG = '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 1 2.3 5.6"/><path d="M4 20v-4h4"/></svg>';
const DEL_SVG = '<svg viewBox="0 0 24 24"><path d="M5 7h14"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M6.5 7l.8 12a1 1 0 0 0 1 1h7.4a1 1 0 0 0 1-1l.8-12"/><path d="M10 11v6M14 11v6"/></svg>';
const SPIN_SVG = '<span class="btn-spin"></span>';
let mrEditId = null, mgEditId = null, rfEditId = null;
let mrShowInactive = false, mgShowInactive = false, rShowInactive = false;
let currentStage = "crosscheck";
let currentTeam = "LABEL";                       // LABEL | MANUAL
const TEAM_TITLE = { LABEL:"Label", MANUAL:"Manual", BOX:"Box", PACKING:"Packing", BOXPACK:"Box & Packing" };
// ===== v3.66: team/stage loading (PRISM cube from ux-polish.js) =====
// begin: returns a release function (or null when ux-polish.js is not loaded); end: call it when the load is finished.
function beginModelViewLoad(){
  try{ return (window.UXP && typeof window.UXP.hold==="function") ? window.UXP.hold() : null; }catch(_){ return null; }
}
function endModelViewLoad(release){
  try{ if(typeof release==="function") release(); }catch(_){}
}
function paintModelViewLoader(){
  return new Promise(function(resolve){
    if(typeof requestAnimationFrame==="function") requestAnimationFrame(function(){ resolve(); });
    else setTimeout(resolve, 0);
  });
}
// ===== end v3.66 loading =====
// ===========================================================================
// Box & Packing: one page (currentTeam = "BOXPACK"), two part pills.
//   bpPill       which team's parts are shown AND recorded
//   bpShowShared Shared table shown instead of the parts table
// Parts are cached per pill (key "id|BOX" / "id|PACKING").
// ===========================================================================
let bpPill = "BOX";
let bpShowShared = false;
const MMINFO_CACHE = {};
function isBP(){ return currentTeam==="BOXPACK"; }
function partsRole(){ return isBP() ? bpPill : currentTeam; }
function pkey(m){ return isBP() ? (m.id+"|"+bpPill) : m.id; }
function dropParts(m){
  if(!m) return;
  if(m.id!=null) [m.id, m.id+"|BOX", m.id+"|PACKING"].forEach(k=>{ delete partsCache[k]; delete MMINFO_CACHE[k]; });
  m.parts=null; m._mmInfo=undefined;
}
// Copies the selected pill's record state onto the model, so the existing
// Record button / gate code works unchanged.
function bpApplyPill(m){
  if(!isBP() || !m || !m.roles) return;
  const r=m.roles[bpPill]||{};
  m.can_record=!!r.can_record; m.viewer_recorded=!!r.viewer_recorded;
  m.recorded=!!r.recorded; m.recorded_at=r.recorded_at||null;
  m.role_pic=r.pic||""; m.role_applicable=!!r.applicable; m.role_inch_gap=!!r.inch_gap;
}
function bpInchTxt(m){ return (bpPill==="PACKING" && m && m.inch) ? ` at ${m.inch}"` : ""; }
function bpBlockedTitle(m){
  const team=TEAM_TITLE[bpPill]||bpPill;
  if(m.role_applicable===false) return `This model has no ${team.toLowerCase()} parts, so there is nothing to record for ${team}.`;
  if(m.not_in_mm) return `This model is not in Model Master, so it has no Device/Tool and no ${team} PIC can be matched.`;
  if(m.role_inch_gap) return `No ${team} PIC is assigned to Device/Tool ${m.device||"?"} / ${m.tool||"?"}${bpInchTxt(m)}, so this model cannot be recorded yet.\nAsk an admin to add one in PIC & Region (a row for this size, or "All other sizes").`;
  return `You are not an assigned ${team} PIC for Device/Tool ${m.device||"?"} / ${m.tool||"?"}${bpInchTxt(m)}, so you cannot record ${team} for this model.\nAssigned: ${m.role_pic||"(none)"}\nAsk one of them to record it, or add yourself in PIC & Region.`;
}
const BP_DIM_RE = /(\d+)[\sxX\u00D7_*-]+(\d+)[\sxX\u00D7_*-]+(\d+)/;

function bpSpecCell(p, g){
  const spec = String(p.technical_spec || "");
  if(g.missing || !spec) return { html: esc(spec || "\u2013"), cellClass: "" };
  const m = spec.match(BP_DIM_RE);
  if(!m) return { html: esc(spec), cellClass: p.diff ? "bp-diff" : "" };   // can't isolate -- fall back to whole-cell amber
  const before = spec.slice(0, m.index), match = m[0], after = spec.slice(m.index + match.length);
  const cls = p.diff ? "bp-dim-bad" : "bp-dim-ok";
  return { html: esc(before) + `<mark class="${cls}">${esc(match)}</mark>` + esc(after), cellClass: "" };
}
function sharedTableHtml(groups){
  if(!groups.length) return `<div class="bp-shared-empty">No shared parts on this model.<br>To link a Box part and a Packing part, give both of their Group Name rules the same <b>Shared Key</b> in Rule &rarr; Master &rarr; Group Name.</div>`;
  let rows="";
  groups.forEach(g=>{
    const list=g.parts.slice();
    if(!g.parts.some(p=>p.role==="BOX")) list.push({ role:"BOX", missing:true });
    if(!g.parts.some(p=>p.role==="PACKING")) list.push({ role:"PACKING", missing:true });
    list.sort((a,b)=> a.role===b.role ? 0 : (a.role==="BOX" ? -1 : 1));
    const flag = g.mismatch ? `<span class="bp-flag">&#9888; spec differs</span>`
               : (g.missing ? `<span class="bp-flag">&#9888; missing side</span>` : `<span class="bp-okflag">&#10003;</span>`);
    list.forEach((p,i)=>{
      const keyCell = i===0 ? `<td rowspan="${list.length}" class="bp-key">${esc(g.key)}${flag}</td>` : "";
      const tag=`<span class="bp-tag ${p.role==="BOX"?"b":"p"}">${p.role==="BOX"?"B":"P"}</span>`;
      if(p.missing) rows+=`<tr>${keyCell}<td>${tag}</td><td colspan="4" class="bp-missing">&mdash; missing on this model &mdash;</td></tr>`;
      else { const sc=bpSpecCell(p, g); rows+=`<tr>${keyCell}<td>${tag}</td><td>${esc(p.part_no||"\u2013")}</td><td>${esc(p.description||"\u2013")}</td><td${sc.cellClass?` class="${sc.cellClass}"`:""}>${sc.html}</td><td>${p.qty!=null?esc(p.qty):"\u2013"}</td></tr>`; }
    });
  });
  return `<table class="part-table bp-shared-tbl" style="width:100%;"><thead><tr><th>Key</th><th>Role</th><th>Part No</th><th>Description</th><th>Technical Spec</th><th>Qty</th></tr></thead><tbody>${rows}</tbody></table>`+
    `<div class="bp-note">Highlighted dimensions: green = match, red = differs. This is a self check only &mdash; it does not change OK/NG or block Record.</div>`;
}
function renderBpBar(m){
  const bar=document.getElementById("bpBar"), sbox=document.getElementById("bpSharedBox");
  const scroll=document.querySelector("#view-crosscheck .part-scroll");
  if(!bar || !sbox) return;
  if(!isBP()){ bar.hidden=true; sbox.hidden=true; if(scroll) scroll.hidden=false; return; }
  bar.hidden=false;
  bar.querySelectorAll("[data-bppill]").forEach(b=>{
    const r=b.getAttribute("data-bppill");
    b.classList.toggle("active", !bpShowShared && r===bpPill);
    const ap = m && m.roles && m.roles[r] ? m.roles[r].applicable : true;
    b.classList.toggle("empty", !ap);
    b.title = ap ? "" : `This model has no ${TEAM_TITLE[r].toLowerCase()} parts`;
  });
  const info=(m && m._mmInfo) || {}; const sh=info.shared||[];
  const warnN = info.shared_warn||0;
  const sBtn=document.getElementById("bpSharedBtn"), sDiv=document.getElementById("bpSharedDiv");
  // No shared groups on this model -> hide the button (and leave the Shared view if it was open).
  if(!sh.length && bpShowShared) bpShowShared=false;
  sBtn.hidden = !sh.length; if(sDiv) sDiv.hidden = !sh.length;
  document.getElementById("bpSharedCnt").textContent = sh.length;
  document.getElementById("bpSharedIcon").innerHTML = warnN ? "&#9888;" : "&#10003;";
  document.getElementById("bpSharedBadge").className = "bp-shared-badge " + (warnN ? "warn" : "ok");
  sBtn.title = warnN
    ? `${warnN} of ${sh.length} shared group(s) need a look (dimension differs or one side is missing). Click to compare.`
    : `All ${sh.length} shared group(s) match. Click to compare Box and Packing specs.`;
  sBtn.classList.toggle("active", bpShowShared);
  sbox.hidden=!bpShowShared; if(scroll) scroll.hidden=bpShowShared;
  if(bpShowShared) sbox.innerHTML=sharedTableHtml(sh);
}
function initBoxPack(){
  document.querySelectorAll("[data-bppill]").forEach(b=> b.addEventListener("click",()=>{
    bpPill=b.getAttribute("data-bppill"); bpShowShared=false;
    if(selectedModel) selectModel(selectedModel); else renderBpBar(null);
  }));
  const sb=document.getElementById("bpSharedBtn");
  if(sb) sb.addEventListener("click",()=>{ bpShowShared=!bpShowShared; renderBpBar(selectedModel); });
}
const SAMPLE_MODELS = [
  smodel("100MRGB94CK.AKRFLHX","KR","Tesya","2026-09-05","Delayed",partsNG()),
  smodel("32LB650B6LA.KEK9LJP","EK","Jordy","2026-09-09","Pending",partsOK()),
  smodel("55QNED70B6C.AEUJLDP","EU","Jordy","2026-09-24","Pending",partsOK()),
  smodel("43QNED70BSA.ATBFLJK","TB","Ruci","2026-09-30","Waiting for Release",partsOK()),
  smodel("24LB70003LA.KEUFLMP","EU","Jordy","2026-10-10","Pending",partsOK())
];
function smodel(suffix,buyer,pic,due,status,parts){ return { id:null, model_suffix:suffix, buyer_suffix:buyer, pic, pics:pic?[{name:pic,color:"grey"}]:[], due_date:due, status, parts, recorded:false }; }
function partsOK(){ return [
  { item:"PRINTING RIBBON",location:"LV1",pn:"AGX76958413",qty:1,supply:"Phantom",ok:true,remark:"" },
  { item:"ID LABEL",location:"LV1",pn:"MEZ69332402",qty:1,supply:"Assembly Pull",ok:true,remark:"" },
  { item:"BOX LABEL",location:"LV1",pn:"MEZ00736801",qty:1,supply:"Phantom",ok:true,remark:"" },
  { item:"ENERGY LABEL SET",location:"AAA",pn:"MEZ00913261",qty:1,supply:"Assembly Pull",ok:true,remark:"" } ]; }
function partsNG(){ return [
  { item:"PRINTING RIBBON",location:"LV1",pn:"AGX76958413",qty:1,supply:"Phantom",ok:true,remark:"" },
  { item:"ID LABEL",location:"LV1",pn:"MEZ00827505",qty:1,supply:"Assembly Pull",ok:false,remark:"Wrong PN - intentional (regional)" },
  { item:"BOX LABEL",location:"LV1",pn:"MEZ69346719",qty:1,supply:"Phantom",ok:true,remark:"" } ]; }
let MODELS = [];
let ROSTER = { LABEL:[], MANUAL:[], BOX:[], PACKING:[] };
let PIC = { compose:{}, crosscheck:{} };
let PICDT = { compose:{}, crosscheck:{} };
let DEVICE_TOOL_LIST = [];
// ===== v3.27 Packing by Inch: helpers (the same code as lib/pic-inch.js) =====
const INCH_MIN = 10, INCH_MAX = 200;

// One size ("55") or one range ("43-55"). Dashes and spaces are tidied: "43 - 55", "43\u201355" -> "43-55".
function inchParse(s) {
  const t = String(s == null ? "" : s).trim().replace(/[\u2013\u2014~]/g, "-").replace(/\s+/g, "");
  if (t === "") return { ok: false, error: "Type a size, e.g. 55 or 43-55" };
  let m = t.match(/^(\d{1,3})$/);
  if (m) {
    const n = +m[1];
    if (n < INCH_MIN || n > INCH_MAX) return { ok: false, error: "Size must be from " + INCH_MIN + " to " + INCH_MAX };
    return { ok: true, kind: "exact", lo: n, hi: n, text: String(n) };
  }
  m = t.match(/^(\d{1,3})-(\d{1,3})$/);
  if (m) {
    const a = +m[1], b = +m[2];
    if (a >= b) return { ok: false, error: "A range goes from small to large, e.g. 43-55" };
    if (a < INCH_MIN || b > INCH_MAX) return { ok: false, error: "Size must be from " + INCH_MIN + " to " + INCH_MAX };
    return { ok: true, kind: "range", lo: a, hi: b, text: a + "-" + b };
  }
  return { ok: false, error: "Use one size (55) or a range (43-55)" };
}

// "" (blank = All other sizes), the tidy text, or null when it is not a valid size.
function inchCanon(s) {
  const t = String(s == null ? "" : s).trim();
  if (t === "") return "";
  const p = inchParse(t);
  return p.ok ? p.text : null;
}

// Does this size clash with the OTHER rows of the same Tool? "" = fine, otherwise the reason.
// An exact size inside a range is allowed (the exact size wins). Two ranges may not overlap. A size may not be used twice.
function inchConflict(text, others) {
  const me = inchParse(text);
  if (!me.ok) return me.error;
  const list = others || [];
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    if (o === "" || o == null) continue;
    const p = inchParse(o);
    if (!p.ok) continue;
    if (p.text === me.text) return me.text + " is already used";
    if (p.kind === "range" && me.kind === "range" && me.lo <= p.hi && p.lo <= me.hi) return "overlaps " + p.text;
  }
  return "";
}

// byInch = { "": v, "55": v, "43-55": v }. Returns { key, value } or null.
function inchPick(byInch, inch) {
  const map = byInch || {};
  const keys = Object.keys(map);
  const n = Number(inch);
  if (inch != null && inch !== "" && isFinite(n) && n > 0) {
    for (let i = 0; i < keys.length; i++) {
      if (keys[i] === "") continue;
      const p = inchParse(keys[i]);
      if (p.ok && p.kind === "exact" && p.lo === n) return { key: keys[i], value: map[keys[i]] };
    }
    for (let i = 0; i < keys.length; i++) {
      if (keys[i] === "") continue;
      const p = inchParse(keys[i]);
      if (p.ok && p.kind === "range" && n >= p.lo && n <= p.hi) return { key: keys[i], value: map[keys[i]] };
    }
  }
  if (Object.prototype.hasOwnProperty.call(map, "")) return { key: "", value: map[""] };
  return null;
}

// The model's size: Model Master's Inch column first, otherwise the estimate from the model name (regexFn).
function inchOfModel(mmInch, modelName, regexFn) {
  const n = Number(mmInch);
  if (mmInch != null && String(mmInch).trim() !== "" && isFinite(n) && n > 0) return { inch: n, estimated: false };
  let r = null;
  try { r = (typeof regexFn === "function") ? regexFn(modelName) : null; } catch (_) { r = null; }
  const x = Number(r);
  return (r != null && r !== "" && isFinite(x) && x > 0) ? { inch: x, estimated: true } : { inch: null, estimated: true };
}

// Sort position of an Inch text: blank first, then by the smaller end, bad text last.
function inchSortKey(text) {
  if (!text) return -1;
  const p = inchParse(text);
  return p.ok ? p.lo : 100000000;
}

// One SSO from an Excel cell. Only the name.lastname form is accepted (no e-mail address, no spaces).
function ssoClean(v) {
  const t = String(v == null ? "" : v).trim();
  if (!t) return { sso: "", error: "" };
  if (t.indexOf("@") >= 0) return { sso: "", error: "Use the SSO only (name.lastname), without @example.local" };
  if (/\s/.test(t)) return { sso: "", error: "An SSO has no spaces (name.lastname)" };
  return { sso: t.toLowerCase(), error: "" };
}
function dtKey(device,tool,inch){ return device+"::"+tool+(inch?"::"+inch:""); }
function isDeviceToolRole(role){ return role==="BOX" || role==="PACKING"; }
let REGIONMAP = {};
let ALL_ROSTER = [];
let PIC_ROLES = [{ name:"LABEL", permanent:true }, { name:"MANUAL", permanent:true }, { name:"BOX", permanent:true }, { name:"PACKING", permanent:true }];
let PROD_SUFFIX = [];
let PROD_COMBO = [];
let DB_ON = false; let activeKpiFilter = "all"; let LAST_SYNC = null;
let currentPage = 1; let pageSize = 50;
let partsCache = {};
let selectedModel = null;
// Part 5: models whose Inch was regex-estimated (not found in Model Master),
// accumulated as the user opens models this session. Feeds the bell dropdown.
let REGEX_FALLBACK_MODELS = new Set();
function newModelFilters(){ return { suffix:"", buyer:new Set(), pic:new Set(), due:{from:null,to:null}, status:new Set(), dash:null }; }
const FILTERS = { compose:newModelFilters(), crosscheck:newModelFilters() };
let filters = FILTERS.crosscheck;
function useStageFilters(){ filters = FILTERS[currentStage] || FILTERS.crosscheck; }
let calView = new Date();
let HISTORY = []; let hCurrentPage = 1; let hPageSize = 50;
let histTab = "crosscheck"; let histCat = "ALL";
const histFilters = { model_suffix:new Set(), buyer_suffix:new Set(), category:new Set(), crosscheck_pic:new Set(), overall_result:new Set(), recorded_by:new Set() };
const histDue = { from:null, to:null };
let RULES = []; let rCurrentPage = 1; let rPageSize = 50;
let PART_GROUPS = [];
const RULE_COLS = ["group_name","part_no","parent_part_no","qty","part_desc","part_desc_exception","region","inch","inch_exception","model_name","model_name_exception","suffix","suffix_exception"];
let MASTER_ROLE = []; let mrPage = 1; let mrSize = 50;
let MASTER_GROUP = []; let mgPage = 1; let mgSize = 50;
let MASTER_SUPPLY = []; let sfPage = 1; let sfSize = 50;
let sfEditId = null; let sfShowInactive = false;
const SUPPLY_COLS = ["role","group_name","part_no","part_no_exception","parent_part_no","level","part_desc","part_desc_exception","parent_desc","specification","model_name","model_name_exception","suffix","suffix_exception","result_uit","result_supply","remark"];
// Which part row is expanded in the Part Number Information table (index
// within the current parts array), or null when all rows are collapsed.
let expandedPartIdx = null;
let currentMasterSub = "role";
const MROLE_COLS  = ["role","part_no","part_desc","part_desc_exception","parent_part_no","parent_desc","level","model_name","model_name_exception","suffix","suffix_exception","remark"];
const MGROUP_COLS = ["role","group_name","part_no","part_desc","part_desc_exception","parent_part_no","parent_desc","level","model_name","model_name_exception","suffix","suffix_exception","shared_key","remark"];
// Master -> Group Name: Shared Key only exists for BOX / PACKING rules.
const SHARED_KEY_ROLES = ["BOX","PACKING"];
function syncSharedField(){
  const f=document.getElementById("mgSharedField"), role=document.getElementById("mgRole");
  if(!f || !role) return;
  const on = SHARED_KEY_ROLES.includes(String(role.value||"").toUpperCase());
  f.hidden=!on;
  if(!on){ const i=document.getElementById("mgShared"); if(i) i.value=""; }
}
let bulkCtx = null; let bulkParsed = [];
let currentRole = "LABEL";
let picDirty = false;
let pendingOps = [];
const pmFilters = {};
function pmF(type){
  const k = type + "|" + currentRole;
  if(!pmFilters[k]) pmFilters[k] = { suffix:new Set(), region:new Set(), pic:new Set(), device:new Set(), tool:new Set() };
  return pmFilters[k];
}
const rgnFilters   = { suffix:new Set(), region:new Set() };
const rosFilters   = { team:new Set(), name:new Set(), sso:new Set(), active:new Set() };
const psufFilters  = { suffix_code:new Set(), production:new Set() };
const pcomboFilters= { combo:new Set(), production_site:new Set() };
// ===== Other Suffix Settings (global, not split by Compose/Crosscheck) =====
let SUFFIX_POSITIONS = [{ position:"5", label:"Suffix 5" }];
let SUFFIX_MAP = {};                 // position -> { code: {value, remark, updated_at} }
let currentSuffixPos = "5";
const ssFilters = {};                // position -> { code:Set, value:Set }
function ssF(pos){ if(!ssFilters[pos]) ssFilters[pos] = { code:new Set(), value:new Set() }; return ssFilters[pos]; }
let ssAddingPosition = false;        // true while the "+ Add suffix position" pill is in its editable state
let ssAddingNew = false;             // true while a new blank row is open in the Code table
function partResultText(p){ if(p.result) return p.result; return p.ok===false ? "NG" : "OK"; }
// Supply Type: the Result cell now summarises TWO independent checks
// (Part Number + Supply Type). The server sends combined_result +
// failed_checks; offline sample mode only has the legacy p.ok boolean.
function partCombined(p){
  if(p.combined_result) return { result:p.combined_result, failed:p.failed_checks||[] };
  const pn = p.result || (p.ok===false ? "NG" : "OK");
  return { result:pn, failed: pn==="NG" ? ["P/N"] : [] };
}
function resultCellHtml(p){
  const c = partCombined(p);
  // SVG, not "&#9656;" -- that character renders as a dot at 9px.
  const caret = `<span class="row-caret"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></span>`
  if(c.result==="OK")  return `<span class="result-cell"><span class="result-ok">&#10003;</span>${caret}</span>`;
  if(c.result==="NG"){
    const tags = (c.failed||[]).map(f=>`<span class="ng-tag">${esc(f)}</span>`).join("");
    return `<span class="result-cell"><span class="result-ng">&#10007;</span><span class="ng-word">NG</span>${tags}${caret}</span>`;
  }
  return `<span class="result-cell"><span class="result-unval" title="No matching rule found for this part">&ndash;</span>${caret}</span>`;
}
function fmtPair(a,b){ return [a,b].filter(x=>x!=null&&String(x).trim()!=="").join(" \u00B7 "); }
// ===========================================================================
// Batch H: sortable Part Number Info headers.
// Same click-cycle as the rule tables (asc -> desc -> none).
// Remarks is excluded -- it holds live text boxes, so "sort by whatever is
// typed" is not meaningful.
// ===========================================================================
const PT_COLS = [["item","Item"],["location","Location"],["pn","Part Number"],["tech_spec","Technical Spec"],["qty","Qty"],
                 ["uit","UIT"],["supply","Supply Type"],["result","Result"]];
// Worst first: a sort on Result should surface problems, not hide them.
const PT_RESULT_ORDER = { "NG":0, "UNVALIDATED":1, "OK":2 };
let ptSortCol=null, ptSortDir=null;
function ptSortKey(p, col){
  if(col==="result"){
    const c=partCombined(p);
    const rank=PT_RESULT_ORDER[c.result];
    // failed-check tags break ties, so NG[P/N] groups before NG[P/N,Supply]
    return (rank==null?3:rank) + "|" + (c.failed||[]).join(",");
  }
  return p[col];
}
function ptCmp(a,b){
  const sa=a==null?"":String(a).trim(), sb=b==null?"":String(b).trim();
  if(!sa&&!sb) return 0; if(!sa) return 1; if(!sb) return -1;
  const na=Number(sa), nb=Number(sb);
  if(!isNaN(na)&&!isNaN(nb)) return na===nb?0:(na<nb?-1:1);
  return sa.localeCompare(sb, undefined, { sensitivity:"base", numeric:true });
}
function ptSortRows(rows){
  if(!ptSortCol || !ptSortDir) return rows;
  return rows.slice().sort((x,y)=>{
    const kx=ptSortKey(x,ptSortCol), ky=ptSortKey(y,ptSortCol);
    const bx=(kx==null||String(kx).trim()===""), by=(ky==null||String(ky).trim()==="");
    if(bx&&by) return 0;
    if(bx) return 1;                 // blanks last in BOTH directions
    if(by) return -1;
    const c=ptCmp(kx,ky);
    return ptSortDir==="desc" ? -c : c;
  });
}
function ptRenderHead(){
  const table=document.querySelector(".part-scroll .part-table");
  const tr=table && table.querySelector("thead tr"); if(!tr) return;
  tr.innerHTML = PT_COLS.map(([col,label])=>{
    const sorted = ptSortCol===col && ptSortDir;
    const arrow = sorted ? (ptSortDir==="asc" ? "&#9650;" : "&#9660;") : "&#9650;";
    return `<th><span class="pt-name ${sorted?"sorted":""}" data-ptsort="${col}" title="Sort by ${esc(label)}">${esc(label)}<span class="pt-arrow">${arrow}</span></span></th>`;
  }).join("") + `<th>Remarks</th>`;
  tr.querySelectorAll("[data-ptsort]").forEach(el=> el.addEventListener("click",()=>{
    const col=el.getAttribute("data-ptsort");
    if(ptSortCol===col){
      ptSortDir = ptSortDir==="asc" ? "desc" : (ptSortDir==="desc" ? null : "asc");
      if(!ptSortDir) ptSortCol=null;
    } else { ptSortCol=col; ptSortDir="asc"; }
    if(selectedModel) selectModel(selectedModel);
  }));
}
// The expanded row: expected-vs-actual for both checks, side by side.
function partDetailHtml(p){
  const pnRes = p.result || "UNVALIDATED";
  const spRes = p.supply_result || "UNVALIDATED";
  const cls = r => r==="OK" ? "d-ok" : (r==="NG" ? "d-ng" : "d-unval");
  // "no matching rule" is amber, matching the Unvalidated state it explains.
  const NO_RULE = `<span class="d-norule">&mdash; no matching rule &mdash;</span>`;
  const pnExp = p.pn_expected
    ? esc(fmtPair(p.pn_expected.part_no || "(any)", p.pn_expected.qty ? ("Qty "+p.pn_expected.qty) : "") || "(any)")
    : NO_RULE;
  const pnAct = fmtPair(p.pn || "\u2013", p.qty!=null ? ("Qty "+p.qty) : "");
  // Technical Spec is a MATCHING CONDITION on the rule, not a pass/fail value
  // (see supplyContextMatches() in sync/npdm-validate.js) -- a part can never
  // be "NG because of spec" the way it can for UIT/Supply. So this line is
  // purely informational, and only shown at all when the matched rule
  // actually constrains it (blank specification = rule applies to any spec,
  // so there is nothing meaningful to display).
  const specVal = p.supply_expected ? (p.supply_expected.specification || "") : "";
  const specRow = specVal
    ? `<tr><td>Technical Spec</td><td class="d-unval">&ndash;</td><td>${esc(specVal)}</td><td>${esc(p.tech_spec || "\u2013")}</td></tr>`
    : "";
  const spExp = p.supply_expected
    ? esc(fmtPair("UIT " + (p.supply_expected.uit || "(any)"), p.supply_expected.supply || "(any)"))
    : NO_RULE;
  const spAct = fmtPair("UIT " + (p.uit || "\u2013"), p.supply || "\u2013");
  const spBad = !!(p.supply_failed && (p.supply_failed.uit || p.supply_failed.supply));
  const mark = bad => bad ? ` class="d-diff"` : "";
  return `<div class="part-detail-box"><table class="part-detail-tbl">
    <thead><tr><th style="width:110px;">Check</th><th style="width:90px;">Result</th><th>Expected</th><th>Actual</th></tr></thead>
    <tbody>
      <tr><td>Part Number</td><td class="${cls(pnRes)}">${pnRes}</td><td>${pnExp}</td><td${mark(pnRes==="NG")}>${esc(pnAct)}</td></tr>
      <tr><td>Supply Type</td><td class="${cls(spRes)}">${spRes}</td><td>${spExp}</td><td${mark(spBad)}>${esc(spAct)}</td></tr>
      ${specRow}
    </tbody></table></div>`;
}
// Open/close one part row's detail. Only one row is expanded at a time.
function togglePartDetail(idx, tr, p){
  const next = tr.nextElementSibling;
  if(next && next.classList.contains("part-detail")){
    next.remove(); tr.classList.remove("expanded"); expandedPartIdx = null; return;
  }
  document.querySelectorAll("#partTableBody tr.part-detail").forEach(el=> el.remove());
  document.querySelectorAll("#partTableBody tr.part-row").forEach(el=> el.classList.remove("expanded"));
  const det = document.createElement("tr");
  det.className = "part-detail";
  const td = document.createElement("td");
  td.colSpan = 9;                                   // Item..Remarks (+Technical Spec, +UIT)
  td.innerHTML = partDetailHtml(p);
  det.appendChild(td);
  tr.parentNode.insertBefore(det, tr.nextSibling);
  tr.classList.add("expanded");
  expandedPartIdx = idx;
}
async function api(method, url, body){
  try {
    const full = url.startsWith("http") ? url : (API_BASE + url.replace(/^\//, ""));
    const opt = { method, headers:{ "Content-Type":"application/json" } };
    if (body) opt.body = JSON.stringify(body);
    const r = await fetch(full, opt);
    // Any successful rule / Model Master change makes every stored part result outdated.
    if(method!=="GET" && r.ok && /^\/?api\/(rules|master|model-master\/import)/.test(url)) invalidateModelCache();
    let data = null; try { data = await r.json(); } catch(_) { data = null; }
    if (!r.ok) return Object.assign({ ok:false, error:(data && data.error) || `HTTP ${r.status}` }, data || {});
    return data;
  } catch(e){ return { ok:false, error:"Network error: " + e.message }; }
}
const VIEW_CACHE = {};
let MODELS_SIG = null;                 // signature of the last server reply for the current view
function viewKey(){ return currentStage+"|"+currentTeam; }
function rowsSig(rows){ try{ return JSON.stringify(rows); }catch(_){ return String(Date.now()); } }
function clearViewCache(){ Object.keys(VIEW_CACHE).forEach(k=> delete VIEW_CACHE[k]); }
// Rules decide every part result, so a rule change throws away all parts.
function invalidateModelCache(){
  clearViewCache();
  partsCache={};
  MODELS.forEach(m=>{ m.parts=null; m._mmInfo=undefined; });
}
// Called just BEFORE the stage/team changes, so the view being left is kept.
function saveViewState(){
  if(!DB_ON || MODELS_SIG==null) return;
  VIEW_CACHE[viewKey()] = { models:MODELS, parts:partsCache, sig:MODELS_SIG, lastSync:LAST_SYNC,
    page:currentPage, selSuffix: selectedModel ? selectedModel.model_suffix : null };
}
function modelsUrl(stage, team){ return (stage==="compose" ? "/api/models/compose" : "/api/models") + "?role=" + team; }
async function fetchModelsForStage(){
  const res=await api("GET", modelsUrl(currentStage, currentTeam));
  if(res&&res.db){ LAST_SYNC=res.lastSync||null; MODELS_SIG=rowsSig(res.rows||[]); MODELS=(res.rows||[]).map(r=>({ ...r, parts:null })); }
  else { MODELS=[]; MODELS_SIG=null; }
}
async function loadAll(){
  const health = await api("GET","/api/health");
  DB_ON = !!(health && health.npdmDb && health.npdmReachable && health.recordDb && health.recordReachable && health.ruleDb && health.ruleReachable);
  setDbIndicator(health);
  clearViewCache();
  if (DB_ON){
    const rg = await api("GET","/api/region"); REGIONMAP={}; if(rg&&rg.db) rg.rows.forEach(r=> REGIONMAP[r.buyer_suffix]=r.region||"");
    for (const type of ["compose","crosscheck"]){ const res=await api("GET",`/api/pic?type=${type}`); PIC[type]={}; if(res&&res.db) res.rows.forEach(r=>{ PIC[type][r.buyer_suffix]={ label:r.label||[], manual:r.manual||[], box:r.box||[], packing:r.packing||[], region:r.region||"", updated:r.updated_at||"\u2013" }; }); }
    const dtl=await api("GET","/api/model-master/device-tool"); DEVICE_TOOL_LIST=(dtl&&dtl.ok)?(dtl.rows||[]):[];
    for (const type of ["compose","crosscheck"]){ const res=await api("GET",`/api/pic-dt?type=${type}`); PICDT[type]={}; if(res&&res.ok) (res.rows||[]).forEach(r=>{ PICDT[type][dtKey(r.device,r.tool,r.inch)]={ device:r.device, tool:r.tool, inch:r.inch||"", box:r.box||[], packing:r.packing||[], updated:r.updated||"\u2013" }; }); }
    const rm=await api("GET","/api/pic-master"); ALL_ROSTER=(rm&&rm.db)?rm.rows:[]; refreshRosterLists();
    await loadPicRoles();
    await loadSuffixPositions(); await loadSuffixMap(currentSuffixPos);
    await fetchModelsForStage();
  } else {
    MODELS = JSON.parse(JSON.stringify(SAMPLE_MODELS));
    REGIONMAP = { KR:"KOREA", EK:"EU", EU:"EU", TB:"ASIA", DK:"CIS", MA:"MEA", US:"NA", WM:"SCA" };
    ALL_ROSTER = [ {id:1,team:"LABEL",name:"Natasha",sso:"feri.scott",active:true},{id:2,team:"LABEL",name:"Jordy",sso:"jerry.fitriani",active:true},{id:3,team:"MANUAL",name:"Adinda",sso:"alan.safitri",active:true},{id:4,team:"BOX",name:"Ruci",sso:"ruci.w",active:true},{id:5,team:"PACKING",name:"Tesya",sso:"tesya.p",active:true} ]; refreshRosterLists();
    PIC = { compose:{ EU:{label:["Natasha"],manual:[],box:[],packing:[],region:"EU",updated:"-"} }, crosscheck:{ EU:{label:["Jordy"],manual:[],box:[],packing:[],region:"EU",updated:"-"} } };
    PROD_SUFFIX = [ {suffix_code:"D",production:"LGEIN"}, {suffix_code:"H",production:"LGEKR"}, {suffix_code:"HX",production:"LGEKR DEV"} ];
    PROD_COMBO = [ {combo:"WGK",production_site:"IATEC"}, {combo:"TBK",production_site:"BUTTERFLY"} ];
  }
  setLastSync(LAST_SYNC); autoSurface();
}
function setStageBadge(){
  const badge=document.getElementById("stageBadge");
  if(badge){ badge.textContent = currentStage==="compose" ? "Compose" : "Crosscheck"; badge.className = "stage-badge "+(currentStage==="compose"?"compose":"crosscheck"); }
}
// Stage tab / team switch. Uses the stored copy when there is one.
async function switchModelView(){
  const loadToken=beginModelViewLoad();
  try{
    // Let the overlay paint before a cached view performs synchronous table work.
    await paintModelViewLoader();
    const key=viewKey(); const c=VIEW_CACHE[key];
    if(!DB_ON || !c){ await reloadModels(true); return; }
    setStageBadge();
    MODELS=c.models; partsCache=c.parts; MODELS_SIG=c.sig; LAST_SYNC=c.lastSync; setLastSync(LAST_SYNC);
    useStageFilters();
    ptSortCol=null; ptSortDir=null;
    currentPage=c.page||1; selectedModel=null;
    REGEX_FALLBACK_MODELS = new Set(MODELS.filter(m=>m._mmInfo && m._mmInfo.regex_fallback).map(m=>m.model_suffix));
    buildModelTable(); refreshNotifications();
    const rem = c.selSuffix ? MODELS.find(m=>m.model_suffix===c.selSuffix) : null;
    if(rem) await selectModel(rem); else { const first=visibleRows(); if(first.length) await selectModel(first[0]); else clearPartPanel(); }
    // This refresh is intentionally quiet and must not extend the blocking loader.
    backgroundRefresh(key);
  } finally {
    // Do not expose the previous team's part panel: selectModel has finished first.
    endModelViewLoad(loadToken);
  }
}
// Quietly asks the server for the latest list. Only redraws when it changed.
// Parts already loaded are kept (they depend on the BOM + rules, not on the list).
async function backgroundRefresh(key){
  const [stage, team]=key.split("|");
  const res=await api("GET", modelsUrl(stage, team));
  if(!res || !res.db) return;
  const sig=rowsSig(res.rows||[]);
  const isCurrent = viewKey()===key;
  const baseSig = isCurrent ? MODELS_SIG : (VIEW_CACHE[key] && VIEW_CACHE[key].sig);
  if(sig===baseSig) return;                                   // nothing changed
  const oldList = isCurrent ? MODELS : ((VIEW_CACHE[key]||{}).models || []);
  const old={}; oldList.forEach(m=> old[m.model_suffix]=m);
  const fresh=(res.rows||[]).map(r=>{ const o=old[r.model_suffix]; return { ...r, parts:o?o.parts:null, _mmInfo:o?o._mmInfo:undefined }; });
  if(!isCurrent){                                             // user already moved on: update the stored copy only
    if(VIEW_CACHE[key]) Object.assign(VIEW_CACHE[key], { models:fresh, sig, lastSync:res.lastSync||null });
    return;
  }
  const prevSel = selectedModel;   // v3.34
  const selSfx = prevSel ? prevSel.model_suffix : null;
  MODELS=fresh; MODELS_SIG=sig; LAST_SYNC=res.lastSync||null; setLastSync(LAST_SYNC);
  autoSurface(); buildModelTable(); refreshNotifications();
  const m = selSfx ? MODELS.find(x=>x.model_suffix===selSfx) : null;
  if(!m){ const first=visibleRows(); if(first.length) selectModel(first[0]); else clearPartPanel(); return; }
  const ae=document.activeElement;
  if(ae && ae.classList && ae.classList.contains("remark-input")){ selectedModel=m; bpApplyPill(m); updateRecordButton(m); }  // don't repaint while typing a remark
  else if(prevSel && selectedRowSig(prevSel) === selectedRowSig(m)){ selectedModel=m; bpApplyPill(m); }   // v3.34: this model did not change: keep its panel as it is (expanded part row, scroll, Judgement box)
  else selectModel(m);
}
// ===========================================================================
// LIVE MODEL REFRESH (v3.34)
// Keeps model statuses, PIC pills and the KPI cards current while several PICs work at the same time.
// Reuses backgroundRefresh(): nothing is redrawn when the list did not change, loaded parts are kept, and the open
// model's panel is repainted ONLY when that model itself changed. The interval is Settings > "Live refresh" (0 = off).
// ===========================================================================
const MODEL_LIVE_REFRESH_DEFAULT_S = 30;
let modelLiveRefreshTimer = null;
let modelLiveRefreshBusy = false;
let modelLiveRefreshWired = false;
function modelLiveRefreshMs(){
  const raw = (typeof SETTINGS === "object" && SETTINGS && SETTINGS.values) ? SETTINGS.values.model_refresh_seconds : undefined;
  const n = parseInt(raw, 10);
  if(!Number.isFinite(n)) return MODEL_LIVE_REFRESH_DEFAULT_S * 1000;   // not set yet / damaged: the default
  if(n <= 0) return 0;                                                  // 0 = off
  return Math.min(600, Math.max(10, n)) * 1000;
}
async function modelLiveRefreshTick(){
  if(modelLiveRefreshBusy || !DB_ON) return;                        // still refreshing / database off
  if(document.hidden) return;                                       // tab in the background
  const view = document.getElementById("view-crosscheck");
  if(!view || view.hidden) return;                                  // only while the model page is open
  const rb = document.getElementById("recordBtn");
  if(rb && rb.querySelector && rb.querySelector(".btn-spin")) return; // Compose is pulling the BOM / saving a record
  modelLiveRefreshBusy = true;
  try{ await backgroundRefresh(viewKey()); }
  catch(e){ console.error("[model-live-refresh]", e); }
  finally{ modelLiveRefreshBusy = false; }
}
function scheduleModelLiveRefresh(){
  if(modelLiveRefreshTimer){ clearTimeout(modelLiveRefreshTimer); modelLiveRefreshTimer = null; }
  const ms = modelLiveRefreshMs();
  if(!ms) return;                                                   // switched off in Settings
  modelLiveRefreshTimer = setTimeout(async function(){
    modelLiveRefreshTimer = null;
    try{ await modelLiveRefreshTick(); } finally { scheduleModelLiveRefresh(); }
  }, ms);
}
function startModelLiveRefresh(){
  if(!modelLiveRefreshWired){
    modelLiveRefreshWired = true;
    document.addEventListener("visibilitychange", function(){ if(!document.hidden && modelLiveRefreshMs()) modelLiveRefreshTick(); });   // catch up when you come back to the tab
  }
  scheduleModelLiveRefresh();
}
// Has the OPEN model changed? Compared on everything the part panel shows. parts / _mmInfo are kept from the old copy, and on
// Box & Packing bpApplyPill() rewrites a few top-level fields from roles[...] (roles itself IS compared), so those are left out there.
const SEL_SIG_BP_KEYS = new Set(["can_record","viewer_recorded","recorded","recorded_at","role_pic","role_applicable","role_inch_gap"]);
function selectedRowSig(m){
  const o = {};
  Object.keys(m || {}).sort().forEach(function(k){
    if(k === "parts" || k.charAt(0) === "_") return;
    if(isBP() && SEL_SIG_BP_KEYS.has(k)) return;
    o[k] = m[k];
  });
  try{ return JSON.stringify(o); }catch(_){ return "x" + Math.random(); }   // cannot compare: treat as changed
}
// keepOthers=true only when opening a view that has no stored copy yet.
// Every other caller (Record, Pull latest BOM, ...) wants ALL stored views
// thrown away, because the data behind them may have changed.
async function reloadModels(keepOthers){
  if(!keepOthers) clearViewCache();
  setStageBadge();
  if(DB_ON){ await fetchModelsForStage(); setLastSync(LAST_SYNC); }
  else { MODELS = JSON.parse(JSON.stringify(SAMPLE_MODELS)); }
  autoSurface();
  useStageFilters();               // Batch H: this stage's own filters
  ptSortCol=null; ptSortDir=null;  // Part sort does not carry across stages
  partsCache={}; selectedModel=null; currentPage=1;
  REGEX_FALLBACK_MODELS = new Set(); // stale until models are reselected, same lifecycle as partsCache
  buildModelTable(); refreshNotifications();
  const first=visibleRows(); if(first.length) await selectModel(first[0]); else clearPartPanel();
}
function clearPartPanel(){
  selectedModel=null;
  const banner=document.getElementById("overallBanner"), bt=document.getElementById("overallText");
  if(banner){ banner.className="overall-banner"; } if(bt) bt.textContent="";
  const ci=document.getElementById("mmCautionIcon"); if(ci){ ci.hidden=true; ci.title=""; }
  const ml=document.getElementById("metaLine"); if(ml) ml.innerHTML="";
  const body=document.getElementById("partTableBody"); if(body) body.innerHTML=`<tr class="empty-row"><td colspan="9">Select a model to view its parts.</td></tr>`;
  expandedPartIdx = null;
  const lc=document.getElementById("lastChecked"); if(lc) lc.textContent="Last checked: \u2013";
  updateRecordButton(null);
  renderBpBar(null);
}
function autoSurface(){
  const found = new Set(MODELS.map(m=>m.buyer_suffix).filter(Boolean)); const newOnes=[];
  found.forEach(sfx=>{ ["compose","crosscheck"].forEach(type=>{ if(!PIC[type][sfx]){ PIC[type][sfx]={label:[],manual:[],box:[],packing:[],region:REGIONMAP[sfx]||"",updated:"\u2013"}; newOnes.push(sfx); } }); if(!(sfx in REGIONMAP)) REGIONMAP[sfx]=""; });
  if(DB_ON && newOnes.length) api("POST","/api/pic/surface",{ suffixes:[...new Set(newOnes)] });
  // Device+Tool rows are not persisted just for existing -- they come fresh
  // from Model Master every load, so any combo not yet in PICDT just gets an
  // empty in-memory entry (a PUT only happens once a PIC is actually typed).
  ["compose","crosscheck"].forEach(type=>{
    DEVICE_TOOL_LIST.forEach(({device,tool})=>{
      const k=dtKey(device,tool);
      if(!PICDT[type][k]) PICDT[type][k]={ device, tool, box:[], packing:[], updated:"\u2013" };
    });
  });
}
function unassignedLabel(){ const s=new Set(); ["compose","crosscheck"].forEach(type=> Object.keys(PIC[type]).forEach(sfx=>{ const arr=PIC[type][sfx].label||[]; if(!arr.some(x=>(x||"").trim())) s.add(sfx); })); return [...s].sort(); }
function statusClass(s){ s=(s||"").toLowerCase(); if(s==="ok")return"ok"; if(s==="ng")return"ng"; if(s==="delayed")return"delayed"; if(s.indexOf("waiting")>=0)return"waiting"; return"pending"; }
function tierOf(m){ const s=(m.status||"").toLowerCase(); if(s==="delayed")return 0; if(s==="pending")return 1; if(s.indexOf("waiting")>=0)return 2; if(s==="ng")return 3; if(s==="ok")return 4; return 5; }
function defaultSort(list){ return list.slice().sort((a,b)=>{ const ta=tierOf(a),tb=tierOf(b); if(ta!==tb) return ta-tb; const da=a.due_date||"", db_=b.due_date||""; if(da!==db_) return da<db_?-1:1; return (a.model_suffix||"").localeCompare(b.model_suffix||""); }); }
function wild(value, query){ const v=String(value||""); const q=String(query||"").trim(); if(!q) return true; if(q.includes("*")||q.includes("_")){ const esc=q.replace(/[.+^${}()|[\]\\]/g,"\\$&").replace(/\*/g,".*").replace(/_/g,"."); try{ return new RegExp("^"+esc+"$","i").test(v); }catch{ return v.toLowerCase().includes(q.toLowerCase()); } } return v.toLowerCase().includes(q.toLowerCase()); }
function passesColumnFilters(m){
  if(filters.dash && !filters.dash.has(m.model_suffix)) return false;
  if(filters.suffix && !wild(m.model_suffix, filters.suffix)) return false;
  if(filters.buyer.size && !filters.buyer.has(m.buyer_suffix||"-")) return false;
  if(filters.pic.size && !filters.pic.has(m.pic||"(unassigned)")) return false;
  if(filters.due.from || filters.due.to){ const d=m.due_date; if(!d||d==="\u2013") return false; if(filters.due.from && d<filters.due.from) return false; if(filters.due.to && d>filters.due.to) return false; }
  if(filters.status.size && !filters.status.has(m.status||"-")) return false;
  return true;
}
// v3.15: NG KPI = Judgement NG
  function judgedNg(m){ const u=(typeof mlUnit==="function")?mlUnit(m):(m.method||null); return !!(u&&u.manual&&u.manual.checked&&u.manual.result==="NG"); }
  function passesKpi(m){ const s=(m.status||"").toLowerCase(); if(activeKpiFilter==="all") return true; if(activeKpiFilter==="ok") return s==="ok"; if(activeKpiFilter==="ng") return judgedNg(m); if(activeKpiFilter==="pending") return s==="pending"; if(activeKpiFilter==="delayed") return s==="delayed"; return true; }
function mainSearchMatch(m, term){
  if(!term) return true;
  if(term.includes("*")||term.includes("_")) return ["model_suffix","buyer_suffix","pic","status","due_date"].some(k=> wild(m[k]||"", term));
  return `${m.model_suffix} ${m.buyer_suffix} ${m.pic} ${m.status} ${m.due_date}`.toLowerCase().includes(term.toLowerCase());
}
function visibleRowsBase(){
  const term=((document.getElementById("listSearch")||{}).value||"").trim();
  const rows=MODELS.filter(m=>{ if(!passesKpi(m)) return false; if(!passesColumnFilters(m)) return false; if(!mainSearchMatch(m,term)) return false; return true; });
  return defaultSort(rows);
}
// Phase B: PIC column shows a stacked pill per assigned PIC, colored by approval/record.
function picPillsHtml(m){
  const pics = Array.isArray(m.pics) ? m.pics : [];
  if(pics.length){
    return `<div class="pic-pills">`+pics.map(p=>{
      const c=p.color||"grey";
      const tip = p.tip || (c==="green" ? "Recorded" : "Not recorded");
      const tag = p.role ? `<span class="bp-tag ${p.role==="BOX"?"b":"p"}">${p.role==="BOX"?"B":"P"}</span>` : "";
      return `<span class="pic-pill ${c}" title="${esc(tip)}">${tag}${esc(p.name)}</span>`;
    }).join("")+`</div>`;
  }
  if(m.pic && m.pic.trim()){
    return `<div class="pic-pills">`+String(m.pic).split(",").map(n=>`<span class="pic-pill grey">${n.trim()}</span>`).join("")+`</div>`;
  }
  const tip = m.not_in_mm ? "Not in Model Master (no Device/Tool), so no PIC can be matched."
            : (isBP() ? "Please add a Box/Packing PIC for this Device/Tool!" : "Please add PIC for this buyer suffix!");
  return `<span class="pic-unassigned" data-goto-suffix="${m.buyer_suffix}">&#9888; Unassigned<span class="tip">${tip}</span></span>`;
}
function buildModelTable(){
  // A crosschecker is not the model's PIC -- they are often not in the BOM at all -- so the column is named for whoever the stage actually tracks.
  const picLbl=document.getElementById("modelPicColLabel");
  if(picLbl) picLbl.textContent = (currentStage==="compose") ? "PIC" : "Crosschecker";
  const apBtn=document.getElementById("refreshApprovalBtn"); if(apBtn) apBtn.hidden = (currentStage!=="compose");
  const tbody=document.getElementById("modelTableBody"); tbody.innerHTML="";
  const all=visibleRows(); const total=all.length;
  const totalPages=Math.max(1,Math.ceil(total/pageSize));
  if(currentPage>totalPages) currentPage=totalPages; if(currentPage<1) currentPage=1;
  const start=(currentPage-1)*pageSize; const pageRows=all.slice(start,start+pageSize);
  if(!total){ const msg = MODELS.length===0 ? (currentStage==="compose" ? "No Working (Compose) models. Sync from NPDM to pull Working-state models." : "No models yet. Click <b>Sync (NPDM)</b> to pull models from NPDM.") : "No models match this filter/search."; tbody.innerHTML=`<tr class="empty-row"><td colspan="5">${msg}</td></tr>`; updateKPIs(); updatePagination(total,0,totalPages); refreshFilterIcons(); return; }
  const selSfx = selectedModel ? selectedModel.model_suffix : null;
  tbody.innerHTML = pageRows.map(m=>
    `<tr data-suffix="${esc(m.model_suffix)}"${m.model_suffix===selSfx?' class="selected"':""}>`+
    `<td title="${esc(m.model_suffix)}">${m.model_suffix}</td><td>${m.buyer_suffix||"\u2013"}</td><td>${picPillsHtml(m)}</td><td>${m.due_date||"\u2013"}</td><td><span class="badge ${statusClass(m.status)}">${m.status}</span></td></tr>`
  ).join("");
  wireModelTableOnce(tbody);
  updateKPIs(); updatePagination(total,pageRows.length,totalPages); refreshFilterIcons();
}
function wireModelTableOnce(tbody){
  if(tbody._wired) return; tbody._wired=true;
  tbody.addEventListener("click",(e)=>{
    if(e.target.closest(".pic-unassigned")){ e.stopPropagation(); openPic(currentStage==="compose"?"compose":"crosscheck"); return; }
    const tr=e.target.closest("tr[data-suffix]"); if(!tr) return;
    const m=MODELS.find(x=>x.model_suffix===tr.getAttribute("data-suffix"));
    if(m) selectModel(m);
  });
}
function updateKPIs(){
  let ok=0,ng=0,pend=0,delayed=0;
  MODELS.forEach(m=>{ const s=(m.status||"").toLowerCase(); if(s==="ok")ok++; if(judgedNg(m))ng++; if(s==="delayed")delayed++; else if(s==="pending")pend++; });
  document.getElementById("kpiTotal").textContent=MODELS.length; document.getElementById("kpiOk").textContent=ok; document.getElementById("kpiNg").textContent=ng; document.getElementById("kpiPending").textContent=pend; document.getElementById("kpiDelayed").textContent=delayed;
}
function updatePagination(total,shown,totalPages){
  const info=document.getElementById("pgInfo");
  if(total===0) info.textContent=`Showing 0 of ${MODELS.length} entries`; else { const start=(currentPage-1)*pageSize+1; info.textContent=`Showing ${start} to ${start+shown-1} of ${total} entries`; }
  const pl=document.getElementById("pgPages"); if(pl) pl.textContent=`Page ${currentPage} of ${totalPages}`;
  const prev=document.getElementById("pgPrev"),next=document.getElementById("pgNext"); if(prev) prev.disabled=currentPage<=1; if(next) next.disabled=currentPage>=totalPages;
}
function distinctValues(col){ const vals=new Set(); MODELS.forEach(m=>{ if(col==="buyer") vals.add(m.buyer_suffix||"-"); else if(col==="pic") vals.add((m.pic&&m.pic.trim())?m.pic:"(unassigned)"); else if(col==="status") vals.add(m.status||"-"); }); return [...vals].sort(); }
function colIsActive(col){ if(col==="suffix") return !!filters.suffix; if(col==="due") return !!(filters.due.from||filters.due.to); return filters[col]&&filters[col].size>0; }
function refreshFilterIcons(){ document.querySelectorAll(".model-table .th-ic").forEach(ic=> ic.classList.toggle("active", colIsActive(ic.getAttribute("data-fic")))); }
function closeColPop(){ const p=document.getElementById("colpop"); p.classList.remove("show","wide"); p.innerHTML=""; p.onclick=null; }
function ymd(d){ const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; }
function renderCalendarG(pop, range, onApply){
  const y=calView.getFullYear(), mo=calView.getMonth();
  const first=new Date(y,mo,1); const startDow=first.getDay();
  const daysInMonth=new Date(y,mo+1,0).getDate(); const prevDays=new Date(y,mo,0).getDate();
  let cells=[];
  for(let i=0;i<startDow;i++){ const d=prevDays-startDow+1+i; cells.push({day:d,other:true,date:ymd(new Date(y,mo-1,d))}); }
  for(let d=1;d<=daysInMonth;d++){ cells.push({day:d,other:false,date:ymd(new Date(y,mo,d))}); }
  while(cells.length%7!==0){ const d=cells.length-(startDow+daysInMonth)+1; cells.push({day:d,other:true,date:ymd(new Date(y,mo+1,d))}); }
  const from=range.from, to=range.to;
  const dow=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(x=>`<div class="cal-dow">${x}</div>`).join("");
  const grid=cells.map(c=>{ let cls="cal-day"; if(c.other) cls+=" other"; if(from&&to&&c.date>=from&&c.date<=to) cls+=" in-range"; if(c.date===from||c.date===to) cls+=" endpoint"; return `<div class="${cls}" data-date="${c.date}">${c.day}</div>`; }).join("");
  const selTxt = (from||to) ? `Selected: ${from||"…"} → ${to||"…"}` : "Click a start date, then an end date";
  pop.innerHTML =
    `<div class="cal-head"><button class="cal-nav" id="calPrev">&#8249;</button><span class="cal-title">${MONTHS[mo]} ${y}</span><button class="cal-nav" id="calNext">&#8250;</button></div>`+
    `<div class="cal-grid">${dow}${grid}</div><div class="cal-selection">${selTxt}</div>`+
    `<div class="foot"><button id="cpClear">Clear</button><button class="apply" id="cpApply">Apply</button></div>`;
  pop.querySelector("#calPrev").addEventListener("click",(e)=>{ e.stopPropagation(); calView=new Date(y,mo-1,1); renderCalendarG(pop, range, onApply); });
  pop.querySelector("#calNext").addEventListener("click",(e)=>{ e.stopPropagation(); calView=new Date(y,mo+1,1); renderCalendarG(pop, range, onApply); });
  pop.querySelectorAll(".cal-day").forEach(el=> el.addEventListener("click",(e)=>{ e.stopPropagation(); const dt=el.getAttribute("data-date"); if(!range.from || (range.from && range.to)){ range.from=dt; range.to=null; } else { if(dt<range.from){ range.to=range.from; range.from=dt; } else range.to=dt; } renderCalendarG(pop, range, onApply); }));
  pop.querySelector("#cpApply").addEventListener("click",(e)=>{ e.stopPropagation(); closeColPop(); onApply(); });
  pop.querySelector("#cpClear").addEventListener("click",(e)=>{ e.stopPropagation(); range.from=null; range.to=null; closeColPop(); onApply(); });
}
function renderCalendar(pop){ renderCalendarG(pop, filters.due, ()=>{ currentPage=1; buildModelTable(); }); }
function openColPop(iconEl, col){
  closeColPop(); const pop=document.getElementById("colpop");
  pop.onclick = (e)=> e.stopPropagation();
  if(col==="due"){ pop.classList.add("wide"); calView = filters.due.from ? new Date(filters.due.from) : new Date(); positionPop(pop, iconEl); renderCalendar(pop); return; }
  if(col==="suffix"){
    pop.innerHTML=`<input type="text" id="cpText" placeholder="Search model... (* and _ ok)" value="${(filters.suffix||"").replace(/"/g,"&quot;")}"/><div class="hint">Wildcards: * (any), _ (one)</div><div class="foot"><button id="cpClear">Clear</button><button class="apply" id="cpApply">Apply</button></div>`;
    const ti=document.getElementById("cpText");
    positionPop(pop, iconEl, ()=>{ if(ti) ti.focus(); });
    // Model Suffix is a free-text wildcard box, not a checkbox list, so Enter
    // simply applies what was typed -- same keystroke, same expectation.
    const applySuffix=()=>{ filters.suffix=(document.getElementById("cpText").value||"").trim(); currentPage=1; closeColPop(); buildModelTable(); };
    if(ti) ti.addEventListener("keydown",(e)=>{ if(e.key==="Enter"){ e.preventDefault(); applySuffix(); } });
    document.getElementById("cpApply").addEventListener("click", applySuffix);
    document.getElementById("cpClear").addEventListener("click",()=>{ filters.suffix=""; currentPage=1; closeColPop(); buildModelTable(); });
    return;
  }
  const vals=distinctValues(col); const sel=filters[col];
  // Batch I: every column gets a search box now -- Status used to have none.
  pop.innerHTML =
    `<input type="text" class="filter-search" id="cpSearch" placeholder="Search ${col}..."/>`+
    `<div class="list" id="cpList">${vals.map(v=>`<label class="opt"><input type="checkbox" value="${String(v).replace(/"/g,"&quot;")}" ${sel.has(v)?"checked":""}/> ${v}</label>`).join("")||'<div class="hint">No values</div>'}</div>`+
    `<div class="foot"><button id="cpClear">Clear</button><button class="apply" id="cpApply">Apply</button></div>`;
  const search=document.getElementById("cpSearch");
  positionPop(pop, iconEl, ()=>{ if(search) search.focus(); });
  const applyChecked=()=>{ filters[col]=new Set([...pop.querySelectorAll("#cpList input:checked")].map(i=>i.value)); currentPage=1; closeColPop(); buildModelTable(); };
  if(search){
    search.addEventListener("input",()=>{ const t=search.value.trim().toLowerCase(); pop.querySelectorAll("#cpList .opt").forEach(opt=>{ opt.style.display = opt.textContent.toLowerCase().includes(t) ? "" : "none"; }); });
    wireFilterEnter(search, vals, (s)=>{ filters[col]=s; currentPage=1; closeColPop(); buildModelTable(); }, applyChecked);
  }
  document.getElementById("cpApply").addEventListener("click", applyChecked);
  document.getElementById("cpClear").addEventListener("click",()=>{ filters[col]=new Set(); currentPage=1; closeColPop(); buildModelTable(); });
}
function positionPop(pop, iconEl, onVisible){
  pop.classList.add("show");
  const r=iconEl.getBoundingClientRect();
  pop.style.visibility="hidden";
  requestAnimationFrame(()=>{
    let left=r.left+window.scrollX; const pw=pop.offsetWidth;
    if(left+pw>window.scrollX+window.innerWidth-10) left=window.scrollX+window.innerWidth-pw-10;
    pop.style.left=Math.max(8,left)+"px";
    pop.style.top=(r.bottom+window.scrollY+6)+"px";
    pop.style.visibility="visible";
    // One more frame: the click that opened this filter is still bubbling and
    // would otherwise pull focus straight back out.
    if(onVisible) requestAnimationFrame(onVisible);
  });
}
// Batch I: one behaviour for every filter search box.
//   Enter with text  -> select every value CONTAINING that text
//   Enter when blank -> just apply whatever is ticked
// Returns a Set, or null when the box was blank.
function enterSelectValues(values, typed){
  const t=String(typed||"").trim().toLowerCase();
  if(!t) return null;
  return new Set(values.filter(v=> String(v).toLowerCase().includes(t)));
}
// Wires the shared Enter behaviour onto a filter's search input.
//   inputEl  the search box
//   values   every value shown in the list
//   onPick   called with a Set when Enter selects matches
//   onApply  called when Enter is pressed with the box empty
function wireFilterEnter(inputEl, values, onPick, onApply){
  if(!inputEl) return;
  inputEl.addEventListener("keydown",(e)=>{
    if(e.key!=="Enter") return;
    e.preventDefault();
    const s=enterSelectValues(values, inputEl.value);
    if(s) onPick(s); else onApply();
  });
}
function openChecklistFilter(iconEl, colLabel, values, selectedSet, applyCb){
  closeColPop(); const pop=document.getElementById("colpop"); pop.onclick=(e)=>e.stopPropagation();
  pop.innerHTML =
    `<input type="text" class="filter-search" id="clSearch" placeholder="Search ${colLabel}..."/>`+
    `<div class="list" id="clList">${values.map(v=>`<label class="opt"><input type="checkbox" value="${String(v).replace(/"/g,"&quot;")}" ${selectedSet.has(v)?"checked":""}/> ${v}</label>`).join("")||'<div class="hint">No values</div>'}</div>`+
    `<div class="foot"><button id="clClear">Clear</button><button class="apply" id="clApply">Apply</button></div>`;
  const search=document.getElementById("clSearch");
  positionPop(pop, iconEl, ()=>{ if(search) search.focus(); });
  const apply=()=>{ const s=new Set([...pop.querySelectorAll("#clList input:checked")].map(i=>i.value)); closeColPop(); applyCb(s); };
  if(search){
    search.addEventListener("input",()=>{ const t=search.value.trim().toLowerCase(); pop.querySelectorAll("#clList .opt").forEach(opt=>{ opt.style.display=opt.textContent.toLowerCase().includes(t)?"":"none"; }); });
    wireFilterEnter(search, values, (s)=>{ closeColPop(); applyCb(s); }, apply);
  }
  document.getElementById("clApply").addEventListener("click", apply);
  document.getElementById("clClear").addEventListener("click",()=>{ closeColPop(); applyCb(new Set()); });
}
async function selectModel(m){
  selectedModel = m;
  bpApplyPill(m);
  document.querySelectorAll("#modelTableBody tr").forEach(r=>r.classList.toggle("selected", r.getAttribute("data-suffix")===m.model_suffix));
  const key = pkey(m);
  let parts = isBP() ? null : m.parts;
  if(parts===null && m.id!=null){
    if(partsCache[key]){
      parts=partsCache[key];
      if(MMINFO_CACHE[key]) m._mmInfo=MMINFO_CACHE[key];
    } else {
      const res=await api("GET",`/api/models/${m.id}/parts?role=${partsRole()}`);
      parts=(res&&res.rows)?res.rows.map(p=>({
        item:LABEL_MAP[p.part_type]||String(p.part_type).replace("_"," "),
        location:p.location||"\u2013", pn:p.part_no, qty:p.qty,
        tech_spec:p.technical_spec||"",
        uit:p.uit||"", supply:p.supply_type||"\u2013",
        result:p.result||"UNVALIDATED",
        pn_expected:p.pn_expected||null,
        supply_result:p.supply_result||"UNVALIDATED",
        supply_expected:p.supply_expected||null,
        supply_failed:p.supply_failed||null,
        combined_result:p.combined_result||null,
        failed_checks:p.failed_checks||[],
        both_roles:!!p.both_roles,
        remark:p.remark||""
      })):[];
      partsCache[key]=parts;
      m._mmInfo = {
        overall_result: res && res.overall_result,
        inch: res ? res.inch : null,
        region: res ? res.region : "",
        production_site: res ? (res.production_site || "") : "",
        regex_fallback: !!(res && res.regex_fallback),
        model_master_found: !!(res && res.model_master_found),
        shared: (res && res.shared) || [],
        shared_warn: (res && res.shared_warn) || 0,
        suffix5: (res && res.suffix5) || "",
        suffix5_code: (res && res.suffix5_code) || ""
      };
      MMINFO_CACHE[key]=m._mmInfo;
      if(m._mmInfo.regex_fallback) REGEX_FALLBACK_MODELS.add(m.model_suffix); else REGEX_FALLBACK_MODELS.delete(m.model_suffix);
      refreshNotifications();
      // The user may have clicked another model / pill while this loaded.
      if(selectedModel!==m || pkey(m)!==key) return;
    }
    m.parts=parts;
  }
  parts=parts||[];
  const mmInfo = m._mmInfo || null;
  const overallResult = (mmInfo && mmInfo.overall_result)
    ? mmInfo.overall_result
    : ((parts.length>0 && parts.every(p=>partResultText(p)==="OK")) ? "OK" : "NG");
  const banner=document.getElementById("overallBanner"), bt=document.getElementById("overallText");
  const NG_SVG='<svg class="kpi-svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2l-5.6 5.6M9.2 9.2l5.6 5.6"/></svg>';
  if(overallResult==="OK"){ banner.className="overall-banner ok"; banner.querySelector(".banner-icon").innerHTML="&#10003;"; bt.textContent="Overall Result: OK"; } else { banner.className="overall-banner ng"; banner.querySelector(".banner-icon").innerHTML=NG_SVG; bt.textContent="Overall Result: NG"; }
  const cautionIcon=document.getElementById("mmCautionIcon");
  if(cautionIcon){
    if(mmInfo && mmInfo.regex_fallback){
      const inchTxt = (mmInfo.inch!=null && mmInfo.inch!=="") ? (mmInfo.inch+'"') : "unknown";
      cautionIcon.hidden=false;
      cautionIcon.title = `This model was not found in Model Master, so Inch (${inchTxt}) was estimated from the model name. Add this model to Model Master for accurate validation.`;
    } else { cautionIcon.hidden=true; cautionIcon.title=""; }
  }
  const stagePic = currentStage==="compose" ? "PIC" : "Crosschecker";
  const picLabel = isBP() ? `${TEAM_TITLE[bpPill]} ${stagePic}` : (currentStage==="compose" ? "Compose PIC" : "Crosscheck PIC");
  const picVal = isBP() ? (m.role_pic || (m.not_in_mm ? "Unassigned (not in Model Master)" : "Unassigned")) : (m.pic||"Unassigned");
  let meta =
    `<div class="meta-block meta-suffix"><span class="meta-label">Model Suffix</span><span class="meta-value">${m.model_suffix}</span></div>`+
    `<div class="meta-block meta-buyer"><span class="meta-label">Buyer</span><span class="meta-value">${m.buyer_suffix||"\u2013"}</span></div>`+
    `<div class="meta-block meta-prodsite"><span class="meta-label">Production Site</span><span class="meta-value">${(mmInfo && mmInfo.production_site) || "\u2013"}</span></div>`;
  if(isBP()){
    const dtTxt = (m.device||m.tool) ? `${esc(m.device||"\u2013")} / ${esc(m.tool||"\u2013")}${bpPill==="PACKING" && m.inch ? ` \u00B7 ${esc(m.inch)}"` : ""}` : "Not in Model Master";
    meta += `<div class="meta-block"><span class="meta-label">Device / Tool</span><span class="meta-value">${dtTxt}</span></div>`+
            `<div class="meta-block"><span class="meta-label">Suffix 5</span><span class="meta-value">${esc((mmInfo && mmInfo.suffix5) || "\u2013")}</span></div>`;
  }
  meta += `<div class="meta-block meta-pic"><span class="meta-label">${picLabel}</span><span class="meta-value">${esc(picVal)}</span></div>`;
  document.getElementById("metaLine").innerHTML = meta;
  const body=document.getElementById("partTableBody"); body.innerHTML="";
  ptRenderHead();
  const viewParts = ptSortRows(parts);
  viewParts.forEach((p)=>{
    const idx = parts.indexOf(p);
    const tr=document.createElement("tr");
    const c = partCombined(p);
    tr.className = "part-row" + (c.result==="NG" ? " fail-row" : (c.result==="UNVALIDATED" ? " unval-row" : ""));
    const isUngrouped = String(p.item||"").toUpperCase()==="UNGROUPED";
    let itemCell = isUngrouped ? `<span class="ungrouped-tag" title="No matching Group Name rule">&#9888; UNGROUPED</span>` : p.item;
    if(p.both_roles) itemCell += ` <span class="bp-both-tag" title="This BOM row is matched by both a Box and a Packing Role rule. Check Rule \u2192 Master \u2192 Role.">&#9888; Box+Packing</span>`;
    tr.innerHTML=`<td>${itemCell}</td><td>${p.location||"\u2013"}</td><td>${p.pn||"\u2013"}</td><td>${p.tech_spec||"\u2013"}</td><td>${p.qty!=null?p.qty:"\u2013"}</td><td>${p.uit||"\u2013"}</td><td>${p.supply||"\u2013"}</td><td>${resultCellHtml(p)}</td><td><input class="remark-input" data-idx="${idx}" data-pn="${(p.pn||'').replace(/"/g,'&quot;')}" value="${(p.remark||'').replace(/"/g,'&quot;')}" placeholder="Add remark..."/></td>`;
    tr.addEventListener("click",(e)=>{ if(e.target.closest(".remark-input")) return; togglePartDetail(idx, tr, p); });
    body.appendChild(tr);
  });
  if(!parts.length) body.innerHTML=`<tr class="empty-row"><td colspan="9">No ${(TEAM_TITLE[partsRole()]||"").toLowerCase()} parts found for this model.</td></tr>`;
  body.querySelectorAll(".remark-input").forEach(inp=>{ rmWire(inp, m); });
  document.getElementById("lastChecked").textContent = m.recorded && m.recorded_at ? ("Last checked: "+m.recorded_at) : "Last checked: \u2013";
  updateRecordButton(m);
  renderBpBar(m);
}
  // ---- v3.42: part remarks behave like saved notes ----
  // A remark is saved when you leave the box (Enter works too). The small mark at the right of the box shows where it stands:
  //   ● not saved yet    ✓ saved    ⚠ could not be saved (click in the box and out again to retry).
  // Nothing is sent when the text did not change, so clicking through the boxes can no longer overwrite a saved remark with a blank one.
  function rmWire(inp, m){
    const td=inp.parentNode; if(td && td.style) td.style.position="relative";
    const ind=document.createElement("span"); ind.className="m-rm-ind"; ind.setAttribute("aria-hidden","true");
    inp.insertAdjacentElement("afterend", ind);
    let saved=(inp.value||"").trim(), timer=null;
    const MARK={ dirty:"\u25CF", saving:"\u2026", saved:"\u2713", kept:"\u2713", err:"\u26A0" };
    const TIP={ dirty:"Not saved yet. It is saved when you leave the box (or press Enter).", saving:"Saving\u2026", saved:"Saved.",
                kept:"Saved. It stays with this model and is copied into Record History when you click Record.", err:"Could not be saved. Click in the box and out again to try again." };
    const paint=function(st, tip){
      ind.className="m-rm-ind"+(st ? " "+st : "");
      ind.textContent=st ? MARK[st] : "";
      ind.title=st ? (tip||TIP[st]) : "";
      inp.classList.toggle("has-note", !!(inp.value||"").trim());
      inp.classList.toggle("rm-pad", !!st);
    };
    paint(saved ? "kept" : "");
    try{ const th=document.querySelector("#view-crosscheck .part-scroll thead th:last-child"); if(th && !th.title) th.title="Saved when you leave the box.  \u25CF not saved yet   \u2713 saved"; }catch(_){}
    inp.addEventListener("input", function(){ clearTimeout(timer); const v=(inp.value||"").trim(); paint(v===saved ? (saved ? "kept" : "") : "dirty"); });
    let sending=null;                                           // the text being saved right now (change and blur both fire: send once)
    const commit=async function(){
      const v=(inp.value||"").trim();
      if(v===saved){ if(sending===null && !/\b(saved|saving)\b/.test(ind.className)) paint(saved ? "kept" : ""); return; }
      if(sending!==null) return;                                // a save is running; it looks again when it finishes
      clearTimeout(timer); sending=v; paint("saving");
      let res;
      try{ res=await saveRemark(m, inp.getAttribute("data-pn"), parseInt(inp.getAttribute("data-idx"),10), inp.value); }catch(e){ res={ error:e.message }; }
      sending=null;
      if(res===undefined){ saved=v; paint((inp.value||"").trim() ? "kept" : ""); return; }
      if(res && res.ok===true){
        saved=v;
        if((inp.value||"").trim()!==saved){ paint("dirty"); commit(); return; }   // more was typed while saving
        paint(v ? "saved" : ""); if(v) timer=setTimeout(function(){ paint("kept"); }, 2500);
      } else paint("err", (res && res.error) ? "Could not be saved: "+res.error : TIP.err);
    };
    inp.addEventListener("change", commit);
    inp.addEventListener("blur", commit);
    inp.addEventListener("keydown", function(e){ if(e.key==="Enter"){ e.preventDefault(); inp.blur(); } });
  }

  function saveRemark(m, partNo, idx, value){
  const v=(value||"").trim();
  if(m.parts && m.parts[idx]) m.parts[idx].remark=v;
  const ck=pkey(m);
  if(m.id!=null && partsCache[ck] && partsCache[ck][idx]) partsCache[ck][idx].remark=v;
  if(DB_ON && partNo) return api("PUT","/api/remarks",{ model_suffix:m.model_suffix, part_no:partNo, remark:v });
}
async function refreshApprovalThisModel(){
  const m=selectedModel; if(!m){ showToast("Select a model first.", false); return; }
  if(!DB_ON){ showToast("Refreshing approval needs the database connected.", false); return; }
  const btn=document.getElementById("refreshApprovalBtn"); if(btn){ btn.disabled=true; btn.innerHTML="&#8635; Refreshing..."; }
  const callOnce=(bearer)=> api("POST","/api/approval",{ model_suffix:m.model_suffix, obid:m.obid||null, bearer:bearer||"" });
  let res=await callOnce("");
  if(!res || res.ok!==true){ const tok=await browserToken(); if(tok) res=await callOnce(tok); }
  if(btn){ btn.disabled=false; btn.innerHTML="&#8635; Refresh approval"; }
  if(res&&res.ok){ await reloadModels(); const fresh=MODELS.find(x=>x.model_suffix===m.model_suffix); if(fresh) selectModel(fresh); showToast("Approval status refreshed from NPDM.", true); }
  else showToast(res&&res.error?res.error:"Could not refresh approval. Make sure you are logged into internal.example.local in this browser.", false);
}
async function syncThisModel(){
  const m=selectedModel; if(!m){ showToast("Select a model first.", false); return; }
  if(!DB_ON){ showToast("Single-model sync needs the database connected.", false); return; }
  const btn=document.getElementById("syncModelBtn"); if(btn){ btn.disabled=true; btn.innerHTML="&#8635; Pulling..."; }
  const callOnce=(bearer)=> api("POST","/api/sync/model",{ model_suffix:m.model_suffix, obid:m.obid||null, bearer:bearer||"" });
  let res=await callOnce("");
  if(!res || res.ok!==true){ const tok=await browserToken(); if(tok) res=await callOnce(tok); }
  if(btn){ btn.disabled=false; btn.innerHTML="&#8635; Pull latest BOM"; }
  if(res&&res.ok){ dropParts(m); await reloadModels(); const fresh=MODELS.find(x=>x.model_suffix===m.model_suffix); if(fresh) selectModel(fresh); showToast("Model re-synced from NPDM.", true); }
  else showToast(res&&res.error?res.error:"Could not re-sync this model. Make sure you are logged into internal.example.local in this browser.", false);
}
// Item 3: the Record button is now per-person.
//   - blocked  : viewer is not an assigned PIC for this model -> disabled
//   - Recorded : viewer personally recorded it (not "somebody did")
function updateRecordButton(m){
  const btn=document.getElementById("recordBtn"); if(!btn) return;
  btn.classList.remove("recorded");
  if(!m){ btn.disabled=false; btn.classList.remove("already"); btn.innerHTML="&#10003; Record"; btn.title=""; return; }
  const blocked = DB_ON && m.can_record===false;
  btn.disabled = blocked;
  if(blocked){
    btn.classList.remove("already");
    btn.innerHTML="&#10003; Record";
    if(m.view_only){ btn.title = "View only: your account is not in a working team (Label / Manual / Box / Packing) of the PIC List."; return; }
      btn.title = isBP() ? bpBlockedTitle(m) : "You are not an assigned PIC for buyer suffix "+(m.buyer_suffix||"?")+
      ", so you cannot record this model.\nAssigned: "+(m.pic||"(none)");
    return;
  }
  if(m.viewer_recorded){
    btn.classList.add("already"); btn.innerHTML="&#10003; Recorded";
    btn.title="You already recorded this model. Recording again saves a new snapshot.";
  } else {
    btn.classList.remove("already"); btn.innerHTML="&#10003; Record"; btn.title="";
  }
}
// Item 2: Compose records must reflect NPDM's CURRENT BOM, not whatever was
// cached at the last sync. This does the same single-model pull as the
// "Pull latest BOM" button, including the bearer-token fallback.
async function pullLatestBomForRecord(m){
  const callOnce=(bearer)=> api("POST","/api/sync/model",{ model_suffix:m.model_suffix, obid:m.obid||null, bearer:bearer||"" });
  let res=await callOnce("");
  if(!res || res.ok!==true){ const tok=await browserToken(); if(tok) res=await callOnce(tok); }
  return res;
}
  // v3.16: instant pill after Record
  // Right after a successful Record: paint the logged-in user's OWN pill at once, instead of waiting for a full reload.
  // "Mine" = a pill whose name is one of my roster names (matched through my SSO in the PIC roster, plus the roster name).
  function recordMyNames(){
    const names=new Set();
    const sso=String(IDENTITY.sso||"").trim().toLowerCase();
    if(sso) (ALL_ROSTER||[]).forEach(p=>{ if(p && p.name && String(p.sso||"").trim().toLowerCase()===sso) names.add(String(p.name).trim().toLowerCase()); });
    if(IDENTITY.rosterName) names.add(String(IDENTITY.rosterName).trim().toLowerCase());
    return names;
  }
  function recordPaintNow(m, result){
    try{
      const me=recordMyNames(), bp=isBP(), compose=(currentStage==="compose"), at=m.recorded_at;
      // the object we were given, plus the one now in the list (they differ if the list was refreshed while we waited)
      const targets=[m]; const live=MODELS.find(x=>x.model_suffix===m.model_suffix); if(live && live!==m) targets.push(live);
      targets.forEach(t=>{
        t.recorded=true; t.viewer_recorded=true; t.recorded_at=at;
        if(bp){ const r=t.roles && t.roles[bpPill]; if(r){ r.recorded=true; r.viewer_recorded=true; r.recorded_at=at; r.result=result; } }
        else t.recorded_result=result;
        (Array.isArray(t.pics)?t.pics:[]).forEach(p=>{
          if(!p || !me.has(String(p.name||"").trim().toLowerCase())) return;   // not my pill
          if(bp && p.role!==bpPill) return;                                       // mine, but for the other team
          const team = bp ? ((TEAM_TITLE[p.role]||p.role)+": ") : "";
          if(compose){
            if(typeof p.approved!=="boolean") return;                             // unknown approval: leave it to the refresh
            p.recorded=true; p.color=p.approved?"green":"yellow";
            p.tip=team+(p.approved?"Recorded and approved in NPDM":"Not approved in NPDM (recorded)");
          } else { p.recorded=true; p.color="green"; p.tip=team+"Recorded"; }
        });
      });
    }catch(e){ console.error("[record] paint", e); }
    try{ buildModelTable(); }catch(e){ console.error("[record] list", e); }
    // Compose disables the button while it pulls and saves. updateRecordButton() used to re-enable it via the reload,
    // so do it here, and leave the "Recorded" flash alone.
    const b=document.getElementById("recordBtn"); if(b) b.disabled=false;
  }
async function recordCurrent(){
  const m=selectedModel; if(!m){ showToast("Select a model first.", false); return; }
  const btn=document.getElementById("recordBtn");
  // Item 3: refuse outright if this person is not an assigned PIC. The button
  // is already disabled in that case; this is the belt-and-braces check.
  if(DB_ON && m.can_record===false){
    showToast("You are not an assigned PIC for this model, so you cannot record it.", false);
    return;
  }
  const isCompose = currentStage==="compose";
  // Item 2 (COMPOSE ONLY): re-pull + re-validate before saving, so the audit
  // record can never be written against a stale BOM. Crosscheck is unchanged.
  if(isCompose && DB_ON){
    btn.disabled=true; btn.innerHTML=SPIN_SVG+"Refreshing BOM\u2026";
    const res = await pullLatestBomForRecord(m);
    if(!res || res.ok!==true){
      // HARD BLOCK: never silently fall back to cached parts.
      updateRecordButton(m);
      showToast((res&&res.error)
        ? ("Could not refresh the BOM: "+res.error+" \u2014 nothing was recorded.")
        : "Could not refresh this model's BOM from NPDM \u2014 nothing was recorded. Make sure you are signed in to internal.example.local, then try again.", false);
      return;
    }
    // Re-fetch parts + re-run validation against the freshly pulled BOM.
    dropParts(m);
    await selectModel(m);              // repaints the panel with fresh data
    btn.disabled=true; btn.innerHTML=SPIN_SVG+"Recording\u2026";
  }
  // Built AFTER the refresh, so these are the fresh parts/results.
  const parts=(m.parts||[]).map(p=>({ item:p.item, location:p.location, part_no:p.pn, qty:p.qty, supply_type:p.supply, result:partResultText(p), remark:p.remark||"", tech_spec:p.tech_spec||p.spec||p.description||"", uit:p.uit||p.unit||"" })); // v3.19 Record History v2
  const overall = (m._mmInfo && m._mmInfo.overall_result)
    ? m._mmInfo.overall_result
    : ((parts.length>0 && parts.every(p=>p.result==="OK")) ? "OK" : "NG");
  if(!DB_ON){ m.recorded=true; m.viewer_recorded=true; m.recorded_at=nowStampSec(); m.status=overall; flashRecorded(btn); document.getElementById("lastChecked").textContent="Last checked: "+m.recorded_at; buildModelTable(); return; }
  const payload={ model_suffix:m.model_suffix, buyer_suffix:m.buyer_suffix, npdm_obid:m.obid||null, overall_result:overall, parts, recorded_by:currentUserSso(), role:partsRole() };
  const picStr = isBP() ? (m.role_pic||null) : (m.pic||null);
  if(isCompose) payload.compose_pic=picStr; else payload.crosscheck_pic=picStr;
  const res=await api("POST", isCompose?"/api/record/compose":"/api/record", payload);
  if(res&&res.ok){
    m.recorded=true; m.viewer_recorded=true; m.recorded_at=res.recorded_at||nowStampSec();
    document.getElementById("lastChecked").textContent="Last checked: "+m.recorded_at; flashRecorded(btn);
    showToast("Recorded successfully.", true);
    recordPaintNow(m, (res && res.overall_result) || overall);        // v3.16: instant pill after Record: the pill is green right now
      clearViewCache(); backgroundRefresh(viewKey()).catch(function(e){ console.error("[record] refresh", e); });   // then refresh quietly, no blocking reload
  }
  else { updateRecordButton(m); showToast(res&&res.error?res.error:"Failed to record. Please try again.", false); }
}
function flashRecorded(btn){ btn.classList.remove("already"); btn.classList.add("recorded"); btn.innerHTML="&#10003; Recorded"; setTimeout(()=>{ btn.classList.remove("recorded"); btn.classList.add("already"); }, 2200); }
function nowStampSec(){ const d=new Date(),p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; }
let toastTimer=null;
function showToast(text, ok){ const t=document.getElementById("toast"); document.getElementById("toastText").textContent=text; t.classList.toggle("ok", !!ok); t.querySelector(".toast-ic").innerHTML= ok?"&#10003;":"&#9888;"; t.classList.add("show"); if(toastTimer) clearTimeout(toastTimer); toastTimer=setTimeout(()=> t.classList.remove("show"), 2600); }
// Part 5: manual escape hatch. Live validation always runs fresh server-side
// on every open, but the client-side partsCache means re-clicking a
// previously-viewed model can show what was fetched earlier in this session.
// Re-validate forces a clean re-fetch for the currently selected model.
async function revalidateCurrent(){
  const m=selectedModel; if(!m){ showToast("Select a model first.", false); return; }
  dropParts(m);
  await selectModel(m);
  showToast("Re-validated against current rules.", true);
}
// ---------- RECORD HISTORY ----------
function histBaseUrl(){ return histTab==="compose" ? "/api/record/compose" : "/api/record"; }
async function loadHistory(){
  if(DB_ON){ const res=await api("GET", histBaseUrl()); HISTORY=(res&&res.rows)?res.rows:[]; } else { HISTORY=[]; }
  hCurrentPage=1; buildHistoryTable();
}
function recordHasCat(r, cat){ if(cat==="ALL") return true; const c=String(r.category||"").toUpperCase(); return c.split(",").map(s=>s.trim()).includes(cat); }
function histDistinct(col){
  const s=new Set();
  HISTORY.forEach(r=>{
    if(col==="category"){ String(r.category||"").split(",").map(x=>x.trim()).filter(Boolean).forEach(c=>s.add(c)); if(!(r.category||"").trim()) s.add("(none)"); }
    else s.add(r[col]!=null && String(r[col]).trim()!=="" ? String(r[col]) : "(blank)");
  });
  return [...s].sort();
}
function histColActive(col){ if(col==="recorded_at") return !!(histDue.from||histDue.to); return histFilters[col] && histFilters[col].size>0; }
function refreshHistIcons(){ document.querySelectorAll('#histHeadRow .pm-th-ic').forEach(ic=>{ const c=ic.getAttribute("data-hfic"); ic.classList.toggle("active", histColActive(c)); }); }
function histRowPasses(r){
  if(!recordHasCat(r, histCat)) return false;
  for(const col of ["model_suffix","buyer_suffix","crosscheck_pic","overall_result","recorded_by"]){
    if(histFilters[col].size){ const v=r[col]!=null&&String(r[col]).trim()!==""?String(r[col]):"(blank)"; if(!histFilters[col].has(v)) return false; }
  }
  if(histFilters.category.size){
    const cats=String(r.category||"").split(",").map(x=>x.trim()).filter(Boolean);
    const disp = cats.length?cats:["(none)"];
    if(!disp.some(c=>histFilters.category.has(c))) return false;
  }
  if(histDue.from||histDue.to){ const d=(r.recorded_at||"").slice(0,10); if(!d) return false; if(histDue.from && d<histDue.from) return false; if(histDue.to && d>histDue.to) return false; }
  return true;
}
function historyVisibleRows(){
  const term=((document.getElementById("historySearch")||{}).value||"").trim();
  return HISTORY.filter(r=>{
    if(!histRowPasses(r)) return false;
    if(!term) return true;
    const keys=["model_suffix","buyer_suffix","category","crosscheck_pic","overall_result","recorded_by","recorded_at"];
    if(term.includes("*")||term.includes("_")) return keys.some(k=> wild(r[k]||"", term));
    return keys.map(k=>r[k]||"").join(" ").toLowerCase().includes(term.toLowerCase());
  });
}
function updateHistCatPills(){
  const counts={ ALL:0, LABEL:0, MANUAL:0, BOX:0, PACKING:0 };
  HISTORY.forEach(r=>{ counts.ALL++; ["LABEL","MANUAL","BOX","PACKING"].forEach(c=>{ if(recordHasCat(r,c)) counts[c]++; }); });
  document.querySelectorAll("#histCatPills .hist-cat-pill").forEach(btn=>{ const c=btn.getAttribute("data-cat"); const cn=btn.querySelector(".cnt"); const n=counts[c]||0; if(cn) cn.textContent=n; else btn.innerHTML=btn.textContent.trim()+` <span class="cnt">${n}</span>`; btn.classList.toggle("active", c===histCat); });
}
function buildHistoryTable(){
  const tbody=document.getElementById("historyTableBody"); if(!tbody) return; tbody.innerHTML="";
  refreshHistIcons(); updateHistCatPills();
  const all=historyVisibleRows(); const total=all.length;
  const totalPages=Math.max(1,Math.ceil(total/hPageSize));
  if(hCurrentPage>totalPages) hCurrentPage=totalPages; if(hCurrentPage<1) hCurrentPage=1;
  const start=(hCurrentPage-1)*hPageSize; const pageRows=all.slice(start,start+hPageSize);
  if(!total){ const msg = HISTORY.length===0 ? `No ${histTab==="compose"?"Compose":"Crosscheck"} records yet. Click <b>Record</b> on a model in the ${histTab==="compose"?"Compose":"Crosscheck"} view.` : "No records match this filter/search."; tbody.innerHTML=`<tr class="empty-row"><td colspan="7">${msg}</td></tr>`; updateHistoryPagination(0,0,totalPages); return; }
  pageRows.forEach(r=>{
    const resClass = (r.overall_result==="OK") ? "ok" : "ng";
    const catHtml = (r.category&&r.category.trim()) ? `<span class="cat-chip">${r.category}</span>` : `<span class="cat-chip none">&ndash;</span>`;
    const tr=document.createElement("tr"); tr.setAttribute("data-recid", r.id); tr.style.cursor="pointer";
    tr.innerHTML=`<td>${r.model_suffix||"\u2013"}</td><td>${r.buyer_suffix||"\u2013"}</td><td>${catHtml}</td><td>${r.crosscheck_pic||"\u2013"}</td><td><span class="badge ${resClass}">${r.overall_result||"\u2013"}</span></td><td>${r.recorded_by||"\u2013"}</td><td>${r.recorded_at||"\u2013"}</td>`;
    tr.addEventListener("click",()=> toggleHistoryDetail(r.id, tr));
    tbody.appendChild(tr);
  });
  updateHistoryPagination(total,pageRows.length,totalPages);
}
function updateHistoryPagination(total,shown,totalPages){
  const info=document.getElementById("hpgInfo");
  if(info){ if(total===0) info.textContent=`Showing 0 of ${HISTORY.length} entries`; else { const start=(hCurrentPage-1)*hPageSize+1; info.textContent=`Showing ${start} to ${start+shown-1} of ${total} entries`; } }
  const pl=document.getElementById("hpgPages"); if(pl) pl.textContent=`Page ${hCurrentPage} of ${totalPages}`;
  const prev=document.getElementById("hpgPrev"),next=document.getElementById("hpgNext"); if(prev) prev.disabled=hCurrentPage<=1; if(next) next.disabled=hCurrentPage>=totalPages;
}
function openHistFilter(iconEl, col){
  if(col==="recorded_at"){ closeColPop(); const pop=document.getElementById("colpop"); pop.onclick=(e)=>e.stopPropagation(); pop.classList.add("wide"); calView=histDue.from?new Date(histDue.from):new Date(); positionPop(pop, iconEl); renderCalendarG(pop, histDue, ()=>{ hCurrentPage=1; buildHistoryTable(); }); return; }
  openChecklistFilter(iconEl, col, histDistinct(col), histFilters[col], (s)=>{ histFilters[col]=s; hCurrentPage=1; buildHistoryTable(); });
}
async function toggleHistoryDetail(recId, tr){
  const nxt = tr.nextElementSibling;
  if(nxt && nxt.classList.contains("history-detail")){ nxt.remove(); return; }
  document.querySelectorAll(".history-detail").forEach(el=> el.remove());
  let rows=[];
  if(DB_ON){ const res=await api("GET",`${histBaseUrl()}/${recId}/parts`); rows=(res&&res.rows)?res.rows:[]; }
  if(histCat!=="ALL") rows=rows.filter(p=> String(p.category||"").toUpperCase()===histCat);
  const detail=document.createElement("tr"); detail.className="history-detail";
  const cell=document.createElement("td"); cell.colSpan=7;
  let html=`<div class="detail-box"><table class="part-table" style="width:100%;border-collapse:collapse;"><thead><tr><th>Item</th><th>Category</th><th>Location</th><th>Part Number</th><th>Qty</th><th>Supply Type</th><th>Result</th><th>Remark</th></tr></thead><tbody>`;
  if(rows.length){
    rows.forEach(p=>{
      let rc, sym;
      if(p.result==="NG"){ rc="result-ng"; sym="&#10007;"; }
      else if(p.result==="UNVALIDATED"){ rc="result-unval"; sym="&ndash;"; }
      else { rc="result-ok"; sym="&#10003;"; }
      const cat=p.category?`<span class="cat-chip">${p.category}</span>`:`<span class="cat-chip none">&ndash;</span>`;
      html+=`<tr><td>${p.item||"\u2013"}</td><td>${cat}</td><td>${p.location||"\u2013"}</td><td>${p.part_no||"\u2013"}</td><td>${p.qty!=null?p.qty:"\u2013"}</td><td>${p.supply_type||"\u2013"}</td><td><span class="${rc}">${sym}</span></td><td>${p.remark||"\u2013"}</td></tr>`;
    });
  } else { html+=`<tr><td colspan="8" style="text-align:center;color:#5f656d;padding:14px;">No parts for this record${histCat!=="ALL"?` in category ${histCat}`:""}.</td></tr>`; }
  html+=`</tbody></table></div>`;
  cell.innerHTML=html; detail.appendChild(cell);
  tr.parentNode.insertBefore(detail, tr.nextSibling);
}
async function exportHistory(){
  const rows=historyVisibleRows();
  if(!rows.length){ showToast("Nothing to export (no records match).", false); return; }
  if(!DB_ON){ showToast("Export needs the database connected.", false); return; }
  try{
    const payload={ stage: histTab, records: rows.map(r=>({ id:r.id, model_suffix:r.model_suffix, buyer_suffix:r.buyer_suffix, crosscheck_pic:r.crosscheck_pic, overall_result:r.overall_result, recorded_by:r.recorded_by, recorded_at:r.recorded_at })) };
    const rr=await fetch(API_BASE+"api/export/record-history",{ method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(payload) });
    if(!rr.ok){ showToast("Export failed.", false); return; }
    const blob=await rr.blob(); const url=URL.createObjectURL(blob); const a=document.createElement("a");
    a.href=url; a.download=`PRISM_${histTab==="compose"?"Compose":"Crosscheck"}History_${ymd(new Date())}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} records.`, true);
  }catch(e){ showToast("Export error: "+e.message, false); }
}
function clearHistFilters(){
  histCat="ALL";
  Object.keys(histFilters).forEach(k=> histFilters[k]=new Set());
  histDue.from=null; histDue.to=null;
  const s=document.getElementById("historySearch"); if(s) s.value="";
  hCurrentPage=1; buildHistoryTable();
}

  // ===== v3.20 Record History (B2) =====
  // Matches the approved preview. Replaces the v3.19 block. Uses the same server endpoints:
  //   /api/record/history/v2            latest record per model + team (one row each)
  //   /api/record/history/v2/versions   every version of one model + team
  //   /api/record/history/v2/parts      the frozen parts of one record
  var RHB = { stage:"crosscheck", rows:[], q:"", team:"", result:"", pic:"", mine:false, sel:null, versions:[], ver:0,
              tab:"snap", ca:1, cb:0, same:false, parts:{}, loading:false, err:"", lseq:0, stok:0, tok:0 };
  var RHB_TEAM = { LABEL:"Label", MANUAL:"Manual", BOX:"Box", PACKING:"Packing" };
  var RHB_DASH = "\u2013";
  function rhbE(s){ return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function rhbRoster(){ try{ return (typeof ALL_ROSTER!=="undefined" && Array.isArray(ALL_ROSTER)) ? ALL_ROSTER : []; }catch(_){ return []; } }
  function rhbName(sso){
    const k=String(sso||"").trim().toLowerCase(); if(!k) return RHB_DASH;
    const p=rhbRoster().find(x=>x && x.name && String(x.sso||"").trim().toLowerCase()===k);
    return p ? p.name : String(sso);
  }
  function rhbWho(row){ return (row && row.recorded_by_name) ? row.recorded_by_name : rhbName(row && row.recorded_by); }
  function rhbMe(){
    let n="";
    try{
      n=String((IDENTITY && IDENTITY.rosterName)||"").trim();
      if(!n && IDENTITY && IDENTITY.sso){ const nm=rhbName(IDENTITY.sso); if(nm && nm.toLowerCase()!==String(IDENTITY.sso).toLowerCase()) n=nm; }
    }catch(_){}
    return n;
  }
  function rhbDbOn(){ try{ return (typeof DB_ON==="undefined") ? true : !!DB_ON; }catch(_){ return true; } }
  function rhbAt(s){ return s ? String(s).slice(0,16) : RHB_DASH; }
  function rhbShort(s){ return s ? String(s).slice(5,16) : ""; }
  function rhbQty(q){ if(q==null || q==="") return RHB_DASH; const n=Number(q); return isNaN(n) ? String(q) : String(n); }
  function rhbKey(r){ return String((r&&r.model_suffix)||"")+"|"+String((r&&r.role)||"LABEL"); }
  function rhbPicHas(list, name){ const n=String(name||"").trim().toLowerCase(); if(!n) return false; return String(list||"").split(",").some(x=>x.trim().toLowerCase()===n); }
  function rhbResTxt(r){ const v=String(r||"").toUpperCase(); return (v==="OK"||v==="NG") ? v : RHB_DASH; }
  function rhbPill(x){ const v=String(x||"").toUpperCase(); const k=v==="OK"?"ok":(v==="NG"?"ng":"wr"); return '<span class="rhb-p '+k+'">'+(k==="wr"?RHB_DASH:v)+'</span>'; }
  function rhbNorm(r){ const x=Object.assign({}, r); x.role=String(x.role||"LABEL").toUpperCase(); x.version_count=Number(x.version_count)||1; return x; }

  // ---------------- filters ----------------
  function rhbRows(){
    const cc=RHB.stage==="crosscheck", q=RHB.q.trim().toLowerCase(), pic=RHB.pic.trim().toLowerCase(), me=rhbMe();
    return RHB.rows.filter(r=>{
      if(q && ![r.model_suffix, rhbWho(r), r.recorded_by, cc ? r.model_pic : ""].some(x=>String(x||"").toLowerCase().indexOf(q)>=0)) return false;
      if(RHB.team && r.role!==RHB.team) return false;
      if(RHB.result && r.overall_result!==RHB.result) return false;
      if(cc && pic && String(r.model_pic||"").toLowerCase().indexOf(pic)<0) return false;
      if(cc && RHB.mine && !(rhbPicHas(r.model_pic, me) && r.overall_result==="NG")) return false;
      return true;
    });
  }
  function rhbVisible(r){ const k=rhbKey(r); return !!r && rhbRows().some(x=>rhbKey(x)===k); }

  // ---------------- method outcomes ----------------
  function rhbCounts(c){
    if(c==null || c==="") return null;
    if(typeof c==="string"){ try{ c=JSON.parse(c); }catch(_){ const n=parseInt(c,10); return isNaN(n) ? null : n; } }
    if(typeof c==="number") return c;
    if(typeof c==="object") return (Number(c.diff)||0)+(Number(c.missing)||0)+(Number(c.extra)||0);
    return null;
  }
  function rhbCounted(v){ const c=String((v&&v.counted_methods)||"").trim(); return c ? c.split(",").map(x=>x.trim()) : null; }
  function rhbAuto(v){
    const s=v && v.sim_status;
    if(!s || s==="none") return { t:"Not run", k:"" };
    if(s==="match") return { t:"Match", k:"g" };
    const n=rhbCounts(v.sim_counts);
    return { t: n!=null ? n+" issue"+(n===1?"":"s") : "Issues", k:"r" };
  }
  function rhbJudge(v){
    if(!v || !v.manual_checked) return { t:"Not checked", k:"" };
    const r=v.manual_result==="NG" ? "NG" : "OK";
    return { t:r, k: r==="NG" ? "r" : "g" };
  }
  function rhbManual(v, parts){
    const c=rhbCounted(v); if(c && c.indexOf("rule")<0) return { t:"Not counted", k:"" };
    const list=parts||[], ng=list.filter(p=>String(p.result||"").toUpperCase()==="NG").length;
    if(ng) return { t: ng+" NG row"+(ng===1?"":"s"), k:"r" };
    if(list.length && list.every(p=>String(p.result||"").toUpperCase()==="OK")) return { t:"OK", k:"g" };
    return { t: list.length ? "Some rows without a rule" : RHB_DASH, k: list.length ? "y" : "" };
  }
  function rhbCard(label, o, notCounted){
    return '<div class="rhb-m '+o.k+'"><small>'+rhbE(label)+'</small><b>'+rhbE(o.t)+'</b>'+(notCounted?'<em>Not counted</em>':'')+'</div>';
  }

  // ---------------- compare ----------------
  // Parts are matched by Item + Location, in order, so a changed part number shows as "changed",
  // not as one removed part plus one added part.
  function rhbKeyed(parts){
    const seen={}, out=[];
    (parts||[]).forEach(p=>{ const b=String(p.item||"").trim().toUpperCase()+"|"+String(p.location||"").trim().toUpperCase(); seen[b]=(seen[b]||0)+1; out.push({ k:b+"#"+seen[b], p:p }); });
    return out;
  }
  function rhbDiff(a, b){
    const A=rhbKeyed(a), B=rhbKeyed(b), am={}, bm={}, rows=[];
    A.forEach(x=>{ am[x.k]=x.p; }); B.forEach(x=>{ bm[x.k]=x.p; });
    B.forEach(y=>{
      const x=am[y.k];
      if(!x){ rows.push({ s:"add", p:y.p, c:[] }); return; }
      const c=[];
      if(String(x.part_no||"")!==String(y.p.part_no||"")) c.push("P/N "+(x.part_no||RHB_DASH)+" \u2192 "+(y.p.part_no||RHB_DASH));
      if(rhbQty(x.qty)!==rhbQty(y.p.qty)) c.push("Qty "+rhbQty(x.qty)+" \u2192 "+rhbQty(y.p.qty));
      const rx=rhbResTxt(x.result), ry=rhbResTxt(y.p.result); if(rx!==ry) c.push("Result "+rx+" \u2192 "+ry);
      if(String(x.supply_type||"")!==String(y.p.supply_type||"")) c.push("Supply "+(x.supply_type||RHB_DASH)+" \u2192 "+(y.p.supply_type||RHB_DASH));
      rows.push({ s: c.length ? "ch" : "same", p:y.p, c:c });
    });
    A.forEach(x=>{ if(!bm[x.k]) rows.push({ s:"rm", p:x.p, c:[] }); });
    return rows;
  }

  // ---------------- HTML builders (pure: state in, string out) ----------------
  function rhbChipsHtml(){
    const cc=RHB.stage==="crosscheck", a=[];
    if(RHB.q.trim()) a.push(["q","Search",RHB.q.trim()]);
    if(RHB.team) a.push(["team","Team",RHB_TEAM[RHB.team]||RHB.team]);
    if(RHB.result) a.push(["result","Result",RHB.result]);
    if(cc && RHB.pic.trim()) a.push(["pic","Model PIC",RHB.pic.trim()]);
    if(cc && RHB.mine) a.push(["mine","My models","NG \u00B7 "+(rhbMe()||"me")]);
    if(!a.length) return "";
    return '<div class="rhb-chips"><span class="rhb-note">FILTERS</span>'+
      a.map(x=>'<button type="button" class="rhb-chip" data-rhb-x="'+x[0]+'" title="Remove this filter"><b>'+x[1]+'</b> '+rhbE(x[2])+' \u00D7</button>').join("")+
      '<button type="button" class="rhb-clr" data-rhb-clear="1">Clear all</button></div>';
  }
  function rhbSumHtml(rows){
    let ok=0, ng=0, re=0;
    rows.forEach(r=>{ if(r.overall_result==="OK") ok++; else if(r.overall_result==="NG") ng++; if(Number(r.version_count)>1) re++; });
    return '<div class="rhb-sum"><div class="rhb-c"><b>'+rows.length+'</b>Records</div><div class="rhb-c"><b class="ok">'+ok+'</b>Recorded OK</div>'+
      '<div class="rhb-c"><b class="ng">'+ng+'</b>Recorded NG</div><div class="rhb-c"><b>'+re+'</b>Re-recorded</div></div>';
  }
  function rhbHeadHtml(){
    const c=["Model Suffix","Buyer","Team"];
    if(RHB.stage==="crosscheck") c.push("Model PIC");
    c.push("Recorded Result","Recorded by","Recorded at","Versions");
    return '<tr>'+c.map(x=>'<th>'+x+'</th>').join("")+'</tr>';
  }
  function rhbBodyHtml(rows){
    const cc=RHB.stage==="crosscheck", cols=cc ? 8 : 7, msg=t=>'<tr><td colspan="'+cols+'" class="rhb-note rhb-empty">'+t+'</td></tr>';
    if(RHB.loading && !RHB.rows.length) return msg("Loading records\u2026");
    if(RHB.err) return msg("Could not load records: "+rhbE(RHB.err));
    if(!RHB.rows.length) return msg("No "+(cc?"Crosscheck":"Compose")+" records yet.");
    if(!rows.length) return msg("No records match these filters.");
    const sk=RHB.sel ? rhbKey(RHB.sel) : "";
    return rows.map(r=>{
      const k=rhbKey(r), n=Number(r.version_count)||1;
      return '<tr data-rhb-k="'+rhbE(k)+'" tabindex="0"'+(k===sk?' class="sel"':'')+'><td><b>'+rhbE(r.model_suffix)+'</b></td><td>'+rhbE(r.buyer_suffix||RHB_DASH)+'</td>'+
        '<td>'+rhbE(RHB_TEAM[r.role]||r.role)+'</td>'+(cc?'<td>'+rhbE(r.model_pic||RHB_DASH)+'</td>':'')+'<td>'+rhbPill(r.overall_result)+'</td>'+
        '<td>'+rhbE(rhbWho(r))+'</td><td>'+rhbE(rhbAt(r.recorded_at))+'</td>'+
        '<td>'+(n>1?'<button type="button" class="rhb-ver" data-rhb-ver="1" title="Compare versions">\u00D7'+n+'</button>':RHB_DASH)+'</td></tr>';
    }).join("");
  }
  function rhbPartsOf(v){ return (v && RHB.parts[RHB.stage+"|"+v.id]) || []; }
  function rhbVLabel(i){ const v=RHB.versions[i]; return "v"+(RHB.versions.length-i)+" \u00B7 "+rhbShort(v.recorded_at)+" \u00B7 "+rhbWho(v); }
  function rhbPartsTable(parts){
    const rem=parts.some(p=>String(p.remark||"").trim()), cols=rem ? 9 : 8;
    let h='<div class="rhb-tw"><table class="rhb-t"><thead><tr><th>Item</th><th>Location</th><th>Part Number</th><th>Technical Spec</th><th>Qty</th><th>UIT</th><th>Supply Type</th><th>Result</th>'+(rem?'<th>Remark</th>':'')+'</tr></thead><tbody>';
    if(!parts.length) h+='<tr><td colspan="'+cols+'" class="rhb-note rhb-empty">No parts were saved with this record.</td></tr>';
    parts.forEach(p=>{
      h+='<tr><td>'+rhbE(p.item||RHB_DASH)+'</td><td>'+rhbE(p.location||RHB_DASH)+'</td><td>'+rhbE(p.part_no||RHB_DASH)+'</td><td>'+rhbE(p.tech_spec||RHB_DASH)+'</td>'+
        '<td>'+rhbE(rhbQty(p.qty))+'</td><td>'+rhbE(p.uit||RHB_DASH)+'</td><td>'+rhbE(p.supply_type||RHB_DASH)+'</td><td>'+rhbPill(p.result)+'</td>'+(rem?'<td>'+rhbE(p.remark||RHB_DASH)+'</td>':'')+'</tr>';
    });
    return h+'</tbody></table></div>';
  }
  function rhbSnapHtml(){
    const v=RHB.versions[RHB.ver], parts=rhbPartsOf(v), c=rhbCounted(v);
    let h='<div class="rhb-vs">'+RHB.versions.map((x,i)=>'<button type="button" class="rhb-vb'+(i===RHB.ver?' cur':'')+'" data-rhb-v="'+i+'">'+rhbE(rhbVLabel(i))+(i===0?' \u00B7 latest':'')+'</button>').join("")+'</div>';
    h+='<div class="rhb-cards">'+rhbCard("Self Check", rhbManual(v,parts), false)+rhbCard("Automation", rhbAuto(v), !!(c && c.indexOf("auto")<0))+rhbCard("Judgement", rhbJudge(v), !!(c && c.indexOf("manual")<0))+'</div>';
    if(v.manual_remark) h+='<div class="rhb-rem"><b>Judgement remark</b> '+rhbE(v.manual_remark)+'</div>';
    return h+'<div class="rhb-note rhb-frozen">Frozen at recording time. Never recalculated from current data.</div>'+rhbPartsTable(parts);
  }
  function rhbCmpHtml(){
    const n=RHB.versions.length;
    if(n<2) return '<div class="rhb-note">This model has only one version, so there is nothing to compare yet.</div>';
    const a=RHB.versions[RHB.ca], b=RHB.versions[RHB.cb], na=n-RHB.ca, nb=n-RHB.cb;
    const opts=sel=>RHB.versions.map((x,i)=>'<option value="'+i+'"'+(i===sel?' selected':'')+'>'+rhbE(rhbVLabel(i))+'</option>').join("");
    let h='<div class="rhb-why"><b>What this tab is for:</b> pick two versions of the same model and see what changed between them, so nobody has to compare two snapshots by eye.</div>';
    h+='<div class="rhb-ctl"><label>From <select id="rhbCa">'+opts(RHB.ca)+'</select></label><label>To <select id="rhbCb">'+opts(RHB.cb)+'</select></label>'+
       '<label class="rhb-chk"><input type="checkbox" id="rhbSame"'+(RHB.same?' checked':'')+'> show unchanged parts</label></div>';
    if(RHB.ca===RHB.cb) return h+'<div class="rhb-note">Pick two different versions.</div>';
    const pa=rhbPartsOf(a), pb=rhbPartsOf(b), rows=rhbDiff(pa,pb), cnt={ add:0, rm:0, ch:0, same:0 };
    rows.forEach(x=>{ cnt[x.s]++; });
    h+='<div class="rhb-cards rhb-four">'+[["Added","add","g"],["Removed","rm","r"],["Changed","ch","y"],["Unchanged","same",""]].map(x=>'<div class="rhb-m '+x[2]+'"><small>'+x[0]+'</small><b>'+cnt[x[1]]+'</b></div>').join("")+'</div>';
    const out=[["Recorded Result", rhbResTxt(a.overall_result), rhbResTxt(b.overall_result)],
               ["Self Check", rhbManual(a,pa).t, rhbManual(b,pb).t],
               ["Automation", rhbAuto(a).t, rhbAuto(b).t],
               ["Judgement", rhbJudge(a).t, rhbJudge(b).t],
               ["Remark", a.manual_remark||RHB_DASH, b.manual_remark||RHB_DASH]];
    h+='<h4 class="rhb-h4">Outcomes: v'+na+' to v'+nb+'</h4><div class="rhb-tw"><table class="rhb-t rhb-small"><thead><tr><th>Outcome</th><th>v'+na+'</th><th>v'+nb+'</th></tr></thead><tbody>'+
      out.map(x=>{ const d=x[1]!==x[2]; return '<tr class="'+(d?'ch':'')+'"><td>'+x[0]+'</td><td>'+rhbE(x[1])+'</td><td>'+rhbE(x[2])+(d?' <span class="rhb-tg">changed</span>':'')+'</td></tr>'; }).join("")+'</tbody></table></div>';
    const lab={ add:"added", rm:"removed", ch:"changed", same:"same" }, shown=rows.filter(x=>RHB.same || x.s!=="same");
    h+='<h4 class="rhb-h4">Parts</h4><div class="rhb-tw"><table class="rhb-t"><thead><tr><th>Status</th><th>Item</th><th>Location</th><th>Part Number</th><th>Qty</th><th>What changed</th></tr></thead><tbody>'+
      (shown.length ? shown.map(x=>'<tr class="'+x.s+'"><td><span class="rhb-tg">'+lab[x.s]+'</span></td><td>'+rhbE(x.p.item||RHB_DASH)+'</td><td>'+rhbE(x.p.location||RHB_DASH)+'</td><td>'+rhbE(x.p.part_no||RHB_DASH)+'</td><td>'+rhbE(rhbQty(x.p.qty))+'</td><td>'+(x.c.length?rhbE(x.c.join(" \u00B7 ")):RHB_DASH)+'</td></tr>').join("")
                   : '<tr><td colspan="6" class="rhb-note rhb-empty">No differences in the part list.</td></tr>')+'</tbody></table></div>';
    return h;
  }
  function rhbDetailHtml(loading){
    const r=RHB.sel, cc=RHB.stage==="crosscheck", v=RHB.versions[RHB.tab==="snap" ? RHB.ver : 0] || r;
    let h='<div class="rhb-det"><div class="rhb-head"><b>'+rhbE(r.model_suffix)+'</b>'+rhbPill(v.overall_result)+'<span class="rhb-note">Recorded Result</span></div>'+
      '<div class="rhb-meta"><span>Buyer '+rhbE(r.buyer_suffix||RHB_DASH)+'</span><span>'+(cc?"Crosscheck":"Compose")+'</span><span>'+rhbE(RHB_TEAM[r.role]||r.role)+'</span>'+
      (cc?'<span>Model PIC '+rhbE(r.model_pic||RHB_DASH)+'</span>':'')+'<span>Recorded by '+rhbE(rhbWho(v))+'</span><span>'+rhbE(rhbAt(v.recorded_at))+'</span></div>'+
      '<div class="rhb-tabs"><button type="button" class="rhb-tab'+(RHB.tab==="snap"?' cur':'')+'" data-rhb-t="snap">Snapshot</button><button type="button" class="rhb-tab'+(RHB.tab==="cmp"?' cur':'')+'" data-rhb-t="cmp">Compare versions</button></div>';
    if(loading) return h+'<div class="rhb-note">Loading\u2026</div></div>';
    return h+(RHB.tab==="snap" ? rhbSnapHtml() : rhbCmpHtml())+'</div>';
  }

  // ---------------- DOM ----------------
  var RHB_HTML = '<div id="rhb">'+
    '<div class="rhb-top"><h3>Record History</h3><button type="button" class="rhb-btn" id="rhbExport">Export filtered list</button></div>'+
    '<div class="rhb-stabs"><button type="button" class="rhb-stab" data-rhb-st="crosscheck">Crosscheck</button><button type="button" class="rhb-stab" data-rhb-st="compose">Compose</button></div>'+
    '<div class="rhb-ctl"><input type="text" id="rhbQ" aria-label="Search">'+
      '<select id="rhbTeam" aria-label="Team"><option value="">All teams</option><option value="LABEL">Label</option><option value="MANUAL">Manual</option><option value="BOX">Box</option><option value="PACKING">Packing</option></select>'+
      '<select id="rhbRes" aria-label="Recorded result"><option value="">All results</option><option value="OK">OK</option><option value="NG">NG</option></select>'+
      '<input type="text" id="rhbPicF" placeholder="Model PIC" aria-label="Model PIC">'+
      '<button type="button" class="rhb-mine" id="rhbMine" title="Models where you are the Model PIC and the Recorded Result is NG">My models \u00B7 NG</button></div>'+
    '<div id="rhbChips"></div><div id="rhbSum"></div>'+
    '<div class="rhb-tw rhb-list"><table class="rhb-t"><thead id="rhbHead"></thead><tbody id="rhbBody"></tbody></table></div>'+
    '<div id="rhbDet" aria-live="polite"></div></div>';
  var RHB_CSS = [
    '#rhb{color:#1f2430;font-size:13px;line-height:1.45}',
    '#rhb [hidden]{display:none!important}',
    '#rhb .rhb-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px}',
    '#rhb .rhb-top h3{margin:0;font-size:16px}',
    '#rhb .rhb-btn{background:#2a2d3e;color:#fff;border:0;border-radius:8px;padding:7px 13px;font:inherit;font-weight:600;cursor:pointer}',
    '#rhb .rhb-stabs,#rhb .rhb-tabs{display:flex;gap:4px;border-bottom:1px solid #e3e6ee;margin:4px 0 10px}',
    '#rhb .rhb-stab,#rhb .rhb-tab{background:none;border:0;border-bottom:2px solid transparent;padding:7px 12px;font:inherit;font-weight:600;color:#667085;cursor:pointer}',
    '#rhb .rhb-stab.cur,#rhb .rhb-tab.cur{color:#b40e4d;border-bottom-color:#b40e4d}',
    '#rhb .rhb-ctl{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:6px}',
    '#rhb .rhb-ctl label{display:inline-flex;align-items:center;gap:6px;color:#667085}',
    '#rhb input[type=text],#rhb select{font:inherit;color:#1f2430;background:#fff;border:1px solid #e3e6ee;border-radius:8px;padding:6px 9px;min-width:0}',
    '#rhb #rhbQ{flex:1 1 240px}',
    '#rhb .rhb-mine{font:inherit;border:1px solid #e3e6ee;background:#fff;border-radius:8px;padding:6px 11px;cursor:pointer;color:#1f2430}',
    '#rhb .rhb-mine.on{border-color:#b40e4d;background:#fff3f7;color:#b40e4d;font-weight:700}',
    '#rhb .rhb-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 8px}',
    '#rhb .rhb-chip{font:inherit;font-size:12px;background:#fff3f7;border:1px solid #f3c9da;border-radius:20px;padding:2px 10px;cursor:pointer;color:#1f2430}',
    '#rhb .rhb-chip b{color:#b40e4d}',
    '#rhb .rhb-clr{font:inherit;font-size:12px;background:none;border:0;text-decoration:underline;color:#667085;cursor:pointer}',
    '#rhb .rhb-sum{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:10px}',
    '#rhb .rhb-c{background:#f6f7fb;border-radius:10px;padding:8px 12px;color:#667085;font-size:11px}',
    '#rhb .rhb-c b{display:block;font-size:22px;color:#1f2430;line-height:1.2}',
    '#rhb .rhb-c b.ok{color:#0f9d6a}#rhb .rhb-c b.ng{color:#d92d4a}',
    '#rhb .rhb-tw{overflow-x:auto;border:1px solid #e3e6ee;border-radius:10px}',
    '#rhb .rhb-list{max-height:460px;overflow:auto}',
    '#rhb .rhb-t{border-collapse:collapse;width:100%;min-width:640px}',
    '#rhb .rhb-t.rhb-small{min-width:0}',
    '#rhb .rhb-t th{text-align:left;font-size:11px;font-weight:700;color:#667085;text-transform:uppercase;padding:7px 9px;background:#f6f7fb;white-space:nowrap;position:sticky;top:0;z-index:1}',
    '#rhb .rhb-t td{padding:7px 9px;border-top:1px solid #e3e6ee;vertical-align:top}',
    '#rhb tbody tr[data-rhb-k]{cursor:pointer}',
    '#rhb tbody tr[data-rhb-k]:hover td{background:#f6f7fb}',
    '#rhb tbody tr.sel td{background:#fff3f7!important}',
    '#rhb .rhb-empty{text-align:center;padding:14px}',
    '#rhb .rhb-p{display:inline-block;padding:1px 10px;border-radius:20px;font-weight:700;font-size:11px}',
    '#rhb .rhb-p.ok{background:#e6f6ef;color:#0f9d6a}#rhb .rhb-p.ng{background:#fdecef;color:#d92d4a}#rhb .rhb-p.wr{background:#fff4cc;color:#8a5a00}',
    '#rhb .rhb-ver{font:inherit;font-size:11px;border:1px solid #e3e6ee;background:#fff;border-radius:20px;padding:1px 9px;cursor:pointer}',
    '#rhb .rhb-det{margin-top:14px;border:1px solid #e3e6ee;border-radius:12px;padding:14px;background:#fff}',
    '#rhb .rhb-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
    '#rhb .rhb-head b{font-size:15px}',
    '#rhb .rhb-meta{display:flex;flex-wrap:wrap;gap:4px 16px;color:#667085;font-size:12px;margin:6px 0 10px}',
    '#rhb .rhb-note{font-size:11px;color:#667085}',
    '#rhb .rhb-frozen{margin:2px 0 6px}',
    '#rhb .rhb-vs{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}',
    '#rhb .rhb-vb{font:inherit;font-size:12px;border:1px solid #e3e6ee;background:#fff;border-radius:8px;padding:4px 10px;cursor:pointer;color:#1f2430}',
    '#rhb .rhb-vb.cur{border-color:#b40e4d;background:#fff3f7;font-weight:700}',
    '#rhb .rhb-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:8px}',
    '#rhb .rhb-cards.rhb-four{grid-template-columns:repeat(4,minmax(0,1fr))}',
    '#rhb .rhb-m{border:1px solid #e3e6ee;border-radius:10px;padding:8px 11px;background:#fff}',
    '#rhb .rhb-m small{display:block;color:#667085;font-size:11px}',
    '#rhb .rhb-m b{font-size:15px}',
    '#rhb .rhb-m em{display:block;font-style:normal;font-size:11px;color:#667085}',
    '#rhb .rhb-m.g{background:#e6f6ef}#rhb .rhb-m.r{background:#fdecef}#rhb .rhb-m.y{background:#fff4cc}',
    '#rhb .rhb-rem{background:#f6f7fb;border-radius:8px;padding:7px 11px;margin-bottom:8px;font-size:12px}',
    '#rhb .rhb-why{background:#fff3f7;border:1px solid #e3e6ee;border-radius:10px;padding:8px 12px;margin-bottom:8px;font-size:12px}',
    '#rhb .rhb-h4{margin:14px 0 6px;font-size:12px;color:#667085;text-transform:uppercase}',
    '#rhb tr.add td{background:#e6f6ef}#rhb tr.rm td{background:#fdecef}#rhb tr.ch td{background:#fff4cc}',
    '#rhb .rhb-tg{font-size:10px;font-weight:700;padding:1px 8px;border-radius:20px;border:1px solid #e3e6ee;text-transform:uppercase;background:#fff}',
    '#rhb :focus-visible{outline:2px solid #4a5cf0;outline-offset:1px}'
  ].join("\n");

  function rhbCss(){
    if(document.getElementById("rhbCss")) return;
    const st=document.createElement("style"); st.id="rhbCss"; st.textContent=RHB_CSS; document.head.appendChild(st);
  }
  function rhbSyncInputs(){
    const set=(id,v)=>{ const e=document.getElementById(id); if(e && e.value!==v) e.value=v; };
    set("rhbQ", RHB.q); set("rhbTeam", RHB.team); set("rhbRes", RHB.result); set("rhbPicF", RHB.pic);
  }
  function rhbRender(){
    const root=document.getElementById("rhb"); if(!root) return;
    const cc=RHB.stage==="crosscheck", rows=rhbRows();
    root.querySelectorAll("[data-rhb-st]").forEach(b=>b.classList.toggle("cur", b.getAttribute("data-rhb-st")===RHB.stage));
    const q=document.getElementById("rhbQ"); if(q) q.placeholder=cc ? "Search model, recorded by or Model PIC" : "Search model or recorded by";
    const pf=document.getElementById("rhbPicF"); if(pf) pf.hidden=!cc;
    const mn=document.getElementById("rhbMine"); if(mn){ mn.hidden=!cc; mn.classList.toggle("on", cc && RHB.mine); }
    document.getElementById("rhbChips").innerHTML=rhbChipsHtml();
    document.getElementById("rhbSum").innerHTML=rhbSumHtml(rows);
    document.getElementById("rhbHead").innerHTML=rhbHeadHtml();
    document.getElementById("rhbBody").innerHTML=rhbBodyHtml(rows);
    const ex=document.getElementById("rhbExport"); if(ex) ex.textContent="Export filtered list ("+rows.length+")";
  }
  async function rhbLoadParts(v){
    let res=null;
    try{ res=await api("GET","/api/record/history/v2/parts?stage="+RHB.stage+"&id="+encodeURIComponent(v.id)); }catch(_){ res=null; }
    RHB.parts[RHB.stage+"|"+v.id]=(res && Array.isArray(res.rows)) ? res.rows : [];
  }
  async function rhbDetail(){
    const host=document.getElementById("rhbDet"); if(!host) return;
    const tok=++RHB.tok;
    if(!RHB.sel || !RHB.versions.length || !rhbVisible(RHB.sel)){ host.innerHTML=""; return; }
    if(RHB.ver>=RHB.versions.length) RHB.ver=0;
    if(RHB.ca>=RHB.versions.length) RHB.ca=0;
    if(RHB.cb>=RHB.versions.length) RHB.cb=0;
    const need=RHB.tab==="cmp" ? [RHB.ca, RHB.cb] : [RHB.ver];
    const missing=need.map(i=>RHB.versions[i]).filter(v=>v && !RHB.parts[RHB.stage+"|"+v.id]);
    if(missing.length){
      host.innerHTML=rhbDetailHtml(true);
      await Promise.all(missing.map(rhbLoadParts));
      if(tok!==RHB.tok) return;
    }
    host.innerHTML=rhbDetailHtml(false);
  }
  async function rhbSelect(r, tab){
    RHB.sel=r; RHB.tab=tab==="cmp" ? "cmp" : "snap"; RHB.versions=[r]; RHB.ver=0; RHB.ca=0; RHB.cb=0;
    const tok=++RHB.stok;
    rhbRender();
    const host=document.getElementById("rhbDet"); if(host) host.innerHTML=rhbDetailHtml(true);
    let d=null;
    try{ d=await api("GET","/api/record/history/v2/versions?stage="+RHB.stage+"&model="+encodeURIComponent(r.model_suffix)+"&role="+encodeURIComponent(r.role)); }catch(_){ d=null; }
    if(tok!==RHB.stok) return;
    if(d && Array.isArray(d.rows) && d.rows.length) RHB.versions=d.rows;
    RHB.ver=0; RHB.cb=0; RHB.ca=RHB.versions.length>1 ? 1 : 0;
    await rhbDetail();
  }
  function rhbAfterFilter(){
    rhbRender();
    const host=document.getElementById("rhbDet"); if(!host) return;
    if(!RHB.sel || !rhbVisible(RHB.sel)) host.innerHTML="";
    else if(!host.innerHTML) rhbDetail();
  }
  function rhbDrop(k){
    if(k==="q") RHB.q=""; else if(k==="team") RHB.team=""; else if(k==="result") RHB.result=""; else if(k==="pic") RHB.pic=""; else if(k==="mine") RHB.mine=false;
    rhbSyncInputs(); rhbAfterFilter();
  }
  function rhbClear(){ RHB.q=""; RHB.team=""; RHB.result=""; RHB.pic=""; RHB.mine=false; rhbSyncInputs(); rhbAfterFilter(); }
  async function rhbLoad(){
    if(!document.getElementById("rhb")) return;
    const seq=++RHB.lseq; RHB.loading=true; RHB.err=""; rhbRender();
    let res=null;
    if(rhbDbOn()){ try{ res=await api("GET","/api/record/history/v2?stage="+RHB.stage); }catch(e){ res={ error:e.message }; } }
    else res={ rows:[] };
    if(seq!==RHB.lseq) return;
    RHB.loading=false;
    RHB.err=(!res) ? "no reply from the server" : (res.error ? String(res.error) : "");
    RHB.rows=(res && Array.isArray(res.rows)) ? res.rows.map(rhbNorm) : [];
    const keep=RHB.sel ? RHB.rows.find(r=>rhbKey(r)===rhbKey(RHB.sel)) : null;
    if(keep){ await rhbSelect(keep, RHB.tab); return; }
    RHB.sel=null; RHB.versions=[];
    const first=rhbRows()[0];
    if(first) await rhbSelect(first); else { rhbRender(); rhbDetail(); }
  }
  async function rhbExport(){
    const rows=rhbRows();
    if(!rows.length){ showToast("Nothing to export (no records match).", false); return; }
    if(!rhbDbOn()){ showToast("Export needs the database connected.", false); return; }
    try{
      const payload={ stage:RHB.stage, records: rows.map(r=>({ id:r.id, model_suffix:r.model_suffix, buyer_suffix:r.buyer_suffix, role:RHB_TEAM[r.role]||r.role,
        model_pic:r.model_pic||"", overall_result:r.overall_result, recorded_by:rhbWho(r), recorded_at:r.recorded_at, version_count:r.version_count })) };
      const rr=await fetch(API_BASE+"api/export/record-history",{ method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(payload) });
      if(!rr.ok){ showToast("Export failed.", false); return; }
      const blob=await rr.blob(), url=URL.createObjectURL(blob), a=document.createElement("a");
      a.href=url; a.download="PRISM_"+(RHB.stage==="compose"?"Compose":"Crosscheck")+"History_"+ymd(new Date())+".xlsx";
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      showToast("Exported "+rows.length+" records.", true);
    }catch(e){ showToast("Export error: "+e.message, false); }
  }
  function rhbClick(e){
    const t=e.target; if(!t || !t.closest) return;
    let b;
    if((b=t.closest("[data-rhb-st]"))){
      const st=b.getAttribute("data-rhb-st")==="compose" ? "compose" : "crosscheck";
      if(st!==RHB.stage){ RHB.stage=st; RHB.pic=""; RHB.mine=false; RHB.sel=null; RHB.versions=[]; RHB.rows=[]; rhbSyncInputs(); rhbLoad(); }
      return;
    }
    if((b=t.closest("[data-rhb-x]"))){ rhbDrop(b.getAttribute("data-rhb-x")); return; }
    if(t.closest("[data-rhb-clear]")){ rhbClear(); return; }
    if(t.closest("#rhbMine")){
      if(!RHB.mine && !rhbMe()){ showToast("Your name was not found in the PIC roster, so My models cannot filter.", false); return; }
      RHB.mine=!RHB.mine; rhbAfterFilter(); return;
    }
    if(t.closest("#rhbExport")){ rhbExport(); return; }
    if((b=t.closest("[data-rhb-v]"))){ RHB.ver=Number(b.getAttribute("data-rhb-v"))||0; rhbDetail(); return; }
    if((b=t.closest("[data-rhb-t]"))){ RHB.tab=b.getAttribute("data-rhb-t")==="cmp" ? "cmp" : "snap"; rhbDetail(); return; }
    if((b=t.closest("tr[data-rhb-k]"))){
      const k=b.getAttribute("data-rhb-k"), r=RHB.rows.find(x=>rhbKey(x)===k);
      if(r) rhbSelect(r, t.closest("[data-rhb-ver]") ? "cmp" : "snap");
    }
  }
  function rhbInput(e){
    const t=e.target, id=t && t.id; if(!id) return;
    if(id==="rhbQ"){ RHB.q=t.value; rhbAfterFilter(); }
    else if(id==="rhbTeam"){ RHB.team=t.value; rhbAfterFilter(); }
    else if(id==="rhbRes"){ RHB.result=t.value; rhbAfterFilter(); }
    else if(id==="rhbPicF"){ RHB.pic=t.value; rhbAfterFilter(); }
    else if(e.type==="change" && id==="rhbCa"){ RHB.ca=Number(t.value)||0; rhbDetail(); }
    else if(e.type==="change" && id==="rhbCb"){ RHB.cb=Number(t.value)||0; rhbDetail(); }
    else if(e.type==="change" && id==="rhbSame"){ RHB.same=!!t.checked; rhbDetail(); }
  }
  function rhbMount(){
    const panel=document.querySelector("#view-history .stage-panel"); if(!panel) return false;
    if(document.getElementById("rhb")) return true;
    rhbCss();
    panel.innerHTML=RHB_HTML;
    const root=document.getElementById("rhb");
    root.addEventListener("click", rhbClick);
    root.addEventListener("input", rhbInput);
    root.addEventListener("change", rhbInput);
    root.addEventListener("keydown", e=>{ if(e.key==="Enter" && e.target && e.target.matches && e.target.matches("tr[data-rhb-k]")) e.target.click(); });
    rhbRender();
    return true;
  }
  // The old Record History functions now drive this screen.
  loadHistory = async function(){ if(rhbMount()) await rhbLoad(); };
  buildHistoryTable = function(){ rhbRender(); };
  clearHistFilters = function(){ rhbClear(); };
  exportHistory = function(){ return rhbExport(); };
  (function(){
    const go=function(){ if(rhbMount()) rhbLoad(); };
    if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", go); else go();
  })();
      // ===== v3.42 Record History: comments =====
    // The detail card now lists the Judgement remark and every part remark that was frozen with the selected version, so a
    // comment is never hidden. A comment the card already shows is not repeated. Nothing here changes what is saved.
    (function(){
      if(typeof rhbDetailHtml!=="function" || typeof RHB==="undefined") return;
      const esc=function(s){ return typeof rhbE==="function" ? rhbE(s) : String(s==null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); };
      function cmBlock(h0){
        if(RHB.tab==="cmp") return "";
        const v=(RHB.versions||[])[RHB.ver] || RHB.sel; if(!v) return "";
        const items=[];
        const jr=String(v.manual_remark||"").trim();
        if(jr){ const ng=v.manual_result==="NG"; items.push({ tag:"Judgement "+(ng ? "NG" : "OK"), cls:ng ? "ng" : "ok", text:jr, who:[v.manual_by, v.manual_at ? String(v.manual_at).slice(0,16)+" WIB" : ""].filter(Boolean).join(" \u00B7 ") }); }
        ((RHB.parts||{})[RHB.stage+"|"+v.id]||[]).forEach(function(p){ const t=String(p.remark||"").trim(); if(t) items.push({ tag:String(p.part_no||"\u2013"), cls:"", text:t, who:"" }); });
        if(!items.length) return '<div class="rhb-cm none">No comments were saved with this version.</div>';
        const fresh=items.filter(function(it){ return h0.indexOf(esc(it.text))<0; });
        if(!fresh.length) return "";
        return '<div class="rhb-cm"><div class="rhb-cm-h">Comments <b>'+items.length+'</b></div>'+
          fresh.map(function(it){ return '<div class="rhb-cm-i"><span class="rhb-cm-t '+it.cls+'">'+esc(it.tag)+'</span><span class="rhb-cm-x">'+esc(it.text)+'</span>'+(it.who ? '<span class="rhb-cm-w">'+esc(it.who)+'</span>' : '')+'</div>'; }).join("")+'</div>';
      }
      rhbDetailHtml=(function(orig){
        return function(loading){
          const h0=orig.apply(this, arguments);
          if(loading) return h0;
          try{
            const add=cmBlock(h0); if(!add) return h0;
            const at=h0.indexOf('<div class="rhb-tabs">');
            return at<0 ? h0+add : h0.slice(0,at)+add+h0.slice(at);
          }catch(e){ console.error("[rhb comments]", e); return h0; }
        };
      })(rhbDetailHtml);
    })();

    // ===== end v3.20 Record History (B2) =====
  // ===== v3.21 Admin delete (Record History + Settings) =====
  // Admin only. The SERVER enforces it as well (requireAdmin); hiding the buttons is only for clarity.
  var RHX = { admin:false, open:false, scope:"one", reason:"", confirm:"", busy:false };
  var SX = {
    m: { stage:"both", from:"", to:"", reason:"", confirm:"", preview:null, pkey:"", busy:false, msg:"", err:false },
    r: { stage:"both", team:"", from:"", to:"", reason:"", confirm:"", preview:null, pkey:"", busy:false, msg:"", err:false }
  };
  var RHX_CSS = [
    '.rhx-bar{display:flex;justify-content:flex-end;margin:-4px 0 6px}',
    '.rhx-btn{font:inherit;font-size:12px;border:1px solid #f1b8c3;background:#fff;color:#d92d4a;border-radius:8px;padding:4px 11px;cursor:pointer}',
    '.rhx-btn:hover{background:#fdecef}',
    '.rhx-panel{border:1px solid #f1b8c3;background:#fff8f9;border-radius:10px;padding:10px 12px;margin:0 0 10px}',
    '.rhx-t{font-weight:700;color:#d92d4a;margin-bottom:6px}',
    '.rhx-panel label{display:flex;align-items:center;gap:6px;margin:3px 0;font-size:12px}',
    '.rhx-in{font:inherit;font-size:12px;width:100%;box-sizing:border-box;border:1px solid #e3e6ee;border-radius:8px;padding:6px 9px;margin-top:6px;background:#fff;color:#1f2430}',
    '.rhx-note{font-size:11px;color:#667085;margin:6px 0}',
    '.rhx-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}',
    '.rhx-danger{font:inherit;font-size:12px;font-weight:700;background:#d92d4a;color:#fff;border:0;border-radius:8px;padding:6px 13px;cursor:pointer}',
    '.rhx-danger:disabled{background:#f0a7b4;cursor:not-allowed}',
    '.rhx-plain{font:inherit;font-size:12px;background:#fff;border:1px solid #e3e6ee;border-radius:8px;padding:6px 12px;cursor:pointer;color:#1f2430}',
    '.rhx-plain:disabled{opacity:.6;cursor:not-allowed}',
    '#rhxDanger{border:1px solid #f1b8c3;border-radius:12px;padding:12px 14px;margin:12px 0;background:#fff;color:#1f2430;font-size:13px}',
    '#rhxDanger h4{margin:0 0 2px;font-size:14px;color:#d92d4a}',
    '#rhxDanger .rhx-card{border-top:1px solid #f3d3da;padding-top:10px;margin-top:10px}',
    '#rhxDanger .rhx-card b.rhx-h{display:block;font-size:13px;margin-bottom:2px}',
    '#rhxDanger select,#rhxDanger input[type=date],#rhxDanger input[type=text]{font:inherit;font-size:12px;border:1px solid #e3e6ee;border-radius:8px;padding:5px 8px;background:#fff;color:#1f2430;min-width:0}',
    '#rhxDanger input[type=text]{flex:1 1 220px}',
    '.rhx-res{font-size:12px;background:#f6f7fb;border-radius:8px;padding:7px 10px;margin-top:8px}',
    '.rhx-res.err{background:#fdecef;color:#a1122f}.rhx-res.ok{background:#e6f6ef;color:#0b6e4a}',
    '.rhx-warn{color:#a1122f;font-weight:700}'
  ].join("\n");
  function rhxCss(){ if(document.getElementById("rhxCss")) return; const st=document.createElement("style"); st.id="rhxCss"; st.textContent=RHX_CSS; document.head.appendChild(st); }
  function rhxMsg(res, fallback){ return (res && res.error) ? String(res.error) : fallback; }

  // ---------------- Record History: Delete in the detail card ----------------
  function rhxVersion(){ return (RHB.versions && RHB.versions[RHB.ver]) || RHB.sel; }
  function rhxCanGo(){ return !RHX.busy && !!RHX.reason.trim() && !!RHB.sel && RHX.confirm.trim().toUpperCase()===String(RHB.sel.model_suffix||"").toUpperCase(); }
  function rhxPanelHtml(){
    const r=RHB.sel, n=(RHB.versions||[]).length || 1, v=rhxVersion(), one=RHX.scope!=="all" || n<2;
    let h='<div class="rhx-panel" role="group" aria-label="Delete record"><div class="rhx-t">Delete record (admin)</div>';
    h+='<label><input type="radio" name="rhxScope" value="one"'+(one?' checked':'')+'> This version only: '+rhbE(rhbVLabel(RHB.ver))+'</label>';
    if(n>1) h+='<label><input type="radio" name="rhxScope" value="all"'+(!one?' checked':'')+'> All '+n+' versions of '+rhbE(r.model_suffix)+' ('+rhbE(RHB_TEAM[r.role]||r.role)+')</label>';
    h+='<input type="text" class="rhx-in" id="rhxReason" maxlength="500" placeholder="Reason (required)" value="'+rhbE(RHX.reason)+'">';
    h+='<input type="text" class="rhx-in" id="rhxConfirm" placeholder="Type '+rhbE(r.model_suffix)+' to confirm" value="'+rhbE(RHX.confirm)+'" autocomplete="off">';
    h+='<div class="rhx-note">This cannot be undone. The record, its frozen parts and its method snapshot are deleted. Your name and reason are logged.'+
       (one && n>1 ? ' The previous version becomes the latest.' : '')+(!one || n<2 ? ' The model goes back to not recorded for this team.' : '')+'</div>';
    h+='<div class="rhx-row"><button type="button" class="rhx-danger" data-rhx="go"'+(rhxCanGo()?'':' disabled')+'>'+(RHX.busy?'Deleting\u2026':(one?'Delete this version':'Delete all '+n+' versions'))+'</button>'+
       '<button type="button" class="rhx-plain" data-rhx="cancel"'+(RHX.busy?' disabled':'')+'>Cancel</button></div></div>';
    return h;
  }
  rhbDetailHtml = (function(orig){
    return function(loading){
      const h=orig.apply(this, arguments);
      if(loading || !RHX.admin || !RHB.sel) return h;
      const add=RHX.open ? rhxPanelHtml() : '<div class="rhx-bar"><button type="button" class="rhx-btn" data-rhx="open">Delete\u2026</button></div>';
      const at=h.indexOf('<div class="rhb-tabs">');
      return at<0 ? h : h.slice(0,at)+add+h.slice(at);
    };
  })(rhbDetailHtml);
  rhbSelect = (function(orig){
    return function(){ RHX.open=false; RHX.scope="one"; RHX.reason=""; RHX.confirm=""; RHX.busy=false; return orig.apply(this, arguments); };
  })(rhbSelect);
  async function rhxDelete(){
    if(!rhxCanGo()) return;
    const r=RHB.sel, v=rhxVersion(), all=RHX.scope==="all" && (RHB.versions||[]).length>1;
    RHX.busy=true; rhbDetail();
    let res=null;
    try{ res=await api("POST","/api/record/history/v2/delete",{ stage:RHB.stage, model:r.model_suffix, role:r.role, id: all ? null : v.id, all: all, reason:RHX.reason.trim(), confirm:RHX.confirm.trim() }); }catch(e){ res={ error:e.message }; }
    RHX.busy=false;
    if(!res || res.ok!==true){ showToast(rhxMsg(res, "Could not delete the record."), false); rhbDetail(); return; }
    showToast("Deleted "+res.records+" version"+(res.records===1?"":"s")+" of "+r.model_suffix+".", true);
    RHX.open=false; RHX.reason=""; RHX.confirm="";
    Object.keys(RHB.parts).forEach(k=>{ if(k.indexOf(RHB.stage+"|")===0) delete RHB.parts[k]; });
    await rhbLoad();
  }

  // ---------------- Settings: Danger zone ----------------
  function sxKey(s){ return JSON.stringify([s.stage, s.team||"", s.from, s.to]); }
  function sxModelsLine(p){
    return p.models+" model"+(p.models===1?"":"s")+", "+p.parts+" part"+(p.parts===1?"":"s")+", "+p.judgements+" saved Judgement"+(p.judgements===1?"":"s")+", "+
      p.automation+" Automation upload"+(p.automation===1?"":"s")+", "+p.remarks+" part remark"+(p.remarks===1?"":"s")+".";
  }
  function sxCanGo(c, word){ return !c.busy && !!c.preview && c.preview.count>0 && c.pkey===sxKey(c) && !!c.reason.trim() && c.confirm.trim()===word; }
  function sxResHtml(c){ return c.msg ? '<div class="rhx-res'+(c.err?' err':(c.ok?' ok':''))+'">'+c.msg+'</div>' : ''; }
  function sxDangerHtml(){
    const m=SX.m, r=SX.r, opt=(v,cur,t)=>'<option value="'+v+'"'+(v===cur?' selected':'')+'>'+t+'</option>';
    let h='<h4>Danger zone (admin only)</h4><div class="rhx-note" style="margin:0">Deletes here cannot be undone. Each one is logged with your name, the scope, the counts and your reason.</div>';
    // --- model list ---
    h+='<div class="rhx-card" data-sx="m"><b class="rhx-h">Delete model list</b>'+
       '<div class="rhx-note" style="margin:0 0 6px">Removes synced models and their parts, plus their saved Judgements, Automation uploads and part remarks. Records, rules, PIC assignments and settings are kept. A Sync brings the models back.</div>'+
       '<div class="rhx-row"><select data-sxf="stage" aria-label="Which list">'+opt("both",m.stage,"Compose and Crosscheck lists")+opt("compose",m.stage,"Compose list only (Working)")+opt("crosscheck",m.stage,"Crosscheck list only")+'</select>'+
       '<label>From <input type="date" data-sxf="from" value="'+rhbE(m.from)+'"></label><label>To <input type="date" data-sxf="to" value="'+rhbE(m.to)+'"></label>'+
       '<button type="button" class="rhx-plain" data-sxa="preview"'+(m.busy?' disabled':'')+'>Preview</button></div>'+
       '<div class="rhx-note">Dates: Request BOM Open for the Compose list, ERP Transfer for the Crosscheck list. Leave both empty for everything.</div>';
    if(m.preview && m.pkey===sxKey(m)){
      const p=m.preview;
      h+='<div class="rhx-res">Will delete: '+rhbE(sxModelsLine(p))+(p.unrecorded_judgements?' <span class="rhx-warn">'+p.unrecorded_judgements+' saved Judgement'+(p.unrecorded_judgements===1?' has':'s have')+' no record and will be lost.</span>':'')+(p.sync_running?' <span class="rhx-warn">A Sync is running: wait for it to finish before deleting.</span>':'')+'</div>';
      if(p.count>0) h+='<div class="rhx-row"><input type="text" data-sxf="reason" maxlength="500" placeholder="Reason (required)" value="'+rhbE(m.reason)+'"><input type="text" data-sxf="confirm" placeholder="Type DELETE MODELS" value="'+rhbE(m.confirm)+'" autocomplete="off">'+
           '<button type="button" class="rhx-danger" data-sxa="delete"'+(sxCanGo(m,"DELETE MODELS")?'':' disabled')+'>'+(m.busy?'Deleting\u2026':'Delete '+p.count+' model'+(p.count===1?'':'s'))+'</button></div>';
    }
    h+=sxResHtml(m)+'</div>';
    // --- records ---
    h+='<div class="rhx-card" data-sx="r"><b class="rhx-h">Delete records</b>'+
       '<div class="rhx-note" style="margin:0 0 6px">Removes saved records (every version), their frozen parts and method snapshots. Use <b>Export filtered list</b> in Record History first if you need a copy.</div>'+
       '<div class="rhx-row"><select data-sxf="stage" aria-label="Stage">'+opt("both",r.stage,"Compose and Crosscheck")+opt("crosscheck",r.stage,"Crosscheck only")+opt("compose",r.stage,"Compose only")+'</select>'+
       '<select data-sxf="team" aria-label="Team">'+opt("",r.team,"All teams")+opt("LABEL",r.team,"Label")+opt("MANUAL",r.team,"Manual")+opt("BOX",r.team,"Box")+opt("PACKING",r.team,"Packing")+'</select>'+
       '<label>From <input type="date" data-sxf="from" value="'+rhbE(r.from)+'"></label><label>To <input type="date" data-sxf="to" value="'+rhbE(r.to)+'"></label>'+
       '<button type="button" class="rhx-plain" data-sxa="preview"'+(r.busy?' disabled':'')+'>Preview</button></div>'+
       '<div class="rhx-note">Dates: the day it was recorded. Leave both empty for everything.</div>';
    if(r.preview && r.pkey===sxKey(r)){
      const p=r.preview;
      h+='<div class="rhx-res">Will delete: '+p.records+' record version'+(p.records===1?'':'s')+' of '+p.models+' model'+(p.models===1?'':'s')+', with '+p.parts+' frozen part'+(p.parts===1?'':'s')+'.</div>';
      if(p.count>0) h+='<div class="rhx-row"><input type="text" data-sxf="reason" maxlength="500" placeholder="Reason (required)" value="'+rhbE(r.reason)+'"><input type="text" data-sxf="confirm" placeholder="Type DELETE RECORDS" value="'+rhbE(r.confirm)+'" autocomplete="off">'+
           '<button type="button" class="rhx-danger" data-sxa="delete"'+(sxCanGo(r,"DELETE RECORDS")?'':' disabled')+'>'+(r.busy?'Deleting\u2026':'Delete '+p.count+' record'+(p.count===1?'':'s'))+'</button></div>';
    }
    return h+sxResHtml(r)+'</div>';
  }
  function sxRender(){ const box=document.getElementById("rhxDanger"); if(box) box.innerHTML=sxDangerHtml(); }
  function rhxSettings(){
    const box=document.getElementById("rhxDanger");
    if(!RHX.admin){ if(box) box.remove(); return; }
    if(box) return;
    const anchor=document.getElementById("npdmAdv");
    if(!anchor || !anchor.parentNode) return;
    rhxCss();
    anchor.insertAdjacentHTML("afterend", '<div id="rhxDanger">'+sxDangerHtml()+'</div>');
  }
  async function sxPreview(which){
    const c=SX[which]; c.busy=true; c.msg=""; c.err=false; c.ok=false; sxRender();
    const url=which==="m" ? "/api/sync/admin/models/preview" : "/api/record/admin/records/preview";
    let res=null;
    try{ res=await api("POST", url, { stage:c.stage, team:c.team||"", from:c.from, to:c.to }); }catch(e){ res={ error:e.message }; }
    c.busy=false;
    if(!res || res.ok!==true){ c.preview=null; c.msg=rhbE(rhxMsg(res,"Preview failed.")); c.err=true; sxRender(); return; }
    res.count = which==="m" ? res.models : res.records;
    c.preview=res; c.pkey=sxKey(c); c.confirm="";
    if(!res.count){ c.msg="Nothing matches this scope."; }
    sxRender();
  }
  async function sxDelete(which){
    const c=SX[which], word=which==="m" ? "DELETE MODELS" : "DELETE RECORDS";
    if(!sxCanGo(c, word)) return;
    c.busy=true; c.msg=""; c.err=false; c.ok=false; sxRender();
    const url=which==="m" ? "/api/sync/admin/models/delete" : "/api/record/admin/records/delete";
    let res=null;
    try{ res=await api("POST", url, { stage:c.stage, team:c.team||"", from:c.from, to:c.to, reason:c.reason.trim(), confirm:c.confirm.trim(), expected:c.preview.count }); }catch(e){ res={ error:e.message }; }
    c.busy=false; c.preview=null; c.pkey=""; c.confirm="";
    if(!res || (res.ok!==true && !res.records)){ c.msg=rhbE(rhxMsg(res,"Delete failed.")); c.err=true; sxRender(); return; }
    if(which==="m") c.msg="Deleted "+rhbE(sxModelsLine({ models:res.models||0, parts:res.parts||0, judgements:res.judgements||0, automation:res.automation||0, remarks:res.remarks||0 }))+(res.warning?' <span class="rhx-warn">'+rhbE(res.warning)+'</span>':'');
    else c.msg="Deleted "+(res.records||0)+" record version"+(res.records===1?"":"s")+" with "+(res.parts||0)+" frozen part"+(res.parts===1?"":"s")+"."+(res.error?' <span class="rhx-warn">'+rhbE(res.error)+'</span>':'');
    c.err=!!(res.warning || res.error); c.ok=!c.err; c.reason="";
    sxRender();
    showToast(which==="m" ? "Model list deleted." : "Records deleted.", true);
    if(which==="r" && document.getElementById("rhb")) rhbLoad();
    if(which==="m" && typeof reloadModels==="function"){ try{ reloadModels(); }catch(_){} }
  }

  // ---------------- one set of listeners for both places ----------------
  function rhxUpdateButtons(){
    const g=document.querySelector('#rhb [data-rhx="go"]'); if(g) g.disabled=!rhxCanGo();
    ["m","r"].forEach(w=>{ const b=document.querySelector('#rhxDanger [data-sx="'+w+'"] [data-sxa="delete"]'); if(b) b.disabled=!sxCanGo(SX[w], w==="m"?"DELETE MODELS":"DELETE RECORDS"); });
  }
  document.addEventListener("click", function(e){
    const t=e.target; if(!t || !t.closest) return;
    let b=t.closest("[data-rhx]");
    if(b && t.closest("#rhb")){
      const a=b.getAttribute("data-rhx");
      if(a==="open"){ RHX.open=true; rhbDetail(); }
      else if(a==="cancel"){ RHX.open=false; RHX.reason=""; RHX.confirm=""; rhbDetail(); }
      else if(a==="go") rhxDelete();
      return;
    }
    b=t.closest("[data-sxa]");
    if(b && t.closest("#rhxDanger")){
      const card=b.closest("[data-sx]"), w=card && card.getAttribute("data-sx"); if(!w) return;
      if(b.getAttribute("data-sxa")==="preview") sxPreview(w); else sxDelete(w);
    }
  });
  function rhxField(e){
    const t=e.target; if(!t || !t.closest) return;
    if(t.closest("#rhb")){
      if(t.id==="rhxReason"){ RHX.reason=t.value; rhxUpdateButtons(); }
      else if(t.id==="rhxConfirm"){ RHX.confirm=t.value; rhxUpdateButtons(); }
      else if(t.name==="rhxScope" && e.type==="change"){ RHX.scope=t.value==="all"?"all":"one"; rhbDetail(); }
      return;
    }
    const f=t.getAttribute && t.getAttribute("data-sxf"), card=t.closest("#rhxDanger [data-sx]");
    if(!f || !card) return;
    const c=SX[card.getAttribute("data-sx")];
    c[f]=t.value;
    if(f==="reason" || f==="confirm") rhxUpdateButtons();
    else if(e.type==="change"){ c.msg=""; sxRender(); }          // scope changed: the old preview no longer applies
  }
  document.addEventListener("input", rhxField);
  document.addEventListener("change", rhxField);

  // Settings is drawn later and may be redrawn: re-add the card whenever #npdmAdv appears without it.
  (function(){
    let queued=false;
    const check=function(){ queued=false; if(RHX.admin && document.getElementById("npdmAdv") && !document.getElementById("rhxDanger")) rhxSettings(); };
    const start=function(){
      try{ new MutationObserver(function(){ if(!queued){ queued=true; setTimeout(check, 50); } }).observe(document.body, { childList:true, subtree:true }); }catch(_){}
      (async function(){
        let res=null;
        try{ res=await api("GET","/api/whoami/access"); }catch(_){ res=null; }
        RHX.admin=!!(res && res.isAdmin);
        rhxCss();
        if(RHX.admin && RHB.sel && document.getElementById("rhbDet")) rhbDetail();
        rhxSettings();
      })();
    };
    if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", start); else start();
  })();
  // ===== end v3.21 Admin delete =====

  // ---------- RULE: Part Number ----------
// ===========================================================================
// Batch E: one sort + column-filter engine, shared by all four rule tables.
//
// Clicking the header NAME cycles the sort; clicking the small filter ICON
// opens a checkbox list. They are separate click targets on purpose -- one
// combined control cannot express "sorted by X, filtered on Y" at once.
// ===========================================================================
const RT_BLANK = "(blank)";
// Per-table state: { sortCol, sortDir, filters:{col:Set} }
const rtState = {
  mr: { sortCol:null, sortDir:null, filters:{} },
  mg: { sortCol:null, sortDir:null, filters:{} },
  rf: { sortCol:null, sortDir:null, filters:{} },
  sf: { sortCol:null, sortDir:null, filters:{} }
};
// Column definitions: [dataKey, "Header Label"]. Action columns are omitted --
// sorting or filtering by a button makes no sense.
const RT_COLS = {
  mr: [["role","Role"],["part_no","Part No"],["part_desc","Part Desc"],["part_desc_exception","Part Desc Exc"],["parent_part_no","Parent"],["parent_desc","Parent Desc"],["level","Level"],["model_name","Model"],["model_name_exception","Model Exc"],["suffix","Suffix"],["suffix_exception","Suffix Exc"],["remark","Remark"],["edited_by","Edited By"],["edited_at","Edited At"]],
  mg: [["role","Role"],["group_name","Group Name"],["part_no","Part No"],["part_desc","Part Desc"],["part_desc_exception","Part Desc Exc"],["parent_part_no","Parent"],["parent_desc","Parent Desc"],["level","Level"],["model_name","Model"],["model_name_exception","Model Exc"],["suffix","Suffix"],["suffix_exception","Suffix Exc"],["shared_key","Shared Key"],["remark","Remark"],["edited_by","Edited By"],["edited_at","Edited At"]],
  rf: [["role","Role"],["group_name","Group Name"],["part_no","Part No"],["parent_part_no","Parent Part No"],["qty","Qty"],["part_desc","Part Desc"],["part_desc_exception","Part Desc Exc"],["region","Region"],["inch","Inch"],["inch_exception","Inch Exc"],["model_name","Model"],["model_name_exception","Model Exc"],["suffix","Suffix"],["suffix_exception","Suffix Exc"],["remark","Remark"],["effective_from","Effective From"],["edited_by","Edited By"],["edited_at","Edited At"]],
  sf: [["role","Role"],["group_name","Group Name"],["part_no","Part No"],["part_no_exception","Part No Exc"],["parent_part_no","Parent Part No"],["level","Level"],["part_desc","Description"],["part_desc_exception","Desc Exc"],["parent_desc","Parent Desc"],["specification","Specification"],["model_name","Model"],["model_name_exception","Model Exc"],["suffix","Suffix"],["suffix_exception","Suffix Exc"],["result_uit","Result (UIT)"],["result_supply","Result (SUPPLY)"],["remark","Remark"],["edited_by","Edited By"],["edited_at","Edited At"]]
};
const RT_TABLE_ID = { mr:"mrTable", mg:"mgTable", rf:"rfTable", sf:"sfTable" };
// Batch J: which history bucket each table writes to.
const RT_HIST_KIND = { mr:"role", mg:"group", rf:"part", sf:"supply" };
const RT_REBUILD  = { mr:()=>buildMasterRoleTable(), mg:()=>buildMasterGroupTable(), rf:()=>buildRuleTable(), sf:()=>buildSupplyTable() };
function rtNextDir(cur){ return cur==="asc" ? "desc" : (cur==="desc" ? null : "asc"); }
function rtCmp(a,b){
  const sa=a==null?"":String(a).trim(), sb=b==null?"":String(b).trim();
  if(!sa && !sb) return 0;
  if(!sa) return 1;
  if(!sb) return -1;
  const na=Number(sa), nb=Number(sb);
  if(!isNaN(na) && !isNaN(nb)) return na===nb ? 0 : (na<nb ? -1 : 1);
  return sa.localeCompare(sb, undefined, { sensitivity:"base", numeric:true });
}
function rtIsBlank(v){ return v==null || String(v).trim()===""; }
// Blank-handling sits OUTSIDE the direction flip: if blanks went through the
// `-c` negation they would jump to the top on a descending sort and push every
// real value off the first screen.
function rtSort(rows, col, dir){
  if(!col || !dir) return rows;
  return rows.slice().sort((x,y)=>{
    const bx=rtIsBlank(x[col]), by=rtIsBlank(y[col]);
    if(bx && by) return 0;
    if(bx) return 1;
    if(by) return -1;
    const c=rtCmp(x[col],y[col]);
    return dir==="desc" ? -c : c;
  });
}
function rtDistinct(rows, col){
  const s=new Set();
  rows.forEach(r=> s.add(rtIsBlank(r[col]) ? RT_BLANK : String(r[col])));
  return [...s].sort((a,b)=>{ if(a===RT_BLANK) return 1; if(b===RT_BLANK) return -1; return rtCmp(a,b); });
}
function rtPasses(row, filters){
  for(const col of Object.keys(filters)){
    const sel=filters[col];
    if(!sel || !sel.size) continue;
    const disp = rtIsBlank(row[col]) ? RT_BLANK : String(row[col]);
    if(!sel.has(disp)) return false;
  }
  return true;
}
function rtAnyActive(key){
  const st=rtState[key];
  return !!st.sortDir || Object.keys(st.filters).some(c=> st.filters[c] && st.filters[c].size);
}
// Applied by each table's *VisibleRows() AFTER its own search/inactive filter.
function rtApply(key, rows){
  const st=rtState[key];
  return rtSort(rows.filter(r=> rtPasses(r, st.filters)), st.sortCol, st.sortDir);
}
function rtClear(key){
  const st=rtState[key];
  st.sortCol=null; st.sortDir=null; st.filters={};
  RT_REBUILD[key]();
}
const RT_FIC_SVG = '<svg viewBox="0 0 24 24"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg>';
// Rewrites <thead> for one table, so the column list lives only in RT_COLS.
function rtRenderHead(key){
  const table=document.getElementById(RT_TABLE_ID[key]); if(!table) return;
  const tr=table.querySelector("thead tr"); if(!tr) return;
  const st=rtState[key];
  const cols=RT_COLS[key];
  let html="";
  cols.forEach(([col,label])=>{
    const sorted = st.sortCol===col && st.sortDir;
    const filtered = st.filters[col] && st.filters[col].size;
    const arrow = sorted ? (st.sortDir==="asc" ? "&#9650;" : "&#9660;") : "&#9650;";
    html += `<th class="${filtered?"col-filtered":""}"><span class="rt-th">`+
      `<span class="rt-name ${sorted?"sorted":""}" data-rtsort="${col}" title="Sort by ${esc(label)}">${esc(label)}<span class="rt-arrow">${arrow}</span></span>`+
      `<span class="rt-fic ${filtered?"active":""}" data-rtfic="${col}" title="Filter ${esc(label)}">${RT_FIC_SVG}</span>`+
      `</span></th>`;
  });
  html += `<th>Actions</th>`;          // not sortable / not filterable
  tr.innerHTML = html;
  tr.querySelectorAll("[data-rtsort]").forEach(el=> el.addEventListener("click",(e)=>{
    e.stopPropagation();
    const col=el.getAttribute("data-rtsort");
    if(st.sortCol===col){ st.sortDir=rtNextDir(st.sortDir); if(!st.sortDir) st.sortCol=null; }
    else { st.sortCol=col; st.sortDir="asc"; }
    RT_REBUILD[key]();
  }));
  tr.querySelectorAll("[data-rtfic]").forEach(el=> el.addEventListener("click",(e)=>{
    e.stopPropagation();
    rtOpenFilter(key, col2label(key, el.getAttribute("data-rtfic")), el.getAttribute("data-rtfic"), el);
  }));
  const clr=document.getElementById(key+"RtClear");
  if(clr) clr.hidden = !rtAnyActive(key);
}
function col2label(key, col){ const f=RT_COLS[key].find(c=>c[0]===col); return f?f[1]:col; }
// ===========================================================================
// Batch M: resizable columns.
//
// Columns start at a fixed default width -- this is what stops the
// "filtering reflows the whole table" bug -- but every header carries a
// drag handle on its right edge, so a genuinely long value (a wildcard
// Suffix, a Model pattern) can still be widened on demand. Widths persist
// per (table, column) in localStorage. Double-click a handle to reset that
// one column back to its default.
// ===========================================================================
const COL_MIN = 60;
const COL_MIN_OVERRIDE = { qty:50, level:50, added_by:100, edited_by:100, added_at:100, edited_at:100, region:80, inch:70, inch_exception:70 };
function colMin(field){ return COL_MIN_OVERRIDE[field] || COL_MIN; }
// Per-table, per-field default width (px), sized from real data: Model/
// Suffix need room for wildcard patterns; Qty/Level/Region rarely hold more
// than a few characters; Edited By/At are fixed-format and never grow.
const RT_COL_WIDTHS = {
  rf: { role:80, group_name:160, part_no:150, parent_part_no:120, qty:60, part_desc:170, part_desc_exception:150, region:90,
        inch:80, inch_exception:80, model_name:200, model_name_exception:170,
        suffix:190, suffix_exception:150, remark:190, effective_from:110,
        edited_by:120, edited_at:120 },
  mr: { role:80, part_no:150, part_desc:170, part_desc_exception:150,
        parent_part_no:120, parent_desc:170, level:60, model_name:180,
        model_name_exception:160, suffix:170, suffix_exception:150,
        remark:190, edited_by:120, edited_at:120 },
  mg: { role:80, group_name:150, part_no:150, part_desc:170,
        part_desc_exception:150, parent_part_no:120, parent_desc:170, level:60,
        model_name:180, model_name_exception:160, suffix:170,
        suffix_exception:150, remark:190, edited_by:120, edited_at:120 },
  sf: { role:80, group_name:150, part_no:140, part_no_exception:120, parent_part_no:120,
        level:60, part_desc:150, part_desc_exception:130, parent_desc:150,
        specification:150, model_name:170, model_name_exception:150,
        suffix:160, suffix_exception:140, result_uit:110, result_supply:130,
        remark:170, edited_by:120, edited_at:120 }
};
const RT_ACTIONS_WIDTH = 84;
function colStoreKey(tableKey, field){ return `prismColW:${tableKey}:${field}`; }
function loadColWidth(tableKey, field, fallback){
  const raw = localStorage.getItem(colStoreKey(tableKey, field));
  const n = parseInt(raw, 10);
  return (!isNaN(n) && n >= colMin(field)) ? n : fallback;
}
function saveColWidth(tableKey, field, px){ localStorage.setItem(colStoreKey(tableKey, field), String(Math.round(px))); }
function resetColWidth(tableKey, field){ localStorage.removeItem(colStoreKey(tableKey, field)); }
function colWidth(tableKey, field){
  const fallback = (RT_COL_WIDTHS[tableKey] && RT_COL_WIDTHS[tableKey][field]) || 140;
  return loadColWidth(tableKey, field, fallback);
}
// Applies the current width of every column (+ Actions) as a <colgroup>, so
// table-layout:fixed obeys them without one CSS rule per column.
function applyColWidths(tableKey){
  const table = document.getElementById(RT_TABLE_ID[tableKey]); if(!table) return;
  let colgroup = table.querySelector("colgroup");
  if(!colgroup){ colgroup = document.createElement("colgroup"); table.insertBefore(colgroup, table.firstChild); }
  const cols = RT_COLS[tableKey];
  colgroup.innerHTML = cols.map(([field]) => `<col style="width:${colWidth(tableKey,field)}px">`).join("")
    + `<col style="width:${RT_ACTIONS_WIDTH}px">`;
}
// Adds a drag handle to the right edge of every header (except Actions).
// The handle stops propagation on every event it handles, so it can never be
// mistaken for a click on the sortable header text beside it.
function wireColResize(tableKey){
  const table = document.getElementById(RT_TABLE_ID[tableKey]); if(!table) return;
  const ths = table.querySelectorAll("thead th");
  const cols = RT_COLS[tableKey];
  ths.forEach((th, i) => {
    if(i >= cols.length) return;               // skip Actions -- nothing to resize into
    const field = cols[i][0];
    if(th.querySelector(".col-resize-handle")) return;   // already wired
    const handle = document.createElement("span");
    handle.className = "col-resize-handle";
    handle.title = "Drag to resize \u00B7 double-click to reset";
    th.appendChild(handle);
    let startX = 0, startW = 0, dragging = false;
    handle.addEventListener("mousedown", (e) => {
      dragging = true; startX = e.clientX; startW = th.getBoundingClientRect().width;
      handle.classList.add("dragging"); document.body.classList.add("col-resizing");
      e.preventDefault(); e.stopPropagation();
    });
    window.addEventListener("mousemove", (e) => {
      if(!dragging) return;
      const w = Math.max(colMin(field), Math.round(startW + (e.clientX - startX)));
      const idx = [...th.parentNode.children].indexOf(th);
      const col = table.querySelector(`colgroup col:nth-child(${idx+1})`);
      if(col) col.style.width = w + "px";
    });
    window.addEventListener("mouseup", () => {
      if(!dragging) return;
      dragging = false;
      handle.classList.remove("dragging"); document.body.classList.remove("col-resizing");
      const idx = [...th.parentNode.children].indexOf(th);
      const col = table.querySelector(`colgroup col:nth-child(${idx+1})`);
      if(col) saveColWidth(tableKey, field, parseInt(col.style.width, 10));
    });
    handle.addEventListener("dblclick", (e) => {
      e.stopPropagation();
      resetColWidth(tableKey, field);
      applyColWidths(tableKey);
    });
    handle.addEventListener("click", (e) => e.stopPropagation());
  });
}
// A cell whose text is clipped by ellipsis can still be read on hover.
function setCellTitles(tableKey){
  const table = document.getElementById(RT_TABLE_ID[tableKey]); if(!table) return;
  table.querySelectorAll("tbody td").forEach(td => {
    if(!td.querySelector(".rule-actions")) td.title = td.textContent.trim();
  });
}
// ===========================================================================
// Batch J: double-click a rule to see everything that ever happened to it.
//
// One expanded row at a time, newest first by default, toggleable to oldest.
// Old values are struck through in red, new values highlighted in yellow.
// ===========================================================================
const HIST_CACHE = {};                 // "kind:id" -> rows (one fetch per rule)
let histAsc = false;                   // false = newest first
function histActionLabel(a){
  return { create:"Created", edit:"Edited", deactivate:"Deactivated", reactivate:"Reactivated", delete:"Deleted" }[a] || a;
}
// Turn a stored column name into the label the user actually sees.
function histFieldLabel(key, field){
  const f=(RT_COLS[key]||[]).find(c=>c[0]===field);
  return f ? f[1] : field;
}
// ===========================================================================
// Batch N: one row PER CHANGED FIELD, not one row per action.
//
// An edit that touched two fields used to render as one row with two lines
// stacked inside "What Changed" -- unsortable, unfilterable, and visually
// messy the moment more than one field changed at once. Splitting means every
// row has exactly one Category / As Is / To Be, so both can be sorted and
// filtered like any other column.
//
// Deactivate/Reactivate are reshaped into the same Category/As Is/To Be
// shape ("Status: Active -> Inactive") instead of a one-off sentence, so the
// whole table is one consistent format regardless of action type.
// ===========================================================================
function flattenHistEntry(key, entry){
  const base = { when: entry.changed_at, action: entry.action, by: entry.changed_by||"unknown" };
  if(entry.action==="create")     return [{ ...base, category:"", as_is:"", to_be:"" }];
  if(entry.action==="deactivate") return [{ ...base, category:"Status", as_is:"Active", to_be:"Inactive" }];
  if(entry.action==="reactivate") return [{ ...base, category:"Status", as_is:"Inactive", to_be:"Active" }];
  if(entry.action==="delete")     return [{ ...base, category:"Status", as_is:"Inactive", to_be:"Deleted" }];
  const changes = entry.changes||[];
  if(!changes.length) return [{ ...base, category:"", as_is:"", to_be:"" }];
  return changes.map(c=> ({ ...base, category: histFieldLabel(key,c.field),
    as_is: c.from==null?"":String(c.from), to_be: c.to==null?"":String(c.to) }));
}
function flattenHistRows(key, rows){
  const out=[]; rows.forEach(r=> out.push(...flattenHistEntry(key, r))); return out;
}
// ---- sort + filter state, scoped to the currently-open popup ----
let histSortCol = "when", histSortDir = "desc";   // starts newest-first
const histFilterState = { action:new Set(), by:new Set(), category:new Set() };
function histIsBlank(v){ return v==null || String(v).trim()===""; }
function histCmp(a,b){
  const sa=a==null?"":String(a).trim(), sb=b==null?"":String(b).trim();
  if(!sa&&!sb) return 0; if(!sa) return 1; if(!sb) return -1;
  return sa.localeCompare(sb, undefined, { sensitivity:"base", numeric:true });
}
function histSortRows(rows){
  if(!histSortCol || !histSortDir) return rows;
  return rows.slice().sort((x,y)=>{
    const bx=histIsBlank(x[histSortCol]), by=histIsBlank(y[histSortCol]);
    if(bx&&by) return 0; if(bx) return 1; if(by) return -1;
    const c=histCmp(x[histSortCol],y[histSortCol]);
    return histSortDir==="desc" ? -c : c;
  });
}
function histFilterPasses(row){
  for(const col of Object.keys(histFilterState)){
    const sel=histFilterState[col]; if(!sel.size) continue;
    const disp = histIsBlank(row[col]) ? "(blank)" : String(row[col]);
    if(!sel.has(disp)) return false;
  }
  for(const col of Object.keys(histTextFilterState)){
    const needle = histTextFilterState[col]; if(!needle) continue;
    const hay = String(row[col]==null?"":row[col]).toLowerCase();
    if(!hay.includes(needle.toLowerCase())) return false;
  }
  return true;
}
function histDistinctValues(allRows, col){
  const s=new Set(); allRows.forEach(r=> s.add(histIsBlank(r[col]) ? "(blank)" : String(r[col])));
  return [...s].sort((a,b)=>{ if(a==="(blank)") return 1; if(b==="(blank)") return -1; return histCmp(a,b); });
}
function histValueCell(v){
  const t = (v==null?"":String(v)).trim();
  return t==="" ? `<span class="hist-blank">(blank)</span>` : esc(v);
}
const HIST_HEAD_COLS = [["when","When"],["action","Action"],["by","By"],["category","Category"]];
const histTextFilterState = { as_is:"", to_be:"" };
function histRenderHead(allRows){
  const left = `<tr>` + HIST_HEAD_COLS.map(([col,label])=>{
    const sorted = histSortCol===col && histSortDir;
    const filtered = histFilterState[col] && histFilterState[col].size;
    const arrow = sorted ? (histSortDir==="asc" ? "&#9650;" : "&#9660;") : "&#9650;";
    const fic = (col!=="when")
      ? `<span class="hn-fic ${filtered?"active":""}" data-hnfic="${col}" title="Filter ${esc(label)}"><svg viewBox="0 0 24 24"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg></span>`
      : "";
    return `<th class="${filtered?"hn-filtered":""}"><span class="hn-name ${sorted?"sorted":""}" data-hnsort="${col}">${esc(label)}<span class="hn-arrow">${arrow}</span></span>${fic}</th>`;
  }).join("");
  const right = ["as_is","to_be"].map(col=>{
    const label = col==="as_is" ? "As Is" : "To Be";
    const filtered = !!histTextFilterState[col];
    const fic = `<span class="hn-fic ${filtered?"active":""}" data-hntextfic="${col}" title="Filter ${esc(label)}"><svg viewBox="0 0 24 24"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg></span>`;
    return `<th class="${filtered?"hn-filtered":""}"><span class="hn-name" style="cursor:default;">${esc(label)}</span>${fic}</th>`;
  }).join("");
  return left + right + `</tr>`;
}
function histValue(v){
  const s = v==null ? "" : String(v);
  return s.trim()==="" ? `<span class="hist-blank">(blank)</span>` : esc(s);
}
// Turn a stored column name into the label the user actually sees.
function histFieldLabel(key, field){
  const f=(RT_COLS[key]||[]).find(c=>c[0]===field);
  return f ? f[1] : field;
}
function histChangesHtml(key, entry){
  if(entry.action==="create")     return `<span class="hist-creator">Created this rule</span>`;
  if(entry.action==="deactivate") return `<span class="hist-blank">Rule deactivated \u2014 it no longer affects validation</span>`;
  if(entry.action==="reactivate") return `<span class="hist-blank">Rule reactivated</span>`;
  const ch = entry.changes||[];
  if(!ch.length) return `<span class="hist-blank">No field changed</span>`;
  return ch.map(c=>
    `<div class="hist-chg"><span class="hist-field">${esc(histFieldLabel(key,c.field))}</span>: `+
    `<span class="hist-from">${histValue(c.from)}</span>`+
    `<span class="hist-arrow">&rarr;</span>`+
    `<span class="hist-to">${histValue(c.to)}</span></div>`
  ).join("");
}
function histTableHtml(key, rawRows){
  if(!rawRows.length) return `<div class="hist-box"><div class="hist-empty">No history recorded for this rule.</div></div>`;
  const allRows = flattenHistRows(key, rawRows);
  const shown = histSortRows(allRows.filter(histFilterPasses));
  const body = shown.map(r=>{
    const catCell = r.category ? `<span class="hist-field">${esc(r.category)}</span>` : `<span class="hist-blank">\u2013</span>`;
    let valCell;
    if(r.action==="create") valCell = `<td colspan="2"><span class="hist-creator">Created this rule</span></td>`;
    else valCell = `<td>${histValueCell(r.as_is)}</td><td class="hist-to-cell">${histValueCell(r.to_be)}</td>`;
    return `<tr><td>${esc(r.when)}</td><td><span class="hist-act ${esc(r.action)}">${esc(histActionLabel(r.action))}</span></td>`+
           `<td>${esc(r.by)}</td><td>${catCell}</td>${valCell}</tr>`;
  }).join("");
  return `<div class="hist-box"><div class="hist-head"><span class="hist-title">Change history (${rawRows.length} action${rawRows.length===1?"":"s"}, ${allRows.length} field change${allRows.length===1?"":"s"})</span></div>`+
    `<table class="hist-tbl"><thead>${histRenderHead(allRows)}</thead><tbody>${body}</tbody></table></div>`;
}
function closeRuleHistModal(){ const ov=document.getElementById("ruleHistOverlay"); if(ov) ov.hidden=true; }
async function toggleRuleHistory(key, ruleId, tr){
  const kind = RT_HIST_KIND[key];
  const cacheKey = kind+":"+ruleId;
  const overlay=document.getElementById("ruleHistOverlay");
  const body=document.getElementById("ruleHistBody");
  const titleEl=document.getElementById("ruleHistTitle");
  if(!overlay || !body) return;
  const label = tr ? [...tr.cells].slice(0,2).map(td=>td.textContent.trim()).filter(Boolean).join(" \u00B7 ") : "";
  if(titleEl) titleEl.textContent = "Change History" + (label ? (" \u2014 " + label) : "");
  // Fresh popup, fresh sort/filter -- state from a previously opened rule
  // should not leak into this one.
  histSortCol="when"; histSortDir="desc";
  Object.keys(histFilterState).forEach(k=> histFilterState[k]=new Set());
  Object.keys(histTextFilterState).forEach(k=> histTextFilterState[k]="");
  overlay.hidden=false;
  body.innerHTML = `<div class="hist-empty">Loading\u2026</div>`;
  let rows = HIST_CACHE[cacheKey];
  if(!rows){
    const res = await api("GET", `/api/rule-history/${kind}/${ruleId}`);
    rows = (res && res.rows) ? res.rows : [];
    HIST_CACHE[cacheKey] = rows;
  }
  const paint=()=>{
    body.innerHTML = histTableHtml(key, rows);
    const table = body.querySelector("table.hist-tbl"); if(!table) return;
    const allFlat = flattenHistRows(key, rows);
    table.querySelectorAll("[data-hnsort]").forEach(el=> el.addEventListener("click",()=>{
      const col=el.getAttribute("data-hnsort");
      if(histSortCol===col){ histSortDir = histSortDir==="asc" ? "desc" : (histSortDir==="desc" ? null : "asc"); if(!histSortDir) histSortCol=null; }
      else { histSortCol=col; histSortDir="asc"; }
      paint();
    }));
    table.querySelectorAll("[data-hnfic]").forEach(el=> el.addEventListener("click",(e)=>{
      e.stopPropagation();
      const col=el.getAttribute("data-hnfic");
      const label = HIST_HEAD_COLS.find(c=>c[0]===col)[1];
      openChecklistFilter(el, label, histDistinctValues(allFlat,col), histFilterState[col], (s)=>{
        histFilterState[col]=s; paint();
      });
    }));
    table.querySelectorAll("[data-hntextfic]").forEach(el=> el.addEventListener("click",(e)=>{
      e.stopPropagation();
      const col=el.getAttribute("data-hntextfic");
      histOpenTextFilter(el, col, paint);
    }));
  };
  paint();
}
// A small text box instead of a checkbox list -- As Is / To Be are mostly
// one-off diff text, so "narrows as you type" is more useful than a list of
// (usually all-distinct) values to tick.
function histOpenTextFilter(iconEl, col, repaint){
  closeColPop();
  const pop=document.getElementById("colpop");
  pop.onclick=(e)=>e.stopPropagation();
  pop.innerHTML =
    `<input type="text" class="filter-search" id="histTextInput" placeholder="Type to filter\u2026" value="${esc(histTextFilterState[col])}"/>`+
    `<div class="foot"><button id="histTextClear">Clear</button></div>`;
  positionPop(pop, iconEl);
  const input=document.getElementById("histTextInput");
  if(input){
    input.focus(); input.select();
    input.addEventListener("input",()=>{ histTextFilterState[col]=input.value; repaint(); });
  }
  document.getElementById("histTextClear").addEventListener("click",()=>{
    histTextFilterState[col]=""; closeColPop(); repaint();
  });
}
// Source rows for the filter list: everything the table would show WITHOUT
// this column's own filter, so unticking a value never makes it vanish.
function rtSourceRows(key, col){
  const all = { mr:()=>MASTER_ROLE, mg:()=>MASTER_GROUP, rf:()=>RULES, sf:()=>MASTER_SUPPLY }[key]();
  const showInactive = { mr:mrShowInactive, mg:mgShowInactive, rf:rShowInactive, sf:sfShowInactive }[key];
  const base = showInactive ? all.slice() : all.filter(r=> r.active!==false);
  const others={}; Object.keys(rtState[key].filters).forEach(c=>{ if(c!==col) others[c]=rtState[key].filters[c]; });
  return base.filter(r=> rtPasses(r, others));
}
function rtOpenFilter(key, label, col, iconEl){
  const st=rtState[key];
  const values=rtDistinct(rtSourceRows(key,col), col);
  const sel=st.filters[col] || new Set();
  closeColPop();
  const pop=document.getElementById("colpop"); pop.onclick=(e)=>e.stopPropagation();
  pop.innerHTML =
    `<input type="text" class="filter-search" id="rtSearch" placeholder="Search ${esc(label)}..."/>`+
    `<div class="list" id="rtList">${values.map(v=>`<label class="opt"><input type="checkbox" value="${String(v).replace(/"/g,"&quot;")}" ${sel.has(v)?"checked":""}/> ${esc(v)}</label>`).join("")||'<div class="hint">No values</div>'}</div>`+
    `<div class="foot"><button id="rtClearBtn">Clear</button><button class="apply" id="rtApplyBtn">Apply</button></div>`;
  const search=document.getElementById("rtSearch");
  positionPop(pop, iconEl, ()=>{ if(search) search.focus(); });
  const apply=()=>{
    const s=new Set([...pop.querySelectorAll("#rtList input:checked")].map(i=>i.value));
    if(s.size) st.filters[col]=s; else delete st.filters[col];
    closeColPop(); RT_REBUILD[key]();
  };
  if(search){
    search.addEventListener("input",()=>{ const t=search.value.trim().toLowerCase(); pop.querySelectorAll("#rtList .opt").forEach(o=>{ o.style.display=o.textContent.toLowerCase().includes(t)?"":"none"; }); });
    // Batch I: same Enter behaviour as every other filter.
    wireFilterEnter(search, values, (s)=>{
      if(s.size) st.filters[col]=s; else delete st.filters[col];
      closeColPop(); RT_REBUILD[key]();
    }, apply);
  }
  document.getElementById("rtApplyBtn").addEventListener("click", apply);
  document.getElementById("rtClearBtn").addEventListener("click",()=>{ delete st.filters[col]; closeColPop(); RT_REBUILD[key](); });
}
// ===========================================================================
// Batch F: OR-condition slots.
//
// Several rule fields accept "/" to mean OR -- e.g. Suffix "*H/*P/*U", or
// Inch "<=50/>=60". Typing that by hand in one cramped box was error-prone,
// so each condition gets its own input:
//
//   Parent Part No*                    [+]      <- "+" lives on the LABEL row,
//   [ AAA* or 1LV                   ]              pushed to the far right
//   [ EBT*                       ][x]
//
// ONE SLOT = ONE WHOLE CONDITION. A range keeps its dash and stays in a
// single slot ("50-55"); only genuine OR-alternatives get separate slots.
//
// WHY "+" IS ON THE LABEL, NOT IN THE SLOT:
//   * the input then spans the field's full width, so its left edge lines up
//     with the label text (an earlier build reserved a gutter for the word
//     "or", which pushed every input out of alignment)
//   * the button costs the input row no width, keeping the form narrower
//   * "add another condition" is a field-level action, so one button per
//     field is more honest than one per slot
//
// Nothing changes on the wire or in the database: slots are joined with "/"
// on save and split on "/" when a rule is loaded for editing, so existing
// rules keep working and Bulk Import is unaffected.
// ===========================================================================
const OR_SEP = "/";
// id -> {} (placeholder + datalist are read off the original input at upgrade
// time, so they are never duplicated here).
//
// NOT included, deliberately:
//   Part No (rf/mr/mg)  - identifies the rule. Part Number already freezes it
//                         on edit (D6); "AGX* or MEZ*" is two rules, not one.
//   Role (sf)           - blank already means "all roles", so an OR-list is
//                         either redundant or better written as separate rules.
//   Group Name (rf/mg)  - matched exactly against the Master list, not a pattern
//   Remark              - prose, not a condition
//   Result (UIT/SUPPLY) - expected VALUES, not patterns ("G or P" is two rules)
//   Effective From      - a date input
//   Role (mr/mg)        - a <select>, single choice by construction
const OR_FIELDS = {
  // Master -> Role
  mrDesc:{}, mrDescExc:{}, mrParent:{}, mrParentDesc:{}, mrLevel:{},
  mrModel:{}, mrModelExc:{}, mrSuffix:{}, mrSuffixExc:{},
  // Master -> Group Name
  mgDesc:{}, mgDescExc:{}, mgParent:{}, mgParentDesc:{}, mgLevel:{},
  mgModel:{}, mgModelExc:{}, mgSuffix:{}, mgSuffixExc:{},
  // Part Number
  rfParent:{}, rfDesc:{}, rfDescExc:{}, rfRegion:{}, rfInch:{}, rfInchExc:{},
  rfModel:{}, rfModelExc:{}, rfSuffix:{}, rfSuffixExc:{},
  // Supply Type
  sfPart:{}, sfPartExc:{}, sfParent:{}, sfLevel:{}, sfDesc:{},
  sfDescExc:{}, sfParentDesc:{}, sfSpec:{}, sfModel:{}, sfModelExc:{},
  sfSuffix:{}, sfSuffixExc:{}
};
function orBox(fieldId){ return document.querySelector(`[data-orfield="${fieldId}"]`); }
function orSplit(value){
  const parts=String(value==null?"":value).split(OR_SEP).map(s=>s.trim());
  return parts.length ? parts : [""];
}
function orJoin(vals){
  return (vals||[]).map(v=>String(v==null?"":v).trim()).filter(Boolean).join(OR_SEP);
}
// Read straight from the DOM rather than a shadow array -- one source of
// truth, so the two can never drift apart.
function orValues(box){ return [...box.querySelectorAll(".or-input")].map(i=>i.value); }
// Renders the slot stack only. The "+" is NOT here -- it is created once on
// the label by orInit(), so the input can use the field's whole width.
function orRender(fieldId, vals){
  const box=orBox(fieldId); if(!box) return;
  const cfg=OR_FIELDS[fieldId]||{};
  const list=cfg.list ? ` list="${cfg.list}"` : "";
  const locked=box.classList.contains("or-locked");
  const rows=(vals && vals.length) ? vals : [""];
  box.innerHTML = rows.map((v,i)=>{
    const ph=(i===0 && cfg.placeholder) ? ` placeholder="${String(cfg.placeholder).replace(/"/g,"&quot;")}"` : "";
    // Only slots 2+ get a remove button; slot 1 always stays.
    const del=(i>0 && !locked) ? `<button type="button" class="or-del" data-i="${i}" tabindex="-1" title="Remove this condition">&times;</button>` : "";
    return `<div class="or-slot">`+
      `<input type="text" class="or-input" data-i="${i}"${list}${ph} value="${String(v==null?"":v).replace(/"/g,"&quot;")}"${locked?" readonly":""} autocomplete="off" />`+
      del+
    `</div>`;
  }).join("");
  box.querySelectorAll(".or-del").forEach(btn=> btn.addEventListener("click",()=>{
    const cur=orValues(box); cur.splice(Number(btn.dataset.i),1);
    orRender(fieldId, cur.length?cur:[""]);
  }));
}
// Append an empty condition and focus it. Wired to the "+" on the label.
function orAddSlot(fieldId){
  const box=orBox(fieldId); if(!box) return;
  if(box.classList.contains("or-locked")) return;
  const cur=orValues(box); cur.push("");
  orRender(fieldId, cur);
  const inputs=box.querySelectorAll(".or-input");
  if(inputs.length) inputs[inputs.length-1].focus();
}
function orGet(fieldId){ const box=orBox(fieldId); return box ? orJoin(orValues(box)) : ""; }
function orSet(fieldId, value){ orRender(fieldId, orSplit(value)); }
// Read/write a rule-form field whether or not it is a slot field, so the rest
// of the form code does not care which kind it is.
function fieldValue(id){
  if(orBox(id)) return orGet(id);
  const el=document.getElementById(id);
  return el ? el.value : "";
}
function fieldSet(id, val){
  if(orBox(id)){ orSet(id, val); return; }
  const el=document.getElementById(id); if(el) el.value = val==null ? "" : val;
}
// Turn the plain <input>s listed in OR_FIELDS into slot containers, and put a
// single "+" at the right-hand end of each one's label.
function orInit(){
  Object.keys(OR_FIELDS).forEach(id=>{
    const el=document.getElementById(id);
    if(!el || el.tagName!=="INPUT") return;        // already upgraded, or a <select>
    const cfg=OR_FIELDS[id];
    cfg.placeholder = el.getAttribute("placeholder") || "";
    const list=el.getAttribute("list"); if(list) cfg.list=list;
    const box=document.createElement("div");
    box.className="or-slots";
    box.setAttribute("data-orfield", id);
    const field=el.parentNode;
    field.replaceChild(box, el);
    if(field.classList) field.classList.add("has-or");   // widens the column (no :has() needed)
    const lbl=field.querySelector("label");
    if(lbl && !lbl.querySelector(".or-add")){
      const btn=document.createElement("button");
      btn.type="button"; btn.className="or-add"; btn.tabIndex=-1;
      btn.title="Add another condition (OR)";
      btn.textContent="+";
      btn.addEventListener("click", ()=> orAddSlot(id));
      lbl.appendChild(btn);                         // CSS margin-left:auto pushes it right
    }
    orRender(id, [""]);
  });
}
function distinctRegions(){ return [...new Set(Object.values(REGIONMAP).filter(Boolean))].sort(); }
// Mirrors roleForGroup() in routes/rules.js. Shown read-only so the pairing is
// visible while typing; the server looks it up again on save regardless, so a
// stale or edited value here cannot affect what gets stored.
function partRoleFor(groupName){
  const g=String(groupName||"").trim().toUpperCase();
  if(!g) return "";
  const hit=MASTER_GROUP.find(x=> String(x.group_name||"").trim().toUpperCase()===g && x.active!==false);
  return hit ? String(hit.role||"").toUpperCase() : "";
}
function syncPartRole(){
  const el=document.getElementById("rfRoleShow"); if(!el) return;
  el.value = partRoleFor(fieldValue("rfGroup"));
}
  // ===== v3.24 Group picker (Part Number + Supply Type) =====
  // The Group Name box on the Part Number and Supply Type forms. A group must already exist in Master > Group Name.
  //   - own dropdown: A-Z, scrollable, your team's groups first, each with its Role and rule count
  //   - status: "✓ LABEL · 3 P/N rules" / "⚠ Did you mean ENERGY LABEL?" / "✕ Not a group yet" (+ jump to Master)
  //   - Add / Update Rule is blocked for "Did you mean" and "Not a group yet"
  //   - picking a group filters the table below to its rules ("Show all rules" undoes it)
  //   - Part No already in that group -> warning only
  var GP = { filter:{ rf:"", sf:"" }, noAuto:{ rf:"", sf:"" }, last:{}, open:"", hi:-1, items:[] };
  var GP_F = {
    rf: { input:"rfGroup", part:"rfPart", btn:"rfAddBtn", unit:"P/N rule", rows:()=>(typeof RULES!=="undefined"?RULES:[]), edit:()=>(typeof rfEditId!=="undefined"?rfEditId:null),
          rebuild:()=>{ try{ rCurrentPage=1; }catch(_){} buildRuleTable(); }, role:()=>{ try{ syncPartRole(); }catch(_){} } },
    sf: { input:"sfGroup", part:"sfPart", btn:"sfAddBtn", unit:"supply rule", rows:()=>(typeof MASTER_SUPPLY!=="undefined"?MASTER_SUPPLY:[]), edit:()=>(typeof sfEditId!=="undefined"?sfEditId:null),
          rebuild:()=>{ try{ sfPage=1; }catch(_){} buildSupplyTable(); }, role:()=>{ try{ syncSupplyRole(); }catch(_){} } }
  };
  function gpNorm(s){ return String(s==null?"":s).trim().replace(/\s+/g," ").toUpperCase(); }
  function gpKey(s){ let k=gpNorm(s).replace(/[^A-Z0-9]/g,""); if(k.length>3 && /S$/.test(k)) k=k.slice(0,-1); return k; }
  function gpE(s){ return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function gpDist(a,b){
    if(a===b) return 0; if(!a) return b.length; if(!b) return a.length;
    let p=[]; for(let j=0;j<=b.length;j++) p[j]=j;
    for(let i=1;i<=a.length;i++){ const c=[i]; for(let j=1;j<=b.length;j++) c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1)); p=c; }
    return p[b.length];
  }
  function gpVal(id){ try{ const v=fieldValue(id); if(v!=null) return String(v); }catch(_){} const e=document.getElementById(id); return e?String(e.value||""):""; }
  function gpSet(id,v){ try{ fieldSet(id,v); }catch(_){ const e=document.getElementById(id); if(e) e.value=v; } }
  function gpTeam(){ try{ return gpNorm(IDENTITY && IDENTITY.rosterTeam); }catch(_){ return ""; } }
  // Active groups from Master > Group Name: { NAME: ROLE }
  function gpGroups(){
    const out={};
    (typeof MASTER_GROUP!=="undefined" && Array.isArray(MASTER_GROUP) ? MASTER_GROUP : []).forEach(r=>{
      if(r.active===false) return; const n=gpNorm(r.group_name); if(n && !out[n]) out[n]=gpNorm(r.role||"LABEL");
    });
    return out;
  }
  function gpCount(k, name){ return GP_F[k].rows().filter(r=>r.active!==false && gpNorm(r.group_name)===name).length; }
  function gpCountTxt(k, n){ return n ? n+" "+GP_F[k].unit+(n===1?"":"s") : "no "+GP_F[k].unit+"s yet"; }
  function gpRolePill(role){ const r=gpNorm(role)||"LABEL"; return '<span class="gp-role ' + r.toLowerCase() + '">' + gpE(r) + '</span>'; }   // v3.24a team colors
  function gpStatusOf(k, raw){
    const name=gpNorm(raw); if(!name) return { kind:"empty" };
    const g=gpGroups();
    if(g[name]) return { kind:"exists", name:name, role:g[name], n:gpCount(k,name) };
    const key=gpKey(name), sim=[];
    Object.keys(g).forEach(x=>{ const gk=gpKey(x); if(!gk) return; const d=gk===key?0:gpDist(gk,key), lim=Math.max(gk.length,key.length)<=6?1:2; if(d<=lim) sim.push({name:x,d:d}); });
    sim.sort((a,b)=>a.d-b.d || a.name.localeCompare(b.name));
    if(sim.length) return { kind:"similar", name:name, best:sim[0].name };
    return { kind:"missing", name:name };
  }
  function gpGate(k){
    const st=gpStatusOf(k, gpVal(GP_F[k].input));
    if(st.kind==="similar") return 'Group Name "'+st.name+'" is not a group. Did you mean "'+st.best+'"?';
    if(st.kind==="missing") return 'Group Name "'+st.name+'" is not a group yet. Add it in Master > Group Name first.';
    return "";
  }
  // ---------------- status + part warning ----------------
  function gpBox(k, which){
    const id="gp"+which+"_"+k; let el=document.getElementById(id); if(el) return el;
    const inp=document.getElementById(which==="St"?GP_F[k].input:GP_F[k].part); if(!inp || !inp.parentNode) return null;
    el=document.createElement("div"); el.id=id; el.className="gp-st"; el.setAttribute("aria-live","polite");
    inp.parentNode.insertBefore(el, inp.nextSibling); return el;
  }
  function gpStatusHtml(k, st){
    if(st.kind==="empty") return "";
    if(st.kind==="exists") return '<span class="gp-ok">\u2713 '+gpE(st.role)+' \u00B7 '+gpE(gpCountTxt(k,st.n))+'</span> '+
      (GP.filter[k]===st.name ? '<button type="button" class="gp-lnk" data-gp="all" data-k="'+k+'">Show all rules</button>' : '<button type="button" class="gp-lnk" data-gp="only" data-k="'+k+'">Show its rules</button>');
    if(st.kind==="similar") return '<span class="gp-warn">\u26A0 Did you mean '+gpE(st.best)+'?</span> <button type="button" class="gp-lnk" data-gp="use" data-k="'+k+'" data-v="'+gpE(st.best)+'">Use '+gpE(st.best)+'</button>';
    return '<span class="gp-bad">\u2715 Not a group yet</span> <button type="button" class="gp-lnk" data-gp="master" data-k="'+k+'" data-v="'+gpE(st.name)+'">Add it in Master \u2192 Group Name</button>';
  }
  function gpPartHtml(k){
    const name=gpNorm(gpVal(GP_F[k].input)), part=gpNorm(gpVal(GP_F[k].part)); if(!name || !part) return "";
    const ed=GP_F[k].edit();
    const dup=GP_F[k].rows().some(r=>r.active!==false && gpNorm(r.group_name)===name && gpNorm(r.part_no)===part && String(r.id)!==String(ed));
    return dup ? '<span class="gp-warn">\u26A0 '+gpE(part)+' is already in '+gpE(name)+'</span>' : "";
  }
  function gpRender(k){
    const a=gpBox(k,"St"); if(a){ const h=gpStatusHtml(k, gpStatusOf(k, gpVal(GP_F[k].input))); if(a.innerHTML!==h) a.innerHTML=h; }
    const b=gpBox(k,"Pn"); if(b){ const h=gpPartHtml(k); if(b.innerHTML!==h) b.innerHTML=h; }
  }
  function gpSync(k){
    const st=gpStatusOf(k, gpVal(GP_F[k].input));
    if(st.kind!=="exists") GP.noAuto[k]="";
    const want=(st.kind==="exists" && GP.noAuto[k]!==st.name) ? st.name : "";
    if(want!==GP.filter[k]){ GP.filter[k]=want; try{ GP_F[k].rebuild(); }catch(_){} }
    gpRender(k);
  }
  // ---------------- dropdown ----------------
  function gpItems(k){
    const g=gpGroups(), q=gpNorm(gpVal(GP_F[k].input)), team=gpTeam();
    let names=Object.keys(g).filter(n=>!q || n.indexOf(q)>=0).sort((a,b)=>a.localeCompare(b));
    const mine=names.filter(n=>g[n]===team), rest=names.filter(n=>g[n]!==team);
    const it=x=>({ v:x, role:g[x], c:gpCountTxt(k, gpCount(k,x)) });
    return { mine:mine.map(it), rest:rest.map(it), all:mine.concat(rest).map(it), team:team };
  }
  function gpMenu(){
    let m=document.getElementById("gpMenu"); if(m) return m;
    m=document.createElement("div"); m.id="gpMenu"; m.className="gp-menu"; m.setAttribute("role","listbox"); m.hidden=true;
    m.addEventListener("mousedown", e=>e.preventDefault());
    m.addEventListener("click", e=>{ const it=e.target.closest("[data-i]"); if(it) gpPick(Number(it.getAttribute("data-i"))); });
    return m;
  }
  function gpOpen(k){
    const inp=document.getElementById(GP_F[k].input); if(!inp || !inp.parentNode) return;
    const m=gpMenu();
    if(m.parentNode!==inp.parentNode || m.previousSibling!==inp) inp.parentNode.insertBefore(m, inp.nextSibling);   // sits right under this box
    const d=gpItems(k); GP.open=k; GP.items=d.all; if(GP.hi>=GP.items.length) GP.hi=-1;
    let i=0; const row=x=>'<div class="gp-it'+(i===GP.hi?' hi':'')+'" role="option" data-i="'+(i++)+'"><span>'+gpE(x.v)+'</span><small>'+gpRolePill(x.role)+' <span class="gp-count">\u00B7 '+gpE(x.c)+'</span></small></div>';
    let h="";
    if(d.mine.length && d.rest.length) h+='<div class="gp-sec">Your team '+gpRolePill(d.team)+'</div>';
    h+=d.mine.map(row).join("");
    if(d.mine.length && d.rest.length) h+='<div class="gp-sec">Other teams</div>';
    h+=d.rest.map(row).join("");
    if(!d.all.length) h='<div class="gp-none">No group matches. Groups are added in Master \u2192 Group Name.</div>';
    m.style.left=inp.offsetLeft+"px"; m.style.top=(inp.offsetTop+inp.offsetHeight+2)+"px"; m.style.minWidth=Math.max(260, inp.offsetWidth)+"px";
    m.innerHTML=h; m.hidden=false;
  }
  function gpClose(){ GP.open=""; GP.hi=-1; const m=document.getElementById("gpMenu"); if(m) m.hidden=true; }
  function gpPick(i){
    const k=GP.open, x=GP.items[i]; if(!k || !x) return;
    gpSet(GP_F[k].input, x.v); GP_F[k].role(); gpClose(); GP.last[k]=null; gpTick();
  }
  function gpToMaster(name){
    try{ setRuleTab("master"); }catch(_){}
    try{ setMasterSub("group"); }catch(_){}
    setTimeout(()=>{ gpSet("mgGroup", name); const e=document.getElementById("mgGroup"); if(e){ try{ e.focus(); }catch(_){} } }, 300);
  }
  // ---------------- wiring ----------------
  var GP_CSS=[
    '.gp-st{font-size:11px;line-height:1.35;margin-top:3px}',
    '.gp-ok{color:#0b7a50;font-weight:600}.gp-warn{color:#9a5b00;font-weight:600}.gp-bad{color:#c0233f;font-weight:600}',
    '.gp-lnk{font:inherit;font-size:11px;background:none;border:0;padding:0 2px;color:#b40e4d;text-decoration:underline;cursor:pointer}',
    '.gp-menu{position:absolute;z-index:9999;max-height:300px;overflow-y:auto;background:#fff;border:1px solid #e3e6ee;border-radius:10px;box-shadow:0 8px 24px rgba(20,24,40,.14);padding:4px}',
    '.gp-it{display:flex;justify-content:space-between;gap:14px;align-items:center;padding:7px 10px;border-radius:7px;cursor:pointer;font-size:13px;color:#1f2430}',
    '.gp-it small{color:#667085;font-size:11px;white-space:nowrap;display:inline-flex;align-items:center;gap:4px}',
    '.gp-role{display:inline-block;border-radius:999px;padding:1px 7px;font-size:10px;font-weight:700;line-height:16px;letter-spacing:.15px}',
    '.gp-role.label{background:#e9f2ff;color:#2264c7}',
    '.gp-role.manual{background:#f1eafe;color:#7546b8}',
    '.gp-role.box{background:#fff0df;color:#b86108}',
    '.gp-role.packing{background:#e7f7ee;color:#168052}',
    '.gp-count{color:#667085;font-weight:400}',
    '.gp-sec .gp-role{margin-left:3px;vertical-align:middle}',
    '.gp-it:hover,.gp-it.hi{background:#fff3f7}',
    '.gp-sec{font-size:10px;font-weight:700;color:#667085;text-transform:uppercase;padding:6px 10px 2px}',
    '.gp-none{font-size:12px;color:#667085;padding:8px 10px}'
  ].join("\n");
  function gpWire(k){
    const f=GP_F[k], inp=document.getElementById(f.input); if(!inp || inp.__gp) return;
    inp.__gp=true;
    if(inp.getAttribute("list")) inp.removeAttribute("list");
    inp.setAttribute("autocomplete","off");
    if(!document.getElementById("gpCss")){ const st=document.createElement("style"); st.id="gpCss"; st.textContent=GP_CSS; document.head.appendChild(st); }
    inp.addEventListener("focus", ()=>gpOpen(k));
    inp.addEventListener("input", ()=>{ GP.hi=-1; gpOpen(k); });
    inp.addEventListener("blur", ()=>setTimeout(gpClose,120));
    inp.addEventListener("keydown", e=>{
      if(!GP.open && e.key==="ArrowDown"){ gpOpen(k); e.preventDefault(); return; }
      if(GP.open!==k) return;
      if(e.key==="ArrowDown"){ GP.hi=Math.min(GP.items.length-1,GP.hi+1); gpOpen(k); e.preventDefault(); }
      else if(e.key==="ArrowUp"){ GP.hi=Math.max(-1,GP.hi-1); gpOpen(k); e.preventDefault(); }
      else if(e.key==="Enter" && GP.hi>=0){ gpPick(GP.hi); e.preventDefault(); e.stopImmediatePropagation(); }
      else if(e.key==="Escape") gpClose();
    });
  }
  function gpTick(){
    ["rf","sf"].forEach(k=>{
      const f=GP_F[k]; if(!document.getElementById(f.input)) return;
      gpWire(k);
      const key=gpNorm(gpVal(f.input))+"|"+gpNorm(gpVal(f.part))+"|"+String(f.edit())+"|"+f.rows().length+"|"+((typeof MASTER_GROUP!=="undefined"&&MASTER_GROUP)?MASTER_GROUP.length:0);
      if(key!==GP.last[k]){ GP.last[k]=key; gpSync(k); }
    });
  }
  document.addEventListener("click", function(e){
    const b=e.target && e.target.closest && e.target.closest(".gp-st [data-gp]"); if(!b) return;
    const k=b.getAttribute("data-k"), a=b.getAttribute("data-gp"); if(!GP_F[k]) return;
    if(a==="use"){ gpSet(GP_F[k].input, b.getAttribute("data-v")); GP_F[k].role(); GP.last[k]=null; gpTick(); }
    else if(a==="master") gpToMaster(b.getAttribute("data-v"));
    else if(a==="all"){ GP.noAuto[k]=GP.filter[k]; GP.filter[k]=""; GP_F[k].rebuild(); gpRender(k); }
    else if(a==="only"){ GP.noAuto[k]=""; GP.last[k]=null; gpTick(); }
  });
  // Save gate: runs before the Add / Update Rule button's own handler.
  document.addEventListener("click", function(e){
    const t=e.target; if(!t || !t.closest) return;
    const k=t.closest("#rfAddBtn") ? "rf" : (t.closest("#sfAddBtn") ? "sf" : ""); if(!k) return;
    const why=gpGate(k); if(!why) return;
    e.preventDefault(); e.stopImmediatePropagation();
    try{ showToast(why, false); }catch(_){}
    gpRender(k);
  }, true);
  ruleVisibleRows = (function(orig){ return function(){ const r=orig.apply(this, arguments); return GP.filter.rf ? r.filter(x=>gpNorm(x.group_name)===GP.filter.rf) : r; }; })(ruleVisibleRows);
  supplyVisibleRows = (function(orig){ return function(){ const r=orig.apply(this, arguments); return GP.filter.sf ? r.filter(x=>gpNorm(x.group_name)===GP.filter.sf) : r; }; })(supplyVisibleRows);
  setInterval(gpTick, 300);   // also catches Edit / Duplicate / Cancel and reloads
  // ===== end v3.24 =====
function fillRuleFormStatics(){
  const rlist=document.getElementById("rfRegionList");
  if(rlist) rlist.innerHTML=distinctRegions().map(r=>`<option value="${String(r).replace(/"/g,"&quot;")}"></option>`).join("");
  const glist=document.getElementById("rfGroupList");
  if(glist) glist.innerHTML=PART_GROUPS.map(g=>`<option value="${String(g).replace(/"/g,"&quot;")}"></option>`).join("");
}
function setRuleTab(tab){
  localStorage.setItem("prismRuleTab", tab);
  document.querySelectorAll(".rule-tab").forEach(t=>t.classList.toggle("active", t.getAttribute("data-ruletab")===tab));
  document.getElementById("rulePanelMaster").hidden = tab!=="master";
  document.getElementById("rulePanelPart").hidden   = tab!=="part";
  document.getElementById("rulePanelSupply").hidden = tab!=="supply";
  const mmPanel=document.getElementById("rulePanelModelMaster"); if(mmPanel) mmPanel.hidden = tab!=="modelmaster";
    const anPanel=document.getElementById("rulePanelAutoNA"); if(anPanel) anPanel.hidden = tab!=="autona";
    if(tab==="autona" && window.AutoNA){ window.AutoNA.show(true); window.AutoNA.load(); }
  { const jcp=document.getElementById("rulePanelJCat"); if(jcp) jcp.hidden = tab!=="jcat"; if(tab==="jcat" && window.JCat){ window.JCat.show(true); window.JCat.load(); } }
  if(tab==="part") loadRules();
  else if(tab==="master") setMasterSub(currentMasterSub);
  else if(tab==="supply") loadMasterSupply();
  else if(tab==="modelmaster") loadModelMasterStatus();
}
async function loadRules(){
  if(DB_ON){
    const mg=await api("GET","/api/master/group");
    MASTER_GROUP=(mg&&mg.rows)?mg.rows:[];   // needed for the Role lookup
    PART_GROUPS=[...new Set(((mg&&mg.rows)||[]).filter(x=>x.active!==false).map(x=>x.group_name).filter(Boolean))].sort();
    const res=await api("GET","/api/rules"); RULES=(res&&res.rows)?res.rows:[];
  } else { PART_GROUPS=[]; RULES=[]; }
  fillRuleFormStatics();
  rCurrentPage=1; buildRuleTable();
}
function ruleVisibleRows(){
  let list = rShowInactive ? RULES.slice() : RULES.filter(r=> r.active!==false);
  const term=((document.getElementById("ruleSearch")||{}).value||"").trim(); if(!term) return rtApply("rf", list);
  const keys=["group_name","part_no","parent_part_no","qty","part_desc","part_desc_exception","region","inch","inch_exception","model_name","model_name_exception","suffix","suffix_exception","remark","added_by","edited_by"];
  return rtApply("rf", list.filter(r=>{ if(term.includes("*")||term.includes("_")) return keys.some(k=> wild(r[k]||"", term)); return keys.map(k=>r[k]||"").join(" ").toLowerCase().includes(term.toLowerCase()); }));
}
function ruleActions(r){
  if(!canEditRule(r)) return LOCKED_ACTIONS;
  if(r.active===false) return `<span class="rule-actions"><button class="btn-icon btn-reactivate" data-react="${r.id}" title="Reactivate">${REACT_SVG}</button><button class="btn-icon btn-trash" data-delrule="${r.id}" title="Delete permanently">${DEL_SVG}</button></span>`;
  return `<span class="rule-actions"><button class="btn-icon btn-edit" data-editrule="${r.id}" title="Edit">${EDIT_SVG}</button><button class="btn-icon btn-dup" data-duprule="${r.id}" title="Duplicate">${DUP_SVG}</button><button class="btn-icon btn-deact" data-deactrule="${r.id}" title="Deactivate">${DEACT_SVG}</button></span>`;
}
function buildRuleTable(){
  const tbody=document.getElementById("ruleTableBody"); if(!tbody) return; tbody.innerHTML=""; rtRenderHead("rf");
  applyColWidths("rf"); wireColResize("rf");
  const activeCount = RULES.filter(r=>r.active!==false).length;
  document.getElementById("ruleCountTag").textContent = rShowInactive ? `${activeCount} / ${RULES.length}` : activeCount;
  const all=ruleVisibleRows(); const total=all.length;
  const totalPages=Math.max(1,Math.ceil(total/rPageSize));
  if(rCurrentPage>totalPages) rCurrentPage=totalPages; if(rCurrentPage<1) rCurrentPage=1;
  const start=(rCurrentPage-1)*rPageSize; const pageRows=all.slice(start,start+rPageSize);
  if(!total){ tbody.innerHTML=`<tr class="empty-row"><td colspan="19">No rules${rShowInactive?"":" (active)"} yet. Add one above or use Bulk Import.</td></tr>`; updateRulePagination(total,0,totalPages); return; }
  const esc2=s=>String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;");
  pageRows.forEach(r=>{ const tr=document.createElement("tr"); if(r.active===false) tr.className="inactive-row";
    const grpCell = esc2(r.group_name)+(r.active===false?'<span class="inactive-pill">inactive</span>':"");
    tr.innerHTML=`<td>${escOrDash(r.role)}</td><td>${grpCell}</td><td>${escOrDash(r.part_no)}</td><td>${escOrDash(r.parent_part_no)}</td><td>${escOrDash(r.qty)}</td><td>${escOrDash(r.part_desc)}</td><td class="exc-cell">${escOrDash(r.part_desc_exception)}</td><td>${escOrDash(r.region)}</td><td>${escOrDash(r.inch)}</td><td class="exc-cell">${escOrDash(r.inch_exception)}</td><td>${escOrDash(r.model_name)}</td><td class="exc-cell">${escOrDash(r.model_name_exception)}</td><td>${escOrDash(r.suffix)}</td><td class="exc-cell">${escOrDash(r.suffix_exception)}</td><td>${escOrDash(r.remark)}</td><td>${escOrDash(r.effective_from)}</td><td>${esc2(r.edited_by||r.added_by)}</td><td>${esc2(r.edited_at||r.added_at)}</td><td>${ruleActions(r)}</td>`;
    // Batch J: double-click (not single) so it never fights the action buttons.
    tr.classList.add("rt-hist-row");
    tr.title="Double-click to see this rule's change history";
    tr.addEventListener("dblclick",(e)=>{ if(e.target.closest(".rule-actions")) return; toggleRuleHistory("rf", r.id, tr); });
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll(".btn-edit").forEach(btn=> btn.addEventListener("click",()=> editRule(btn.getAttribute("data-editrule"))));
  tbody.querySelectorAll(".btn-dup").forEach(btn=> btn.addEventListener("click",()=> duplicateRule(btn.getAttribute("data-duprule"))));
  tbody.querySelectorAll(".btn-deact").forEach(btn=> btn.addEventListener("click",async ()=>{ const id=btn.getAttribute("data-deactrule"); const r=RULES.find(x=>String(x.id)===String(id)); if(r) r.active=false; if(DB_ON) await api("PUT",`/api/rules/${id}/active`,{ active:false, added_by:currentUserSso() }); delete HIST_CACHE["part:"+id]; if(String(rfEditId)===String(id)) cancelRule(); buildRuleTable(); showToast("Rule deactivated.", true); }));
  tbody.querySelectorAll(".btn-reactivate").forEach(btn=> btn.addEventListener("click",async ()=>{ const id=btn.getAttribute("data-react"); const r=RULES.find(x=>String(x.id)===String(id)); if(r) r.active=true; if(DB_ON) await api("PUT",`/api/rules/${id}/active`,{ active:true, added_by:currentUserSso() }); delete HIST_CACHE["part:"+id]; buildRuleTable(); showToast("Rule reactivated.", true); }));
  tbody.querySelectorAll(".btn-trash").forEach(btn=> btn.addEventListener("click",()=>{ const id=btn.getAttribute("data-delrule"); const r=RULES.find(x=>String(x.id)===String(id)); deleteRuleRow("part", id, r&&r.part_no, loadRules); }));
  setCellTitles("rf");
  updateRulePagination(total,pageRows.length,totalPages);
}
function updateRulePagination(total,shown,totalPages){
  const info=document.getElementById("rpgInfo");
  if(info){ if(total===0) info.textContent=`Showing 0 of ${RULES.length} entries`; else { const start=(rCurrentPage-1)*rPageSize+1; info.textContent=`Showing ${start} to ${start+shown-1} of ${total} entries`; } }
  const pl=document.getElementById("rpgPages"); if(pl) pl.textContent=`Page ${rCurrentPage} of ${totalPages}`;
  const prev=document.getElementById("rpgPrev"),next=document.getElementById("rpgNext"); if(prev) prev.disabled=rCurrentPage<=1; if(next) next.disabled=rCurrentPage>=totalPages;
}
const _flashTimers = {};
function flashCard(cardId){
  const card=document.getElementById(cardId); if(!card) return;
  card.scrollIntoView({ behavior:"smooth", block:"center" });
  card.classList.remove("flash-edit"); void card.offsetWidth; card.classList.add("flash-edit");
  if(_flashTimers[cardId]) clearTimeout(_flashTimers[cardId]);
  _flashTimers[cardId]=setTimeout(()=>{ card.classList.remove("flash-edit"); delete _flashTimers[cardId]; }, 1600);
}
function clearFlash(cardId){
  const card=document.getElementById(cardId);
  if(_flashTimers[cardId]){ clearTimeout(_flashTimers[cardId]); delete _flashTimers[cardId]; }
  if(card) card.classList.remove("flash-edit");
}
function attachDatalistEnter(inputId, getOptions){
  const el=document.getElementById(inputId); if(!el) return;
  el.addEventListener("keydown",(e)=>{
    if(e.key!=="Enter") return;
    const typed=(el.value||"").trim(); if(!typed) return;
    const opts=(getOptions()||[]).filter(Boolean);
    if(opts.some(o=>String(o).toUpperCase()===typed.toUpperCase())) return;  // already exact
    const hits=opts.filter(o=>String(o).toUpperCase().includes(typed.toUpperCase()));
    if(hits.length===1){ e.preventDefault(); el.value=hits[0]; }
  });
}
// D6: Part No identifies the rule, so it is frozen while editing. It is a
// plain input (not a slot field), so this just toggles readonly + the style.
function setPartNoLocked(locked){
  const el=document.getElementById("rfPart"); if(!el) return;
  el.readOnly=!!locked;
  el.classList.toggle("locked-field", !!locked);
  el.title = locked
    ? "Part No cannot be changed on an existing rule.\nUse Duplicate to create a new rule with a different Part No, or deactivate this one."
    : "";
}
function missingRequired(obj, defs){
  for(const [key,label] of defs){ if(!String(obj[key]||"").trim()) return label; }
  return null;
}
const REQ_PART   = [["group_name","Group Name"],["part_no","Part No"],["parent_part_no","Parent Part No"],["qty","Qty"],["remark","Remark"]];
const REQ_ROLE   = [["part_no","Part No"],["remark","Remark"]];
const REQ_GROUP  = [["group_name","Group Name"],["part_no","Part No"],["remark","Remark"]];
const REQ_SUPPLY = [["group_name","Group Name"],["result_uit","Result (UIT)"],["result_supply","Result (SUPPLY)"]];
function editRule(id){
  const r=RULES.find(x=>String(x.id)===String(id)); if(!r) return;
  const set=(eid,val)=> fieldSet(eid,val);
  set("rfGroup",r.group_name); set("rfPart",r.part_no); set("rfParent",r.parent_part_no); set("rfQty",r.qty); set("rfDesc",r.part_desc); set("rfDescExc",r.part_desc_exception); set("rfRegion",r.region); set("rfInch",r.inch); set("rfInchExc",r.inch_exception); set("rfModel",r.model_name); set("rfModelExc",r.model_name_exception); set("rfSuffix",r.suffix); set("rfSuffixExc",r.suffix_exception); set("rfRemark",r.remark); set("rfEffective",r.effective_from);
  syncPartRole();
  rfEditId=id; document.getElementById("rfAddBtn").innerHTML="&#10003; Update Rule"; const c=document.getElementById("rfCancelBtn"); if(c) c.hidden=false;
  setPartNoLocked(true);
  flashCard("rfCard");
}
function duplicateRule(id){
  const r=RULES.find(x=>String(x.id)===String(id)); if(!r) return;
  const set=(eid,val)=> fieldSet(eid,val);
  set("rfGroup",r.group_name); set("rfPart",r.part_no); set("rfParent",r.parent_part_no); set("rfQty",r.qty); set("rfDesc",r.part_desc); set("rfDescExc",r.part_desc_exception);
  set("rfRegion",r.region); set("rfInch",r.inch); set("rfInchExc",r.inch_exception); set("rfModel",r.model_name);
  set("rfModelExc",r.model_name_exception); set("rfSuffix",r.suffix); set("rfSuffixExc",r.suffix_exception); set("rfRemark",r.remark); set("rfEffective",r.effective_from);
  syncPartRole();
  rfEditId=null;
  document.getElementById("rfAddBtn").innerHTML="+ Add Rule";
  const c=document.getElementById("rfCancelBtn"); if(c) c.hidden=false;
  setPartNoLocked(false);           // D6 - a duplicate is a NEW rule, so Part No stays editable
  flashCard("rfCard"); showToast("Duplicated into the form — edit fields, then click Add Rule.", true);
}
function cancelRule(){
  rfEditId=null;
  ["rfGroup","rfPart","rfParent","rfQty","rfDesc","rfDescExc","rfRegion","rfInch","rfInchExc","rfModel","rfModelExc","rfSuffix","rfSuffixExc","rfRemark","rfEffective"].forEach(id=> fieldSet(id,""));
  syncPartRole();
  document.getElementById("rfAddBtn").innerHTML="+ Add Rule"; const c=document.getElementById("rfCancelBtn"); if(c) c.hidden=true;
  setPartNoLocked(false);
  clearFlash("rfCard");
}
async function addRuleFromForm(){
  const g=id=> (fieldValue(id)||"").trim().toUpperCase();
  const obj={ group_name:g("rfGroup"), part_no:g("rfPart"), parent_part_no:g("rfParent"), qty:g("rfQty"), part_desc:g("rfDesc"), part_desc_exception:g("rfDescExc"), region:g("rfRegion"), inch:g("rfInch"), inch_exception:g("rfInchExc"), model_name:g("rfModel"), model_name_exception:g("rfModelExc"), suffix:g("rfSuffix"), suffix_exception:g("rfSuffixExc"), remark:g("rfRemark"), effective_from:(document.getElementById("rfEffective")||{}).value||"", added_by:currentUserSso() };
  const miss = missingRequired(obj, REQ_PART);                       // D2
  if(miss){ showToast("Please fill in "+miss+" \u2014 it is required.", false); return; }
  if(DB_ON){
    const editing = rfEditId!=null;
    const res=await api(editing?"PUT":"POST", editing?`/api/rules/${rfEditId}`:"/api/rules", obj);
    if(!res||!res.ok){ showToast(res&&res.error?res.error:"Failed to save rule.", false); return; }
  }
  const wasEdit = rfEditId!=null;
  if(wasEdit) delete HIST_CACHE["part:"+rfEditId]; 
  cancelRule();
  showToast(wasEdit?"Rule updated.":"Rule added.", true); await loadRules();
}
// ---------- MASTER (Role + Group) ----------
function setMasterSub(sub){
  currentMasterSub = sub;
  document.querySelectorAll(".master-subtab").forEach(t=>t.classList.toggle("active", t.getAttribute("data-mastersub")===sub));
  document.getElementById("masterRolePanel").hidden  = sub!=="role";
  document.getElementById("masterGroupPanel").hidden = sub!=="group";
  fillMasterStatics();
  if(sub==="role") loadMasterRole(); else loadMasterGroup();
}
  // ===== v3.22 Rule role preselect =====
  // "Add a Role Rule" / "Add a Group Rule": the Role starts on the signed-in person's team (PIC roster).
  // Preselect only: the person can still pick any role, and once they pick one it is kept.
  // Not in the roster, or a team that is not a rule role -> stays as before (LABEL).
  function rrTeam(){
    try{ const t=String((IDENTITY && IDENTITY.rosterTeam)||"").trim().toUpperCase(); return ROLES.indexOf(t)>=0 ? t : ""; }catch(_){ return ""; }
  }
  function rrDefault(el, editId){
    if(!el || editId!=null || (el.dataset && el.dataset.rrUser==="1")) return false;
    const t=rrTeam(); if(!t || el.value===t) return false;
    el.value=t; return true;
  }
  function rrApplyBoth(){
    let a=false, b=false;
    try{ a=rrDefault(document.getElementById("mrRole"), (typeof mrEditId!=="undefined") ? mrEditId : null); }catch(_){}
    try{ b=rrDefault(document.getElementById("mgRole"), (typeof mgEditId!=="undefined") ? mgEditId : null); }catch(_){}
    if(b){ try{ syncSharedField(); }catch(_){} }
  }
  // A change event only comes from the person, so their pick is remembered.
  document.addEventListener("change", function(e){
    const t=e.target; if(t && (t.id==="mrRole" || t.id==="mgRole") && t.dataset) t.dataset.rrUser="1";
  });
  // Your identity is read after the page loads: apply the team as soon as it is known.
  (function(){
    let n=0; const iv=setInterval(function(){
      n++;
      let done=false; try{ done=!!(IDENTITY && (IDENTITY.resolved || IDENTITY.rosterTeam || IDENTITY.error)); }catch(_){}
      if(done || n>120){ clearInterval(iv); rrApplyBoth(); }
    }, 500);
  })();
  // ===== end v3.22 =====
  // ===== v3.23 Group Name finder =====
  // Master > Group Name form: tells the PIC, while typing, whether the group already exists.
  //   - status under the box: Existing group / New group / Similar to <name> (needs a confirm click)
  //   - own dropdown: A-Z, only the selected Role, filters by any part of the name, shows rule counts,
  //     last line "+ Create new group"
  //   - an existing group filters the table below to that group ("Show all" clears it)
  var GN = { filter:"", noAuto:"", okNew:"", last:null, open:false, hi:-1, items:[] };
  var GN_SEED = { LABEL:["ID LABEL","BOX LABEL","PRINTING RIBBON","ENERGY LABEL"] };
  function gnNorm(s){ return String(s==null?"":s).trim().replace(/\s+/g," ").toUpperCase(); }
  function gnKey(s){ let k=gnNorm(s).replace(/[^A-Z0-9]/g,""); if(k.length>3 && /S$/.test(k)) k=k.slice(0,-1); return k; }
  function gnE(s){ return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function gnDist(a,b){
    if(a===b) return 0; if(!a) return b.length; if(!b) return a.length;
    let prev=[]; for(let j=0;j<=b.length;j++) prev[j]=j;
    for(let i=1;i<=a.length;i++){ const cur=[i]; for(let j=1;j<=b.length;j++){ cur[j]=Math.min(prev[j]+1, cur[j-1]+1, prev[j-1]+(a[i-1]===b[j-1]?0:1)); } prev=cur; }
    return prev[b.length];
  }
  function gnRole(){ try{ return gnNorm(fieldValue("mgRole"))||"LABEL"; }catch(_){ return "LABEL"; } }
  function gnName(){ try{ return fieldValue("mgGroup")||""; }catch(_){ const e=document.getElementById("mgGroup"); return e?e.value:""; } }
  // All groups of one role: { NAME: {active, inactive} }
  function gnGroups(role){
    const out={};
    (typeof MASTER_GROUP!=="undefined" && Array.isArray(MASTER_GROUP) ? MASTER_GROUP : []).forEach(r=>{
      if(gnNorm(r.role||"LABEL")!==role) return;
      const n=gnNorm(r.group_name); if(!n) return;
      const o=out[n]||(out[n]={active:0,inactive:0}); if(r.active===false) o.inactive++; else o.active++;
    });
    return out;
  }
  function gnOtherRoles(name){
    const set=new Set();
    (typeof MASTER_GROUP!=="undefined" && Array.isArray(MASTER_GROUP) ? MASTER_GROUP : []).forEach(r=>{ if(gnNorm(r.group_name)===name) set.add(gnNorm(r.role||"LABEL")); });
    return [...set];
  }
  function gnCount(o){ return o.active ? o.active+" rule"+(o.active===1?"":"s") : o.inactive+" inactive rule"+(o.inactive===1?"":"s"); }
  // What the typed name is. kind: empty | exists | similar | other-role | new
  function gnStatusOf(raw, role, editingName){
    const name=gnNorm(raw); if(!name) return { kind:"empty" };
    const groups=gnGroups(role);
    if(groups[name]) return { kind:"exists", name:name, count:groups[name] };
    if(editingName && name===editingName) return { kind:"new", name:name };
    const k=gnKey(name), sim=[];
    Object.keys(groups).forEach(g=>{
      const gk=gnKey(g); if(!gk) return;
      const d=(gk===k) ? 0 : gnDist(gk,k), lim=Math.max(gk.length,k.length)<=6 ? 1 : 2;
      if(d<=lim) sim.push({ name:g, d:d });
    });
    sim.sort((a,b)=>a.d-b.d || a.name.localeCompare(b.name));
    if(sim.length) return { kind:"similar", name:name, similar:sim.slice(0,3).map(x=>x.name) };
    const other=gnOtherRoles(name).filter(r=>r!==role);
    if(other.length) return { kind:"other-role", name:name, roles:other };
    return { kind:"new", name:name };
  }
  function gnEditingName(){
    try{ if(mgEditId==null) return ""; const r=MASTER_GROUP.find(x=>String(x.id)===String(mgEditId)); return r ? gnNorm(r.group_name) : ""; }catch(_){ return ""; }
  }
  // Save gate: "" = may save, otherwise the reason to stop.
  function gnGate(){
    const st=gnStatusOf(gnName(), gnRole(), gnEditingName());
    if((st.kind==="similar" || st.kind==="other-role") && GN.okNew!==st.name){
      return st.kind==="similar"
        ? 'Group Name "'+st.name+'" looks like "'+st.similar[0]+'". Click "Use '+st.similar[0]+'" or "Keep as new group" first.'
        : 'Group Name "'+st.name+'" is already used under '+st.roles.join(", ")+'. Click "Keep as new group" to confirm it is right for '+gnRole()+'.';
    }
    return "";
  }

  // ---------------- status line ----------------
  function gnStatusEl(){
    let el=document.getElementById("gnStatus"); if(el) return el;
    const inp=document.getElementById("mgGroup"); if(!inp || !inp.parentNode) return null;
    el=document.createElement("div"); el.id="gnStatus"; el.className="gn-st"; el.setAttribute("aria-live","polite");
    inp.parentNode.insertBefore(el, inp.nextSibling);
    return el;
  }
  function gnStatusHtml(st){
    if(st.kind==="empty") return "";
    if(st.kind==="exists") return '<span class="gn-ok">\u2713 Existing group \u00B7 '+gnE(gnCount(st.count))+'</span>'+
      (GN.filter===st.name ? ' <button type="button" class="gn-lnk" data-gn="all">Show all rules</button>' : ' <button type="button" class="gn-lnk" data-gn="only">Show its rules</button>');
    if(st.kind==="new") return '<span class="gn-new">+ New group: '+gnE(st.name)+'</span>';
    const okd=GN.okNew===st.name;
    if(st.kind==="similar") return '<span class="gn-warn">\u26A0 Similar to '+st.similar.map(gnE).join(", ")+'</span> '+
      '<button type="button" class="gn-lnk" data-gn="use" data-v="'+gnE(st.similar[0])+'">Use '+gnE(st.similar[0])+'</button>'+
      (okd ? ' <span class="gn-new">\u00B7 kept as new</span>' : ' <button type="button" class="gn-lnk" data-gn="keep">Keep as new group</button>');
    return '<span class="gn-warn">\u26A0 Already used under '+gnE(st.roles.join(", "))+'</span>'+
      (okd ? ' <span class="gn-new">\u00B7 kept for '+gnE(gnRole())+'</span>' : ' <button type="button" class="gn-lnk" data-gn="keep">Keep as new group</button>');
  }
  function gnRender(){
    const el=gnStatusEl(); if(!el) return;
    const st=gnStatusOf(gnName(), gnRole(), gnEditingName());
    const h=gnStatusHtml(st); if(el.innerHTML!==h) el.innerHTML=h;
  }
  // Called when the name or role changes. Auto-filters the table to an existing group.
  function gnSync(){
    const st=gnStatusOf(gnName(), gnRole(), gnEditingName());
    const want=(st.kind==="exists" && GN.noAuto!==st.name) ? st.name : "";
    if(st.kind!=="exists") GN.noAuto="";
    if(want!==GN.filter){ GN.filter=want; try{ mgPage=1; }catch(_){} try{ buildMasterGroupTable(); }catch(_){} }
    gnRender();
  }

  // ---------------- dropdown ----------------
  function gnItems(){
    const role=gnRole(), groups=gnGroups(role), q=gnNorm(gnName());
    (GN_SEED[role]||[]).forEach(s=>{ if(!groups[s]) groups[s]={active:0,inactive:0,seed:true}; });
    let names=Object.keys(groups).sort((a,b)=>a.localeCompare(b));
    if(q) names=names.filter(n=>n.indexOf(q)>=0);
    const items=names.map(n=>({ v:n, t:n, c: groups[n].seed ? "suggested" : gnCount(groups[n]) }));
    if(q && !groups[q]) items.push({ v:q, t:'+ Create new group "'+q+'"', c:"", create:true });
    return items;
  }
  function gnMenuEl(){
    let m=document.getElementById("gnMenu"); if(m) return m;
    m=document.createElement("div"); m.id="gnMenu"; m.className="gn-menu"; m.setAttribute("role","listbox"); m.hidden=true;
    const ib=document.getElementById("mgGroup"); if(ib && ib.parentNode) ib.parentNode.insertBefore(m, ib.nextSibling); else document.body.appendChild(m);   // v3.23a
    m.addEventListener("mousedown", e=>{ e.preventDefault(); });   // keep focus in the box
    m.addEventListener("click", e=>{ const it=e.target.closest("[data-i]"); if(it) gnPick(Number(it.getAttribute("data-i"))); });
    return m;
  }
  function gnOpen(){
    const inp=document.getElementById("mgGroup"), m=gnMenuEl(); if(!inp) return;
    GN.items=gnItems(); GN.open=true; if(GN.hi>=GN.items.length) GN.hi=-1;
    if(!GN.items.length){ m.hidden=true; return; }
    m.style.left=inp.offsetLeft+"px"; m.style.top=(inp.offsetTop+inp.offsetHeight+2)+"px"; m.style.minWidth=Math.max(220, inp.offsetWidth)+"px";   // v3.23a: same parent as the box
    m.innerHTML=GN.items.map((x,i)=>'<div class="gn-it'+(x.create?' gn-create':'')+(i===GN.hi?' hi':'')+'" role="option" data-i="'+i+'"><span>'+gnE(x.t)+'</span>'+(x.c?'<small>'+gnE(x.c)+'</small>':'')+'</div>').join("");
    m.hidden=false;
  }
  function gnClose(){ GN.open=false; GN.hi=-1; const m=document.getElementById("gnMenu"); if(m) m.hidden=true; }
  function gnPick(i){
    const x=GN.items[i]; if(!x) return;
    try{ fieldSet("mgGroup", x.v); }catch(_){ const e=document.getElementById("mgGroup"); if(e) e.value=x.v; }
    if(x.create) GN.okNew=x.v;            // choosing "Create new" is the confirm click
    gnClose(); GN.last=null; gnTick();
  }

  // ---------------- wiring ----------------
  var GN_CSS=[
    '.gn-st{font-size:11px;line-height:1.35;margin-top:3px;min-height:0}',
    '.gn-ok{color:#0b7a50;font-weight:600}.gn-new{color:#2f5bd3;font-weight:600}.gn-warn{color:#9a5b00;font-weight:600}',
    '.gn-lnk{font:inherit;font-size:11px;background:none;border:0;padding:0 2px;color:#b40e4d;text-decoration:underline;cursor:pointer}',
    '.gn-menu{position:absolute;z-index:9999;max-height:280px;overflow:auto;background:#fff;border:1px solid #e3e6ee;border-radius:10px;box-shadow:0 8px 24px rgba(20,24,40,.14);padding:4px}',
    '.gn-it{display:flex;justify-content:space-between;gap:14px;align-items:center;padding:7px 10px;border-radius:7px;cursor:pointer;font-size:13px;color:#1f2430}',
    '.gn-it small{color:#667085;font-size:11px;white-space:nowrap}',
    '.gn-it:hover,.gn-it.hi{background:#fff3f7}',
    '.gn-create{color:#2f5bd3;font-weight:600;border-top:1px solid #eef0f4;margin-top:2px}'
  ].join("\n");
  function gnTick(){
    const inp=document.getElementById("mgGroup"); if(!inp) return;
    if(!inp.__gn){
      inp.__gn=true;
      if(inp.getAttribute("list")) inp.removeAttribute("list");           // our dropdown replaces the browser list
      inp.setAttribute("autocomplete","off");
      if(!document.getElementById("gnCss")){ const st=document.createElement("style"); st.id="gnCss"; st.textContent=GN_CSS; document.head.appendChild(st); }
      inp.addEventListener("focus", ()=>gnOpen());
      inp.addEventListener("input", ()=>{ GN.hi=-1; gnOpen(); });
      inp.addEventListener("blur", ()=>setTimeout(gnClose, 120));
      inp.addEventListener("keydown", e=>{
        if(!GN.open && (e.key==="ArrowDown")){ gnOpen(); e.preventDefault(); return; }
        if(!GN.open) return;
        if(e.key==="ArrowDown"){ GN.hi=Math.min(GN.items.length-1, GN.hi+1); gnOpen(); e.preventDefault(); }
        else if(e.key==="ArrowUp"){ GN.hi=Math.max(-1, GN.hi-1); gnOpen(); e.preventDefault(); }
        else if(e.key==="Enter" && GN.hi>=0){ gnPick(GN.hi); e.preventDefault(); }
        else if(e.key==="Escape"){ gnClose(); }
      });
      inp.addEventListener("change", ()=>{ const v=gnNorm(inp.value); if(v!==inp.value) { try{ fieldSet("mgGroup", v); }catch(_){ inp.value=v; } } });
    }
    const key=gnRole()+"|"+gnNorm(gnName())+"|"+String(typeof mgEditId!=="undefined"?mgEditId:"");
    if(key!==GN.last){ GN.last=key; gnSync(); }
  }
  document.addEventListener("click", function(e){
    const b=e.target && e.target.closest && e.target.closest("#gnStatus [data-gn]"); if(!b) return;
    const a=b.getAttribute("data-gn"), name=gnNorm(gnName());
    if(a==="use"){ try{ fieldSet("mgGroup", b.getAttribute("data-v")); }catch(_){} GN.last=null; gnTick(); }
    else if(a==="keep"){ GN.okNew=name; gnRender(); }
    else if(a==="all"){ GN.noAuto=name; GN.filter=""; try{ mgPage=1; buildMasterGroupTable(); }catch(_){} gnRender(); }
    else if(a==="only"){ GN.noAuto=""; GN.last=null; gnTick(); }
  });
  // Save gate: runs BEFORE the Add / Update Rule button's own handler.
  document.addEventListener("click", function(e){
    const b=e.target && e.target.closest && e.target.closest("#mgAddBtn"); if(!b) return;
    const why=gnGate(); if(!why) return;
    e.preventDefault(); e.stopImmediatePropagation();
    try{ showToast(why, false); }catch(_){}
    gnRender();
  }, true);
  // The table: when a group is picked, only its rules are shown.
  masterVisible = (function(orig){
    return function(list, searchId, cols, showInactive, key){
      const rows=orig.apply(this, arguments);
      if(key!=="mg" || !GN.filter) return rows;
      return rows.filter(r=>gnNorm(r.group_name)===GN.filter);
    };
  })(masterVisible);
  setInterval(gnTick, 300);   // also catches Edit / Duplicate / Cancel and a Role change
  // ===== end v3.23 =====
function fillMasterStatics(){
  const mr=document.getElementById("mrRole"); if(mr){ const cur=mr.value; mr.innerHTML=ROLES.map(r=>`<option>${r}</option>`).join(""); mr.value=cur||"LABEL"; rrDefault(mr, mrEditId); }
  const mg=document.getElementById("mgRole"); if(mg){ const cur=mg.value; mg.innerHTML=ROLES.map(r=>`<option>${r}</option>`).join(""); mg.value=cur||"LABEL"; rrDefault(mg, mgEditId); syncSharedField(); }
  const dl=document.getElementById("mgGroupList"); if(dl){ const groups=[...new Set(["ID LABEL","BOX LABEL","PRINTING RIBBON","ENERGY LABEL", ...MASTER_GROUP.map(x=>x.group_name)].filter(Boolean))]; dl.innerHTML=groups.map(g=>`<option value="${g}"></option>`).join(""); }
}
async function loadMasterRole(){ if(DB_ON){ const res=await api("GET","/api/master/role"); MASTER_ROLE=(res&&res.rows)?res.rows:[]; } else MASTER_ROLE=[]; mrPage=1; buildMasterRoleTable(); }
async function loadMasterGroup(){ if(DB_ON){ const res=await api("GET","/api/master/group"); MASTER_GROUP=(res&&res.rows)?res.rows:[]; } else MASTER_GROUP=[]; fillMasterStatics(); mgPage=1; buildMasterGroupTable(); }
function masterVisible(list, searchId, keys, showInactive, rtKey){
  let l = showInactive ? list.slice() : list.filter(r=> r.active!==false);
  const term=((document.getElementById(searchId)||{}).value||"").trim();
  if(term){ l = l.filter(r=>{ if(term.includes("*")||term.includes("_")) return keys.some(k=> wild(r[k]||"", term)); return keys.map(k=>r[k]||"").join(" ").toLowerCase().includes(term.toLowerCase()); }); }
  return rtKey ? rtApply(rtKey, l) : l;
}
function esc(s){ return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;"); }
function escOrDash(s){
  const v = (s==null?"":String(s)).trim();
  return v==="" ? '<span class="rt-blank">\u2013</span>' : esc(s);
}
function masterActions(kind, r){
  if(r.active===false) return `<span class="rule-actions"><button class="btn-icon btn-reactivate" data-react="${r.id}" title="Reactivate">${REACT_SVG}</button><button class="btn-icon btn-trash" data-delmaster="${r.id}" title="Delete permanently">${DEL_SVG}</button></span>`;
  return `<span class="rule-actions"><button class="btn-icon btn-edit" data-edit="${r.id}" title="Edit">${EDIT_SVG}</button><button class="btn-icon btn-dup" data-dupmaster="${r.id}" title="Duplicate">${DUP_SVG}</button><button class="btn-icon btn-deact" data-deact="${r.id}" title="Deactivate">${DEACT_SVG}</button></span>`;
}
async function setMasterActive(kind, id, active){ if(DB_ON){ await api("PUT",`/api/master/${kind}/${id}/active`,{ active, added_by:currentUserSso() }); } }
// The server refuses if the rule is still active, so this confirm is a second gate rather than the only one. Named so the dialog says WHAT is being deleted
//   kind  : "part" | "role" | "group" | "supply"
//   label : shown in the prompt, e.g. "MEZ001"
async function deleteRuleRow(kind, id, label, reload){
  const what = label ? `"${label}"` : "this rule";
  if(!confirm(`Delete ${what} permanently?\n\nThis cannot be undone. The rule is removed from the database; only its change history remains.\n\nTo keep it recoverable, leave it deactivated instead.`)) return;
  if(!DB_ON){ showToast("Delete needs the database connected.", false); return; }
  const url = (kind==="part") ? `/api/rules/${id}` : `/api/master/${kind}/${id}`;
  const res = await api("DELETE", url, { added_by:currentUserSso() });
  if(!res || res.ok!==true){
    showToast(res && res.error ? res.error : "Failed to delete the rule.", false);
    return;
  }
  delete HIST_CACHE[kind+":"+id];
  showToast("Rule deleted permanently.", true);
  if(reload) await reload();
}
function buildMasterRoleTable(){
  const tbody=document.getElementById("mrBody"); if(!tbody) return; tbody.innerHTML=""; rtRenderHead("mr");
  applyColWidths("mr"); wireColResize("mr");
  const activeCount = MASTER_ROLE.filter(r=>r.active!==false).length;
  document.getElementById("mrCountTag").textContent = mrShowInactive ? `${activeCount} / ${MASTER_ROLE.length}` : activeCount;
  const all=masterVisible(MASTER_ROLE,"mrSearch",[...MROLE_COLS,"added_by","edited_by"], mrShowInactive, "mr"); const total=all.length;
  const totalPages=Math.max(1,Math.ceil(total/mrSize)); if(mrPage>totalPages)mrPage=totalPages; if(mrPage<1)mrPage=1;
  const start=(mrPage-1)*mrSize; const pageRows=all.slice(start,start+mrSize);
  if(!total){ tbody.innerHTML=`<tr class="empty-row"><td colspan="15">No Role rules${mrShowInactive?"":" (active)"} yet. Add one above or use Bulk Import.</td></tr>`; setPg("mrpg",total,0,totalPages,mrPage,activeCount); return; }
  pageRows.forEach(r=>{ const tr=document.createElement("tr"); if(r.active===false) tr.className="inactive-row";
    const roleCell = esc(r.role)+(r.active===false?'<span class="inactive-pill">inactive</span>':"");
    tr.innerHTML=`<td>${roleCell}</td><td>${escOrDash(r.part_no)}</td><td>${escOrDash(r.part_desc)}</td><td class="exc-cell">${escOrDash(r.part_desc_exception)}</td><td>${escOrDash(r.parent_part_no)}</td><td>${escOrDash(r.parent_desc)}</td><td>${escOrDash(r.level)}</td><td>${escOrDash(r.model_name)}</td><td class="exc-cell">${escOrDash(r.model_name_exception)}</td><td>${escOrDash(r.suffix)}</td><td class="exc-cell">${escOrDash(r.suffix_exception)}</td><td>${escOrDash(r.remark)}</td><td>${esc(r.edited_by||r.added_by)}</td><td>${esc(r.edited_at||r.added_at)}</td><td>${masterActions("role", r)}</td>`;
    tr.classList.add("rt-hist-row");
    tr.title="Double-click to see this rule's change history";
    tr.addEventListener("dblclick",(e)=>{ if(e.target.closest(".rule-actions")) return; toggleRuleHistory("mr", r.id, tr); });
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll(".btn-edit").forEach(btn=> btn.addEventListener("click",()=> editMasterRole(btn.getAttribute("data-edit"))));
  tbody.querySelectorAll(".btn-dup").forEach(btn=> btn.addEventListener("click",()=> duplicateMasterRole(btn.getAttribute("data-dupmaster"))));
  tbody.querySelectorAll(".btn-deact").forEach(btn=> btn.addEventListener("click",async ()=>{ const id=btn.getAttribute("data-deact"); const r=MASTER_ROLE.find(x=>String(x.id)===String(id)); if(r) r.active=false; await setMasterActive("role",id,false); delete HIST_CACHE["role:"+id]; if(String(mrEditId)===String(id)) cancelMasterRole(); buildMasterRoleTable(); showToast("Role rule deactivated.", true); }));
  tbody.querySelectorAll(".btn-reactivate").forEach(btn=> btn.addEventListener("click",async ()=>{ const id=btn.getAttribute("data-react"); const r=MASTER_ROLE.find(x=>String(x.id)===String(id)); if(r) r.active=true; await setMasterActive("role",id,true); delete HIST_CACHE["role:"+id]; buildMasterRoleTable(); showToast("Role rule reactivated.", true); }));
  tbody.querySelectorAll(".btn-trash").forEach(btn=> btn.addEventListener("click",()=>{ const id=btn.getAttribute("data-delmaster"); const r=MASTER_ROLE.find(x=>String(x.id)===String(id)); deleteRuleRow("role", id, r&&r.part_no, loadMasterRole); }));
  setCellTitles("mr");
  setPg("mrpg",total,pageRows.length,totalPages,mrPage,activeCount);
}
function buildMasterGroupTable(){
  const tbody=document.getElementById("mgBody"); if(!tbody) return; tbody.innerHTML=""; rtRenderHead("mg");
  applyColWidths("mg"); wireColResize("mg");
  const activeCount = MASTER_GROUP.filter(r=>r.active!==false).length;
  document.getElementById("mgCountTag").textContent = mgShowInactive ? `${activeCount} / ${MASTER_GROUP.length}` : activeCount;
  const all=masterVisible(MASTER_GROUP,"mgSearch",[...MGROUP_COLS,"added_by","edited_by"], mgShowInactive, "mg"); const total=all.length;
  const totalPages=Math.max(1,Math.ceil(total/mgSize)); if(mgPage>totalPages)mgPage=totalPages; if(mgPage<1)mgPage=1;
  const start=(mgPage-1)*mgSize; const pageRows=all.slice(start,start+mgSize);
  if(!total){ tbody.innerHTML=`<tr class="empty-row"><td colspan="16">No Group Name rules${mgShowInactive?"":" (active)"} yet. Add one above or use Bulk Import.</td></tr>`; setPg("mgpg",total,0,totalPages,mgPage,activeCount); return; }
  pageRows.forEach(r=>{ const tr=document.createElement("tr"); if(r.active===false) tr.className="inactive-row";
    const gCell = esc(r.group_name)+(r.active===false?'<span class="inactive-pill">inactive</span>':"");
    tr.innerHTML=`<td>${escOrDash(r.role)}</td><td>${gCell}</td><td>${escOrDash(r.part_no)}</td><td>${escOrDash(r.part_desc)}</td><td class="exc-cell">${escOrDash(r.part_desc_exception)}</td><td>${escOrDash(r.parent_part_no)}</td><td>${escOrDash(r.parent_desc)}</td><td>${escOrDash(r.level)}</td><td>${escOrDash(r.model_name)}</td><td class="exc-cell">${escOrDash(r.model_name_exception)}</td><td>${escOrDash(r.suffix)}</td><td class="exc-cell">${escOrDash(r.suffix_exception)}</td><td>${escOrDash(r.shared_key)}</td><td>${escOrDash(r.remark)}</td><td>${esc(r.edited_by||r.added_by)}</td><td>${esc(r.edited_at||r.added_at)}</td><td>${masterActions("group", r)}</td>`;
    tr.classList.add("rt-hist-row");
    tr.title="Double-click to see this rule's change history";
    tr.addEventListener("dblclick",(e)=>{ if(e.target.closest(".rule-actions")) return; toggleRuleHistory("mg", r.id, tr); });
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll(".btn-edit").forEach(btn=> btn.addEventListener("click",()=> editMasterGroup(btn.getAttribute("data-edit"))));
  tbody.querySelectorAll(".btn-dup").forEach(btn=> btn.addEventListener("click",()=> duplicateMasterGroup(btn.getAttribute("data-dupmaster"))));
  tbody.querySelectorAll(".btn-deact").forEach(btn=> btn.addEventListener("click",async ()=>{ const id=btn.getAttribute("data-deact"); const r=MASTER_GROUP.find(x=>String(x.id)===String(id)); if(r) r.active=false; await setMasterActive("group",id,false); delete HIST_CACHE["group:"+id]; if(String(mgEditId)===String(id)) cancelMasterGroup(); buildMasterGroupTable(); showToast("Group rule deactivated.", true); }));
  tbody.querySelectorAll(".btn-reactivate").forEach(btn=> btn.addEventListener("click",async ()=>{ const id=btn.getAttribute("data-react"); const r=MASTER_GROUP.find(x=>String(x.id)===String(id)); if(r) r.active=true; await setMasterActive("group",id,true); delete HIST_CACHE["group:"+id]; buildMasterGroupTable(); showToast("Group rule reactivated.", true); }));
  tbody.querySelectorAll(".btn-trash").forEach(btn=> btn.addEventListener("click",()=>{ const id=btn.getAttribute("data-delmaster"); const r=MASTER_GROUP.find(x=>String(x.id)===String(id)); deleteRuleRow("group", id, r&&r.group_name, loadMasterGroup); }));
  setCellTitles("mg");
  setPg("mgpg",total,pageRows.length,totalPages,mgPage,activeCount);
}
function setPg(prefix,total,shown,totalPages,page,fullCount){
  const info=document.getElementById(prefix+"Info");
  if(info){ if(total===0) info.textContent=`Showing 0 of ${fullCount} entries`; else { const start=(page-1)* (prefix==="mrpg"?mrSize:mgSize) +1; info.textContent=`Showing ${start} to ${start+shown-1} of ${total} entries`; } }
  const pl=document.getElementById(prefix+"Pages"); if(pl) pl.textContent=`Page ${page} of ${totalPages}`;
  const prev=document.getElementById(prefix+"Prev"),next=document.getElementById(prefix+"Next"); if(prev) prev.disabled=page<=1; if(next) next.disabled=page>=totalPages;
}
function editMasterRole(id){
  const r=MASTER_ROLE.find(x=>String(x.id)===String(id)); if(!r) return;
  const set=(eid,val)=> fieldSet(eid,val);
  set("mrRole",r.role||"LABEL"); set("mrPart",r.part_no); set("mrDesc",r.part_desc); set("mrDescExc",r.part_desc_exception); set("mrParent",r.parent_part_no); set("mrParentDesc",r.parent_desc); set("mrLevel",r.level); set("mrModel",r.model_name); set("mrModelExc",r.model_name_exception); set("mrSuffix",r.suffix); set("mrSuffixExc",r.suffix_exception); set("mrRemark",r.remark);
  mrEditId=id; document.getElementById("mrAddBtn").innerHTML="&#10003; Update Rule"; const c=document.getElementById("mrCancelBtn"); if(c) c.hidden=false;
  flashCard("mrCard");
}
function duplicateMasterRole(id){
  const r=MASTER_ROLE.find(x=>String(x.id)===String(id)); if(!r) return;
  const set=(eid,val)=> fieldSet(eid,val);
  set("mrRole",r.role||"LABEL"); set("mrPart",r.part_no); set("mrDesc",r.part_desc); set("mrDescExc",r.part_desc_exception); set("mrParent",r.parent_part_no); set("mrParentDesc",r.parent_desc); set("mrLevel",r.level); set("mrModel",r.model_name); set("mrModelExc",r.model_name_exception); set("mrSuffix",r.suffix); set("mrSuffixExc",r.suffix_exception); set("mrRemark",r.remark);
  mrEditId=null;
  document.getElementById("mrAddBtn").innerHTML="+ Add Rule";
  const c=document.getElementById("mrCancelBtn"); if(c) c.hidden=false;
  flashCard("mrCard");
  showToast("Duplicated into the form \u2014 edit fields, then click Add Rule.", true);
}
function duplicateMasterGroup(id){
  const r=MASTER_GROUP.find(x=>String(x.id)===String(id)); if(!r) return;
  const set=(eid,val)=> fieldSet(eid,val);
  set("mgRole",r.role||"LABEL"); set("mgGroup",r.group_name); set("mgPart",r.part_no); set("mgDesc",r.part_desc); set("mgDescExc",r.part_desc_exception); set("mgParent",r.parent_part_no); set("mgParentDesc",r.parent_desc); set("mgLevel",r.level); set("mgModel",r.model_name); set("mgModelExc",r.model_name_exception); set("mgSuffix",r.suffix); set("mgSuffixExc",r.suffix_exception); set("mgRemark",r.remark); set("mgShared",r.shared_key||""); syncSharedField();
  mgEditId=null;
  document.getElementById("mgAddBtn").innerHTML="+ Add Rule";
  const c=document.getElementById("mgCancelBtn"); if(c) c.hidden=false;
  flashCard("mgCard");
  showToast("Duplicated into the form \u2014 edit fields, then click Add Rule.", true);
}
function cancelMasterRole(){
  mrEditId=null;
  ["mrPart","mrDesc","mrDescExc","mrParent","mrParentDesc","mrLevel","mrModel","mrModelExc","mrSuffix","mrSuffixExc","mrRemark"].forEach(id=> fieldSet(id,""));
  document.getElementById("mrAddBtn").innerHTML="+ Add Rule"; const c=document.getElementById("mrCancelBtn"); if(c) c.hidden=true;
  rrDefault(document.getElementById("mrRole"), null); clearFlash("mrCard");
}
function editMasterGroup(id){
  const r=MASTER_GROUP.find(x=>String(x.id)===String(id)); if(!r) return;
  const set=(eid,val)=> fieldSet(eid,val);
  set("mgRole",r.role||"LABEL"); set("mgGroup",r.group_name); set("mgPart",r.part_no); set("mgDesc",r.part_desc); set("mgDescExc",r.part_desc_exception); set("mgParent",r.parent_part_no); set("mgParentDesc",r.parent_desc); set("mgLevel",r.level); set("mgModel",r.model_name); set("mgModelExc",r.model_name_exception); set("mgSuffix",r.suffix); set("mgSuffixExc",r.suffix_exception); set("mgRemark",r.remark); set("mgShared",r.shared_key||""); syncSharedField();
  mgEditId=id; document.getElementById("mgAddBtn").innerHTML="&#10003; Update Rule"; const c=document.getElementById("mgCancelBtn"); if(c) c.hidden=false;
  flashCard("mgCard");
}
function cancelMasterGroup(){
  mgEditId=null;
  ["mgGroup","mgPart","mgDesc","mgDescExc","mgParent","mgParentDesc","mgLevel","mgModel","mgModelExc","mgSuffix","mgSuffixExc","mgRemark","mgShared"].forEach(id=> fieldSet(id,""));
  syncSharedField();
  document.getElementById("mgAddBtn").innerHTML="+ Add Rule"; const c=document.getElementById("mgCancelBtn"); if(c) c.hidden=true;
  if(rrDefault(document.getElementById("mgRole"), null)) syncSharedField(); clearFlash("mgCard");
}
async function addMasterRole(){
  const g=id=>(fieldValue(id)||"").trim().toUpperCase();
  const obj={ role:g("mrRole"), part_no:g("mrPart"), part_desc:g("mrDesc"), part_desc_exception:g("mrDescExc"), parent_part_no:g("mrParent"), parent_desc:g("mrParentDesc"), level:g("mrLevel"), model_name:g("mrModel"), model_name_exception:g("mrModelExc"), suffix:g("mrSuffix"), suffix_exception:g("mrSuffixExc"), remark:g("mrRemark"), added_by:currentUserSso() };
  const miss = missingRequired(obj, REQ_ROLE);                       // D2
  if(miss){ showToast("Please fill in "+miss+" \u2014 it is required.", false); return; }
  if(DB_ON){
    const editing = mrEditId!=null;
    const res=await api(editing?"PUT":"POST", editing?`/api/master/role/${mrEditId}`:"/api/master/role", obj);
    if(!res||!res.ok){ showToast(res&&res.error?res.error:"Failed to save.", false); return; }
  }
  const wasEdit = mrEditId!=null;
  if(wasEdit) delete HIST_CACHE["role:"+mrEditId];
  cancelMasterRole();
  showToast(wasEdit?"Role rule updated.":"Role rule added.", true); await loadMasterRole();
}
async function addMasterGroup(){
  const g=id=>(fieldValue(id)||"").trim().toUpperCase();
  const obj={ role:g("mgRole"), group_name:g("mgGroup"), part_no:g("mgPart"), part_desc:g("mgDesc"), part_desc_exception:g("mgDescExc"), parent_part_no:g("mgParent"), parent_desc:g("mgParentDesc"), level:g("mgLevel"), model_name:g("mgModel"), model_name_exception:g("mgModelExc"), suffix:g("mgSuffix"), suffix_exception:g("mgSuffixExc"), remark:g("mgRemark"), shared_key: SHARED_KEY_ROLES.includes(g("mgRole")) ? g("mgShared") : "", added_by:currentUserSso() };
  const miss = missingRequired(obj, REQ_GROUP);
  if(miss){ showToast("Please fill in "+miss+" \u2014 it is required.", false); return; }
  if(DB_ON){
    const editing = mgEditId!=null;
    const res=await api(editing?"PUT":"POST", editing?`/api/master/group/${mgEditId}`:"/api/master/group", obj);
    if(!res||!res.ok){ showToast(res&&res.error?res.error:"Failed to save.", false); return; }
  }
  const wasEdit = mgEditId!=null;
  if(wasEdit) delete HIST_CACHE["group:"+mgEditId];
  cancelMasterGroup();
  showToast(wasEdit?"Group rule updated.":"Group rule added.", true); await loadMasterGroup();
}
// ---------- BULK IMPORT ----------
function openBulk(ctx){
  bulkCtx = ctx; bulkParsed=[];
  document.getElementById("bulkTitle").textContent = ctx.title;
  document.getElementById("bulkHint").textContent = `Paste tab-separated rows (${ctx.headers.length} columns), then Preview, then Import.`;
  const head=document.getElementById("bulkGridHead");
  head.innerHTML=`<th>No</th>`+ctx.headers.map(h=>`<th>${h}</th>`).join("")+`<th>Status</th><th>Message</th>`;
  document.getElementById("bulkText").value="";
  document.getElementById("bulkGridWrap").hidden=true;
  document.getElementById("bulkGridBody").innerHTML="";
  document.getElementById("bulkImportBtn").disabled=true;
  document.getElementById("bulkFootMsg").textContent="No rows.";
  document.getElementById("bulkOverlay").hidden=false;
}
function closeBulk(){ document.getElementById("bulkOverlay").hidden=true; bulkCtx=null; }
function resetBulk(){ if(!bulkCtx) return; openBulk(bulkCtx); }
function parseBulk(){ const raw=(document.getElementById("bulkText").value||"").replace(/\r/g,""); return raw.split("\n").filter(l=> l.trim().length>0).map(l=> l.split("\t").map(c=> String(c).toUpperCase())); }
function renderBulkGrid(){
  const body=document.getElementById("bulkGridBody"); body.innerHTML="";
  const ncol=bulkCtx.headers.length;
  bulkParsed.forEach((cols,i)=>{
    const okLen = cols.length===ncol || (!!bulkCtx.altLen && cols.length===bulkCtx.altLen); const tr=document.createElement("tr"); if(!okLen) tr.className="bad";
    let cells=""; for(let c=0;c<ncol;c++) cells+=`<td>${esc(cols[c]!=null?cols[c]:"")}</td>`;
    tr.innerHTML=`<td>${i+1}</td>${cells}<td class="bulk-status"></td><td class="bulk-msg"></td>`;
    body.appendChild(tr);
    if(!okLen){ tr.querySelector(".bulk-status").innerHTML='<span class="st-failed">&#9888; Failed</span>'; tr.querySelector(".bulk-msg").innerHTML=`<span class="st-msg-fail">Wrong column count (${cols.length} of ${ncol})</span>`; }
  });
  document.getElementById("bulkGridWrap").hidden=false;
}
function previewBulk(){
  if(!bulkCtx) return;
  bulkParsed=parseBulk();
  if(!bulkParsed.length){ document.getElementById("bulkFootMsg").textContent="Nothing to preview — paste some rows first."; document.getElementById("bulkGridWrap").hidden=true; document.getElementById("bulkImportBtn").disabled=true; return; }
  renderBulkGrid();
  const ncol=bulkCtx.headers.length;
  const good=bulkParsed.filter(c=> c.length===ncol || (!!bulkCtx.altLen && c.length===bulkCtx.altLen)).length; const bad=bulkParsed.length-good;
  document.getElementById("bulkFootMsg").innerHTML = `${good} valid row(s)`+(bad?`, <span style="color:#b40e4d;">${bad} malformed</span>`:"");
  document.getElementById("bulkImportBtn").disabled = good===0;
}
async function importBulk(){
  if(!bulkCtx || !bulkParsed.length){ showToast("Preview first.", false); return; }
  if(!DB_ON){ showToast("Import needs the database connected.", false); return; }
  const res=await api("POST",bulkCtx.apiPath,{ rows:bulkParsed, added_by:currentUserSso() });
  if(!res||!res.ok){ showToast(res&&res.error?res.error:"Bulk import failed.", false); return; }
  const rowsEl=document.getElementById("bulkGridBody").querySelectorAll("tr");
  (res.results||[]).forEach(r=>{ const tr=rowsEl[r.index]; if(!tr) return; tr.classList.remove("bad"); tr.classList.toggle("added", r.status==="added"); const st=tr.querySelector(".bulk-status"), ms=tr.querySelector(".bulk-msg");
    if(r.status==="added"){ st.innerHTML='<span class="st-added">&#10003; Added</span>'; ms.textContent=""; }
    else { tr.classList.add("bad"); st.innerHTML='<span class="st-failed">&#9888; Failed</span>'; ms.innerHTML=`<span class="st-msg-fail">${(r.message||"").replace(/</g,"&lt;")}</span>`; }
  });
  document.getElementById("bulkFootMsg").innerHTML = `<b>${res.added}</b> added, <span style="color:#b40e4d;"><b>${res.failed}</b> failed</span>. Successful rows stay marked below.`;
  document.getElementById("bulkImportBtn").disabled = true;
  showToast(`Imported ${res.added}${res.failed?`, ${res.failed} failed`:""}.`, res.failed===0);
  if(bulkCtx.reload) await bulkCtx.reload();
}
function bulkCtxPart(){ return { title:"Bulk Import Rules", apiPath:"api/rules/bulk", headers:["Group Name","Part No","Parent Part No","Qty","Part Desc/Spec","Part Desc Exception","Region","Inch","Inch Exception","Model Name","Model Name Exception","Suffix","Suffix Exception"], reload:loadRules }; }
function bulkCtxRole(){ return { title:"Bulk Import Role Rules", apiPath:"api/master/role/bulk", headers:["Role","Part No","Part Desc/Spec","Part Desc Exception","Parent Part No","Parent Desc/Spec","Level","Model","Model Exception","Suffix","Suffix Exception","Remark"], reload:loadMasterRole }; }
function bulkCtxGroup(){ return { title:"Bulk Import Group Name Rules", apiPath:"api/master/group/bulk", headers:["Role","Group Name","Part No","Part Desc/Spec","Part Desc Exception","Parent Part No","Parent Desc/Spec","Level","Model","Model Exception","Suffix","Suffix Exception","Remark","Shared Key (Box/Packing, optional)"], altLen:13, reload:loadMasterGroup }; }
function bulkCtxSupply(){ return { title:"Bulk Import Supply Type Rules", apiPath:"api/master/supply/bulk", headers:["Role (auto)","Group Name","Part No","Part No Exception","Parent Part No","Level","Description","Desc Exception","Parent Desc","Specification","Model","Model Exception","Suffix","Suffix Exception","Result (UIT)","Result (SUPPLY)","Remark"], reload:loadMasterSupply }; }
// ---------- RULE: Supply Type (master_supply) ----------
// Same shape as Master Role/Group, with two differences:
//   * Role may be blank (= applies to every role)
//   * each rule carries two EXPECTED values: Result(UIT) + Result(SUPPLY)
async function loadMasterSupply(){
  if(DB_ON){
    const mg=await api("GET","/api/master/group");
    MASTER_GROUP=(mg&&mg.rows)?mg.rows:[];
    const res=await api("GET","/api/master/supply"); MASTER_SUPPLY=(res&&res.rows)?res.rows:[];
  } else { MASTER_SUPPLY=[]; }
  fillSupplyStatics();
  sfPage=1; buildSupplyTable();
}
function supplyGroupNames(){
  return [...new Set(MASTER_GROUP.filter(x=>x.active!==false).map(x=>x.group_name).filter(Boolean))].sort();
}
function fillSupplyStatics(){
  const dl=document.getElementById("sfGroupList");
  if(dl) dl.innerHTML=supplyGroupNames().map(g=>`<option value="${String(g).replace(/"/g,"&quot;")}"></option>`).join("");
}
// Mirrors roleForGroup() on the server. Shown read-only so the pairing is
// visible while typing; the server looks it up again on save regardless.
function supplyRoleFor(groupName){
  const g=String(groupName||"").trim().toUpperCase();
  if(!g) return "";
  const hit=MASTER_GROUP.find(x=> String(x.group_name||"").trim().toUpperCase()===g && x.active!==false);
  return hit ? String(hit.role||"").toUpperCase() : "";
}
function syncSupplyRole(){
  const el=document.getElementById("sfRoleShow"); if(!el) return;
  el.value = supplyRoleFor(fieldValue("sfGroup"));
}
function supplyVisibleRows(){
  let list = sfShowInactive ? MASTER_SUPPLY.slice() : MASTER_SUPPLY.filter(r=> r.active!==false);
  const term=((document.getElementById("sfSearch")||{}).value||"").trim(); if(!term) return rtApply("sf", list);
  const keys=[...SUPPLY_COLS,"added_by","edited_by"];
  return rtApply("sf", list.filter(r=>{ if(term.includes("*")||term.includes("_")) return keys.some(k=> wild(r[k]||"", term)); return keys.map(k=>r[k]||"").join(" ").toLowerCase().includes(term.toLowerCase()); }));
}
function supplyActions(r){
  if(!canEditRule(r)) return LOCKED_ACTIONS;
  if(r.active===false) return `<span class="rule-actions"><button class="btn-icon btn-reactivate" data-sreact="${r.id}" title="Reactivate">${REACT_SVG}</button><button class="btn-icon btn-trash" data-sdel="${r.id}" title="Delete permanently">${DEL_SVG}</button></span>`;
  return `<span class="rule-actions"><button class="btn-icon btn-edit" data-sedit="${r.id}" title="Edit">${EDIT_SVG}</button><button class="btn-icon btn-dup" data-sdup="${r.id}" title="Duplicate">${DUP_SVG}</button><button class="btn-icon btn-deact" data-sdeact="${r.id}" title="Deactivate">${DEACT_SVG}</button></span>`;
}
function buildSupplyTable(){
  const tbody=document.getElementById("sfBody"); if(!tbody) return; tbody.innerHTML=""; rtRenderHead("sf");
  applyColWidths("sf"); wireColResize("sf");
  const activeCount = MASTER_SUPPLY.filter(r=>r.active!==false).length;
  const tag=document.getElementById("sfCountTag");
  if(tag) tag.textContent = sfShowInactive ? `${activeCount} / ${MASTER_SUPPLY.length}` : activeCount;
  const all=supplyVisibleRows(); const total=all.length;
  const totalPages=Math.max(1,Math.ceil(total/sfSize));
  if(sfPage>totalPages) sfPage=totalPages; if(sfPage<1) sfPage=1;
  const start=(sfPage-1)*sfSize; const pageRows=all.slice(start,start+sfSize);
  if(!total){ tbody.innerHTML=`<tr class="empty-row"><td colspan="20">No Supply Type rules${sfShowInactive?"":" (active)"} yet. Add one above or use Bulk Import.</td></tr>`; setSupplyPg(total,0,totalPages,activeCount); return; }
  pageRows.forEach(r=>{
    const tr=document.createElement("tr"); if(r.active===false) tr.className="inactive-row";
    const roleCell = escOrDash(r.role)
      + (r.active===false?'<span class="inactive-pill">inactive</span>':"");
    tr.innerHTML=`<td>${roleCell}</td><td>${escOrDash(r.group_name)}</td><td>${escOrDash(r.part_no)}</td><td class="exc-cell">${escOrDash(r.part_no_exception)}</td><td>${escOrDash(r.parent_part_no)}</td><td>${escOrDash(r.level)}</td><td>${escOrDash(r.part_desc)}</td><td class="exc-cell">${escOrDash(r.part_desc_exception)}</td><td>${escOrDash(r.parent_desc)}</td><td>${escOrDash(r.specification)}</td><td>${escOrDash(r.model_name)}</td><td class="exc-cell">${escOrDash(r.model_name_exception)}</td><td>${escOrDash(r.suffix)}</td><td class="exc-cell">${escOrDash(r.suffix_exception)}</td><td class="supply-result-col"><b>${escOrDash(r.result_uit)}</b></td><td class="supply-result-col"><b>${escOrDash(r.result_supply)}</b></td><td>${escOrDash(r.remark)}</td><td>${esc(r.edited_by||r.added_by)}</td><td>${esc(r.edited_at||r.added_at)}</td><td>${supplyActions(r)}</td>`;
    tr.classList.add("rt-hist-row");
    tr.title="Double-click to see this rule's change history";
    tr.addEventListener("dblclick",(e)=>{ if(e.target.closest(".rule-actions")) return; toggleRuleHistory("sf", r.id, tr); });
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll(".btn-edit").forEach(btn=> btn.addEventListener("click",()=> editSupply(btn.getAttribute("data-sedit"))));
  tbody.querySelectorAll(".btn-dup").forEach(btn=> btn.addEventListener("click",()=> duplicateSupply(btn.getAttribute("data-sdup"))));
  tbody.querySelectorAll(".btn-deact").forEach(btn=> btn.addEventListener("click",async ()=>{ const id=btn.getAttribute("data-sdeact"); const r=MASTER_SUPPLY.find(x=>String(x.id)===String(id)); if(r) r.active=false; if(DB_ON) await api("PUT",`/api/master/supply/${id}/active`,{ active:false, added_by:currentUserSso() }); delete HIST_CACHE["supply:"+id]; if(String(sfEditId)===String(id)) cancelSupply(); buildSupplyTable(); showToast("Supply Type rule deactivated.", true); }));
  tbody.querySelectorAll(".btn-reactivate").forEach(btn=> btn.addEventListener("click",async ()=>{ const id=btn.getAttribute("data-sreact"); const r=MASTER_SUPPLY.find(x=>String(x.id)===String(id)); if(r) r.active=true; if(DB_ON) await api("PUT",`/api/master/supply/${id}/active`,{ active:true, added_by:currentUserSso() }); delete HIST_CACHE["supply:"+id]; buildSupplyTable(); showToast("Supply Type rule reactivated.", true); }));
  tbody.querySelectorAll(".btn-trash").forEach(btn=> btn.addEventListener("click",()=>{ const id=btn.getAttribute("data-sdel"); const r=MASTER_SUPPLY.find(x=>String(x.id)===String(id)); deleteRuleRow("supply", id, r&&r.part_no, loadMasterSupply); }));
  setCellTitles("sf");
  setSupplyPg(total,pageRows.length,totalPages,activeCount);
}
function setSupplyPg(total,shown,totalPages,fullCount){
  const info=document.getElementById("sfpgInfo");
  if(info){ if(total===0) info.textContent=`Showing 0 of ${fullCount} entries`; else { const start=(sfPage-1)*sfSize+1; info.textContent=`Showing ${start} to ${start+shown-1} of ${total} entries`; } }
  const pl=document.getElementById("sfpgPages"); if(pl) pl.textContent=`Page ${sfPage} of ${totalPages}`;
  const prev=document.getElementById("sfpgPrev"),next=document.getElementById("sfpgNext");
  if(prev) prev.disabled=sfPage<=1; if(next) next.disabled=sfPage>=totalPages;
}
const SF_FIELD_IDS = { group_name:"sfGroup", part_no:"sfPart", part_no_exception:"sfPartExc", parent_part_no:"sfParent", level:"sfLevel", part_desc:"sfDesc", part_desc_exception:"sfDescExc", parent_desc:"sfParentDesc", specification:"sfSpec", model_name:"sfModel", model_name_exception:"sfModelExc", suffix:"sfSuffix", suffix_exception:"sfSuffixExc", result_uit:"sfUit", result_supply:"sfSupply", remark:"sfRemark" };
function fillSupplyForm(r){
  Object.entries(SF_FIELD_IDS).forEach(([col,id])=> fieldSet(id, r ? (r[col]||"") : ""));
  syncSupplyRole();
}
function editSupply(id){
  const r=MASTER_SUPPLY.find(x=>String(x.id)===String(id)); if(!r) return;
  fillSupplyForm(r);
  sfEditId=id;
  document.getElementById("sfAddBtn").innerHTML="&#10003; Update Rule";
  const c=document.getElementById("sfCancelBtn"); if(c) c.hidden=false;
  flashCard("sfCard");
}
function duplicateSupply(id){
  const r=MASTER_SUPPLY.find(x=>String(x.id)===String(id)); if(!r) return;
  fillSupplyForm(r);
  sfEditId=null;                                   // submit as NEW
  document.getElementById("sfAddBtn").innerHTML="+ Add Rule";
  const c=document.getElementById("sfCancelBtn"); if(c) c.hidden=false;
  flashCard("sfCard"); showToast("Duplicated into the form \u2014 edit fields, then click Add Rule.", true);
}
function cancelSupply(){
  sfEditId=null; fillSupplyForm(null);
  document.getElementById("sfAddBtn").innerHTML="+ Add Rule";
  const c=document.getElementById("sfCancelBtn"); if(c) c.hidden=true;
  clearFlash("sfCard");
}
async function addSupplyFromForm(){
  const g=id=> (fieldValue(id)||"").trim();
  const obj={ added_by: currentUserSso() };
  Object.entries(SF_FIELD_IDS).forEach(([col,id])=>{
    // Result(SUPPLY) and Remark keep their original case ("Assembly Pull");
    // every match field is uppercased to stay consistent with the other rule
    // tables (matching is case-insensitive either way).
    obj[col] = (col==="result_supply"||col==="remark") ? g(id) : g(id).toUpperCase();
  });
  const miss = missingRequired(obj, REQ_SUPPLY);
  if(miss){ showToast("Please fill in "+miss+" \u2014 it is required.", false); return; }
  if(DB_ON){
    const editing = sfEditId!=null;
    const res=await api(editing?"PUT":"POST", editing?`/api/master/supply/${sfEditId}`:"/api/master/supply", obj);
    if(!res||!res.ok){ showToast(res&&res.error?res.error:"Failed to save rule.", false); return; }
  }
  const wasEdit = sfEditId!=null;
  if(wasEdit) delete HIST_CACHE["supply:"+sfEditId];
  cancelSupply();
  showToast(wasEdit?"Supply Type rule updated.":"Supply Type rule added.", true);
  await loadMasterSupply();
}
// ---------- MODEL MASTER (Part 4) ----------
let MM_PARSED = null;           // { rows, fileName }
let MM_YEAR_STATUS = [];        // from GET /api/model-master/status
let mmSelectedStatusYear = null;
const MM_FIXED_YEARS = ["25Y","26Y","27Y","28Y"];
async function loadModelMasterStatus(){
  if(DB_ON){ const res=await api("GET","/api/model-master/status"); MM_YEAR_STATUS=(res&&res.rows)?res.rows:[]; } else MM_YEAR_STATUS=[];
  if(!mmSelectedStatusYear){ mmSelectedStatusYear = MM_YEAR_STATUS.length ? MM_YEAR_STATUS[MM_YEAR_STATUS.length-1].model_year : MM_FIXED_YEARS[MM_FIXED_YEARS.length-1]; }
  renderMMYearPills();
}
function renderMMYearPills(){
  const box=document.getElementById("mmYearPills"); if(!box) return;
  const known=new Set(MM_YEAR_STATUS.map(r=>r.model_year));
  const years=[...new Set([...MM_FIXED_YEARS, ...MM_YEAR_STATUS.map(r=>r.model_year)])].sort();
  box.innerHTML = years.map(y=>{ const has=known.has(y); return `<button type="button" class="year-pill ${has?"has-data":""} ${y===mmSelectedStatusYear?"active":""}" data-mmyear="${y}"><span class="dot"></span>${y}</button>`; }).join("");
  box.querySelectorAll(".year-pill").forEach(btn=> btn.addEventListener("click",()=>{ mmSelectedStatusYear=btn.getAttribute("data-mmyear"); renderMMYearPills(); }));
  renderMMStatusRow();
}
function renderMMStatusRow(){
  const row=document.getElementById("mmStatusRow"); if(!row) return;
  const rec = MM_YEAR_STATUS.find(r=>r.model_year===mmSelectedStatusYear);
  if(!rec){ row.innerHTML = `<span class="mm-status-empty">No master file uploaded yet for ${esc(mmSelectedStatusYear||"")}.</span>`; return; }
  row.innerHTML = `
    <div class="mm-stat-item"><span class="mm-stat-label">Version</span><span class="mm-stat-value">${esc(rec.version_label)}</span></div>
    <div class="mm-stat-item"><span class="mm-stat-label">Uploaded</span><span class="mm-stat-value">${esc(rec.uploaded_at)}</span></div>
    <div class="mm-stat-item"><span class="mm-stat-label">Uploaded By</span><span class="mm-stat-value">${esc(rec.uploaded_by)}</span></div>
    <div class="mm-stat-item"><span class="mm-stat-label">Active Rows</span><span class="mm-stat-value">${rec.active_count}</span></div>
    <div class="mm-stat-item"><span class="mm-stat-label">Archived Rows</span><span class="mm-stat-value" style="color:#a8530f;">${rec.archived_count}</span></div>`;
}
function initModelMasterUI(){
  const chooseBtn=document.getElementById("mmChooseBtn"); const fileInput=document.getElementById("mmFileInput"); const dz=document.getElementById("mmDropzone");
  if(chooseBtn) chooseBtn.addEventListener("click",()=> fileInput && fileInput.click());
  if(fileInput) fileInput.addEventListener("change",()=>{ if(fileInput.files && fileInput.files[0]) handleMMFile(fileInput.files[0]); });
  if(dz){
    dz.addEventListener("dragover",(e)=>{ e.preventDefault(); dz.classList.add("dragover"); });
    dz.addEventListener("dragleave",()=> dz.classList.remove("dragover"));
    dz.addEventListener("drop",(e)=>{ e.preventDefault(); dz.classList.remove("dragover"); const f=e.dataTransfer.files && e.dataTransfer.files[0]; if(f) handleMMFile(f); });
  }
  const yearSel=document.getElementById("mmYearSelect"); if(yearSel) yearSel.addEventListener("change",()=>{ yearSel.classList.remove("mm-invalid"); onMMYearChange(); });
  const cancelBtn=document.getElementById("mmCancelBtn"); if(cancelBtn) cancelBtn.addEventListener("click", resetMMPreview);
  const confirmBtn=document.getElementById("mmConfirmBtn"); if(confirmBtn) confirmBtn.addEventListener("click", confirmMMImport);
}
async function handleMMFile(file){
  if(!DB_ON){ showToast("Model Master upload needs the database connected.", false); return; }
  if(!/\.xlsx$/i.test(file.name)){ showToast("Please upload a .xlsx file.", false); return; }
  const fd=new FormData(); fd.append("file", file);
  try{
    const r = await fetch(API_BASE+"api/model-master/parse", { method:"POST", body:fd });
    const data = await r.json().catch(()=>({}));
    if(!r.ok || !data.ok){ showToast((data&&data.error)||"Failed to parse file.", false); return; }
    if(data.missing && data.missing.length){ showToast("Missing expected columns: "+data.missing.join(", "), false); }
    MM_PARSED = { rows:data.rows, fileName:data.fileName||file.name };
    renderMMPreview();
    showToast(`Parsed ${data.count} rows.`, true);
  }catch(e){ showToast("Upload error: "+e.message, false); }
}
function renderMMPreview(){
  if(!MM_PARSED) return;
  document.getElementById("mmPreviewCard").hidden=false;
  document.getElementById("mmFileChip").innerHTML = `<b>${esc(MM_PARSED.fileName)}</b> &middot; ${MM_PARSED.rows.length} rows found`;
  const yearSel=document.getElementById("mmYearSelect");
  yearSel.innerHTML = `<option value="">— Select year —</option>` + [...new Set([...MM_FIXED_YEARS, ...MM_YEAR_STATUS.map(r=>r.model_year)])].sort().map(y=>`<option value="${y}">${y}</option>`).join("");
  yearSel.value=""; yearSel.classList.remove("mm-invalid");
  document.getElementById("mmVersionPreview").textContent="";
  document.getElementById("mmStatMatched").textContent="\u2013";
  document.getElementById("mmStatNew").textContent="\u2013";
  document.getElementById("mmStatArchived").textContent="\u2013";
  renderMMTable(null);
  document.getElementById("mmPreviewCard").scrollIntoView({behavior:"smooth", block:"nearest"});
}
function renderMMTable(statusMap){
  const body=document.getElementById("mmPreviewBody"); if(!body) return;
  const rows=(MM_PARSED?MM_PARSED.rows:[]).slice(0,50);
  if(!rows.length){ body.innerHTML=`<tr><td colspan="11" style="text-align:center;color:#5f656d;padding:14px;">No rows parsed.</td></tr>`; return; }
  body.innerHTML = rows.map(r=>{
    const tag = statusMap ? (statusMap[r.source_row_id]==="new" ? '<span class="mm-tag new">New</span>' : '<span class="mm-tag upd">Update</span>') : '<span style="color:#c2c7d0;">&ndash;</span>';
    const rowCls = statusMap && statusMap[r.source_row_id]==="new" ? "mm-row-new" : "";
    return `<tr class="${rowCls}"><td>${esc(r.source_row_id)}</td><td>${esc(r.model_name)}</td><td>${esc(r.device)}</td><td>${esc(r.region)}</td><td>${esc(r.inch)}</td><td>${esc(r.series)}</td><td>${esc(r.cp_unit)}</td><td>${esc(r.tool)}</td><td>${esc(r.grade)}</td><td>${esc(r.suffix)}</td><td>${tag}</td></tr>`;
  }).join("");
  const cap=document.getElementById("mmCapNote");
  if(cap) cap.textContent = MM_PARSED && MM_PARSED.rows.length>50 ? `Showing 50 of ${MM_PARSED.rows.length} rows.` : (MM_PARSED? `Showing all ${MM_PARSED.rows.length} rows.` : "");
}
async function onMMYearChange(){
  const yearSel=document.getElementById("mmYearSelect"); const year=yearSel.value;
  if(!year || !MM_PARSED) return;
  const ids = MM_PARSED.rows.map(r=>r.source_row_id);
  const res = await api("POST","/api/model-master/diff", { model_year:year, ids });
  if(!res || res.ok===false){ showToast((res&&res.error)||"Failed to compute comparison.", false); return; }
  document.getElementById("mmStatMatched").textContent = (res.matchedIds||[]).length;
  document.getElementById("mmStatNew").textContent = (res.newIds||[]).length;
  document.getElementById("mmStatArchived").textContent = (res.archivedIds||[]).length;
  const statusMap={}; (res.matchedIds||[]).forEach(id=> statusMap[id]="update"); (res.newIds||[]).forEach(id=> statusMap[id]="new");
  renderMMTable(statusMap);
  const today = ymd(new Date()).replace(/-/g,"");
  document.getElementById("mmVersionPreview").innerHTML = `Will be saved as <b>${year}_${today}</b>`;
}
function resetMMPreview(){
  MM_PARSED=null;
  const card=document.getElementById("mmPreviewCard"); if(card) card.hidden=true;
  const fileInput=document.getElementById("mmFileInput"); if(fileInput) fileInput.value="";
}
async function confirmMMImport(){
  const yearSel=document.getElementById("mmYearSelect"); const year=yearSel.value;
  if(!year){ yearSel.classList.add("mm-invalid"); showToast("Please choose a model year before importing.", false); return; }
  if(!MM_PARSED || !MM_PARSED.rows.length){ showToast("Nothing to import.", false); return; }
  const res = await api("POST","/api/model-master/import", { model_year:year, rows:MM_PARSED.rows, file_name:MM_PARSED.fileName, uploaded_by:currentUserSso() });
  if(!res || res.ok===false){ showToast((res&&res.error)||"Import failed.", false); return; }
  showToast(`Imported as ${res.version_label} \u2014 ${res.inserted} new, ${res.updated} updated, ${res.archived} archived.`, true);
  resetMMPreview();
  mmSelectedStatusYear = year;
  await loadModelMasterStatus();
}
// ---------- EXPORT (model list) ----------
async function exportExcel(){
  const rows=visibleRows().map(m=>({ model_suffix:m.model_suffix, buyer:m.buyer_suffix, pic:m.pic||"", due_date:m.due_date||"", status:m.status||"", ...(window.PM ? PM.exportFields(m) : {}) }));
  if(!rows.length){ showToast("Nothing to export (no rows match).", false); return; }
  if(!DB_ON){ showToast("Export needs the database connected.", false); return; }
  try{
    const r=await fetch(API_BASE+"api/export",{ method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ models:rows }) });
    if(!r.ok){ showToast("Export failed.", false); return; }
    const blob=await r.blob(); const url=URL.createObjectURL(blob); const a=document.createElement("a");
    a.href=url; a.download=`PRISM_Models_${ymd(new Date())}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} models.`, true);
  }catch(e){ showToast("Export error: "+e.message, false); }
}
// ---------- PIC & REGION POPUP ----------
let currentPicTab="compose";
function openPic(tab){ document.getElementById("picOverlay").hidden=false; clearDirty(); setPicTab(tab||"compose"); }
// Every column filter inside the PIC & Region popup, reset to "no filter".
function clearPicFilters(){
  Object.keys(pmFilters).forEach(k=> delete pmFilters[k]);
  rgnFilters.suffix=new Set(); rgnFilters.region=new Set();
  rosFilters.team=new Set(); rosFilters.name=new Set(); rosFilters.sso=new Set(); rosFilters.active=new Set();
  psufFilters.suffix_code=new Set(); psufFilters.production=new Set();
  pcomboFilters.combo=new Set(); pcomboFilters.production_site=new Set();
  Object.keys(ssFilters).forEach(k=> delete ssFilters[k]);
}
function closePic(){
  if(picDirty){
    const proceed = confirm("You have unsaved changes in PIC & Region. Close without saving?");
    if(!proceed) return;
    loadAll().then(()=>{ refreshDependent(); });
  }
  clearDirty();
  clearPicFilters();          // reopen always starts with a clean view
  document.getElementById("picOverlay").hidden=true;
}
function markDirty(){ picDirty=true; const n=document.getElementById("picDirtyNote"); if(n) n.classList.add("show"); }
function clearDirty(){ picDirty=false; pendingOps=[]; const n=document.getElementById("picDirtyNote"); if(n) n.classList.remove("show"); }
function queueOp(method,url,body){
  if(!hasPerm("pic")){ showToast("View only. You do not have permission to change PIC & Region.", false); return; }
  pendingOps.push({method,url,body}); markDirty();
}
async function flushPending(){
  if(!pendingOps.length){ showToast("Nothing to save.", true); return; }
  if(!DB_ON){ clearDirty(); showToast("Saved (local sample mode).", true); return; }
  const ops=pendingOps.slice(); let fail=0, firstErr="";
  for(const op of ops){ const res=await api(op.method, op.url, op.body); if(res && res.ok===false){ fail++; if(!firstErr) firstErr=res.error||""; } }
  clearDirty();
  showToast(fail? (firstErr || `Saved with ${fail} error(s). Please re-check.`) : "All changes saved.", fail===0);
  await loadAll(); refreshDependent();
  setPicTab(currentPicTab);
}
function setPicTab(tab){
  currentPicTab=tab;
  hidePicIo();
  ssAddingPosition=false; ssAddingNew=false;
  document.querySelectorAll(".pic-tab").forEach(t=>t.classList.toggle("active", t.getAttribute("data-pictab")===tab));
  const isPic = (tab==="compose"||tab==="crosscheck");
  document.getElementById("picPanelPIC").hidden=!isPic;
  document.getElementById("picPanelRegion").hidden=tab!=="region";
  document.getElementById("picPanelRoster").hidden=tab!=="roster";
  document.getElementById("picPanelProd").hidden=tab!=="prod";
  document.getElementById("picPanelSuffixSet").hidden=tab!=="suffixset";
  const pills=document.getElementById("rolePills"); if(pills) pills.style.display = isPic ? "flex" : "none";
  if(tab==="region") renderRegionTable();
  else if(tab==="roster") renderRosterTable();
  else if(tab==="prod") renderProdTables();
  else if(tab==="suffixset"){ renderSuffixPills(); renderSuffixSetTable(); }
  else renderPicTable(tab);
}
function setRole(role){ hidePicIo(); currentRole=role; document.querySelectorAll(".role-pill").forEach(p=>p.classList.toggle("active", p.getAttribute("data-role")===role)); renderPicTable(currentPicTab); }
function pmDistinct(type, col){
  const vals=new Set();
  if(isDeviceToolRole(currentRole)){
    Object.values(PICDT[type]).forEach(e=>{ if(currentRole!=="PACKING" && dtIsSplit(e)) return;
      if(col==="device") vals.add(e.device||"(blank)");
      else if(col==="tool") vals.add(e.tool||"(blank)");
      else if(col==="pic"){ const arr=e[ROLE_KEY[currentRole]]||[]; if(!arr.length) vals.add("(unassigned)"); arr.forEach(v=> vals.add((v&&v.trim())?picName(v):"(unassigned)")); }
    });
    return [...vals].sort();
  }
  Object.keys(PIC[type]).forEach(sfx=>{
    if(col==="suffix") vals.add(sfx);
    else if(col==="region") vals.add(REGIONMAP[sfx]||PIC[type][sfx].region||"(none)");
    else if(col==="pic"){ const arr=PIC[type][sfx][ROLE_KEY[currentRole]]||[]; if(!arr.length) vals.add("(unassigned)"); arr.forEach(v=> vals.add((v&&v.trim())?picName(v):"(unassigned)")); }
  });
  return [...vals].sort();
}
function pmRowPasses(type, sfx){
  const f=pmF(type);
  if(f.suffix.size && !f.suffix.has(sfx)) return false;
  if(f.region.size){ const rv=REGIONMAP[sfx]||PIC[type][sfx].region||"(none)"; if(!f.region.has(rv)) return false; }
  if(f.pic.size){ const arr=PIC[type][sfx][ROLE_KEY[currentRole]]||[]; const disps = arr.length? arr.map(v=>(v&&v.trim())?picName(v):"(unassigned)") : ["(unassigned)"]; if(!disps.some(d=>f.pic.has(d))) return false; }
  return true;
}
function pmRowPassesDT(type, key){
  const f=pmF(type); const e=PICDT[type][key]; if(!e) return false; if(currentRole!=="PACKING" && dtIsSplit(e)) return false;
  if(f.device.size && !f.device.has(e.device||"(blank)")) return false;
  if(f.tool.size && !f.tool.has(e.tool||"(blank)")) return false;
  if(f.pic.size){ const arr=e[ROLE_KEY[currentRole]]||[]; const disps = arr.length? arr.map(v=>(v&&v.trim())?picName(v):"(unassigned)") : ["(unassigned)"]; if(!disps.some(d=>f.pic.has(d))) return false; }
  return true;
}
function pmColActive(type,col){ const f=pmF(type); return f[col] && f[col].size>0; }
/* PRISM one-completes-team (public/script.js) : PIC & Region > Crosscheck > Box / Packing checkbox */
var PIC_ONE = { crosscheck: { BOX: false, PACKING: false } };
var picOneLoaded = {};
function picOneEl() {
  var el = document.getElementById("picOneWrap");
  if (el) return el;
  var anchor = document.getElementById("rolePills");
  if (!anchor || !anchor.parentNode) return null;
  el = document.createElement("div");
  el.id = "picOneWrap";
  el.style.cssText = "display:none;align-items:flex-start;gap:8px;margin:0 0 10px;font-size:12.5px;color:#30304b;";
  el.innerHTML = '<input type="checkbox" id="picOneChk" style="margin-top:2px;cursor:pointer;"/>' +
    '<label for="picOneChk" style="cursor:pointer;"><b>One member completes the whole team</b>' +
    '<div id="picOneHint" style="font-size:11px;color:#5f656d;margin-top:2px;font-weight:400;"></div></label>';
  anchor.parentNode.insertBefore(el, anchor.nextSibling);
  el.querySelector("#picOneChk").addEventListener("change", function () {
    var type = picIoType();
    if (!PIC_ONE[type]) return;
    var on = this.checked;
    PIC_ONE[type][currentRole] = on;
    queueOp("PUT", "/api/pic-dt/options", { type: type, role: currentRole, one_completes: on });
    picOneSync(type);
  });
  return el;
}
function picOneSync(type) {
  var el = picOneEl();
  if (!el) return;
  var show = type === "crosscheck" && !!PIC_ONE[type] && (currentRole === "BOX" || currentRole === "PACKING");
  el.style.display = show ? "flex" : "none";
  if (!show) return;
  var chk = el.querySelector("#picOneChk");
  chk.checked = !!PIC_ONE[type][currentRole];
  chk.disabled = !hasPerm("pic");
  var t = currentRole === "BOX" ? "Box" : "Packing";
  el.querySelector("#picOneHint").textContent = "Once any assigned " + t + " PIC records a model in Crosscheck, every " + t + " PIC of that model counts as done. Models that were already recorded are included.";
}
function picOneLoad(type) {
  if (picOneLoaded[type] || !PIC_ONE[type]) return;
  picOneLoaded[type] = true;
  fetch("/api/pic-dt/options?type=" + encodeURIComponent(type), { credentials: "same-origin" })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (j && j.ok && j.options) { PIC_ONE[type].BOX = !!j.options.BOX; PIC_ONE[type].PACKING = !!j.options.PACKING; picOneSync(type); }
    })
    .catch(function () { picOneLoaded[type] = false; });
}
function picOneRender(type) { picOneSync(type); picOneLoad(type); }
// every time PIC & Region is opened or closed, read the saved values again (an unsaved tick is thrown away with the other unsaved edits)
document.addEventListener("click", function (e) {
  var t = e.target;
  if (t && t.closest && (t.closest('[data-action="pic"]') || t.closest("#picClose"))) picOneLoaded = {};
}, true);

  function renderPicHeader(type){ try{ picOneRender(type); }catch(_e){}
  const roleName = { LABEL:"LABEL", MANUAL:"MANUAL", BOX:"BOX", PACKING:"PACKING" }[currentRole];
  const filtIco = (col)=>`<span class="pm-th-ic ${pmColActive(type,col)?"active":""}" data-pmfic="${col}"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg></span>`;
  const head=document.getElementById("picHeadRow");
  if(isDeviceToolRole(currentRole)){
    head.innerHTML =
      `<th style="width:150px;"><span class="pm-th-in">Device ${filtIco("device")}</span></th>`+
      `<th style="width:150px;"><span class="pm-th-in">Tool ${filtIco("tool")}</span></th>`+
        (currentRole==="PACKING" ? `<th style="width:200px;">Inch</th>` : "")+
      `<th><span class="pm-th-in">${roleName} PIC ${filtIco("pic")}</span></th>`+
      `<th style="width:150px;">Last Updated</th>`+
      `<th style="width:70px;">Actions</th>`;
  } else {
    head.innerHTML =
      `<th style="width:120px;"><span class="pm-th-in">Buyer Suffix ${filtIco("suffix")}</span></th>`+
      `<th style="width:120px;"><span class="pm-th-in">Region ${filtIco("region")}</span></th>`+
      `<th><span class="pm-th-in">${roleName} PIC ${filtIco("pic")}</span></th>`+
      `<th style="width:150px;">Last Updated</th>`+
      `<th style="width:70px;">Actions</th>`;
  }
  head.querySelectorAll(".pm-th-ic").forEach(ic=> ic.addEventListener("click",(e)=>{ e.stopPropagation(); openPmFilter(ic, ic.getAttribute("data-pmfic"), type); }));
}
function openPmFilter(iconEl, col, type){
  openChecklistFilter(iconEl, col, pmDistinct(type,col), pmF(type)[col], (s)=>{ pmF(type)[col]=s; renderPicTable(type); });
}
function picDatalistOptions(teamList, current, allowNoPic){
  const q=s=>String(s).replace(/"/g,"&quot;");
  let html = allowNoPic ? `<option value="${NOPIC_LABEL}"></option>` : "";
  html += teamList.map(n=>`<option value="${q(n)}"></option>`).join("");
  if(current && current!==NOPIC_VALUE && current!=="" && !teamList.includes(current)){
    html += `<option value="${q(current)} (inactive)"></option>`;
  }
  return html;
}
function rolePicsHtml(sfx, arr, teamList){
  let html = `<div class="pic-slots" data-sfx="${sfx}">`;
  if(!arr.length) html += `<span class="pic-none">&ndash; none &ndash;</span>`;
  arr.forEach((name, i)=>{
    const dlid = `picdl_${sfx.replace(/[^A-Za-z0-9]/g,'')}_${i}`;
    const cls = !name ? "empty" : (name===NOPIC_VALUE ? "nopic" : "");
    const dispVal = name ? picName(name) : "";
    html += `<div class="pic-slot"><input type="text" class="pm-select slot-sel ${cls}" data-slot="${i}" list="${dlid}" value="${String(dispVal).replace(/"/g,'&quot;')}" placeholder="Search PIC..." autocomplete="off"/><datalist id="${dlid}">${picDatalistOptions(teamList, name, arr.length<=1)}</datalist><button class="pic-slot-x" data-slot="${i}" title="Remove">&times;</button></div>`;
  });
  const onlyNoPic = arr.length===1 && arr[0]===NOPIC_VALUE;
  if(!onlyNoPic) html += `<button class="pic-add">+ Add PIC</button>`;
  html += `</div>`;
  return html;
}
function renderPicTable(type){
  if(isDeviceToolRole(currentRole)){ renderPicTableDT(type); return; }
  renderPicHeader(type);
  const tbody=document.getElementById("picBody"); tbody.innerHTML="";
  const keys=Object.keys(PIC[type]).sort().filter(sfx=>pmRowPasses(type,sfx));
  if(!keys.length){ tbody.innerHTML=`<tr><td colspan="5" style="text-align:center;color:#5f656d;padding:20px;">No buyer suffixes match. They appear automatically once models are synced.</td></tr>`; return; }
  const roleKey=ROLE_KEY[currentRole]; const teamList=ROSTER[currentRole]||[];
  keys.forEach(sfx=>{ const e=PIC[type][sfx]; const region=REGIONMAP[sfx]||e.region||""; const arr=e[roleKey]||[]; const tr=document.createElement("tr");
    tr.innerHTML=`<td><span class="suffix-chip2">${sfx}</span></td><td>${region?`<span class="rgn-chip">${region}</span>`:'<span style="color:#c2c7d0;">&ndash;</span>'}</td><td>${rolePicsHtml(sfx,arr,teamList)}</td><td class="pic-updated">${e.updated||"\u2013"}</td><td><button class="btn-del" data-del="${sfx}">Delete</button></td>`;
    tbody.appendChild(tr); });
  tbody.querySelectorAll(".pic-slots").forEach(box=>{
    const sfx=box.getAttribute("data-sfx"); const e=PIC[type][sfx]; if(!e) return;
    if(!Array.isArray(e[roleKey])) e[roleKey]=[];
    box.querySelectorAll(".slot-sel").forEach(inp=>{
      const i=parseInt(inp.getAttribute("data-slot"),10);
      const commit=()=>{
        const prior = e[roleKey][i] || "";
        const priorDisplay = prior ? picName(prior) : "";
        const raw = inp.value.trim();
        if(raw===priorDisplay) return; // nothing changed, don't re-save or re-validate
        const val = picValueFromLabel(raw, teamList, prior);
        if(val===null){ showToast("Not a recognized PIC — please choose from the suggestions (or type 'No PIC').", false); inp.value=priorDisplay; return; }
        if(val===NOPIC_VALUE && e[roleKey].length>1){ showToast("No PIC can only be used when it is the only entry. Remove the other PICs first.", false); inp.value=priorDisplay; return; }
        e[roleKey][i]=val; savePicRole(type,sfx); renderPicTable(type);
      };
      inp.addEventListener("change", commit);
      inp.addEventListener("blur", commit);
    });
    box.querySelectorAll(".pic-slot-x").forEach(btn=> btn.addEventListener("click",()=>{ const i=parseInt(btn.getAttribute("data-slot"),10); e[roleKey].splice(i,1); savePicRole(type,sfx); renderPicTable(type); }));
    const add=box.querySelector(".pic-add"); if(add) add.addEventListener("click",()=>{ e[roleKey].push(""); renderPicTable(type); });
  });
  tbody.querySelectorAll(".btn-del").forEach(btn=> btn.addEventListener("click",()=>{ const sfx=btn.getAttribute("data-del"); delete PIC[type][sfx]; queueOp("DELETE",`/api/pic/${type}/${sfx}`,null); renderPicTable(type); }));
}
// ===========================================================================
// BOX & PACKING: same UI pattern as renderPicTable(), but rows are Device+Tool
// combos from Model Master (PICDT), not Buyer Suffix+Region (PIC). Reuses
// rolePicsHtml() as-is since it only needs an array + team list.
// ===========================================================================
// ===== v3.27 Packing by Inch (Tool + Inch rows) =====
// A Packing row is keyed by Device + Tool + Inch. Inch "" = All other sizes (the row every list had before), "55" = one size,
// "43-55" = a range. A split is added with "+ Split by inch", needs its Inch first, and is only saved once it has a PIC.
let dtDraftSeq = 0;
function dtA(s){ return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
function dtIsSplit(e){ return !!(e && (e.inch || e.draft)); }
function dtSortKeys(type, keys){
  const m=PICDT[type]||{};
  return keys.slice().sort((a,b)=>{
    const x=m[a], y=m[b]; if(!x || !y) return 0;
    const ka=x.device+"::"+x.tool, kb=y.device+"::"+y.tool;
    if(ka!==kb) return ka<kb ? -1 : 1;
    const la=x.draft ? 1e9 : inchSortKey(x.inch), lb=y.draft ? 1e9 : inchSortKey(y.inch);
    if(la!==lb) return la-lb;
    const ia=String(x.inch||""), ib=String(y.inch||"");
    return ia<ib ? -1 : (ia>ib ? 1 : 0);
  });
}
function dtSplitKeys(type, device, tool){
  return Object.keys(PICDT[type]||{}).filter(k=>{ const e=PICDT[type][k]; return e.device===device && e.tool===tool && dtIsSplit(e); });
}
// Sizes found in Model Master for this Device + Tool that do not have their own row yet.
function dtInchSuggest(type, e){
  const mm=DEVICE_TOOL_LIST.find(x=>x.device===e.device && x.tool===e.tool);
  const used=new Set(Object.values(PICDT[type]||{}).filter(x=>x.device===e.device && x.tool===e.tool && x.inch).map(x=>x.inch));
  return ((mm && mm.inches) || []).map(Number).filter(n=>n>0).sort((a,b)=>a-b).map(String).filter(s=>!used.has(s));
}
function dtDeleteUrl(type, e, inch){
  return `/api/pic-dt/${type}/${encodeURIComponent(e.device)}/${encodeURIComponent(e.tool)}` + (inch ? `?inch=${encodeURIComponent(inch)}` : "");
}
function dtAdminOnly(){ if(hasPerm("pic")) return true; showToast("View only. You do not have permission to change PIC & Region.", false); return false; }
function dtNewSplit(type, k){
  const base=PICDT[type][k]; if(!base || !dtAdminOnly()) return;
  const dk=dtKey(base.device, base.tool, "~"+(++dtDraftSeq));
  PICDT[type][dk]={ device:base.device, tool:base.tool, inch:"", draft:true, focus:true, box:[], packing:[], updated:"\u2013" };
  renderPicTableDT(type);
}
// The Inch box lost focus or Enter was pressed: check it, move the row to its new key, queue the save.
function dtInchCommit(type, k, raw){
  const e=PICDT[type][k]; if(!e) return;
  const t=String(raw==null?"":raw).trim();
  if(!e.draft && t===(e.inch||"")) return;                               // nothing changed
  if(t===""){ if(!e.draft){ showToast("Type a size such as 55 or 43-55, or remove this split with the x.", false); renderPicTableDT(type); } return; }
  if(!dtAdminOnly()){ renderPicTableDT(type); return; }
  const p=inchParse(t);
  if(!p.ok){ showToast("Inch: "+p.error+".", false); renderPicTableDT(type); return; }
  const others=Object.keys(PICDT[type]).filter(x=>x!==k).map(x=>PICDT[type][x]).filter(x=>x.device===e.device && x.tool===e.tool && x.inch && !x.draft).map(x=>x.inch);
  const why=inchConflict(p.text, others);
  if(why){ showToast("Inch "+p.text+": "+why+".", false); renderPicTableDT(type); return; }
  const old=e.draft ? "" : (e.inch||"");
  if(!e.draft && old===p.text) return;
  delete PICDT[type][k];
  e.inch=p.text; delete e.draft;
  PICDT[type][dtKey(e.device,e.tool,e.inch)]=e;
  if(old) queueOp("DELETE", dtDeleteUrl(type,e,old), null);                // the old size is removed first, then the new one is saved
  const pics=(e.packing||[]).map(s=>(s||"").trim()).filter(Boolean);
  if(pics.length){ e.updated=nowStamp(); queueOp("PUT","/api/pic-dt",{ type, device:e.device, tool:e.tool, inch:e.inch, role:"PACKING", pics }); }
  renderPicTableDT(type);
}
function dtRemoveSplit(type, k){
  const e=PICDT[type][k]; if(!e || !dtAdminOnly()) return;
  delete PICDT[type][k];
  if(e.inch && !e.draft) queueOp("DELETE", dtDeleteUrl(type,e,e.inch), null);
  renderPicTableDT(type);
}
// Delete on the base row removes the whole Device + Tool, with every split (the server does the same).
function dtRemoveTool(type, k){
  const e=PICDT[type][k]; if(!e || !dtAdminOnly()) return;
  const splits=dtSplitKeys(type, e.device, e.tool);
  if(splits.length && !confirm(`This also removes ${splits.length} split${splits.length===1?"":"s"} by inch for ${e.device} / ${e.tool}. Continue?`)) return;
  splits.forEach(sk=>{ delete PICDT[type][sk]; });
  delete PICDT[type][k];
  queueOp("DELETE", dtDeleteUrl(type,e,""), null);
  renderPicTableDT(type);
}
function dtRowHtml(type, k, e, roleKey, teamList, packing){
  const arr=e[roleKey]||[], split=packing && dtIsSplit(e), kk=dtA(k);
  const lead = split
    ? `<td></td><td></td>`
    : `<td><span class="suffix-chip2">${esc(e.device)||"\u2013"}</span></td><td><span class="rgn-chip">${esc(e.tool)||"\u2013"}</span></td>`;
  let inchTd = "";
  if(packing){
    if(split){
      const dl="inchdl_"+kk.replace(/[^A-Za-z0-9]/g,"");
      const opts=dtInchSuggest(type,e).map(s=>`<option value="${dtA(s)}"></option>`).join("");
      inchTd = `<td class="pic-inch-td"><input type="text" class="pm-input pic-inch-in" data-dtk="${kk}" value="${dtA(e.inch||"")}" placeholder="55 or 43-55" list="${dl}" autocomplete="off"${e.focus?" data-dtfocus":""}/><datalist id="${dl}">${opts}</datalist>`+
        `<button type="button" class="pic-slot-x pic-split-x" data-dtrm="${kk}" title="Remove this split">&times;</button>`+
        (e.draft ? `<div class="pic-inch-hint">Enter the size first, then add the PIC.</div>` : "")+`</td>`;
    } else {
      inchTd = `<td class="pic-inch-td"><span class="rgn-chip pic-inch-all">All other sizes</span><button type="button" class="pic-add pic-split-add" data-dtsplit="${kk}">+ Split by inch</button></td>`;
    }
  }
  const action = split ? `<td></td>` : `<td><button class="btn-del" data-deldt="${kk}">Delete</button></td>`;
  return `<tr${split?' class="pic-split-row"':""}>${lead}${inchTd}<td>${rolePicsHtml(k,arr,teamList)}</td><td class="pic-updated">${e.updated||"\u2013"}</td>${action}</tr>`;
}
function dtTableClick(type, ev){
  const t=ev && ev.target; if(!t || !t.closest) return;
  let b=t.closest("[data-dtsplit]"); if(b){ dtNewSplit(type, b.getAttribute("data-dtsplit")); return; }
  b=t.closest("[data-dtrm]");        if(b){ dtRemoveSplit(type, b.getAttribute("data-dtrm")); return; }
  b=t.closest("[data-deldt]");       if(b){ dtRemoveTool(type, b.getAttribute("data-deldt")); return; }
}
function dtTableChange(type, ev){
  const t=ev && ev.target;
  if(t && t.classList && t.classList.contains("pic-inch-in")) dtInchCommit(type, t.getAttribute("data-dtk"), t.value);
}
function renderPicTableDT(type){
  renderPicHeader(type);
  const tbody=document.getElementById("picBody");
  const packing=currentRole==="PACKING", cols=packing?6:5;
  const keys=dtSortKeys(type, Object.keys(PICDT[type])).filter(k=>pmRowPassesDT(type,k));
  if(!keys.length){ tbody.innerHTML=`<tr><td colspan="${cols}" style="text-align:center;color:#5f656d;padding:20px;">No Device/Tool combinations match. They appear automatically from Model Master.</td></tr>`; return; }
  const roleKey=ROLE_KEY[currentRole]; const teamList=ROSTER[currentRole]||[];
  tbody.innerHTML = keys.map(k=>dtRowHtml(type,k,PICDT[type][k],roleKey,teamList,packing)).join("");
  Object.keys(PICDT[type]).forEach(k=>{ if(PICDT[type][k].focus) PICDT[type][k].focus=false; });
  tbody.onclick=(ev)=>dtTableClick(type, ev);
  tbody.onchange=(ev)=>dtTableChange(type, ev);
  tbody.onkeydown=(ev)=>{ const t=ev.target; if(ev.key==="Enter" && t && t.classList && t.classList.contains("pic-inch-in")){ ev.preventDefault(); t.blur(); } };
  tbody.querySelectorAll(".pic-slots").forEach(box=>{
    const k=box.getAttribute("data-sfx"); const e=PICDT[type][k]; if(!e) return;
    if(!Array.isArray(e[roleKey])) e[roleKey]=[];
    box.querySelectorAll(".slot-sel").forEach(inp=>{
      const i=parseInt(inp.getAttribute("data-slot"),10);
      const commit=()=>{
        const prior = e[roleKey][i] || "";
        const priorDisplay = prior ? picName(prior) : "";
        const raw = inp.value.trim();
        if(raw===priorDisplay) return;
        const val = picValueFromLabel(raw, teamList, prior);
        if(val===null){ showToast("Not a recognized PIC \u2014 please choose from the suggestions (or type 'No PIC').", false); inp.value=priorDisplay; return; }
        if(val===NOPIC_VALUE && e[roleKey].length>1){ showToast("No PIC can only be used when it is the only entry. Remove the other PICs first.", false); inp.value=priorDisplay; return; }
        e[roleKey][i]=val; savePicRoleDT(type,k); renderPicTableDT(type);
      };
      inp.addEventListener("change", commit);
      inp.addEventListener("blur", commit);
    });
    box.querySelectorAll(".pic-slot-x").forEach(btn=> btn.addEventListener("click",()=>{ const i=parseInt(btn.getAttribute("data-slot"),10); e[roleKey].splice(i,1); savePicRoleDT(type,k); renderPicTableDT(type); }));
    const add=box.querySelector(".pic-add"); if(add) add.addEventListener("click",()=>{ e[roleKey].push(""); renderPicTableDT(type); });
  });
  const f=tbody.querySelector ? tbody.querySelector("[data-dtfocus]") : null; if(f) f.focus();
}
const PIC_IO_STAGE = { compose:"Compose", crosscheck:"Crosscheck" };
function picIoType(){ return currentPicTab==="crosscheck" ? "crosscheck" : "compose"; }
function picIoCleanPics(arr){ return (arr||[]).filter(x=>(x||"").trim()).map(picName); }
// Rows for export: same filters + same order as the table on screen.
function picIoExportRows(type, role){
  const rk=ROLE_KEY[role];
  if(isDeviceToolRole(role)){
    return dtSortKeys(type, Object.keys(PICDT[type]||{})).filter(k=>pmRowPassesDT(type,k) && !PICDT[type][k].draft).map(k=>{
        const e=PICDT[type][k];
        const r={ device:e.device||"", tool:e.tool||"", pics:picIoCleanPics(e[rk]), ssos:picIoSsos(e[rk], role) };
        if(role==="PACKING") r.inch=e.inch||"";
        return r;
      });
  }
  return Object.keys(PIC[type]||{}).sort().filter(sfx=>pmRowPasses(type,sfx)).map(sfx=>{
    const e=PIC[type][sfx];
    return { buyer_suffix:sfx, region:REGIONMAP[sfx]||e.region||"", pics:picIoCleanPics(e[rk]), ssos:picIoSsos(e[rk], role) };
  });
}
async function picExport(){
  const type=picIoType(), role=currentRole;
  const rows=picIoExportRows(type, role);
  if(!rows.length){ showToast("Nothing to export (no rows match the current filters).", false); return; }
  if(!DB_ON){ showToast("Export needs the database connected.", false); return; }
  try{
    const r=await fetch(API_BASE+"api/pic/export",{ method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ type, role, rows }) });
    if(!r.ok){ showToast("Export failed.", false); return; }
    const blob=await r.blob(); const url=URL.createObjectURL(blob); const a=document.createElement("a");
    a.href=url; a.download=`PRISM_PIC_${PIC_IO_STAGE[type]}_${TEAM_TITLE[role]}_${ymd(new Date())}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} row(s).`, true);
  }catch(e){ showToast("Export error: "+e.message, false); }
}
// PIC cells of one row -> roster names. A name already on that row is kept
// even if the person is now inactive (same rule as typing in the table).
// PIC cells of one row -> names. v3.27: each cell is an SSO (name.lastname). A name already on that row is kept even if the
// person is now inactive. Anything that cannot be matched is skipped and listed in the import preview, with the reason.
function picIoResolve(cells, role, current){
  const people=(ALL_ROSTER||[]).filter(p=>String(p.team||"").toUpperCase()===role);
  const cur=(current||[]).filter(n=>n && n!==NOPIC_VALUE);
  const out=[], skipped=[];
  (cells||[]).forEach(raw=>{
    String(raw==null?"":raw).split(/[;,\n]+/).map(s=>s.trim()).filter(Boolean).forEach(part=>{
      if(part.toLowerCase()===NOPIC_LABEL.toLowerCase()){ out.push(NOPIC_VALUE); return; }
      const ns=part.match(/^no sso:\s*(.+)$/i);
      if(ns){
        const nm=ns[1].trim().replace(/\s*\(inactive\)\s*$/i,"");
        const hit=cur.find(n=>n.toLowerCase()===nm.toLowerCase());
        if(hit) out.push(hit); else skipped.push({ name:part, reason:"This person has no SSO in the PIC List. Add the SSO there first." });
        return;
      }
      const c=ssoClean(part);
      if(c.error){ skipped.push({ name:part, reason:c.error }); return; }
      const mine=people.filter(p=>String(p.sso||"").trim().toLowerCase()===c.sso);
      const active=mine.filter(p=>p.active!==false);
      if(active.length===1){ out.push(active[0].name); return; }
      if(active.length>1){ skipped.push({ name:part, reason:`This SSO is used by ${active.length} active people in the PIC List (${active.map(p=>p.name).join(", ")}). Fix the PIC List first.` }); return; }
      if(mine.length){
        const keep=cur.find(n=>n.toLowerCase()===String(mine[0].name).toLowerCase());
        if(keep) out.push(keep); else skipped.push({ name:part, reason:`${mine[0].name} is inactive in the PIC List` });
        return;
      }
      const other=(ALL_ROSTER||[]).find(p=>String(p.sso||"").trim().toLowerCase()===c.sso);
      skipped.push({ name:part, reason: other ? `${other.name} is in ${TEAM_TITLE[String(other.team).toUpperCase()]||other.team}, not ${TEAM_TITLE[role]}` : "SSO not found in the PIC List" });
    });
  });
  let names=[...new Set(out)];
  if(names.includes(NOPIC_VALUE) && names.length>1){
    names=names.filter(n=>n!==NOPIC_VALUE);
    skipped.push({ name:NOPIC_LABEL, reason:"Cannot be combined with other PICs" });
  }
  return { names, skipped };
}
// The SSO of each stored name, in the same order as picIoCleanPics(). "" = this person has no SSO in the PIC List.
function picIoSsos(arr, role){
  const team=(ALL_ROSTER||[]).filter(p=>String(p.team||"").toUpperCase()===role);
  return (arr||[]).filter(x=>(x||"").trim()).map(n=>{
    if(n===NOPIC_VALUE) return NOPIC_LABEL;
    const p=team.find(x=>x.name===n) || team.find(x=>String(x.name).toLowerCase()===String(n).toLowerCase());
    return (p && p.sso) ? String(p.sso).trim().toLowerCase() : "";
  });
}
function picIoSameList(a,b){ return a.length===b.length && a.every((x,i)=>x===b[i]); }
async function picImportFile(file){
  if(!isAdminUser()){ showToast("Only an admin can import PICs.", false); return; }
  if(!file) return;
  if(!/\.xlsx$/i.test(file.name)){ showToast("Please choose a .xlsx file.", false); return; }
  if(!DB_ON){ showToast("Import needs the database connected.", false); return; }
  const type=picIoType(), role=currentRole, dt=isDeviceToolRole(role), rk=ROLE_KEY[role];
  const fd=new FormData(); fd.append("file", file);
  let data;
  try{
    const r = await fetch(API_BASE+"api/pic/import-parse", { method:"POST", body:fd });
    data = await r.json().catch(()=>({}));
    if(!r.ok || !data.ok){ showToast((data&&data.error)||"Failed to read this file.", false); return; }
  }catch(e){ showToast("Upload error: "+e.message, false); return; }
  const here=`${PIC_IO_STAGE[type]} - ${TEAM_TITLE[role]}`;
  const det=data.detected;
  if(det){
    if(det.role!==role){
      showToast(`This file is for ${TEAM_TITLE[det.role]}, but ${TEAM_TITLE[role]} is selected. Select ${TEAM_TITLE[det.role]} first, then import.`, false);
      return;
    }
    if(det.type!==type && !confirm(`This file was exported from ${PIC_IO_STAGE[det.type]}, but you are importing into ${PIC_IO_STAGE[type]}.\n\nImport anyway?`)) return;
  } else if(!confirm(`The sheet "${data.sheetName||""}" is not a PRISM export name (expected "${here}").\n\nImport it into ${here} anyway?`)) return;
  const S={ file:file.name, sheet:data.sheetName||here, changed:0, cleared:0, unchanged:0, created:[], skipped:[], dupes:[], badRows:[] };
  const stamp=nowStamp(); const seen=new Set();
  (data.rows||[]).forEach((row,i)=>{
    const rowNo=i+2;
    let key, label, entry, isNew=false;
    if(dt){
      const devIn=String(row.device||"").trim(), toolIn=String(row.tool||"").trim();
        if(!devIn || !toolIn){ S.badRows.push({ row:rowNo, reason:"Device and Tool are both required" }); return; }
        const exist=Object.values(PICDT[type]).find(e=> String(e.device).toUpperCase()===devIn.toUpperCase() && String(e.tool).toUpperCase()===toolIn.toUpperCase());
        const device=exist?exist.device:devIn, tool=exist?exist.tool:toolIn;
        const inchIn=String(row.inch==null?"":row.inch).trim();
        let inch="";
        if(role==="PACKING" && inchIn!==""){
          const pi=inchParse(inchIn);
          if(!pi.ok){ S.badRows.push({ row:rowNo, reason:`Inch "${inchIn}": ${pi.error}` }); return; }
          inch=pi.text;
        }
        key=dtKey(device,tool,inch); label=device+" / "+tool+(inch ? ` \u00B7 ${inch}"` : "");
        if(!PICDT[type][key]){
          if(inch){
            const why=inchConflict(inch, Object.values(PICDT[type]).filter(e=>e.device===device && e.tool===tool && e.inch && !e.draft).map(e=>e.inch));
            if(why){ S.badRows.push({ row:rowNo, reason:`Inch "${inch}": ${why}` }); return; }
          }
          PICDT[type][key]={ device, tool, inch, box:[], packing:[], updated:"\u2013" }; isNew=true;
          const inMM=DEVICE_TOOL_LIST.some(x=> String(x.device).toUpperCase()===device.toUpperCase() && String(x.tool).toUpperCase()===tool.toUpperCase());
          S.created.push({ row:rowNo, label, note: inch ? "New split by inch" : (inMM ? "New Device/Tool row" : "Not in Model Master") });
        }
        entry=PICDT[type][key];
    } else {
      const sfx=String(row.buyer_suffix||"").trim().toUpperCase();
      if(!sfx){ S.badRows.push({ row:rowNo, reason:"Buyer Suffix is required" }); return; }
      if(sfx.length>4){ S.badRows.push({ row:rowNo, reason:`Buyer suffix "${sfx}" is longer than 4 characters` }); return; }
      key=sfx; label=sfx;
      if(!PIC[type][sfx]){
        PIC[type][sfx]={ label:[], manual:[], box:[], packing:[], region:REGIONMAP[sfx]||"", updated:"\u2013" }; isNew=true;
        if(!(sfx in REGIONMAP)){ REGIONMAP[sfx]=""; queueOp("PUT","/api/region",{ buyer_suffix:sfx, region:"" }); }
        S.created.push({ row:rowNo, label, note: REGIONMAP[sfx] ? "New buyer suffix" : "New buyer suffix \u00B7 no region yet" });
      }
      entry=PIC[type][sfx];
    }
    if(seen.has(key)) S.dupes.push({ row:rowNo, label });
    seen.add(key);
    const cur=(entry[rk]||[]).filter(x=>(x||"").trim());
    const r=picIoResolve(row.pics||[], role, cur);
    r.skipped.forEach(s=> S.skipped.push({ row:rowNo, label, name:s.name, reason:s.reason }));
    // Names were typed but ALL were rejected -> keep what is there (never wipe by typo).
    const keepExisting = (row.pics||[]).length>0 && !r.names.length;
    if(keepExisting || picIoSameList(cur, r.names)){
      S.unchanged++;
      if(isNew && !dt) queueOp("PUT","/api/pic",{ type, buyer_suffix:key, role, pics:cur }); if(isNew && dt && entry.inch) delete PICDT[type][key];   // registers the new suffix
      return;
    }
    entry[rk]=r.names.slice(); entry.updated=stamp;
    if(dt) queueOp("PUT","/api/pic-dt",{ type, device:entry.device, tool:entry.tool, inch:entry.inch||"", role, pics:r.names });
    else   queueOp("PUT","/api/pic",{ type, buyer_suffix:key, role, pics:r.names });
    if(r.names.length) S.changed++; else S.cleared++;
  });
  renderPicTable(type);
  renderPicIoSummary(S);
  const extra = S.skipped.length ? `, ${S.skipped.length} name(s) skipped` : "";
  showToast(`Import ready: ${S.changed+S.cleared} row(s) changed${extra}. Click Save Changes to apply.`, !S.skipped.length);
}
function hidePicIo(){ const b=document.getElementById("picIoSummary"); if(b){ b.hidden=true; b.innerHTML=""; } }
function renderPicIoSummary(S){
  const box=document.getElementById("picIoSummary"); if(!box) return;
  const list=(title, cls, items, fmt)=> items.length
    ? `<div class="pio-sec ${cls}"><div class="pio-sec-h">${title} <span class="pio-cnt">(${items.length})</span></div><table class="pio-tbl"><tbody>${items.map(fmt).join("")}</tbody></table></div>`
    : "";
  const anyChange = S.changed + S.cleared + S.created.length;
  box.innerHTML =
    `<div class="pio-head"><b>Import preview</b>&nbsp;&middot; ${esc(S.file)} &middot; sheet "${esc(S.sheet)}"`+
      `<button class="pio-x" id="picIoClose" type="button" title="Hide">&times;</button></div>`+
    `<div class="pio-stats">`+
      `<span><b>${S.changed}</b> updated</span>`+
      `<span><b>${S.cleared}</b> cleared</span>`+
      `<span><b>${S.unchanged}</b> unchanged</span>`+
      `<span class="${S.skipped.length?"warn":""}"><b>${S.skipped.length}</b> names skipped</span>`+
      `<span class="${S.created.length?"warn":""}"><b>${S.created.length}</b> new rows</span>`+
    `</div>`+
    `<div class="pio-note">${anyChange ? "Nothing is saved yet. Click <b>Save Changes</b> to apply, or close this window without saving to discard." : "No changes found in this file."}</div>`+
    list("Skipped names", "warn", S.skipped, s=>`<tr><td>Row ${s.row}</td><td>${esc(s.label)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.reason)}</td></tr>`)+
    list("New rows created", "warn", S.created, c=>`<tr><td>Row ${c.row}</td><td><b>${esc(c.label)}</b></td><td>${esc(c.note)}</td></tr>`)+
    list("Rows ignored", "bad", S.badRows, b=>`<tr><td>Row ${b.row}</td><td>${esc(b.reason)}</td></tr>`)+
    list("Listed more than once (last one used)", "", S.dupes, d=>`<tr><td>Row ${d.row}</td><td>${esc(d.label)}</td></tr>`);
  box.hidden=false;
  document.getElementById("picIoClose").addEventListener("click", hidePicIo);
}
function initPicIo(){
  const ex=document.getElementById("picExportBtn"); if(ex) ex.addEventListener("click", picExport);
  const im=document.getElementById("picImportBtn"), fi=document.getElementById("picImportFile");
  if(im && fi){
    im.addEventListener("click", ()=> fi.click());
    fi.addEventListener("change", async ()=>{ const f=fi.files && fi.files[0]; fi.value=""; if(f) await picImportFile(f); });
  }
}
function savePicRoleDT(type,key){
  const e=PICDT[type][key]; if(!e) return;
  const roleKey=ROLE_KEY[currentRole];
  const arr=(e[roleKey]||[]).map(s=>(s||"").trim());
  e[roleKey]=arr; e.updated=nowStamp();
  if(e.draft) return;   // a split needs its Inch first; it is saved when the Inch is entered
    queueOp("PUT","/api/pic-dt",{ type, device:e.device, tool:e.tool, inch:e.inch||"", role:currentRole, pics: arr.filter(Boolean) });
}
function savePicRole(type,sfx){
  const e=PIC[type][sfx]; if(!e) return;
  const roleKey=ROLE_KEY[currentRole];
  const arr=(e[roleKey]||[]).map(s=>(s||"").trim());
  e[roleKey]=arr; e.updated=nowStamp();
  queueOp("PUT","/api/pic",{ type, buyer_suffix:sfx, role:currentRole, pics: arr.filter(Boolean) });
}
function nowStamp(){ const d=new Date(),p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; }
function rgnDistinct(col){ const s=new Set(); Object.keys(REGIONMAP).forEach(sfx=>{ if(col==="suffix") s.add(sfx); else s.add(REGIONMAP[sfx]||"(none)"); }); return [...s].sort(); }
function rgnRowPasses(sfx){
  if(rgnFilters.suffix.size && !rgnFilters.suffix.has(sfx)) return false;
  if(rgnFilters.region.size){ const rv=REGIONMAP[sfx]||"(none)"; if(!rgnFilters.region.has(rv)) return false; }
  return true;
}
function refreshRgnIcons(){ document.querySelectorAll('#rgnHeadRow .pm-th-ic').forEach(ic=>{ const c=ic.getAttribute("data-rfic"); ic.classList.toggle("active", rgnFilters[c] && rgnFilters[c].size>0); }); }
function renderRegionTable(){
  const tbody=document.getElementById("rgnBody"); tbody.innerHTML="";
  const keys=Object.keys(REGIONMAP).sort().filter(rgnRowPasses);
  refreshRgnIcons();
  if(!keys.length){ tbody.innerHTML=`<tr><td colspan="3" style="text-align:center;color:#5f656d;padding:20px;">No mappings match.</td></tr>`; return; }
  keys.forEach(sfx=>{ const tr=document.createElement("tr"); tr.innerHTML=`<td><span class="suffix-chip2">${sfx}</span></td><td><input class="pm-input rgn" data-sfx="${sfx}" value="${(REGIONMAP[sfx]||"").replace(/"/g,"&quot;")}" placeholder="Region"/></td><td><button class="btn-del" data-del="${sfx}">Delete</button></td>`; tbody.appendChild(tr); });
  tbody.querySelectorAll(".pm-input.rgn").forEach(inp=>{ const c=()=>saveRegion(inp.getAttribute("data-sfx"),inp.value); inp.addEventListener("change",c); inp.addEventListener("blur",c); });
  tbody.querySelectorAll(".btn-del").forEach(btn=> btn.addEventListener("click",()=>{ const sfx=btn.getAttribute("data-del"); delete REGIONMAP[sfx]; queueOp("DELETE",`/api/region/${sfx}`,null); renderRegionTable(); }));
}
function saveRegion(sfx,value){
  const t=(value||"").trim();
  if((REGIONMAP[sfx]||"") === t) return;           // nothing changed
  REGIONMAP[sfx]=t;
  ["compose","crosscheck"].forEach(type=>{ if(PIC[type][sfx]) PIC[type][sfx].region=t; });
  queueOp("PUT","/api/region",{ buyer_suffix:sfx, region:t });
}
let roleMgrEditing = null;   // role name currently being renamed inline, or null
async function loadPicRoles(){
  if(DB_ON){ const res=await api("GET","/api/pic-master/roles"); PIC_ROLES=(res&&res.rows&&res.rows.length)?res.rows:PIC_ROLES; }
  else PIC_ROLES=[{name:"LABEL",permanent:true},{name:"MANUAL",permanent:true},{name:"BOX",permanent:true},{name:"PACKING",permanent:true}];
}
// Every known role, plus the row's CURRENT value even if it's since been
// removed upstream -- same "never silently drop what's already there" rule
// used for inactive PIC names elsewhere in this popup.
function picRoleOptionsHtml(current){
  const names = PIC_ROLES.map(r=>r.name);
  const opts = names.includes(current) ? names : [...names, current].filter(Boolean);
  return opts.map(t=>`<option ${current===t?"selected":""}>${esc(t)}</option>`).join("");
}
function openRoleMgr(){
  const ov=document.getElementById("roleMgrOverlay"); if(!ov) return;
  roleMgrEditing=null;
  const inp=document.getElementById("roleMgrNewInput"); if(inp) inp.value="";
  ov.hidden=false;
  renderRoleMgrList();
}
function closeRoleMgr(){ const ov=document.getElementById("roleMgrOverlay"); if(ov) ov.hidden=true; roleMgrEditing=null; }
function renderRoleMgrList(){
  const box=document.getElementById("roleMgrList"); if(!box) return;
  if(!PIC_ROLES.length){ box.innerHTML=`<div class="role-mgr-empty">No roles found.</div>`; return; }
  box.innerHTML = PIC_ROLES.map(r=>{
    if(roleMgrEditing===r.name){
      return `<div class="role-mgr-row">`+
        `<input type="text" class="role-mgr-rename-input" id="roleMgrRenameInput" value="${esc(r.name)}" maxlength="40"/>`+
        `<span class="role-mgr-actions">`+
          `<button class="ss-pill-ok" data-rolerenameok="${esc(r.name)}" type="button" title="Save">&#10003;</button>`+
          `<button class="ss-pill-x" data-rolerenamecancel="1" type="button" title="Cancel">&times;</button>`+
        `</span></div>`;
    }
    if(r.permanent){
      return `<div class="role-mgr-row"><span class="role-mgr-name">${esc(r.name)}</span><span class="role-mgr-perm">Permanent</span></div>`;
    }
    return `<div class="role-mgr-row"><span class="role-mgr-name">${esc(r.name)}</span>`+
      `<span class="role-mgr-actions">`+
        `<button class="btn-icon btn-edit" data-rolerename="${esc(r.name)}" title="Rename">${EDIT_SVG}</button>`+
        `<button class="btn-icon btn-x" data-roledelete="${esc(r.name)}" title="Delete">&times;</button>`+
      `</span></div>`;
  }).join("");
  box.querySelectorAll("[data-rolerename]").forEach(btn=> btn.addEventListener("click",()=>{ roleMgrEditing=btn.getAttribute("data-rolerename"); renderRoleMgrList(); const i=document.getElementById("roleMgrRenameInput"); if(i){ i.focus(); i.select(); } }));
  box.querySelectorAll("[data-rolerenameok]").forEach(btn=> btn.addEventListener("click",()=> confirmRenameRole(btn.getAttribute("data-rolerenameok"))));
  box.querySelectorAll("[data-rolerenamecancel]").forEach(btn=> btn.addEventListener("click",()=>{ roleMgrEditing=null; renderRoleMgrList(); }));
  box.querySelectorAll("[data-roledelete]").forEach(btn=> btn.addEventListener("click",()=> deleteRole(btn.getAttribute("data-roledelete"))));
  const renameInp=document.getElementById("roleMgrRenameInput");
  if(renameInp) renameInp.addEventListener("keydown",(e)=>{
    if(e.key==="Enter"){ e.preventDefault(); confirmRenameRole(roleMgrEditing); }
    else if(e.key==="Escape"){ roleMgrEditing=null; renderRoleMgrList(); }
  });
}
async function confirmRenameRole(oldName){
  const inp=document.getElementById("roleMgrRenameInput");
  const newName=((inp&&inp.value)||"").trim().toUpperCase();
  if(!newName){ showToast("Please enter a name.", false); return; }
  if(!DB_ON){ showToast("Renaming a role needs the database connected.", false); return; }
  const res=await api("PUT",`/api/pic-master/roles/${encodeURIComponent(oldName)}`,{ name:newName });
  if(!res||!res.ok){ showToast(res&&res.error?res.error:"Failed to rename role.", false); return; }
  roleMgrEditing=null;
  await loadPicRoles();
  ALL_ROSTER.forEach(p=>{ if(p.team===oldName) p.team=newName; });
  renderRoleMgrList(); renderRosterTable();
  showToast(`Renamed ${oldName} to ${newName}.`, true);
}
async function deleteRole(name){
  if(!confirm(`Delete role "${name}"? This cannot be undone.`)) return;
  if(!DB_ON){ showToast("Deleting a role needs the database connected.", false); return; }
  const res=await api("DELETE",`/api/pic-master/roles/${encodeURIComponent(name)}`);
  if(!res||!res.ok){ showToast(res&&res.error?res.error:"Failed to delete role.", false); return; }
  await loadPicRoles();
  renderRoleMgrList(); renderRosterTable();
  showToast(`Deleted role ${name}.`, true);
}
async function confirmAddRoleModal(){
  if(!isAdminUser()){ showToast("Only an admin can add a role.", false); return; }
  const inp=document.getElementById("roleMgrNewInput");
  const raw=((inp&&inp.value)||"").trim();
  if(!raw) return;
  const name=raw.toUpperCase();
  if(PIC_ROLES.some(r=>r.name===name)){ showToast(`${name} already exists.`, false); return; }
  if(!DB_ON){ showToast("Adding a role needs the database connected.", false); return; }
  const res=await api("POST","/api/pic-master/roles",{ name, added_by:currentUserSso() });
  if(!res||!res.ok){ showToast(res&&res.error?res.error:"Failed to add role.", false); return; }
  await loadPicRoles();
  if(inp) inp.value="";
  renderRoleMgrList(); renderRosterTable();
  showToast(`Added role ${name}.`, true);
}

function rosDistinct(col){ const s=new Set(); ALL_ROSTER.forEach(p=>{ if(col==="team") s.add(p.team||"(none)"); else if(col==="name") s.add(p.name||"(blank)"); else if(col==="sso") s.add(p.sso||"(blank)"); else if(col==="active") s.add(p.active!==false?"Active":"Inactive"); }); return [...s].sort(); }
function rosRowPasses(p){
  if(rosFilters.team.size && !rosFilters.team.has(p.team||"(none)")) return false;
  if(rosFilters.name.size && !rosFilters.name.has(p.name||"(blank)")) return false;
  if(rosFilters.sso.size && !rosFilters.sso.has(p.sso||"(blank)")) return false;
  if(rosFilters.active.size){ const a=p.active!==false?"Active":"Inactive"; if(!rosFilters.active.has(a)) return false; }
  return true;
}
function refreshRosIcons(){ document.querySelectorAll('#rosHeadRow .pm-th-ic').forEach(ic=>{ const c=ic.getAttribute("data-rosfic"); ic.classList.toggle("active", rosFilters[c] && rosFilters[c].size>0); }); }
function renderRosterTable(){
  const tbody=document.getElementById("rosBody"); tbody.innerHTML="";
  refreshRosIcons();
  const list=ALL_ROSTER.slice().filter(rosRowPasses).sort((a,b)=> a.team.localeCompare(b.team)||a.name.localeCompare(b.name));
  if(!list.length){ tbody.innerHTML=`<tr><td colspan="6" style="text-align:center;color:#5f656d;padding:20px;">No PIC match.</td></tr>`; return; }
  list.forEach(p=>{ const tr=document.createElement("tr"); tr.setAttribute("data-id", p.id==null?"":p.id); tr.innerHTML=`<td><select class="pm-select ros-team">${picRoleOptionsHtml(p.team)}</select></td><td><input class="pm-input ros-name" value="${(p.name||"").replace(/"/g,"&quot;")}" placeholder="Name"/></td><td><input class="pm-input ros-sso" value="${(p.sso||"").replace(/"/g,"&quot;")}" placeholder="username"/></td><td style="text-align:center;"><input type="checkbox" class="pm-check ros-active" ${p.active!==false?"checked":""}/></td><td style="text-align:center;"><input type="checkbox" class="pm-check ros-admin" ${p.is_admin?"checked":""} ${isAdminUser()?"":"disabled title=\"Only an admin can change this\""}/></td><td><button class="btn-del" data-delid="${p.id==null?"":p.id}">Delete</button></td>`; tbody.appendChild(tr); });
  tbody.querySelectorAll("tr").forEach(tr=>{ const commit=()=> saveRoster(tr); tr.querySelectorAll(".ros-team,.ros-name,.ros-sso,.ros-active,.ros-admin").forEach(el=>{ el.addEventListener("change",commit); if(el.tagName==="INPUT"&&el.type==="text") el.addEventListener("blur",commit); }); const del=tr.querySelector(".btn-del"); del.addEventListener("click",()=>{ const id=del.getAttribute("data-delid"); if(id) queueOp("DELETE",`/api/pic-master/${id}`,null); if(id){ ALL_ROSTER=ALL_ROSTER.filter(x=>String(x.id)!==String(id)); } else tr.remove(); renderRosterTable(); refreshRosterLists(); }); });
}
function saveRoster(tr){
  const idAttr=tr.getAttribute("data-id");
  const team=tr.querySelector(".ros-team").value;
  const name=tr.querySelector(".ros-name").value.trim();
  const sso=tr.querySelector(".ros-sso").value.trim().toLowerCase();
  const active=tr.querySelector(".ros-active").checked;
  const is_admin=tr.querySelector(".ros-admin").checked;
  if(!name) return;
  // A row not yet saved carries a client-side placeholder id (Date.now()),
  // which is far larger than Postgres' integer id column can hold. Only a
  // real, server-issued id may ever be sent back as "id".
  const isRealId = idAttr && Number(idAttr) <= 2147483647;
  const payload={ id: isRealId ? idAttr : undefined, team, name, sso, active, is_admin };
  if(isRealId){
    const r=ALL_ROSTER.find(x=>String(x.id)===String(idAttr)); if(r) Object.assign(r,{team,name,sso,active,is_admin});
  } else {
    const tmpId = idAttr || Date.now();
    tr.setAttribute("data-id", tmpId);
    const r=ALL_ROSTER.find(x=>String(x.id)===String(tmpId));
    if(r) Object.assign(r,{team,name,sso,active,is_admin});
    else ALL_ROSTER.push({ id:tmpId, team, name, sso, active, is_admin });
  }
  refreshRosterLists(); queueOp("PUT","/api/pic-master",payload);
}
function refreshRosterLists(){ ROLES.forEach(role=>{ ROSTER[role]=ALL_ROSTER.filter(p=>p.team===role&&p.active).map(p=>p.name); }); }
function psufDistinct(col){ const s=new Set(); PROD_SUFFIX.forEach(r=>{ if(col==="suffix_code") s.add(r.suffix_code); else s.add(r.production||"(blank)"); }); return [...s].sort(); }
function pcomboDistinct(col){ const s=new Set(); PROD_COMBO.forEach(r=>{ if(col==="combo") s.add(r.combo); else s.add(r.production_site||"(blank)"); }); return [...s].sort(); }
function psufRowPasses(r){ if(psufFilters.suffix_code.size && !psufFilters.suffix_code.has(r.suffix_code)) return false; if(psufFilters.production.size && !psufFilters.production.has(r.production||"(blank)")) return false; return true; }
function pcomboRowPasses(r){ if(pcomboFilters.combo.size && !pcomboFilters.combo.has(r.combo)) return false; if(pcomboFilters.production_site.size && !pcomboFilters.production_site.has(r.production_site||"(blank)")) return false; return true; }
function refreshProdIcons(){
  document.querySelectorAll('#prodSuffixHead .pm-th-ic').forEach(ic=>{ const c=ic.getAttribute("data-psfic"); ic.classList.toggle("active", psufFilters[c] && psufFilters[c].size>0); });
  document.querySelectorAll('#prodComboHead .pm-th-ic').forEach(ic=>{ const c=ic.getAttribute("data-pcfic"); ic.classList.toggle("active", pcomboFilters[c] && pcomboFilters[c].size>0); });
}
async function renderProdTables(){
  if(DB_ON && !pendingOps.length){ const s=await api("GET","/api/production/suffix"); PROD_SUFFIX=(s&&s.rows)?s.rows:PROD_SUFFIX; const c=await api("GET","/api/production/combo"); PROD_COMBO=(c&&c.rows)?c.rows:PROD_COMBO; }
  refreshProdIcons();
  const st=document.getElementById("prodSuffixBody"); st.innerHTML="";
  const sufRows=PROD_SUFFIX.slice().filter(psufRowPasses).sort((a,b)=>a.suffix_code.localeCompare(b.suffix_code));
  if(!sufRows.length){ st.innerHTML=`<tr><td colspan="3" style="text-align:center;color:#5f656d;padding:16px;">No entries.</td></tr>`; }
  else sufRows.forEach(r=>{ const tr=document.createElement("tr"); tr.innerHTML=`<td><span class="suffix-chip2">${r.suffix_code}</span></td><td><input class="pm-input ps-in" data-code="${r.suffix_code}" value="${(r.production||"").replace(/"/g,"&quot;")}" placeholder="Production"/></td><td><button class="btn-del" data-delsuf="${r.suffix_code}">&times;</button></td>`; st.appendChild(tr); });
  st.querySelectorAll(".ps-in").forEach(inp=>{ const c=()=> saveProdSuffix(inp.getAttribute("data-code"), inp.value); inp.addEventListener("change",c); inp.addEventListener("blur",c); });
  st.querySelectorAll(".btn-del").forEach(btn=> btn.addEventListener("click",()=>{ const code=btn.getAttribute("data-delsuf"); PROD_SUFFIX=PROD_SUFFIX.filter(x=>x.suffix_code!==code); queueOp("DELETE",`/api/production/suffix/${encodeURIComponent(code)}`,null); renderProdTables(); }));
  const ct=document.getElementById("prodComboBody"); ct.innerHTML="";
  const comboRows=PROD_COMBO.slice().filter(pcomboRowPasses).sort((a,b)=>a.combo.localeCompare(b.combo));
  if(!comboRows.length){ ct.innerHTML=`<tr><td colspan="3" style="text-align:center;color:#5f656d;padding:16px;">No entries.</td></tr>`; }
  else comboRows.forEach(r=>{ const tr=document.createElement("tr"); tr.innerHTML=`<td><span class="suffix-chip2">${r.combo}</span></td><td><input class="pm-input pc-in" data-combo="${r.combo}" value="${(r.production_site||"").replace(/"/g,"&quot;")}" placeholder="Production Site"/></td><td><button class="btn-del" data-delcombo="${r.combo}">&times;</button></td>`; ct.appendChild(tr); });
  ct.querySelectorAll(".pc-in").forEach(inp=>{ const c=()=> saveProdCombo(inp.getAttribute("data-combo"), inp.value); inp.addEventListener("change",c); inp.addEventListener("blur",c); });
  ct.querySelectorAll(".btn-del").forEach(btn=> btn.addEventListener("click",()=>{ const combo=btn.getAttribute("data-delcombo"); PROD_COMBO=PROD_COMBO.filter(x=>x.combo!==combo); queueOp("DELETE",`/api/production/combo/${encodeURIComponent(combo)}`,null); renderProdTables(); }));
}
function saveProdSuffix(code,val){ const v=(val||"").trim(); const r=PROD_SUFFIX.find(x=>x.suffix_code===code); if(r) r.production=v; queueOp("PUT","/api/production/suffix",{ suffix_code:code, production:v }); }
function saveProdCombo(combo,val){ const v=(val||"").trim(); const r=PROD_COMBO.find(x=>x.combo===combo); if(r) r.production_site=v; queueOp("PUT","/api/production/combo",{ combo, production_site:v }); }
// ===========================================================================
// Other Suffix Settings (global). Same table/filter pattern as Region
// Mapping, but keyed on a suffix POSITION pill (starts with just "5").
// Shown informational-only on Box/Packing; not used in any OK/NG rule.
// ===========================================================================
async function loadSuffixPositions(){
  if(DB_ON){ const res=await api("GET","/api/suffix-setting/positions"); SUFFIX_POSITIONS=(res&&res.rows&&res.rows.length)?res.rows:[{position:"5",label:"Suffix 5"}]; }
  else SUFFIX_POSITIONS=[{position:"5",label:"Suffix 5"}];
  if(!SUFFIX_POSITIONS.some(p=>p.position===currentSuffixPos)) currentSuffixPos = SUFFIX_POSITIONS[0] ? SUFFIX_POSITIONS[0].position : "5";
}
async function loadSuffixMap(pos){
  if(DB_ON){ const res=await api("GET",`/api/suffix-setting/${encodeURIComponent(pos)}`); SUFFIX_MAP[pos]={}; if(res&&res.rows) res.rows.forEach(r=>{ SUFFIX_MAP[pos][r.code]={ value:r.value||"", remark:r.remark||"", updated_at:r.updated_at||"\u2013" }; }); }
  else SUFFIX_MAP[pos]=SUFFIX_MAP[pos]||{};
}
function renderSuffixPills(){
  const box=document.getElementById("ssPills"); if(!box) return;
  const hint=document.getElementById("ssPosHint"); if(hint) hint.hidden = !ssAddingPosition;
  let html = SUFFIX_POSITIONS.map(p=>`<button class="ss-pill ${p.position===currentSuffixPos?"active":""}" data-sspos="${esc(p.position)}">${esc(p.label)}</button>`).join("");
  if(ssAddingPosition){
    html += `<span class="ss-pill-input"><input type="text" id="ssNewPosInput" maxlength="10" placeholder="4"/>`+
      `<button class="ss-pill-ok" id="ssPosOk" type="button" title="Add">&#10003;</button>`+
      `<button class="ss-pill-x" id="ssPosCancel" type="button" title="Cancel">&times;</button></span>`;
  } else {
    html += `<button class="pic-io-btn admin-only" id="ssAddPosBtn" type="button" title="Add a new suffix position (e.g. Suffix 4 or 6)">+ Add suffix position</button>`;
  }
  box.innerHTML = html;
  box.querySelectorAll("[data-sspos]").forEach(btn=> btn.addEventListener("click", async ()=>{ currentSuffixPos=btn.getAttribute("data-sspos"); await loadSuffixMap(currentSuffixPos); renderSuffixPills(); renderSuffixSetTable(); }));
  const addBtn=document.getElementById("ssAddPosBtn");
  if(addBtn) addBtn.addEventListener("click", ()=>{ ssAddingPosition=true; renderSuffixPills(); const inp=document.getElementById("ssNewPosInput"); if(inp) inp.focus(); });
  const okBtn=document.getElementById("ssPosOk"); if(okBtn) okBtn.addEventListener("click", confirmAddSuffixPosition);
  const cancelBtn=document.getElementById("ssPosCancel"); if(cancelBtn) cancelBtn.addEventListener("click", ()=>{ ssAddingPosition=false; renderSuffixPills(); });
  const posInput=document.getElementById("ssNewPosInput");
  if(posInput) posInput.addEventListener("keydown",(e)=>{
    if(e.key==="Enter"){ e.preventDefault(); confirmAddSuffixPosition(); }
    else if(e.key==="Escape"){ ssAddingPosition=false; renderSuffixPills(); }
  });
}
async function confirmAddSuffixPosition(){
  if(!isAdminUser()){ showToast("Only an admin can add a position.", false); return; }
  const inp=document.getElementById("ssNewPosInput");
  const position=(inp&&inp.value||"").trim();
  if(!position) return;
  if(SUFFIX_POSITIONS.some(p=>p.position===position)){ showToast(`Suffix ${position} already exists.`, false); return; }
  if(!DB_ON){ showToast("Adding a position needs the database connected.", false); return; }
  const label=`Suffix ${position}`;
  const res=await api("POST","/api/suffix-setting/positions",{ position, label });
  if(!res||!res.ok){ showToast(res&&res.error?res.error:"Failed to add suffix position.", false); return; }
  ssAddingPosition=false;
  await loadSuffixPositions(); currentSuffixPos=position; await loadSuffixMap(position);
  renderSuffixPills(); renderSuffixSetTable();
  showToast(`Added ${label}.`, true);
}
function ssDistinct(col){
  const map=SUFFIX_MAP[currentSuffixPos]||{}; const s=new Set();
  Object.keys(map).forEach(code=>{ if(col==="code") s.add(code); else s.add(map[code].value&&map[code].value.trim()?map[code].value:"Common"); });
  return [...s].sort();
}
function ssRowPasses(code){
  const f=ssF(currentSuffixPos); const map=SUFFIX_MAP[currentSuffixPos]||{}; const e=map[code];
  if(f.code.size && !f.code.has(code)) return false;
  if(f.value.size){ const v=(e&&e.value&&e.value.trim())?e.value:"Common"; if(!f.value.has(v)) return false; }
  return true;
}
function renderSuffixSetHeader(){
  const head=document.getElementById("ssHeadRow"); if(!head) return;
  const f=ssF(currentSuffixPos);
  const ic=(col)=>`<span class="pm-th-ic ${f[col].size?"active":""}" data-ssfic="${col}"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg></span>`;
  head.innerHTML = `<th style="width:110px;"><span class="pm-th-in">Code ${ic("code")}</span></th>`+
    `<th><span class="pm-th-in">Value ${ic("value")}</span></th>`+
    `<th>Remark</th><th style="width:150px;">Last Updated</th><th style="width:70px;">Actions</th>`;
  head.querySelectorAll(".pm-th-ic").forEach(el=> el.addEventListener("click",(e)=>{ e.stopPropagation(); const col=el.getAttribute("data-ssfic"); openChecklistFilter(el, col, ssDistinct(col), ssF(currentSuffixPos)[col], (s)=>{ ssF(currentSuffixPos)[col]=s; renderSuffixSetTable(); }); }));
}
function renderSuffixSetTable(){
  renderSuffixSetHeader();
  const tbody=document.getElementById("ssBody"); if(!tbody) return; tbody.innerHTML="";
  const map=SUFFIX_MAP[currentSuffixPos]||{};
  const codes=Object.keys(map).sort().filter(ssRowPasses);
  if(ssAddingNew){
    const tr=document.createElement("tr"); tr.className="ss-new-row";
    tr.innerHTML=`<td><input type="text" id="ssNewCode" maxlength="4" placeholder="e.g. L" style="text-transform:uppercase;"/></td>`+
      `<td><input type="text" id="ssNewValue" placeholder="e.g. ISTA"/></td>`+
      `<td><input type="text" id="ssNewRemark" placeholder="(optional)"/></td>`+
      `<td class="pic-updated">&ndash;</td>`+
      `<td><button class="ss-row-ok" id="ssNewOk" type="button" title="Save">&#10003;</button><button class="ss-row-x" id="ssNewCancel" type="button" title="Cancel">&times;</button></td>`;
    tbody.appendChild(tr);
  }
  if(!codes.length && !ssAddingNew){ tbody.innerHTML=`<tr><td colspan="5" style="text-align:center;color:#5f656d;padding:20px;">No codes yet. Click + Add Code above.</td></tr>`; return; }
  codes.forEach(code=>{
    const e=map[code];
    const tr=document.createElement("tr");
    tr.innerHTML=`<td><span class="suffix-chip2">${esc(code)}</span></td>`+
      `<td><input class="pm-input ss-val" data-code="${esc(code)}" value="${(e.value||"").replace(/"/g,"&quot;")}" placeholder="e.g. ISTA"/></td>`+
      `<td><input class="pm-input ss-remark" data-code="${esc(code)}" value="${(e.remark||"").replace(/"/g,"&quot;")}" placeholder="(optional)"/></td>`+
      `<td class="pic-updated">${e.updated_at||"\u2013"}</td>`+
      `<td><button class="btn-del" data-ssdel="${esc(code)}">Delete</button></td>`;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll(".ss-val").forEach(inp=>{ const c=()=>saveSuffixCode(inp.getAttribute("data-code"), inp.value, null); inp.addEventListener("change",c); inp.addEventListener("blur",c); });
  tbody.querySelectorAll(".ss-remark").forEach(inp=>{ const c=()=>saveSuffixCode(inp.getAttribute("data-code"), null, inp.value); inp.addEventListener("change",c); inp.addEventListener("blur",c); });
  tbody.querySelectorAll("[data-ssdel]").forEach(btn=> btn.addEventListener("click",()=>{ const code=btn.getAttribute("data-ssdel"); delete SUFFIX_MAP[currentSuffixPos][code]; queueOp("DELETE",`/api/suffix-setting/${encodeURIComponent(currentSuffixPos)}/${encodeURIComponent(code)}`,null); renderSuffixSetTable(); }));
  const newCodeInp=document.getElementById("ssNewCode");
  if(newCodeInp){
    newCodeInp.focus();
    const commitOnEnter=(e)=>{ if(e.key==="Enter"){ e.preventDefault(); confirmAddSuffixCode(); } else if(e.key==="Escape"){ ssAddingNew=false; renderSuffixSetTable(); } };
    [newCodeInp, document.getElementById("ssNewValue"), document.getElementById("ssNewRemark")].forEach(el=>{ if(el) el.addEventListener("keydown", commitOnEnter); });
  }
  const okBtn=document.getElementById("ssNewOk"); if(okBtn) okBtn.addEventListener("click", confirmAddSuffixCode);
  const cancelBtn=document.getElementById("ssNewCancel"); if(cancelBtn) cancelBtn.addEventListener("click", ()=>{ ssAddingNew=false; renderSuffixSetTable(); });
}
function saveSuffixCode(code, value, remark){
  const map=SUFFIX_MAP[currentSuffixPos]||(SUFFIX_MAP[currentSuffixPos]={});
  const e=map[code]||(map[code]={value:"",remark:"",updated_at:"\u2013"});
  if(value!=null) e.value=(value||"").trim();
  if(remark!=null) e.remark=(remark||"").trim();
  e.updated_at=nowStamp();
  queueOp("PUT",`/api/suffix-setting/${encodeURIComponent(currentSuffixPos)}`,{ code, value:e.value, remark:e.remark });
}
function confirmAddSuffixCode(){
  const codeInp=document.getElementById("ssNewCode"), valInp=document.getElementById("ssNewValue"), remInp=document.getElementById("ssNewRemark");
  const code=(codeInp&&codeInp.value||"").trim().toUpperCase();
  if(!code){ showToast("Please enter a code.", false); if(codeInp) codeInp.focus(); return; }
  const map=SUFFIX_MAP[currentSuffixPos]||(SUFFIX_MAP[currentSuffixPos]={});
  if(map[code]){ showToast(`${code} already exists for this position. Edit it in the table instead.`, false); return; }
  const value=(valInp&&valInp.value||"").trim(), remark=(remInp&&remInp.value||"").trim();
  map[code]={ value, remark, updated_at:nowStamp() };
  queueOp("PUT",`/api/suffix-setting/${encodeURIComponent(currentSuffixPos)}`,{ code, value, remark });
  ssAddingNew=false;
  renderSuffixSetTable();
}
function ssAddCode(){
  if(!isAdminUser()){ showToast("Only an admin can add a code.", false); return; }
  if(ssAddingNew) return;              // a row is already open
  ssAddingNew=true;
  renderSuffixSetTable();
}
// ===========================================================================
// Shared Excel helpers for Region Mapping / PIC List / Production / Other
// Suffix Settings. (Compose/Crosscheck PIC export/import already has its own
// code above and is left untouched.)
// ===========================================================================
async function xlsxDownload(url, body, fallbackName){
  if(!DB_ON){ showToast("Export needs the database connected.", false); return false; }
  try{
    const r=await fetch(API_BASE+url,{ method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(body) });
    if(!r.ok){ showToast("Export failed.", false); return false; }
    const blob=await r.blob(); const outUrl=URL.createObjectURL(blob); const a=document.createElement("a");
    a.href=outUrl; a.download=fallbackName; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(outUrl);
    return true;
  }catch(e){ showToast("Export error: "+e.message, false); return false; }
}
async function xlsxUpload(url, file){
  const fd=new FormData(); fd.append("file", file);
  try{
    const r=await fetch(API_BASE+url, { method:"POST", body:fd });
    const data=await r.json().catch(()=>({}));
    if(!r.ok || !data.ok) return { ok:false, error:(data&&data.error)||"Failed to read this file." };
    return data;
  }catch(e){ return { ok:false, error:"Upload error: "+e.message }; }
}
function wireIoBtn(exportId, importId, fileId, exportFn, importFn){
  const ex=document.getElementById(exportId); if(ex) ex.addEventListener("click", exportFn);
  const im=document.getElementById(importId), fi=document.getElementById(fileId);
  if(im && fi){
    im.addEventListener("click", ()=> fi.click());
    fi.addEventListener("change", async ()=>{ const f=fi.files && fi.files[0]; fi.value=""; if(f) await importFn(f); });
  }
}
// ---- Region Mapping ----
function rgnExportRows(){ return Object.keys(REGIONMAP).sort().filter(rgnRowPasses).map(sfx=>({ buyer_suffix:sfx, region:REGIONMAP[sfx]||"" })); }
async function rgnExport(){
  const rows=rgnExportRows();
  if(!rows.length){ showToast("Nothing to export (no rows match the current filters).", false); return; }
  const ok=await xlsxDownload("api/region/export", { rows }, `PRISM_RegionMapping_${ymd(new Date())}.xlsx`);
  if(ok) showToast(`Exported ${rows.length} row(s).`, true);
}
async function rgnImportFile(file){
  if(!hasPerm("pic")){ showToast("You do not have permission to import Region Mapping.", false); return; }
  if(!file) return; if(!/\.xlsx$/i.test(file.name)){ showToast("Please choose a .xlsx file.", false); return; }
  if(!DB_ON){ showToast("Import needs the database connected.", false); return; }
  const data=await xlsxUpload("api/region/import-parse", file);
  if(!data.ok){ showToast(data.error||"Failed to read this file.", false); return; }
  if(!data.detected && !confirm(`The sheet "${data.sheetName||""}" is not a PRISM export name (expected "Region Mapping").\n\nImport it anyway?`)) return;
  let changed=0, created=0;
  (data.rows||[]).forEach(row=>{
    const sfx=String(row.buyer_suffix||"").trim().toUpperCase(); if(!sfx) return;
    const val=String(row.region||"").trim();
    if(!(sfx in REGIONMAP)) created++;
    if((REGIONMAP[sfx]||"") !== val) changed++;
    REGIONMAP[sfx]=val;
    ["compose","crosscheck"].forEach(type=>{ if(PIC[type][sfx]) PIC[type][sfx].region=val; });
    queueOp("PUT","/api/region",{ buyer_suffix:sfx, region:val });
  });
  renderRegionTable();
  showToast(`Import ready: ${changed} row(s) changed${created?`, ${created} new`:""}. Click Save Changes to apply.`, true);
}
// ---- PIC List ----
function rosExportRows(){
  return ALL_ROSTER.filter(rosRowPasses).sort((a,b)=> a.team.localeCompare(b.team)||a.name.localeCompare(b.name))
    .map(p=>({ team:p.team, name:p.name, sso:p.sso||"", active:p.active!==false, is_admin:!!p.is_admin }));
}
async function rosExport(){
  const rows=rosExportRows();
  if(!rows.length){ showToast("Nothing to export (no rows match the current filters).", false); return; }
  const ok=await xlsxDownload("api/pic-master/export", { rows }, `PRISM_PICList_${ymd(new Date())}.xlsx`);
  if(ok) showToast(`Exported ${rows.length} row(s).`, true);
}
async function rosImportFile(file){
  if(!isAdminUser()){ showToast("Only an admin can import the PIC List.", false); return; }
  if(!file) return; if(!/\.xlsx$/i.test(file.name)){ showToast("Please choose a .xlsx file.", false); return; }
  if(!DB_ON){ showToast("Import needs the database connected.", false); return; }
  const data=await xlsxUpload("api/pic-master/import-parse", file);
  if(!data.ok){ showToast(data.error||"Failed to read this file.", false); return; }
  if(!data.detected && !confirm(`The sheet "${data.sheetName||""}" is not a PRISM export name (expected "PIC List").\n\nImport it anyway?`)) return;
  let changed=0, created=0, skipped=0;
  (data.rows||[]).forEach(row=>{
    const team=String(row.team||"").toUpperCase();
    const name=String(row.name||"").trim();
    if(!ROLES.includes(team) || !name){ skipped++; return; }
    const sso=String(row.sso||"").trim().toLowerCase();
    const active=row.active!==false;
    const exist=ALL_ROSTER.find(p=> p.team===team && p.name.toLowerCase()===name.toLowerCase());
    if(exist){
      if(exist.sso!==sso || exist.active!==active) changed++;
      exist.sso=sso; exist.active=active;
      queueOp("PUT","/api/pic-master",{ id:exist.id, team, name, sso, active, is_admin:!!exist.is_admin });
    } else {
      created++;
      const tmpId=Date.now()+Math.random();
      ALL_ROSTER.push({ id:tmpId, team, name, sso, active, is_admin:false });
      queueOp("PUT","/api/pic-master",{ team, name, sso, active, is_admin:false });
    }
  });
  refreshRosterLists(); renderRosterTable();
  const extra = skipped? `, ${skipped} row(s) skipped (missing team/name)` : "";
  showToast(`Import ready: ${changed+created} row(s) changed${extra}. Click Save Changes to apply.`, true);
}
// ---- Production ----
function psufExportRows(){ return PROD_SUFFIX.filter(psufRowPasses).sort((a,b)=>a.suffix_code.localeCompare(b.suffix_code)).map(r=>({ suffix_code:r.suffix_code, production:r.production||"" })); }
function pcomboExportRows(){ return PROD_COMBO.filter(pcomboRowPasses).sort((a,b)=>a.combo.localeCompare(b.combo)).map(r=>({ combo:r.combo, production_site:r.production_site||"" })); }
async function prodExport(){
  const suffixRows=psufExportRows(), comboRows=pcomboExportRows();
  if(!suffixRows.length && !comboRows.length){ showToast("Nothing to export (no rows match the current filters).", false); return; }
  const ok=await xlsxDownload("api/production/export", { suffixRows, comboRows }, `PRISM_Production_${ymd(new Date())}.xlsx`);
  if(ok) showToast(`Exported ${suffixRows.length+comboRows.length} row(s).`, true);
}
async function prodImportFile(file){
  if(!hasPerm("pic")){ showToast("You do not have permission to import Production.", false); return; }
  if(!file) return; if(!/\.xlsx$/i.test(file.name)){ showToast("Please choose a .xlsx file.", false); return; }
  if(!DB_ON){ showToast("Import needs the database connected.", false); return; }
  const data=await xlsxUpload("api/production/import-parse", file);
  if(!data.ok){ showToast(data.error||"Failed to read this file.", false); return; }
  let changed=0;
  (data.suffixRows||[]).forEach(row=>{
    const code=String(row.suffix_code||"").trim().toUpperCase(); if(!code) return;
    const val=String(row.production||"").trim();
    let r=PROD_SUFFIX.find(x=>x.suffix_code===code);
    if(!r){ r={suffix_code:code, production:""}; PROD_SUFFIX.push(r); }
    if(r.production!==val) changed++;
    r.production=val;
    queueOp("PUT","/api/production/suffix",{ suffix_code:code, production:val });
  });
  (data.comboRows||[]).forEach(row=>{
    const combo=String(row.combo||"").trim().toUpperCase(); if(!combo) return;
    const val=String(row.production_site||"").trim();
    let r=PROD_COMBO.find(x=>x.combo===combo);
    if(!r){ r={combo, production_site:""}; PROD_COMBO.push(r); }
    if(r.production_site!==val) changed++;
    r.production_site=val;
    queueOp("PUT","/api/production/combo",{ combo, production_site:val });
  });
  renderProdTables();
  showToast(`Import ready: ${changed} row(s) changed. Click Save Changes to apply.`, true);
}
// ---- Other Suffix Settings ----
function ssExportRows(){ const map=SUFFIX_MAP[currentSuffixPos]||{}; return Object.keys(map).sort().filter(ssRowPasses).map(code=>({ code, value:map[code].value||"", remark:map[code].remark||"" })); }
async function ssExport(){
  const rows=ssExportRows();
  if(!rows.length){ showToast("Nothing to export (no rows match the current filters).", false); return; }
  const pos=SUFFIX_POSITIONS.find(p=>p.position===currentSuffixPos); const label=pos?pos.label:("Suffix "+currentSuffixPos);
  const ok=await xlsxDownload("api/suffix-setting/export", { position:currentSuffixPos, rows }, `PRISM_${label.replace(/\s+/g,"")}_${ymd(new Date())}.xlsx`);
  if(ok) showToast(`Exported ${rows.length} row(s).`, true);
}
async function ssImportFile(file){
  if(!isAdminUser()){ showToast("Only an admin can import Suffix Settings.", false); return; }
  if(!file) return; if(!/\.xlsx$/i.test(file.name)){ showToast("Please choose a .xlsx file.", false); return; }
  if(!DB_ON){ showToast("Import needs the database connected.", false); return; }
  const data=await xlsxUpload("api/suffix-setting/import-parse", file);
  if(!data.ok){ showToast(data.error||"Failed to read this file.", false); return; }
  const pos=SUFFIX_POSITIONS.find(p=>p.position===currentSuffixPos); const here=pos?pos.label:("Suffix "+currentSuffixPos);
  if(data.detected){
    if(data.detected!==currentSuffixPos){
      const detPos=SUFFIX_POSITIONS.find(p=>p.position===data.detected);
      showToast(`This file is for ${detPos?detPos.label:("Suffix "+data.detected)}, but ${here} is selected. Select that position first, then import.`, false);
      return;
    }
  } else if(!confirm(`The sheet "${data.sheetName||""}" is not a PRISM export name (expected "${here}").\n\nImport it into ${here} anyway?`)) return;
  const map=SUFFIX_MAP[currentSuffixPos]||(SUFFIX_MAP[currentSuffixPos]={});
  let changed=0, created=0;
  (data.rows||[]).forEach(row=>{
    const code=String(row.code||"").trim().toUpperCase(); if(!code) return;
    const value=String(row.value||"").trim(); const remark=String(row.remark||"").trim();
    const isNew=!map[code]; if(isNew) created++;
    const e=map[code]||(map[code]={value:"",remark:"",updated_at:"\u2013"});
    if(e.value!==value || e.remark!==remark) changed++;
    e.value=value; e.remark=remark; e.updated_at=nowStamp();
    queueOp("PUT",`/api/suffix-setting/${encodeURIComponent(currentSuffixPos)}`,{ code, value, remark });
  });
  renderSuffixSetTable();
  showToast(`Import ready: ${changed} row(s) changed${created?`, ${created} new`:""}. Click Save Changes to apply.`, true);
}
function initSharedPicIo(){
  wireIoBtn("rgnExportBtn","rgnImportBtn","rgnImportFile", rgnExport, rgnImportFile);
  wireIoBtn("rosExportBtn","rosImportBtn","rosImportFile", rosExport, rosImportFile);
  wireIoBtn("prodExportBtn","prodImportBtn","prodImportFile", prodExport, prodImportFile);
  wireIoBtn("ssExportBtn","ssImportBtn","ssImportFile", ssExport, ssImportFile);
  const addCode=document.getElementById("ssAddCodeBtn"); if(addCode) addCode.addEventListener("click", ssAddCode);
}
// A team has active people, but none of them is an admin. A team with
// nobody active in it at all is a different problem and is not flagged
// here.
function teamsWithoutAdmin(){
  return ROLES.filter(role=>{
    const activeInTeam = ALL_ROSTER.filter(p=> p.team===role && p.active!==false);
    if(!activeInTeam.length) return false;
    return !activeInTeam.some(p=> p.is_admin);
  });
}
function refreshNotifications(){
  const list=unassignedLabel();
  const mmList=[...REGEX_FALLBACK_MODELS].sort();
  // Admin-only: a regular user has no way to act on this, so it is never
  // shown or counted for them.
  const adminGapTeams = isAdminUser() ? teamsWithoutAdmin() : [];
  const fbNew = hasPerm("feedback") ? (FB.openCount||0) : 0;
  const totalCount = list.length + mmList.length + adminGapTeams.length + fbNew;
  const badge=document.getElementById("bellCount"); badge.textContent=totalCount; badge.setAttribute("data-zero", totalCount===0?"true":"false");
  const box=document.getElementById("notifList"); box.innerHTML="";
  if(!totalCount){ box.innerHTML=`<div class="notif-empty">You're all caught up &#10003;</div>`; return; }
  if(fbNew){
    const label=document.createElement("div"); label.className="notif-section-label"; label.textContent="Feedback"; box.appendChild(label);
    const div=document.createElement("div"); div.className="notif-item";
    div.innerHTML=`<span>&#128172;</span> <b>${fbNew}</b> new feedback waiting`;
    div.addEventListener("click",()=>{ document.getElementById("notifDropdown").hidden=true; const nav=document.querySelector('.nav-item[data-view="feedback"]'); if(nav) nav.click(); });
    box.appendChild(div);
  }
  if(list.length){
    const label=document.createElement("div"); label.className="notif-section-label"; label.textContent="PIC Assignment"; box.appendChild(label);
    list.forEach(sfx=>{
      const missingCross=!PIC.crosscheck[sfx]||!((PIC.crosscheck[sfx].label||[]).some(x=>(x||"").trim()));
      const type=missingCross?"crosscheck":"compose";
      const div=document.createElement("div"); div.className="notif-item";
      div.innerHTML=`<span>&#9888;</span> Buyer <span class="sfx">${sfx}</span> needs a ${type} label PIC`;
      div.addEventListener("click",()=>{ document.getElementById("notifDropdown").hidden=true; openPic(type); });
      box.appendChild(div);
    });
  }
  if(mmList.length){
    const label=document.createElement("div"); label.className="notif-section-label"; label.textContent="Model Master"; box.appendChild(label);
    mmList.forEach(sfx=>{
      const div=document.createElement("div"); div.className="notif-item";
      div.innerHTML=`<span>&#9888;</span> <span class="sfx">${sfx}</span> not found in Model Master`;
      div.addEventListener("click",()=>{
        document.getElementById("notifDropdown").hidden=true;
        filters.suffix=sfx; const s=document.getElementById("listSearch"); if(s) s.value=sfx;
        currentPage=1; buildModelTable();
      });
      box.appendChild(div);
    });
  }
  if(adminGapTeams.length){
    const label=document.createElement("div"); label.className="notif-section-label"; label.textContent="Admin Coverage"; box.appendChild(label);
    adminGapTeams.forEach(role=>{
      const div=document.createElement("div"); div.className="notif-item";
      div.innerHTML=`<span>&#9888;</span> <span class="sfx">${role}</span> team has no admin assigned`;
      div.addEventListener("click",()=>{ document.getElementById("notifDropdown").hidden=true; openPic("roster"); });
      box.appendChild(div);
    });
  }
}
function refreshDependent(){ buildModelTable(); refreshNotifications(); }
const VIEWS=["dashboard","crosscheck","history","rule","settings","feedback","placeholder"];
const TITLES={ dashboard:"Dashboard", crosscheck:"Label", history:"Record History", rule:"Rule", settings:"Settings", feedback:"Feedback" };
function showView(v){ VIEWS.forEach(x=>{ const el=document.getElementById("view-"+x); if(el) el.hidden=(x!==v); }); document.getElementById("pageTitle").textContent=TITLES[v]||"PRISM"; }
function setTeam(t){
  document.getElementById("pageTitle").textContent = TEAM_TITLE[t] || t;
  if(t===currentTeam) return;
  if(t==="BOXPACK"){ bpPill = (String(IDENTITY.rosterTeam||"").toUpperCase()==="PACKING") ? "PACKING" : "BOX"; bpShowShared=false; }
  saveViewState();                       // keep the view being left
  currentTeam = t;
  FILTERS.compose = newModelFilters(); FILTERS.crosscheck = newModelFilters();
  useStageFilters(); resetFilterState(); // no redraw of the old list
  switchModelView();
}
function setActiveNav(el){ document.querySelectorAll(".nav-item").forEach(n=>n.classList.remove("active")); if(el) el.classList.add("active"); }
function applyKpiFilter(filter){
  activeKpiFilter=(activeKpiFilter===filter && filter!=="all")?"all":filter; currentPage=1;
  document.querySelectorAll("#view-crosscheck .kpi-card").forEach(c=>c.classList.toggle("active-filter", c.getAttribute("data-filter")===activeKpiFilter && activeKpiFilter!=="all"));
  const tag=document.getElementById("filterTag"); if(activeKpiFilter==="all") tag.hidden=true; else { tag.hidden=false; tag.textContent="Filtered: "+({ok:"OK",ng:"Judgement NG",pending:"Pending",delayed:"Delayed"}[activeKpiFilter]); }
  buildModelTable();
}
function resetFilterState(){
  filters.suffix=""; filters.buyer=new Set(); filters.pic=new Set(); filters.due={from:null,to:null}; filters.status=new Set(); filters.dash=null;
  activeKpiFilter="all"; document.querySelectorAll("#view-crosscheck .kpi-card").forEach(c=>c.classList.remove("active-filter"));
  document.getElementById("filterTag").hidden=true;
  const s=document.getElementById("listSearch"); if(s) s.value="";
  currentPage=1;
}
function clearAllFilters(){ resetFilterState(); buildModelTable(); }
let syncPoll=null; let syncStartTs=null; let syncElapsedTimer=null;
function setSyncBadge(state, text){ const b=document.getElementById("syncBadge"); if(!b) return; b.className="sync-badge "+state; const t=document.getElementById("syncBadgeText"); if(t) t.textContent=text; }
// Sync window = days BEFORE today and days AFTER today (Settings > General), counted on Request BOM Open.
  function syncDays(){
    const v=SETTINGS.values||{};
    const num=(x,d)=>{ const n=parseInt(x,10); return (Number.isFinite(n) && n>=0 && n<=365) ? n : d; };
    return { before:num(v.sync_days_before,0), after:num(v.sync_days_after,30) };
  }
  function syncWindow(before, after){
    const now=new Date();
    return { from:ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate()-before)),
             to:ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate()+after)) };
  }
  function defaultSyncRange(){ const d=syncDays(); return syncWindow(d.before, d.after); }
  // Live line under the two boxes in Settings: "Sync window today: 2026-11-02 to 2026-12-02"
  function syncWindowPreview(){
    const b=document.getElementById("setSyncBefore"), a=document.getElementById("setSyncAfter"), o=document.getElementById("setSyncPreview");
    if(!b || !a || !o) return;
    const okv=(el)=>{ const n=Number(el.value); return el.value.trim()!=="" && Number.isInteger(n) && n>=0 && n<=365; };
    if(!okv(b) || !okv(a)){ o.textContent="Enter a whole number from 0 to 365 in both boxes."; return; }
    const w=syncWindow(Number(b.value), Number(a.value));
    o.textContent="Sync window today: "+w.from+" to "+w.to;
  }
    // Crosscheck window = ERP Transfer, last N days up to today (Settings > General).
    function defaultErpRange(){
      const n=parseInt((SETTINGS.values||{}).sync_erp_days_before,10);
      return syncWindow((Number.isFinite(n) && n>=0 && n<=365) ? n : 7, 0);
    }
    function erpWindowPreview(){
      const e=document.getElementById("setErpBefore"), o=document.getElementById("setErpPreview");
      if(!e || !o) return;
      const n=Number(e.value);
      if(e.value.trim()==="" || !Number.isInteger(n) || n<0 || n>365){ o.textContent="Enter a whole number from 0 to 365."; return; }
      const w=syncWindow(n,0);
      o.textContent="Crosscheck window today: "+w.from+" to "+w.to;
    }
function openSync(){
  document.getElementById("syncOverlay").hidden=false;
  const f=document.getElementById("syncFrom"), t=document.getElementById("syncTo");
  if(f && !f.value){ f.value=defaultSyncRange().from; }
  if(t && !t.value){ t.value=defaultSyncRange().to; }
    const ef=document.getElementById("syncErpFrom"), et=document.getElementById("syncErpTo");
    if(ef && !ef.value){ ef.value=defaultErpRange().from; }
    if(et && !et.value){ et.value=defaultErpRange().to; }
    const eh=document.getElementById("syncErpHint");
    if(eh){ const kd=parseInt((SETTINGS.values||{}).sync_erp_keep_days,10); eh.textContent="Also refreshes Crosscheck models that are not recorded yet, until their ERP Transfer is "+(Number.isFinite(kd)?kd:60)+" days old (Settings)."; }
  setSyncBadge("idle","Idle");
  setSyncBusy(false);
}
function closeSync(){ document.getElementById("syncOverlay").hidden=true; if(syncPoll){ clearInterval(syncPoll); syncPoll=null; } stopElapsed(); }
function setConn(cls,text){ const d=document.getElementById("connText"); if(d) d.textContent=text; }
function startElapsed(){ syncStartTs=Date.now(); stopElapsed(); syncElapsedTimer=setInterval(()=>{ const el=document.getElementById("syncElapsed"); if(el){ const s=Math.floor((Date.now()-syncStartTs)/1000); el.textContent=`Elapsed: ${s}s`; } },1000); }
function stopElapsed(){ if(syncElapsedTimer){ clearInterval(syncElapsedTimer); syncElapsedTimer=null; } }
async function browserToken(){ try{ const r=await fetch("https://internal.example.local/api/foundation/user/login/sso?ssoRedirect=none",{ method:"POST", credentials:"include", headers:{ "Content-Type":"application/json","BusinessUnit":"HE" }, body:JSON.stringify({ omfAuthenticationVO:{ expiredHoursAfter:18 } }) }); let j={}; try{ j=await r.json(); }catch(_){} let t=r.headers.get("authorization")||j?.data?.omfAuthenticationVO?.token||j?.data?.token||j?.token||j?.accessToken||""; return String(t).replace(/^\s*Bearer\s+/i,"").trim(); }catch(e){ return ""; } }
function setSyncBusy(b){
  const locked = !hasPerm("sync_edit");
  ["syncStartBtn","syncApprovalBtn"].forEach(id=>{ const e=document.getElementById(id); if(e) e.disabled = b || locked; });
  const s=document.getElementById("syncStopBtn"); if(s) s.disabled = !b || locked;
  const n=document.getElementById("syncAdminNote");
  if(n){
    n.hidden = !locked;
    if(locked) n.innerHTML = "&#128274; Only an admin can run Sync. Please contact: <b>"+esc(adminContactText())+"</b>";
  }
}
async function startSync(modeArg){
  if(!DB_ON){ setSyncBadge("error","Error"); setConn("Cannot sync: databases not connected."); return; }
  const mode = modeArg==="approval" ? "approval" : "all";
  const fromDate=(document.getElementById("syncFrom")||{}).value||""; const toDate=(document.getElementById("syncTo")||{}).value||"";
  if(!fromDate||!toDate){ setSyncBadge("error","Error"); setConn("Please choose both 'Request BOM Open From' and 'To' dates before syncing."); return; }
  if(fromDate>toDate){ setSyncBadge("error","Error"); setConn("'From' date must be earlier than or equal to 'To' date."); return; }
  const filters_={ bomFrom:fromDate, bomTo:toDate };
    if(mode==="all"){
      const ef=(document.getElementById("syncErpFrom")||{}).value||"", et=(document.getElementById("syncErpTo")||{}).value||"";
      if(!ef||!et){ setSyncBadge("error","Error"); setConn("Please choose both 'ERP Transfer From' and 'To' dates (Crosscheck window) before syncing."); return; }
      if(ef>et){ setSyncBadge("error","Error"); setConn("'ERP Transfer From' must be earlier than or equal to 'To'."); return; }
      filters_.erpFrom=ef; filters_.erpTo=et;
    }
  setSyncBusy(true);
  async function callStart(bearer){ try{ const r=await fetch(API_BASE+"api/sync/start",{ method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ mode, filters:filters_, bearer:bearer||"" }) }); let d={}; try{ d=await r.json(); }catch(_){ d={}; } if(!d.error&&!r.ok) d.error=`HTTP ${r.status}`; return d; }catch(e){ return { ok:false, error:"Network error: "+e.message }; } }
  setSyncBadge("running","Connecting"); setConn("Connecting via your session...");
  let d=await callStart("");
  if(!d||d.ok!==true){ setConn("Getting a token from your browser session..."); const tok=await browserToken(); if(tok) d=await callStart(tok); }
  if(!d||d.ok!==true){ setSyncBadge("error","Error"); setConn((d&&d.error)?d.error:"Could not start sync. Make sure you are logged into internal.example.local in this browser."); setSyncBusy(false); return; }
  setSyncBadge("running","Running"); startElapsed();
  if(syncPoll) clearInterval(syncPoll); syncPoll=setInterval(pollSync,1000);
}
async function stopSync(){ await api("POST","/api/sync/stop"); }
async function pollSync(){
  const s=await api("GET","/api/sync/status"); if(!s) return;
  if(s.status==="running"){ setSyncBadge("running","Running"); setConn(s.message||"Running..."); }
  else if(s.status==="error"){ setSyncBadge("error","Error"); setConn(s.message||"Error."); }
  else if(s.status==="done"){ setSyncBadge("done","Done"); setConn("Finished."); }
  else { setSyncBadge("idle","Idle"); setConn(s.message||"Idle."); }
  const pct=s.total?Math.round((s.processed/s.total)*100):0;
  document.getElementById("progressFill").style.width=pct+"%"; document.getElementById("progressCount").textContent=`${s.processed} / ${s.total}`; document.getElementById("progressEta").textContent=(s.etaSeconds!=null&&s.status==="running")?`ETA ~${s.etaSeconds}s`:"";
  document.getElementById("statSaved").textContent=s.saved; document.getElementById("statEmpty").textContent=s.empty; document.getElementById("statB2B").textContent=s.b2bSkipped||0; document.getElementById("statFailed").textContent=s.failed;
  const log=document.getElementById("syncLog"); log.innerHTML=(s.log||[]).map(l=>l.replace(/</g,"&lt;")).join("<br>"); log.scrollTop=log.scrollHeight;
  if(s.status==="done"||s.status==="error"||s.status==="idle"){ clearInterval(syncPoll); syncPoll=null; stopElapsed(); setSyncBusy(false); if(s.status==="done"){ partsCache={}; await loadAll(); buildModelTable(); refreshNotifications(); const first=visibleRows(); if(first.length) selectModel(first[0]); else clearPartPanel(); } }
}
function setDbIndicator(health){ const on = !!(health && health.npdmDb && health.npdmReachable && health.recordDb && health.recordReachable && health.ruleDb && health.ruleReachable); document.getElementById("dbDot").className="dot "+(on?"on":"off"); let txt = on ? "Databases connected" : "Sample data (no DB)"; if(health && (health.npdmDb||health.recordDb||health.ruleDb) && !on) txt = "DB issue (record:"+(health.recordReachable?"ok":"x")+", npdm:"+(health.npdmReachable?"ok":"x")+", rule:"+(health.ruleReachable?"ok":"x")+")"; document.getElementById("dbText").textContent=txt; }
function setLastSync(ts){ const el=document.getElementById("lastSyncText"); if(!el)return; el.innerHTML= ts?("Last sync: "+ts):"Last sync: &ndash;"; }
// ===========================================================================
// Feedback
//   Chat icon (everyone, admins too): send feedback and see your own.
//     While your feedback is still Open you can edit it or delete it.
//   Admin -> Feedback page: everyone's feedback; admins set the status.
// ===========================================================================
const FB = { img:null, shapes:[], tool:"box", color:"#b40e4d", drag:null, tab:"send", rows:[], editId:null, openCount:0 };
let AFB_ROWS = [];
function fbOpen(){ document.getElementById("fbOverlay").hidden=false; fbReset(); fbTab("send"); }
function fbClose(){ document.getElementById("fbOverlay").hidden=true; fbReset(); }
function fbTab(t){
  FB.tab=t;
  document.querySelectorAll(".fb-tab").forEach(b=> b.classList.toggle("active", b.getAttribute("data-fbtab")===t));
  document.getElementById("fbSendPanel").hidden = t!=="send";
  document.getElementById("fbListPanel").hidden = t!=="list";
  if(t==="list") fbLoad();
}
function fbShowImageUI(has){
  document.getElementById("fbDrop").hidden = has;
  document.getElementById("fbEditor").hidden = !has;
}
function fbReset(){
  document.getElementById("fbTitle").value="";
  document.getElementById("fbMsg").value="";
  document.getElementById("fbType").value="Idea";
  FB.img=null; FB.shapes=[]; fbDraw(); fbShowImageUI(false);
  FB.editId=null;
  document.getElementById("fbSendBtn").textContent="Send";
  document.getElementById("fbDeleteBtn").hidden=true;
  document.getElementById("fbCancelEditBtn").hidden=true;
  document.querySelector('.fb-tab[data-fbtab="send"]').textContent="Send feedback";
}
function fbSetImage(im){
  // Scale down big screenshots so the upload stays small.
  const MAXW=1600, k=Math.min(1, MAXW/im.width);
  const c=document.getElementById("fbCanvas");
  c.width=Math.round(im.width*k); c.height=Math.round(im.height*k);
  FB.img=im; FB.shapes=[];
  fbShowImageUI(true); fbDraw();
}
function fbLoadImage(file){
  if(!file || !/^image\//.test(file.type)){ showToast("Please choose an image file.", false); return; }
  const rd=new FileReader();
  rd.onload=()=>{ const im=new Image(); im.onload=()=> fbSetImage(im); im.src=rd.result; };
  rd.readAsDataURL(file);
}
function fbArrow(ctx,x1,y1,x2,y2,w){
  const a=Math.atan2(y2-y1,x2-x1), h=Math.max(12,w*4);
  ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x2,y2);
  ctx.lineTo(x2-h*Math.cos(a-0.45), y2-h*Math.sin(a-0.45));
  ctx.lineTo(x2-h*Math.cos(a+0.45), y2-h*Math.sin(a+0.45));
  ctx.closePath(); ctx.fill();
}
function fbDraw(){
  const c=document.getElementById("fbCanvas"); if(!c) return;
  const ctx=c.getContext("2d"); ctx.clearRect(0,0,c.width,c.height);
  if(!FB.img) return;
  ctx.drawImage(FB.img,0,0,c.width,c.height);
  const w=Math.max(3, Math.round(c.width/400));
  const all = FB.drag ? FB.shapes.concat([FB.drag]) : FB.shapes;
  all.forEach(s=>{
    ctx.strokeStyle=s.color; ctx.fillStyle=s.color; ctx.lineWidth=w; ctx.lineCap="round"; ctx.lineJoin="round";
    if(s.tool==="box") ctx.strokeRect(Math.min(s.x1,s.x2), Math.min(s.y1,s.y2), Math.abs(s.x2-s.x1), Math.abs(s.y2-s.y1));
    else fbArrow(ctx,s.x1,s.y1,s.x2,s.y2,w);
  });
}
function fbPos(e){
  const c=document.getElementById("fbCanvas"), r=c.getBoundingClientRect();
  return { x:(e.clientX-r.left)*c.width/r.width, y:(e.clientY-r.top)*c.height/r.height };
}
function fbSetTool(t){ FB.tool=t; document.querySelectorAll("[data-fbtool]").forEach(b=> b.classList.toggle("active", b.getAttribute("data-fbtool")===t)); }
function fbSetColor(col){ FB.color=col; document.querySelectorAll("[data-fbcolor]").forEach(b=> b.classList.toggle("active", b.getAttribute("data-fbcolor")===col)); }
async function fbSend(){
  const title=document.getElementById("fbTitle").value.trim();
  if(!title){ showToast("Please add a short title.", false); return; }
  if(!document.getElementById("fbMsg").value.trim()){ showToast("Please add details so the admin can follow up.", false); document.getElementById("fbMsg").focus(); return; }
  const editing = FB.editId!=null;
  const btn=document.getElementById("fbSendBtn"); btn.disabled=true;
  const body={ type:document.getElementById("fbType").value, title,
    message:document.getElementById("fbMsg").value.trim(),
    image: FB.img ? document.getElementById("fbCanvas").toDataURL("image/jpeg", 0.85) : "",
    page: (document.getElementById("pageTitle")||{}).textContent||"" };
  const res=await api(editing?"PUT":"POST", editing?`/api/feedback/${FB.editId}`:"/api/feedback", body);
  btn.disabled=false;
  if(!res || !res.ok){ showToast(res&&res.error?res.error:"Could not send feedback.", false); return; }
  showToast(editing ? "Feedback updated." : "Thanks! Your feedback was sent.", true);
  fbReset(); fbTab("list"); loadFeedbackCount();
}
// Load one of your Open feedback items back into the form.
function fbEdit(id){
  const r=FB.rows.find(x=>String(x.id)===String(id)); if(!r) return;
  fbReset();
  FB.editId=r.id;
  document.getElementById("fbType").value=r.type||"Idea";
  document.getElementById("fbTitle").value=r.title||"";
  document.getElementById("fbMsg").value=r.message||"";
  document.getElementById("fbSendBtn").textContent="Save changes";
  document.getElementById("fbDeleteBtn").hidden=false;
  document.getElementById("fbCancelEditBtn").hidden=false;
  document.querySelector('.fb-tab[data-fbtab="send"]').textContent="Edit feedback";
  fbTab("send");
  if(r.has_image){ const im=new Image(); im.onload=()=> fbSetImage(im); im.src=`${API_BASE}api/feedback/${r.id}/image?t=${Date.now()}`; }
}
async function fbDelete(id){
  if(!confirm("Delete this feedback? This cannot be undone.")) return;
  const res=await api("DELETE",`/api/feedback/${id}`);
  if(!res || !res.ok){ showToast(res&&res.error?res.error:"Could not delete feedback.", false); return; }
  showToast("Feedback deleted.", true);
  fbReset(); fbTab("list"); loadFeedbackCount();
}
async function fbLoad(){
  const box=document.getElementById("fbList"); box.innerHTML=`<div class="hist-empty">Loading\u2026</div>`;
  const res=await api("GET","/api/feedback");
  FB.rows=(res&&res.rows)?res.rows:[];
  fbRenderList();
}
function fbStatusBadge(s){ return `<span class="fb-st ${esc(s).replace(/\s/g,"-").toLowerCase()}">${esc(s)}</span>`; }
function fbItemHtml(r, statusHtml, actionsHtml, showSender){
  const who = esc(r.sender_name ? `${r.sender_name} (${r.sent_by})` : r.sent_by);
  return `<div class="fb-item">
    <div class="fb-top"><span class="fb-type ${esc(r.type).toLowerCase()}">${esc(r.type)}</span><b>${esc(r.title)}</b><span class="fb-right">${statusHtml}</span></div>
    ${r.message?`<div class="fb-msg">${esc(r.message)}</div>`:""}
    ${r.admin_reply?`<div class="fb-reply-block"><div class="fb-reply-label">Admin reply${r.reply_by?" &middot; "+esc(r.reply_by):""}${r.reply_at?" &middot; "+esc(r.reply_at):""}</div><div class="fb-reply-text">${esc(r.admin_reply)}</div></div>`:""}
        ${r.has_image?`<a href="${API_BASE}api/feedback/${r.id}/image" target="_blank"><img class="fb-thumb" src="${API_BASE}api/feedback/${r.id}/image"></a>`:""}
    <div class="fb-meta">${showSender?who+" &middot; ":""}${esc(r.sent_at)}${r.page?` &middot; from ${esc(r.page)}`:""}${r.status_by?` &middot; status by ${esc(r.status_by)}`:""}</div>
    ${actionsHtml||""}
  </div>`;
}
// Chat icon list: your own feedback only. Edit / Delete while still Open.
function fbRenderList(){
  const box=document.getElementById("fbList");
  const f=document.getElementById("fbFilter").value;
  const rows=FB.rows.filter(r=> !f || r.status===f);
  if(!rows.length){ box.innerHTML=`<div class="hist-empty">No feedback yet.</div>`; return; }
  box.innerHTML = rows.map(r=>{
    const actions = r.status==="Open"
      ? `<div class="fb-actions"><button class="fb-act" data-fbedit="${r.id}">Edit</button><button class="fb-act danger" data-fbdel="${r.id}">Delete</button></div>`
      : `<div class="fb-locked-note">An admin is handling this, so it can no longer be changed.</div>`;
    return fbItemHtml(r, fbStatusBadge(r.status), actions, false);
  }).join("");
  box.querySelectorAll("[data-fbedit]").forEach(b=> b.addEventListener("click",()=> fbEdit(b.getAttribute("data-fbedit"))));
  box.querySelectorAll("[data-fbdel]").forEach(b=> b.addEventListener("click",()=> fbDelete(b.getAttribute("data-fbdel"))));
}
// ---- Admin -> Feedback page (JIRA-style): list on the left, detail on the right ----
let AFB_SEL = null;                                        // id of the selected item
const AFB_ORDER = { "Open":0, "In progress":1, "Done":2, "Rejected":3 };  // closed states sink to the bottom
function afbStatusCls(s){ return "st-"+String(s||"").toLowerCase().replace(/\s+/g,"-"); }
async function loadAdminFeedback(){
  const box=document.getElementById("afbList"); if(!box) return;
  box.innerHTML=`<div class="afb-empty">Loading\u2026</div>`;
  const res=await api("GET","/api/feedback?all=1");
  AFB_ROWS=(res&&res.rows)?res.rows:[];
  renderAdminFeedback();
}
function renderAdminFeedback(){
  const box=document.getElementById("afbList"); if(!box) return;
  const st=document.getElementById("afbStatus").value, ty=document.getElementById("afbType").value;
  const tm=(document.getElementById("afbTeam")||{}).value||"";
  // sort() is stable, so each status group keeps the server's newest-first order.
  const rows=AFB_ROWS.filter(r=> (!st || r.status===st) && (!ty || r.type===ty) && (!tm || r.sender_team===tm))
    .slice().sort((a,b)=> (AFB_ORDER[a.status]??9) - (AFB_ORDER[b.status]??9));
  const tag=document.getElementById("afbCount"); if(tag) tag.textContent = rows.length;
  if(!rows.some(r=> String(r.id)===String(AFB_SEL))) AFB_SEL = rows.length ? rows[0].id : null;
  if(!rows.length){ box.innerHTML=`<div class="afb-empty">No feedback matches.</div>`; renderAdminFeedbackDetail(null); return; }
  box.innerHTML = rows.map(r=>`
    <div class="afb-row ${afbStatusCls(r.status)} ${String(r.id)===String(AFB_SEL)?"selected":""}" data-afbid="${r.id}">
      <div class="afb-meta-line"><span class="fb-type ${esc(r.type).toLowerCase()}">${esc(r.type)}</span><span>#${r.id}</span><span class="afb-row-st">${fbStatusBadge(r.status)}</span></div>
      <div class="afb-title">${esc(r.title)}</div>
      <div class="afb-sub">${esc(r.sender_name||r.sent_by)}${r.sender_team?` <span class="afb-team-tag">${esc(r.sender_team)}</span>`:""} &middot; ${esc(r.sent_at)}</div>
    </div>`).join("");
  box.querySelectorAll(".afb-row").forEach(el=> el.addEventListener("click",()=>{
    AFB_SEL=el.getAttribute("data-afbid");
    box.querySelectorAll(".afb-row").forEach(x=> x.classList.toggle("selected", x===el));
    renderAdminFeedbackDetail(AFB_ROWS.find(r=> String(r.id)===String(AFB_SEL)));
  }));
  renderAdminFeedbackDetail(AFB_ROWS.find(r=> String(r.id)===String(AFB_SEL)));
}
function renderAdminFeedbackDetail(r){
  const d=document.getElementById("afbDetail"); if(!d) return;
  if(!r){ d.innerHTML=`<div class="afb-empty">Select feedback on the left to see it here.</div>`; return; }
  const who = r.sender_name ? `${r.sender_name} (${r.sent_by})${r.sender_team?` \u00B7 ${r.sender_team}`:""}` : r.sent_by;
  const opts = ["Open","In progress","Rejected","Done"].map(s=>`<option ${s===r.status?"selected":""}>${s}</option>`).join("");
  d.innerHTML = `
    <div class="afb-crumb"><span class="fb-type ${esc(r.type).toLowerCase()}">${esc(r.type)}</span><span>#${r.id}</span></div>
    <h2 class="afb-dtitle">${esc(r.title)}</h2>
    <div class="afb-toolbar"><span class="afb-lbl">Status</span><select class="fb-status" id="afbDetailStatus">${opts}</select><button class="fb-act danger" id="afbDeleteBtn" style="margin-left:auto;">Delete permanently</button></div>
    <div class="afb-sec">Details</div>
    <div class="afb-grid">
      <span>Type</span><span>${esc(r.type)}</span>
      <span>Status</span><span>${fbStatusBadge(r.status)}</span>
      <span>Sent by</span><span>${esc(who)}</span>
      <span>Sent at</span><span>${esc(r.sent_at)}</span>
      <span>From page</span><span>${esc(r.page||"\u2013")}</span>
      <span>Status set by</span><span>${esc(r.status_by||"\u2013")}</span>
    </div>
    <div class="afb-sec">Description</div>
    <div class="afb-desc">${r.message ? esc(r.message) : '<span class="hist-blank">No details.</span>'}</div>
        ${r.has_image ? `<div class="afb-sec">Screenshot</div><a href="${API_BASE}api/feedback/${r.id}/image" target="_blank" title="Open full size"><img class="afb-img" src="${API_BASE}api/feedback/${r.id}/image"></a>` : ""}
    <div class="afb-sec">Admin Reply</div>
    <textarea class="afb-reply-input" id="afbReplyInput" rows="3" placeholder="Write a reply the sender will see...">${esc(r.admin_reply||"")}</textarea>
    <div class="afb-reply-foot">${r.reply_by?`<span class="afb-lbl">Last replied by ${esc(r.reply_by)} at ${esc(r.reply_at)}</span>`:""}<button class="btn-dark" id="afbReplyBtn" style="margin-left:auto;">Send Reply</button></div>`;
  const sel=document.getElementById("afbDetailStatus");
  sel.addEventListener("change", async ()=>{
    const res=await api("PUT",`/api/feedback/${r.id}/status`,{ status:sel.value });
    if(!res || !res.ok){ showToast(res&&res.error?res.error:"Could not update status.", false); sel.value=r.status; return; }
    showToast("Status updated.", true);
    await loadAdminFeedback(); loadFeedbackCount();
  });
  const replyBtn=document.getElementById("afbReplyBtn");
  if(replyBtn) replyBtn.addEventListener("click", async ()=>{
    const val=(document.getElementById("afbReplyInput")||{}).value||"";
    const res=await api("PUT",`/api/feedback/${r.id}/reply`,{ reply:val });
    if(!res || !res.ok){ showToast(res&&res.error?res.error:"Could not send reply.", false); return; }
    showToast("Reply sent.", true);
    await loadAdminFeedback();
  });
  document.getElementById("afbDeleteBtn").addEventListener("click", async ()=>{
    if(!confirm(`Delete "${r.title}" permanently? This cannot be undone.`)) return;
    const res=await api("DELETE", `/api/feedback/${r.id}`);
    if(!res || !res.ok){ showToast(res&&res.error?res.error:"Could not delete feedback.", false); return; }
    showToast("Feedback deleted permanently.", true);
    AFB_SEL=null;
    await loadAdminFeedback(); loadFeedbackCount();
  });
}
// Admins only: how many feedback items are still Open (shown in the bell).
async function loadFeedbackCount(){
  if(!hasPerm("feedback")){ FB.openCount=0; return; }
  const r=await api("GET","/api/feedback/count");
  FB.openCount=(r&&r.ok)?(r.open||0):0;
  refreshNotifications();
}
function initFeedback(){
  const open=document.getElementById("chatBtn"); if(open) open.addEventListener("click",(e)=>{ e.stopPropagation(); fbOpen(); });
  const pf=document.getElementById("pfFeedback"); if(pf) pf.addEventListener("click",()=>{ const m=document.getElementById("profileMenu"); if(m) m.hidden=true; fbOpen(); });
  document.getElementById("fbClose").addEventListener("click", fbClose);
  document.getElementById("fbOverlay").addEventListener("click",(e)=>{ if(e.target.id==="fbOverlay") fbClose(); });
  document.querySelectorAll(".fb-tab").forEach(b=> b.addEventListener("click",()=> fbTab(b.getAttribute("data-fbtab"))));
  document.querySelectorAll("[data-fbtool]").forEach(b=> b.addEventListener("click",()=> fbSetTool(b.getAttribute("data-fbtool"))));
  document.querySelectorAll("[data-fbcolor]").forEach(b=> b.addEventListener("click",()=> fbSetColor(b.getAttribute("data-fbcolor"))));
  document.getElementById("fbUndo").addEventListener("click",()=>{ FB.shapes.pop(); fbDraw(); });
  document.getElementById("fbRemoveImg").addEventListener("click",()=>{ FB.img=null; FB.shapes=[]; fbShowImageUI(false); });
  const fi=document.getElementById("fbFile");
  document.getElementById("fbPick").addEventListener("click",()=> fi.click());
  fi.addEventListener("change",()=>{ if(fi.files[0]) fbLoadImage(fi.files[0]); fi.value=""; });
  const drop=document.getElementById("fbDrop");
  drop.addEventListener("dragover",(e)=>{ e.preventDefault(); drop.classList.add("dragover"); });
  drop.addEventListener("dragleave",()=> drop.classList.remove("dragover"));
  drop.addEventListener("drop",(e)=>{ e.preventDefault(); drop.classList.remove("dragover"); fbLoadImage(e.dataTransfer.files[0]); });
  // Paste a screenshot straight from the clipboard (Win+Shift+S, then Ctrl+V).
  document.addEventListener("paste",(e)=>{
    if(document.getElementById("fbOverlay").hidden || FB.tab!=="send") return;
    const it=[...(e.clipboardData||{}).items||[]].find(x=> x.type && x.type.startsWith("image/"));
    if(it){ e.preventDefault(); fbLoadImage(it.getAsFile()); }
  });
  const c=document.getElementById("fbCanvas");
  c.addEventListener("mousedown",(e)=>{ const p=fbPos(e); FB.drag={ tool:FB.tool, color:FB.color, x1:p.x, y1:p.y, x2:p.x, y2:p.y }; });
  window.addEventListener("mousemove",(e)=>{ if(!FB.drag) return; const p=fbPos(e); FB.drag.x2=p.x; FB.drag.y2=p.y; fbDraw(); });
  window.addEventListener("mouseup",()=>{
    if(!FB.drag) return;
    const d=FB.drag; FB.drag=null;
    if(Math.abs(d.x2-d.x1)>4 || Math.abs(d.y2-d.y1)>4) FB.shapes.push(d);   // ignore stray clicks
    fbDraw();
  });
  document.getElementById("fbSendBtn").addEventListener("click", fbSend);
  document.getElementById("fbDeleteBtn").addEventListener("click",()=>{ if(FB.editId!=null) fbDelete(FB.editId); });
  document.getElementById("fbCancelEditBtn").addEventListener("click",()=>{ fbReset(); fbTab("list"); });
  document.getElementById("fbFilter").addEventListener("change", fbRenderList);
  const as=document.getElementById("afbStatus"); if(as) as.addEventListener("change", renderAdminFeedback);
  const at=document.getElementById("afbType"); if(at) at.addEventListener("change", renderAdminFeedback);
  const ar=document.getElementById("afbRefresh"); if(ar) ar.addEventListener("click", loadAdminFeedback);
}

// Collapsible sidebar: hides nav-item text + section titles, keeps icons.
// Remembers the user's choice in localStorage so it survives a reload.
function initSidebarCollapse(){
  const sidebar=document.getElementById("sidebar");
  const btn=document.getElementById("sidebarToggle");
  if(!sidebar || !btn) return;
  const KEY="prismSidebarCollapsed";
  const applyState=(collapsed)=>{
    sidebar.classList.toggle("collapsed", collapsed);
    btn.title = collapsed ? "Expand sidebar" : "Collapse sidebar";
  };
  applyState(localStorage.getItem(KEY)==="1");
  btn.addEventListener("click", ()=>{
    const collapsed = !sidebar.classList.contains("collapsed");
    applyState(collapsed);
    localStorage.setItem(KEY, collapsed ? "1" : "0");
  });
}

// ===========================================================================
// DASHBOARD
// The server sends one small item per TEAM CHECK of a model:
//   t team, s stage, st status, due, m model suffix, b buyer, pic, mine
// Every chart is drawn here from that list (plain HTML/SVG, no library), so
// "Show only mine" and the click-throughs need no extra server call.
// ===========================================================================
const DASH_TEAMS = ["LABEL","MANUAL","BOX","PACKING"];
// One colour per TEAM, never reused for a status, so a team tag can't be
// mistaken for "Delayed yellow" or "OK green". Box/Packing match the B/P tags.
// fg = the role colour (pills, stripes)   bg = light tint   ink = darker text on that tint
const DASH_TEAM_COLOR = {
  LABEL:   { fg:"#D979A7", bg:"#FAECF3", ink:"#874B68" },   // Sweet Peony
  MANUAL:  { fg:"#9B72CF", bg:"#F1EBF8", ink:"#604780" },   // Lavender Purple
  BOX:     { fg:"#0086cc", bg:"#e2f3ff", ink:"#00689f" },   // Pacific Blue
  PACKING: { fg:"#7c5fcf", bg:"#f1e7ff", ink:"#5a3fb2" }    // Cornflower Blue
};
// "Waiting for Release" is deliberately NOT here: waiting models are left out of the dashboard.
const DASH_ST = [
  { key:"OK",      label:"OK",      color:"#0d9488" },   // Mint Leaf
  { key:"NG",      label:"NG",      color:"#b40e4d" },   // Light Coral
  { key:"Pending", label:"Pending", color:"#9298a0" },   // Powder Blue
  { key:"Delayed", label:"Delayed", color:"#e07020" }    // Sunflower Gold
];
// Lighter shade of a colour: t = 1 is the colour itself, smaller is paler.
function dashShade(hex, t){
  const n=parseInt(hex.slice(1),16), r=n>>16, g=(n>>8)&255, b=n&255;
  const m=c=> Math.round(c*t + 255*(1-t));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}
const DASH_UNASSIGNED = "Unassigned";
let DASH = null;                                   // last server reply
let dashMine = localStorage.getItem("prismDashMine")==="1";
let dashStage = "crosscheck";                      // Compose / Crosscheck tab
let dashStatus = "Delayed";                        // status the PIC chart + list show; "ALL" = every status
let dashTeam = "ALL";                              // team pill on Overview (also filters Delayed by PIC + models list)
let dashPicSel = null;                             // person clicked in Delayed by PIC
let dashPicAll = false, dashShowAll = false, dashSoonAll = false;
function dashItems(){ const all=(DASH&&DASH.items)||[]; return all.filter(i=> i.s===dashStage && i.st!=="Waiting for Release" && (!dashMine || i.mine)); }
function dashTeamItems(){ return dashItems().filter(i=> dashTeam==="ALL" || i.t===dashTeam); }
function dashWaitingCount(){
  const all=(DASH&&DASH.items)||[];
  return all.filter(i=> i.s===dashStage && i.st==="Waiting for Release" && (!dashMine || i.mine) && (dashTeam==="ALL" || i.t===dashTeam)).length;
}
function dashStatusKey(st){ const s=String(st||""); return DASH_ST.some(x=>x.key===s) ? s : "Pending"; }
function dashCount(items){ const c={}; DASH_ST.forEach(x=> c[x.key]=0); items.forEach(i=>{ c[dashStatusKey(i.st)]++; }); return c; }
function dashStatusLabel(k){ return k==="ALL" ? "All" : ((DASH_ST.find(x=>x.key===k)||{}).label||k); }
function dashStatusColor(k){ return k==="ALL" ? "#3f7cf0" : ((DASH_ST.find(x=>x.key===k)||{}).color||"#9298a0"); }
function dashMatchesStatus(i){ return dashStatus==="ALL" || dashStatusKey(i.st)===dashStatus; }
function dashDaysLate(i){
  if(!DASH || !i.due || i.due==="\u2013") return 0;
  const d=(Date.parse(DASH.today)-Date.parse(i.due))/86400000;
  return isNaN(d) ? 0 : Math.max(0, Math.round(d));
}
function dashDaysToDue(i){
  if(!DASH || !i.due || i.due==="\u2013") return null;
  const d=(Date.parse(i.due)-Date.parse(DASH.today))/86400000;
  return isNaN(d) ? null : Math.round(d);
}
function dashPicNames(pic){ const a=String(pic||"").split(",").map(s=>s.trim()).filter(Boolean).map(picName); return a.length ? a : [DASH_UNASSIGNED]; }
function dashTeamTag(t, clickable){
  const c=DASH_TEAM_COLOR[t]||{ fg:"#4a5cf0", bg:"#eef2ff" };
  return `<span class="dash-team-tag" style="color:${c.ink||c.fg};background:${c.bg}"${clickable?` data-gt="${t}" title="Open ${TEAM_TITLE[t]}"`:""}>${TEAM_TITLE[t]}</span>`;
}
// One row per MODEL: its teams become tags, PICs are merged, and the model
// takes the worst lateness / earliest due date of its team checks.
function dashGroupByModel(list){
  const by={};
  list.forEach(i=>{
    const g = by[i.m] || (by[i.m] = { m:i.m, b:i.b, teams:[], pics:new Set(), due:"", late:0 });
    if(!g.teams.includes(i.t)) g.teams.push(i.t);
    dashPicNames(i.pic).forEach(n=> g.pics.add(n));
    const late=dashDaysLate(i); if(late>g.late) g.late=late;
    if(i.due && i.due!=="\u2013" && (!g.due || i.due<g.due)) g.due=i.due;
  });
  return Object.values(by).map(g=>{
    const pics=[...g.pics];
    return { ...g, teams: DASH_TEAMS.filter(t=>g.teams.includes(t)), pics: pics.length>1 ? pics.filter(n=>n!==DASH_UNASSIGNED) : pics };
  });
}
async function loadDashboard(fresh){
  const upd=document.getElementById("dashUpdated");
  if(!DB_ON){
    ["dashRing","dashTeams","dashPic","dashList","dashSoon","dashGaps"].forEach(id=>{ const e=document.getElementById(id); if(e) e.innerHTML=`<div class="dash-empty">The dashboard needs the database connected.</div>`; });
    return;
  }
  if(upd) upd.textContent="Loading\u2026";
  const res=await api("GET","/api/dashboard"+(fresh?"?fresh=1":""));
  if(!res || res.ok===false){ if(upd) upd.textContent=""; showToast(res&&res.error?res.error:"Could not load the dashboard.", false); return; }
  DASH=res;
  if(upd) upd.textContent = res.generated_at ? ("Updated "+res.generated_at) : "";
  renderDashboard();
}
function renderDashTeamPills(){
  const box=document.getElementById("dashTeamPills"); if(!box) return;
  box.innerHTML = ["ALL", ...DASH_TEAMS].map(t=>{
    const on=dashTeam===t, c=DASH_TEAM_COLOR[t];
    const st = on && c ? ` style="background:${c.fg};border-color:${c.fg};color:#fff"` : "";
    return `<button type="button" class="dash-pill ${on?"active":""}" data-dteampill="${t}"${st}>${t==="ALL"?"All":TEAM_TITLE[t]}</button>`;
  }).join("");
  box.querySelectorAll("[data-dteampill]").forEach(b=> b.addEventListener("click",()=>{
    dashTeam=b.getAttribute("data-dteampill"); dashPicSel=null; dashPicAll=false; dashShowAll=false;
    renderDashboard();
  }));
}
function renderDashboard(){
  if(!DASH) return;
  if(dashStatus!=="ALL" && !DASH_ST.some(x=>x.key===dashStatus)) dashStatus="Delayed";
  document.querySelectorAll("#view-dashboard .stage-tab").forEach(t=> t.classList.toggle("active", t.getAttribute("data-dstage")===dashStage));
  renderDashTeamPills();
  const items=dashItems(), tItems=dashTeamItems();
  const wn=document.getElementById("dashOvNote");
  if(wn){ const n=dashWaitingCount(); wn.textContent = n ? `${n} model check${n===1?"":"s"} waiting for release not counted.` : ""; }
  renderDashOverview(tItems); renderDashTeams(items); renderDashPic(tItems); renderDashList(tItems); renderDashSoon(items); renderDashGaps();
}
// ---- Overview: ring (total model checks in the middle) + KPI cards ----
function renderDashOverview(items){
  const c=dashCount(items), total=items.length;
  const ring=document.getElementById("dashRing");
  if(ring){
    const R=56, C=2*Math.PI*R; let off=0;
    const segs = total ? DASH_ST.filter(x=>c[x.key]).map(x=>{
      const len=C*c[x.key]/total;
      const s=`<circle class="seg" cx="70" cy="70" r="${R}" fill="none" stroke="${x.color}" stroke-width="16" stroke-dasharray="${len} ${C-len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"><title>${x.label}: ${c[x.key]}</title></circle>`;
      off+=len; return s;
    }).join("") : "";
    ring.innerHTML = `<svg class="dash-ring" viewBox="0 0 140 140"><circle cx="70" cy="70" r="${R}" fill="none" stroke="#f2f3f5" stroke-width="16"/>${segs}`+
      `<text x="70" y="75" text-anchor="middle" class="dash-ring-num">${total}</text><text x="70" y="93" text-anchor="middle" class="dash-ring-sub">model checks</text></svg>`;
  }
  const set=(id,v)=>{ const e=document.getElementById(id); if(e) e.textContent=v; };
  set("dKpiTotal", total); set("dKpiOk", c.OK); set("dKpiNg", c.NG); set("dKpiPending", c.Pending); set("dKpiDelayed", c.Delayed);
  document.querySelectorAll("#view-dashboard .kpi-card").forEach(card=> card.classList.toggle("active-filter", card.getAttribute("data-dfilter")===dashStatus));
}
// ---- Weekly completion by team ----
// Week = Monday to Sunday (ISO week number). Scope = models due on or
// before this Sunday, so overdue ones are included.
function dashWeek(){
  const t=(DASH && DASH.today) ? DASH.today : ymd(new Date());
  const [y,m,d]=t.split("-").map(Number);
  const day=new Date(Date.UTC(y,m-1,d));
  const mon=new Date(day); mon.setUTCDate(day.getUTCDate()-((day.getUTCDay()+6)%7));
  const sun=new Date(mon); sun.setUTCDate(mon.getUTCDate()+6);
  const thu=new Date(mon); thu.setUTCDate(mon.getUTCDate()+3);        // ISO week belongs to its Thursday
  const jan1=new Date(Date.UTC(thu.getUTCFullYear(),0,1));
  const wk=1+Math.floor(Math.round((thu-jan1)/86400000)/7);
  const fmt=x=> MONTHS[x.getUTCMonth()].slice(0,3)+" "+x.getUTCDate();
  const iso=x=> x.getUTCFullYear()+"-"+String(x.getUTCMonth()+1).padStart(2,"0")+"-"+String(x.getUTCDate()).padStart(2,"0");
  return { label:`${thu.getUTCFullYear()} W${String(wk).padStart(2,"0")}`, range:`${fmt(mon)} \u2013 ${fmt(sun)}`, end:iso(sun), endText:fmt(sun) };
}
function dashInWeek(i, end){ return !!(i.due && i.due!=="\u2013" && i.due<=end); }
function dashWeekPool(items){
  const w=dashWeek();
  return { w, pool:items.filter(i=>dashInWeek(i,w.end)) };
}
function renderDashTeams(items){
  const box=document.getElementById("dashTeams"); if(!box) return;
  const { w, pool }=dashWeekPool(items);
  const badge=document.getElementById("dashWeekBadge"); if(badge) badge.textContent=`${w.label} \u00B7 ${w.range}`;
  const note=document.getElementById("dashWeekNote");
  if(note) note.textContent=`Models due by Sun ${w.endText}, including overdue.`;
  const num=(t,st,n)=> n ? `<span class="dash-num" data-dteam="${t}" data-dst="${st}" title="Open these models">${n}</span>` : `<span class="dash-num zero">0</span>`;
  const dot=c=>`<i class="dash-dot" style="background:${c}"></i>`;
  let html=`<table class="dash-prog"><thead><tr><th>Team</th><th>${dot("#0d9488")}Done</th><th>${dot("#9298a0")}Pending</th><th>${dot("#e07020")}Delayed</th><th>Done %</th></tr></thead><tbody>`;
  DASH_TEAMS.forEach(t=>{
    const ti=pool.filter(i=>i.t===t), c=dashCount(ti), total=ti.length, done=c.OK+c.NG;
    const pct=total ? Math.round(done*100/total) : 0;
    html+=`<tr><td><span class="dash-team-cell"><i style="background:${DASH_TEAM_COLOR[t].fg}"></i>${TEAM_TITLE[t]}</span></td>`+
      `<td>${num(t,"DONE",done)}</td><td>${num(t,"Pending",c.Pending)}</td><td>${num(t,"Delayed",c.Delayed)}</td>`+
      `<td><span class="dash-done"><span class="dash-done-bar"><i style="width:${pct}%"></i></span><b>${pct}%</b></span></td></tr>`;
  });
  box.innerHTML=html+`</tbody></table>`;
  box.querySelectorAll(".dash-num[data-dteam]").forEach(el=> el.addEventListener("click",()=> dashOpenSegment(el.getAttribute("data-dteam"), el.getAttribute("data-dst"))));
}
// ---- Models by PIC (follows the selected KPI status and the team pill) ----
// "Total" shows each person as ONE stacked bar: Done (OK + NG), Pending, Delayed.
// Hover a bar to see the three counts. The number on the right is the person's total.
function renderDashPic(items){
  const box=document.getElementById("dashPic"), ttl=document.getElementById("dashPicTitle");
  if(!box) return;
  const stacked = dashStatus==="ALL";
  const base = stacked ? "Models by PIC" : `${dashStatusLabel(dashStatus)} by PIC`;
  if(ttl) ttl.textContent = dashTeam==="ALL" ? base : `${base} \u00B7 ${TEAM_TITLE[dashTeam]}`;
  const pool=items.filter(dashMatchesStatus);
  const by={};
  pool.forEach(i=> dashPicNames(i.pic).forEach(n=>{
    const e = by[n] || (by[n]={ total:0, done:0, pending:0, delayed:0 });
    e.total++;
    const k=dashStatusKey(i.st);
    if(k==="OK" || k==="NG") e.done++; else if(k==="Delayed") e.delayed++; else e.pending++;
  }));
  const rows=Object.entries(by).sort((a,b)=> b[1].total-a[1].total || a[0].localeCompare(b[0]));
  if(!rows.length){ box.innerHTML=`<div class="dash-empty">Nothing to show &#10003;</div>`; return; }
  const max=rows[0][1].total, shown=dashPicAll?rows:rows.slice(0,12), color=dashStatusColor(dashStatus);
  const SEG=[ { k:"done", label:"Done", c:"#0d9488" }, { k:"pending", label:"Pending", c:"#9298a0" }, { k:"delayed", label:"Delayed", c:"#e07020" } ];
  const bar=(n,e)=>{
    const w=e.total*100/max;
    if(!stacked) return `<div class="dash-pbar" style="width:${w}%;background:${dashShade(color, 0.45 + 0.55*e.total/max)}"></div>`;
    const tip=`${n}\nDone: ${e.done}\nPending: ${e.pending}\nDelayed: ${e.delayed}\nTotal: ${e.total}`;
    return `<div class="dash-pstack" style="width:${w}%" title="${esc(tip)}">`+
      SEG.filter(s=>e[s.k]).map(s=>`<i style="width:${e[s.k]*100/e.total}%;background:${s.c}"></i>`).join("")+`</div>`;
  };
  box.innerHTML =
    (stacked ? `<div class="dash-plegend">${SEG.map(s=>`<span><i class="dash-dot" style="background:${s.c}"></i>${s.label}</span>`).join("")}<span>Hover a bar for the numbers</span></div>` : "")+
    shown.map(([n,e])=>
      `<div class="dash-prow ${n===DASH_UNASSIGNED?"unassigned":""} ${dashPicSel===n?"active":""}" data-pname="${esc(n)}" title="${dashPicSel===n?"Click to clear":"Click to list only these models"}">`+
      `<span class="name">${esc(n)}</span><div>${bar(n,e)}</div><b>${e.total}</b></div>`).join("")+
    (rows.length>12 ? `<div class="dash-more"><button type="button" id="dashPicMore">${dashPicAll?"Show top 12":`Show all ${rows.length}`}</button></div>` : "");
  box.querySelectorAll("[data-pname]").forEach(el=> el.addEventListener("click",()=>{
    const n=el.getAttribute("data-pname"); dashPicSel = dashPicSel===n ? null : n; dashShowAll=false;
    renderDashPic(dashTeamItems()); renderDashList(dashTeamItems());
  }));
  const more=document.getElementById("dashPicMore"); if(more) more.addEventListener("click",()=>{ dashPicAll=!dashPicAll; renderDashPic(dashTeamItems()); });
}
// ---- Models list (one row per model, follows status + team pill + PIC) ----
function renderDashList(items){
  const box=document.getElementById("dashList"); if(!box) return;
  const ttl=document.getElementById("dashListTitle"), cnt=document.getElementById("dashListCnt"), chip=document.getElementById("dashListChip");
  let pool=items.filter(dashMatchesStatus);
  if(dashPicSel) pool=pool.filter(i=> dashPicNames(i.pic).includes(dashPicSel));
  const groups=dashGroupByModel(pool).sort((a,b)=> b.late-a.late || String(a.due).localeCompare(String(b.due)) || a.m.localeCompare(b.m));
  const base = dashStatus==="ALL" ? "All models" : `${dashStatusLabel(dashStatus)} models`;
  if(ttl) ttl.textContent = dashTeam==="ALL" ? base : `${base} \u00B7 ${TEAM_TITLE[dashTeam]}`;
  if(cnt) cnt.textContent=groups.length;
  if(chip){
    chip.innerHTML = dashPicSel ? `<span class="dash-chip">${esc(dashPicSel)}<button type="button" id="dashChipX" title="Clear filter">&times;</button></span>` : "";
    const x=document.getElementById("dashChipX");
    if(x) x.addEventListener("click",()=>{ dashPicSel=null; dashShowAll=false; renderDashPic(dashTeamItems()); renderDashList(dashTeamItems()); });
  }
  if(!groups.length){ box.innerHTML=`<div class="dash-empty">No models here &#10003;</div>`; return; }
  const shown=dashShowAll?groups:groups.slice(0,25);
  const maxLate=Math.max(1,...groups.map(g=>g.late));
  box.innerHTML = `<div class="dash-tbl-wrap"><table class="dash-tbl"><thead><tr><th>Model</th><th>Teams</th><th>PIC</th><th>Due</th><th>Days late</th></tr></thead><tbody>`+
    shown.map((g,k)=>`<tr data-gi="${k}"><td>${esc(g.m)}</td><td>${g.teams.map(t=>dashTeamTag(t,true)).join("")}</td>`+
      `<td>${g.pics.map(n=> n===DASH_UNASSIGNED ? '<span class="rt-blank">Unassigned</span>' : esc(n)).join(", ")}</td><td>${esc(g.due||"\u2013")}</td>`+
      `<td>${g.late ? `<span class="dash-late-cell"><span class="dash-late-bar" style="width:${Math.max(4,g.late*60/maxLate)}px"></span><b>${g.late}</b></span>` : '<span class="rt-blank">\u2013</span>'}</td></tr>`).join("")+
    `</tbody></table></div>`+
    (groups.length>25 ? `<div class="dash-more"><button type="button" id="dashListMore">${dashShowAll?"Show top 25":`Show all ${groups.length}`}</button></div>` : "");
  dashWireRows(box, shown);
  const more=document.getElementById("dashListMore"); if(more) more.addEventListener("click",()=>{ dashShowAll=!dashShowAll; renderDashList(dashTeamItems()); });
}
// Row click -> first team; team tag click -> that team.
function dashWireRows(box, shown){
  box.querySelectorAll("tr[data-gi]").forEach(tr=>{
    const g=shown[+tr.getAttribute("data-gi")];
    tr.addEventListener("click",()=> dashGo(g.teams[0], dashStage, { model:g.m }));
    tr.querySelectorAll("[data-gt]").forEach(tag=> tag.addEventListener("click",(e)=>{ e.stopPropagation(); dashGo(tag.getAttribute("data-gt"), dashStage, { model:g.m }); }));
  });
}
// ---- Due soon: Pending, due today ... in 3 days ----
function renderDashSoon(items){
  const box=document.getElementById("dashSoon"), cnt=document.getElementById("dashSoonCnt"); if(!box) return;
  const pool=items.filter(i=>{ if(dashStatusKey(i.st)!=="Pending") return false; const d=dashDaysToDue(i); return d!=null && d>=0 && d<=3; });
  const groups=dashGroupByModel(pool).map(g=>({ ...g, left: dashDaysToDue({ due:g.due }) })).sort((a,b)=> a.left-b.left || a.m.localeCompare(b.m));
  if(cnt) cnt.textContent=groups.length;
  if(!groups.length){ box.innerHTML=`<div class="dash-empty">Nothing due in the next 3 days &#10003;</div>`; return; }
  const shown=dashSoonAll?groups:groups.slice(0,10);
  const when=n=> n===0 ? `<span class="dash-due-pill today">Today</span>` : `<span class="dash-due-pill">${n===1?"Tomorrow":`In ${n} days`}</span>`;
  box.innerHTML = `<div class="dash-tbl-wrap"><table class="dash-tbl"><thead><tr><th>Model</th><th>Teams</th><th>PIC</th><th>Due</th><th></th></tr></thead><tbody>`+
    shown.map((g,k)=>`<tr data-gi="${k}"><td>${esc(g.m)}</td><td>${g.teams.map(t=>dashTeamTag(t,true)).join("")}</td>`+
      `<td>${g.pics.map(n=> n===DASH_UNASSIGNED ? '<span class="rt-blank">Unassigned</span>' : esc(n)).join(", ")}</td><td>${esc(g.due)}</td><td>${when(g.left)}</td></tr>`).join("")+
    `</tbody></table></div>`+
    (groups.length>10 ? `<div class="dash-more"><button type="button" id="dashSoonMore">${dashSoonAll?"Show top 10":`Show all ${groups.length}`}</button></div>` : "");
  dashWireRows(box, shown);
  const more=document.getElementById("dashSoonMore"); if(more) more.addEventListener("click",()=>{ dashSoonAll=!dashSoonAll; renderDashSoon(dashItems()); });
}
// ---- Setup gaps (admin only; covers both stages; waiting models are still included) ----
function renderDashGaps(){
  const box=document.getElementById("dashGaps"); if(!box) return;
  const g=DASH && DASH.gaps; if(!g){ box.innerHTML=""; return; }
  const un=g.unassigned||{}, nmm=g.notInMM||[], nr=g.noRegion||[];
  const unCounts=DASH_TEAMS.map(t=>(un[t]||[]).length);
  const max=Math.max(1,...unCounts, nmm.length, nr.length);
  const bar=n=>`<span class="dash-gap-bar" style="width:${Math.max(2, n*90/max)}px"></span>`;
  const list=arr=> arr.length ? `<div class="dash-gap-list" hidden>${arr.slice(0,300).map(x=>`<span class="sfx">${esc(x)}</span>`).join("")}${arr.length>300?` &hellip; +${arr.length-300} more`:""}</div>` : "";
  const row=(title, body, arr)=> `<div class="dash-gap"><div class="dash-gap-top"><span class="dash-gap-title">${title}</span>${body}${arr.length?`<button class="dash-gap-toggle" type="button">Show list</button>`:""}</div>${list(arr)}</div>`;
  const unAll=[]; DASH_TEAMS.forEach(t=> (un[t]||[]).forEach(x=> unAll.push(`${TEAM_TITLE[t]}: ${x.m}`)));
  const chips=DASH_TEAMS.map((t,k)=>`<span class="dash-gap-chip" data-gapteam="${t}" title="Open PIC & Region for ${TEAM_TITLE[t]}">${TEAM_TITLE[t]} ${bar(unCounts[k])}<b>${unCounts[k]}</b></span>`).join("");
  box.innerHTML =
    row("&#9888; Unassigned PIC", chips, unAll)+
    row("&#9888; Not in Model Master", nmm.length ? `<span class="dash-gap-chip" data-gapgo="mm" title="Open Rule \u2192 Model Master">${bar(nmm.length)}<b>${nmm.length}</b> models</span>` : `<span class="dash-gap-ok">&#10003; None</span>`, nmm)+
    row("&#9888; Buyer suffix with no Region", nr.length ? `<span class="dash-gap-chip" data-gapgo="region" title="Open Region Mapping">${bar(nr.length)}<b>${nr.length}</b> suffixes</span>` : `<span class="dash-gap-ok">&#10003; None</span>`, nr);
  box.querySelectorAll(".dash-gap-toggle").forEach(btn=> btn.addEventListener("click",()=>{
    const l=btn.closest(".dash-gap").querySelector(".dash-gap-list"); if(!l) return;
    l.hidden=!l.hidden; btn.textContent = l.hidden ? "Show list" : "Hide list";
  }));
  box.querySelectorAll("[data-gapteam]").forEach(el=> el.addEventListener("click",()=>{
    const t=el.getAttribute("data-gapteam"); const arr=un[t]||[];
    const nC=arr.filter(x=>x.s==="compose").length;
    openPic(nC > arr.length-nC ? "compose" : "crosscheck"); setRole(t);
  }));
  box.querySelectorAll('[data-gapgo="region"]').forEach(el=> el.addEventListener("click",()=> openPic("region")));
  box.querySelectorAll('[data-gapgo="mm"]').forEach(el=> el.addEventListener("click",()=>{
    const nav=document.querySelector('.nav-item[data-view="rule"]'); setActiveNav(nav); showView("rule"); setRuleTab("modelmaster");
  }));
}
// ---- Click-through: open a team page on the right stage ----
//   opts.suffixes -> show only these models ("From dashboard" filter)
//   opts.model    -> open the list on that model's page and select it
async function dashGo(team, stage, opts){
  opts=opts||{};
  const navRole=(team==="BOX"||team==="PACKING") ? "BOXPACK" : team;
  setActiveNav(document.querySelector(`.nav-item[data-view="crosscheck"][data-role="${navRole}"]`));
  showView("crosscheck");
  document.getElementById("pageTitle").textContent = TEAM_TITLE[navRole]||navRole;
  saveViewState();
  if(navRole==="BOXPACK"){ bpPill=team; bpShowShared=false; }
  currentTeam=navRole; currentStage=stage;
  document.querySelectorAll('#view-crosscheck .stage-tab').forEach(t=> t.classList.toggle("active", (t.getAttribute("data-stage")==="stage1")===(stage==="compose")));
  FILTERS.compose=newModelFilters(); FILTERS.crosscheck=newModelFilters();
  useStageFilters(); resetFilterState();
  await switchModelView();
  if(opts.suffixes){
    filters.dash=new Set(opts.suffixes); currentPage=1; buildModelTable();
    const tag=document.getElementById("filterTag"); if(tag){ tag.hidden=false; tag.textContent="From dashboard: "+(opts.label||""); }
    const first=visibleRows(); if(first.length) selectModel(first[0]); else clearPartPanel();
  } else if(opts.model){
    const all=visibleRows(); const idx=all.findIndex(x=>x.model_suffix===opts.model);
    if(idx<0){ showToast(`${opts.model} is no longer in this list. It may have been recorded or re-synced since the dashboard was loaded.`, false); return; }
    currentPage=Math.floor(idx/pageSize)+1; buildModelTable(); selectModel(all[idx]);
    const tr=document.querySelector(`#modelTableBody tr[data-suffix="${CSS.escape(opts.model)}"]`); if(tr) tr.scrollIntoView({ block:"center" });
  }
}
function dashOpenSegment(team, st){
  const { w, pool }=dashWeekPool(dashItems());
  const seg=pool.filter(i=> i.t===team && (st==="DONE" ? (i.st==="OK"||i.st==="NG") : dashStatusKey(i.st)===st));
  if(!seg.length) return;
  const name = st==="DONE" ? "Done" : dashStatusLabel(st);
  dashGo(team, dashStage, { suffixes:[...new Set(seg.map(i=>i.m))], label:`${TEAM_TITLE[team]} \u00B7 ${name} \u00B7 ${w.label} (${seg.length})` });
}
function dashResetFilters(){ dashPicSel=null; dashPicAll=false; dashShowAll=false; dashSoonAll=false; }
function initDashboard(){
  const mine=document.getElementById("dashMine");
  if(mine){
    mine.checked=dashMine;
    mine.addEventListener("change",()=>{ dashMine=mine.checked; localStorage.setItem("prismDashMine", dashMine?"1":"0"); dashResetFilters(); renderDashboard(); });
  }
  const rf=document.getElementById("dashRefresh"); if(rf) rf.addEventListener("click",()=> loadDashboard(true));
  document.querySelectorAll("#view-dashboard .stage-tab").forEach(t=> t.addEventListener("click",()=>{ dashStage=t.getAttribute("data-dstage"); dashResetFilters(); renderDashboard(); }));
  document.querySelectorAll("#view-dashboard .kpi-card").forEach(card=> card.addEventListener("click",()=>{ dashStatus=card.getAttribute("data-dfilter"); dashResetFilters(); renderDashboard(); }));
  showView("dashboard");                             // PRISM opens on the dashboard
  loadDashboard(false);
}
// ===== STAGE SWITCH: Compose / Crosscheck toggle in the page header =====
// The old tabs (#view-crosscheck .stage-tab) stay in the page, hidden, and keep
// doing the real work. This toggle only CLICKS them, so every existing rule
// about switching stages stays exactly as it is. It then mirrors the result and
// shows a delayed count for both stages of the current team.
const STSW_COUNTS = {};            // "stage|TEAM" -> { pending, delayed, waiting, at }
const STSW_TTL = 120000;           // how long the other stage's counts are reused
const STSW_FETCHING = new Set();
let stswTimer = null;
function stswStageNow(){
  if (typeof currentStage === "string") return currentStage;
  const a = document.querySelector('#view-crosscheck .stage-tab.active');
  return (a && a.getAttribute("data-stage") === "stage1") ? "compose" : "crosscheck";
}
// Counts feed the hover text and the orange "delayed" chip. Waiting for Release is kept apart (same rule as the dashboard).
function stswTally(rows){
  const c = { pending:0, delayed:0, waiting:0, at:Date.now() };
  (rows || []).forEach(r => {
    const s = String((r && r.status) || "");
    if (s === "Delayed") c.delayed++;
    else if (s === "Pending") c.pending++;
    else if (s === "Waiting for Release") c.waiting++;
  });
  return c;
}
function stswRender(){
  const box = document.getElementById("stageSwitch"); if (!box) return;
  const view = document.getElementById("view-crosscheck");
  box.hidden = !view || view.hidden;
  if (box.hidden) return;
  const now = stswStageNow();
  [["compose", "Compose: BOMs still being worked on"], ["crosscheck", "Crosscheck: released BOMs waiting for a second check"]].forEach(([st, label]) => {
    const btn = box.querySelector('[data-sstage="' + st + '"]'); if (!btn) return;
    btn.classList.toggle("on", st === now);
    btn.setAttribute("aria-pressed", st === now ? "true" : "false");
    const c = STSW_COUNTS[st + "|" + currentTeam];
    btn.querySelector(".stsw-d").textContent = (c && c.delayed) ? (c.delayed + " delayed") : "";
    btn.title = label + (c ? "\n" + c.pending + " pending \u00B7 " + c.delayed + " delayed" + (c.waiting ? " \u00B7 " + c.waiting + " waiting for release (not counted)" : "") : "");
  });
}
// The other stage's list is fetched once in the background (and again after a couple of minutes).
async function stswLoadOther(){
  if (!DB_ON) return;
  const view = document.getElementById("view-crosscheck"); if (!view || view.hidden) return;
  const stage = stswStageNow() === "compose" ? "crosscheck" : "compose";
  const team = currentTeam, key = stage + "|" + team;
  const hit = STSW_COUNTS[key];
  if ((hit && Date.now() - hit.at < STSW_TTL) || STSW_FETCHING.has(key)) return;
  STSW_FETCHING.add(key);
  try {
    const res = await api("GET", modelsUrl(stage, team));
    if (res && res.db) STSW_COUNTS[key] = stswTally(res.rows);
  } catch (e) { /* counts are optional: the switch still works without them */ }
  finally { STSW_FETCHING.delete(key); }
  stswRender();
}
function stswOnState(){ stswRender(); stswLoadOther(); }                 // stage, team or page changed
function stswOnList(){                                                  // the model list was redrawn
  clearTimeout(stswTimer);
  stswTimer = setTimeout(() => {
    if (Array.isArray(MODELS)) STSW_COUNTS[stswStageNow() + "|" + currentTeam] = stswTally(MODELS);
    stswRender(); stswLoadOther();
  }, 250);
}
function initStageSwitch(){
  const box = document.getElementById("stageSwitch"); if (!box) return;
  box.querySelectorAll("[data-sstage]").forEach(btn => btn.addEventListener("click", () => {
    const want = btn.getAttribute("data-sstage");
    if (want === stswStageNow()) return;
    const sel = want === "compose" ? '#view-crosscheck .stage-tab[data-stage="stage1"]' : '#view-crosscheck .stage-tab:not([data-stage="stage1"])';
    const tab = document.querySelector(sel);
    if (tab) tab.click();                                               // the existing handler does the real switch
  }));
  const view = document.getElementById("view-crosscheck");
  if (view) new MutationObserver(stswOnState).observe(view, { attributes:true, attributeFilter:["hidden"] });
  document.querySelectorAll("#view-crosscheck .stage-tab").forEach(t => new MutationObserver(stswOnState).observe(t, { attributes:true, attributeFilter:["class"] }));
  const title = document.getElementById("pageTitle");
  if (title) new MutationObserver(stswOnState).observe(title, { childList:true, characterData:true, subtree:true });
  const body = document.getElementById("modelTableBody");
  if (body) new MutationObserver(stswOnList).observe(body, { childList:true });
  stswOnState();
}
document.addEventListener("DOMContentLoaded", initStageSwitch);

// ===== TAB SWITCHES: tab bars shown as the segmented switch =====
// For each page-level tab bar: build a switch next to the page title, mirror the old
// buttons (text, active state, hidden for non-admins), and CLICK the old button when
// the switch is clicked. The old bar keeps doing the real work.
const TSW_BARS = [
  { id:"ruleSwitch",    view:"view-rule",    bar:"#view-rule .rule-tabs",       tab:".rule-tab",  label:"Rule sections" },
  { id:"historySwitch", view:"view-history", bar:"#view-history .hist-tabs",    tab:".hist-tab",  label:"Record History stage" }
];
function tswRender(cfg){
  const view = document.getElementById(cfg.view), bar = document.querySelector(cfg.bar), box = document.getElementById(cfg.id);
  if (!view || !bar || !box) return;
  box.hidden = view.hidden;
  const tabs = Array.from(bar.querySelectorAll(cfg.tab)).filter(b => !b.hidden && getComputedStyle(b).display !== "none");
  box.innerHTML = "";
  tabs.forEach(b => {
    const seg = document.createElement("button");
    seg.type = "button";
    seg.className = "tsw-seg" + (b.classList.contains("active") ? " on" : "");
    seg.setAttribute("aria-pressed", b.classList.contains("active") ? "true" : "false");
    seg.textContent = (b.textContent || "").trim();
    if (b.title) seg.title = b.title;
    seg._src = b;
    box.appendChild(seg);
  });
}
function tswInit(cfg){
  const title = document.getElementById("pageTitle"), view = document.getElementById(cfg.view), bar = document.querySelector(cfg.bar);
  if (!title || !view || !bar || document.getElementById(cfg.id)) return;
  const box = document.createElement("div");
  box.className = "tsw"; box.id = cfg.id; box.setAttribute("role", "group"); box.setAttribute("aria-label", cfg.label); box.hidden = true;
  box.addEventListener("click", (e) => {
    const seg = e.target.closest(".tsw-seg"); if (!seg || !seg._src) return;
    if (!seg.classList.contains("on")) seg._src.click();          // the existing handler does the real switch
  });
  title.insertAdjacentElement("afterend", box);
  let t = null;
  const later = () => { clearTimeout(t); t = setTimeout(() => tswRender(cfg), 0); };
  new MutationObserver(later).observe(bar, { attributes:true, childList:true, subtree:true, characterData:true, attributeFilter:["class","hidden","style"] });
  new MutationObserver(later).observe(view, { attributes:true, attributeFilter:["hidden"] });
  new MutationObserver(later).observe(document.body, { attributes:true, attributeFilter:["class"] });   // e.g. is-admin arrives after load
  bar.classList.add("tsw-on");                                   // hide the old bar only now that the switch exists
  tswRender(cfg);
}
function initTabSwitches(){ TSW_BARS.forEach(tswInit); }
document.addEventListener("DOMContentLoaded", initTabSwitches);

// ===== MODEL LIST SORT: click a Model List header name to sort =====
// asc -> desc -> off, same as the Part Number table. The sort is applied inside visibleRows(), so it covers the
// whole list (all pages), works together with the filters, and every caller of visibleRows() sees the same order.
const ML = { col: null, dir: null };
const ML_STATUS_RANK = { "NG": 0, "Delayed": 1, "Pending": 2, "Waiting for Release": 3, "OK": 4 };   // worst first
const ML_LABEL = { suffix: "Model Suffix", buyer: "Buyer", pic: "PIC", due: "Due Date", status: "Status", checks: "Checks" };
function mlUnit(m){
  if (typeof isBP === "function" && isBP() && m.roles && typeof bpPill !== "undefined" && m.roles[bpPill] && m.roles[bpPill].method) return m.roles[bpPill].method;
  return m.method || null;
}
function mlKey(m, col){
  if (col === "suffix") return m.model_suffix;
  if (col === "buyer") return m.buyer_suffix;
  if (col === "pic") return m.pic;
  if (col === "due") return (m.due_date && m.due_date !== "\u2013") ? m.due_date : "";
  if (col === "status") { const r = ML_STATUS_RANK[m.status]; return r == null ? 9 : r; }
  if (col === "checks") { const u = mlUnit(m); return (u && u.done_n != null) ? u.done_n : ""; }
  return "";
}
function mlBlank(v){ return v == null || String(v).trim() === ""; }
function mlCmp(a, b){
  const sa = String(a).trim(), sb = String(b).trim();
  const na = Number(sa), nb = Number(sb);
  if (!isNaN(na) && !isNaN(nb)) return na === nb ? 0 : (na < nb ? -1 : 1);
  return sa.localeCompare(sb, undefined, { sensitivity: "base", numeric: true });
}
function mlSortRows(rows){
  if (!ML.col || !ML.dir) return rows;
  return rows.slice().sort(function (x, y) {
    const kx = mlKey(x, ML.col), ky = mlKey(y, ML.col);
    const bx = mlBlank(kx), by = mlBlank(ky);
    if (bx && by) return 0;
    if (bx) return 1;                       // empty values last, in BOTH directions
    if (by) return -1;
    const c = mlCmp(kx, ky);
    return ML.dir === "desc" ? -c : c;
  });
}
function visibleRows(){ return mlSortRows(visibleRowsBase()); }
function mlColOf(th){
  const ic = th.querySelector("[data-fic]");
  if (ic) { const k = ic.getAttribute("data-fic"); return ML_LABEL[k] ? k : null; }
  if (th.classList.contains("m-th")) return "checks";
  return null;
}
function mlPaintHead(){
  document.querySelectorAll("#view-crosscheck .model-table thead .ml-name").forEach(function (n) {
    const on = ML.col === n.getAttribute("data-mlsort") && !!ML.dir;
    n.classList.toggle("sorted", on);
    const ar = n.querySelector(".ml-arrow"); if (ar) ar.innerHTML = (ML.dir === "desc") ? "&#9660;" : "&#9650;";
    const th = n.closest("th"); if (th) th.setAttribute("aria-sort", on ? (ML.dir === "asc" ? "ascending" : "descending") : "none");
  });
}
function mlClick(col){
  if (ML.col === col) { ML.dir = ML.dir === "asc" ? "desc" : (ML.dir === "desc" ? null : "asc"); if (!ML.dir) ML.col = null; }
  else { ML.col = col; ML.dir = "asc"; }
  currentPage = 1;
  buildModelTable();
  mlPaintHead();
}
// Turns the label of each sortable header into a clickable name. Safe to call again and again:
// a header that already has one is skipped, so a header added later (like Checks) is picked up too.
function mlDecorate(){
  const tr = document.querySelector("#view-crosscheck .model-table thead tr"); if (!tr) return;
  Array.from(tr.children).forEach(function (th) {
    if (th.querySelector(".ml-name")) return;
    const col = mlColOf(th); if (!col) return;
    const inner = th.querySelector(".th-in"); if (!inner) return;
    let first = inner.firstChild;
    while (first && first.nodeType === 3 && !first.textContent.trim()) first = first.nextSibling;
    if (!first || (first.nodeType === 1 && first.classList.contains("th-ic"))) return;
    const wrap = document.createElement("span");
    wrap.className = "ml-name"; wrap.setAttribute("data-mlsort", col);
    wrap.setAttribute("role", "button"); wrap.tabIndex = 0;
    wrap.title = "Sort by " + ML_LABEL[col];
    inner.insertBefore(wrap, first);
    wrap.appendChild(first);                                   // the label moves inside; the filter icon stays where it was
    const ar = document.createElement("span"); ar.className = "ml-arrow"; ar.innerHTML = "&#9650;"; wrap.appendChild(ar);
    wrap.addEventListener("click", function (e) { e.stopPropagation(); mlClick(col); });
    wrap.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); mlClick(col); } });
  });
  mlPaintHead();
}
function initModelSort(){
  const tr = document.querySelector("#view-crosscheck .model-table thead tr"); if (!tr) return;
  mlDecorate();
  new MutationObserver(mlDecorate).observe(tr, { childList: true });
}
document.addEventListener("DOMContentLoaded", initModelSort);

// ===== DASHBOARD SWITCH: Compose / Crosscheck toggle next to the Dashboard title =====
// The old tabs (#view-dashboard .stage-tab) stay in the page, hidden, and keep doing the real work.
// This switch only CLICKS them, then mirrors the result and shows the delayed count of each stage
// for the team pill and 'Show only mine' you have on.
function dswStage(){ return (typeof dashStage === "string") ? dashStage : "crosscheck"; }
function dswCount(stage){
  if (typeof DASH === "undefined" || !DASH || !Array.isArray(DASH.items)) return null;
  const mine = (typeof dashMine !== "undefined") && !!dashMine;
  const team = (typeof dashTeam === "string") ? dashTeam : "ALL";
  const c = { pending:0, delayed:0 };
  DASH.items.forEach(function (i) {
    if (i.s !== stage || (mine && !i.mine) || (team !== "ALL" && i.t !== team)) return;
    if (i.st === "Delayed") c.delayed++; else if (i.st === "Pending") c.pending++;
  });
  return c;
}
function dswRender(){
  const box = document.getElementById("dashSwitch"), view = document.getElementById("view-dashboard");
  if (!box || !view) return;
  box.hidden = view.hidden;
  if (box.hidden) return;
  const now = dswStage();
  [["compose", "Compose: BOMs still being worked on"], ["crosscheck", "Crosscheck: released BOMs waiting for a second check"]].forEach(function (x) {
    const st = x[0], btn = box.querySelector('[data-dsw="' + st + '"]'); if (!btn) return;
    btn.classList.toggle("on", st === now);
    btn.setAttribute("aria-pressed", st === now ? "true" : "false");
    const c = dswCount(st);
    btn.querySelector(".stsw-d").textContent = (c && c.delayed) ? (c.delayed + " delayed") : "";
    btn.title = x[1] + (c ? "\n" + c.pending + " pending \u00B7 " + c.delayed + " delayed" : "");
  });
}
function initDashSwitch(){
  const title = document.getElementById("pageTitle"), view = document.getElementById("view-dashboard");
  const bar = view && view.querySelector(".dash-head .stage-tabs");
  if (!title || !view || !bar || document.getElementById("dashSwitch")) return;
  const box = document.createElement("div");
  box.className = "stsw"; box.id = "dashSwitch"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "Dashboard stage"); box.hidden = true;
  box.innerHTML = '<button type="button" class="stsw-seg" data-dsw="compose"><span class="stsw-t">Compose</span><span class="stsw-d"></span></button>' +
                  '<button type="button" class="stsw-seg" data-dsw="crosscheck"><span class="stsw-t">Crosscheck</span><span class="stsw-d"></span></button>';
  box.addEventListener("click", function (e) {
    const seg = e.target.closest("[data-dsw]"); if (!seg) return;
    const want = seg.getAttribute("data-dsw");
    if (want === dswStage()) return;
    const tab = bar.querySelector('[data-dstage="' + want + '"]');
    if (tab) tab.click();                                             // the dashboard's own handler does the real switch
  });
  title.insertAdjacentElement("afterend", box);
  let t = null;
  const later = function () { clearTimeout(t); t = setTimeout(dswRender, 0); };
  new MutationObserver(later).observe(bar, { attributes:true, subtree:true, attributeFilter:["class"] });
  new MutationObserver(later).observe(view, { attributes:true, attributeFilter:["hidden"] });
  const pills = document.getElementById("dashTeamPills");      // re-drawn on every dashboard render (data, team, mine)
  if (pills) new MutationObserver(later).observe(pills, { childList:true });
  const upd = document.getElementById("dashUpdated");
  if (upd) new MutationObserver(later).observe(upd, { childList:true, characterData:true, subtree:true });
  bar.classList.add("dsw-on"); view.classList.add("dsw-ready");  // hide the old tabs only now that the switch exists
  dswRender();
}
document.addEventListener("DOMContentLoaded", initDashSwitch);
// ===== DASHBOARD v2 (Team progress) =====
// Draws the new dashboard. It re-declares renderDashboard / loadDashboard / initDashboard (the later declaration wins),
// so the old dashboard code above stays in the file but is no longer used.
// Heru's Method filter keeps working: methods.js wraps renderDashboard and re-maps DASH.items before it runs.
// Every number is a button: clicking it fills the "Models" list at the bottom with the models behind it.
const DP_STAGES = ["compose", "crosscheck"];
const DP_STAGE_NAME = { compose: "Compose", crosscheck: "Crosscheck" };
const DP_COL = { del: "#e07020", pen: "#9298a0", ok: "#0d9488", ng: "#b40e4d", open: "#30304b" };
let dpStage = (function () { const v = localStorage.getItem("prismDpStage"); return (v === "compose" || v === "crosscheck") ? v : "ALL"; })();
let dpTeam = "ALL";
let dpSel = null;                       // what the Models list shows (set by clicking a number); null = delayed models
let dpPicAll = false, dpListAll = false;
let DP_TREND = null;                    // { rows } from /api/snapshot, or null when it is not reachable

function dpQ(s) { return document.querySelector(s); }
function dpN(n) { return Number(n || 0).toLocaleString("en-US"); }
function dpA(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function dpKey(st) { const s = String(st || ""); return (s === "OK" || s === "NG" || s === "Delayed") ? s : "Pending"; }
function dpToday() { return (DASH && DASH.today) ? DASH.today : ymd(new Date()); }
function dpDue(i) { return (i.due && /^\d{4}-\d{2}-\d{2}/.test(i.due)) ? String(i.due).slice(0, 10) : ""; }
function dpDaysLate(i) { const d = dpDue(i); if (!d) return 0; const n = Math.round((Date.parse(dpToday()) - Date.parse(d)) / 86400000); return n > 0 ? n : 0; }
function dpIsOpen(i) { const k = dpKey(i.st); return k === "Pending" || k === "Delayed"; }
function dpIsDone(i) { return i.st === "OK" || i.st === "NG"; }
function dpPicNames(pic) { const a = String(pic || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean).map(picName); return a.length ? a : ["Unassigned"]; }
function dpTeamName(t) { return TEAM_TITLE[t] || t; }

// Monday..Sunday of the week that contains today (ISO week), same rule as before.
function dpWeek() {
  const t = dpToday(), p = t.split("-").map(Number);
  const day = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  const mon = new Date(day); mon.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  const sun = new Date(mon); sun.setUTCDate(mon.getUTCDate() + 6);
  const thu = new Date(mon); thu.setUTCDate(mon.getUTCDate() + 3);
  const jan1 = new Date(Date.UTC(thu.getUTCFullYear(), 0, 1));
  const wk = 1 + Math.floor(Math.round((thu - jan1) / 86400000) / 7);
  const iso = function (x) { return x.getUTCFullYear() + "-" + String(x.getUTCMonth() + 1).padStart(2, "0") + "-" + String(x.getUTCDate()).padStart(2, "0"); };
  const fmt = function (x) { return MONTHS[x.getUTCMonth()].slice(0, 3) + " " + x.getUTCDate(); };
  return { start: iso(mon), end: iso(sun), today: t, label: thu.getUTCFullYear() + " W" + String(wk).padStart(2, "0"), range: fmt(mon) + " \u2013 " + fmt(sun) };
}
// Items under the page filters (stage, team, Show only mine). Waiting for Release is left out, like before.
function dpBase(ignoreStage, ignoreTeam) {
  const all = (DASH && DASH.items) || [];
  return all.filter(function (i) {
    return i.st !== "Waiting for Release" && (ignoreStage || dpStage === "ALL" || i.s === dpStage) && (ignoreTeam || dpTeam === "ALL" || i.t === dpTeam) && (!dashMine || i.mine);
  });
}
// "Recorded this week" = finished (OK or NG) and recorded within Monday..Sunday.
function dpRecWeek(i, w) { return dpIsDone(i) && !!i.rl && i.rl >= w.start && i.rl <= w.end; }
function dpInWeek(d, w) { return !!d && d >= w.start && d <= w.end; }
// A model due this week: recorded on or before its due date = ok, recorded after (or overdue and not recorded) = late, else still waiting.
function dpOnTime(i, w) {
  const d = dpDue(i);
  if (i.rf) return i.rf <= d ? "ok" : "late";
  return d < w.today ? "late" : "wait";
}
function dpWaiting(i) { const m = i.mt; return dpIsOpen(i) && !!m && !!m.s && m.s !== "none" && !m.c; }
// The server adds the record dates. If finished items exist but none has a date, the server patch is not running yet.
function dpDatesMissing() {
  const all = (DASH && DASH.items) || [];
  return all.some(dpIsDone) && !all.some(function (i) { return !!i.rf; });
}

// ---- a clickable number: opens the Models list below ----
function dpSelStr(sel) { return Object.keys(sel).map(function (k) { return k + "=" + encodeURIComponent(sel[k]); }).join(";"); }
function dpParseSel(s) { const o = {}; String(s || "").split(";").forEach(function (p) { const k = p.indexOf("="); if (k > 0) o[p.slice(0, k)] = decodeURIComponent(p.slice(k + 1)); }); return o; }
function dpNum(n, sel, cls, text) {
  const t = text != null ? text : dpN(n);
  if (!n) return '<span class="' + (cls || "") + ' zero">' + t + "</span>";
  return '<button type="button" class="' + (cls || "") + '" data-dpsel="' + dpA(dpSelStr(sel)) + '" title="Show these models">' + t + "</button>";
}
function dpBar(parts) {
  const tot = parts.reduce(function (a, p) { return a + p[0]; }, 0);
  return '<div class="dp-mini">' + (tot ? parts.filter(function (p) { return p[0] > 0; }).map(function (p) { return '<i style="width:' + (p[0] * 100 / tot).toFixed(1) + "%;background:" + p[1] + '"></i>'; }).join("") : "") + "</div>";
}
function dpSafe(name, fn) { try { fn(); } catch (e) { console.error("[dashboard] " + name, e); } }

// ---- header: stage switch, team pills, subtitle ----
function dpRenderHead(w) {
  const base = dpBase(true, false), c = { ALL: 0, compose: 0, crosscheck: 0 };
  base.forEach(function (i) { if (dpKey(i.st) === "Delayed") { c.ALL++; if (c[i.s] != null) c[i.s]++; } });
  document.querySelectorAll("#dpStage [data-dpstage]").forEach(function (b) {
    const k = b.getAttribute("data-dpstage");
    b.classList.toggle("on", k === dpStage); b.setAttribute("aria-pressed", k === dpStage ? "true" : "false");
    const d = b.querySelector(".stsw-d"); if (d) d.textContent = c[k] ? (c[k] + " delayed") : "";
    b.title = (k === "ALL" ? "Compose and Crosscheck together" : k === "compose" ? "Compose: BOMs still being worked on" : "Crosscheck: released BOMs waiting for a second check") + "\n" + dpN(c[k]) + " delayed";
  });
  const tp = dpQ("#dpTeams");
  if (tp) tp.innerHTML = ["ALL"].concat(DASH_TEAMS).map(function (t) { return '<button type="button" class="dp-pill' + (dpTeam === t ? " active" : "") + '" data-dpteam="' + t + '" aria-pressed="' + (dpTeam === t) + '">' + (t === "ALL" ? "All teams" : dpTeamName(t)) + "</button>"; }).join("");
  const mine = dpQ("#dashMine"); if (mine) mine.checked = !!dashMine;
  const sub = dpQ("#dpSub"); if (sub) sub.textContent = "Week " + w.label.slice(6) + " \u00B7 " + w.range + " \u00B7 every number opens the models behind it";
}

// ---- Open work by stage ----
function dpRenderStages(w) {
  const box = dpQ("#dpStages"); if (!box) return;
  const base = dpBase(true, false);
  const card = function (st) {
    const it = base.filter(function (i) { return i.s === st; });
    const del = it.filter(function (i) { return dpKey(i.st) === "Delayed"; }).length, pen = it.filter(function (i) { return dpKey(i.st) === "Pending"; }).length;
    const dim = (dpStage !== "ALL" && dpStage !== st) ? " dim" : "";
    return '<div class="dp-stage' + dim + '"><div class="dp-lbl">' + DP_STAGE_NAME[st] + '</div><div class="dp-big">' + dpNum(del + pen, { stage: st, status: "OPEN" }) + "</div>" +
      "<div>" + dpNum(del, { stage: st, status: "Delayed" }, "dp-tag del", dpN(del) + " delayed") + dpNum(pen, { stage: st, status: "Pending" }, "dp-tag pen", dpN(pen) + " pending") + "</div>" +
      dpBar([[del, DP_COL.del], [pen, DP_COL.pen]]) + "</div>";
  };
  const rec = dpBase(false, false).filter(function (i) { return dpRecWeek(i, w); });
  const ok = rec.filter(function (i) { return i.st === "OK"; }).length, ng = rec.length - ok;
  const missing = dpDatesMissing();
  const recCard = '<div class="dp-stage"><div class="dp-lbl">Recorded this week</div><div class="dp-big">' + (missing ? '<span class="dp-zero" title="Restart the server so it can send the recorded dates">\u2013</span>' : dpNum(rec.length, { rec: "week" })) + "</div>" +
    "<div>" + (missing ? '<span class="dp-tag pen">needs the server update</span>' : dpNum(ok, { rec: "week", result: "OK" }, "dp-tag ok", dpN(ok) + " OK") + dpNum(ng, { rec: "week", result: "NG" }, "dp-tag ng", dpN(ng) + " NG")) + "</div>" +
    dpBar(missing ? [] : [[ok, DP_COL.ok], [ng, DP_COL.ng]]) + "</div>";
  box.innerHTML = card("compose") + card("crosscheck") + recCard;
  const hint = dpQ("#dpStageHint");
  if (hint) {
    const waiting = ((DASH && DASH.items) || []).filter(function (i) { return i.st === "Waiting for Release" && (dpTeam === "ALL" || i.t === dpTeam) && (!dashMine || i.mine); }).length;
    hint.textContent = "open = pending + delayed" + (waiting ? " \u00B7 " + dpN(waiting) + " waiting for release not counted" : "");
  }
}

// ---- This week ----
function dpRenderKpis(w) {
  const box = dpQ("#dpKpis"); if (!box) return;
  const items = dpBase(false, false), all = dpStage === "ALL";
  const due = items.filter(function (i) { return dpInWeek(dpDue(i), w); });
  const per = { compose: { due: 0, ok: 0, late: 0 }, crosscheck: { due: 0, ok: 0, late: 0 } };
  let ok = 0, late = 0;
  due.forEach(function (i) { const r = dpOnTime(i, w), p = per[i.s]; if (p) p.due++; if (r === "ok") { ok++; if (p) p.ok++; } else if (r === "late") { late++; if (p) p.late++; } });
  const rec = items.filter(function (i) { return dpRecWeek(i, w); });
  const recOk = rec.filter(function (i) { return i.st === "OK"; }).length;
  const del = items.filter(function (i) { return dpKey(i.st) === "Delayed"; });
  const delBy = { compose: 0, crosscheck: 0 }; del.forEach(function (i) { if (delBy[i.s] != null) delBy[i.s]++; });
  const decided = ok + late, missing = dpDatesMissing();
  const pc = function (p) { const d = p.ok + p.late; return d ? Math.round(p.ok * 100 / d) + "%" : "\u2013"; };
  const split = function (a, b) { return DP_STAGE_NAME.compose + " " + a + " \u00B7 " + DP_STAGE_NAME.crosscheck + " " + b; };
  const k = function (tone, label, val, sub) { return '<div class="dp-k dp-k-' + tone + '"><div class="dp-k-l"><i></i>' + label + '</div><div class="dp-k-v">' + val + '</div><div class="dp-k-s">' + sub + "</div></div>"; };
  box.innerHTML =
    k("slate", "Due this week", dpNum(due.length, { due: "week" }), all ? split(dpN(per.compose.due), dpN(per.crosscheck.due)) : "") +
    k("teal", "Recorded", missing ? '<span class="dp-zero">\u2013</span>' : dpNum(rec.length, { rec: "week" }), missing ? "restart the server to load the dates" : (dpN(recOk) + " OK \u00B7 " + dpN(rec.length - recOk) + " NG")) +
    k("indigo", "On time", (missing || !decided) ? '<span class="dp-zero">\u2013</span>' : dpNum(late ? 1 : 0, { due: "week", late: "1" }, "", Math.round(ok * 100 / decided) + "%").replace('title="Show these models"', 'title="Show the late ones (' + late + ')"'),
      missing ? "needs the recorded dates" : (!decided ? "nothing decided yet" : (all ? split(pc(per.compose), pc(per.crosscheck)) : (dpN(ok) + " of " + dpN(decided) + " decided")))) +
    k("orange", "Delayed now", dpNum(del.length, { status: "Delayed" }), all ? split(dpN(delBy.compose), dpN(delBy.crosscheck)) : "");
  const hint = dpQ("#dpWeekHint"); if (hint) hint.textContent = w.label + " \u00B7 " + w.range;
}

// ---- Trend (from the daily snapshot) ----
function dpRenderTrend() {
  const box = dpQ("#dpTrend"), ttl = dpQ("#dpTrendTitle"); if (!box) return;
  if (!DP_TREND) { box.innerHTML = '<div class="dp-empty"><b>Trend not available yet.</b><br>The daily snapshot could not be reached. Check <code>/api/snapshot/status</code>.</div>'; return; }
  const by = {};
  DP_TREND.rows.forEach(function (r) {
    if ((dpStage !== "ALL" && r.stage !== dpStage) || (dpTeam !== "ALL" && r.team !== dpTeam)) return;
    const e = by[r.date] || (by[r.date] = { open: 0, delayed: 0 });
    e.open += (r.pending || 0) + (r.delayed || 0); e.delayed += (r.delayed || 0);
  });
  const days = Object.keys(by).sort();
  if (days.length < 2) {
    if (ttl) ttl.textContent = "Open work over time";
    box.innerHTML = '<div class="dp-empty"><b>Collecting data.</b><br>' + (days.length ? "First day saved: " + days[0] + ". The line appears from the next day." : "The first daily snapshot is saved about a minute after the server starts, then every hour.") + "</div>";
    return;
  }
  const W = 560, H = 160, L = 40, R = 14, T = 12, B = 24;
  const d0 = Date.parse(days[0]), d1 = Date.parse(days[days.length - 1]);
  const span = Math.max(1, (d1 - d0) / 86400000);
  const maxV = Math.max(1, Math.max.apply(null, days.map(function (d) { return by[d].open; })));
  let stp = 1, k = 1, found = false;
  while (!found) { [1, 2, 5].forEach(function (c) { if (!found && Math.ceil(maxV / (c * k)) <= 5) { stp = c * k; found = true; } }); if (!found) k *= 10; }
  const top = Math.ceil(maxV / stp) * stp;
  const X = function (d) { return L + ((Date.parse(d) - d0) / 86400000 / span) * (W - L - R); };
  const Y = function (v) { return T + (1 - v / top) * (H - T - B); };
  const fmt = function (d) { const p = d.split("-"); return MONTHS[+p[1] - 1].slice(0, 3) + " " + (+p[2]); };
  let grid = "";
  for (let v = 0; v <= top; v += stp) grid += '<line x1="' + L + '" y1="' + Y(v).toFixed(1) + '" x2="' + (W - R) + '" y2="' + Y(v).toFixed(1) + '" stroke="#eef0f3"/><text x="' + (L - 6) + '" y="' + (Y(v) + 3).toFixed(1) + '" text-anchor="end">' + dpN(v) + "</text>";
  let xl = "";
  for (let t = 0; t <= 4; t++) { const dd = new Date(d0 + (d1 - d0) * t / 4).toISOString().slice(0, 10); xl += '<text x="' + (L + (W - L - R) * t / 4).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (t === 0 ? "start" : t === 4 ? "end" : "middle") + '">' + fmt(dd) + "</text>"; }
  const pts = function (f) { return days.map(function (d) { return X(d).toFixed(1) + "," + Y(by[d][f]).toFixed(1); }).join(" "); };
  const last = days[days.length - 1];
  const dots = days.map(function (d) { return '<circle cx="' + X(d).toFixed(1) + '" cy="' + Y(by[d].open).toFixed(1) + '" r="6" fill="transparent"><title>' + fmt(d) + ": open " + dpN(by[d].open) + ", delayed " + dpN(by[d].delayed) + "</title></circle>"; }).join("");
  box.innerHTML = '<svg class="dp-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Open and delayed work over time">' + grid + xl +
    '<polyline fill="none" stroke="' + DP_COL.open + '" stroke-width="2.5" stroke-linejoin="round" points="' + pts("open") + '"/>' +
    '<polyline fill="none" stroke="' + DP_COL.del + '" stroke-width="2.5" stroke-linejoin="round" points="' + pts("delayed") + '"/>' +
    '<circle cx="' + X(last).toFixed(1) + '" cy="' + Y(by[last].open).toFixed(1) + '" r="3.5" fill="' + DP_COL.open + '"/><circle cx="' + X(last).toFixed(1) + '" cy="' + Y(by[last].delayed).toFixed(1) + '" r="3.5" fill="' + DP_COL.del + '"/>' + dots + "</svg>" +
    '<div class="dp-legend"><span><i style="background:' + DP_COL.open + '"></i>Open (pending + delayed): ' + dpN(by[last].open) + '</span><span><i style="background:' + DP_COL.del + '"></i>Delayed: ' + dpN(by[last].delayed) + "</span>" + (dashMine ? "<span>Shows everyone's work (the daily snapshot is not split by person)</span>" : "") + "</div>";
  if (ttl) ttl.textContent = "Open work over " + (Math.round(span) + 1) + " days";
}

// ---- Workload by PIC ----
function dpRenderPic() {
  const box = dpQ("#dpPic"); if (!box) return;
  const items = dpBase(false, false).filter(dpIsOpen), by = {};
  items.forEach(function (i) {
    dpPicNames(i.pic).forEach(function (n) {
      const e = by[n] || (by[n] = { name: n, teams: [], compose: 0, crosscheck: 0, delayed: 0, pending: 0 });
      if (e.teams.indexOf(i.t) < 0) e.teams.push(i.t);
      if (e[i.s] != null) e[i.s]++;
      if (dpKey(i.st) === "Delayed") e.delayed++; else e.pending++;
    });
  });
  const rows = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return (b.delayed + b.pending) - (a.delayed + a.pending) || a.name.localeCompare(b.name); });
  if (!rows.length) { box.innerHTML = '<div class="dp-empty">No open work here &#10003;</div>'; return; }
  const shown = dpPicAll ? rows : rows.slice(0, 8), max = rows[0].delayed + rows[0].pending;
  const cols = dpStage === "ALL" ? DP_STAGES : [dpStage];
  const stageSel = dpStage === "ALL" ? {} : { stage: dpStage };
  box.innerHTML = '<table class="dp-tbl"><thead><tr><th>PIC</th><th class="l">Team</th>' + cols.map(function (c) { return "<th>" + DP_STAGE_NAME[c] + "</th>"; }).join("") + "<th>Delayed</th><th></th></tr></thead><tbody>" +
    shown.map(function (e) {
      const sel = Object.assign({ pic: e.name, status: "OPEN" }, stageSel);
      return '<tr data-dpsel="' + dpA(dpSelStr(sel)) + '" tabindex="0" title="Show this person\'s open models"><td class="nm' + (e.name === "Unassigned" ? " un" : "") + '">' + dpA(e.name) + '</td><td class="l">' + DASH_TEAMS.filter(function (t) { return e.teams.indexOf(t) >= 0; }).map(function (t) { return '<span class="dp-tt">' + dpTeamName(t) + "</span>"; }).join("") + "</td>" +
        cols.map(function (c) { return "<td>" + dpN(e[c]) + "</td>"; }).join("") + '<td class="dl">' + dpN(e.delayed) + '</td><td><div class="dp-bar" title="' + dpN(e.delayed) + " delayed, " + dpN(e.pending) + ' pending">' +
        '<i style="width:' + (e.delayed * 100 / max).toFixed(1) + "%;background:" + DP_COL.del + '"></i><i style="width:' + (e.pending * 100 / max).toFixed(1) + "%;background:" + DP_COL.pen + '"></i></div></td></tr>';
    }).join("") + "</tbody></table>" +
    '<div class="dash-legend-row dp-legend"><span><i style="background:' + DP_COL.del + '"></i>Delayed</span><span><i style="background:' + DP_COL.pen + '"></i>Pending</span></div>' +
    (rows.length > 8 ? '<div class="dash-more"><button type="button" id="dpPicMore">' + (dpPicAll ? "Show top 8" : "Show all " + rows.length) + "</button></div>" : "");
}

// ---- By team (this week) ----
function dpRenderTeams(w) {
  const box = dpQ("#dpTeamRows"); if (!box) return;
  const items = dpBase(false, true);
  let html = '<div class="dp-trow head"><span>Team</span><span>Recorded</span><span>Open</span><span>Delayed</span><span>Done this week</span></div>';
  DASH_TEAMS.forEach(function (t) {
    const it = items.filter(function (i) { return i.t === t; });
    const rec = it.filter(function (i) { return dpRecWeek(i, w); }).length;
    const open = it.filter(function (i) { return dpIsOpen(i) && dpDue(i) && dpDue(i) <= w.end; });
    const del = open.filter(function (i) { return dpKey(i.st) === "Delayed"; }).length;
    const tot = rec + open.length, pct = tot ? Math.round(rec * 100 / tot) : 0;
    const n = function (v, sel) { return v ? '<button type="button" class="dp-n" data-dpsel="' + dpA(dpSelStr(sel)) + '" title="Show these models">' + dpN(v) + "</button>" : '<span class="dp-zero">0</span>'; };
    html += '<div class="dp-trow' + (dpTeam === t ? " on" : "") + '"><b>' + dpTeamName(t) + '</b><span class="num">' + n(rec, { team: t, rec: "week" }) + '</span><span class="num">' + n(open.length, { team: t, status: "OPEN", dueBy: "week" }) + '</span><span class="num">' + n(del, { team: t, status: "Delayed", dueBy: "week" }) + "</span>" +
      '<span class="pc" title="' + dpN(rec) + " recorded this week, " + dpN(open.length) + ' still open and due by Sunday (overdue included)"><div class="dp-bar"><i style="width:' + pct + "%;background:" + DP_COL.ok + '"></i></div><em>' + pct + "%</em></span></div>";
  });
  box.innerHTML = html;
}

// ---- Waiting for judgement (Automation done, Manual not done) ----
function dpRenderWait() {
  const box = dpQ("#dpWait"); if (!box) return;
  const items = dpBase(true, false).filter(dpWaiting), c = { compose: 0, crosscheck: 0 };
  items.forEach(function (i) { if (c[i.s] != null) c[i.s]++; });
  box.innerHTML = '<div class="dp-wait">' + DP_STAGES.map(function (s) {
    const dim = (dpStage !== "ALL" && dpStage !== s) ? ' style="opacity:.45"' : "";
    return "<span" + dim + ">" + dpNum(c[s], { wait: "1", stage: s }, "dp-tag del", DP_STAGE_NAME[s] + " " + dpN(c[s])) + "</span>";
  }).join("") + "</div>";
}

// ---- Models list (what the clicked number stands for) ----
function dpMatch(i, s, w) {
  if (s.stage && i.s !== s.stage) return false;
  if (s.team && i.t !== s.team) return false;
  const k = dpKey(i.st);
  if (s.status === "OPEN" && k !== "Pending" && k !== "Delayed") return false;
  if (s.status === "Delayed" && k !== "Delayed") return false;
  if (s.status === "Pending" && k !== "Pending") return false;
  if (s.result && i.st !== s.result) return false;
  if (s.rec === "week" && !dpRecWeek(i, w)) return false;
  if (s.due === "week" && !dpInWeek(dpDue(i), w)) return false;
  if (s.dueBy === "week") { const d = dpDue(i); if (!d || d > w.end) return false; }
  if (s.late === "1" && dpOnTime(i, w) !== "late") return false;
  if (s.wait === "1" && !dpWaiting(i)) return false;
  if (s.pic && dpPicNames(i.pic).indexOf(s.pic) < 0) return false;
  return true;
}
function dpSelTitle(s) {
  let what = s.wait ? "Waiting for judgement" : s.late ? "Late this week" : s.rec === "week" ? (s.result ? "Recorded " + s.result + " this week" : "Recorded this week") :
    s.due === "week" ? "Due this week" : s.dueBy === "week" ? (s.status === "Delayed" ? "Delayed, due by Sunday" : "Open, due by Sunday") :
    s.status === "Delayed" ? "Delayed" : s.status === "Pending" ? "Pending" : s.status === "OPEN" ? "Open" : "Models";
  const ctx = [];
  if (s.stage) ctx.push(DP_STAGE_NAME[s.stage]);
  if (s.team) ctx.push(dpTeamName(s.team));
  if (s.pic) ctx.push(s.pic);
  return what + (ctx.length ? " \u00B7 " + ctx.join(" \u00B7 ") : "");
}
function dpGroup(list) {
  const by = {};
  list.forEach(function (i) {
    const g = by[i.m] || (by[i.m] = { m: i.m, s: i.s, teams: [], pics: [], due: "", late: 0, rl: "" });
    if (g.teams.indexOf(i.t) < 0) g.teams.push(i.t);
    dpPicNames(i.pic).forEach(function (n) { if (g.pics.indexOf(n) < 0) g.pics.push(n); });
    const d = dpDue(i); if (d && (!g.due || d < g.due)) g.due = d;
    const l = dpDaysLate(i); if (l > g.late) g.late = l;
    if (i.rl && i.rl > g.rl) g.rl = i.rl;
  });
  return Object.keys(by).map(function (k) {
    const g = by[k]; g.teams = DASH_TEAMS.filter(function (t) { return g.teams.indexOf(t) >= 0; });
    if (g.pics.length > 1) g.pics = g.pics.filter(function (n) { return n !== "Unassigned"; });
    return g;
  });
}
function dpRenderList(w) {
  const box = dpQ("#dpList"); if (!box) return;
  const s = dpSel || { status: "Delayed" };
  const pool = dpBase(!!s.stage, !!s.team).filter(function (i) { return dpMatch(i, s, w); });
  const showRec = s.rec === "week";
  const groups = dpGroup(pool).sort(function (a, b) { return showRec ? String(b.rl).localeCompare(String(a.rl)) || a.m.localeCompare(b.m) : (b.late - a.late) || String(a.due).localeCompare(String(b.due)) || a.m.localeCompare(b.m); });
  const ttl = dpQ("#dpListTitle"), cnt = dpQ("#dpListCnt"), chip = dpQ("#dpListChip");
  if (ttl) ttl.textContent = dpSelTitle(s) + " models";
  if (cnt) cnt.textContent = groups.length;
  if (chip) chip.innerHTML = dpSel ? '<span class="dash-chip">Back to delayed <button type="button" id="dpReset" title="Back to delayed models">&times;</button></span>' : "";
  if (!groups.length) { box.innerHTML = '<div class="dp-empty">No models here &#10003;</div>'; return; }
  const shown = dpListAll ? groups : groups.slice(0, 25), maxLate = Math.max(1, Math.max.apply(null, groups.map(function (g) { return g.late; })));
  const stageCol = dpStage === "ALL" && !s.stage;
  box.innerHTML = '<div class="dash-tbl-wrap"><table class="dash-tbl"><thead><tr><th>Model</th>' + (stageCol ? "<th>Stage</th>" : "") + "<th>Teams</th><th>PIC</th><th>Due</th><th>" + (showRec ? "Recorded" : "Days late") + "</th></tr></thead><tbody>" +
    shown.map(function (g) {
      return '<tr data-gm="' + dpA(g.m) + '" data-gs="' + g.s + '" data-gt="' + (g.teams[0] || "") + '"><td>' + dpA(g.m) + "</td>" + (stageCol ? "<td>" + (DP_STAGE_NAME[g.s] || g.s) + "</td>" : "") +
        "<td>" + g.teams.map(function (t) { return '<span class="dp-tt" data-gtag="' + t + '" title="Open ' + dpTeamName(t) + '">' + dpTeamName(t) + "</span>"; }).join("") + "</td>" +
        "<td>" + g.pics.map(function (n) { return n === "Unassigned" ? '<span class="rt-blank">Unassigned</span>' : dpA(n); }).join(", ") + "</td><td>" + dpA(g.due || "\u2013") + "</td>" +
        "<td>" + (showRec ? dpA(g.rl || "\u2013") : (g.late ? '<span class="dp-late"><i style="width:' + Math.max(4, g.late * 60 / maxLate).toFixed(0) + 'px"></i><b>' + g.late + "</b></span>" : '<span class="rt-blank">\u2013</span>')) + "</td></tr>";
    }).join("") + "</tbody></table></div>" +
    (groups.length > 25 ? '<div class="dash-more"><button type="button" id="dpListMore">' + (dpListAll ? "Show top 25" : "Show all " + groups.length) + "</button></div>" : "");
}

// ---- glue ----
function renderDashboard() {
  if (!DASH) return;
  const w = dpWeek();
  dpSafe("head", function () { dpRenderHead(w); });
  dpSafe("stages", function () { dpRenderStages(w); });
  dpSafe("kpis", function () { dpRenderKpis(w); });
  dpSafe("trend", function () { dpRenderTrend(); });
  dpSafe("pic", function () { dpRenderPic(); });
  dpSafe("teams", function () { dpRenderTeams(w); });
  dpSafe("wait", function () { dpRenderWait(); });
  dpSafe("list", function () { dpRenderList(w); });
  dpSafe("gaps", function () { if (typeof renderDashGaps === "function") renderDashGaps(); });
}
async function dpLoadTrend() {
  try { const r = await api("GET", "/api/snapshot?days=84"); DP_TREND = (r && r.ok !== false && r.db !== false && Array.isArray(r.rows)) ? { rows: r.rows } : null; }
  catch (e) { DP_TREND = null; }
  dpSafe("trend", dpRenderTrend);
}
async function loadDashboard(fresh) {
  const upd = dpQ("#dashUpdated");
  if (!DB_ON) { const b = dpQ("#dpStages"); if (b) b.innerHTML = '<div class="dp-empty">The dashboard needs the database connected.</div>'; return; }
  if (upd) upd.textContent = "Loading\u2026";
  const res = await api("GET", "/api/dashboard" + (fresh ? "?fresh=1" : ""));
  if (!res || res.ok === false) { if (upd) upd.textContent = ""; showToast(res && res.error ? res.error : "Could not load the dashboard.", false); return; }
  DASH = res;
  if (upd) upd.textContent = res.generated_at ? ("Updated " + res.generated_at) : "";
  renderDashboard();
  await dpLoadTrend();
  try { window.dispatchEvent(new CustomEvent("prism:dashboard-ready")); } catch (_) {}  // v3.67
}
function dpResetViews() { dpPicAll = false; dpListAll = false; }
function initDashboard() {
  const view = dpQ("#view-dashboard"); if (!view) return;
  const mine = dpQ("#dashMine");
  if (mine) { mine.checked = dashMine; mine.addEventListener("change", function () { dashMine = mine.checked; localStorage.setItem("prismDashMine", dashMine ? "1" : "0"); dpResetViews(); renderDashboard(); }); }
  const rf = dpQ("#dashRefresh"); if (rf) rf.addEventListener("click", function () { loadDashboard(true); });
  view.addEventListener("click", function (e) {
    const st = e.target.closest("[data-dpstage]");
    if (st) { dpStage = st.getAttribute("data-dpstage"); localStorage.setItem("prismDpStage", dpStage); dpResetViews(); renderDashboard(); return; }
    const tm = e.target.closest("[data-dpteam]");
    if (tm) { dpTeam = tm.getAttribute("data-dpteam"); dpResetViews(); renderDashboard(); return; }
    const gtag = e.target.closest("[data-gtag]");
    if (gtag) { e.stopPropagation(); const tr = gtag.closest("tr"); if (tr) dashGo(gtag.getAttribute("data-gtag"), tr.getAttribute("data-gs"), { model: tr.getAttribute("data-gm") }); return; }
    const sel = e.target.closest("[data-dpsel]");
    if (sel) { dpSel = dpParseSel(sel.getAttribute("data-dpsel")); dpListAll = false; dpSafe("list", function () { dpRenderList(dpWeek()); }); const card = dpQ("#dpListCard"); if (card && card.scrollIntoView) card.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    if (e.target.closest("#dpReset")) { dpSel = null; dpListAll = false; dpSafe("list", function () { dpRenderList(dpWeek()); }); return; }
    if (e.target.closest("#dpPicMore")) { dpPicAll = !dpPicAll; dpSafe("pic", dpRenderPic); return; }
    if (e.target.closest("#dpListMore")) { dpListAll = !dpListAll; dpSafe("list", function () { dpRenderList(dpWeek()); }); return; }
    const row = e.target.closest("tr[data-gm]");
    if (row) dashGo(row.getAttribute("data-gt"), row.getAttribute("data-gs"), { model: row.getAttribute("data-gm") });
  });
  view.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    const sel = e.target.closest("tr[data-dpsel]"); if (!sel) return;
    e.preventDefault(); sel.click();
  });
  showView("dashboard");                // PRISM opens on the dashboard
  loadDashboard(false);
}
// ===== end dashboard v2 =====
// ---------- WIRE-UP ----------
document.addEventListener("DOMContentLoaded", async ()=>{
  orInit();
  initSidebarCollapse();
  // Resolve who is using the app first, so every action this session is
  // stamped with the real SSO username instead of a placeholder.
  await initIdentity();
  await initAccess();
  await loadAll();
  buildModelTable(); refreshNotifications();
  const first=visibleRows(); if(first.length) selectModel(first[0]);
  initModelMasterUI();
  initFeedback();
  loadFeedbackCount();
  setInterval(loadFeedbackCount, 120000);
    startModelLiveRefresh();
  document.querySelectorAll(".nav-item").forEach(item=> item.addEventListener("click",(e)=>{ e.preventDefault(); const action=item.getAttribute("data-action"); if(action==="sync"){ openSync(); return; } if(action==="pic"){ openPic("compose"); return; } const view=item.getAttribute("data-view"); setActiveNav(item); if(view==="crosscheck"){ showView("crosscheck"); setTeam(item.getAttribute("data-role")||"LABEL"); } else if(view==="dashboard"){ showView("dashboard"); loadDashboard(false); } else if(view==="history"){ showView("history"); loadHistory(); } else if(view==="rule"){ showView("rule"); setRuleTab(localStorage.getItem("prismRuleTab")||"part"); } else if(view==="settings"){ showView("settings"); renderSettings(); } else if(view==="feedback"){ showView("feedback"); loadAdminFeedback(); } else { document.getElementById("placeholderTitle").textContent=item.getAttribute("data-label")||"Coming soon"; showView("placeholder"); } }));
  document.querySelectorAll('#view-crosscheck .stage-tab').forEach(tab=> tab.addEventListener("click",()=>{ document.querySelectorAll('#view-crosscheck .stage-tab').forEach(t=>t.classList.remove("active")); tab.classList.add("active"); const target=tab.getAttribute("data-stage"); saveViewState(); currentStage=(target==="stage1")?"compose":"crosscheck"; switchModelView(); }));
  // ---- v3.76 bounded Crosscheck panel + Model Suffix resizers ----
  (function initPanelSplit(){
    const split=document.getElementById("panelSplit");
    const panels=split && split.closest(".panels");
    const left=panels && panels.querySelector(".panel-left");
    if(!split||!panels||!left) return;
    const KEY="prismLeftW2", DEFAULT_LEFT=540, PREF_LEFT=360, PREF_RIGHT=360;
    const read=()=>{ try { return parseInt(localStorage.getItem(KEY)||"",10); } catch (_) { return NaN; } };
    const save=(n)=>{ try { localStorage.setItem(KEY,String(Math.round(n))); } catch (_) {} };
    let want=read()||0;                                                            // 0 = no width chosen yet: Model List and Part Number Information share the room 50 : 50
    const half=()=>Math.round(Math.max(0,panels.clientWidth-split.offsetWidth)/2);
    const limits=()=>{
      const room=Math.max(0,panels.clientWidth-split.offsetWidth);
      // At normal desktop widths both panels keep 360px. Below 720px they
      // share the available room instead of making .panels wider than the page.
      const min=Math.min(PREF_LEFT,room/2);
      const max=Math.max(min,room-Math.min(PREF_RIGHT,room/2));
      return {min:min,max:max};
    };
    const setWidth=(wanted,persist)=>{
      const lim=limits();
      const w=Math.max(lim.min,Math.min(Number(wanted)||half()||DEFAULT_LEFT,lim.max));
      left.style.flexBasis=Math.round(w)+"px";
      split.setAttribute("aria-valuemin",String(Math.round(lim.min)));
      split.setAttribute("aria-valuemax",String(Math.round(lim.max)));
      split.setAttribute("aria-valuenow",String(Math.round(w)));
      if(persist) want=Number(wanted)||0;
      if(persist) save(w);
      return w;
    };
    split.setAttribute("role","separator");
    split.setAttribute("aria-orientation","vertical");
    split.setAttribute("aria-label","Resize Model List and Part Number Information panels");
    split.tabIndex=0;
    let startX=0,startW=0,dragging=false;
    const stop=()=>{
      if(!dragging) return;
      dragging=false;
      split.classList.remove("dragging");
      document.body.classList.remove("col-resizing");
      { const wNow=left.getBoundingClientRect().width; setWidth(wNow, Math.abs(wNow-startW)>2); }
    };
    split.addEventListener("pointerdown",(e)=>{
      if(e.button!==0) return;
      dragging=true; startX=e.clientX; startW=left.getBoundingClientRect().width;
      split.classList.add("dragging"); document.body.classList.add("col-resizing");
      if(split.setPointerCapture) try { split.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });
    window.addEventListener("pointermove",(e)=>{ if(dragging) setWidth(startW+(e.clientX-startX),false); });
    window.addEventListener("pointerup",stop);
    window.addEventListener("pointercancel",stop);
    split.addEventListener("keydown",(e)=>{
      if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key)) return;
      const lim=limits(),cur=left.getBoundingClientRect().width;
      const next=e.key==="Home"?lim.min:e.key==="End"?lim.max:cur+(e.key==="ArrowLeft"?-12:12);
      setWidth(next,true); e.preventDefault();
    });
    split.addEventListener("dblclick",()=>{ try { localStorage.removeItem(KEY); } catch (_) {} want=0; setWidth(0,false); });
    let raf=0;
    const fit=()=>{ cancelAnimationFrame(raf); raf=requestAnimationFrame(()=>{ if(dragging||!panels.clientWidth) return; setWidth(want,false); }); };
    setWidth(read()||0,false);
    window.addEventListener("resize",fit);
    if(typeof ResizeObserver==="function") new ResizeObserver(fit).observe(panels);
  })();
  (function initModelSuffixResize(){
    const table=document.querySelector("#view-crosscheck .model-table");
    const th=table && table.querySelector("thead th:first-child");
    if(!table||!th||th.querySelector(".ml-suffix-split")) return;
    const KEY="prismModelSuffixW", MIN=110, MAX=360;
    const handle=document.createElement("span");
    handle.className="ml-suffix-split";
    handle.title="Drag to resize Model Suffix \u00B7 double-click to reset";
    handle.setAttribute("role","separator");
    handle.setAttribute("aria-orientation","vertical");
    handle.setAttribute("aria-label","Resize Model Suffix column");
    handle.setAttribute("aria-valuemin",String(MIN));
    handle.setAttribute("aria-valuemax",String(MAX));
    handle.tabIndex=0;
    th.appendChild(handle);
    const read=()=>{ try { return parseInt(localStorage.getItem(KEY)||"",10); } catch (_) { return NaN; } };
    const save=(n)=>{ try { localStorage.setItem(KEY,String(Math.round(n))); } catch (_) {} };
    const clear=()=>{ try { localStorage.removeItem(KEY); } catch (_) {} };
    const apply=(wanted,persist)=>{
      const w=Math.max(MIN,Math.min(MAX,Math.round(Number(wanted)||MIN)));
      table.style.setProperty("--ml-suffix-w",w+"px");
      table.classList.add("ml-suffix-sized");
      handle.setAttribute("aria-valuenow",String(w));
      if(persist) save(w);
      return w;
    };
    const reset=()=>{
      clear(); table.classList.remove("ml-suffix-sized");
      table.style.removeProperty("--ml-suffix-w"); handle.removeAttribute("aria-valuenow");
    };
    const saved=read(); if(!isNaN(saved)) apply(saved,false);
    let startX=0,startW=0,dragging=false,moved=false;
    const stop=()=>{
      if(!dragging) return;
      dragging=false; handle.classList.remove("dragging"); document.body.classList.remove("col-resizing");
      // A plain click (or the two clicks of a double-click) must not change the layout under the cursor.
      if(moved) save(parseInt(table.style.getPropertyValue("--ml-suffix-w"),10)||startW);
    };
    handle.addEventListener("pointerdown",(e)=>{
      if(e.button!==0) return;
      dragging=true; moved=false; startX=e.clientX; startW=th.getBoundingClientRect().width;
      handle.classList.add("dragging"); document.body.classList.add("col-resizing");
      if(handle.setPointerCapture) try { handle.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault(); e.stopPropagation();
    });
    window.addEventListener("pointermove",(e)=>{
      if(!dragging) return;
      if(!moved && Math.abs(e.clientX-startX)<3) return;      // the width only starts to change once the mouse really moves
      moved=true; apply(startW+(e.clientX-startX),false);
    });
    window.addEventListener("pointerup",stop);
    window.addEventListener("pointercancel",stop);
    handle.addEventListener("dblclick",(e)=>{ reset(); e.preventDefault(); e.stopPropagation(); });
    handle.addEventListener("keydown",(e)=>{
      if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key)) return;
      const cur=parseInt(table.style.getPropertyValue("--ml-suffix-w"),10)||Math.round(th.getBoundingClientRect().width);
      const next=e.key==="Home"?MIN:e.key==="End"?MAX:cur+(e.key==="ArrowLeft"?-10:10);
      apply(next,true); e.preventDefault(); e.stopPropagation();
    });
    handle.addEventListener("click",(e)=>e.stopPropagation());
  })();
  document.querySelectorAll("#view-crosscheck .kpi-card").forEach(card=> card.addEventListener("click",()=> applyKpiFilter(card.getAttribute("data-filter"))));
  document.querySelectorAll(".model-table .th-ic").forEach(ic=> ic.addEventListener("click",(e)=>{ e.stopPropagation(); openColPop(ic, ic.getAttribute("data-fic")); }));
  document.addEventListener("click",(e)=>{ const pop=document.getElementById("colpop"); if(pop.classList.contains("show") && !pop.contains(e.target) && !e.target.closest(".th-ic") && !e.target.closest(".pm-th-ic") && !e.target.closest(".rt-fic")) closeColPop(); });
  const pgPrev=document.getElementById("pgPrev"),pgNext=document.getElementById("pgNext"),pgSize=document.getElementById("pgSize");
  if(pgPrev) pgPrev.addEventListener("click",()=>{ if(currentPage>1){ currentPage--; buildModelTable(); } });
  if(pgNext) pgNext.addEventListener("click",()=>{ currentPage++; buildModelTable(); });
  // v3.64: keep the footer light. Admin changes also become the shared server default.
  if(pgSize){
    pgSize.value=String(pageSize);
    pgSize.addEventListener("change",async (e)=>{
      const requested=parseInt(e.target.value,10), next=[25,50,100,300,500,1000].includes(requested)?requested:50;
      pageSize=next; e.target.value=String(next); currentPage=1; buildModelTable();
      if(![25,50,100].includes(next)) return;   // v3.65: 300/500/1000 are a session choice, never the shared default
      if(String((SETTINGS.values||{}).model_page_size||"50")===String(next)) return;
      if(!isAdminUser()){ showToast("Page size changed for this session. Only an admin can change the shared default.", true); return; }
      const res=await api("PUT","/api/settings/model_page_size",{ value:String(next) });
      if(res&&res.ok){ SETTINGS.values=SETTINGS.values||{}; SETTINGS.values.model_page_size=String(next); showToast("Shared default changed to "+next+" rows per page.", true); }
      else showToast((res&&res.error)||"Page size changed for this session, but the shared default was not saved.", false);
    });
  }
  // ===== v3.65: keep optional large page sizes =====
  // 25/50/100 can remain the shared default choices. These larger values stay
  // available in the footer for people who explicitly want to display more rows.
  if(pgSize){
    ["300","500","1000"].forEach(function(value){
      if([].slice.call(pgSize.options).some(function(option){ return option.value===value; })) return;
      const option=document.createElement("option"); option.value=value; option.textContent=value; pgSize.appendChild(option);
    });
  }
  // ===== end v3.65 optional page sizes =====
  const hp=document.getElementById("hpgPrev"),hn=document.getElementById("hpgNext"),hs=document.getElementById("hpgSize"),hse=document.getElementById("historySearch");
  if(hp) hp.addEventListener("click",()=>{ if(hCurrentPage>1){ hCurrentPage--; buildHistoryTable(); } });
  if(hn) hn.addEventListener("click",()=>{ hCurrentPage++; buildHistoryTable(); });
  if(hs) hs.addEventListener("change",(e)=>{ hPageSize=parseInt(e.target.value,10)||50; hCurrentPage=1; buildHistoryTable(); });
  if(hse) hse.addEventListener("input",()=>{ hCurrentPage=1; buildHistoryTable(); });
  document.querySelectorAll('.hist-tab').forEach(t=> t.addEventListener("click",()=>{ histTab=t.getAttribute("data-histtab"); document.querySelectorAll('.hist-tab').forEach(x=>x.classList.toggle("active", x===t)); const lbl=document.getElementById("histPicColLabel"); if(lbl) lbl.textContent= histTab==="compose"?"Compose PIC":"Crosscheck PIC"; histCat="ALL"; Object.keys(histFilters).forEach(k=> histFilters[k]=new Set()); histDue.from=null; histDue.to=null; const s=document.getElementById("historySearch"); if(s) s.value=""; loadHistory(); }));
  document.querySelectorAll('#histCatPills .hist-cat-pill').forEach(p=> p.addEventListener("click",()=>{ histCat=p.getAttribute("data-cat"); hCurrentPage=1; buildHistoryTable(); }));
  document.querySelectorAll('#histHeadRow .pm-th-ic').forEach(ic=> ic.addEventListener("click",(e)=>{ e.stopPropagation(); openHistFilter(ic, ic.getAttribute("data-hfic")); }));
  const hExp=document.getElementById("histExportBtn"); if(hExp) hExp.addEventListener("click", exportHistory);
  const hClr=document.getElementById("histClearBtn"); if(hClr) hClr.addEventListener("click", clearHistFilters);
  document.querySelectorAll('.rule-tab').forEach(tab=> tab.addEventListener("click",()=> setRuleTab(tab.getAttribute("data-ruletab"))));
  document.querySelectorAll('.master-subtab').forEach(t=> t.addEventListener("click",()=> setMasterSub(t.getAttribute("data-mastersub"))));
  document.getElementById("rfAddBtn").addEventListener("click", addRuleFromForm);
  document.getElementById("rfCancelBtn").addEventListener("click", cancelRule);
  document.getElementById("ruleSearch").addEventListener("input",()=>{ rCurrentPage=1; buildRuleTable(); });
  const rfShow=document.getElementById("rfShowInactiveBtn"); if(rfShow) rfShow.addEventListener("click",()=>{ rShowInactive=!rShowInactive; rfShow.classList.toggle("on", rShowInactive); rfShow.textContent= rShowInactive?"Hide inactive":"Show inactive"; rCurrentPage=1; buildRuleTable(); });
  const rp=document.getElementById("rpgPrev"),rn=document.getElementById("rpgNext"),rs=document.getElementById("rpgSize");
  if(rp) rp.addEventListener("click",()=>{ if(rCurrentPage>1){ rCurrentPage--; buildRuleTable(); } });
  if(rn) rn.addEventListener("click",()=>{ rCurrentPage++; buildRuleTable(); });
  if(rs) rs.addEventListener("change",(e)=>{ rPageSize=parseInt(e.target.value,10)||50; rCurrentPage=1; buildRuleTable(); });
  document.getElementById("bulkOpenBtn").addEventListener("click", ()=> openBulk(bulkCtxPart()));
  // E5: one Clear per rule table, shown only while a sort or filter is on.
  ["mr","mg","rf","sf"].forEach(k=>{
    const b=document.getElementById(k+"RtClear");
    if(b) b.addEventListener("click",()=> rtClear(k));
  });
  // Enter fills the Group Name when exactly one option matches what was typed.
  attachDatalistEnter("rfGroup", ()=> PART_GROUPS);
  const rfGroupIn=document.getElementById("rfGroup");
  if(rfGroupIn){ rfGroupIn.addEventListener("input", syncPartRole); rfGroupIn.addEventListener("change", syncPartRole); }
  attachDatalistEnter("mgGroup", ()=> [...new Set(MASTER_GROUP.map(x=>x.group_name).filter(Boolean))]);
  // ---- Supply Type tab ----
  const sfAdd=document.getElementById("sfAddBtn");       if(sfAdd) sfAdd.addEventListener("click", addSupplyFromForm);
  const sfCancel=document.getElementById("sfCancelBtn"); if(sfCancel) sfCancel.addEventListener("click", cancelSupply);
  const sfBulk=document.getElementById("sfBulkBtn");     if(sfBulk) sfBulk.addEventListener("click", ()=> openBulk(bulkCtxSupply()));
  const sfSearch=document.getElementById("sfSearch");    if(sfSearch) sfSearch.addEventListener("input",()=>{ sfPage=1; buildSupplyTable(); });
  const sfGroupIn=document.getElementById("sfGroup");
  if(sfGroupIn){ sfGroupIn.addEventListener("input", syncSupplyRole); sfGroupIn.addEventListener("change", syncSupplyRole); }
  attachDatalistEnter("sfGroup", ()=> supplyGroupNames());
  const sfShow=document.getElementById("sfShowInactiveBtn");
  if(sfShow) sfShow.addEventListener("click",()=>{ sfShowInactive=!sfShowInactive; sfShow.classList.toggle("on", sfShowInactive); sfShow.textContent= sfShowInactive?"Hide inactive":"Show inactive"; sfPage=1; buildSupplyTable(); });
  const sfPrev=document.getElementById("sfpgPrev");      if(sfPrev) sfPrev.addEventListener("click",()=>{ if(sfPage>1){ sfPage--; buildSupplyTable(); } });
  const sfNext=document.getElementById("sfpgNext");      if(sfNext) sfNext.addEventListener("click",()=>{ sfPage++; buildSupplyTable(); });
  const sfSizeSel=document.getElementById("sfpgSize");   if(sfSizeSel) sfSizeSel.addEventListener("change",(e)=>{ sfSize=parseInt(e.target.value,10)||50; sfPage=1; buildSupplyTable(); });
  document.getElementById("mrAddBtn").addEventListener("click", addMasterRole);
  document.getElementById("mrCancelBtn").addEventListener("click", cancelMasterRole);
  document.getElementById("mrBulkBtn").addEventListener("click", ()=> openBulk(bulkCtxRole()));
  document.getElementById("mrSearch").addEventListener("input",()=>{ mrPage=1; buildMasterRoleTable(); });
  document.getElementById("mrShowInactiveBtn").addEventListener("click",()=>{ mrShowInactive=!mrShowInactive; document.getElementById("mrShowInactiveBtn").classList.toggle("on", mrShowInactive); document.getElementById("mrShowInactiveBtn").textContent= mrShowInactive?"Hide inactive":"Show inactive"; mrPage=1; buildMasterRoleTable(); });
  document.getElementById("mrpgPrev").addEventListener("click",()=>{ if(mrPage>1){ mrPage--; buildMasterRoleTable(); } });
  document.getElementById("mrpgNext").addEventListener("click",()=>{ mrPage++; buildMasterRoleTable(); });
  document.getElementById("mrpgSize").addEventListener("change",(e)=>{ mrSize=parseInt(e.target.value,10)||50; mrPage=1; buildMasterRoleTable(); });
  document.getElementById("mgAddBtn").addEventListener("click", addMasterGroup);
  document.getElementById("mgCancelBtn").addEventListener("click", cancelMasterGroup);
  document.getElementById("mgBulkBtn").addEventListener("click", ()=> openBulk(bulkCtxGroup()));
  document.getElementById("mgSearch").addEventListener("input",()=>{ mgPage=1; buildMasterGroupTable(); });
  document.getElementById("mgShowInactiveBtn").addEventListener("click",()=>{ mgShowInactive=!mgShowInactive; document.getElementById("mgShowInactiveBtn").classList.toggle("on", mgShowInactive); document.getElementById("mgShowInactiveBtn").textContent= mgShowInactive?"Hide inactive":"Show inactive"; mgPage=1; buildMasterGroupTable(); });
  document.getElementById("mgpgPrev").addEventListener("click",()=>{ if(mgPage>1){ mgPage--; buildMasterGroupTable(); } });
  document.getElementById("mgpgNext").addEventListener("click",()=>{ mgPage++; buildMasterGroupTable(); });
  document.getElementById("mgpgSize").addEventListener("change",(e)=>{ mgSize=parseInt(e.target.value,10)||50; mgPage=1; buildMasterGroupTable(); });
  // Uppercase-as-you-type. DELEGATED, because OR slots are created on the fly
  // and a one-time querySelectorAll would miss every slot added after load.
  const ruleView=document.getElementById("view-rule");
  if(ruleView) ruleView.addEventListener("input",(e)=>{
    const inp=e.target;
    if(!inp || inp.tagName!=="INPUT" || inp.type!=="text") return;
    if(!inp.closest(".rule-row")) return;
    const s=inp.selectionStart, en=inp.selectionEnd;
    inp.value=inp.value.toUpperCase();
    try{ inp.setSelectionRange(s,en); }catch(_){}
  });
  document.getElementById("bulkClose").addEventListener("click", closeBulk);
  document.getElementById("bulkOverlay").addEventListener("click",(e)=>{ if(e.target.id==="bulkOverlay") closeBulk(); });
  document.getElementById("bulkPreviewBtn").addEventListener("click", previewBulk);
  document.getElementById("bulkImportBtn").addEventListener("click", importBulk);
  document.getElementById("bulkResetBtn").addEventListener("click", resetBulk);
  document.getElementById("bellBtn").addEventListener("click",(e)=>{ e.stopPropagation(); const dd=document.getElementById("notifDropdown"); dd.hidden=!dd.hidden; });
    const helpBtn=document.getElementById("helpBtn"), helpOverlay=document.getElementById("helpOverlay"), helpClose=document.getElementById("helpClose");
    if(helpBtn && helpOverlay){
      helpBtn.addEventListener("click", ()=>{ helpOverlay.hidden=false; });
      helpClose.addEventListener("click", ()=>{ helpOverlay.hidden=true; });
      helpOverlay.addEventListener("click",(e)=>{ if(e.target.id==="helpOverlay") helpOverlay.hidden=true; });
      document.addEventListener("keydown",(e)=>{ if(e.key==="Escape" && !helpOverlay.hidden) helpOverlay.hidden=true; });
    }
  document.addEventListener("click",()=>{ document.getElementById("notifDropdown").hidden=true; });
  document.getElementById("notifDropdown").addEventListener("click",(e)=>e.stopPropagation());
  const pBox=document.getElementById("profileBox"), pMenu=document.getElementById("profileMenu");
  if(pBox && pMenu){
    pBox.addEventListener("click",(e)=>{ e.stopPropagation(); fillProfileMenu(); pMenu.hidden=!pMenu.hidden; document.getElementById("notifDropdown").hidden=true; });
    pMenu.addEventListener("click",(e)=>e.stopPropagation());
    document.addEventListener("click",()=>{ pMenu.hidden=true; });
  }
  const pfRec=document.getElementById("pfMyRecords");
  if(pfRec) pfRec.addEventListener("click",()=>{
    pMenu.hidden=true;
    Object.keys(histFilters).forEach(k=> histFilters[k]=new Set());
    if(IDENTITY.sso) histFilters.recorded_by=new Set([IDENTITY.sso]);
    const nav=document.querySelector('.nav-item[data-view="history"]'); if(nav) nav.click();
  });
  const pfSet=document.getElementById("pfSettings");
  if(pfSet) pfSet.addEventListener("click",()=>{ pMenu.hidden=true; const nav=document.querySelector('.nav-item[data-view="settings"]'); if(nav) nav.click(); });
  // v3.64: do not rebuild the full filtered list on every keystroke.
  let modelSearchTimer=null;
  document.getElementById("listSearch").addEventListener("input",()=>{ clearTimeout(modelSearchTimer); modelSearchTimer=setTimeout(()=>{ currentPage=1; buildModelTable(); },120); });
  document.getElementById("clearAllBtn").addEventListener("click", clearAllFilters);
  document.getElementById("exportBtn").addEventListener("click", exportExcel);
  document.getElementById("revalidateBtn").addEventListener("click", revalidateCurrent);
  document.getElementById("recordBtn").addEventListener("click", recordCurrent);
  const smb=document.getElementById("syncModelBtn"); if(smb) smb.addEventListener("click", syncThisModel);
  const rab=document.getElementById("refreshApprovalBtn"); if(rab) rab.addEventListener("click", refreshApprovalThisModel);
  document.getElementById("picClose").addEventListener("click", closePic);
  document.getElementById("picOverlay").addEventListener("click",(e)=>{ if(e.target.id==="picOverlay") closePic(); });
  document.querySelectorAll(".pic-tab").forEach(t=> t.addEventListener("click",()=> setPicTab(t.getAttribute("data-pictab"))));
  document.querySelectorAll(".role-pill").forEach(p=> p.addEventListener("click",()=> setRole(p.getAttribute("data-role"))));
  const psb=document.getElementById("picSaveBtn"); if(psb) psb.addEventListener("click", flushPending);
  initPicIo();
  initSharedPicIo();
  const mgRoleSel=document.getElementById("mgRole"); if(mgRoleSel) mgRoleSel.addEventListener("change", syncSharedField);
  initBoxPack();
  initDashboard();
  document.querySelectorAll('#rgnHeadRow .pm-th-ic').forEach(ic=> ic.addEventListener("click",(e)=>{ e.stopPropagation(); const c=ic.getAttribute("data-rfic"); openChecklistFilter(ic, c, rgnDistinct(c), rgnFilters[c], (s)=>{ rgnFilters[c]=s; renderRegionTable(); }); }));
  document.querySelectorAll('#rosHeadRow .pm-th-ic').forEach(ic=> ic.addEventListener("click",(e)=>{ e.stopPropagation(); const c=ic.getAttribute("data-rosfic"); openChecklistFilter(ic, c, rosDistinct(c), rosFilters[c], (s)=>{ rosFilters[c]=s; renderRosterTable(); }); }));
  document.querySelectorAll('#prodSuffixHead .pm-th-ic').forEach(ic=> ic.addEventListener("click",(e)=>{ e.stopPropagation(); const c=ic.getAttribute("data-psfic"); openChecklistFilter(ic, c, psufDistinct(c), psufFilters[c], (s)=>{ psufFilters[c]=s; renderProdTables(); }); }));
  document.querySelectorAll('#prodComboHead .pm-th-ic').forEach(ic=> ic.addEventListener("click",(e)=>{ e.stopPropagation(); const c=ic.getAttribute("data-pcfic"); openChecklistFilter(ic, c, pcomboDistinct(c), pcomboFilters[c], (s)=>{ pcomboFilters[c]=s; renderProdTables(); }); }));
  document.getElementById("rgnAdd").addEventListener("click",()=>{
    const sfx=(prompt("New buyer suffix (2 chars):")||"").trim().toUpperCase();
    if(!sfx) return;
    // Re-adding an existing suffix used to queue region:"" -- the screen kept showing the old region while the database was blanked on save.
    if(sfx in REGIONMAP){
      showToast(`${sfx} is already in the list${REGIONMAP[sfx]?` (region: ${REGIONMAP[sfx]})`:""}. Edit it in the table instead.`, false);
      return;
    }
    REGIONMAP[sfx]="";
    queueOp("PUT","/api/region",{ buyer_suffix:sfx, region:"" });
    renderRegionTable();
  });
  document.getElementById("rosAdd").addEventListener("click",()=>{ ALL_ROSTER.push({ id:null, team:"LABEL", name:"", sso:"", active:true }); renderRosterTable(); });
  const rosAddRole=document.getElementById("rosAddRoleBtn"); if(rosAddRole) rosAddRole.addEventListener("click", openRoleMgr);
  const roleMgrClose=document.getElementById("roleMgrClose"); if(roleMgrClose) roleMgrClose.addEventListener("click", closeRoleMgr);
  const roleMgrOverlay=document.getElementById("roleMgrOverlay"); if(roleMgrOverlay) roleMgrOverlay.addEventListener("click",(e)=>{ if(e.target.id==="roleMgrOverlay") closeRoleMgr(); });
  const roleMgrAddBtn=document.getElementById("roleMgrAddBtn"); if(roleMgrAddBtn) roleMgrAddBtn.addEventListener("click", confirmAddRoleModal);
  const roleMgrNewInput=document.getElementById("roleMgrNewInput"); if(roleMgrNewInput) roleMgrNewInput.addEventListener("keydown",(e)=>{ if(e.key==="Enter"){ e.preventDefault(); confirmAddRoleModal(); } });
  document.getElementById("prodSuffixAdd").addEventListener("click",()=>{ const code=(prompt("Suffix code (e.g. D, HX):")||"").trim().toUpperCase(); if(!code) return; if(!PROD_SUFFIX.find(x=>x.suffix_code===code)) PROD_SUFFIX.push({suffix_code:code,production:""}); queueOp("PUT","/api/production/suffix",{ suffix_code:code, production:"" }); renderProdTables(); });
  document.getElementById("prodComboAdd").addEventListener("click",()=>{ const combo=(prompt("Combo (chars 2,3,7 e.g. WGK):")||"").trim().toUpperCase(); if(!combo) return; if(!PROD_COMBO.find(x=>x.combo===combo)) PROD_COMBO.push({combo,production_site:""}); queueOp("PUT","/api/production/combo",{ combo, production_site:"" }); renderProdTables(); });
  document.getElementById("syncClose").addEventListener("click", closeSync);
  document.getElementById("syncOverlay").addEventListener("click",(e)=>{ if(e.target.id==="syncOverlay") closeSync(); });
  document.getElementById("ruleHistClose").addEventListener("click", closeRuleHistModal);
  document.getElementById("ruleHistOverlay").addEventListener("click",(e)=>{ if(e.target.id==="ruleHistOverlay") closeRuleHistModal(); });
  document.getElementById("syncStartBtn").addEventListener("click", ()=> startSync("all"));
  document.getElementById("syncApprovalBtn").addEventListener("click", ()=> startSync("approval"));
  document.getElementById("syncStopBtn").addEventListener("click", stopSync);
  window.addEventListener("beforeunload",(e)=>{ if(picDirty){ e.preventDefault(); e.returnValue=""; } });
});
// ===== v3.75: Dashboard > Crosscheck Progress by PIC (Daily check) =====
// A table per PIC: Delay | Urgent | OK | Total | Completeness, a Team filter, a From-To due-date picker, an Excel export and a weekly history.
// Server side: lib/pic-progress.js (routes under /api/dashboard/pic-progress). The section is added at the end of the Dashboard view.
// v3.77: self-healing. Exactly ONE card (found by class, never by id), a card that was rebuilt or moved is repainted from the cached data.
(function () {
  "use strict";
  if (window.PICPROG) return;
  var PP = (window.PICPROG = { v: 2, started: false, tLoading: 0, wLoading: 0, team: "ALL", from: "", to: "", data: null, weekly: null, key: "", tSeq: 0, wSeq: 0, weeklyTeam: "", busy: false });
  var API = "/api/dashboard/pic-progress";
  var TEAMS = [["ALL", "All Teams"], ["LABEL", "Label"], ["MANUAL", "Manual"], ["BOX", "Box"], ["PACKING", "Packing"]];
  var TEAM_NAME = { LABEL: "Label", MANUAL: "Manual", BOX: "Box", PACKING: "Packing" };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var h = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var nf = function (n) { return Number(n || 0).toLocaleString("en-US"); };
  var pc = function (v) { return v == null ? "&ndash;" : Number(v).toFixed(2) + "%"; };
  var toast = function (m, ok) { try { showToast(m, ok); } catch (_) { alert(m); } };
  var call = function (m, u, b) { return api(m, u, b); };

  function qs(withDates) {
    var a = ["team=" + encodeURIComponent(PP.team)];
    if (withDates && PP.from) a.push("from=" + encodeURIComponent(PP.from));
    if (withDates && PP.to) a.push("to=" + encodeURIComponent(PP.to));
    return "?" + a.join("&");
  }

  // ---------------------------------------------------------------- the section (one card; rebuilt and repainted if the page removes it)
  function build() {
    var s = document.createElement("section"); s.id = "ppSec"; s.className = "pp-sec";
    s.setAttribute("aria-label", "Crosscheck progress by PIC");
      s.innerHTML =
        '<div class="pp-head">' +
          '<div class="pp-titles"><h3>Crosscheck Progress by PIC</h3><div class="pp-sub" id="ppSub">Daily check &middot; models due up to this Sunday</div></div>' +
          '<div class="pp-tools">' +
            '<label class="pp-f"><span>Team</span><select id="ppTeam">' + TEAMS.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + "</option>"; }).join("") + "</select></label>" +
            '<label class="pp-f"><span>Due from</span><input type="date" id="ppFrom" /></label>' +
            '<label class="pp-f"><span>Due to</span><input type="date" id="ppTo" /></label>' +
            '<button type="button" class="pp-btn" id="ppReset" title="Back to All Teams, every due date up to this Sunday">Reset</button>' +
            '<button type="button" class="pp-btn pp-dark" id="ppXls" title="Download exactly what is shown as an Excel file">Export Excel</button>' +
          "</div>" +
        "</div>" +
        '<div class="pp-wrap" aria-live="polite"><table class="pp-table" id="ppTable">' +
          '<thead><tr><th rowspan="2" class="pp-l">Checker</th><th colspan="4" class="pp-grp">Check Status</th><th rowspan="2" class="pp-grp">Completeness (%)</th></tr>' +
          '<tr><th>Delay</th><th>Urgent</th><th>OK</th><th>Total</th></tr></thead>' +
          '<tbody id="ppBody"><tr><td colspan="6" class="pp-empty">Loading&hellip;</td></tr></tbody><tfoot id="ppFoot"></tfoot></table></div>' +
        '<div class="pp-note"><b>Delay</b> = not recorded and past its due date &middot; <b>Urgent</b> = not recorded, due today through this Sunday &middot; <b>OK</b> = recorded (any date) &middot; ' +
          '<b>Total</b> = Delay + Urgent + OK &middot; Models due after this Sunday are not counted. Packing is shared: one record counts for every Packing PIC of that model.</div>' +
        '<div class="pp-wk-h"><h4>Weekly Progress</h4><span class="pp-sub" id="ppWkSub"></span></div>' +
        '<div class="pp-wrap"><table class="pp-table pp-wk" id="ppWk"><thead><tr><th class="pp-l">Week ending</th><th>Delay</th><th>Urgent</th><th>OK</th><th>Total</th><th>Completeness (%)</th><th>Basis</th></tr></thead>' +
          '<tbody id="ppWkBody"><tr><td colspan="7" class="pp-empty">Loading&hellip;</td></tr></tbody></table></div>' +
        '<div class="pp-note"><b>Exact</b> = saved on that Sunday. <b>Estimated</b> = rebuilt from the record dates (models that were removed from PRISM since then are missing). Weeks are saved from now on.</div>';
    bind(s);
    return s;
  }
  function cards() { var host = $("#view-dashboard"); return host ? Array.prototype.slice.call(host.querySelectorAll(".pp-sec")) : []; }
  function rank(c) { return (c.classList.contains("picx-card") ? 2 : 0) + (c.getAttribute("data-pp-t") ? 1 : 0); }
  // v3.77: exactly ONE card. Cards are found by class (another script may restyle or move a card, so the id is not trusted),
  // extra copies are removed (the restyled / already filled one is kept) and a missing card is built again.
  function section() {
    var host = $("#view-dashboard"); if (!host) return null;
    var list = cards(), s = null;
    if (!list.length) { s = build(); host.appendChild(s); return s; }
    s = list[0];
    list.forEach(function (c) { if (rank(c) > rank(s)) s = c; });
    list.forEach(function (c) { if (c !== s && c.parentNode) c.parentNode.removeChild(c); });
    return s;
  }
  function bind(s) {
    $("#ppTeam", s).addEventListener("change", function () { PP.team = this.value; loadTable(); loadWeekly(); });
    $("#ppFrom", s).addEventListener("change", function () { PP.from = this.value || ""; loadTable(); });
    $("#ppTo", s).addEventListener("change", function () { PP.to = this.value || ""; loadTable(); });
    $("#ppReset", s).addEventListener("click", function () { PP.team = "ALL"; PP.from = ""; PP.to = ""; $("#ppTeam", s).value = "ALL"; loadTable(); loadWeekly(); });
    $("#ppXls", s).addEventListener("click", exportXls);
  }

  // ---------------------------------------------------------------- data
  async function loadTable() {
    var s = section(); if (!s) return;
    var my = ++PP.tSeq; PP.tLoading = my;
    $("#ppBody", s).innerHTML = '<tr><td colspan="6" class="pp-empty">Loading&hellip;</td></tr>';
    var res = null;
    try { res = await call("GET", API + qs(true)); } catch (_) { res = null; }
    if (my !== PP.tSeq) return;                                   // a newer request is already running
    PP.tLoading = 0;
    s = section() || s;                                           // the card may have been rebuilt while the request ran: paint into the one that exists now
    if (!res || res.ok === false) {
      PP.data = null;
      s.setAttribute("data-pp-t", "1");
      $("#ppBody", s).innerHTML = '<tr><td colspan="6" class="pp-empty">' + h((res && res.error) || "Could not load the progress.") + "</td></tr>";
      $("#ppFoot", s).innerHTML = "";
      return;
    }
    PP.data = res; paintTable();
  }
  async function loadWeekly() {
    var s = section(); if (!s) return;
    var my = ++PP.wSeq; PP.wLoading = my;
    $("#ppWkBody", s).innerHTML = '<tr><td colspan="7" class="pp-empty">Loading&hellip;</td></tr>';
    var res = null;
    try { res = await call("GET", API + "/weekly" + qs(false)); } catch (_) { res = null; }
    if (my !== PP.wSeq) return;
    PP.wLoading = 0;
    s = section() || s;
    if (!res || res.ok === false) { PP.weekly = null; s.setAttribute("data-pp-w", "1"); $("#ppWkBody", s).innerHTML = '<tr><td colspan="7" class="pp-empty">' + h((res && res.error) || "Could not load the weekly history.") + "</td></tr>"; return; }
    PP.weekly = res; paintWeekly();
  }

  // ---------------------------------------------------------------- painting
  function cell(n, cls) { return '<td class="' + (cls || "") + '">' + nf(n) + "</td>"; }
  function bar(v) { return v == null ? "" : '<span class="pp-bar" aria-hidden="true"><i style="width:' + Math.max(0, Math.min(100, v)) + '%"></i></span>'; }
  function pcCell(v) { return '<td class="pp-pc' + (v != null && v >= 100 ? " pp-full" : "") + '">' + bar(v) + "<b>" + pc(v) + "</b></td>"; }
  function paintTable() {
    var s = section(), d = PP.data; if (!s || !d) return;
    s.setAttribute("data-pp-t", "1");
    var fromEl = $("#ppFrom", s), toEl = $("#ppTo", s);
    toEl.max = d.sunday || ""; toEl.value = PP.to || d.to || "";
    fromEl.value = PP.from || d.from || ""; fromEl.max = toEl.value || "";
    $("#ppTeam", s).value = PP.team;
    $("#ppSub", s).textContent = "Daily check \u00B7 due " + (PP.from || d.from || "the start") + " to " + (PP.to || d.to) + " (this Sunday is " + d.sunday + ")";
    var rows = d.rows || [], body = $("#ppBody", s), foot = $("#ppFoot", s);
    if (!rows.length) { body.innerHTML = '<tr><td colspan="6" class="pp-empty">No Daily Crosscheck models are due in this range.</td></tr>'; foot.innerHTML = ""; return; }
    body.innerHTML = rows.map(function (r) {
      var un = r.pic === "Unassigned";
      return '<tr' + (un ? ' class="pp-un"' : "") + '><th scope="row" class="pp-l"><b>' + h(r.pic) + "</b>" + (PP.team === "ALL" ? '<small>' + h(TEAM_NAME[r.team] || r.team) + "</small>" : "") + "</th>" +
        cell(r.delay, r.delay > 0 ? "pp-bad" : "pp-zero") + cell(r.urgent, r.urgent > 0 ? "pp-warn" : "pp-zero") + cell(r.ok) + cell(r.total, "pp-tot") + pcCell(r.pct) + "</tr>";
    }).join("");
    var t = d.totals || {};
    foot.innerHTML = '<tr><th scope="row" class="pp-l">Total</th>' + cell(t.delay, t.delay > 0 ? "pp-bad" : "pp-zero") + cell(t.urgent, t.urgent > 0 ? "pp-warn" : "pp-zero") + cell(t.ok) + cell(t.total, "pp-tot") + pcCell(t.pct) + "</tr>";
  }
  function paintWeekly() {
    var s = section(), w = PP.weekly; if (!s || !w) return;
    s.setAttribute("data-pp-w", "1");
    var body = $("#ppWkBody", s);
    $("#ppWkSub", s).textContent = PP.team === "ALL" ? "All Teams" : (TEAM_NAME[PP.team] || PP.team);
    var live = w.live || {};
    var rows = ['<tr class="pp-live"><th scope="row" class="pp-l"><b>This week</b><small>' + h(w.sunday) + " &middot; live</small></th>" +
      cell(live.delay, live.delay > 0 ? "pp-bad" : "pp-zero") + cell(live.urgent, live.urgent > 0 ? "pp-warn" : "pp-zero") + cell(live.ok) + cell(live.total, "pp-tot") + pcCell(live.pct) + '<td><span class="pp-tag pp-live-t">Live</span></td></tr>'];
    (w.rows || []).forEach(function (r) {
      rows.push('<tr><th scope="row" class="pp-l">' + h(r.week_end) + "</th>" + cell(r.delay, r.delay > 0 ? "pp-bad" : "pp-zero") + cell(r.urgent, r.urgent > 0 ? "pp-warn" : "pp-zero") + cell(r.ok) + cell(r.total, "pp-tot") + pcCell(r.pct) +
        '<td><span class="pp-tag ' + (r.basis === "Exact" ? "pp-exact" : "pp-est") + '">' + h(r.basis) + "</span></td></tr>");
    });
    body.innerHTML = rows.join("");
  }

  // ---------------------------------------------------------------- Excel
  async function exportXls() {
    if (PP.busy) return;
    var s = section(), btn = s && $("#ppXls", s);
    PP.busy = true; if (btn) { btn.disabled = true; btn.textContent = "Preparing\u2026"; }
    try {
      var res = await call("POST", API + "/export", { team: PP.team, from: PP.from, to: PP.to });
      if (!res || res.ok !== true || !res.base64) { toast((res && res.error) || "Could not make the Excel file.", false); return; }
      var bin = atob(res.base64), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      var url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = res.filename || "PIC-Progress.xlsx"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast("Excel file downloaded.", true);
    } catch (e) { toast("Could not make the Excel file.", false); }
    finally { PP.busy = false; if (btn) { btn.disabled = false; btn.textContent = "Export Excel"; } }
  }

  // ---------------------------------------------------------------- start
  // Runs after every Dashboard render. New Dashboard data -> reload. Same data -> nothing to fetch, but a card that is
  // empty (it was rebuilt, moved or restyled by another script) is repainted from the cached numbers.
  function heal(s) {
    if (!s.getAttribute("data-pp-t")) { if (PP.data) paintTable(); else if (!PP.tLoading) loadTable(); }
    if (!s.getAttribute("data-pp-w")) { if (PP.weekly) paintWeekly(); else if (!PP.wLoading) loadWeekly(); }
  }
  var wTimer = 0;
  function watch() {                                              // the Dashboard may rebuild its cards at any time: look again after every change
    var host = $("#view-dashboard"); if (!host || host.__ppWatch) return;
    host.__ppWatch = true;
    new MutationObserver(function () {
      if (wTimer) return;
      wTimer = setTimeout(function () { wTimer = 0; try { PP.render(); } catch (e) { try { console.error("[pic-progress]", e); } catch (_) {} } }, 120);
    }).observe(host, { childList: true, subtree: true });
  }
  PP.render = function () {
    watch();
    if (typeof DASH === "undefined" || !DASH || DASH.db === false) return;
    var s = section(); if (!s) return;
    var key = String(DASH.generated_at || "");
    if (!PP.started || PP.key !== key) { PP.started = true; PP.key = key; loadTable(); loadWeekly(); return; }
    heal(s);
  };
  PP.reload = function () { loadTable(); loadWeekly(); };
  PP.debug = function () {                                        // type PICPROG.debug() in the browser console if the card ever looks wrong
    var l = cards();
    return { cards: l.length, ids: l.map(function (c) { return c.id; }), restyled: l.map(function (c) { return c.classList.contains("picx-card"); }),
      filled: l.map(function (c) { return !!c.getAttribute("data-pp-t"); }), hasData: !!PP.data, loading: [PP.tLoading, PP.wLoading], key: PP.key,
      dashboardKey: (typeof DASH !== "undefined" && DASH) ? DASH.generated_at : null };
  };
  if (typeof renderDashboard === "function" && !renderDashboard.__pp) {
    var original = renderDashboard;
    renderDashboard = function () {
      // the card is looked after even if the Dashboard code throws part-way through
      try { return original.apply(this, arguments); }
      finally { try { PP.render(); } catch (e) { try { console.error("[pic-progress]", e); } catch (_) {} } }
    };
    renderDashboard.__pp = true;
  }
})();
// ===== end v3.75 =====

// ===== PIC progress Dashboard integration (v3.76) =====
// v3.77: finds the card by class and never renames it (the progress script looks it up by its own id).
(function () {
  "use strict";
  var TITLE_PROGRESS = "crosscheck progress by pic";
  var TITLE_OLD = "workload by pic";
  var scheduled = false;
  var observer = null;
  function cleanText(value) {
    return String(value || "").replace(/\s+/g, " ").trim().toLowerCase();
  }
  function heading(view, title) {
    var nodes = view.querySelectorAll("h1,h2,h3,h4,h5,.panel-title,.card-title,[data-title],[class*='title']");
    for (var i = 0; i < nodes.length; i++) {
      var text = cleanText(nodes[i].textContent);
      if (text === title || text.indexOf(title + " ") === 0) return nodes[i];
    }
    return null;
  }
  function cardFor(head, view) {
    if (!head) return null;
    var node = head.parentElement;
    var fallback = null;
    while (node && node !== view) {
      if (!fallback && /(^|\s)(panel|card|dp-card)(\s|$)/.test(String(node.className || ""))) fallback = node;
      if (node.querySelector && node.querySelector("table")) return node;
      node = node.parentElement;
    }
    return fallback || (head.parentElement && head.parentElement.parentElement);
  }
  function directCard(head, view) {
    if (!head) return null;
    var node = head.parentElement;
    while (node && node !== view) {
      var cls = String(node.className || "");
      if (/(^|\s)(panel|card|dp-card)(\s|$)/.test(cls)) return node;
      node = node.parentElement;
    }
    return head.parentElement && head.parentElement.parentElement;
  }
  function commonAncestor(nodes, stop) {
    if (!nodes.length) return null;
    var node = nodes[0].parentElement;
    while (node && node !== stop) {
      var containsAll = true;
      for (var i = 1; i < nodes.length; i++) if (!node.contains(nodes[i])) { containsAll = false; break; }
      if (containsAll) return node;
      node = node.parentElement;
    }
    return null;
  }
  function classControls(card) {
    var fields = Array.prototype.slice.call(card.querySelectorAll("select,input[type='date']"));
    fields.forEach(function (field) {
      field.classList.add("picx-input");
      var holder = field.closest("label") || field.parentElement;
      if (holder && card.contains(holder)) holder.classList.add("picx-field");
    });
    var controls = fields.slice();
    Array.prototype.slice.call(card.querySelectorAll("button")).forEach(function (button) {
      var text = cleanText(button.textContent);
      if (text === "reset") button.classList.add("picx-reset");
      if (text.indexOf("export") >= 0) button.classList.add("picx-export");
      if (text === "reset" || text.indexOf("export") >= 0) controls.push(button);
    });
    var bar = commonAncestor(controls, card);
    if (bar && bar !== card) bar.classList.add("picx-toolbar");
  }
  function classTable(card, table, weekly) {
    if (!table) return;
    table.classList.add("picx-table");
    if (weekly) table.classList.add("picx-wk");
    var wrap = table.parentElement;
    if (wrap && wrap !== card) wrap.classList.add("picx-table-wrap");
    Array.prototype.slice.call(table.querySelectorAll("thead th")).forEach(function (cell) {
      var text = cleanText(cell.textContent);
      if (text === "delay") cell.classList.add("picx-delay");
      if (text === "urgent") cell.classList.add("picx-urgent");
      if (text === "ok") cell.classList.add("picx-ok");
      if (text.indexOf("complete") >= 0) cell.classList.add("picx-complete");
    });
    Array.prototype.slice.call(table.querySelectorAll("tbody tr,tfoot tr")).forEach(function (row) {
      var cells = row.children;
      if (cells.length >= 6) {
        cells[1].classList.add("picx-delay");
        cells[2].classList.add("picx-urgent");
        cells[3].classList.add("picx-ok");
        cells[4].classList.add("picx-total");
        cells[5].classList.add("picx-complete");
      }
      var rowText = cleanText(row.textContent);
      if (rowText.indexOf("total") === 0) row.classList.add("picx-total-row");
    });
  }
  function decorate(card, progressHead) {
    card.setAttribute("data-picx-card", "1");   // v3.77: the id must stay as it is
    card.classList.add("panel", "dp-card", "picx-card");
    if (progressHead) {
      var firstControl = card.querySelector("select,input[type='date']");
      var header = (firstControl && commonAncestor([progressHead, firstControl], card)) ||
        progressHead.closest(".panel-head,.card-head,.card-header") || progressHead.parentElement;
      if (header && header !== card && card.contains(header)) header.classList.add("panel-head", "picx-head");
    }
    var subtitle = card.querySelector(".subtitle,.sub,.pp-sub,.hint,.description,p");
    if (subtitle && !subtitle.closest("td,th")) subtitle.classList.add("dash-hint", "picx-subtitle");
    classControls(card);
    var tables = card.querySelectorAll("table");
    for (var i = 0; i < tables.length; i++) classTable(card, tables[i], i > 0);
    card.setAttribute("data-picx-integrated", "1");
  }
  function integrate() {
    scheduled = false;
    var view = document.getElementById("view-dashboard");
    if (!view) return false;
    var cards = view.querySelectorAll(".pp-sec");
    if (cards.length > 1 && window.PICPROG && window.PICPROG.render) {      // two copies means a rebuild happened: let the progress script tidy up first
      try { window.PICPROG.render(); } catch (_) {}
      cards = view.querySelectorAll(".pp-sec");
    }
    var progressCard = cards.length ? cards[0] : null;
    if (!progressCard) return false; // v3.75 may still be loading its section.
    var progressHead = heading(progressCard, TITLE_PROGRESS) || progressCard.querySelector("h3");
    var oldHead = heading(view, TITLE_OLD);
    var oldCard = directCard(oldHead, view);
    if (oldCard && oldCard !== progressCard && !oldCard.contains(progressCard) && !progressCard.contains(oldCard) && oldCard.parentNode) {
      oldCard.classList.add("picx-old-hidden");
      if (progressCard.nextElementSibling !== oldCard) oldCard.parentNode.insertBefore(progressCard, oldCard);
    }
    decorate(progressCard, progressHead);
    view.classList.add("picx-ready");
    return true;
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(integrate, 0);
  }
  function init() {
    var view = document.getElementById("view-dashboard");
    if (!view) return;
    integrate();
    observer = new MutationObserver(schedule);
    observer.observe(view, { childList: true, subtree: true });
    window.addEventListener("prism:dashboard-ready", schedule);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
// ===== end PIC progress Dashboard integration (v3.76) =====
// ===== v3.81: Bulk Import template / upload for Part Number, Role and Group Name + Region dropdown (same look as Group Name) =====
// 1) Two buttons in the Bulk Import popup of Rule > Part Number, Rule > Role and Rule > Group Name. "Upload file" reads an .xlsx / .csv on the server
//    (lib/bulk-template.js), puts the rows into the paste box and runs the normal Preview, so the checks, messages and the "Import Rules" button are
//    exactly the ones used for pasted rows. The column list comes from the popup itself (bulkCtx.headers), so the template always matches the import.
// 2) The Region box of Rule > Part Number no longer uses the browser's own list (its size and font cannot be styled). It opens the same kind of menu
//    as the Group Name box: same classes, so the same size and font, A-Z, each region with how many P/N rules use it.
//    v3.81: the Region menu is drawn on the page itself (position: fixed, under the box), NOT inside the Rule form row. That row scrolls sideways and
//    clipped the v3.79 menu to a thin sliver, so the list looked gone. If the menu can ever not be shown, the browser's own list is switched back on.
(function () {
  "use strict";
  if (window.BULKTPL && window.BULKTPL.v >= 3) return;
  var T = (window.BULKTPL = { v: 3, busy: false });
  var KIND = { "api/rules/bulk": "part", "api/master/role/bulk": "role", "api/master/group/bulk": "group" };
  var MAX_BYTES = 8 * 1024 * 1024;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var toast = function (m, ok) { try { showToast(m, ok); } catch (_) { alert(m); } };
  var kindOf = function (ctx) { return ctx ? (KIND[String(ctx.apiPath || "").replace(/^\/+/, "")] || "") : ""; };
  var hint = function (n) { return "Paste tab-separated rows (" + n + " columns), or download the template, fill it in and upload it. Then Preview, then Import."; };

  // ---------------------------------------------------------------- the two buttons
  function build() {
    var tb = $("#bulkOverlay .bulk-toolbar");
    if (!tb) return null;
    var wrap = $("#bulkTplWrap");
    if (wrap) return wrap;
    wrap = document.createElement("span");
    wrap.id = "bulkTplWrap"; wrap.className = "bulk-tpl"; wrap.hidden = true;
    wrap.innerHTML =
      '<button type="button" class="btn-light" id="bulkTplBtn" title="Download an Excel template with the columns of this import and instructions">&#8615; Download template</button>' +
      '<button type="button" class="btn-light" id="bulkUpBtn" title="Choose a filled-in .xlsx or .csv. Its rows go straight into the Preview">&#8613; Upload file</button>' +
      '<input type="file" id="bulkUpFile" accept=".xlsx,.csv" hidden />';
    tb.insertBefore(wrap, $(".spacer", tb) || tb.firstChild);
    $("#bulkTplBtn", wrap).addEventListener("click", download);
    $("#bulkUpBtn", wrap).addEventListener("click", function () { if (!T.busy) $("#bulkUpFile", wrap).click(); });
    $("#bulkUpFile", wrap).addEventListener("change", function () {
      var f = this.files && this.files[0]; this.value = "";
      if (f) upload(f);
    });
    return wrap;
  }
  function setBusy(on) {
    T.busy = !!on;
    ["bulkTplBtn", "bulkUpBtn"].forEach(function (id) { var b = document.getElementById(id); if (b) b.disabled = !!on; });
    var up = document.getElementById("bulkUpBtn"); if (up) up.textContent = on ? "Reading\u2026" : "\u21A5 Upload file";
  }
  function sync(ctx) {
    var wrap = build(); if (!wrap) return;
    var on = !!kindOf(ctx) && Array.isArray(ctx.headers) && ctx.headers.length > 1;
    wrap.hidden = !on;
    setBusy(false);
    if (on) { var h = document.getElementById("bulkHint"); if (h) h.textContent = hint(ctx.headers.length); }
  }
  function toB64(buf) {
    var b = new Uint8Array(buf), s = "", step = 0x8000;
    for (var i = 0; i < b.length; i += step) s += String.fromCharCode.apply(null, b.subarray(i, i + step));
    return btoa(s);
  }
  async function download() {
    if (T.busy) return;
    var ctx = (typeof bulkCtx !== "undefined") ? bulkCtx : null, kind = kindOf(ctx);
    if (!kind) return;
    setBusy(true);
    try {
      var res = await api("GET", "/api/rules/bulk/template?kind=" + kind + "&headers=" + encodeURIComponent(JSON.stringify(ctx.headers)));
      if (!res || res.ok !== true || !res.base64) { toast((res && res.error) || "Could not make the template.", false); return; }
      var bin = atob(res.base64), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      var url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = res.filename || "PRISM_BulkImport_Template.xlsx"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast("Template downloaded.", true);
    } catch (e) { toast("Could not make the template.", false); }
    finally { setBusy(false); }
  }
  async function upload(file) {
    if (T.busy) return;
    var ctx = (typeof bulkCtx !== "undefined") ? bulkCtx : null, kind = kindOf(ctx);
    if (!kind) return;
    if (!/\.(xlsx|csv)$/i.test(file.name)) { toast("Please choose a .xlsx or .csv file.", false); return; }
    if (file.size > MAX_BYTES) { toast("The file is too big (max 8 MB).", false); return; }
    setBusy(true);
    try {
      var res = await api("POST", "/api/rules/bulk/parse", { name: file.name, data: toB64(await file.arrayBuffer()), kind: kind, headers: ctx.headers });
      if (!res || res.ok !== true) { toast((res && res.error) || "Could not read the file.", false); return; }
      if ((typeof bulkCtx === "undefined") || bulkCtx !== ctx) return;                  // the popup was closed or changed while the file was being read
      var rows = res.rows || [];
      var ta = document.getElementById("bulkText");
      ta.value = rows.map(function (r) { return r.map(function (c) { return String(c == null ? "" : c).replace(/[\t\r\n]+/g, " "); }).join("\t"); }).join("\n");
      previewBulk();                                                                       // the normal Preview: column count, grid, "N valid row(s)", Import button
      var h = document.getElementById("bulkHint");
      if (h) h.textContent = "Loaded " + rows.length + " row" + (rows.length === 1 ? "" : "s") + " from " + (res.file || file.name) + ". Check the Preview, then click Import Rules.";
      toast("Loaded " + rows.length + " row" + (rows.length === 1 ? "" : "s") + " from the file. Check the Preview, then click Import Rules.", true);
    } catch (e) { toast("Could not read the file.", false); }
    finally { setBusy(false); }
  }
  T.upload = upload; T.download = download;
  if (typeof openBulk === "function" && !openBulk.__tpl) {
    var original = openBulk;
    openBulk = function (ctx) {
      var out = original.apply(this, arguments);
      try { sync(ctx); } catch (e) { try { console.error("[bulk-template]", e); } catch (_) {} }
      return out;
    };
    openBulk.__tpl = true;
  }

  // ---------------------------------------------------------------- Region dropdown (the same menu as Group Name)
  // v3.84: finds the box by its LABEL. v3.83 recognised the box by its id "rfRegion", but on your page that id is no longer there at run time (the
  // console showed inputFound: false while the list rfRegionList and the Region Mapping were both known), so the menu never connected. A "Region" box is now
  // recognised by ANY of: that id (or one starting with it), the list it uses, a "Region" label in its own field, or the placeholder. It also works for the
  // extra Region boxes that the "+" button adds. The listeners sit on the document, so it does not matter when the Rule form is drawn or redrawn.
  // The region names come from the box's list AND from the Region Mapping the page already holds (REGIONMAP), so an empty list is not a problem.
  T.v = 5;
  var RG = { open: false, hi: -1, items: [], picking: false, off: false, why: "", inp: null, retry: 0 };
  // Only used if the Group Name menu has not injected its own style yet (same values as its menu).
  var RG_CSS = [
    ".gp-menu{position:absolute;z-index:9999;max-height:300px;overflow-y:auto;background:#fff;border:1px solid #e3e6ee;border-radius:10px;box-shadow:0 8px 24px rgba(20,24,40,.14);padding:4px}",
    ".gp-it{display:flex;justify-content:space-between;gap:14px;align-items:center;padding:7px 10px;border-radius:7px;cursor:pointer;font-size:13px;color:#1f2430}",
    ".gp-it small{color:#667085;font-size:11px;white-space:nowrap;display:inline-flex;align-items:center;gap:4px}",
    ".gp-count{color:#667085;font-weight:400}",
    ".gp-it:hover,.gp-it.hi{background:#fff3f7}",
    ".gp-none{font-size:12px;color:#667085;padding:8px 10px}"
  ].join("\n");
  var rgNorm = function (s) { return String(s == null ? "" : s).trim().replace(/\s+/g, " ").toUpperCase(); };
  var rgE = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var LISTNAME = "rfRegionList";
  var onlyLetters = function (s) { return String(s == null ? "" : s).replace(/[^a-zA-Z]/g, "").toLowerCase(); };
  // the "Region" label of the field this box sits in (climbs a few levels, but never into an area that holds several labels)
  function rgLabelOf(inp) {
    var el = inp && inp.parentElement;
    for (var up = 0; el && up < 5 && el !== document.body; up++, el = el.parentElement) {
      var labels = el.querySelectorAll("label");
      if (labels.length === 1) return onlyLetters(labels[0].textContent);
      if (labels.length > 1) break;
    }
    return "";
  }
  // is this element a Region box?
  function rgIs(t) {
    if (!t || t.tagName !== "INPUT") return false;
    var ty = (t.getAttribute("type") || "text").toLowerCase();
    if (ty !== "text" && ty !== "search") return false;
    var id = t.id || "";
    if (id === "rfRegion" || /^rfRegion/i.test(id)) return true;
    if (t.getAttribute("data-rg-list")) return true;
    if (t.getAttribute("list") === LISTNAME) return true;
    if (/search region/i.test(t.getAttribute("placeholder") || "")) return true;
    return rgLabelOf(t) === "region" && !!(t.closest && t.closest(".rule-field, .rule-card, .rule-row"));
  }
  // find a Region box on the page (the one in use if there is one)
  function rgFind() {
    var byId = document.getElementById("rfRegion"); if (byId) return byId;
    var c = document.querySelector('input[data-rg-list], input[list="' + LISTNAME + '"], input[id^="rfRegion"]'); if (c) return c;
    var fields = document.querySelectorAll(".rule-field"), i;
    for (i = 0; i < fields.length; i++) { var lab = fields[i].querySelector("label"); if (lab && onlyLetters(lab.textContent) === "region") { var inp = fields[i].querySelector("input[type=text], input:not([type])"); if (inp) return inp; } }
    return null;
  }
  function rgInput() { if (RG.inp && RG.inp.isConnected) return RG.inp; return rgFind(); }
  function rgListId(inp) { inp = inp || rgInput(); return (inp && (inp.getAttribute("data-rg-list") || inp.getAttribute("list"))) || LISTNAME; }
  function rgNames() {
    var seen = {}, out = [];
    var add = function (v) { v = rgNorm(v); if (v && !seen[v]) { seen[v] = 1; out.push(v); } };
    try { var dl = document.getElementById(rgListId()); if (dl) Array.prototype.forEach.call(dl.options || [], function (o) { add(o.value); }); } catch (_) {}
    try { if (typeof REGIONMAP !== "undefined" && REGIONMAP) Object.keys(REGIONMAP).forEach(function (k) { add(REGIONMAP[k]); }); } catch (_) {}
    return out.sort(function (a, b) { return a.localeCompare(b); });
  }
  function rgCount(name) {
    var rows = (typeof RULES !== "undefined" && Array.isArray(RULES)) ? RULES : [], n = 0;
    rows.forEach(function (r) { if (r && r.active !== false && rgNorm(r.region) === name) n++; });
    return n;
  }
  var rgCountTxt = function (n) { return n ? n + " P/N rule" + (n === 1 ? "" : "s") : "no P/N rules yet"; };
  function rgMenu() {
    var m = document.getElementById("rgMenu"); if (m) return m;
    m = document.createElement("div"); m.id = "rgMenu"; m.className = "gp-menu"; m.setAttribute("role", "listbox"); m.hidden = true; m.style.zIndex = "2147483000";
    m.addEventListener("mousedown", function (e) { e.preventDefault(); });
    m.addEventListener("click", function (e) { var it = e.target.closest && e.target.closest("[data-i]"); if (it) rgPick(Number(it.getAttribute("data-i"))); });
    document.body.appendChild(m);                                       // on the page itself: the Rule form row scrolls sideways and would clip it
    return m;
  }
  // under the box (or above it when there is no room below), kept inside the window, following the box when the row or the page scrolls
  function rgPlace() {
    var inp = rgInput(), m = document.getElementById("rgMenu"); if (!inp || !m || m.hidden) return;
    var r = inp.getBoundingClientRect(), vw = window.innerWidth || document.documentElement.clientWidth, vh = window.innerHeight || document.documentElement.clientHeight;
    m.style.position = "fixed"; m.style.right = "auto"; m.style.maxHeight = "";
    m.style.minWidth = Math.max(260, Math.round(r.width)) + "px";
    var w = m.offsetWidth, h = m.offsetHeight;
    var left = r.left; if (left + w > vw - 8) left = Math.max(8, vw - 8 - w);
    var below = vh - r.bottom - 10, above = r.top - 10, top;
    if (h <= below) top = r.bottom + 2;                                   // fits under the box
    else if (h <= above) top = r.top - 2 - h;                             // does not fit below: open above
    else {                                                                // fits neither: take the roomier side and let the list scroll inside
      var room = Math.max(80, Math.max(below, above));
      m.style.maxHeight = Math.max(60, room - 10) + "px"; h = Math.min(h, room);
      top = below >= above ? r.bottom + 2 : Math.max(8, r.top - 2 - h);
    }
    m.style.left = Math.round(left) + "px"; m.style.top = Math.round(top) + "px";
  }
  // is the box itself still in view? (inside the window AND inside every scrolling area it sits in, such as the Rule form row)
  function rgBoxVisible() {
    var inp = rgInput(); if (!inp) return false;
    var r = inp.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cx < 0 || cy < 0 || cx > (window.innerWidth || 0) || cy > (window.innerHeight || 0)) return false;
    for (var el = inp.parentNode; el && el.nodeType === 1 && el !== document.body && el !== document.documentElement; el = el.parentNode) {
      var cs = window.getComputedStyle(el);
      if (cs.overflowX === "visible" && cs.overflowY === "visible") continue;
      var a = el.getBoundingClientRect();
      if (cx < a.left || cx > a.right || cy < a.top || cy > a.bottom) return false;
    }
    return true;
  }
  // If the menu cannot be seen (covered, outside the window) give the old browser list back instead of leaving the box with nothing.
  function rgVerify() {
    var m = document.getElementById("rgMenu"), inp = rgInput(); if (!m || m.hidden || !inp) return true;
    var first = m.querySelector(".gp-it, .gp-none"), b = (first || m).getBoundingClientRect();
    var x = Math.round(b.left + Math.min(40, b.width / 2)), y = Math.round(b.top + b.height / 2), hit = null;
    try { hit = (x >= 0 && y >= 0 && x < window.innerWidth && y < window.innerHeight) ? document.elementFromPoint(x, y) : null; } catch (_) { hit = null; }
    if (hit && m.contains(hit)) return true;
    rgFallback("the menu was not visible (covered or outside the window)");
    return false;
  }
  function rgFallback(why) {
    RG.off = true; RG.why = String(why || "");
    rgClose();
    var inp = rgInput(); if (inp) { inp.setAttribute("list", rgListId(inp)); inp.setAttribute("autocomplete", "on"); }
    try { console.warn("[bulk-template] Region menu switched off, the browser's own list is back: " + RG.why); } catch (_) {}
  }
  // switch the browser's own list off for this box (it would open on top of ours); remember the list's name for the safety net
  function rgPrepare(inp) {
    RG.inp = inp;
    if (RG.off) return;
    var l = inp.getAttribute("list");
    if (l) { inp.setAttribute("data-rg-list", l); inp.removeAttribute("list"); }
    if (inp.getAttribute("autocomplete") !== "off") inp.setAttribute("autocomplete", "off");
  }
  function rgOpen() {
    if (RG.off) return;
    try {
      var inp = rgInput(); if (!inp) return;
      if (!document.getElementById("gpCss") && !document.getElementById("rgCss")) { var st = document.createElement("style"); st.id = "rgCss"; st.textContent = RG_CSS; document.head.appendChild(st); }
      var m = rgMenu();
      var q = rgNorm(inp.value);
      var all = rgNames();
      RG.items = all.filter(function (n) { return !q || n.indexOf(q) >= 0; });
      RG.open = true; if (RG.hi >= RG.items.length) RG.hi = -1;
      // min-height: a Group Name row is 18px tall inside its padding because of its team pill; the same here so both menus have equal rows
      var h = RG.items.map(function (n, i) {
        return '<div class="gp-it' + (i === RG.hi ? " hi" : "") + '" role="option" data-i="' + i + '" style="min-height:18px"><span>' + rgE(n) + '</span><small><span class="gp-count">' + rgE(rgCountTxt(rgCount(n))) + "</span></small></div>";
      }).join("");
      if (!RG.items.length) h = '<div class="gp-none">No region matches. Regions are added in PIC &amp; Region &gt; Region Mapping.</div>';
      m.innerHTML = h; m.hidden = false;
      rgPlace();
      if (!rgVerify()) return;
      // nothing known yet (the page may still be loading the regions): look again a few times while the box has the focus
      if (!all.length && RG.retry < 3) { RG.retry++; setTimeout(function () { if (RG.open && !RG.off && document.activeElement === rgInput()) rgOpen(); }, 300 * RG.retry); }
      else if (all.length) RG.retry = 0;
    } catch (e) { rgFallback("error: " + (e && e.message)); }
  }
  function rgClose() { RG.open = false; RG.hi = -1; RG.retry = 0; var m = document.getElementById("rgMenu"); if (m) m.hidden = true; }
  function rgMove(step) {
    var m = document.getElementById("rgMenu"); if (!m || !RG.items.length) return;
    RG.hi = Math.max(-1, Math.min(RG.items.length - 1, RG.hi + step));
    Array.prototype.forEach.call(m.querySelectorAll(".gp-it"), function (el, i) { el.classList.toggle("hi", i === RG.hi); });
    var cur = m.querySelector(".gp-it.hi"); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
  }
  function rgPick(i) {
    var inp = rgInput(), v = RG.items[i]; if (!inp || v == null) return;
    RG.picking = true;
    try { inp.value = v; inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true })); }
    finally { RG.picking = false; }
    rgClose();
  }
  var rgTarget = function (e) { var t = e && e.target; return rgIs(t) ? t : null; };
  // what the last box that got the focus looked like (BULKTPL.regionDebug() shows it: click the Region box, then run the debug)
  var lastFocus = null;
  var describe = function (t) {
    if (!t || !t.tagName) return null;
    var f = t.closest ? t.closest(".rule-field") : null, lab = f && f.querySelector("label");
    return { tag: t.tagName, id: t.id || "", name: t.getAttribute("name") || "", cls: String(t.className || "").slice(0, 60), type: t.getAttribute("type") || "", list: t.getAttribute("list"), rememberedList: t.getAttribute("data-rg-list"),
      placeholder: t.getAttribute("placeholder") || "", label: lab ? lab.textContent.trim().slice(0, 30) : "", labelSeen: rgLabelOf(t), matchedAsRegion: rgIs(t), parentCls: t.parentElement ? String(t.parentElement.className || "").slice(0, 60) : "" };
  };
  document.addEventListener("focusin", function (e) { var t = e.target; if (t && t.tagName === "INPUT") lastFocus = describe(t); }, true);
  // all listeners are on the document (capture phase): they work for a box that is drawn later, drawn again, or replaced
  document.addEventListener("pointerdown", function (e) { var t = rgTarget(e); if (t) rgPrepare(t); }, true);      // before the browser can show its own list
  document.addEventListener("focusin", function (e) { var t = rgTarget(e); if (t) { rgPrepare(t); rgOpen(); } }, true);
  document.addEventListener("click", function (e) { var t = rgTarget(e); if (t) { rgPrepare(t); if (!RG.open && !RG.off) rgOpen(); } }, true);
  document.addEventListener("input", function (e) { var t = rgTarget(e); if (!t || RG.picking) return; rgPrepare(t); if (RG.off) return; RG.hi = -1; rgOpen(); }, true);
  document.addEventListener("focusout", function (e) { var t = rgTarget(e); if (t) setTimeout(function () { if (document.activeElement !== t) rgClose(); }, 120); }, true);   // not if the box got the focus back meanwhile
  document.addEventListener("keydown", function (e) {
    var t = rgTarget(e); if (!t || RG.off) return;
    rgPrepare(t);
    if (!RG.open && e.key === "ArrowDown") { rgOpen(); e.preventDefault(); return; }
    if (!RG.open) return;
    if (e.key === "ArrowDown") { rgMove(1); e.preventDefault(); }
    else if (e.key === "ArrowUp") { rgMove(-1); e.preventDefault(); }
    else if (e.key === "Enter" && RG.hi >= 0) { rgPick(RG.hi); e.preventDefault(); e.stopImmediatePropagation(); }
    else if (e.key === "Escape") rgClose();
  }, true);
  // the row scrolls sideways and the page scrolls: keep the menu under the box, and close it when the box has scrolled out of view
  var rgFollow = function (e) {
    if (!RG.open) return;
    var m = document.getElementById("rgMenu"); if (m && e && e.target && (e.target === m || (m.contains && m.contains(e.target)))) return;
    if (!rgBoxVisible()) { rgClose(); return; }
    rgPlace();
  };
  window.addEventListener("scroll", rgFollow, true);
  window.addEventListener("resize", rgFollow);
  var rgEarly = rgFind(); if (rgEarly) rgPrepare(rgEarly);               // if the box is already on the page, switch the browser's own list off right away
  // type  BULKTPL.regionDebug()  in the browser console (F12) while the Rule > Part Number page is open if the Region list ever misbehaves
  T.regionDebug = function () {
    var inp = rgFind(), m = document.getElementById("rgMenu"), mb = m ? m.getBoundingClientRect() : null, ib = inp ? inp.getBoundingClientRect() : null, tpl = 0, fromList = 0, fromMap = 0;
    try { Array.prototype.forEach.call(document.querySelectorAll("template"), function (t) { if (t.content && t.content.querySelector("#rfRegion")) tpl++; }); } catch (_) {}
    try { var dl = document.getElementById(rgListId(inp)); fromList = dl ? (dl.options || []).length : -1; } catch (_) {}
    try { fromMap = (typeof REGIONMAP !== "undefined" && REGIONMAP) ? Object.keys(REGIONMAP).length : -1; } catch (_) { fromMap = -2; }
    var fields = document.querySelectorAll(".rule-field"), labels = [];
    Array.prototype.forEach.call(fields, function (f) { var l = f.querySelector("label"); if (l && labels.length < 40) labels.push(l.textContent.trim().slice(0, 18)); });
    var boxes = [];
    try { Array.prototype.forEach.call(document.querySelectorAll("input"), function (i) { if (boxes.length < 6 && rgIs(i)) boxes.push(describe(i)); }); } catch (_) {}
    var hint = !fields.length ? "No Rule form fields on this page: open Rule > Part Number first, then run this again." : (!inp ? "The Rule form is open but no box was recognised as Region: click the Region box, then run this again and send lastFocus." : "ok");
    return { version: T.v, hint: hint, delegated: true, inputFound: !!inp, foundBy: inp ? (inp.id === "rfRegion" ? "id" : (inp.getAttribute("data-rg-list") || inp.getAttribute("list") ? "list" : "label")) : "", regionBoxes: boxes.length, boxes: boxes,
      ruleFormFields: fields.length, fieldLabels: labels.join(" | "), lastFocus: lastFocus, inputInTemplate: tpl, iframes: document.querySelectorAll("iframe").length, inTopWindow: window === window.top,
      focusedId: document.activeElement ? document.activeElement.id : "", listAttr: inp ? inp.getAttribute("list") : null, rememberedList: inp ? inp.getAttribute("data-rg-list") : null,
      nativeListOn: !!(inp && inp.getAttribute("list")), switchedOff: RG.off, why: RG.why, open: RG.open, items: RG.items.length, regionsKnown: rgNames().length, listOptions: fromList, regionMapEntries: fromMap,
      menuInBody: !!(m && m.parentNode === document.body), menuHidden: m ? m.hidden : null, menuRect: mb && [Math.round(mb.left), Math.round(mb.top), Math.round(mb.width), Math.round(mb.height)],
      inputRect: ib && [Math.round(ib.left), Math.round(ib.top), Math.round(ib.width), Math.round(ib.height)], gpCssLoaded: !!document.getElementById("gpCss") };
  };
  T.regionOpen = rgOpen;
})();
// ===== end v3.81 =====

// ===== v3.84: Part Number table fills the panel height =====
// The Part Number table box has a fixed height cap, so when the Model List panel is taller there is an empty gap between that table and the Judgement bar.
// This measures the gap and grows the table box into it. It never makes the table smaller than the page itself gives it, and it never makes the panel taller
// (it only uses space that is already empty). It re-measures when the window, the Model List or the right panel changes.
// Switch off:  localStorage.setItem("prismVFill","off")  then reload.     Debug (F12 console):  VFILL.info()
(function () {
  "use strict";
  if (window.VFILL) return;
  var V = (window.VFILL = { v: 1, fits: 0, last: null, el: null, box: null, p: null });
  var raf = 0, busy = false, mo = null, ro = null;
  var off = function () { try { return localStorage.getItem("prismVFill") === "off"; } catch (_) { return false; } };
  var px = function (v) { return parseFloat(v) || 0; };

  // the three pieces: the right panel, the table box (and the element inside it that really scrolls), the Judgement bar
  function pieces() {
    var root = document.getElementById("view-crosscheck"); if (!root) return null;
    var p = root.querySelector(".panel-right"); if (!p || !p.offsetParent) return null;
    var box = p.querySelector(":scope > .part-scroll"), bar = p.querySelector(":scope > #mManual");
    if (!box || !bar || !box.offsetParent || !bar.offsetParent) return null;
    var el = box, oy = getComputedStyle(box).overflowY;
    if (oy !== "auto" && oy !== "scroll") {
      var all = box.querySelectorAll("*"), i;
      for (i = 0; i < all.length; i++) { var o = getComputedStyle(all[i]).overflowY; if (o === "auto" || o === "scroll") { el = all[i]; break; } }
    }
    return { p: p, box: box, el: el, bar: bar };
  }
  function clear(node) { if (node && node.style) { node.style.height = ""; node.style.maxHeight = ""; } }

  function fit() {
    raf = 0;
    if (busy) return;
    busy = true;
    try {
      if (off()) { clear(V.el); if (V.box && V.box !== V.el) clear(V.box); V.last = { off: true }; return; }
      var t = null; try { t = pieces(); } catch (_) { t = null; }
      if (!t) { clear(V.el); if (V.box && V.box !== V.el) clear(V.box); V.last = { found: false }; return; }
      if ((V.el && V.el !== t.el) || (V.box && V.box !== t.box)) { clear(V.el); clear(V.box); }
      V.el = t.el; V.box = t.box; V.p = t.p;
      // back to exactly what the page gives it, then measure the empty space under the table
      clear(t.el); if (t.box !== t.el) t.box.style.maxHeight = "";
      var bar = t.bar.getBoundingClientRect(), box = t.box.getBoundingClientRect();
      var free = Math.floor(bar.top - box.bottom - px(getComputedStyle(t.box).marginBottom));
      V.fits++;
      if (free > 6) {
        var cs = getComputedStyle(t.el), cur = t.el.getBoundingClientRect().height;
        var extra = cs.boxSizing === "border-box" ? 0 : px(cs.paddingTop) + px(cs.paddingBottom) + px(cs.borderTopWidth) + px(cs.borderBottomWidth);
        var target = Math.max(60, Math.round(cur + free - extra));
        if (t.box !== t.el) t.box.style.maxHeight = "none";           // the box itself must not cap the element inside it
        t.el.style.maxHeight = target + "px"; t.el.style.height = target + "px";
        V.last = { found: true, applied: true, free: free, target: target, scrollEl: t.el === t.box ? "box" : "inner" };
      } else V.last = { found: true, applied: false, free: free };
    } catch (e) { V.last = { error: String(e && e.message) }; }
    finally { busy = false; if (mo) { try { mo.takeRecords(); } catch (_) {} } }
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(fit); }

  function watch() {
    var root = document.getElementById("view-crosscheck"); if (!root) return false;
    var p = root.querySelector(".panel-right"), l = root.querySelector(".panel-left"); if (!p || !l) return false;
    try { if (ro) ro.disconnect(); if (mo) mo.disconnect(); } catch (_) {}
    V.p = p;
    if (typeof ResizeObserver === "function") { ro = new ResizeObserver(schedule); ro.observe(p); ro.observe(l); }
    if (typeof MutationObserver === "function") { mo = new MutationObserver(schedule); mo.observe(p, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden", "style"] }); }
    schedule();
    return true;
  }
  window.addEventListener("resize", schedule);
  if (!watch()) { var n = 0, tm = setInterval(function () { if (watch() || ++n > 40) clearInterval(tm); }, 500); }
  // heartbeat: picks up a panel that was replaced, and anything the observers missed (cheap: one measurement every 2 seconds)
  setInterval(function () { if (document.hidden) return; if (!V.p || !V.p.isConnected) watch(); schedule(); }, 2000);

  V.info = function () {
    var t = null; try { t = pieces(); } catch (_) {}
    var r = function (n) { return n ? (function (b) { return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; })(n.getBoundingClientRect()) : null; };
    return { version: V.v, off: off(), fits: V.fits, last: V.last, found: !!t, box: t ? t.box.className : null, scrollsIn: t ? (t.el === t.box ? "the box itself" : "inner: " + t.el.tagName + "." + String(t.el.className).slice(0, 40)) : null,
      boxRect: t && r(t.box), barRect: t && r(t.bar), panelRect: t && r(t.p), ownCap: t ? getComputedStyle(t.box).maxHeight : null };
  };
})();
// ===== end v3.84 vertical fill =====

// ===== v3.87: Compose hidden unless Settings > Show Compose is on =====
// Compose is not built yet, so it stays hidden until an admin turns on Settings > Show Compose (one switch for everyone, saved on the server).
// Hidden: the Compose | Crosscheck switch in the page header (Label / Manual / Box & Packing), the Dashboard All | Compose | Crosscheck switch and its Compose card,
// and the Compose tab of Record History. While hidden every page stays on Crosscheck. Not hidden (admin windows): PIC & Region > Compose, Sync > Compose dates,
// Settings > Compose due date. Nothing is deleted: turning the switch on brings Compose back at once, without a reload.
// If the setting cannot be read (server problem) Compose simply stays hidden. For testing on one computer only:  localStorage.setItem("prismShowCompose","1")  then reload.
// Debug (F12 console):  NOCOMPOSE.info()
(function () {
  "use strict";
  if (window.NOCOMPOSE && window.NOCOMPOSE.v >= 2) return;
  var NC = (window.NOCOMPOSE = { v: 2, on: true, setting: null, loaded: 0, error: "", saving: false, fixes: 0, last: "", local: false });
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var toast = function (m, ok) { try { showToast(m, ok); } catch (_) {} };
  var tries = { page: 0, dash: 0, hist: 0 };
  var MAX_TRIES = 4;                      // never fight the page: after 4 attempts in a row it stops and leaves the page as it is
  try { NC.local = localStorage.getItem("prismShowCompose") === "1"; } catch (_) {}
  var wantHide = function () { return !(NC.setting === true || NC.local); };

  // ---- styles: the hiding rules (added and removed by the setting) and the switch of the Settings row (always there)
  var HIDE_CSS =
    "#stageSwitch, #dpStage { display:none !important; }\n" +
    '#view-crosscheck .stage-tab[data-stage="stage1"] { display:none !important; }\n' +
    '.hist-tab[data-histtab="compose"] { display:none !important; }\n' +
    ".nc-hide { display:none !important; }";
  var ROW_CSS =
    ".nc-sw { position:relative; display:inline-block; width:40px; height:22px; flex:0 0 auto; }\n" +
    ".nc-sw input { position:absolute; inset:0; width:100%; height:100%; margin:0; opacity:0; cursor:pointer; z-index:1; }\n" +
    ".nc-knob { position:absolute; inset:0; border-radius:99px; background:#cfd3dd; transition:background .15s; }\n" +
    '.nc-knob::after { content:""; position:absolute; top:2px; left:2px; width:18px; height:18px; border-radius:50%; background:#fff; transition:transform .15s; box-shadow:0 1px 3px rgba(0,0,0,.25); }\n' +
    ".nc-sw input:checked + .nc-knob { background:#30304b; }\n" +
    ".nc-sw input:checked + .nc-knob::after { transform:translateX(18px); }\n" +
    ".nc-sw input:focus-visible + .nc-knob { outline:2px solid #b40e4d; outline-offset:2px; }\n" +
    ".nc-sw input:disabled { cursor:default; }\n" +
    ".nc-sw input:disabled + .nc-knob { opacity:.5; }";
  function addStyle(id, css) { if (document.getElementById(id)) return; var s = document.createElement("style"); s.id = id; s.textContent = css; document.head.appendChild(s); }
  addStyle("ncRowCss", ROW_CSS);

  // ---- hide / show, now and whenever the setting changes
  function nudgeHistory(hide) { var bar = $("#view-history .hist-tabs"); if (bar) bar.classList.toggle("nc-on", !!hide); }   // the History switch is built from the visible tabs
  function apply() {
    var hide = wantHide();
    NC.on = hide;
    var st = document.getElementById("ncCss");
    if (hide) { if (!st) addStyle("ncCss", HIDE_CSS); }
    else { if (st && st.parentNode) st.parentNode.removeChild(st); $$(".nc-hide").forEach(function (e) { e.classList.remove("nc-hide"); }); tries.page = tries.dash = tries.hist = 0; }
    nudgeHistory(hide);
    later();
  }
  // a click on a Compose tab does nothing while Compose is hidden
  document.addEventListener("click", function (e) {
    if (!NC.on) return;
    var t = e.target && e.target.closest ? e.target.closest('#view-crosscheck .stage-tab[data-stage="stage1"], .hist-tab[data-histtab="compose"]') : null;
    if (!t) return;
    e.preventDefault(); e.stopImmediatePropagation();
    NC.last = "a click on Compose was blocked";
  }, true);

  // ---- keep every page on Crosscheck while Compose is hidden
  function enforcePage() {
    var v = $("#view-crosscheck");
    if (!v || v.hidden) { tries.page = 0; return; }
    var comp = $('#view-crosscheck .stage-tab[data-stage="stage1"]');
    var onCompose = !!(comp && comp.classList.contains("active")) || (typeof currentStage === "string" && currentStage === "compose");
    if (!onCompose) { tries.page = 0; return; }
    var cross = $('#view-crosscheck .stage-tab:not([data-stage="stage1"])');
    if (!cross || tries.page >= MAX_TRIES) return;
    tries.page++; NC.fixes++; NC.last = "moved a team page from Compose to Crosscheck";
    cross.click();                         // the existing handler does the real switch
  }
  function enforceDash() {
    $$("#dpStages .dp-stage").forEach(function (c) {          // the Compose card of "Open work by stage"
      var l = $(".dp-lbl", c);
      if (l && /^\s*compose\s*$/i.test(l.textContent || "")) c.classList.add("nc-hide");
    });
    var box = $("#dpStage"); if (!box) return;
    var cross = $('[data-dpstage="crosscheck"]', box); if (!cross) return;
    if (!$(".on", box)) return;                                // the Dashboard is not drawn yet
    if (cross.classList.contains("on")) { tries.dash = 0; return; }
    if (tries.dash >= MAX_TRIES) return;
    tries.dash++; NC.fixes++; NC.last = "moved the Dashboard to Crosscheck";
    cross.click();
  }
  function enforceHist() {
    var comp = $('.hist-tab[data-histtab="compose"]'); if (!comp) return;
    nudgeHistory(true);
    if (!comp.classList.contains("active")) { tries.hist = 0; return; }
    var cross = $('.hist-tab:not([data-histtab="compose"])');
    if (!cross || tries.hist >= MAX_TRIES) return;
    tries.hist++; NC.fixes++; NC.last = "moved Record History to Crosscheck";
    cross.click();
  }
  function run() {
    if (!NC.on) return;
    try { enforcePage(); } catch (e) { NC.last = "error: " + (e && e.message); }
    try { enforceDash(); } catch (e) { NC.last = "error: " + (e && e.message); }
    try { enforceHist(); } catch (e) { NC.last = "error: " + (e && e.message); }
  }
  var timer = 0;
  function later() { if (!timer) timer = setTimeout(function () { timer = 0; run(); }, 30); }

  // ---- the setting: read from the server, shared by everyone
  var reading = false;
  function refresh(force) {
    if (typeof api !== "function" || reading) return Promise.resolve(false);
    if (!force && NC.loaded && Date.now() - NC.loaded < 60000) return Promise.resolve(false);
    reading = true;
    return Promise.resolve(api("GET", "/api/settings")).then(function (res) {
      if (res && res.ok !== false && res.values && typeof res.values === "object") {
        NC.setting = String(res.values.show_compose) === "true"; NC.loaded = Date.now(); NC.error = "";
        apply(); syncRow(); return true;
      }
      NC.error = (res && res.error) || "the settings could not be read"; return false;
    }).catch(function (e) { NC.error = String((e && e.message) || e); return false; }).then(function (v) { reading = false; return v; });
  }
  // the Settings row calls this after a successful save; also handy from the console
  NC.set = function (show) { NC.setting = !!show; NC.loaded = Date.now(); apply(); syncRow(); };
  NC.refresh = refresh;

  // ---- the Settings row: "Show Compose" (a switch that saves at once)
  var ICON = '<svg class="svg-ic" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M9 10h6M9 14h4"/></svg>';
  function isAdmin() { try { return typeof isAdminUser === "function" ? !!isAdminUser() : true; } catch (_) { return true; } }
  function syncRow() {
    var row = document.getElementById("ncSetRow"); if (!row) return;
    var cb = $("#ncShowCompose", row), sub = $("#ncSetSub", row); if (!cb || !sub) return;
    cb.checked = NC.setting === true; cb.disabled = !isAdmin() || NC.saving;
    sub.textContent = (NC.setting === true ? "Compose is shown to everyone." : "Compose is hidden for everyone: it is not built yet. Turn this on when it is ready.") +
      (isAdmin() ? "" : " Only an admin can change this.") + (NC.local && NC.setting !== true ? " (It is shown on this computer only, because of prismShowCompose.)" : "");
  }
  function onToggle() {
    var cb = $("#ncShowCompose"); if (!cb || NC.saving) return;
    var want = cb.checked;
    NC.saving = true; syncRow();
    Promise.resolve(api("PUT", "/api/settings/show_compose", { value: want ? "true" : "false" })).then(function (res) {
      NC.saving = false;
      if (!res || res.ok !== true) { toast((res && res.error) || "Could not save. Compose was not changed.", false); syncRow(); return; }
      try { if (typeof SETTINGS === "object" && SETTINGS && SETTINGS.values) SETTINGS.values.show_compose = want ? "true" : "false"; } catch (_) {}
      NC.set(want);
      toast(want ? "Compose is now shown to everyone." : "Compose is now hidden for everyone.", true);
    }).catch(function () { NC.saving = false; toast("Could not save. Compose was not changed.", false); syncRow(); });
  }
  function ensureRow() {
    var view = $("#view-settings"); if (!view) return null;
    var row = document.getElementById("ncSetRow");
    if (row && row.isConnected) return row;
    row = document.createElement("div"); row.id = "ncSetRow"; row.className = "win-row nc-setrow";
    row.innerHTML = '<span class="win-icon">' + ICON + '</span><div class="win-text"><div class="win-title">Show Compose</div><div class="win-sub" id="ncSetSub"></div></div>' +
      '<div class="win-control"><label class="nc-sw" title="Show or hide Compose for everyone"><input type="checkbox" id="ncShowCompose" aria-label="Show Compose"><span class="nc-knob"></span></label></div>';
    var a = $("#setLiveRefresh"), ar = a && a.closest ? a.closest(".win-row") : null;
    if (ar && ar.parentNode) ar.parentNode.insertBefore(row, ar.nextSibling); else view.appendChild(row);
    $("#ncShowCompose", row).addEventListener("change", onToggle);
    syncRow();
    return row;
  }

  // ---- watch the page
  try {
    if (window.MutationObserver) {
      var view = $("#view-crosscheck"); if (view) new MutationObserver(later).observe(view, { attributes: true, attributeFilter: ["hidden"] });
      $$("#view-crosscheck .stage-tab, .hist-tab").forEach(function (t) { new MutationObserver(later).observe(t, { attributes: true, attributeFilter: ["class"] }); });
      var cards = $("#dpStages"); if (cards) new MutationObserver(later).observe(cards, { childList: true });
      var sw = $("#dpStage"); if (sw) new MutationObserver(later).observe(sw, { attributes: true, subtree: true, attributeFilter: ["class"] });
      var sv = $("#view-settings"), st2 = 0;
      if (sv) {
        new MutationObserver(function () { if (!st2) st2 = setTimeout(function () { st2 = 0; if (!sv.hidden) ensureRow(); }, 50); }).observe(sv, { childList: true, subtree: true });
        new MutationObserver(function () { if (!sv.hidden) { ensureRow(); refresh(true); } }).observe(sv, { attributes: true, attributeFilter: ["hidden"] });   // opening Settings shows the value that is saved now
      }
    }
  } catch (_) {}
  if (typeof renderDashboard === "function" && !renderDashboard.__nc) {
    var original = renderDashboard;
    renderDashboard = function () { try { return original.apply(this, arguments); } finally { try { later(); } catch (_) {} } };
    renderDashboard.__nc = true;
  }
  setInterval(function () { run(); var sv2 = $("#view-settings"); if (sv2 && !sv2.hidden) ensureRow(); }, 1500);   // pages that are drawn later or replaced
  setInterval(function () { refresh(true); }, 300000);                                                     // someone else changed the setting: picked up within 5 minutes
  window.addEventListener("focus", function () { refresh(false); });                                          // ... or when you come back to this tab (at most once a minute)

  addStyle("ncCss", HIDE_CSS);               // hidden from the very start: Compose never flashes before the setting has been read
  apply();
  refresh(true);

  NC.info = function () {
    var comp = $('#view-crosscheck .stage-tab[data-stage="stage1"]'), box = $("#dpStage"), hc = $('.hist-tab[data-histtab="compose"]');
    return { version: NC.v, hidden: NC.on, setting: NC.setting, localOverride: NC.local, loaded: NC.loaded ? new Date(NC.loaded).toLocaleTimeString() : "", error: NC.error, fixes: NC.fixes, last: NC.last, tries: tries,
      stageNow: typeof currentStage === "string" ? currentStage : "(not visible from here)", composeTabActive: !!(comp && comp.classList.contains("active")),
      dashboardOn: box ? $$(".on", box).map(function (b) { return b.getAttribute("data-dpstage"); }) : null, historyComposeActive: !!(hc && hc.classList.contains("active")),
      settingsRow: !!document.getElementById("ncSetRow"), apiFunction: typeof api };
  };
})();
// ===== end v3.87 =====

// ===== v3.88: Crosscheck Progress by PIC: click a number to see the models, open them in the Model List =====
// Click a Delay, Urgent, OK or Total number in the table (a PIC's row, or the Total row) and the models behind that number are listed right below the table,
// for the same team and dates as the table. NEW in v3.88: click the title of the list (or "Open in Model List") and PRISM takes you to that team's Model List,
// filtered to exactly those models (Clear All Filters brings the full list back). Click one model to open just that one. Click the number again, or the x, to close.
// Server side: GET /api/dashboard/pic-progress/models (lib/pic-progress.js). Debug (F12 console):  PICDRILL.info()
(function () {
  "use strict";
  if (window.PICDRILL && window.PICDRILL.v >= 2) return;
  var D = (window.PICDRILL = { v: 2, key: "", seq: 0, cell: null, rows: [], groups: [], truncated: false, last: null });
  var API = "/api/dashboard/pic-progress/models";
  var TEAMKEY = { Label: "LABEL", Manual: "MANUAL", Box: "BOX", Packing: "PACKING" };
  var TEAMNAME = { ALL: "All teams", LABEL: "Label", MANUAL: "Manual", BOX: "Box", PACKING: "Packing" };
  var TEAMORDER = ["LABEL", "MANUAL", "BOX", "PACKING"];
  var BUCKET = ["", "delay", "urgent", "ok", "all"];                 // the column of the table: 1 Delay, 2 Urgent, 3 OK, 4 Total
  var BNAME = { delay: "Delay", urgent: "Urgent", ok: "OK", all: "All" };
  var BHELP = { delay: "Not recorded and past its due date", urgent: "Not recorded, due today through this Sunday", ok: "Recorded (any date)", all: "Delay, Urgent and OK together" };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var nf = function (n) { return Number(n || 0).toLocaleString("en-US"); };
  var plural = function (n, w) { return nf(n) + " " + w + (n === 1 ? "" : "s"); };
  var toast = function (m, ok) { try { showToast(m, ok); } catch (_) { alert(m); } };

  // what a number in the table means: its column (bucket), its row (PIC and team), or the Total row (everybody)
  function cellInfo(td) {
    if (!td || td.tagName !== "TD" || !td.closest || !td.closest("#ppTable")) return null;
    var bucket = BUCKET[td.cellIndex]; if (!bucket) return null;
    var n = parseInt(String(td.textContent || "").replace(/[^0-9]/g, ""), 10) || 0;
    var tr = td.parentNode, th = tr.querySelector("th"), foot = !!(tr.parentNode && tr.parentNode.tagName === "TFOOT");
    var pp = window.PICPROG || {}, pic = "", team = pp.team || "ALL";
    if (!foot && th) {
      var b = th.querySelector("b"), sm = th.querySelector("small");
      pic = String((b || th).textContent || "").trim();
      if (sm && TEAMKEY[String(sm.textContent || "").trim()]) team = TEAMKEY[String(sm.textContent || "").trim()];
    }
    return { td: td, n: n, bucket: bucket, pic: pic, team: team };
  }
  // the panel lives inside the Progress card, just under the table (above the Weekly Progress)
  function ensure() {
    var sec = document.getElementById("ppSec") || $(".pp-sec"); if (!sec) return null;
    var p = document.getElementById("ppDrill");
    if (p && p.parentNode === sec) return p;
    if (p && p.parentNode) p.parentNode.removeChild(p);
    p = document.createElement("div"); p.id = "ppDrill"; p.className = "ppd"; p.hidden = true;
    p.setAttribute("aria-live", "polite");
    p.innerHTML = '<div class="ppd-head"><div class="ppd-hl"><div class="ppd-title"></div><div class="ppd-sub"></div></div><div class="ppd-act"></div><a href="#" class="ppd-x" role="button" aria-label="Close the list" title="Close the list">&times;</a></div><div class="ppd-body"></div>';
    var anchor = $(".pp-wk-h", sec);
    if (anchor) sec.insertBefore(p, anchor); else sec.appendChild(p);
    p.addEventListener("click", function (e) {
      var t = e.target; if (!t || !t.closest) return;
      if (t.closest(".ppd-x")) { e.preventDefault(); close(); return; }
      var o = t.closest(".ppd-open");
      if (o) { e.preventDefault(); if (!o.classList.contains("ppd-off")) openList(o.getAttribute("data-t")); return; }
      var a = t.closest(".ppd-m"); if (a) { e.preventDefault(); openModel(D.rows[parseInt(a.getAttribute("data-i"), 10)]); }
    });
    return p;
  }
  function mark(td) { if (D.cell && D.cell.classList) D.cell.classList.remove("ppd-on"); D.cell = td || null; if (td && td.classList) td.classList.add("ppd-on"); }
  function close() { var p = document.getElementById("ppDrill"); if (p) p.hidden = true; mark(null); D.key = ""; D.seq++; }

  function when(r) {
    if (r.state === "ok") return "Recorded";
    if (r.state === "delay") { var n = -r.days; return plural(n, "day") + " late"; }
    return r.days === 0 ? "Due today" : "In " + plural(r.days, "day");
  }
  // the models per team (each model once, even if two PICs share it): what the Model List will show
  function groupsOf(rows) {
    var by = {}, out = [];
    rows.forEach(function (r) { if (!by[r.team]) { by[r.team] = { team: r.team, models: [], seen: {} }; out.push(by[r.team]); } var g = by[r.team]; if (!g.seen[r.model]) { g.seen[r.model] = 1; g.models.push(r.model); } });
    out.sort(function (a, b) { return TEAMORDER.indexOf(a.team) - TEAMORDER.indexOf(b.team); });
    return out;
  }
  function paint(p, i, res) {
    var rows = res.rows || []; D.rows = rows; D.truncated = !!res.truncated; D.groups = groupsOf(rows);
    var who = i.pic || "Everyone", one = D.groups.length === 1 ? D.groups[0] : null;
    var head = esc(who) + ' <span class="ppd-sep">&middot;</span> ' + esc(TEAMNAME[i.team] || i.team) + ' <span class="ppd-sep">&middot;</span> <span class="ppd-b ' + i.bucket + '">' + esc(BNAME[i.bucket]) + "</span>";
    var count = '<span class="ppd-n">' + esc(plural(res.count == null ? rows.length : res.count, "model")) + "</span>";
    // the title opens the Model List when all the models belong to one team
    $(".ppd-title", p).innerHTML = (one && !D.truncated)
      ? '<a href="#" class="ppd-open ppd-tl" data-t="' + esc(one.team) + '" title="Open these ' + plural(one.models.length, "model") + " in the " + esc(TEAMNAME[one.team] || one.team) + ' Model List">' + head + "</a> " + count
      : head + " " + count;
    $(".ppd-sub", p).textContent = BHELP[i.bucket] + " \u00B7 " + (res.from ? "due " + res.from + " to " + (res.to || "") : "due up to " + (res.to || "this Sunday")) + " \u00B7 click a model to open it" + (D.groups.length ? ", or the title to open them all in the Model List" : "");
    var act = $(".ppd-act", p), off = D.truncated;
    if (!D.groups.length) act.innerHTML = "";
    else if (one) act.innerHTML = '<a href="#" class="ppd-btn ppd-open' + (off ? " ppd-off" : "") + '" data-t="' + esc(one.team) + '" title="' + esc(off ? "Too many models to open as a list: narrow the dates or the team first." : "Go to the " + (TEAMNAME[one.team] || one.team) + " Model List, showing only these " + plural(one.models.length, "model")) + '">Open in Model List <span aria-hidden="true">\u2197</span></a>';
    else act.innerHTML = '<span class="ppd-actl">Open in Model List:</span>' + D.groups.map(function (g) {
      return '<a href="#" class="ppd-btn ppd-open' + (off ? " ppd-off" : "") + '" data-t="' + esc(g.team) + '" title="' + esc(off ? "Too many models to open as a list: narrow the dates or the team first." : "Go to the " + (TEAMNAME[g.team] || g.team) + " Model List, showing only these " + plural(g.models.length, "model")) + '">' + esc(TEAMNAME[g.team] || g.team) + " (" + nf(g.models.length) + ")</a>";
    }).join("");
    var body = $(".ppd-body", p);
    if (!rows.length) { body.innerHTML = '<div class="ppd-empty">No models.</div>'; return; }
    var h = '<div class="ppd-hd"><span>#</span><span>Model</span><span>Team</span><span>PIC</span><span>Due date</span><span>When</span><span>Status</span></div>';
    h += rows.map(function (r, k) {
      return '<div class="ppd-r"><span class="ppd-no">' + (k + 1) + '</span><span><a href="#" class="ppd-m" data-i="' + k + '" title="Open this model">' + esc(r.model) + "</a></span><span>" + esc(TEAMNAME[r.team] || r.team) + "</span><span>" + esc(r.pic) +
        "</span><span>" + esc(r.due) + '</span><span class="ppd-w ' + esc(r.state) + '">' + esc(when(r)) + '</span><span><i class="ppd-tag ' + esc(r.state) + '">' + esc(BNAME[r.state] || r.state) + "</i></span></div>";
    }).join("");
    if (res.truncated) h += '<div class="ppd-empty">Showing the first ' + nf(rows.length) + " of " + nf(res.count) + " models. Narrow the dates or the team to see the rest.</div>";
    body.innerHTML = h;
  }
  async function show(i) {
    var pp = window.PICPROG || {};
    var key = [i.team, i.pic, i.bucket, pp.team || "", pp.from || "", pp.to || ""].join("|");
    var p = ensure(); if (!p) return;
    if (D.key === key && !p.hidden) { close(); return; }              // the same number again: close
    D.key = key; D.last = { team: i.team, pic: i.pic, bucket: i.bucket, n: i.n };
    var my = ++D.seq; mark(i.td); D.rows = []; D.groups = []; D.truncated = false;
    $(".ppd-title", p).textContent = (i.pic || "Everyone") + " \u00B7 " + (TEAMNAME[i.team] || i.team) + " \u00B7 " + BNAME[i.bucket];
    $(".ppd-sub", p).textContent = "Loading\u2026"; $(".ppd-act", p).innerHTML = ""; $(".ppd-body", p).innerHTML = '<div class="ppd-empty">Loading\u2026</div>'; p.hidden = false;
    var q = "?team=" + encodeURIComponent(i.team) + "&bucket=" + i.bucket + (i.pic ? "&pic=" + encodeURIComponent(i.pic) : "") + (pp.from ? "&from=" + encodeURIComponent(pp.from) : "") + (pp.to ? "&to=" + encodeURIComponent(pp.to) : "");
    var res = null;
    try { res = await api("GET", API + q); } catch (_) { res = null; }
    if (my !== D.seq) return;                                          // another number was clicked meanwhile
    if (!res || res.ok === false) { D.rows = []; $(".ppd-sub", p).textContent = ""; $(".ppd-body", p).innerHTML = '<div class="ppd-empty">' + esc((res && res.error) || "Could not load the models.") + "</div>"; return; }
    paint(p, i, res);
    try { p.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (_) {}
  }
  // open ONE model on its team page
  function openModel(r) {
    if (!r) return;
    if (typeof dashGo === "function") {
      try { Promise.resolve(dashGo(r.team, "crosscheck", { model: r.model })).catch(function (e) { try { console.error("[pic-drill]", e); } catch (_) {} }); return; } catch (e) { try { console.error("[pic-drill]", e); } catch (_) {} }
    }
    toast("Open the " + (TEAMNAME[r.team] || r.team) + " page and search for " + r.model + ".", false);
  }
  // open ALL the models of one team in its Model List (the same filter the Dashboard cards use; Clear All Filters brings the full list back)
  function openList(team) {
    var g = D.groups.filter(function (x) { return x.team === team; })[0];
    if (!g || !g.models.length || D.truncated) return;
    var i = D.last || {};
    var label = (i.pic || "Everyone") + " \u00B7 " + (TEAMNAME[g.team] || g.team) + " \u00B7 " + (BNAME[i.bucket] || "") + " (" + g.models.length + ")";
    if (typeof dashGo === "function") {
      try { Promise.resolve(dashGo(g.team, "crosscheck", { suffixes: g.models.slice(), label: label })).catch(function (e) { try { console.error("[pic-drill]", e); } catch (_) {} }); return; } catch (e) { try { console.error("[pic-drill]", e); } catch (_) {} }
    }
    toast("Open the " + (TEAMNAME[g.team] || g.team) + " page to see these models.", false);
  }

  // hover marks the numbers that can be clicked (a zero cannot); click opens the list
  document.addEventListener("mouseover", function (e) {
    var td = e.target && e.target.closest ? e.target.closest("#ppTable td") : null;
    if (!td || td.__ppd) return; td.__ppd = 1;
    var i = cellInfo(td); if (!i || !i.n) return;
    td.classList.add("ppd-click"); td.title = "Show the " + plural(i.n, "model") + (i.pic ? " of " + i.pic : "") + " (" + BNAME[i.bucket] + ")";
  });
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var td = t.closest("#ppTable td");
    if (td) { var i = cellInfo(td); if (i && i.n) show(i); return; }
    if (t.closest("#ppReset")) close();
  });
  document.addEventListener("change", function (e) { var id = e.target && e.target.id; if (id === "ppTeam" || id === "ppFrom" || id === "ppTo") close(); });   // a different team or date range: the list is no longer the table's
  D.show = show; D.close = close; D.openList = openList;
  D.debug = function () { var p = document.getElementById("ppDrill"); return { version: D.v, panelFound: !!p, open: !!(p && !p.hidden), last: D.last, rows: D.rows.length, groups: D.groups.map(function (g) { return g.team + ":" + g.models.length; }), truncated: D.truncated, key: D.key, cardFound: !!$(".pp-sec"), tableFound: !!$("#ppTable"), dashGo: typeof dashGo, picprog: !!window.PICPROG }; };
  D.info = D.debug;
})();
// ===== end v3.88 =====
