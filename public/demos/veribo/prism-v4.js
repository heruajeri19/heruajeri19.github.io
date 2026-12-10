// public/prism-v4.js  -  PRISM V4.2 (front end). Loaded after npdm-ival.js.
//   1) Sync menu: one summary line "Automatic jobs"; its settings open in a FLOATING window that always fits the screen
//      (cards side by side, scrolls inside). The Sync window itself never grows past the screen (it scrolls inside).
//   2) NPDM Validation Rule = show the rules only (the sync moved to Sync); drag the grip under the table to make it taller / shorter
//   3) Settings > Access & Permissions > "Access - Validation": who can see Validation (others see "Coming soon")
//   4) Settings > Completion Rules: "Validation" can be ticked as a counted method
//   5) Sidebar: a small usage bar per database inside "Databases connected" (max 16 GB each); click it for details
//   6) Run log: an admin can cancel any running run with the x on its chip
(function () {
  "use strict";
  if (window.PRISM_V4) return;
  const V4 = (window.PRISM_V4 = {});
  const BASE = (typeof API_BASE === "string" ? API_BASE : "");
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const num = (n) => Number(n || 0).toLocaleString("en-US");
  const toast = (m, ok) => { try { showToast(m, ok); } catch (_) { try { alert(m); } catch (__) {} } };
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };
  async function token() { try { if (typeof browserToken === "function") return (await browserToken()) || ""; } catch (_) {} return ""; }
  async function call(method, path, body) {
    const r = await fetch(BASE + path.replace(/^\//, ""), { method, credentials: "same-origin", headers: { "Content-Type": "application/json", "X-PM": "1" }, body: body === undefined ? undefined : JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch (_) {}
    if (!r.ok || !j || j.ok === false) { const e = new Error((j && j.error) || ("HTTP " + r.status)); e.status = r.status; e.body = j; throw e; }
    return j;
  }
  const soft = (p) => p.catch(() => null);
  const fmtWib = (iso) => {
    if (!iso) return "-";
    const d = new Date(iso); if (isNaN(d)) return String(iso);
    return d.toLocaleString("en-GB", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }) + " WIB";
  };
  const gb = (b) => (b >= 1073741824 ? (b / 1073741824).toFixed(2) + " GB" : (b / 1048576).toFixed(1) + " MB");
  const openSyncMenu = () => { const a = $('.nav-item[data-action="sync"]'); if (a) a.click(); };

  const CSS =
    /* database: three thin bars inside the "Databases connected" line, details on click */
    ".v4-dbm{display:inline-flex;flex-direction:column;gap:2px;width:44px;margin-left:auto;cursor:pointer;vertical-align:middle;flex:0 0 44px}.v4-dbm i{display:block;height:3px;border-radius:3px;background:#eceef2;overflow:hidden}.v4-dbm i b{display:block;height:100%;background:#0d9488}.v4-dbm i b.w{background:#e07020}.v4-dbm i b.e{background:#b40e4d}" +
    ".sidebar.collapsed .v4-dbm,.collapsed .v4-dbm{display:none}" +
    ".v4-dbpop{position:fixed;z-index:9000;width:270px;background:#fff;border:1px solid #e3e5ea;border-radius:12px;box-shadow:0 14px 36px rgba(20,24,50,.2);padding:10px 12px;font-size:11.5px;color:#30304b}" +
    ".v4-dbpop h5{margin:0 0 6px;font-size:12px}.v4-dbr{margin:6px 0}.v4-dbt{display:flex;justify-content:space-between}.v4-dbt b{font-weight:700}.v4-dbb{height:6px;border-radius:6px;background:#eceef2;overflow:hidden;margin-top:3px}.v4-dbb i{display:block;height:100%;background:#0d9488}.v4-dbb i.w{background:#e07020}.v4-dbb i.e{background:#b40e4d}" +
    ".v4-dbtab{color:#5f656d;font-size:10.5px;margin-top:2px;line-height:1.4}" +
    /* the Sync window never grows past the screen: it scrolls inside */
    "#syncOverlay #mAuto{display:none!important}" +
    "#syncOverlay .modal{max-height:calc(100vh - 32px)!important;overflow-y:auto!important;overscroll-behavior:contain}" +
    /* summary line inside the Sync window */
    ".v4-ac{margin:12px 20px 16px;font-size:12.5px;color:#30304b;border:1px solid #e3e5ea;border-radius:12px;background:#fafbfc}" +
    ".v4-acsum{display:flex;align-items:center;gap:10px;padding:10px 14px;cursor:pointer;user-select:none}.v4-acsum:hover{background:#f3f5fa;border-radius:12px}.v4-acsum b{font-size:13.5px;white-space:nowrap}.v4-acsum span{color:#5f656d;font-size:11.5px;flex:1;min-width:0}.v4-acsum em{font-style:normal;color:#3f7cf0;font-weight:600;white-space:nowrap}" +
    /* floating window of the automatic jobs: fits the screen, cards side by side, scrolls inside */
    ".v4-fl{position:fixed;inset:0;z-index:9500;background:rgba(20,24,50,.38);display:flex;align-items:center;justify-content:center;padding:16px}" +
    ".v4-flw{background:#fff;border-radius:16px;box-shadow:0 24px 64px rgba(20,24,50,.3);width:min(1320px,100%);max-height:calc(100vh - 32px);display:flex;flex-direction:column;overflow:hidden;font-size:12.5px;color:#30304b}" +
    ".v4-flh{display:flex;align-items:flex-start;gap:12px;padding:14px 18px 10px;border-bottom:1px solid #eef0f3}.v4-flh h3{margin:0;font-size:16px}.v4-flh .v4-sub{margin:2px 0 0;color:#5f656d;font-size:11.5px;line-height:1.45}.v4-flh>div{flex:1;min-width:0}" +
    ".v4-x{border:0;background:transparent;font-size:22px;line-height:1;color:#9298a0;cursor:pointer;padding:0 2px}.v4-x:hover{color:#30304b}" +
    ".v4-flb{overflow:auto;padding:10px 18px 14px;flex:1;min-height:0;overscroll-behavior:contain}" +
    ".v4-flf{display:flex;gap:10px;justify-content:space-between;align-items:center;padding:10px 18px;border-top:1px solid #eef0f3;background:#fafbfc;flex-wrap:wrap}" +
    ".v4-pre{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 10px}.v4-pre span{color:#5f656d;font-size:11.5px}.v4-pre button{border:1px solid #e3e5ea;background:#fff;border-radius:20px;padding:4px 11px;font-size:11.5px;font-weight:600;cursor:pointer;color:#30304b}.v4-pre button:hover{border-color:#30304b}" +
    ".v4-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;align-items:stretch}" +
    ".v4-card{border:1px solid #e3e5ea;border-radius:12px;background:#fff;padding:10px 12px;display:flex;flex-direction:column;gap:7px;font-size:12px;min-width:0}.v4-card.on{border-color:#a7e3d5;box-shadow:0 0 0 3px rgba(13,148,136,.07)}" +
    ".v4-ch{display:flex;align-items:center;gap:8px}.v4-ch b{font-size:13px;flex:1}.v4-n{width:20px;height:20px;border-radius:50%;background:#30304b;color:#fff;font-size:10.5px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex:0 0 20px}" +
    ".v4-what{color:#5f656d;line-height:1.4}.v4-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.v4-row label{display:inline-flex;gap:5px;align-items:center}" +
    ".v4-sel,.v4-in{border:1px solid #e3e5ea;border-radius:7px;padding:3px 6px;font-size:11.5px;background:#fff;color:#30304b;max-width:100%}.v4-in{width:58px}" +
    ".v4-say{background:#f4f7fe;border:1px solid #dbe6fb;border-radius:8px;padding:6px 9px;line-height:1.45}.v4-card:not(.on) .v4-say{background:#f7f8fa;border-color:#eceef2;color:#5f656d}" +
    ".v4-st{font-size:10.5px;color:#5f656d;line-height:1.5;overflow-wrap:anywhere}.v4-st b{color:#30304b}.v4-ok{color:#0f766e}.v4-warn{color:#a8530f}.v4-err{color:#b40e4d}" +
    ".v4-btns{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap;margin-top:auto}.v4-lock{color:#a8530f}" +
    ".v4-tg{position:relative;display:inline-block;width:36px;height:20px;flex:0 0 36px}.v4-tg input{opacity:0;width:0;height:0}.v4-tg span{position:absolute;inset:0;background:#d6d9e0;border-radius:20px;transition:.15s;cursor:pointer}" +
    ".v4-tg span:before{content:'';position:absolute;width:14px;height:14px;left:3px;top:3px;background:#fff;border-radius:50%;transition:.15s}.v4-tg input:checked+span{background:#a6192e}.v4-tg input:checked+span:before{transform:translateX(16px)}.v4-tg input:disabled+span{opacity:.5;cursor:default}" +
    ".v4-bar{height:6px;border-radius:6px;background:#eceef2;overflow:hidden}.v4-bar i{display:block;height:100%;background:#3f7cf0}" +
    "body.v4-flopen{overflow:hidden}" +
    /* rule page: grip under the table */
    "#npdmValRoot .nv-sync,#npdmValRoot .nv-logcard{display:none!important}" +
    ".v4-nvbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:#f4f7fe;border:1px solid #dbe6fb;border-radius:10px;padding:8px 12px;margin:0 0 12px;font-size:12px;color:#30304b}.v4-nvbar span{flex:1}" +
    "#npdmValRoot .nv-scroll.v4-sized{overflow:auto!important;max-height:none!important}" +
    ".v4-grip{height:12px;margin:2px 0 6px;cursor:ns-resize;display:flex;align-items:center;justify-content:center;border-radius:6px;user-select:none;touch-action:none}.v4-grip:hover,.v4-grip.drag{background:#eef1f8}" +
    ".v4-grip i{display:block;width:48px;height:4px;border-radius:4px;background:#c8cdd6}.v4-grip:hover i,.v4-grip.drag i{background:#30304b}body.v4-dragging{cursor:ns-resize!important;user-select:none!important}" +
    "[data-iv=\"gpull\"],#ivgScope{display:none!important}" +
    /* run popover */
    "#ivAutoBox{display:none!important}.v4-plink{padding:10px 16px 14px;border-top:1px solid #eef0f3;font-size:12px;color:#5f656d}.v4-plink button{border:0;background:none;color:#3f7cf0;cursor:pointer;font-weight:600;padding:0}" +
    /* run log: cancel x */
    ".v4-jx{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;margin-left:6px;border:0;border-radius:50%;background:#eef0f3;color:#5f656d;font-size:12px;line-height:1;cursor:pointer;padding:0;vertical-align:middle;font-weight:700}.v4-jx:hover{background:#b40e4d;color:#fff}" +
    /* no Validation access */
    "body.v4-noval .iv-step:has(input[data-ivs=\"val\"]),body.v4-noval [data-ivr=\"only\"][data-s=\"val\"],body.v4-noval .iv-opt:has(#ivRefresh){display:none!important}" +
    ".v4-soonbtn{opacity:.5;cursor:not-allowed!important}.v4-soon{padding:40px 16px;text-align:center;color:#9298a0;border:1.5px dashed #e3e5ea;border-radius:12px;margin:12px}" +
    /* settings */
    ".v4-set{border-top:1px solid #f0f1f4;padding:12px 0 4px}.v4-set h4{margin:0 0 2px;font-size:13px}.v4-set p{margin:0 0 8px;color:#5f656d;font-size:11.5px;line-height:1.45}" +
    ".v4-set .v4-ck{display:flex;gap:7px;align-items:center;padding:3px 0;font-size:12.5px}.v4-set .v4-ck em{font-style:normal;color:#9298a0;font-size:11px}.v4-set .v4-btns{justify-content:flex-start;margin-top:8px}";
  (function css() { const st = document.createElement("style"); st.id = "v4Css"; st.textContent = CSS; document.head.appendChild(st); })();

  // =========================================================================================================
  //  A. who can see Validation (and is this person an admin)
  V4.noVal = window.PRISM_V4_NOVAL = ls.get("v4noval") === "1";
  V4.admin = false;
  (function () { const st = document.createElement("style"); st.id = "v44Css"; st.textContent = 'body.v4-norun .iv-step:has(input[data-ivs="val"]),body.v4-norun [data-ivr="only"][data-s="val"],body.v4-norun .iv-opt:has(#ivRefresh),body.v4-norun [data-iv="pullbom"]{display:none!important}'; document.head.appendChild(st); })();
  const SOON_CBAR = '<span class="m-cbar-c soon" title="Validation: coming soon"><span class="m-cbar-h"><b>Validation</b><em><span class="m-cbar-n">Coming soon</span><span class="m-cbar-short">Soon</span></em></span><span class="m-cbar-bar"><i style="width:0%"></i></span><span class="m-cbar-s">&ndash;</span></span>';
  let ivOrig = null;
  function applyNoVal() {
    const no = V4.noVal === true;
    window.PRISM_V4_NOVAL = no;
    document.body.classList.toggle("v4-noval", no);
    const N = window.NpdmIval;
    if (N) {
      if (!ivOrig) ivOrig = { cbarHtml: N.cbarHtml, catOf: N.catOf };
      N.cbarHtml = no ? () => SOON_CBAR : ivOrig.cbarHtml;
      N.catOf = no ? () => null : ivOrig.catOf;
      try { if (no && N._t && N._t.RUN) N._t.RUN.steps.val = false; } catch (_) {}
    }
    if (!no) return;
    const box = $("#mValBox");
    if (box && (box.querySelector(".iv-root") || !box.querySelector(".v4-soon"))) { box.removeAttribute("data-iv"); box.innerHTML = '<div class="v4-soon">Validation &middot; Coming soon</div>'; }
    $$(".m-tab-soon").forEach((e) => { if (/^npdm$/i.test((e.textContent || "").trim())) e.textContent = "Coming soon"; });
    $$("#modelTableBody .m-dots .m-dot").forEach((d) => { if ((d.textContent || "").trim().charAt(0) === "V") { d.classList.remove("ok", "ng", "flag"); d.classList.add("idle", "off"); } });
    $$("#mCheckBar .m-cbar-c[data-ivf]").forEach((c) => { c.outerHTML = SOON_CBAR; });
    $$("button").forEach((b) => {
      if ((b.textContent || "").trim() !== "Validation" || b.closest(".iv-pop") || b.closest("#v4Fl")) return;
      const wrap = b.parentElement && b.parentElement.parentElement;
      if (wrap && /COUNT BY/i.test(wrap.textContent || "")) { b.classList.add("v4-soonbtn"); b.title = "Validation: coming soon"; }
    });
  }
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest(".v4-soonbtn"); if (b && V4.noVal) { e.preventDefault(); e.stopPropagation(); toast("Validation: coming soon.", false); } }, true);
  async function loadAccess() {
    try {
      const j = await call("GET", "api/v4/val-access");
      V4.noVal = !j.allowed; V4.admin = !!j.admin; V4.access = j;
      ls.set("v4noval", V4.noVal ? "1" : "0");
    } catch (_) { /* no answer: keep the cached value */ }
    applyNoVal();
  }

  // =========================================================================================================
  //  B. database usage: three thin bars inside the "Databases connected" line; click = details
  V4.db = null;
  const dbCls = (p) => (p >= 90 ? "e" : p >= 70 ? "w" : "");
  function drawDbMini() {
    const ind = $("#dbIndicator"), d = V4.db; if (!ind || !d) return;
    let el = $("#v4DbMini", ind);
    if (!el) { el = document.createElement("span"); el.id = "v4DbMini"; el.className = "v4-dbm"; ind.appendChild(el); if (getComputedStyle(ind).display.indexOf("flex") < 0) ind.style.display = "flex"; ind.style.alignItems = "center"; }
    el.innerHTML = d.list.map((x) => '<i><b class="' + dbCls(x.pct) + '" style="width:' + Math.max(x.connected ? 2 : 0, x.pct) + '%"></b></i>').join("");
    el.title = d.list.map((x) => x.label + ": " + (x.connected ? gb(x.bytes) + " / " + d.capGb + " GB (" + x.pct + "%)" : "not connected")).join("\n") + "\nClick for details";
  }
  async function loadDb() { try { V4.db = await call("GET", "api/v4/db"); drawDbMini(); } catch (_) {} }
  function openDbPop(anchor) {
    closeDbPop();
    const d = V4.db; if (!d) return;
    const pop = document.createElement("div"); pop.className = "v4-dbpop"; pop.id = "v4DbPop";
    pop.innerHTML = "<h5>Database usage (max " + d.capGb + " GB each)</h5>" + d.list.map((x) =>
      '<div class="v4-dbr"><div class="v4-dbt"><b>' + esc(x.label) + "</b><span>" + (x.connected ? esc(gb(x.bytes)) + " / " + d.capGb + " GB &middot; " + x.pct + "%" : "not connected") + '</span></div><div class="v4-dbb"><i class="' + dbCls(x.pct) + '" style="width:' + Math.max(x.connected ? 1 : 0, x.pct) + '%"></i></div>' +
      (x.tables && x.tables.length ? '<div class="v4-dbtab">' + x.tables.slice(0, 4).map((t) => esc(t.name) + " " + esc(gb(t.bytes))).join(" &middot; ") + "</div>" : "") + "</div>").join("") +
      '<div class="v4-dbtab">Updated ' + esc(fmtWib(d.at)) + "</div>";
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(window.innerWidth - 280, r.left)) + "px";
    pop.style.top = Math.max(8, r.top - pop.offsetHeight - 8) + "px";
  }
  function closeDbPop() { const p = $("#v4DbPop"); if (p) p.remove(); }
  document.addEventListener("click", (e) => {
    const m = e.target.closest && e.target.closest("#v4DbMini");
    if (m) { e.preventDefault(); e.stopPropagation(); if ($("#v4DbPop")) closeDbPop(); else openDbPop(m); return; }
    if (!(e.target.closest && e.target.closest("#v4DbPop"))) closeDbPop();
  }, true);

  // =========================================================================================================
  //  C. Sync menu: one summary line; the settings open in a floating window that always fits the screen
  const F = { loaded: false, busy: false };
  const HOURS_TXT = (h) => (h >= 168 ? "week" : h >= 24 ? (h / 24) + (h === 24 ? " day" : " days") : h + (h === 1 ? " hour" : " hours"));
  const MIN_TXT = (m) => (m >= 60 ? HOURS_TXT(m / 60) : m + " min");
  const EVERY = (h) => (h >= 168 ? "Every week" : h === 24 ? "Every day" : h > 24 ? "Every " + (h / 24) + " days" : h === 1 ? "Every hour" : "Every " + h + " hours");
  const tg = (id, on, dis) => '<label class="v4-tg"><input type="checkbox" id="' + id + '"' + (on ? " checked" : "") + (dis ? " disabled" : "") + "><span></span></label>";
  const sel = (id, opts, cur, dis) => '<select class="v4-sel" id="' + id + '"' + (dis ? " disabled" : "") + ">" + opts.map((o) => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur) ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("") + "</select>";
  const inp = (id, v, lo, hi, dis) => '<input type="number" class="v4-in" id="' + id + '" min="' + lo + '" max="' + hi + '" value="' + esc(v) + '"' + (dis ? " disabled" : "") + ">";
  async function loadAll() {
    const [as, v4, rv, iv, bf] = await Promise.all([soft(call("GET", "api/autosync")), soft(call("GET", "api/v4/auto")), soft(call("GET", "api/npdm-val/sync/status")), soft(call("GET", "api/npdm-ival/cfg")), soft(call("GET", "api/models/batch/cfg"))]);
    F.as = as; F.v4 = v4; F.rv = rv; F.iv = iv; F.bf = bf; F.loaded = true;
    F.can = !!((as && as.canEdit) || (v4 && v4.canEdit));
  }
  function val(id) { const e = document.getElementById(id); return e ? (e.type === "checkbox" ? e.checked : e.value) : undefined; }
  function sayModels() {
    const on = val("v4MOn"), iv = Number(val("v4MIv")), m = val("v4MMod"), a = val("v4MApr");
    if (!on || (!m && !a)) return "Off. Models are only refreshed when someone presses Sync.";
    return EVERY(iv / 60) + ", PRISM refreshes " + [m && "the model list", a && "the approvals"].filter(Boolean).join(" and ") + " from NPDM.";
  }
  function sayBom() {
    if (!val("v4BOn")) return "Off. A BOM is pulled only when someone presses Run or Pull BOM.";
    const d = Number(val("v4BOld"));
    return EVERY(Number(val("v4BIv"))) + ", PRISM pulls the BOM of up to " + num(val("v4BMax")) + " models that have no BOM yet" + (d > 0 ? " or whose BOM is older than " + d + " day(s)" : "") + ".";
  }
  function sayAuto() {
    const on = val("v4AOn"), n = val("v4ANew"), au = val("v4AAud");
    if (!on && !au) return "Off. Automation runs only when someone presses Run.";
    return (on ? "Together with the model refresh, PRISM runs Automation for models whose BOM changed since the last run" + (n ? ", and for models that never had Automation" : "") + "." : "") + (au ? " Audit models are included." : "");
  }
  function sayRules() {
    if (!val("v4ROn")) return "Off. The validation rules are read from NPDM only when someone presses Sync rules now.";
    const y = val("v4RYr");
    return "Every day after " + String(val("v4RHr")).padStart(2, "0") + ":00 WIB, PRISM reads the new and changed validation rules (" + (y === "cur" ? "this year" : "last, this and next year") + ").";
  }
  function sayVal() {
    const on = val("v4VOn"), ab = val("v4VAb"), is = val("v4VIs");
    const parts = [];
    if (on) parts.push(EVERY(Number(val("v4VIv"))) + ", PRISM checks up to " + num(val("v4VMax")) + " models: it reads which rules NPDM applies (when never read" + (Number(val("v4VRef")) > 0 ? " or older than " + val("v4VRef") + " day(s)" : "") + ") and compares the BOM with them.");
    if (ab) parts.push("After every Pull BOM the model is validated at once.");
    if (is) parts.push("Models refreshed by the model sync are validated too.");
    return parts.length ? parts.join(" ") : "Off. Validation runs only when someone presses Run.";
  }
  function lastLine(l) {
    if (!l) return "Last run: never";
    const cls = l.status === "ok" || l.status === "done" ? "v4-ok" : l.status === "warn" ? "v4-warn" : "v4-err";
    return 'Last run: <b>' + esc(fmtWib(l.finishedAt || l.startedAt || l.endedAt || l.lastAt)) + '</b> &middot; <span class="' + cls + '">' + esc(l.status || "") + "</span>" + (l.lines && l.lines.length ? '<br><span title="' + esc(l.lines.join("\n")) + '">' + esc(l.lines[l.lines.length - 1]) + "</span>" : "");
  }
  function ruleSyncLine() {
    const r = F.rv; if (!r) return "Status: not available";
    const j = r.job || {};
    if (j.status === "running" || j.status === "stopping") return '<span class="v4-warn">Reading rules from NPDM\u2026 ' + (Number(j.pct) || 0) + "%</span>" + (j.step ? " &middot; " + esc(j.step) : "") + '<div class="v4-bar"><i style="width:' + (Number(j.pct) || 0) + '%"></i></div>';
    const l = r.last;
    const a = r.auto && r.auto.state;
    return (l ? "Last sync: <b>" + esc(fmtWib(l.endedAt)) + "</b> &middot; " + esc(l.by || "") + " &middot; " + esc(l.status || "") + (l.counts ? " &middot; " + num(l.counts.total) + " rules read" : "") : "Never synced") +
      (a && a.lastAt ? "<br>Last auto run: " + esc(fmtWib(a.lastAt)) + " &middot; " + esc(a.status || "") : "") + (r.auto && !r.auto.baseline ? '<br><span class="v4-warn">Auto sync waits for a first manual sync.</span>' : "");
  }
  function summaryLine() {
    if (!F.loaded) return "loading\u2026";
    const as = (F.as && F.as.cfg) || {}, v4 = (F.v4 && F.v4.cfg) || { bom: {}, val: {} }, ra = (F.rv && F.rv.auto && F.rv.auto.cfg) || {}, iv = (F.iv && F.iv.cfg) || {};
    const on = [as.enabled && as.jobs && as.jobs.models && as.jobs.models.on && "Models", v4.bom.on && "BOM", as.jobs && as.jobs.automation && as.jobs.automation.on && "Automation", ra.enabled && "Rules", (v4.val.on || iv.autoAfterBom) && "Validation"].filter(Boolean);
    return on.length ? on.length + " of 5 on: " + on.join(", ") : "All off";
  }
  // the line inside the Sync window
  function summaryHtml() {
    return '<div class="v4-ac" id="v4Ac"><div class="v4-acsum" data-v4float="1" role="button" tabindex="0"><b>&#9881; Automatic jobs</b><span>' + esc(summaryLine()) + "</span><em>" + (F.can ? "settings &rsaquo;" : "view &rsaquo;") + "</em></div></div>";
  }
  // the cards of the floating window
  function cardsHtml() {
    const dis = !F.can;
    const as = (F.as && F.as.cfg) || { enabled: false, intervalMin: 240, jobs: { models: { on: true }, approvals: { on: true }, automation: { on: false, includeNew: false } } };
    const ivs = (F.as && F.as.intervals) || [60, 120, 240, 360, 720, 1440];
    const v4 = (F.v4 && F.v4.cfg) || { bom: { on: false, everyHours: 24, olderDays: 7, max: 100 }, val: { on: false, everyHours: 24, refreshDays: 7, max: 300 } };
    const hrs = (F.v4 && F.v4.hours) || [1, 2, 4, 6, 12, 24, 48, 168];
    const ra = (F.rv && F.rv.auto && F.rv.auto.cfg) || { enabled: true, hour: 6, years: "recent" };
    const iv = (F.iv && F.iv.cfg) || { autoAfterBom: true, autoInSync: false };
    const aud = F.bf ? F.bf.autoAutomation !== false : false;
    const hourOpts = hrs.map((h) => [h, HOURS_TXT(h)]);
    const card = (n, id, title, what, body, sayId, foot, on) => '<div class="v4-card' + (on ? " on" : "") + '" id="' + id + '"><div class="v4-ch"><span class="v4-n">' + n + "</span><b>" + title + "</b>" + body.toggle + '</div><div class="v4-what">' + what + "</div>" + body.rows + '<div class="v4-say" id="' + sayId + '"></div>' + foot + "</div>";
    const runBtn = (id, label) => F.can ? '<div class="v4-btns"><button type="button" class="btn-light m-sm" data-v4run="' + id + '">&#9654; ' + label + "</button></div>" : "";
    let o = "";
    if (F.can) o += '<div class="v4-pre"><span>Quick setup:</span><button type="button" data-v4pre="light">Light (once a day)</button><button type="button" data-v4pre="normal">Normal (every 6 hours)</button><button type="button" data-v4pre="busy">Busy (every 2 hours)</button><button type="button" data-v4pre="off">Switch everything off</button></div>';
    o += '<div class="v4-grid">';
    o += card(1, "v4cM", "Pull models", "The model list and the approvals from NPDM.", { toggle: tg("v4MOn", as.enabled, dis),
      rows: '<div class="v4-row">Every ' + sel("v4MIv", ivs.map((m) => [m, MIN_TXT(m)]), as.intervalMin, dis) + '</div><div class="v4-row"><label><input type="checkbox" id="v4MMod"' + (as.jobs.models.on ? " checked" : "") + (dis ? " disabled" : "") + '> Models</label><label><input type="checkbox" id="v4MApr"' + (as.jobs.approvals.on ? " checked" : "") + (dis ? " disabled" : "") + "> Approvals</label></div>" },
      "v4sM", '<div class="v4-st">' + lastLine(F.as && F.as.last) + (as.enabled && F.as && F.as.nextRunAt ? "<br>Next: " + esc(fmtWib(F.as.nextRunAt)) : "") + "</div>" + runBtn("models", "Run now"), as.enabled);
    o += card(2, "v4cB", "Pull BOM", "The full BOM of each model (every level). Validation needs it.", { toggle: tg("v4BOn", v4.bom.on, dis),
      rows: '<div class="v4-row">Every ' + sel("v4BIv", hourOpts, v4.bom.everyHours, dis) + '</div><div class="v4-row">Again when older than ' + inp("v4BOld", v4.bom.olderDays, 0, 90, dis) + " day(s)</div><div class=\"v4-row\">Max " + inp("v4BMax", v4.bom.max, 1, 2000, dis) + " models per run</div>" },
      "v4sB", '<div class="v4-st">' + lastLine(F.v4 && F.v4.last && F.v4.last.bom) + (v4.bom.on && F.v4 && F.v4.next ? "<br>Next: " + esc(fmtWib(F.v4.next.bom)) : "") + "</div>" + runBtn("bom", "Run now"), v4.bom.on);
    o += card(3, "v4cA", "Automation", "NPDM simulation compared with the BOM. Runs right after the model refresh (card 1).", { toggle: tg("v4AOn", as.jobs.automation.on, dis),
      rows: '<div class="v4-row"><label><input type="checkbox" id="v4ANew"' + (as.jobs.automation.includeNew ? " checked" : "") + (dis ? " disabled" : "") + '> Also models that never had Automation</label></div><div class="v4-row"><label><input type="checkbox" id="v4AAud"' + (aud ? " checked" : "") + (dis || !F.bf ? " disabled" : "") + "> Include Audit models</label></div>" },
      "v4sA", '<div class="v4-st">Uses the schedule of card 1.</div>' + runBtn("models", "Run card 1 + 3 now"), as.jobs.automation.on);
    o += card(4, "v4cR", "Sync validation rules", "Read NPDM's validation rules into PRISM (Tools > NPDM Validation Rule shows them).", { toggle: tg("v4ROn", ra.enabled, dis),
      rows: '<div class="v4-row">Every day after ' + sel("v4RHr", Array.from({ length: 24 }, (_, i) => [i, String(i).padStart(2, "0") + ":00 WIB"]), ra.hour, dis) + '</div><div class="v4-row">' + sel("v4RYr", [["recent", "last, this and next year"], ["cur", "this year only"]], ra.years, dis) + "</div>" +
        (F.can ? '<div class="v4-row" style="border-top:1px dashed #eceef2;padding-top:7px">Sync now: ' + sel("v4RG", [["all", "all groups"], ["L", "Label"], ["B", "Manual"], ["P", "Packing"]], "all") + sel("v4RY", [["recent", "last, this, next year"], ["cur", "this year"], ["all", "all years"]], "recent") + sel("v4RM", [["changed", "changed rules only"], ["full", "read everything again"]], "changed") + sel("v4RP", [[4, "4 at a time"], [8, "8 at a time"], [12, "12 (fastest)"]], 8) + "</div>" : "") },
      "v4sR", '<div class="v4-st" id="v4RSt">' + ruleSyncLine() + "</div>" + (F.can ? '<div class="v4-btns"><button type="button" class="btn-light m-sm" data-v4run="rcancel">&#9632; Cancel</button><button type="button" class="btn-light m-sm" data-v4run="rules">&#8635; Sync rules now</button></div>' : ""), ra.enabled);
    o += card(5, "v4cV", "Run validation", "Compare the BOM of each model with the rules NPDM applies to it.", { toggle: tg("v4VOn", v4.val.on, dis),
      rows: '<div class="v4-row">Every ' + sel("v4VIv", hourOpts, v4.val.everyHours, dis) + '</div><div class="v4-row">Re-read rule list after ' + inp("v4VRef", v4.val.refreshDays, 0, 90, dis) + " day(s)</div><div class=\"v4-row\">Max " + inp("v4VMax", v4.val.max, 1, 3000, dis) + " models per run</div>" +
        '<div class="v4-row"><label><input type="checkbox" id="v4VAb"' + (iv.autoAfterBom ? " checked" : "") + (dis ? " disabled" : "") + '> Validate right after every Pull BOM</label></div><div class="v4-row"><label><input type="checkbox" id="v4VIs"' + (iv.autoInSync ? " checked" : "") + (dis ? " disabled" : "") + "> Also validate the models refreshed by card 1</label></div>" },
      "v4sV", '<div class="v4-st">' + lastLine(F.v4 && F.v4.last && F.v4.last.val) + (v4.val.on && F.v4 && F.v4.next ? "<br>Next: " + esc(fmtWib(F.v4.next.val)) : "") + "</div>" + runBtn("val", "Run now"), v4.val.on || iv.autoAfterBom);
    return o + "</div>";
  }
  function floatHtml() {
    const dis = !F.can;
    return '<div class="v4-flw" role="dialog" aria-modal="true" aria-label="Automatic jobs"><div class="v4-flh"><div><h3>Automatic jobs</h3><div class="v4-sub">Everything PRISM can do by itself. PRISM has no NPDM sign-in of its own: a job runs the first time someone has PRISM open after it is due, with that person\'s NPDM session (used for that run only, never stored).' +
      (dis ? ' <b class="v4-lock">View only: only an admin can change these settings.</b>' : "") + '</div></div><button type="button" class="v4-x" data-v4close="1" aria-label="Close">&times;</button></div>' +
      '<div class="v4-flb">' + cardsHtml() + "</div>" +
      '<div class="v4-flf"><span class="v4-st">' + esc(summaryLine()) + (F.can ? " &middot; changes are saved only with the button" : "") + '</span><span class="v4-btns" style="margin:0"><button type="button" class="btn-light" data-v4close="1">Close</button>' + (F.can ? '<button type="button" class="btn-dark" data-v4save="1">Save all automatic jobs</button>' : "") + "</span></div></div>";
  }
  function refreshSay() {
    [["v4sM", sayModels], ["v4sB", sayBom], ["v4sA", sayAuto], ["v4sR", sayRules], ["v4sV", sayVal]].forEach(([id, f]) => { const e = document.getElementById(id); if (e) { try { e.textContent = f(); } catch (_) {} } });
    [["v4cM", "v4MOn"], ["v4cB", "v4BOn"], ["v4cA", "v4AOn"], ["v4cR", "v4ROn"], ["v4cV", "v4VOn"]].forEach(([c, t]) => { const e = document.getElementById(c); if (e) e.classList.toggle("on", !!val(t) || (c === "v4cV" && !!val("v4VAb")) || (c === "v4cA" && !!val("v4AAud"))); });
  }
  async function drawSync(force) {
    const ov = $("#syncOverlay"); if (!ov || ov.hidden) return;
    const modal = $(".modal", ov); if (!modal) return;
    let el = $("#v4AcWrap", modal);
    if (!el) { el = document.createElement("div"); el.id = "v4AcWrap"; modal.appendChild(el); force = true; }
    if (!force && el.firstChild) return;
    if (!el.firstChild) el.innerHTML = summaryHtml();
    await loadAll();
    el.innerHTML = summaryHtml();
  }
  function closeFloat() { const f = $("#v4Fl"); if (f) f.remove(); document.body.classList.remove("v4-flopen"); }
  async function openFloat() {
    closeFloat();
    const f = document.createElement("div"); f.id = "v4Fl"; f.className = "v4-fl";
    f.innerHTML = '<div class="v4-flw"><div class="v4-flb"><div class="v4-st">Loading the automatic jobs\u2026</div></div></div>';
    document.body.appendChild(f); document.body.classList.add("v4-flopen");
    f.addEventListener("mousedown", (e) => { if (e.target === f) closeFloat(); });
    await loadAll();
    if (!$("#v4Fl")) return;
    f.innerHTML = floatHtml(); refreshSay();
    const w = $("#v4AcWrap"); if (w) w.innerHTML = summaryHtml();
  }
  async function redrawFloat() {
    await loadAll();
    const f = $("#v4Fl");
    if (f) { const b = $(".v4-flb", f), top = b ? b.scrollTop : 0; f.innerHTML = floatHtml(); refreshSay(); const b2 = $(".v4-flb", f); if (b2) b2.scrollTop = top; }
    const w = $("#v4AcWrap"); if (w) w.innerHTML = summaryHtml();
  }
  function setPreset(p) {
    const set = (id, v) => { const e = document.getElementById(id); if (!e || e.disabled) return; if (e.type === "checkbox") e.checked = !!v; else e.value = String(v); };
    const P = { light: { m: 1440, b: 24, v: 24, on: true }, normal: { m: 360, b: 6, v: 6, on: true }, busy: { m: 120, b: 2, v: 2, on: true }, off: { on: false } }[p];
    if (!P) return;
    ["v4MOn", "v4BOn", "v4AOn", "v4ROn", "v4VOn", "v4VAb"].forEach((id) => set(id, P.on));
    if (P.on) { set("v4MIv", P.m); set("v4BIv", P.b); set("v4VIv", P.v); set("v4MMod", true); set("v4MApr", true); set("v4RHr", 6); }
    else set("v4VIs", false);
    refreshSay();
    toast("Preset filled in. Press \u201cSave all automatic jobs\u201d to keep it.", true);
  }
  async function saveAll() {
    if (F.busy) return; F.busy = true;
    const errs = [];
    const tryIt = async (label, p) => { try { await p; } catch (e) { errs.push(label + ": " + e.message); } };
    const n = (id) => Number(val(id));
    await tryIt("Pull models / Automation", call("PUT", "api/autosync", { cfg: { enabled: !!val("v4MOn") || !!val("v4AOn"), intervalMin: n("v4MIv"), jobs: { models: { on: !!val("v4MOn") && !!val("v4MMod") }, approvals: { on: !!val("v4MOn") && !!val("v4MApr") }, automation: { on: !!val("v4AOn"), includeNew: !!val("v4ANew") } } } }));
    await tryIt("Pull BOM / Run validation", call("PUT", "api/v4/auto", { cfg: { bom: { on: !!val("v4BOn"), everyHours: n("v4BIv"), olderDays: n("v4BOld"), max: n("v4BMax") }, val: { on: !!val("v4VOn"), everyHours: n("v4VIv"), refreshDays: n("v4VRef"), max: n("v4VMax") } } }));
    await tryIt("Sync validation rules", call("POST", "api/npdm-val/sync/auto", { enabled: !!val("v4ROn"), hour: n("v4RHr"), years: val("v4RYr") }));
    await tryIt("Validate after Pull BOM", call("PUT", "api/npdm-ival/cfg", { cfg: { autoAfterBom: !!val("v4VAb"), autoInSync: !!val("v4VIs") } }));
    if (F.bf) await tryIt("Audit models", call("PUT", "api/models/batch/cfg", { autoAutomation: !!val("v4AAud") }));
    F.busy = false;
    if (errs.length) toast("Some settings were not saved: " + errs.join(" | "), false); else toast("Automatic jobs saved.", true);
    redrawFloat();
  }
  async function runNow(what) {
    try {
      if (what === "models") { await call("POST", "api/autosync/run", {}); toast("Pull models started (with Automation when card 3 is on).", true); }
      else if (what === "bom" || what === "val") { await call("POST", "api/v4/auto/run", { job: what, bearer: await token() }); toast((what === "bom" ? "Pull BOM" : "Run validation") + " started. Follow it in the run log of the Model List.", true); }
      else if (what === "rules") {
        const g = val("v4RG");
        if ((g === "all" || val("v4RY") === "all") && !confirm("This reads many pages from NPDM and can take a long time. You can cancel it. Start?")) return;
        await call("POST", "api/npdm-val/sync/start", { groups: g === "all" ? ["L", "B", "P"] : [g], years: val("v4RY"), full: val("v4RM") === "full", par: Number(val("v4RP")) || 8, bearer: await token() });
        toast("Rule sync started.", true); pollRules();
      } else if (what === "rcancel") { await call("POST", "api/npdm-val/sync/cancel", {}); toast("Cancel requested.", true); }
    } catch (e) { toast(e.message, false); }
    setTimeout(redrawFloat, 1500);
  }
  let rTimer = 0;
  function pollRules() {
    clearTimeout(rTimer);
    rTimer = setTimeout(async () => {
      if (!$("#v4Fl")) return;
      const r = await soft(call("GET", "api/npdm-val/sync/status"));
      if (r) { F.rv = r; const e = $("#v4RSt"); if (e) e.innerHTML = ruleSyncLine(); }
      if (r && r.job && (r.job.status === "running" || r.job.status === "stopping")) pollRules();
    }, 2000);
  }
  document.addEventListener("click", (e) => {
    const t = e.target; if (!t || !t.closest) return;
    const fo = t.closest("[data-v4float]"); if (fo) { openFloat(); return; }
    const cl = t.closest("[data-v4close]"); if (cl) { closeFloat(); return; }
    const p = t.closest("[data-v4pre]"); if (p) { setPreset(p.getAttribute("data-v4pre")); return; }
    const s = t.closest("[data-v4save]"); if (s) { saveAll(); return; }
    const r = t.closest("[data-v4run]"); if (r) { runNow(r.getAttribute("data-v4run")); return; }
    const o = t.closest("[data-v4open]"); if (o) { openSyncMenu(); return; }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $("#v4Fl")) { e.stopPropagation(); closeFloat(); return; }
    if ((e.key === "Enter" || e.key === " ") && e.target && e.target.closest && e.target.closest("[data-v4float]")) { e.preventDefault(); openFloat(); }
  }, true);
  document.addEventListener("change", (e) => { if (e.target && e.target.closest && e.target.closest("#v4Fl")) refreshSay(); });
  document.addEventListener("input", (e) => { if (e.target && e.target.closest && e.target.closest("#v4Fl")) refreshSay(); });

  // =========================================================================================================
  //  D. NPDM Validation Rule page: display only; drag the grip under the table to make it taller / shorter
  let nvLastAt = 0;
  const MIN_H = 180;
  function startDrag(e, sc, grip) {
    e.preventDefault();
    const y0 = (e.touches ? e.touches[0].clientY : e.clientY), h0 = sc.offsetHeight;
    grip.classList.add("drag"); document.body.classList.add("v4-dragging");
    const move = (ev) => {
      const y = ev.touches ? ev.touches[0].clientY : ev.clientY;
      const h = Math.max(MIN_H, Math.min(window.innerHeight * 3, h0 + (y - y0)));
      sc.style.height = h + "px";
    };
    const up = () => {
      document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up);
      document.removeEventListener("touchmove", move); document.removeEventListener("touchend", up);
      grip.classList.remove("drag"); document.body.classList.remove("v4-dragging");
      ls.set("v4nvh", String(sc.offsetHeight));
    };
    document.addEventListener("mousemove", move); document.addEventListener("mouseup", up);
    document.addEventListener("touchmove", move, { passive: false }); document.addEventListener("touchend", up);
  }
  function nvTick() {
    const root = $("#npdmValRoot"); if (!root || root.hidden) return;
    let bar = $(".v4-nvbar", root);
    const panel = $(".rule-panel", root);
    if (!bar && panel) { bar = document.createElement("div"); bar.className = "v4-nvbar"; panel.parentNode.insertBefore(bar, panel); nvLastAt = 0; }
    if (bar && Date.now() - nvLastAt > 30000) {
      nvLastAt = Date.now();
      soft(call("GET", "api/npdm-val/sync/status")).then((r) => {
        const l = r && r.last, j = r && r.job;
        const run = j && (j.status === "running" || j.status === "stopping");
        bar.innerHTML = "<span>" + (run ? "Reading rules from NPDM\u2026 " + (Number(j.pct) || 0) + "%" : l ? "Rules last synced " + esc(fmtWib(l.endedAt)) + " by " + esc(l.by || "") + " (" + esc(l.status || "") + ")." : "The rules were never synced.") +
          " The sync and the daily auto sync are in the <b>Sync</b> menu.</span>" + '<button type="button" class="btn-light m-sm" data-v4open="1">Open Sync</button>';
      });
    }
    $$(".v4-fsbtn", root).forEach((b) => b.remove());
    $$(".nv-scroll", root).forEach((sc) => {
      if (!sc.classList.contains("v4-sized")) {
        sc.classList.add("v4-sized");
        const hgt = parseInt(ls.get("v4nvh"), 10) || 0;
        sc.style.height = (hgt >= MIN_H ? hgt : Math.max(MIN_H, window.innerHeight - 330)) + "px";
      }
      const nx = sc.nextElementSibling;
      if (!nx || !nx.classList.contains("v4-grip")) {
        const g = document.createElement("div"); g.className = "v4-grip"; g.title = "Drag up or down to resize the table (double-click = fit the screen)"; g.innerHTML = "<i></i>";
        g.addEventListener("mousedown", (e) => startDrag(e, sc, g));
        g.addEventListener("touchstart", (e) => startDrag(e, sc, g), { passive: false });
        g.addEventListener("dblclick", () => { const h = Math.max(MIN_H, window.innerHeight - sc.getBoundingClientRect().top - 70); sc.style.height = h + "px"; ls.set("v4nvh", String(h)); });
        sc.parentNode.insertBefore(g, sc.nextSibling);
      }
    });
  }

  // =========================================================================================================
  //  E. Run popover: auto-run settings moved to Sync
  function popTick() {
    const pop = $(".iv-pop"); if (!pop || pop.querySelector(".v4-plink")) return;
    const d = document.createElement("div"); d.className = "v4-plink";
    d.innerHTML = 'Automatic runs (BOM, Automation, Validation) are set in the <button type="button" data-v4open="1">Sync menu</button>.';
    pop.appendChild(d);
  }

  // =========================================================================================================
  //  F. Run log: an admin can cancel any running run with the x on its chip
  let jobsAt = 0, jobsBusy = false, jobsList = [];
  const CHIP_RE = /^(.+?)\s*\u00B7\s*(\d+)\s*\/\s*(\d+)$/;
  function jobFor(name, done, total) {
    return jobsList.find((j) => {
      const c = j.counts || {}, nm = String(j.by_name || j.by || "").trim();
      return (j.status === "running" || j.status === "stopping") && nm === name && Number(c.total) === total && Math.abs((Number(c.done) || 0) - done) <= Math.max(5, total * 0.2);
    }) || jobsList.find((j) => (j.status === "running" || j.status === "stopping") && String(j.by_name || j.by || "").trim() === name && Number((j.counts || {}).total) === total);
  }
  async function loadJobs() {
    if (jobsBusy) return; jobsBusy = true;
    try { const r = await call("GET", "api/methods/jobs"); jobsList = r.jobs || []; } catch (_) {}
    jobsAt = Date.now(); jobsBusy = false;
  }
  function logTick() {
    if (!V4.admin) return;
    const head = $("#mLog .m-log-head"); if (!head) return;
    if (Date.now() - jobsAt > 4000) loadJobs();
    $$("*", head).forEach((el) => {
      if (el.closest(".m-log-btns") || el.classList.contains("v4-jx") || el.querySelector(".v4-jx")) return;
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      const m = CHIP_RE.exec(txt); if (!m) return;
      if (Array.from(el.children).some((c) => CHIP_RE.test((c.textContent || "").replace(/\s+/g, " ").trim()))) return;   // the chip itself, not its parent
      const j = jobFor(m[1].trim(), Number(m[2]), Number(m[3])); if (!j) return;
      const x = document.createElement("button"); x.type = "button"; x.className = "v4-jx"; x.textContent = "\u00D7";
      x.title = "Cancel this run (admin): the models that are still waiting are skipped"; x.setAttribute("data-v4job", j.id); x.setAttribute("data-v4jn", m[1].trim());
      el.appendChild(x);
    });
  }
  document.addEventListener("click", async (e) => {
    const x = e.target.closest && e.target.closest("[data-v4job]"); if (!x) return;
    e.preventDefault(); e.stopPropagation();
    const id = x.getAttribute("data-v4job"), nm = x.getAttribute("data-v4jn");
    if (!confirm("Cancel the run of " + nm + "?\n\nThe models that are running now finish; the ones still waiting are skipped.")) return;
    try { await call("POST", "api/methods/jobs/" + encodeURIComponent(id) + "/stop", {}); toast("Run of " + nm + " cancelled. Waiting models are skipped.", true); x.remove(); jobsAt = 0; try { if (window.PM && PM.pollJob) PM.pollJob(true); } catch (_) {} }
    catch (err) { toast(err.message, false); }
  }, true);

  // =========================================================================================================
  //  G. Settings: Access - Validation, and Completion Rules > Validation
  let acc = null, comp = null, setBusy = false;
  async function loadSettings() {
    const [a, c] = await Promise.all([soft(call("GET", "api/v4/val-access")), soft(call("GET", "api/v4/val-complete"))]);
    acc = a; comp = c;
  }
  function accHtml() {
    const a = acc; if (!a || !a.admin) return "";
    const cfg = a.cfg || { everyone: true, teams: [] };
    const all = !cfg.teams.length && cfg.everyone;
    const teams = (a.teams || []).map((t) => '<label class="v4-ck"><input type="checkbox" data-v4team="' + esc(t.team) + '"' + (all || cfg.teams.indexOf(t.team) >= 0 ? " checked" : "") + "> " + esc(t.team) + " <em>" + num(t.n) + " " + (t.n === 1 ? "person" : "people") + "</em></label>").join("");
    return '<div class="v4-set" id="v4Acc"><h4>Access - Validation</h4><p>Tick the PIC List teams that may see Validation (the dashboard numbers, the Validation tab and dot, COUNT BY &gt; Validation, the Validation step of Run). Others see &ldquo;Coming soon&rdquo;. Admins can always see it.' + (a.meta && a.meta.by ? " Last changed by " + esc(a.meta.by) + " at " + esc(a.meta.at) + " WIB." : "") + "</p>" +
      '<label class="v4-ck"><input type="checkbox" checked disabled> Admin <em>always allowed</em></label>' + teams +
      '<label class="v4-ck"><input type="checkbox" id="v4AccEvery"' + (cfg.everyone ? " checked" : "") + '> Everyone else <em>guests and people not in the PIC List</em></label><div class="v4-btns"><button type="button" class="btn-dark m-sm" data-v4acc="1">Save access</button></div></div>';
  }
  function setTick() {
    const view = $("#view-settings"); if (!view || view.offsetParent === null) return;
    if (!acc && !setBusy) { setBusy = true; loadSettings().then(() => { setBusy = false; }); return; }
    const body = $(".st-access .st-body", view);
    { const oldAcc = $("#v4Acc", view); if (oldAcc) oldAcc.remove(); }   // PRISM V4.4: moved into Team permissions > Validation
    const can = !!(comp && comp.canEdit), cfg = (comp && comp.cfg) || {};
    $$(".m-win-ctl", view).forEach((ctl) => {
      const inpEl = ctl.querySelector("input[data-st]");
      const st = inpEl ? inpEl.getAttribute("data-st") : "";
      if (!st || ctl.querySelector("[data-v4val]")) return;
      ctl.insertAdjacentHTML("beforeend", '<label class="m-ck" title="The Validation result of the menu (NPDM rules on the full BOM). OK and No rule count as done, NG makes the model NG."><input type="checkbox" data-v4val="' + st + '"' + (cfg[st] ? " checked" : "") + (can ? "" : " disabled") + ">Validation</label>");
    });
  }
  async function saveAccess() {
    const teams = $$("[data-v4team]").filter((x) => x.checked).map((x) => x.getAttribute("data-v4team"));
    const every = !!val("v4AccEvery");
    try { const j = await call("PUT", "api/v4/val-access", { cfg: { teams, everyone: every } }); acc.cfg = j.cfg; toast("Validation access saved.", true); loadAccess(); }
    catch (e) { toast(e.message, false); }
  }
  async function saveComplete(box) {
    const st = box.getAttribute("data-v4val"), want = box.checked;
    if (want) {
      let msg = "Count Validation for " + (st === "compose" ? "Compose" : "Crosscheck") + "?\n\nToday's Validation result (all B2C models):\n";
      try {
        const p = await call("GET", "api/v4/val-complete/preview");
        msg += [["LABEL", "Label"], ["MANUAL", "Manual"], ["BOXPACK", "Box & Packing"]].map(([k, n]) => { const x = p.pages[k] || {}; return "  " + n + ": " + num(x.ok) + " OK / No rule, " + num(x.ng) + " NG, " + num(x.pending) + " not checked yet"; }).join("\n");
      } catch (_) { msg += "  (could not be read)"; }
      msg += "\n\nModels that are not validated yet become Pending, NG becomes NG.";
      if (!confirm(msg)) { box.checked = false; return; }
    }
    const cfg = Object.assign({ compose: false, crosscheck: false }, (comp && comp.cfg) || {}); cfg[st] = want;
    try { const j = await call("PUT", "api/v4/val-complete", { cfg }); comp.cfg = j.cfg; toast("Completion Rules: Validation " + (want ? "counted" : "not counted") + " for " + st + ".", true); try { clearViewCache(); } catch (_) {} }
    catch (e) { box.checked = !want; toast(e.message, false); }
  }
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-v4acc]"); if (b) saveAccess(); });
  document.addEventListener("change", (e) => { const t = e.target; if (t && t.getAttribute && t.getAttribute("data-v4val")) saveComplete(t); });

  // =========================================================================================================
  function tick() {
    try { if (V4.noVal) applyNoVal(); } catch (_) {}
    try { document.body.classList.toggle("v4-norun", typeof hasPerm === "function" && !hasPerm("val_run")); } catch (_) {}
    try { const ov = $("#syncOverlay"); if (ov) { if (!ov.hidden && (V4.ovHidden !== false || !$("#v4AcWrap", ov))) drawSync(true); V4.ovHidden = !!ov.hidden; } } catch (_) {}
    try { nvTick(); } catch (_) {}
    try { popTick(); } catch (_) {}
    try { logTick(); } catch (_) {}
    try { setTick(); } catch (_) {}
    try { if (V4.db && !$("#v4DbMini")) drawDbMini(); } catch (_) {}
  }
  setInterval(tick, 800);
  const boot = () => { const old = $("#v4Db"); if (old) old.remove(); loadAccess(); loadDb(); setInterval(loadDb, 5 * 60 * 1000); applyNoVal(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  V4._t = { cardsHtml, floatHtml, summaryHtml, sayModels, sayBom, sayAuto, sayRules, sayVal, F, applyNoVal, drawDbMini, openDbPop, drawSync, openFloat, closeFloat, setPreset, saveAll, accHtml, setTick, nvTick, logTick, jobFor, loadAll, ruleSyncLine, summaryLine, CSS, set jobs(v) { jobsList = v; jobsAt = Date.now(); }, set acc(v) { acc = v; }, set comp(v) { comp = v; } };
})();
