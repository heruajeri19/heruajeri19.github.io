// ============================================================================
//  patch-ui.js  —  Small visual patches for the PRMS dashboard.
//  Loaded AFTER app.js. Does NOT modify app.js.
//   - Active filter/sort column header label turns BLUE + BOLD.
//   - Export button icon sizing.
//   - "Clear filters & sort" button next to the download button.
//   - Part Number panel: Box/Label/Manual chips are NEUTRAL (no status color);
//     only the Delay Signal text stays colored. "done" -> "Done".
//  (TIDAK DIUBAH — dipertahankan sama persis seperti versi asli. Semua
//   selector di file ini (.table-tools, #modelTable, #partContent, dst.)
//   masih ada persis sama di halaman "Model Drawing Status" yang baru.)
// ============================================================================
(function () {
  // ---- styles ----
  const css = `
    #modelTable thead .th-label.active{ color:#1f6f8f !important; font-weight:700 !important; }
    #modelTable thead .th-sort.on{ color:#1f6f8f !important; font-weight:700; }
    #modelTable thead .th-ic.active{ color:#1f6f8f !important; }
    .btn-export{ display:inline-flex; align-items:center; justify-content:center; }
    .btn-export svg{ width:18px; height:18px; display:block; }
    .btn-clearall{ display:inline-flex; align-items:center; justify-content:center; gap:6px;
      background:#fff; color:#6b7280; border:1px solid #d7dbe0; border-radius:8px;
      padding:8px 12px; font-size:13px; font-weight:600; cursor:pointer; margin-left:8px; }
    .btn-clearall:hover{ background:#f5f7f9; color:#374151; }
    .btn-clearall.on{ border-color:#1f6f8f; color:#1f6f8f; }
    .btn-clearall svg{ width:15px; height:15px; }
    /* Part Number panel: neutral chip for Box/Label/Manual (no status color) */
    #partContent .chip{ background:#6b7280 !important; color:#fff !important; }
  `;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  // ---- mirror active state onto .th-label ----
  function anyActive(){
    const thead = document.querySelector("#modelTable thead");
    if(!thead) return false;
    return !!thead.querySelector(".th-ic.active") || !!thead.querySelector(".th-sort.on");
  }
  function syncLabels(){
    const thead = document.querySelector("#modelTable thead");
    if(!thead) return;
    thead.querySelectorAll("th").forEach((th)=>{
      const lab = th.querySelector(".th-label");
      if(!lab) return;
      const filtered = !!th.querySelector(".th-ic.active");
      const sorted   = !!th.querySelector(".th-sort.on");
      lab.classList.toggle("active", filtered || sorted);
    });
    const btn = document.getElementById("clearAllBtn");
    if(btn){
      const searchVal = (document.getElementById("search")||{}).value || "";
      btn.classList.toggle("on", anyActive() || !!searchVal.trim());
    }
  }
  // ---- Part Number panel: "done" -> "Done" ----
  function fixDelaySignal(){
    document.querySelectorAll("#partContent .signal").forEach((el)=>{
      const t = el.textContent.trim();
      if(t === "done") el.textContent = "Done";
    });
  }
  // ---- Clear all filters & sort ----
  const IC_CLEAR = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/></svg>`;
  function doClear(){
    if (typeof window.__prmsResetFilters === "function") {
      try { window.__prmsResetFilters(); return; } catch(e){}
    }
    try {
      const search = document.getElementById("search");
      const clearS = document.getElementById("clearSearch");
      if (search) search.value = "";
      if (clearS) clearS.click();
    } catch(e){}
    location.reload();
  }
  function ensureButton(){
    const tools = document.querySelector(".table-tools");
    const exportBtn = document.getElementById("exportBtn");
    if(!tools || !exportBtn) { setTimeout(ensureButton, 300); return; }
    if(document.getElementById("clearAllBtn")) return;
    const btn = document.createElement("button");
    btn.id = "clearAllBtn";
    btn.className = "btn-clearall";
    btn.title = "Clear all filters & sort";
    btn.innerHTML = IC_CLEAR + "Clear";
    btn.addEventListener("click", doClear);
    exportBtn.insertAdjacentElement("afterend", btn);
  }
  function attach(){
    const thead = document.querySelector("#modelTable thead");
    if(!thead){ setTimeout(attach, 300); return; }
    const obs = new MutationObserver(()=> syncLabels());
    obs.observe(thead, { subtree:true, attributes:true, childList:true, attributeFilter:["class"] });
    // observe the Part Number panel to fix "done" -> "Done" on each model click
    const part = document.getElementById("partContent");
    if(part){
      const pObs = new MutationObserver(()=> fixDelaySignal());
      pObs.observe(part, { subtree:true, childList:true });
    }
    ensureButton();
    syncLabels();
    fixDelaySignal();
    setInterval(syncLabels, 1200);
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", attach);
  else attach();
})();

