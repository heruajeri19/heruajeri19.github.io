// ============================================================================
//  data-sync-ui.js  —  Single "Data Sync" button for the PRMS Dashboard.
//  One modal split in two:
//    LEFT  = GMES Sync   (date range + Start + Cancel)
//    RIGHT = NPDM Sync   (Sync All / Sync New)
//  Self-contained. Add: <script src="data-sync-ui.js"></script> after app.js.
//
//  ======================= PERUBAHAN v7 (2026-09) ============================
//  Bagian NPDM mendapat satu pilihan baru: "Re-read Description & Reference
//  Model".
//
//  Sejak v7, sebelum menarik BOM setiap model dibuka dulu di NPDM untuk
//  membaca Description (menyaring model "Commercial") dan Reference Model
//  (menentukan suffix mana yang BOM-nya benar-benar dikelola PIC R&D).
//  Hasil pembacaan itu DISIMPAN, sehingga sync rutin tidak memanggil NPDM
//  lebih banyak dari sebelumnya.
//
//  Centang pilihan ini HANYA bila Reference Model / Description di NPDM
//  memang berubah dan hasil tersimpan perlu diperbarui. Prosesnya lebih lama
//  karena setiap model dibaca ulang.
//
//  Ringkasan hasil resolve (berapa Commercial dilewati, berapa memakai
//  Reference Model, berapa verifikasi QSG disalin) ikut ditampilkan pada
//  baris statistik NPDM.
// ============================================================================
(function () {
  const $ = (s, r=document) => r.querySelector(s);
  const NPDM_BASE = "https://npdm.lge.com";
  const NPDM_LOGIN_URL = NPDM_BASE + "/api/foundation/user/login/sso?ssoRedirect=none";
  const NPDM_BU = "HE";
  const NPDM_EXP_HOURS = 18;

  const css = `
    #syncBtn, #gmesBtn { display:none !important; }
    .ds-btn{background:var(--accent,#a6192e);color:#fff;border:none;border-radius:8px;padding:8px 16px;
      font-size:13px;font-weight:700;cursor:pointer;margin-left:8px;display:inline-flex;align-items:center;gap:7px}
    .ds-btn:hover{background:var(--accent-deep,#7a1224)}
    .ds-btn .ic{width:15px;height:15px}
    .ds-ov{position:fixed;inset:0;background:rgba(20,24,31,.55);display:none;align-items:center;justify-content:center;padding:20px;z-index:120}
    .ds-ov.show{display:flex}
    .ds-modal{background:var(--card,#fff);border-radius:16px;max-width:920px;width:100%;max-height:90vh;overflow:auto;box-shadow:0 24px 70px rgba(0,0,0,.32)}
    .ds-head{padding:18px 22px;border-bottom:1px solid var(--line,#e6e8ec);display:flex;align-items:center;justify-content:space-between}
    .ds-head h2{font-size:17px;margin:0;color:var(--text,#1f2937)}
    .ds-x{border:none;background:none;font-size:22px;color:#9aa1ac;cursor:pointer;line-height:1}
    .ds-body{display:grid;grid-template-columns:1fr 1px 1fr;gap:0}
    .ds-col{padding:20px 22px}
    .ds-div{background:var(--line,#e6e8ec)}
    .ds-col h3{font-size:14px;margin:0 0 2px;color:var(--text,#1f2937);display:flex;align-items:center;gap:8px}
    .ds-col .tag{font-size:10px;font-weight:700;padding:2px 8px;border-radius:10px;color:#fff}
    .tag-gmes{background:#6d28d9}.tag-npdm{background:var(--accent,#a6192e)}
    .ds-col .desc{font-size:12px;color:var(--muted,#8a919e);margin:4px 0 14px;line-height:1.5}
    .ds-range{display:flex;align-items:center;gap:8px;background:#f6f4fb;border:1px solid #ece7f6;border-radius:10px;padding:10px 12px;font-size:12.5px;color:#4b3f68;margin-bottom:12px}
    .ds-range .spacer{flex:1}
    .ds-cal{width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;border-radius:7px;cursor:pointer;color:#6d28d9;background:#efeafc;border:1px solid #e2d9f7}
    .ds-cal:hover{background:#e5dcfb}.ds-cal svg{width:14px;height:14px}
    .ds-range b{color:#6d28d9}.ds-range .lbl{color:var(--muted,#8a919e)}
    .ds-pop{position:absolute;z-index:140;background:var(--card,#fff);border:1px solid var(--line,#e6e8ec);border-radius:12px;box-shadow:0 14px 40px rgba(20,30,50,.18);padding:14px;min-width:220px;display:none}
    .ds-pop.show{display:block}
    .ds-pop .l{font-size:10px;font-weight:700;color:var(--muted,#8a919e);margin:2px 0 4px}
    .ds-pop input[type=date]{width:100%;box-sizing:border-box;font-size:13px;padding:8px 9px;border:1px solid var(--line,#e6e8ec);border-radius:8px}
    .ds-pop .ft{display:flex;justify-content:space-between;align-items:center;margin-top:12px}
    .ds-pop .clr{background:none;border:none;color:#6d28d9;font-size:13px;font-weight:600;cursor:pointer}
    .ds-pop .apply{background:var(--accent,#a6192e);color:#fff;border:none;border-radius:8px;padding:7px 16px;font-size:13px;font-weight:600;cursor:pointer}
    .ds-go{flex:1;border:none;border-radius:9px;padding:11px;font-size:13.5px;font-weight:700;cursor:pointer;color:#fff}
    .ds-go.gmes{background:#6d28d9}.ds-go.gmes:hover{background:#5b21b6}
    .ds-go.cancel{background:#d33a2c}.ds-go.cancel:hover{background:#b8281b;flex:0 0 auto;padding:11px 18px}
    .ds-row2{display:flex;gap:8px}
    .ds-go.npdm-all{background:var(--accent,#a6192e)}.ds-go.npdm-all:hover{background:var(--accent-deep,#7a1224)}
    .ds-go.npdm-new{background:#0f766e}.ds-go.npdm-new:hover{background:#0c5f58}
    .ds-go:disabled{opacity:.5;cursor:default}
    .ds-hint{font-size:11px;color:#98a0ab;margin-top:8px;line-height:1.5}
    /* v7 — pilihan re-resolve */
    .ds-opt{display:flex;align-items:flex-start;gap:8px;margin-top:10px;padding:9px 11px;
      border:1px solid var(--line,#e6e8ec);border-radius:9px;background:#fbfcfd;cursor:pointer}
    .ds-opt input{margin-top:2px;width:14px;height:14px;cursor:pointer;flex-shrink:0}
    .ds-opt .t{font-size:12px;color:var(--text,#2b2f36);font-weight:600;line-height:1.4}
    .ds-opt .s{font-size:11px;color:var(--muted,#8a919e);line-height:1.5;margin-top:2px}
    .ds-prog{display:none;margin-top:14px}.ds-prog.show{display:block}
    .ds-bar{height:8px;background:#eef0f3;border-radius:6px;overflow:hidden}
    .ds-bar > i{display:block;height:100%;width:0;border-radius:6px;transition:width .4s}
    .ds-bar.gmes > i{background:#6d28d9}.ds-bar.npdm > i{background:var(--accent,#a6192e)}
    .ds-pline{display:flex;justify-content:space-between;font-size:12px;color:#4b5563;margin:8px 0 4px}
    .ds-pline b{color:var(--text,#1f2937)}
    .ds-stats{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:11.5px;color:#6b7280;margin-top:4px}
    .ds-stats b{color:var(--text,#1f2937)}
    .ds-log{background:#0f1720;color:#c8d3de;border-radius:8px;padding:9px;height:104px;overflow:auto;font-family:monospace;font-size:10.5px;white-space:pre-wrap;margin-top:10px}
    .ds-status{display:flex;align-items:center;gap:7px;font-size:12px;color:#6b7280;margin-top:8px}
    .ds-dot{width:8px;height:8px;border-radius:50%;background:#adb3bd;flex-shrink:0}
    .ds-dot.ok{background:#1a7f4b}.ds-dot.warn{background:#e6a500}.ds-dot.err{background:#d33a2c}
    .ds-spin{width:12px;height:12px;border:2px solid #cfd6de;border-top-color:var(--accent,#a6192e);border-radius:50%;display:inline-block;animation:dss 1s linear infinite;vertical-align:middle}
    @keyframes dss{to{transform:rotate(360deg)}}
    .ds-foot{padding:12px 22px;border-top:1px solid var(--line,#e6e8ec);text-align:right}
    .ds-close{background:#8a919e;color:#fff;border:none;border-radius:8px;padding:9px 18px;font-size:13px;font-weight:600;cursor:pointer}
    @media (max-width:760px){ .ds-body{grid-template-columns:1fr} .ds-div{display:none} }
  `;
  const st=document.createElement("style"); st.textContent=css; document.head.appendChild(st);

  const IC = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>`;
  const IC_CAL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>`;

  let ov, pop, gPoll=null, nPoll=null, built=false;
  let rng = { from:"", to:"" };
  let npdmResuming=false;

  function todayIso(){ return new Date().toISOString().slice(0,10); }
  function plus3(iso){ const d=new Date((iso||todayIso())+"T00:00:00"); d.setMonth(d.getMonth()+3); return d.toISOString().slice(0,10); }
  function fmt(iso){ if(!iso) return ""; const d=new Date(iso+"T00:00:00"); return isNaN(d)?iso:d.toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}); }
  function effFrom(){ return rng.from||todayIso(); }
  function effTo(){ return rng.to||plus3(rng.from); }
  function refreshRange(){ const el=$("#dsRangeText"); if(!el) return;
    const custom = rng.from||rng.to;
    el.innerHTML=`<b>${fmt(effFrom())}</b> &rarr; <b>${fmt(effTo())}</b>`+(custom?"":` <span class="lbl">(default: 3 months)</span>`); }

  function mount(){
    if(built) return;
    const tools=document.querySelector(".table-tools"); if(!tools) return;
    const b=document.createElement("button");
    b.className="ds-btn"; b.id="dataSyncBtn"; b.innerHTML=IC+"Data Sync";
    b.addEventListener("click", open);
    tools.appendChild(b);

    ov=document.createElement("div"); ov.className="ds-ov"; ov.id="dsOv";
    ov.innerHTML=`
      <div class="ds-modal">
        <div class="ds-head">
          <h2>Data Synchronization</h2>
          <button class="ds-x" id="dsX">&times;</button>
        </div>
        <div class="ds-body">
          <div class="ds-col">
            <h3><span class="tag tag-gmes">GMES</span> Model &amp; Production Date</h3>
            <div class="desc">Pull the model list and production date (earliest W/O Start Date) from GMES.</div>
            <div class="ds-range">
              <span class="lbl">Range:</span><span id="dsRangeText"></span>
              <span class="spacer"></span>
              <span class="ds-cal" id="dsCal" title="Set date range">${IC_CAL}</span>
            </div>
            <div class="ds-row2">
              <button class="ds-go gmes" id="dsGmesGo">Start GMES Sync</button>
              <button class="ds-go cancel" id="dsGmesCancel" style="display:none">Cancel</button>
            </div>
            <div class="ds-hint">Uses your SSO session (same as NPDM).</div>
            <div class="ds-prog" id="dsGmesProg">
              <div class="ds-bar gmes"><i id="dsGmesBar"></i></div>
              <div class="ds-pline"><span id="dsGmesPct">0%</span><span id="dsGmesCnt">0/0 pages</span></div>
              <div class="ds-stats">
                <span>Rows: <b id="dsGmesRows">0</b></span>
                <span>Models: <b id="dsGmesModels">0</b></span>
                <span>Saved: <b id="dsGmesSaved">0</b></span>
                <span>ETA: <b id="dsGmesEta">-</b></span>
              </div>
              <div class="ds-log" id="dsGmesLog"></div>
            </div>
            <div class="ds-status"><span class="ds-dot" id="dsGmesDot"></span><span id="dsGmesStatus">Idle.</span></div>
          </div>

          <div class="ds-div"></div>

          <div class="ds-col">
            <h3><span class="tag tag-npdm">NPDM</span> Part Numbers &amp; Status</h3>
            <div class="desc">Pull Box/Label/Manual parts &amp; revision status from NPDM for the models above.</div>
            <div class="ds-row2">
              <button class="ds-go npdm-all" id="dsNpdmAll">Sync All</button>
              <button class="ds-go npdm-new" id="dsNpdmNew">Sync New</button>
            </div>
            <div class="ds-hint"><b>Sync All</b>: every model (also refreshes revisions). <b>Sync New</b>: only models not yet in the database (faster).</div>

            <label class="ds-opt" id="dsReresolveBox">
              <input type="checkbox" id="dsReresolve"/>
              <span>
                <span class="t">Re-read Description &amp; Reference Model</span>
                <span class="s">Normally these are read once and remembered, so a routine sync is not slower.
                Tick this only when the Reference Model or Description in NPDM has changed &mdash;
                every model is opened again, so it takes noticeably longer.</span>
              </span>
            </label>

            <div class="ds-prog" id="dsNpdmProg">
              <div class="ds-bar npdm"><i id="dsNpdmBar"></i></div>
              <div class="ds-pline"><span id="dsNpdmPct">0%</span><span id="dsNpdmCnt">0/0 models</span></div>
              <div class="ds-stats">
                <span>Saved: <b id="dsNpdmSaved">0</b></span>
                <span>Empty: <b id="dsNpdmEmpty">0</b></span>
                <span>Failed: <b id="dsNpdmFail">0</b></span>
                <span>ETA: <b id="dsNpdmEta">-</b></span>
              </div>
              <div class="ds-stats" id="dsResolveStats"></div>
              <div class="ds-log" id="dsNpdmLog"></div>
            </div>
            <div class="ds-status"><span class="ds-dot" id="dsNpdmDot"></span><span id="dsNpdmStatus">Idle.</span></div>
          </div>
        </div>
        <div class="ds-foot"><button class="ds-close" id="dsClose">Close</button></div>
      </div>`;
    document.body.appendChild(ov);

    pop=document.createElement("div"); pop.className="ds-pop"; document.body.appendChild(pop);
    document.addEventListener("click",(e)=>{ if(pop.classList.contains("show") && !pop.contains(e.target) && !e.target.closest("#dsCal")) closePop(); });

    $("#dsX").addEventListener("click", close);
    $("#dsClose").addEventListener("click", close);
    ov.addEventListener("click",(e)=>{ if(e.target===ov) close(); });
    $("#dsCal").addEventListener("click",(e)=>{ e.stopPropagation(); toggleCal(); });
    $("#dsGmesGo").addEventListener("click", gmesGo);
    $("#dsGmesCancel").addEventListener("click", gmesCancel);
    $("#dsNpdmAll").addEventListener("click", ()=> npdmGo("all"));
    $("#dsNpdmNew").addEventListener("click", ()=> npdmGo("new"));
    refreshRange();
    built=true;
  }

  function toggleCal(){
    if(pop.classList.contains("show")){ closePop(); return; }
    pop.innerHTML=`
      <div class="l">FROM</div><input type="date" id="dsFrom" value="${rng.from||""}"/>
      <div class="l" style="margin-top:10px">TO</div><input type="date" id="dsTo" value="${rng.to||""}"/>
      <div class="ft"><button class="clr" id="dsClr">Clear</button><button class="apply" id="dsApply">Apply</button></div>`;
    pop.classList.add("show");
    const r=$("#dsCal").getBoundingClientRect();
    pop.style.visibility="hidden";
    requestAnimationFrame(()=>{ let left=r.right+window.scrollX-pop.offsetWidth; if(left<8)left=8;
      pop.style.left=left+"px"; pop.style.top=(r.bottom+window.scrollY+6)+"px"; pop.style.visibility="visible"; });
    $("#dsApply").addEventListener("click",()=>{ rng.from=$("#dsFrom").value||""; rng.to=$("#dsTo").value||""; refreshRange(); closePop(); });
    $("#dsClr").addEventListener("click",()=>{ rng={from:"",to:""}; refreshRange(); closePop(); });
  }
  function closePop(){ if(pop) pop.classList.remove("show"); }

  async function api(url,body){ const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body||{})}); return r.json(); }
  function setStatus(which,kind,text,spin){ const d=$("#ds"+which+"Dot"),t=$("#ds"+which+"Status"); if(!d)return;
    d.className="ds-dot"+(kind?(" "+kind):""); t.innerHTML=(spin?'<span class="ds-spin"></span> ':"")+text; }

  function open(){ if(!ov) mount(); ov.classList.add("show"); refreshRange(); startPolls(); }
  function close(){ closePop(); if(ov) ov.classList.remove("show"); if(typeof window.loadDashboard==="function"){ try{window.loadDashboard();}catch(_){}} }

  // ---- GMES ----
  async function gmesGo(){
    const btn=$("#dsGmesGo"); btn.disabled=true; btn.textContent="Starting...";
    setStatus("Gmes","warn","Connecting via your session...",true);
    try{
      const r=await api("api/gmes/sync/start", { from: rng.from, to: rng.to });
      if(!r.ok){ setStatus("Gmes","err","Failed: "+r.error); alert("GMES failed: "+r.error); }
      else setStatus("Gmes","ok","Connected. Pulling data...");
    }catch(e){ setStatus("Gmes","err","Failed: "+e.message); }
    finally{ btn.disabled=false; btn.textContent="Start GMES Sync"; }
  }
  async function gmesCancel(){
    const c=$("#dsGmesCancel"); c.disabled=true; c.textContent="Cancelling...";
    setStatus("Gmes","warn","Cancelling...",true);
    try{ await api("api/gmes/sync/stop"); }catch(e){}
    setTimeout(()=>{ c.disabled=false; c.textContent="Cancel"; }, 500);
  }

  // ---- NPDM ----
  async function getNpdmToken(){
    const res=await fetch(NPDM_LOGIN_URL,{method:"POST",credentials:"include",
      headers:{"Content-Type":"application/json","Accept":"application/json, text/plain, */*","BusinessUnit":NPDM_BU},
      body:JSON.stringify({omfAuthenticationVO:{expiredHoursAfter:NPDM_EXP_HOURS}})});
    if(!res.ok){ if(res.status===401||res.status===403) throw new Error("Not logged in to NPDM (HTTP "+res.status+")."); throw new Error("SSO login failed (HTTP "+res.status+")."); }
    let token=(res.headers.get("authorization")||"").replace(/^Bearer\s+/i,"").trim();
    if(!token){ let j=null; try{j=await res.json();}catch(_){}
      if(j){ const vo=(j.data&&j.data.omfAuthenticationVO)||j.omfAuthenticationVO||{};
        token=vo.token||vo.accessToken||vo.authToken||(j.data&&(j.data.token||j.data.accessToken))||j.token||j.accessToken||""; token=String(token||"").replace(/^Bearer\s+/i,"").trim(); } }
    if(!token) throw new Error("Token not found in SSO response (possibly blocked by CORS).");
    return token;
  }

  // v7 — sertakan pilihan re-resolve pada payload.
  function syncPayload(mode){
    const cb = $("#dsReresolve");
    return { mode, reresolve: !!(cb && cb.checked) };
  }

  async function npdmSubmit(mode){
    setStatus("Npdm","warn","Connecting via your session...",true);
    let r=await api("api/sync/start", syncPayload(mode));
    if(r.ok) return r;
    try{
      setStatus("Npdm","warn","Fetching token from browser...",true);
      const bearer=await getNpdmToken();
      r=await api("api/sync/start",{ ...syncPayload(mode), bearer });
      if(r.ok) return r;
    }catch(e){ r={ok:false,error:e.message}; }
    return r;
  }

  async function npdmGo(mode){
    const a=$("#dsNpdmAll"), n=$("#dsNpdmNew");
    a.disabled=true; n.disabled=true;
    const btn = mode==="new"?n:a; const orig=btn.textContent; btn.textContent="Working...";
    try{
      const r=await npdmSubmit(mode);
      if(!r.ok){ setStatus("Npdm","err","Failed: "+r.error); alert("NPDM failed: "+r.error); }
      else if(r.total===0){ setStatus("Npdm","ok", (r.skipped?`No new models (${r.skipped} already exist).`:"Nothing to sync.")); }
      else {
        const cached = (r.cached != null && !r.reresolve) ? ` — ${r.cached} model memakai hasil resolve tersimpan` : "";
        setStatus("Npdm","ok",`Started (${mode.toUpperCase()}): ${r.total} models${cached}.`);
      }
    }catch(e){ setStatus("Npdm","err","Failed: "+e.message); }
    finally{ a.disabled=false; n.disabled=false; btn.textContent=orig; }
  }

  async function npdmAutoResume(){
    if(npdmResuming) return; npdmResuming=true;
    try{
      setStatus("Npdm","warn","Session expired — reconnecting...",true);
      let r=await api("api/sync/resume",{});
      if(!r.ok){ try{ const bearer=await getNpdmToken(); r=await api("api/sync/resume",{bearer}); }catch(e){ r={ok:false,error:e.message}; } }
      if(!r.ok) setStatus("Npdm","err","Reconnect failed: "+r.error);
      else setStatus("Npdm","ok","Token refreshed. Resuming...");
    }finally{ setTimeout(()=>{ npdmResuming=false; },4000); }
  }

  function startPolls(){
    if(!gPoll){ gPoll=setInterval(pollGmes,1000); pollGmes(); }
    if(!nPoll){ nPoll=setInterval(pollNpdm,1000); pollNpdm(); }
  }
  function fmtEta(s){ if(s==null)return "-"; if(s<60)return s+"s"; const m=Math.floor(s/60),x=s%60; if(m<60)return m+"m "+x+"s"; const h=Math.floor(m/60); return h+"h "+(m%60)+"m"; }

  async function pollGmes(){
    try{
      const d=await fetch("api/gmes/sync/progress").then(r=>r.json());
      const active=d.state==="running"||d.state==="done"||d.state==="stopping"||d.state==="error";
      $("#dsGmesProg").classList.toggle("show",active);
      $("#dsGmesCancel").style.display = (d.state==="running"||d.state==="stopping") ? "inline-block" : "none";
      $("#dsGmesGo").style.display = (d.state==="running"||d.state==="stopping") ? "none" : "inline-block";
      $("#dsGmesBar").style.width=(d.percent||0)+"%";
      $("#dsGmesPct").textContent=(d.percent||0)+"%";
      $("#dsGmesCnt").textContent=(d.pagesDone||0)+"/"+(d.totalPages||0)+" pages";
      $("#dsGmesRows").textContent=d.total||0;
      $("#dsGmesModels").textContent=d.models||0;
      $("#dsGmesSaved").textContent=d.saved||0;
      $("#dsGmesEta").textContent=d.state==="running"?fmtEta(d.etaSec):(d.state==="done"?"Done":"-");
      $("#dsGmesLog").textContent=(d.logs||[]).join("\n"); $("#dsGmesLog").scrollTop=$("#dsGmesLog").scrollHeight;
      if(d.state==="running") setStatus("Gmes","ok","Pulling GMES data...");
      else if(d.state==="stopping") setStatus("Gmes","warn","Cancelling...",true);
      else if(d.state==="done") setStatus("Gmes","ok",d.message||"Done.");
      else if(d.state==="error") setStatus("Gmes","err",d.message||"Error.");
      else if(d.state==="idle" && (d.pagesDone||0)>0) setStatus("Gmes","warn","Cancelled.");
    }catch(e){}
  }

  async function pollNpdm(){
    try{
      const d=await fetch("api/sync/progress").then(r=>r.json());
      const active=d.state==="running"||d.state==="done"||d.state==="paused_token"||d.state==="stopping";
      $("#dsNpdmProg").classList.toggle("show",active && d.total>0);
      $("#dsNpdmBar").style.width=(d.percent||0)+"%";
      $("#dsNpdmPct").textContent=(d.percent||0)+"%";
      $("#dsNpdmCnt").textContent=(d.processed||0)+"/"+(d.total||0)+" models";
      $("#dsNpdmSaved").textContent=d.saved||0;
      $("#dsNpdmEmpty").textContent=d.emptyModels||0;
      $("#dsNpdmFail").textContent=d.failedModels||0; try{ $("#dsNpdmFail").title=(d.failedList||[]).map(function(f){return f.model+": "+f.error;}).join(" | "); }catch(e){}
      $("#dsNpdmEta").textContent=d.state==="running"?fmtEta(d.etaSec):(d.state==="done"?"Done":"-");

      // v7 — ringkasan hasil resolve (hanya muncul bila memang ada isinya).
      const rs=$("#dsResolveStats");
      if(rs){
        const bits=[];
        if(d.commercialSkipped) bits.push(`Commercial skipped: <b>${d.commercialSkipped}</b>`);
        if(d.viaReference)      bits.push(`Using Reference Model: <b>${d.viaReference}</b>`);
        if(d.resolved)          bits.push(`Newly resolved: <b>${d.resolved}</b>`);
        if(d.qsgMigrated)       bits.push(`QSG verifications copied: <b>${d.qsgMigrated}</b>`);
        rs.innerHTML = bits.length ? bits.map(b=>`<span>${b}</span>`).join("") : "";
      }

      $("#dsNpdmLog").textContent=(d.logs||[]).join("\n"); $("#dsNpdmLog").scrollTop=$("#dsNpdmLog").scrollHeight;
      if(d.state==="running") setStatus("Npdm","ok",`Syncing${d.mode?(" ("+d.mode.toUpperCase()+")"):""}...`);
      else if(d.state==="done") setStatus("Npdm","ok",d.message||"Done.");
      else if(d.state==="paused_token") npdmAutoResume();
    }catch(e){}
  }

  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();

