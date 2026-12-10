// ============================================================
//  app.js — PRMS Dashboard (browser), v5
//  UI: header Title-case + ikon kecil (search/filter/kalender) yang
//  membuka POPUP. Header sticky. Font data lebih kecil.
//
//  SYNC (no cURL): token Bearer NPDM diambil OTOMATIS dari sesi login
//  browser; auto-resume saat token kedaluwarsa; fallback manual tetap ada.
//
//  Production Date: checkbox "Hide No Production Plan" (fHideEmptyDate).
//
//  ======================== PERUBAHAN v4 =====================================
//   STATUS "Need ECO" (ungu) pada kolom QSG. COLOR_OF diberi entri needeco.
//
//  ======================== PERUBAHAN v5 =====================================
//   HANYA WARNA — tidak ada perubahan logika sama sekali.
//   Seluruh warna aksen teal yang dulu di-hardcode pada CSS yang disuntikkan
//   di bawah kini memakai var(--accent) / var(--accent-soft), sehingga:
//     - tema terang otomatis mengikuti aksen LG maroon dari style.css, dan
//     - tema gelap otomatis mengikuti override di theme.css.
//   Warna status (Released/Working/Processing/Need ECO/Delayed) sengaja
//   dibiarkan apa adanya karena bersifat semantik, bukan warna brand.
// ============================================================

let state = {
  page:1, q:"", totalPages:1, pageSize:20, sortBy:"", sortDir:"asc",
  colFilters:{ fModelSuffix:"", fWo:"", fMarket:"", fBox:"", fLabel:"", fQsg:"", fDateFrom:"", fDateTo:"", fHideEmptyDate:"", fDates:"", fDelayed:"", fBuyer:"" },
};
const PAGE_SIZE_OPTIONS = [20,50,100,500,1000,5000,10000];
const $ = (s)=>document.querySelector(s);
const COLOR_OF = { released:"#1a7f4b", working:"#1f1f1f", processing:"#e6a500", delayed:"#d33a2c", needeco:"#7c3aed" };

const NPDM_BASE = "https://npdm.lge.com";
const NPDM_LOGIN_URL = NPDM_BASE + "/api/foundation/user/login/sso?ssoRedirect=none";
const NPDM_BUSINESS_UNIT = "HE";
const NPDM_EXPIRED_HOURS = 18;

const COLS = [
  { key:"modelSuffix", label:"ModelSuffix",     ctrl:"search",   filterKey:"fModelSuffix" },
  { key:"buyer",       label:"Buyer",           ctrl:"multi",    facet:"buyer",  filterKey:"fBuyer" },
  { key:"market",      label:"Market",          ctrl:"multi",    facet:"market", filterKey:"fMarket" },
  { key:"year",        label:"Year",            ctrl:"multi",    facet:"year",   filterKey:"fYear" },
  { key:"box",         label:"Box Status",      ctrl:"multi",    facet:"box",    filterKey:"fBox" },
  { key:"label",       label:"Label Status",    ctrl:"multi",    facet:"label",  filterKey:"fLabel" },
  { key:"qsg",         label:"QSG Status",      ctrl:"multi",    facet:"qsg",    filterKey:"fQsg" },
  { key:"date",        label:"Production Date", ctrl:"date" },
  { key:"wo",          label:"W/O",             ctrl:"search",   filterKey:"fWo" },
  { key:"pic",         label:"PIC",             ctrl:"none" },
];
let lastFacets = {};

