// ============================================================================
//  gmes-ui.js  —  Tombol "GMES Sync" + modal, untuk PRMS Dashboard.
//  Self-contained: tombol di .table-tools (sebelah Sync NPDM).
//  BARU: pilih rentang tanggal (ikon kalender + popover FROM/TO) sebelum tarik data.
//        Default: hari ini → +3 bulan.
//  Auth server-side (cookie SSO diteruskan otomatis).
//  Pasang: <script src="gmes-ui.js"></script> di index.html (setelah app.js).
//  (TIDAK DIUBAH — dipertahankan sama persis seperti versi asli. Tombol ini
//   otomatis disembunyikan oleh data-sync-ui.js yang menggantikannya dengan
//   satu tombol "Data Sync" gabungan.)
// ============================================================================
(function () {
  const $ = (s, r=document) => r.querySelector(s);
  const css = `
    .gmes-btn{background:#6d28d9;color:#fff;border:none;border-radius:8px;padding:8px 14px;
      font-size:13px;font-weight:600;cursor:pointer;margin-left:8px;display:inline-flex;align-items:center;gap:7px}
    .gmes-btn:hover{background:#5b21b6}
    .gmes-btn .ic{width:14px;height:14px}
    .gmes-ov{position:fixed;inset:0;background:rgba(20,24,31,.55);display:none;align-items:center;justify-content:center;padding:20px;z-index:120}
    .gmes-ov.show{display:flex}
    .gmes-card{background:#fff;border-radius:16px;max-width:640px;width:100%;padding:24px;box-shadow:0 24px 70px rgba(0,0,0,.32)}
    .gmes-card h2{font-size:17px;margin:0 0 4px;color:#1f2937}
    .gmes-card .sub{font-size:12px;color:#8a919e;margin-bottom:14px}
    .gmes-range{display:flex;align-items:center;gap:10px;background:#f6f4fb;border:1px solid #ece7f6;border-radius:10px;padding:12px 14px;font-size:13px;color:#4b3f68;margin-bottom:14px}
    .gmes-range .lbl{color:#8a919e}
    .gmes-range b{color:#6d28d9}
    .gmes-range .spacer{flex:1}
    .gmes-cal{width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;cursor:pointer;color:#6d28d9;background:#efeafc;border:1px solid #e2d9f7}
    .gmes-cal:hover{background:#e5dcfb}
    .gmes-cal.on{background:#6d28d9;color:#fff}
    .gmes-cal svg{width:15px;height:15px}
    .gmes-pop{position:absolute;z-index:140;background:#fff;border:1px solid #e6e8ec;border-radius:12px;box-shadow:0 14px 40px rgba(20,30,50,.18);padding:14px;min-width:220px;display:none}
    .gmes-pop.show{display:block}
    .gmes-pop .l{font-size:10px;font-weight:700;color:#8a919e;letter-spacing:.5px;margin:2px 0 4px}
    .gmes-pop input[type=date]{width:100%;box-sizing:border-box;font-size:13px;padding:8px 9px;border:1px solid #e6e8ec;border-radius:8px;color:#2b2f36}
    .gmes-pop .ft{display:flex;justify-content:space-between;align-items:center;margin-top:12px}
    .gmes-pop .clr{background:none;border:none;color:#6d28d9;font-size:13px;font-weight:600;cursor:pointer}
    .gmes-pop .apply{background:#1f6f8f;color:#fff;border:none;border-radius:8px;padding:7px 16px;font-size:13px;font-weight:600;cursor:pointer}
    .gmes-prog{display:none;margin-top:6px}.gmes-prog.show{display:block}
    .gmes-top{display:flex;align-items:center;gap:18px}
    .gmes-ring{position:relative;width:120px;height:120px;flex-shrink:0}
    .gmes-ring .t{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
    .gmes-pct{font-size:24px;font-weight:800;color:#6d28d9}.gmes-cnt{font-size:11px;color:#8a919e}
    .gmes-stats{display:grid;grid-template-columns:repeat(2,auto);gap:6px 18px;font-size:12px}
    .gmes-stats b{font-size:16px;display:block;color:#1f2937}
    .gmes-stats span{color:#8a919e}
    .gmes-log{background:#0f1720;color:#c8d3de;border-radius:8px;padding:10px;height:120px;overflow:auto;font-family:monospace;font-size:11px;white-space:pre-wrap;margin-top:12px}
    .gmes-auth{font-size:12.5px;color:#6b7280;margin-top:6px;display:flex;align-items:center;gap:7px}
    .gmes-dot{width:9px;height:9px;border-radius:50%;background:#adb3bd}
    .gmes-dot.ok{background:#1a7f4b}.gmes-dot.warn{background:#e6a500}.gmes-dot.err{background:#d33a2c}
    .gmes-actions{margin-top:16px;display:flex;gap:8px;justify-content:flex-end}
    .gmes-b{border:none;border-radius:8px;padding:9px 16px;font-size:13px;font-weight:600;cursor:pointer;color:#fff}
    .gmes-go{background:#6d28d9}.gmes-stop{background:#8a919e;display:none}.gmes-close{background:#8a919e}
    .gmes-b:disabled{opacity:.5;cursor:default}
    .gmes-mini-spin{width:13px;height:13px;border:2px solid #cfd6de;border-top-color:#6d28d9;border-radius:50%;display:inline-block;animation:gsp 1s linear infinite;vertical-align:middle}
    @keyframes gsp{to{transform:rotate(360deg)}}
  `;
  const st=document.createElement("style"); st.textContent=css; document.head.appendChild(st);
  const IC = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h10"/><circle cx="18" cy="17" r="3"/></svg>`;
  const IC_CAL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>`;
  let ov, pop, pollTimer=null, built=false;
  let rng = { from:"", to:"" };
  function todayIso(){ return new Date().toISOString().slice(0,10); }
  function plusMonthsIso(n){ const d=new Date(); d.setMonth(d.getMonth()+n); return d.toISOString().slice(0,10); }
  function fmtId(iso){ if(!iso) return ""; const d=new Date(iso+"T00:00:00"); if(isNaN(d)) return iso;
    return d.toLocaleDateString("id-ID",{day:"2-digit",month:"short",year:"numeric"}); }
  function effFrom(){ return rng.from || todayIso(); }
  function effTo(){ return rng.to || (rng.from ? plusMonthsIso3From(rng.from) : plusMonthsIso(3)); }
  function plusMonthsIso3From(iso){ const d=new Date(iso+"T00:00:00"); d.setMonth(d.getMonth()+3); return d.toISOString().slice(0,10); }
  function refreshRangeText(){
    const el=$("#gmesRangeText"); if(!el) return;
    const custom = rng.from || rng.to;
    el.innerHTML = `<b>${fmtId(effFrom())}</b> &rarr; <b>${fmtId(effTo())}</b>` +
      (custom ? "" : ` <span class="lbl">(default: 3 bulan)</span>`);
  }
  function mount(){
    if(built) return;
    const tools=document.querySelector(".table-tools");
    if(!tools) return;
    const b=document.createElement("button");
    b.className="gmes-btn"; b.id="gmesBtn"; b.innerHTML=IC+"GMES Sync";
    b.addEventListener("click", open);
    tools.appendChild(b);
    ov=document.createElement("div"); ov.className="gmes-ov"; ov.id="gmesOv";
    ov.innerHTML=`
      <div class="gmes-card">
        <h2>GMES Sync &mdash; Model &amp; Production Date</h2>
        <div class="sub">Tarik daftar MODEL dan tanggal produksi (W/O Start Date paling awal) dari GMES.</div>
        <div class="gmes-range">
          <span class="lbl">Rentang:</span>
          <span id="gmesRangeText"></span>
          <span class="spacer"></span>
          <span class="gmes-cal" id="gmesCal" title="Atur rentang tanggal">${IC_CAL}</span>
        </div>
        <div class="gmes-auth"><span class="gmes-dot" id="gmesDot"></span><span id="gmesAuth">Menggunakan sesi login SSO Anda (sama dengan NPDM).</span></div>
        <div class="gmes-prog" id="gmesProg">
          <div class="gmes-top">
            <div class="gmes-ring">
              <svg width="120" height="120" viewBox="0 0 120 120">
                <circle cx="60" cy="60" r="52" fill="none" stroke="#eef0f3" stroke-width="12"/>
                <circle id="gmesRing" cx="60" cy="60" r="52" fill="none" stroke="#6d28d9" stroke-width="12" stroke-linecap="round" stroke-dasharray="327" stroke-dashoffset="327" transform="rotate(-90 60 60)" style="transition:stroke-dashoffset .4s"/>
              </svg>
              <div class="t"><div class="gmes-pct" id="gmesPct">0%</div><div class="gmes-cnt" id="gmesCnt">0/0 hal</div></div>
            </div>
            <div class="gmes-stats">
              <div><b id="gmesRows">0</b><span>Baris WO</span></div>
              <div><b id="gmesModels">0</b><span>Model unik</span></div>
              <div><b id="gmesSaved">0</b><span>Tersimpan</span></div>
              <div><b id="gmesEta">-</b><span>Estimasi sisa</span></div>
            </div>
          </div>
          <div class="gmes-log" id="gmesLog"></div>
        </div>
        <div class="gmes-actions">
          <button class="gmes-b gmes-close" id="gmesCloseBtn">Tutup</button>
          <button class="gmes-b gmes-stop" id="gmesStopBtn">Hentikan</button>
          <button class="gmes-b gmes-go" id="gmesGoBtn">Mulai Tarik Data</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    pop=document.createElement("div"); pop.className="gmes-pop"; document.body.appendChild(pop);
    document.addEventListener("click",(e)=>{ if(pop.classList.contains("show") && !pop.contains(e.target) && !e.target.closest("#gmesCal")) closePop(); });
    $("#gmesCloseBtn").addEventListener("click", close);
    $("#gmesGoBtn").addEventListener("click", go);
    $("#gmesStopBtn").addEventListener("click", async()=>{ await api("api/gmes/sync/stop"); });
    $("#gmesCal").addEventListener("click",(e)=>{ e.stopPropagation(); toggleCal(); });
    ov.addEventListener("click",(e)=>{ if(e.target===ov) close(); });
    refreshRangeText();
    built=true;
  }
  function toggleCal(){
    if(pop.classList.contains("show")){ closePop(); return; }
    const icon=$("#gmesCal"); icon.classList.add("on");
    pop.innerHTML = `
      <div class="l">FROM</div>
      <input type="date" id="gmesFrom" value="${rng.from||""}"/>
      <div class="l" style="margin-top:10px">TO</div>
      <input type="date" id="gmesTo" value="${rng.to||""}"/>
      <div class="ft"><button class="clr" id="gmesClr">Clear</button><button class="apply" id="gmesApply">Apply</button></div>`;
    pop.classList.add("show");
    const r=icon.getBoundingClientRect();
    pop.style.visibility="hidden";
    requestAnimationFrame(()=>{
      let left=r.right+window.scrollX-pop.offsetWidth;
      if(left<8) left=8;
      let top=r.bottom+window.scrollY+6;
      pop.style.left=left+"px"; pop.style.top=top+"px"; pop.style.visibility="visible";
    });
    $("#gmesApply").addEventListener("click",()=>{
      rng.from = $("#gmesFrom").value || "";
      rng.to   = $("#gmesTo").value   || "";
      refreshRangeText(); closePop();
    });
    $("#gmesClr").addEventListener("click",()=>{ rng={from:"",to:""}; refreshRangeText(); closePop(); });
  }
  function closePop(){ if(pop) pop.classList.remove("show"); const i=$("#gmesCal"); if(i) i.classList.remove("on"); }
  function setAuth(kind,text,spin){ const d=$("#gmesDot"),t=$("#gmesAuth"); if(!d)return;
    d.className="gmes-dot"+(kind?(" "+kind):""); t.innerHTML=(spin?'<span class="gmes-mini-spin"></span> ':"")+text; }
  async function api(url,body){ const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body||{})}); return r.json(); }
  function open(){ if(!ov) mount(); ov.classList.add("show"); refreshRangeText(); startPoll(); }
  function close(){ closePop(); if(ov) ov.classList.remove("show"); if(typeof window.loadDashboard==="function"){ try{window.loadDashboard();}catch(_){}} }
  async function go(){
    const btn=$("#gmesGoBtn"); btn.disabled=true; btn.textContent="Memulai...";
    setAuth("warn","Menyambungkan ke GMES lewat sesi Anda...", true);
    try{
      const r=await api("api/gmes/sync/start", { from: rng.from, to: rng.to });
      if(!r.ok){ setAuth("err","Gagal: "+r.error); alert("Gagal: "+r.error); }
      else { setAuth("ok","Tersambung. Menarik data..."); }
    }catch(e){ setAuth("err","Gagal: "+e.message); }
    finally{ btn.disabled=false; btn.textContent="Mulai Tarik Data"; }
  }
  function startPoll(){ if(pollTimer) return; pollTimer=setInterval(poll,1000); poll(); }
  async function poll(){
    try{
      const d=await fetch("api/gmes/sync/progress").then(r=>r.json());
      const active = d.state==="running"||d.state==="done"||d.state==="stopping"||d.state==="error";
      $("#gmesProg").classList.toggle("show", active);
      $("#gmesStopBtn").style.display = d.state==="running" ? "inline-block" : "none";
      $("#gmesPct").textContent=(d.percent||0)+"%";
      $("#gmesCnt").textContent=(d.pagesDone||0)+"/"+(d.totalPages||0)+" hal";
      $("#gmesRing").style.strokeDashoffset=327*(1-(d.percent||0)/100);
      $("#gmesRows").textContent=d.total||0;
      $("#gmesModels").textContent=d.models||0;
      $("#gmesSaved").textContent=d.saved||0;
      $("#gmesEta").textContent = d.state==="running" ? fmtEta(d.etaSec) : (d.state==="done"?"Selesai":"-");
      $("#gmesLog").textContent=(d.logs||[]).join("\n"); $("#gmesLog").scrollTop=$("#gmesLog").scrollHeight;
      if(d.state==="running") setAuth("ok","Menarik data GMES...");
      else if(d.state==="done") setAuth("ok", d.message||"Selesai.");
      else if(d.state==="error") setAuth("err", d.message||"Error.");
    }catch(e){}
  }
  function fmtEta(s){ if(s==null)return "-"; if(s<60)return s+"s"; const m=Math.floor(s/60),x=s%60; if(m<60)return m+"m "+x+"s"; const h=Math.floor(m/60); return h+"j "+(m%60)+"m"; }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();

