/* ext-pic.js — PIC Representatives: Excel search/master/history, HEROS sync, and automatic approver assignment. */
"use strict";
(function () {
  const X = (window.MPSX = window.MPSX || {});
  let boot = null, tab = "search", masterOffset = 0, autoTimer = null;
  const $id = (id) => document.getElementById(id);
  const roles = () => (typeof ME !== "undefined" && ME && (ME.appRoles || ME.roles)) || [];
  const isAdmin = () => typeof has === "function" ? has("ADMIN") : roles().includes("ADMIN");
  const isLeader = () => typeof has === "function" ? has("PART_LEADER") : roles().includes("PART_LEADER");
  const h = (s) => typeof esc === "function" ? esc(s == null ? "" : String(s)) : String(s == null ? "" : s).replace(/[&<>\"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  async function getBoot(force) { if (!boot || force) boot = await api("/api/pic-reps/bootstrap"); return boot; }
  function pageKey() { try { return parseHash().seg[0] || "dashboard"; } catch (_) { return location.hash.replace(/^#\//, "").split("/")[0]; } }

  const priorSidebar = window.buildSidebar;
  window.buildSidebar = function () {
    priorSidebar();
    const nav = $id("nav"); if (!nav || nav.querySelector('a[href="#/pic-reps"]')) return;
    const link = document.createElement("a"); link.href = "#/pic-reps"; link.className = pageKey() === "pic-reps" ? "active" : "";
    link.innerHTML = '<span class="ico">♙</span><span>PIC Representatives</span>';
    const feedback = nav.querySelector('a[href="#/feedback"]');
    if (feedback) feedback.insertAdjacentElement("afterend", link); else nav.appendChild(link);
  };
  const priorRoute = window.route;
  window.route = async function () {
    if (pageKey() === "pic-reps") { window.buildSidebar(); await viewPicRepresentatives(); if (X.afterRender) X.afterRender(); }
    else await priorRoute();
  };

  function tabs() {
    const items = [["search","Search PIC"], ["master","Master PIC"], ["history","History"]];
    if (isAdmin()) items.push(["settings","Sync & Mapping"]);
    return '<div class="tabs pic-tabs">' + items.map(x => `<button class="tab ${tab===x[0]?"active":""}" data-pic-tab="${x[0]}">${h(x[1])}</button>`).join("") + '</div>';
  }
  function select(id, label, values, current, star) {
    const opts = (star ? ['<option value="*">*</option>'] : []).concat((values || []).map(v => `<option value="${h(v)}" ${String(v)===String(current)?"selected":""}>${h(v)}</option>`));
    return `<div class="field"><label>${h(label)}</label><select id="${id}">${opts.join("")}</select></div>`;
  }
  function bindTabs() { document.querySelectorAll("[data-pic-tab]").forEach(b => b.onclick = () => { tab=b.dataset.picTab; masterOffset=0; viewPicRepresentatives(); }); }
  async function viewPicRepresentatives() {
    setPage("PIC Representatives"); loading();
    try { await getBoot(); } catch (e) { return render(`<div class="empty"><div class="ico">⚠</div>${h(e.message)}</div>`); }
    render(`<div class="card pic-head"><div class="flex-between"><div><h3>PIC Representatives</h3><div class="muted">Region × Inch × Series × Tool, migrated from PIC MPS 27Y and kept current by HEROS Main Dev = RC.</div></div><a class="btn sm" href="/api/pic-reps/export.csv">⇩ CSV</a></div>${tabs()}<div id="picPane"></div></div>`);
    bindTabs();
    if (tab === "search") drawSearch(); else if (tab === "master") await drawMaster(); else if (tab === "history") await drawHistory(); else await drawSettings();
  }

  function manualNames() { return [...new Set((boot.manual_types || []).map(x => x.manual_type))].sort(); }
  function drawSearch() {
    const f=boot.filters||{};
    $id("picPane").innerHTML = `<div class="row pic-filter">
      ${select("psRegion","Region",f.regions,"*",true)}${select("psInch","Inch",f.inches,"*",true)}${select("psSeries","Series",f.series,"*",true)}${select("psTool","Tool",f.tools,"*",true)}
      ${select("psManual","Manual Type",manualNames(),"*",true)}<div class="field"><label>Person / SSO</label><input id="psPerson" placeholder="optional"></div>
    </div><div class="flex"><button class="btn primary" id="psGo">Search</button><button class="btn" id="psReset">Reset</button></div><div id="psOut" class="pic-out"><div class="muted">Choose filters. “*” follows the Search PIC workbook wildcard behavior, but fields are matched separately to avoid underscore ambiguity.</div></div>`;
    $id("psGo").onclick = runSearch; $id("psReset").onclick = () => { ["psRegion","psInch","psSeries","psTool","psManual"].forEach(id=>$id(id).value="*"); $id("psPerson").value=""; runSearch(); };
  }
  function picRows(title, rows) {
    return `<div class="pic-result"><h3>${h(title)}</h3>${rows.length ? `<div class="table-wrap"><table><thead><tr><th>Category</th><th>PIC</th><th>Matching combos</th></tr></thead><tbody>${rows.map(r => r.values.map((v,i)=>`<tr><td>${i?"":h(r.label)}</td><td class="mono">${h(v.value||"(blank)")}</td><td>${v.combos}</td></tr>`).join("")).join("")}</tbody></table></div>` : '<div class="empty">No matching PIC</div>'}</div>`;
  }
  async function runSearch() {
    const out=$id("psOut"); out.innerHTML='<div class="muted">Searching…</div>';
    try {
      const qs=new URLSearchParams({region:$id("psRegion").value,inch:$id("psInch").value,series:$id("psSeries").value,tool:$id("psTool").value,manual_type:$id("psManual").value==="*"?"":$id("psManual").value,person:$id("psPerson").value});
      const r=await api("/api/pic-reps/search?"+qs); out.innerHTML=`<div class="banner info">${r.matched_combos} combo(s) matched.</div>${picRows("ALL PICs",r.all_pics)}${picRows(r.manual_type==="*"?"PIC per Manual Type — all":"PIC per Manual Type — "+r.manual_type,r.manual_pics)}`;
    } catch(e){ out.innerHTML=`<div class="banner danger">${h(e.message)}</div>`; }
  }

  function masterFilter() {
    const f=boot.filters||{}; return `<div class="row pic-filter">${select("pmRegion","Region",f.regions,"*",true)}${select("pmInch","Inch",f.inches,"*",true)}${select("pmSeries","Series",f.series,"*",true)}${select("pmTool","Tool",f.tools,"*",true)}<div class="field"><label>State</label><select id="pmActive"><option value="true">Active</option><option value="all">All</option><option value="false">Inactive</option></select></div></div><button class="btn" id="pmGo">Apply filter</button>`; }
  async function drawMaster() {
    if (!(isAdmin()||isLeader())) return $id("picPane").innerHTML='<div class="empty">Search is available to everyone. Master PIC requires Administrator or Part Leader.</div>';
    $id("picPane").innerHTML=masterFilter()+'<div id="pmOut" class="muted">Loading…</div>'; $id("pmGo").onclick=()=>{masterOffset=0;loadMaster();}; await loadMaster();
  }
  async function loadMaster() {
    const out=$id("pmOut"); if(!out)return;
    const qv=id=>($id(id)&&$id(id).value)||"*"; const qs=new URLSearchParams({region:qv("pmRegion"),inch:qv("pmInch"),series:qv("pmSeries"),tool:qv("pmTool"),active:qv("pmActive")||"true",limit:"50",offset:String(masterOffset)});
    try { const r=await api("/api/pic-reps/master?"+qs); const cats=r.categories;
      out.innerHTML=`<div class="muted" style="margin:10px 0">${r.total} combo(s). Yellow cells are editable in your Team scope; changes apply immediately and are logged.</div><div class="table-wrap pic-master"><table><thead><tr><th>Region</th><th>Inch</th><th>Series</th><th>Tool</th>${cats.map(c=>`<th>${h(c.label)}</th>`).join("")}</tr></thead><tbody>${r.rows.map(row=>`<tr class="${row.is_active?"":"pic-inactive"}"><td>${h(row.region)}</td><td>${h(row.inch)}</td><td>${h(row.series)}</td><td>${h(row.tool)}</td>${cats.map(c=>`<td><input class="pic-cell ${c.can_edit?"can-edit":""}" data-combo="${row.id}" data-cat="${h(c.code)}" value="${h(row.assignments[c.code]||"")}" ${c.can_edit?"":"disabled"}></td>`).join("")}</tr>`).join("")}</tbody></table></div><div class="flex pic-pager"><button class="btn sm" id="pmPrev" ${masterOffset?"":"disabled"}>← Previous</button><span class="muted">${masterOffset+1}–${Math.min(masterOffset+r.rows.length,r.total)}</span><button class="btn sm" id="pmNext" ${masterOffset+r.rows.length<r.total?"":"disabled"}>Next →</button></div>`;
      document.querySelectorAll(".pic-cell.can-edit").forEach(i=>{i.dataset.old=i.value;i.onchange=()=>saveCell(i);});
      $id("pmPrev").onclick=()=>{masterOffset=Math.max(0,masterOffset-50);loadMaster();}; $id("pmNext").onclick=()=>{masterOffset+=50;loadMaster();};
    } catch(e){out.innerHTML=`<div class="banner danger">${h(e.message)}</div>`;}
  }
  async function saveCell(i){i.disabled=true;try{await api(`/api/pic-reps/master/${i.dataset.combo}/${encodeURIComponent(i.dataset.cat)}`,{method:"PUT",body:{pic_value:i.value}});i.dataset.old=i.value;toast("PIC updated");}catch(e){i.value=i.dataset.old;toast(e.message,true);}finally{i.disabled=false;}}

  async function drawHistory() {
    if (!(isAdmin()||isLeader())) return $id("picPane").innerHTML='<div class="empty">History requires Administrator or Part Leader.</div>';
    $id("picPane").innerHTML='<div class="muted">Loading history…</div>';
    try { const r=await api("/api/pic-reps/history?limit=200"); $id("picPane").innerHTML=r.rows.length?`<div class="table-wrap"><table><thead><tr><th>When</th><th>Combo</th><th>Category</th><th>Old</th><th>New</th><th>Changed by</th><th>Source</th></tr></thead><tbody>${r.rows.map(x=>`<tr><td>${h(new Date(x.changed_at).toLocaleString())}</td><td class="mono">${h(x.unique_key||"")}</td><td>${h(x.label||x.category_code||"")}</td><td class="mono">${h(x.old_value)}</td><td class="mono">${h(x.new_value)}</td><td>${h(x.full_name||x.sso_username||"system")}</td><td>${h(x.source)}</td></tr>`).join("")}</tbody></table></div>`:'<div class="empty">No PIC changes yet.</div>'; boot.unread_notices=0; window.buildSidebar(); } catch(e){$id("picPane").innerHTML=`<div class="banner danger">${h(e.message)}</div>`;}
  }

  async function drawSettings() {
    if(!isAdmin())return $id("picPane").innerHTML='<div class="empty">Administrator only.</div>';
    const b=await getBoot(true), c=b.config, mapped={}; (b.manual_types||[]).forEach(x=>(mapped[x.manual_type]||=[]).push(x.category_code));
    $id("picPane").innerHTML=`<div class="pic-grid2"><div class="card"><h3>Category → Department / Team</h3><div class="muted">Part Leaders can edit only categories mapped to their Team.</div><div class="table-wrap"><table><thead><tr><th>Category</th><th>Department</th><th>Team</th><th>Search</th><th>Approval</th><th></th></tr></thead><tbody>${b.categories.map(x=>`<tr data-cat-row="${h(x.code)}"><td>${h(x.label)}</td><td><select class="pcDept"><option value="">—</option>${b.departments.map(d=>`<option value="${h(d.dept_code)}" ${String(x.dept_code||"").toLowerCase()===String(d.dept_code).toLowerCase()?"selected":""}>${h(d.dept_name)}</option>`).join("")}</select></td><td><select class="pcTeam"><option value="">—</option>${b.teams.map(t=>`<option value="${t.id}" ${Number(x.team_id)===Number(t.id)?"selected":""}>${h(t.team_name)}</option>`).join("")}</select></td><td><input type="checkbox" class="pcSearch" ${x.include_search?"checked":""}></td><td><input type="checkbox" class="pcApproval" ${x.include_approval?"checked":""}></td><td><button class="btn sm pcSave">Save</button></td></tr>`).join("")}</tbody></table></div></div>
      <div class="card"><h3>Manual Type → categories</h3><div class="row"><div class="field"><label>Manual Type</label><input id="mtName" list="mtList" value="QSG"><datalist id="mtList">${[...new Set([...manualNames(),"OM","IB"])].map(x=>`<option value="${h(x)}">`).join("")}</datalist></div></div><div id="mtCats" class="pic-checks">${b.categories.filter(x=>x.include_search).map(x=>`<label><input type="checkbox" value="${h(x.code)}"> ${h(x.label)}</label>`).join("")}</div><button class="btn primary" id="mtSave">Save mapping</button></div></div>
      <div class="card"><h3>HEROS Sync</h3><div class="kpis"><div class="kpi"><b>${b.counts.combos}</b><span>active combos</span></div><div class="kpi"><b>${b.counts.models}</b><span>active model mappings</span></div><div class="kpi"><b>${b.counts.unresolved}</b><span>unregistered PIC assignments</span></div></div><div class="row"><div class="field"><label>Years (comma separated)</label><input id="syYears" value="${h(c.years)}"></div><div class="field"><label>Daily hour (0–23)</label><input id="syHour" type="number" min="0" max="23" value="${h(c.hour)}"></div><div class="field"><label>Time zone</label><input id="syTz" value="${h(c.timezone)}"></div><div class="field"><label>Manual test year</label><input id="syOne" value="2027"></div></div><div class="pic-checks"><label><input type="checkbox" id="syVerified" ${c.manual_verified?"checked":""}> I verified the latest manual sync result</label><label><input type="checkbox" id="syEnabled" ${c.enabled?"checked":""}> Enable daily schedule</label></div><div class="flex"><button class="btn" id="sySave">Save schedule</button><button class="btn" id="syTest">Test API (no write)</button><button class="btn primary" id="sySync">Sync now</button><button class="btn" id="syUnresolved">Show unresolved SSO</button></div><div id="syOut" class="pic-out"></div></div>`;
    document.querySelectorAll(".pcSave").forEach(btn=>btn.onclick=async()=>{const tr=btn.closest("tr");try{await api("/api/pic-reps/categories/"+encodeURIComponent(tr.dataset.catRow),{method:"PUT",body:{dept_code:tr.querySelector(".pcDept").value,team_id:tr.querySelector(".pcTeam").value,include_search:tr.querySelector(".pcSearch").checked,include_approval:tr.querySelector(".pcApproval").checked}});toast("Mapping saved");boot=null;}catch(e){toast(e.message,true);}});
    function setMt(){const set=new Set(mapped[$id("mtName").value]||[]);document.querySelectorAll("#mtCats input").forEach(i=>i.checked=set.has(i.value));} $id("mtName").onchange=setMt;setMt();
    $id("mtSave").onclick=async()=>{try{const name=$id("mtName").value.trim(),categories=[...document.querySelectorAll("#mtCats input:checked")].map(i=>i.value);await api("/api/pic-reps/manual-types/"+encodeURIComponent(name),{method:"PUT",body:{categories}});toast("Manual Type mapping saved");boot=null;}catch(e){toast(e.message,true);}};
    $id("sySave").onclick=async()=>{try{const r=await api("/api/pic-reps/config",{method:"PUT",body:{years:$id("syYears").value,hour:$id("syHour").value,timezone:$id("syTz").value,manual_verified:$id("syVerified").checked,enabled:$id("syEnabled").checked}});toast("Sync settings saved");boot.config=r.config;}catch(e){toast(e.message,true);}};
    const showSync=r=>{$id("syOut").innerHTML=`<div class="banner ${r.ok?"info":"danger"}">${h(r.mode||"")} ${h(r.year||"")}: ${h(r.rows_rc||0)} RC row(s), ${h(r.models||0)} model(s), ${h(r.combos||0)} combo(s), ${h(r.bytes||0)} bytes, ${h(r.ms||0)} ms.</div>`;};
    $id("syTest").onclick=async()=>{try{$id("syOut").innerHTML='<div class="muted">Downloading HEROS once…</div>';showSync(await api("/api/pic-reps/sync/test",{method:"POST",body:{year:Number($id("syOne").value)}}));}catch(e){$id("syOut").innerHTML=`<div class="banner danger">${h(e.message)}</div>`;}};
    $id("sySync").onclick=async()=>{if(!confirm("Sync HEROS now? Existing PIC assignments are preserved; new combos start blank and missing combos become inactive."))return;try{$id("syOut").innerHTML='<div class="muted">Syncing HEROS…</div>';showSync(await api("/api/pic-reps/sync",{method:"POST",body:{year:Number($id("syOne").value)}}));boot=null;}catch(e){$id("syOut").innerHTML=`<div class="banner danger">${h(e.message)}</div>`;}};
    $id("syUnresolved").onclick=async()=>{try{const r=await api("/api/pic-reps/unresolved");$id("syOut").innerHTML=r.rows.length?`<div class="table-wrap"><table><thead><tr><th>SSO / value</th><th>Combos</th><th>Categories</th></tr></thead><tbody>${r.rows.map(x=>`<tr><td class="mono">${h(x.pic_value)}</td><td>${x.combos}</td><td>${h((x.categories||[]).join(", "))}</td></tr>`).join("")}</tbody></table></div>`:'<div class="banner info">All non-special PIC values resolve to MPS users.</div>';}catch(e){toast(e.message,true);}};
  }

  function yearNumber(v){const s=String(v||"").trim();const m=s.match(/^(\d{2})Y$/i);return m?2000+Number(m[1]):(/^20\d{2}$/.test(s)?Number(s):"");}
  function autoHost(){return $id("assignBody")||document.querySelector("[data-section='approvers']");}
  async function resolveApprovers(manualClick){
    const model=$id("cModel"),region=$id("cRegion"),type=$id("cType"),year=$id("cYear"),box=$id("picAutoResult"); if(!model||!region||!type||!box)return;if(!manualClick&&window.__picAutoGuard&&window.__picAutoGuard(box))return;
    if(!model.value.trim()||!region.value.trim()||!type.value.trim()){if(manualClick)box.innerHTML='<span class="muted">Fill Model, Region and Manual Type first.</span>';return;}
    box.innerHTML='<span class="muted">Matching HEROS combo and PIC…</span>';
    try{const qs=new URLSearchParams({model:model.value.trim(),region:region.value.trim(),manual_type:type.value.trim(),year:String(yearNumber(year&&year.value)||"")});const r=await api("/api/pic-reps/resolve?"+qs);
      if(r.matched&&r.matched.length&&typeof applyMatchedAssignmentRows==="function")applyMatchedAssignmentRows(r.matched);
      box.innerHTML=`${r.combo?`<span class="pill OK">${h(r.combo.unique_key)}</span> `:""}<b>${(r.matched||[]).length}</b> approver(s) added.${(r.unresolved||[]).length?`<div class="banner warn" style="margin-top:8px"><b>Unresolved:</b><ul>${r.unresolved.map(x=>`<li>${h(x.category||x.code||"")}: ${h(x.value||"")} ${h(x.reason)}</li>`).join("")}</ul></div>`:""}`;
    }catch(e){box.innerHTML=`<div class="banner danger">${h(e.message)}</div>`;}
  }
  function attachAutoPic(editId){if(editId)return;const host=autoHost();if(!host||$id("picAutoBox"))return;const box=document.createElement("div");box.id="picAutoBox";box.className="banner info pic-auto";box.innerHTML='<div class="flex-between"><div><b>Automatic PIC Representatives → Approvers</b><div class="muted">Model + Region + Manual Type are resolved through active HEROS Main Dev=RC data.</div></div><button type="button" class="btn sm" id="picAutoGo">Refresh</button></div><div id="picAutoResult" style="margin-top:8px" class="muted">Waiting for Model, Region and Manual Type.</div>';host.parentNode.insertBefore(box,host);$id("picAutoGo").onclick=()=>resolveApprovers(true);["cModel","cRegion","cType","cYear"].forEach(id=>{const el=$id(id);if(el)el.addEventListener("change",()=>{clearTimeout(autoTimer);autoTimer=setTimeout(()=>resolveApprovers(false),400);});});setTimeout(()=>resolveApprovers(false),200);}
  const priorCreate=window.viewCreate;
  window.viewCreate=async function(editId,copyId,presetPn){await priorCreate(editId,copyId,presetPn);try{attachAutoPic(editId);}catch(e){console.warn("[picrep] auto assign:",e.message);}};
})();