(function injectCSS(){
  const css = `
    #modelTable{border-collapse:separate;border-spacing:0;font-size:var(--fs-sm)}
    #modelTable thead th{position:sticky;top:0;background:var(--card);z-index:5;padding:11px 10px;
      box-shadow:inset 0 -1px 0 var(--line);white-space:nowrap;color:#6b7280;font-weight:600;font-size:var(--fs-xs)}
    #modelTable tbody td{padding:9px 10px;font-size:var(--fs-sm)}
    .th-inner{display:inline-flex;align-items:center;gap:5px;cursor:default}
    .th-label{cursor:pointer;user-select:none}
    .th-sort{color:#c2c8d0;font-size:10px;cursor:pointer}
    .th-sort.on{color:var(--accent)}
    .th-ic{width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;
      border-radius:5px;cursor:pointer;color:#9aa1ac}
    .th-ic:hover{background:var(--accent-soft);color:var(--accent)}
    .th-ic.active{color:var(--accent);background:var(--accent-soft)}
    .th-ic svg{width:13px;height:13px}
    .pop{position:absolute;z-index:80;background:var(--card);border:1px solid var(--line);border-radius:10px;
      box-shadow:0 12px 34px rgba(20,30,50,.16);padding:12px;min-width:210px;display:none}
    .pop.show{display:block}
    .pop input[type=text],.pop input[type=date]{width:100%;box-sizing:border-box;font-size:var(--fs-xs);
      padding:7px 8px;border:1px solid var(--line);border-radius:7px;color:var(--text);background:var(--card)}
    .pop .lbl{font-size:10px;font-weight:700;color:var(--muted);margin:4px 0 3px}
    .pop .hint{font-size:var(--fs-xs);color:#a2a8b2;margin-top:6px}
    .pop .list{max-height:210px;overflow:auto;margin-top:8px;display:flex;flex-direction:column;gap:2px}
    .pop .opt{display:flex;align-items:center;gap:8px;font-size:var(--fs-sm);padding:5px 4px;border-radius:6px;cursor:pointer}
    .pop .opt:hover{background:var(--accent-soft)}
    .pop .opt input{width:14px;height:14px;cursor:pointer}
    .pop .foot{display:flex;justify-content:space-between;align-items:center;margin-top:10px}
    .pop .clr{color:var(--accent);font-size:var(--fs-xs);font-weight:600;cursor:pointer;background:none;border:none}
    .pop .apply{color:#fff;background:var(--accent);border:none;border-radius:6px;padding:5px 12px;font-size:var(--fs-xs);font-weight:600;cursor:pointer}
    .pop .chk-row{display:flex;align-items:flex-start;gap:8px;font-size:var(--fs-sm);color:var(--text);margin-top:12px;padding-top:10px;border-top:1px solid var(--line);cursor:pointer}
    .pop .chk-row input{width:14px;height:14px;margin-top:1px;cursor:pointer;flex-shrink:0}
    .rows-per-page{display:inline-flex;align-items:center;gap:6px;margin-left:14px;font-size:var(--fs-sm);color:#6b7280}
    .rows-per-page select{font-size:var(--fs-sm);padding:4px 8px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--text);cursor:pointer}
    .signal{font-weight:600}
    .src-tag{display:inline-block;font-size:10px;padding:1px 6px;border-radius:8px;margin-left:6px;vertical-align:middle}
    .src-db{background:#e7f5ee;color:#1a7f4b}
    .btn-sync{background:var(--accent);color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:var(--fs-sm);font-weight:600;cursor:pointer;margin-left:8px}
    .btn-sync:hover{background:var(--accent-deep)}
    .part-notfound{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:var(--muted);gap:8px;padding:30px 10px}
    .part-notfound .ic{font-size:30px;color:#c7ccd4}.part-notfound b{color:#6b7280}
    .ov{position:fixed;inset:0;background:rgba(20,24,31,.55);display:none;align-items:center;justify-content:center;padding:20px;z-index:100}
    .ov.show{display:flex}
    .ov-card{background:var(--card);border-radius:16px;max-width:640px;width:100%;padding:24px;box-shadow:0 20px 60px rgba(0,0,0,.3)}
    .ov-card h2{font-size:var(--fs-h3);margin-bottom:4px}.ov-card .sub{font-size:var(--fs-xs);color:var(--muted);margin-bottom:14px}
    .ov-card textarea{width:100%;min-height:80px;border:1px solid var(--line);border-radius:8px;padding:10px;font-size:var(--fs-xs);font-family:monospace;resize:vertical;background:var(--card);color:var(--text)}
    .ov-hint{font-size:var(--fs-xs);color:var(--muted);margin-top:6px}
    .ov-actions{margin-top:14px;display:flex;gap:8px;justify-content:flex-end}
    .ov-btn{border:none;border-radius:8px;padding:9px 16px;font-size:var(--fs-sm);font-weight:600;cursor:pointer;color:#fff}
    .ov-primary{background:var(--accent)}.ov-gray{background:var(--muted)}.ov-btn:disabled{opacity:.5;cursor:default}
    .prog{display:none;margin-top:6px}.prog.show{display:block}
    .prog-top{display:flex;align-items:center;gap:18px;flex-wrap:wrap}
    .prog-ring{position:relative;width:120px;height:120px;flex-shrink:0}
    .prog-ring .t{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
    .prog-pct{font-size:24px;font-weight:800;color:var(--accent)}.prog-cnt{font-size:var(--fs-xs);color:var(--muted)}
    .prog-stats{display:grid;grid-template-columns:repeat(2,auto);gap:6px 18px;font-size:var(--fs-xs)}
    .prog-stats b{font-size:16px;display:block}
    .prog-log{background:#0f1720;color:#c8d3de;border-radius:8px;padding:10px;height:120px;overflow:auto;font-family:monospace;font-size:var(--fs-xs);white-space:pre-wrap;margin-top:12px}
    .badge-tok{display:inline-block;background:#fdecea;color:#d33a2c;font-size:var(--fs-xs);font-weight:600;padding:2px 8px;border-radius:10px;margin-bottom:6px}
    .auth-box{border:1px solid var(--line);border-radius:10px;padding:12px 14px;background:#f8fafb;margin-bottom:4px}
    .auth-row{display:flex;align-items:center;gap:8px;font-size:var(--fs-sm);color:var(--text)}
    .auth-dot{width:9px;height:9px;border-radius:50%;background:#adb3bd;flex-shrink:0}
    .auth-dot.ok{background:#1a7f4b}.auth-dot.warn{background:#e6a500}.auth-dot.err{background:#d33a2c}
    .auth-note{font-size:var(--fs-xs);color:var(--muted);margin-top:6px;line-height:1.5}
    .auth-link{color:var(--accent);font-weight:600;text-decoration:none;cursor:pointer;background:none;border:none;padding:0;font-size:var(--fs-xs)}
    .auth-adv{margin-top:10px;display:none}
    .auth-adv.show{display:block}
    .mini-spin{width:13px;height:13px;border:2px solid #cfd6de;border-top-color:var(--accent);border-radius:50%;display:inline-block;animation:msp 1s linear infinite;vertical-align:middle}
    @keyframes msp{to{transform:rotate(360deg)}}
  `;
  const el=document.createElement("style"); el.textContent=css; document.head.appendChild(el);
})();

const IC = {
  search:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg>`,
  filter:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 5h18l-7 8v5l-4 2v-7z"/></svg>`,
  cal:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>`,
};

function donut(percent,color){
  const r=40,c=2*Math.PI*r,off=c*(1-percent/100);
  return `<svg class="donut" viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="${r}" fill="none" stroke="#eef0f3" stroke-width="10"/>
    <circle cx="50" cy="50" r="${r}" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 50 50)"/>
    <text x="50" y="55" text-anchor="middle" font-size="20" font-weight="700" fill="${color}">${percent}%</text></svg>`;
}
function donutMini(percent,color){
  const r=24,c=2*Math.PI*r,off=c*(1-percent/100);
  return `<svg class="donut-mini" viewBox="0 0 60 60">
    <circle cx="30" cy="30" r="${r}" fill="none" stroke="#eef0f3" stroke-width="6"/>
    <circle cx="30" cy="30" r="${r}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 30 30)"/>
    <text x="30" y="34.5" text-anchor="middle" font-size="13" font-weight="700" fill="${color}">${percent}%</text></svg>`;
}

function renderKPI(kpi){
  const cards=[{key:"overall",title:"Overall"},{key:"box",title:"Box"},{key:"label",title:"Label"},{key:"manual",title:"Manual"}];
  $("#kpiGrid").innerHTML=cards.map(({key,title})=>{
    const k=kpi[key];
    const eco = k.needeco || 0;
    return `
    <div class="kpi kpi-compact" data-type="${key}" title="Klik untuk detail per PIC">
      <div class="kpi-compact-row">
        ${donutMini(k.percent,"#1a7f4b")}
        <div class="kpi-compact-info">
          <h4>${title}</h4>
          <div class="kpi-mini-stats">
            <span class="c-green"><b>${k.released}</b> Released</span>
            <span class="c-black"><b>${k.working}</b> Working</span>
            <span class="c-yellow"><b>${k.processing}</b> Processing</span>
            ${eco?`<span class="c-violet"><b>${eco}</b> Need ECO</span>`:""}
            <span class="c-red"><b>${k.delayed}</b> Delayed</span>
          </div>
        </div>
      </div>
    </div>`;}).join("");
  $("#bigDelayed").textContent=kpi.overall.delayed;
}

let pageSizeBuilt=false;
function buildPageSizeSelector(){
  if(pageSizeBuilt) return;
  const rc=document.querySelector(".rows-count"); if(!rc) return;
  const w=document.createElement("span"); w.className="rows-per-page";
  w.innerHTML=`Tampilkan <select id="pageSizeSel">${PAGE_SIZE_OPTIONS.map(n=>`<option value="${n}" ${n===state.pageSize?"selected":""}>${n}</option>`).join("")}</select> / halaman`;
  rc.insertAdjacentElement("afterend",w);
  w.querySelector("#pageSizeSel").addEventListener("change",(e)=>{state.pageSize=parseInt(e.target.value,10);state.page=1;loadDashboard();});
  pageSizeBuilt=true;
}

let popEl=null;
function ensurePop(){
  if(popEl) return popEl;
  popEl=document.createElement("div"); popEl.className="pop"; document.body.appendChild(popEl);
  document.addEventListener("click",(e)=>{ if(popEl.classList.contains("show") && !popEl.contains(e.target) && !e.target.closest(".th-ic")) closePop(); });
  window.addEventListener("resize",closePop);
  return popEl;
}
function closePop(){ if(popEl){ popEl.classList.remove("show"); document.querySelectorAll(".th-ic.active").forEach(x=>x.classList.remove("active")); document.querySelectorAll(".th-ic.active-open").forEach(x=>x.classList.remove("active-open")); } }
function openPopAt(iconEl, html){
  const p=ensurePop(); p.classList.remove("dt-pop"); p.innerHTML=html; p.classList.add("show");
  const r=iconEl.getBoundingClientRect();
  p.style.visibility="hidden";
  requestAnimationFrame(()=>{
    let left=r.left+window.scrollX; const pw=p.offsetWidth;
    if(left+pw>window.scrollX+window.innerWidth-10) left=window.scrollX+window.innerWidth-pw-10;
    p.style.left=Math.max(8,left)+"px";
    p.style.top=(r.bottom+window.scrollY+6)+"px";
    p.style.visibility="visible";
  });
}

function openSearchPop(iconEl, col){
  const cur=state.colFilters[col.filterKey]||"";
  openPopAt(iconEl,`
    <textarea id="popSearch" rows="3" placeholder="Search ${col.key==="wo"?"W/O":"model"}... (min. 2 chars)">${cur}</textarea>
    <div class="hint">Min. 2 karakter. Bisa banyak sekaligus: pisahkan dengan koma, spasi, atau baris baru (boleh paste dari Excel).</div>
    <div class="foot"><button class="clr" id="popClear">Clear</button></div>`);
  const inp=$("#popSearch"); inp.focus();
  let t; inp.addEventListener("input",(e)=>{ clearTimeout(t); const v=e.target.value.trim();
    t=setTimeout(()=>{ if(v.length===0||v.length>=2){ state.colFilters[col.filterKey]=v; state.page=1; loadDashboard(true); } },300); });
  $("#popClear").addEventListener("click",()=>{ state.colFilters[col.filterKey]=""; state.page=1; closePop(); loadDashboard(); });
}

// v16: Buyer filter also offers Region buttons (a click ticks every buyer code of that region)
function regionBarHtml(col){
  if(col.key!=="buyer") return "";
  const map=lastFacets.buyerRegion||{}; const cnt={};
  Object.keys(map).forEach(c=>{ const g=map[c]||"(no region)"; cnt[g]=(cnt[g]||0)+1; });
  const names=Object.keys(cnt).sort((a,b)=>(a==="(no region)")-(b==="(no region)")||a.localeCompare(b));
  if(!names.length) return "";
  if(!document.getElementById("rgCss")){ const s=document.createElement("style"); s.id="rgCss";
    s.textContent=".rg-bar{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0 2px}.rg-lab{font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted,#8a919e);margin-top:8px}"+
      ".rg-chip{border:1px solid var(--line,#e6e8ec);background:var(--card,#fff);color:var(--text,#2b2f36);border-radius:14px;padding:3px 10px;font:inherit;font-size:11px;font-weight:600;cursor:pointer}"+
      ".rg-chip i{font-style:normal;font-weight:400;color:var(--muted,#8a919e);margin-left:4px}.rg-chip.part{border-color:var(--accent,#a6192e);color:var(--accent,#a6192e)}"+
      ".rg-chip.on{background:var(--accent,#a6192e);border-color:var(--accent,#a6192e);color:#fff}.rg-chip.on i{color:#fff}.opt .opt-sub{margin-left:auto;font-size:10px;color:var(--muted,#8a919e)}";
    document.head.appendChild(s); }
  return '<div class="rg-lab">Region</div><div class="rg-bar" id="rgBar">'+names.map(n=>'<button type="button" class="rg-chip" data-rg="'+n.replace(/"/g,"&quot;")+'">'+n+'<i>'+cnt[n]+'</i></button>').join("")+'</div>';
}
function wireRegionBar(col){
  const bar=$("#rgBar"); if(!bar) return;
  const map=lastFacets.buyerRegion||{};
  const inputs=()=>[...$("#popList").querySelectorAll("input[type=checkbox]")];
  const codesOf=(rg)=>inputs().filter(i=>((map[i.value]||"(no region)")===rg));
  const paint=()=>bar.querySelectorAll(".rg-chip").forEach(b=>{ const l=codesOf(b.dataset.rg), c=l.filter(i=>i.checked).length; b.classList.toggle("on",l.length>0&&c===l.length); b.classList.toggle("part",c>0&&c<l.length); });
  bar.addEventListener("click",(e)=>{ const b=e.target.closest(".rg-chip"); if(!b) return; const l=codesOf(b.dataset.rg); const all=l.every(i=>i.checked); l.forEach(i=>{ i.checked=!all; }); paint(); });
  $("#popList").addEventListener("change",paint); paint();
}
function openMultiPop(iconEl, col){
  const vals=(lastFacets[col.facet]||[]);
  const selected=new Set(String(state.colFilters[col.filterKey]||"").split(",").map(x=>x.trim()).filter(Boolean));
  const opts=vals.map(v=>`<label class="opt"><input type="checkbox" value="${v}" ${selected.has(v)?"checked":""}/> ${v}${col.key==="buyer"&&(lastFacets.buyerRegion||{})[v]?'<span class="opt-sub">'+lastFacets.buyerRegion[v]+'</span>':""}</label>`).join("");
  openPopAt(iconEl,`
    <input type="text" id="popFacetSearch" placeholder="Search ${col.label.toLowerCase()}... (min. 2 char)"/>
    ${regionBarHtml(col)}
    <div class="list" id="popList">${opts||'<div class="hint">Tidak ada nilai</div>'}</div>
    <div class="foot"><button class="clr" id="popClear">Clear</button><button class="apply" id="popApply">Apply</button></div>`);
  wireRegionBar(col);
  const search=$("#popFacetSearch");
  search.addEventListener("input",(e)=>{ const q=e.target.value.trim().toLowerCase();
    $("#popList").querySelectorAll(".opt").forEach(o=>{ const t=o.textContent.trim().toLowerCase(); o.style.display=(!q||q.length<2||t.includes(q))?"flex":"none"; }); });
  $("#popApply").addEventListener("click",()=>{
    const picked=[...$("#popList").querySelectorAll("input:checked")].map(i=>i.value);
    state.colFilters[col.filterKey]=picked.join(","); state.page=1; closePop(); loadDashboard();
  });
  $("#popClear").addEventListener("click",()=>{ state.colFilters[col.filterKey]=""; state.page=1; closePop(); loadDashboard(); });
}

// v13: Production Date filter = tree Year > Month > Date with checkboxes (like BCPRC)
function injectDateCss(){
  if(document.getElementById("dtCss")) return;
  const s=document.createElement("style"); s.id="dtCss";
  s.textContent=`
  .pop.dt-pop{ min-width:270px; max-width:320px; }
  .pop textarea{ width:100%; box-sizing:border-box; font:inherit; font-size:var(--fs-xs,12px); padding:7px 8px; border:1px solid var(--line,#dfe3ea); border-radius:7px; resize:vertical; background:var(--panel,#fff); color:var(--text,#222); }
  .dt-top{ display:flex; gap:6px; margin:8px 0; }
  .dt-top button{ flex:1; font-size:11px; font-weight:600; padding:5px 0; border:1px solid var(--line,#dfe3ea); border-radius:6px; background:var(--panel,#fff); color:var(--text,#222); cursor:pointer; }
  .dt-box{ border:1px solid var(--line,#dfe3ea); border-radius:8px; max-height:230px; overflow:auto; padding:6px 8px; }
  .dt-row{ display:flex; align-items:center; gap:6px; padding:3px 0; font-size:12.5px; color:var(--text,#222); }
  .dt-row label{ display:flex; align-items:center; gap:6px; cursor:pointer; flex:1; }
  .dt-tg{ width:16px; text-align:center; cursor:pointer; color:var(--muted,#7a8494); font-weight:700; user-select:none; }
  .dt-kids{ margin-left:16px; } .dt-kids[hidden]{ display:none; }
  .dt-sep{ border-top:1px solid var(--line,#dfe3ea); margin:6px 0 2px; }
  .dt-opt{ display:flex; align-items:center; gap:6px; margin-top:8px; font-size:12px; color:var(--text,#222); cursor:pointer; }
  .dt-opt.red{ color:#c0392b; }
  `;
  document.head.appendChild(s);
}
function openDatePop(iconEl){
  injectDateCss();
  const dates=(lastFacets.date||[]).slice();
  const tok=String(state.colFilters.fDates||"").split(",").map(x=>x.trim()).filter(Boolean);
  const isSel=(d)=> !tok.length || tok.some(t=>d.startsWith(t));
  const MN=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const tree={};
  dates.forEach(d=>{ const y=d.slice(0,4), m=d.slice(0,7); ((tree[y]=tree[y]||{})[m]=tree[y][m]||[]).push(d); });
  let body="";
  Object.keys(tree).sort().forEach(y=>{
    let ms="";
    Object.keys(tree[y]).sort().forEach(m=>{
      const days=tree[y][m].map(d=>`<div class="dt-row" data-leaf="${d}"><label><input type="checkbox" class="dt-cb" data-d="${d}" ${isSel(d)?"checked":""}/> ${d}</label></div>`).join("");
      ms+=`<div class="dt-node" data-m="${m}"><div class="dt-row"><span class="dt-tg">+</span><label><input type="checkbox" class="dt-par"/> ${MN[parseInt(m.slice(5),10)-1]} ${y}</label></div><div class="dt-kids" hidden>${days}</div></div>`;
    });
    body+=`<div class="dt-node" data-y="${y}"><div class="dt-row"><span class="dt-tg">+</span><label><input type="checkbox" class="dt-par"/> ${y}</label></div><div class="dt-kids" hidden>${ms}</div></div>`;
  });
  openPopAt(iconEl,`
    <input type="text" id="dtSearch" placeholder="Search date..."/>
    <div class="dt-top"><button id="dtExp">Expand all</button><button id="dtCol">Collapse all</button></div>
    <div class="dt-box">
      <div class="dt-row"><label><input type="checkbox" id="dtAll"/> <b>(Select All)</b></label></div>
      <div class="dt-sep"></div>
      ${body || '<div class="hint" style="padding:6px 0">Tidak ada tanggal.</div>'}
    </div>
    <label class="dt-opt"><input type="checkbox" id="popHideEmpty" ${state.colFilters.fHideEmptyDate?"checked":""}/><span>Hide No Production Plan</span></label>
    <label class="dt-opt red"><input type="checkbox" id="popDelayed" ${state.colFilters.fDelayed?"checked":""}/><span>Delayed (min. 1 Box/Label/QSG delayed)</span></label>
    <div class="foot"><button class="clr" id="popClear">Clear</button><button class="apply" id="popApply">Apply</button></div>`);
  popEl.classList.add("dt-pop");
  const root=popEl;
  const leaves=()=>[...root.querySelectorAll(".dt-cb")];
  const sync=()=>{
    root.querySelectorAll(".dt-node").forEach(n=>{
      const cbs=[...n.querySelectorAll(".dt-cb")]; const p=n.querySelector(":scope > .dt-row .dt-par"); if(!p||!cbs.length) return;
      const c=cbs.filter(x=>x.checked).length; p.checked=c===cbs.length; p.indeterminate=c>0&&c<cbs.length;
    });
    const all=leaves(), a=$("#dtAll"); const c=all.filter(x=>x.checked).length; a.checked=all.length>0&&c===all.length; a.indeterminate=c>0&&c<all.length;
  };
  root.querySelectorAll(".dt-par").forEach(p=>p.addEventListener("change",()=>{ p.closest(".dt-node").querySelectorAll(".dt-cb").forEach(x=>{ if(x.closest(".dt-row").style.display!=="none") x.checked=p.checked; }); sync(); }));
  root.querySelectorAll(".dt-cb").forEach(x=>x.addEventListener("change",sync));
  $("#dtAll").addEventListener("change",(e)=>{ leaves().forEach(x=>{ if(x.closest(".dt-row").style.display!=="none") x.checked=e.target.checked; }); sync(); });
  root.querySelectorAll(".dt-tg").forEach(t=>t.addEventListener("click",()=>{ const k=t.closest(".dt-node").querySelector(":scope > .dt-kids"); k.hidden=!k.hidden; t.textContent=k.hidden?"+":"−"; }));
  const setAll=(open)=>root.querySelectorAll(".dt-node").forEach(n=>{ const k=n.querySelector(":scope > .dt-kids"), t=n.querySelector(":scope > .dt-row .dt-tg"); k.hidden=!open; t.textContent=open?"−":"+"; });
  $("#dtExp").addEventListener("click",()=>setAll(true));
  $("#dtCol").addEventListener("click",()=>setAll(false));
  $("#dtSearch").addEventListener("input",(e)=>{
    const q=e.target.value.trim();
    root.querySelectorAll("[data-leaf]").forEach(r=>{ r.style.display=(!q||r.dataset.leaf.includes(q))?"":"none"; });
    root.querySelectorAll(".dt-node").forEach(n=>{
      const any=[...n.querySelectorAll("[data-leaf]")].some(r=>r.style.display!=="none"); n.style.display=any?"":"none";
      if(q&&any){ n.querySelector(":scope > .dt-kids").hidden=false; const t=n.querySelector(":scope > .dt-row .dt-tg"); if(t) t.textContent="−"; }
    });
  });
  sync();
  $("#popApply").addEventListener("click",()=>{
    const all=leaves(), on=all.filter(x=>x.checked);
    let v="";
    if(on.length===0 && all.length) v="-";
    else if(on.length<all.length){
      const t=[];
      Object.keys(tree).forEach(y=>{
        const yd=[].concat(...Object.values(tree[y]));
        if(yd.every(d=>on.some(x=>x.dataset.d===d))){ t.push(y); return; }
        Object.keys(tree[y]).forEach(m=>{
          if(tree[y][m].every(d=>on.some(x=>x.dataset.d===d))) t.push(m);
          else tree[y][m].forEach(d=>{ if(on.some(x=>x.dataset.d===d)) t.push(d); });
        });
      });
      v=t.join(",");
    }
    state.colFilters.fDates=v;
    state.colFilters.fDateFrom=""; state.colFilters.fDateTo="";
    state.colFilters.fHideEmptyDate=$("#popHideEmpty").checked ? "1" : "";
    state.colFilters.fDelayed=$("#popDelayed").checked ? "1" : "";
    state.page=1; closePop(); loadDashboard();
  });
  $("#popClear").addEventListener("click",()=>{
    state.colFilters.fDates=""; state.colFilters.fDelayed=""; state.colFilters.fDateFrom=""; state.colFilters.fDateTo=""; state.colFilters.fHideEmptyDate="";
    state.page=1; closePop(); loadDashboard();
  });
}

let headerBuilt=false;
function buildHeader(){
  if(headerBuilt) return;
  const thead=$("#modelTable thead"); if(!thead) return;
  const tr=thead.querySelector("tr"); const ths=tr.querySelectorAll("th");
  const oldFR=thead.querySelector(".filter-row"); if(oldFR) oldFR.remove();
  ths.forEach((th,i)=>{
    const col=COLS[i];
    const active = isColFiltered(col) ? "active" : "";
    let icon="";
    if(col.ctrl==="search") icon=`<span class="th-ic ${active}" data-ic="search">${IC.search}</span>`;
    else if(col.ctrl==="multi") icon=`<span class="th-ic ${active}" data-ic="filter">${IC.filter}</span>`;
    else if(col.ctrl==="date") icon=`<span class="th-ic ${active}" data-ic="cal">${IC.cal}</span>`;
    th.innerHTML=`<span class="th-inner"><span class="th-label">${col.label}</span><span class="th-sort" data-sort>\u2195</span>${icon}</span>`;
    th.querySelector(".th-label").addEventListener("click",()=>toggleSort(col));
    th.querySelector("[data-sort]").addEventListener("click",(e)=>{e.stopPropagation();toggleSort(col);});
    const ic=th.querySelector(".th-ic");
    if(ic) ic.addEventListener("click",(e)=>{
      e.stopPropagation();
      const wasOpen=ic.classList.contains("active-open");
      closePop();
      document.querySelectorAll(".th-ic").forEach(x=>x.classList.remove("active-open"));
      if(wasOpen) return;
      ic.classList.add("active-open");
      if(col.ctrl==="search") openSearchPop(ic,col);
      else if(col.ctrl==="multi") openMultiPop(ic,col);
      else if(col.ctrl==="date") openDatePop(ic,col);
    });
  });
  headerBuilt=true;
}

function isColFiltered(col){
  if(col.ctrl==="date") return !!(state.colFilters.fDateFrom||state.colFilters.fDateTo||state.colFilters.fHideEmptyDate||state.colFilters.fDates||state.colFilters.fDelayed);
  if(col.filterKey) return !!state.colFilters[col.filterKey];
  return false;
}
function toggleSort(col){
  if(state.sortBy===col.key) state.sortDir=state.sortDir==="asc"?"desc":"asc";
  else { state.sortBy=col.key; state.sortDir="asc"; }
  state.page=1; loadDashboard();
}
function refreshHeaderState(){
  const ths=document.querySelectorAll("#modelTable thead tr:first-child th");
  ths.forEach((th,i)=>{
    const col=COLS[i];
    const sort=th.querySelector("[data-sort]");
    if(sort){ if(state.sortBy===col.key){ sort.classList.add("on"); sort.textContent=state.sortDir==="asc"?"\u25B2":"\u25BC"; } else { sort.classList.remove("on"); sort.textContent="\u2195"; } }
    const ic=th.querySelector(".th-ic");
    if(ic){ ic.classList.toggle("active", isColFiltered(col)); }
  });
}

function statusCell(raw,cat){ return `<td><span class="status ${cat||""}">${raw||"-"}</span></td>`; }

function woCell(r){
  if(!r.woFirst) return '<span class="wo-none">-</span>';
  const e=(s)=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  return e(r.woFirst)+(r.woCount>1?' <span class="wo-more">+'+(r.woCount-1)+'</span>':"");
}
function picCell(r){
  const e=(s)=>String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  return '<td class="wb-pic" title="'+e(r.picTip||"")+'">'+(r.pic?e(r.pic):"-")+"</td>";
}
function renderTable(data){
  const body=$("#tableBody");
  if(!data.rows.length){ body.innerHTML=`<tr><td colspan="10" style="text-align:center;color:var(--muted);padding:24px">Tidak ada data</td></tr>`; }
  else{ body.innerHTML=data.rows.map(r=>`<tr data-suffix="${encodeURIComponent(r.modelSuffix)}">
    <td class="hist-cell" data-hist="model">${r.modelSuffix}${r.hasHistory?'<i class="hist-dot"></i>':""}${r.fresh?'<span class="wb-new" title="Added or changed in the last 24 hours">NEW</span>':""}${window.nprmsCopyBtns?window.nprmsCopyBtns(r):""}</td><td title="${r.region?"Region: "+r.region:""}">${r.buyer||"-"}</td><td>${r.market}</td><td>${r.year||"-"}</td>${statusCell(r.boxStatus,r.box)}${statusCell(r.labelStatus,r.label)}${statusCell(r.qsgStatus,r.qsg)}<td>${r.productionDate}</td><td class="hist-cell wo-cell" data-hist="wo">${woCell(r)}</td>${picCell(r)}</tr>`).join(""); }
  body.querySelectorAll("tr[data-suffix]").forEach((tr)=>{tr.addEventListener("click",()=>{body.querySelectorAll("tr").forEach(x=>x.classList.remove("active"));tr.classList.add("active");loadModel(tr.getAttribute("data-suffix"));});});
  $("#rowsShown").textContent=data.rows.length;
  $("#recordsInfo").textContent=data.totalRecords?`${(data.page-1)*data.pageSize+1} - ${(data.page-1)*data.pageSize+data.rows.length} of ${data.totalRecords} records`:`0 records`;
  $("#pageInfo").textContent=`Page ${data.page} of ${data.totalPages}`;
  $("#prevPage").disabled=data.page<=1; $("#nextPage").disabled=data.page>=data.totalPages;
  state.totalPages=data.totalPages;
  if(data.updatedAt) $("#updatedAt").textContent=new Date(data.updatedAt).toLocaleString("id-ID");
}

function buildParams(){
  const p=new URLSearchParams({page:state.page,q:state.q,pageSize:state.pageSize});
  if(state.sortBy){p.set("sortBy",state.sortBy);p.set("sortDir",state.sortDir);}
  for(const [k,v] of Object.entries(state.colFilters)) if(v) p.set(k,v);
  return p;
}
window.__prmsBuildParams = buildParams;

async function loadDashboard(keepPop){
  buildHeader(); buildPageSizeSelector(); buildSyncButton();
  const res=await fetch("api/dashboard?"+buildParams().toString());
  const data=await res.json();
  lastFacets=data.facets||{};
  renderKPI(data.kpi); renderTable(data); refreshHeaderState();
  if(!keepPop) closePop();
}

async function loadModel(suffixEnc){
  const res=await fetch("api/model/"+suffixEnc);
  const box=$("#partContent");
  if(!res.ok){box.innerHTML=`<div class="part-notfound"><div class="ic">&#9888;</div><b>Model tidak ditemukan</b></div>`;return;}
  const d=await res.json();
  box.classList.remove("part-empty");
  if(d.notFound){
    box.innerHTML=`<div class="part-model">${d.modelSuffix}</div>
      <div class="part-notfound"><div class="ic">&#128269;</div><b>Data not found, need to sync</b>
      <p style="font-size:var(--fs-xs)">Klik tombol <b>&#8635; Sync NPDM</b> untuk mengambil P/N model ini dari NPDM.</p></div>`;
    return;
  }
  box.innerHTML=`<div class="part-model">${d.modelSuffix} <span class="src-tag src-db">DB NPDM</span></div>
    <table class="part-table"><thead><tr><th>Part No.</th><th>PIC</th><th>Release Target</th><th>Delay Signal</th></tr></thead><tbody>
    ${d.parts.map(p=>`<tr>
      <td><div style="font-weight:600">${p.no||"-"}</div>
        <span class="chip" style="background:${COLOR_OF[p.status]||"#adb3bd"}">${p.part}</span></td>
      <td>${p.pic||"-"}</td><td>${p.releaseTarget||"-"}</td>
      <td><span class="signal" style="color:${COLOR_OF[p.status]||"#6b7280"}">${p.delaySignal||"-"}</span>${p.syncFailed?'<span class="v92-warn" title="'+p.syncFailed.tip+'">&#9888; sync failed</span>':""}</td>
    </tr>`).join("")}</tbody></table>`;
  try{ document.dispatchEvent(new CustomEvent("prms:model-loaded",{detail:d})); }catch(e){}   // v14: detail-ui.js builds the GMES line + W/O history
}

async function getNpdmToken(){
  const res = await fetch(NPDM_LOGIN_URL, {
    method:"POST", credentials:"include",
    headers:{ "Content-Type":"application/json", "Accept":"application/json, text/plain, */*", "BusinessUnit":NPDM_BUSINESS_UNIT },
    body: JSON.stringify({ omfAuthenticationVO:{ expiredHoursAfter: NPDM_EXPIRED_HOURS } }),
  });
  if(!res.ok){
    if(res.status===401||res.status===403) throw new Error("Belum login di NPDM (HTTP "+res.status+"). Buka & login NPDM dulu.");
    throw new Error("Gagal login SSO (HTTP "+res.status+").");
  }
  let token = res.headers.get("authorization") || res.headers.get("Authorization") || "";
  token = token.replace(/^Bearer\s+/i,"").trim();
  if(!token){
    let j=null; try{ j=await res.json(); }catch(_){}
    if(j){
      const vo=(j.data&&j.data.omfAuthenticationVO)||j.omfAuthenticationVO||{};
      token = vo.token||vo.accessToken||vo.authToken||
              (j.data&&(j.data.token||j.data.accessToken||j.data.authToken))||
              j.token||j.accessToken||"";
      token = String(token||"").replace(/^Bearer\s+/i,"").trim();
    }
  }
  if(!token) throw new Error("Token tidak terbaca dari respons SSO (kemungkinan terblokir CORS).");
  return token;
}

let syncBuilt=false, syncPollTimer=null, autoResuming=false;
function buildSyncButton(){
  if(syncBuilt) return;
  const tools=document.querySelector(".table-tools");
  if(tools){ const b=document.createElement("button"); b.className="btn-sync"; b.id="syncBtn"; b.innerHTML="\u21BB Sync NPDM"; b.addEventListener("click",openSyncModal); tools.appendChild(b); }
  const ov=document.createElement("div"); ov.className="ov"; ov.id="syncOv";
  ov.innerHTML=`<div class="ov-card">
    <h2>Sync NPDM &rarr; Database</h2>
    <div class="sub">Ambil Box (MAY), Label Energy (MEZ), Manual (MFL) + status untuk semua model.</div>
    <div id="syncStart">
      <div class="auth-box">
        <div class="auth-row"><span class="auth-dot" id="authDot"></span><span id="authText">Menggunakan sesi login NPDM Anda secara otomatis.</span></div>
        <div class="auth-note">
          Pastikan Anda sudah login di <b>NPDM</b>. Token diambil otomatis oleh server dari sesi Anda.
          <a class="auth-link" id="openNpdm">Buka NPDM &#8599;</a> &nbsp;&middot;&nbsp;
          <button class="auth-link" id="toggleAdv" type="button">Cara manual (jika otomatis gagal)</button>
        </div>
        <div class="auth-adv" id="syncFallback">
          <textarea id="syncCurl" placeholder="Fallback: tempel cURL / cookie .lge.com dari NPDM"></textarea>
          <div class="ov-hint">Login NPDM &rarr; F12 &rarr; Network &rarr; find-model-list-paging &rarr; klik-kanan &rarr; Copy as cURL (bash).</div>
        </div>
      </div>
    </div>
    <div class="prog" id="syncProg">
      <div class="prog-top">
        <div class="prog-ring">
          <svg width="120" height="120" viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="52" fill="none" stroke="#eef0f3" stroke-width="12"/>
            <circle id="pRing" cx="60" cy="60" r="52" fill="none" style="stroke:var(--accent)" stroke-width="12" stroke-linecap="round" stroke-dasharray="327" stroke-dashoffset="327" transform="rotate(-90 60 60)" />
          </svg>
          <div class="t"><div class="prog-pct" id="pPct">0%</div><div class="prog-cnt" id="pCnt">0/0</div></div>
        </div>
        <div class="prog-stats">
          <div><b class="c-green" id="pSaved">0</b><span>Part tersimpan</span></div>
          <div><b class="c-gray" id="pEmpty">0</b><span>Model kosong</span></div>
          <div><b class="c-red" id="pFail">0</b><span>Gagal</span></div>
          <div><b class="c-blue" id="pEta">-</b><span>Estimasi sisa</span></div>
        </div>
      </div>
      <div class="prog-log" id="pLog"></div>
    </div>
    <div class="ov-actions">
      <button class="ov-btn ov-gray" id="syncClose">Tutup</button>
      <button class="ov-btn ov-gray" id="syncStop" style="display:none">Hentikan</button>
      <button class="ov-btn ov-primary" id="syncGo">Mulai Sinkronisasi</button>
    </div>
  </div>`;
  document.body.appendChild(ov);
  $("#syncClose").addEventListener("click",closeSyncModal);
  $("#syncGo").addEventListener("click",onSyncGo);
  $("#syncStop").addEventListener("click",async()=>{ await api("api/sync/stop"); });
  $("#openNpdm").addEventListener("click",()=>window.open(NPDM_BASE,"_blank","noopener"));
  $("#toggleAdv").addEventListener("click",()=>{ $("#syncFallback").classList.toggle("show"); syncGoLabel(); });
  syncBuilt=true;
}

async function api(url,body){ const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body||{})}); return r.json(); }
function openSyncModal(){ $("#syncOv").classList.add("show"); setAuth("", "Token akan diambil otomatis dari sesi login NPDM Anda."); startPolling(); }
function closeSyncModal(){ $("#syncOv").classList.remove("show"); loadDashboard(); }
function setAuth(kind, text, spinning){
  const dot=$("#authDot"), t=$("#authText"); if(!dot||!t) return;
  dot.className="auth-dot"+(kind?(" "+kind):"");
  t.innerHTML=(spinning?'<span class="mini-spin"></span> ':"")+text;
}
function fallbackActive(){ const f=$("#syncFallback"); return f && f.classList.contains("show"); }
function syncGoLabel(){ const g=$("#syncGo"); if(g) g.textContent = fallbackActive() ? "Mulai (Manual)" : "Mulai Sinkronisasi"; }
function showTokenFallback(msg){
  const f=$("#syncFallback"); if(f) f.classList.add("show");
  setAuth("err", (msg||"Gagal ambil token otomatis.")+" Gunakan cara manual di bawah, atau login NPDM lalu coba lagi.");
  syncGoLabel();
}
async function submitSync(action){
  const url = action==="resume" ? "api/sync/resume" : "api/sync/start";
  const fbVal=($("#syncCurl")&&$("#syncCurl").value.trim())||"";
  if(fallbackActive() && fbVal){
    setAuth("warn","Memproses (manual)...", true);
    return api(url,{ curl: fbVal });
  }
  setAuth("warn","Menyambungkan lewat sesi NPDM...", true);
  let r = await api(url, {});
  if(r.ok) return r;
  try{
    setAuth("warn","Mengambil token dari browser...", true);
    const bearer=await getNpdmToken();
    r = await api(url,{ bearer });
    if(r.ok) return r;
  }catch(e){ r = { ok:false, error:e.message }; }
  return r;
}
async function onSyncGo(){
  const go=$("#syncGo"); go.disabled=true; go.textContent="Memproses...";
  try{
    const st=(await fetch("api/sync/progress").then(r=>r.json())).state;
    const r = await submitSync(st==="paused_token" ? "resume" : "start");
    if(!r.ok){ showTokenFallback(r.error); alert("Gagal: "+r.error); }
    else { setAuth("ok","Tersambung. Memulai..."); if($("#syncCurl")) $("#syncCurl").value=""; }
  }catch(e){ showTokenFallback(e.message); }
  finally{ go.disabled=false; syncGoLabel(); }
}
async function tryAutoResume(){
  if(autoResuming) return; autoResuming=true;
  try{
    setAuth("warn","Token kedaluwarsa &mdash; menyambung ulang otomatis...", true);
    const r=await submitSync("resume");
    if(!r.ok){ showTokenFallback(r.error); }
    else { setAuth("ok","Token diperbarui. Melanjutkan..."); }
  }catch(e){ showTokenFallback("Gagal menyambung ulang otomatis: "+e.message); }
  finally{ setTimeout(()=>{ autoResuming=false; }, 4000); }
}
function startPolling(){ if(syncPollTimer) return; syncPollTimer=setInterval(pollSync,1000); pollSync(); }
async function pollSync(){
  try{
    const d=await fetch("api/sync/progress").then(r=>r.json());
    const running = d.state==="running"||d.state==="done"||d.state==="paused_token"||d.state==="stopping";
    $("#syncProg").classList.toggle("show", running && d.total>0);
    $("#syncStop").style.display = d.state==="running" ? "inline-block" : "none";
    $("#pPct").textContent=d.percent+"%"; $("#pCnt").textContent=d.processed+"/"+d.total;
    $("#pRing").style.strokeDashoffset=327*(1-d.percent/100);
    $("#pSaved").textContent=d.saved; $("#pEmpty").textContent=d.emptyModels; $("#pFail").textContent=d.failedModels;
    $("#pEta").textContent=d.state==="running"?fmtEta(d.etaSec):(d.state==="done"?"Selesai":"-");
    $("#pLog").textContent=(d.logs||[]).join("\n"); $("#pLog").scrollTop=$("#pLog").scrollHeight;
    if(d.state==="running"){ setAuth("ok","Tersambung. Sinkronisasi berjalan..."); }
    else if(d.state==="done"){ setAuth("ok","Selesai. "+(d.message||"")); }
    if(d.state==="paused_token"){ tryAutoResume(); }
  }catch(e){}
}
function fmtEta(s){ if(s==null)return "-"; if(s<60)return s+"s"; const m=Math.floor(s/60),x=s%60; if(m<60)return m+"m "+x+"s"; const h=Math.floor(m/60); return h+"j "+(m%60)+"m"; }

let searchTimer;
$("#search").addEventListener("input",(e)=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{state.q=e.target.value.trim();state.page=1;loadDashboard();},300);});
$("#clearSearch").addEventListener("click",()=>{$("#search").value="";state.q="";state.page=1;loadDashboard();});
const oldFilter=$("#filter"); if(oldFilter) oldFilter.style.display="none";
$("#prevPage").addEventListener("click",()=>{if(state.page>1){state.page--;loadDashboard();}});
$("#nextPage").addEventListener("click",()=>{if(state.page<state.totalPages){state.page++;loadDashboard();}});
$("#exportBtn").addEventListener("click",()=>{window.location="api/export?"+buildParams().toString();});

loadDashboard();
window.loadDashboard = loadDashboard;

window.__prmsResetFilters = function () {
  try {
    state.q = ""; state.sortBy = ""; state.sortDir = "asc";
    state.colFilters = { fModelSuffix:"", fWo:"", fMarket:"", fBox:"", fLabel:"", fQsg:"", fDateFrom:"", fDateTo:"", fHideEmptyDate:"", fDates:"", fDelayed:"", fBuyer:"" };
    state.page = 1;
    var s = document.getElementById("search"); if (s) s.value = "";
    if (typeof closePop === "function") { try { closePop(); } catch (e) {} }
    loadDashboard();
  } catch (e) { location.reload(); }
};

