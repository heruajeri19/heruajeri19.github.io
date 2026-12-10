// public/npdm-ival.js  -  NPDM Integrated Validation V3 (front end).
//   1) Model panel > "Validation" tab: the FULL BOM of the model checked against the NPDM rules. The team is the MENU you are in
//      (Label menu = Label rules, Manual menu = Manual rules, Box & Packing menu = group P). Shown paired like Automation.
//   2) Model List: the V dot, the Checking progress "Validation" cell (also a filter), COUNT BY > Validation, and the ONE "Run" button
//      (BOM -> Automation -> Validation, plus the auto-run settings).
//   3) Tools > NPDM Validation Rule > "Rule Gap" tab: BOM P/N that no applicable rule covers (Role P/N first).
//   Right-click a validation number to copy it.
// Information only (phase 1): not counted for Complete. Loaded after script.js, methods.js, pm-extras.js and npdm-validation.js.
(function () {
  "use strict";
  if (window.NpdmIval) return;
  const API = (typeof API_BASE === "string" ? API_BASE : "") + "api/npdm-ival";
  const GN = { L: "Label", B: "Manual", P: "Box & Packing" };
  const TEAM_G = { LABEL: "L", MANUAL: "B", BOXPACK: "P" };
  const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const num = (n) => Number(n || 0).toLocaleString("en-US");
  const fmt = (q) => (q == null ? "-" : String(Math.round(Number(q) * 1e6) / 1e6));
  const toast = (m, ok) => { try { showToast(m, ok); } catch (_) { try { alert(m); } catch (__) {} } };
  async function token() { try { if (typeof browserToken === "function") return (await browserToken()) || ""; } catch (_) {} return ""; }
  async function call(method, path, body) {
    const r = await fetch(API + path, { method, headers: { "Content-Type": "application/json", "X-PM": "1" }, body: body === undefined ? undefined : JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch (_) {}
    if (!r.ok || !j || j.ok === false) { const e = new Error((j && j.error) || ("HTTP " + r.status + " (" + path + ")")); e.needToken = !!(j && j.need_token); throw e; }
    return j;
  }
  const oldApi = (method, url, body) => { try { return Promise.resolve(api(method, url, body)); } catch (e) { return Promise.resolve(null); } };
  const running = (j) => !!j && (j.status === "running" || j.status === "stopping");
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function groupNow() { let t = ""; try { t = typeof currentTeam !== "undefined" ? String(currentTeam) : ""; } catch (_) { t = ""; } return TEAM_G[t] || ""; }
  const stageNow = () => { try { return currentStage === "compose" ? "compose" : "crosscheck"; } catch (_) { return "crosscheck"; } };
  function copyText(text) {
    if (window.PM_copy) return window.PM_copy(text);   /* PM_copy: clipboard -> textarea -> manual box */
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise((resolve, reject) => {
      try {
        const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:-1000px;opacity:0";
        document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove();
        if (ok) resolve(); else reject(new Error("copy blocked"));
      } catch (e) { reject(e); }
    });
  }
  // a validation number: right-click copies it (plain number, no #)
  const vno = (no) => '<span class="iv-no" data-vno="' + esc(no) + '" title="Right-click to copy the validation number">#' + esc(no) + "</span>";
  const vnoList = (list) => (list || []).map(vno).join(", ");

  const CSS =
    ".iv-root{font-size:12.5px;color:var(--m-ink,#30304b);padding:4px 2px 16px}.iv-head{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:2px 0 6px}" +
    ".iv-badge{font-weight:800;border-radius:20px;padding:3px 13px;font-size:12.5px;border:1px solid transparent}.iv-b-ok{background:#ecfdf5;color:#0f766e;border-color:#a7e3d5}.iv-b-ng{background:#feeff5;color:#b40e4d;border-color:#f6c9db}" +
    ".iv-b-warn{background:#fff1e7;color:#a8530f;border-color:#f6d3b8}.iv-b-idle{background:#eef0f3;color:#5f656d;border-color:#e3e5ea}" +
    ".iv-cnt{font-size:11.5px;color:#5f656d}.iv-meta{color:#5f656d;font-size:11.5px;margin:2px 0 8px;line-height:1.5}" +
    ".iv-note{background:#f4f7fe;border:1px solid #dbe6fb;border-radius:8px;padding:8px 11px;line-height:1.5;margin:6px 0}.iv-err{background:#feeff5;border:1px solid #f6c9db;color:#b40e4d;border-radius:8px;padding:8px 11px;margin:6px 0}" +
    ".iv-warnline{background:#fff1e7;border:1px solid #f6d3b8;color:#a8530f;border-radius:8px;padding:6px 11px;margin:6px 0;font-weight:600;cursor:pointer}" +
    ".iv-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}.iv-seg{display:inline-flex;border:1px solid #e3e5ea;border-radius:20px;overflow:hidden}" +
    ".iv-seg button{border:0;background:#fff;padding:4px 12px;font-size:11.5px;font-weight:600;color:#5f656d;cursor:pointer;font-family:inherit}.iv-seg button.on{background:#30304b;color:#fff}" +
    ".iv-chips{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}.iv-chip{border:1px solid #e3e5ea;background:#fff;border-radius:20px;padding:3px 11px;font-size:11.5px;font-weight:700;color:#30304b;cursor:pointer;font-family:inherit;display:inline-flex;gap:6px;align-items:center}" +
    ".iv-chip i{width:8px;height:8px;border-radius:50%;display:inline-block;background:#c8cdd6}.iv-chip.ok i{background:var(--m-ok,#0d9488)}.iv-chip.ng i{background:var(--m-ng,#b40e4d)}.iv-chip.warn i{background:var(--m-warn,#e07020)}" +
    ".iv-chip.on{background:#30304b;color:#fff;border-color:#30304b}.iv-chip[disabled]{opacity:.45;cursor:default}" +
    ".m-pair.iv-pair{table-layout:fixed}.m-pair.iv-pair td,.m-pair.iv-pair th{white-space:normal;overflow:visible;text-overflow:clip;word-break:break-word;vertical-align:top}" +
    ".m-pair.iv-pair tr.m-grp td{text-transform:none;letter-spacing:0;font-size:12px;font-weight:700;color:#30304b;cursor:pointer;padding:7px 8px}.m-pair.iv-pair tr.m-grp .iv-gr{float:right;margin-left:8px}" +
    ".iv-car{display:inline-block;width:14px;color:#9298a0}.iv-g{font-size:10.5px;font-weight:600;color:#5f656d;border:1px solid #e3e5ea;border-radius:20px;padding:0 7px;margin-left:6px;background:#fff}" +
    ".iv-must{font-size:10px;font-weight:800;color:#b40e4d;background:#feeff5;border:1px solid #f6c9db;border-radius:20px;padding:0 7px;margin-left:6px}" +
    ".iv-no{cursor:context-menu;border-radius:4px;padding:0 2px}.iv-no:hover{background:#e7ebf5}" +
    ".iv-pair .iv-why{display:block;margin-top:3px;font-size:11px;color:#a8530f}.iv-pair tr.m-r-missing .iv-why{color:#b40e4d}.iv-pair .iv-mono{font-family:ui-monospace,Consolas,monospace;font-size:11.5px}" +
    ".iv-pair u.iv-bad{text-decoration:none;background:#ffd9b8;color:#7a3a0b;font-weight:800;border-radius:3px;padding:0 3px}.iv-pair .iv-ln{display:block}.iv-pair .iv-more{color:#9298a0;font-size:11px}" +
    ".iv-pair td.iv-mid{text-align:center}.iv-pair .iv-void{color:#9298a0;font-style:italic}.iv-pair .iv-desc{display:block;margin:4px 0 0;padding:5px 8px;background:#fff1e7;color:#a8530f;border-radius:6px;white-space:pre-wrap}" +
    ".iv-sec{font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;color:#9298a0;font-weight:700;margin:14px 0 4px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;cursor:pointer}.iv-sec span{font-weight:500;text-transform:none;letter-spacing:0}" +
    ".iv-sec.iv-warn{color:#a8530f}" +
    ".iv-in{border:1px solid #e3e5ea;border-radius:8px;padding:7px 11px;font-size:12.5px;outline:none;min-width:240px}.iv-sel{border:1px solid #e3e5ea;border-radius:7px;padding:6px 9px;font-size:12px;background:#fff;color:#30304b}" +
    ".iv-tbl{width:100%;border-collapse:collapse;font-size:12px}.iv-tbl th{text-align:left;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:#9298a0;padding:4px 8px;border-bottom:1px solid #e3e5ea;white-space:nowrap}" +
    ".iv-tbl td{padding:5px 8px;border-bottom:1px solid #f1f3f6;vertical-align:top;word-break:break-word}.iv-mono{font-family:ui-monospace,Consolas,monospace;font-size:11.5px}" +
    ".iv-pill{display:inline-block;font-size:10.5px;font-weight:600;border-radius:20px;padding:0 8px;border:1px solid #e3e5ea;background:#f7f8fa;color:#5f656d;white-space:nowrap}.iv-p-none{background:#feeff5;color:#b40e4d;border-color:#f6c9db}.iv-p-elsewhere{background:#fff1e7;color:#a8530f;border-color:#f6d3b8}.iv-p-partial{background:#f4f7fe;color:#3f7cf0;border-color:#dbe6fb}" +
    ".iv-bar{height:7px;border-radius:7px;background:#eef0f3;overflow:hidden;margin:6px 0}.iv-bar i{display:block;height:100%;background:#3f7cf0}" +
    ".m-cbar-c[data-ivf]{cursor:pointer}" +
    /* the Run button: the two old buttons (Run Automation, Pull BOM) stay in the page but are hidden; PRISM keeps updating them */
    "#mRunSelBtn,#mPullSelBtn{display:none!important}.iv-run{position:relative}.iv-run .iv-caret{margin-left:4px;font-size:10px;opacity:.8}.iv-run[disabled]{opacity:.55;cursor:not-allowed}" +
    ".iv-pop{position:fixed;z-index:9000;width:410px;max-width:calc(100vw - 24px);max-height:calc(100vh - 90px);overflow:auto;background:#fff;border:1px solid #e3e5ea;border-radius:14px;box-shadow:0 18px 48px rgba(20,24,50,.22);padding:0;font-size:12.5px;color:#30304b}" +
    ".iv-pop-h{display:flex;align-items:baseline;gap:8px;padding:14px 16px 8px;border-bottom:1px solid #eef0f3}.iv-pop-h b{font-size:15px}.iv-pop-h span{color:#5f656d;font-size:11.5px;flex:1}" +
    ".iv-x{border:0;background:transparent;font-size:20px;line-height:1;color:#9298a0;cursor:pointer;padding:0 2px}.iv-x:hover{color:#30304b}" +
    ".iv-pop-b{padding:12px 16px}.iv-lbl{font-size:10.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#9298a0;margin:2px 0 8px}" +
    ".iv-steps{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.iv-step{display:flex;flex-direction:column;gap:2px;border:1.5px solid #e3e5ea;border-radius:12px;padding:9px 10px;cursor:pointer;background:#fff;position:relative}" +
    ".iv-step input{position:absolute;opacity:0;pointer-events:none}.iv-step.on{border-color:#30304b;background:#f5f6fb;box-shadow:0 0 0 3px rgba(48,48,75,.08)}.iv-step.on::after{content:'\\2713';position:absolute;right:9px;top:6px;color:#30304b;font-weight:800;font-size:12px}" +
    ".iv-step b{font-size:12.5px}.iv-step small{color:#5f656d;font-size:10.5px;line-height:1.35}.iv-order{color:#5f656d;font-size:11px;margin:8px 0 0}" +
    ".iv-go{display:flex;gap:8px;align-items:center;margin:12px 0 4px;flex-wrap:wrap}.iv-only{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0 2px;color:#5f656d;font-size:11.5px}" +
    ".iv-opt{display:flex;gap:6px;align-items:center;margin:8px 0 0;color:#4b5266;font-size:12px}" +
    ".iv-auto{border-top:1px solid #eef0f3;padding:12px 16px 14px;background:#fafbfe;border-radius:0 0 14px 14px}" +
    ".iv-sw{display:flex;align-items:center;gap:10px;padding:6px 0}.iv-sw .iv-sw-t{flex:1;line-height:1.35}.iv-sw .iv-sw-t small{display:block;color:#5f656d;font-size:10.5px}" +
    ".iv-as{border:1px solid #e3e5ea;border-radius:10px;padding:8px 10px;margin:8px 0;background:#fff}.iv-as-r{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:5px 0}.iv-as-r label{display:inline-flex;gap:5px;align-items:center}" +
    ".iv-as small{color:#5f656d;font-size:10.5px;display:block;margin-top:4px}.iv-lock{color:#a8530f;font-size:11px;margin:4px 0}" +
    ".iv-fpop{position:fixed;z-index:9000;width:250px;background:#fff;border:1px solid #e3e5ea;border-radius:12px;box-shadow:0 14px 36px rgba(20,24,50,.2);padding:10px 12px;font-size:12.5px;color:#30304b}" +
    ".iv-fpop label{display:flex;gap:7px;align-items:center;padding:3px 0}.iv-fpop em{font-style:normal;color:#9298a0;margin-left:auto}.iv-fpop .iv-ff{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}" +
    ".m-strip-cell[data-mf=\"val\"] .m-strip-bar i{background:#7a5cf0}" +
    /* the old "Coming soon" box is centred with a dashed frame: make it a plain left-aligned container for the paired view */
    "#view-crosscheck #mValBox{text-align:left;border:0;background:transparent;padding:0}#view-crosscheck .panel-right.m-val-active #mValBox{display:block}";
  (function css() { if (document.getElementById("ivCss")) return; const st = document.createElement("style"); st.id = "ivCss"; st.textContent = CSS; document.head.appendChild(st); })();

  // =========================================================================================================
  //  1. model panel (Validation tab)
  const P = { id: 0, group: "", rev: 0, data: null, err: "", loading: false, busy: false, chip: "", open: {}, allPn: false, extraOpen: false, roleOpen: true };

  function badgeOf(d) {
    const c = d.counts || {}, team = GN[d.group] || "this menu";
    switch (d.overall) {
      case "OK": return ['<span class="iv-badge iv-b-ok">OK</span>', "All " + num(c.total) + " " + team + " rules passed."];
      case "NG": return ['<span class="iv-badge iv-b-ng">NG</span>', num(c.ng) + " of " + num(c.total) + " " + team + " rules failed" + (c.mustNg ? " (" + num(c.mustNg) + " marked Must)" : "") + "."];
      case "PARTIAL": return ['<span class="iv-badge iv-b-warn">No NG, not complete</span>', "Nothing failed, but " + num((c.ne || 0) + (c.nosync || 0)) + " rule(s) need a manual check, so this is not an OK."];
      case "NO_RULE": return ['<span class="iv-badge iv-b-idle">No rule</span>', "NPDM applies no " + team + " validation rule to this model."];
      case "EMPTY_BOM": return ['<span class="iv-badge iv-b-idle">Empty BOM</span>', "The stored BOM has no lines. Pull BOM again."];
      case "NOT_PULLED": return ['<span class="iv-badge iv-b-idle">Rules not pulled</span>', "The rules NPDM applies to this model have not been read yet."];
      default: return ['<span class="iv-badge iv-b-idle">Pull BOM needed</span>', "Validation checks the full BOM from NPDM. It is not stored yet."];
    }
  }
  const seg = (txt, bad) => (bad ? '<u class="iv-bad">' + esc(txt) + "</u>" : esc(txt));
  function partLine(f, bad, noQty) {
    bad = bad || {};
    return '<span class="iv-ln"><span class="m-pn iv-mono">' + esc(f.part_no) + "</span>" + (noQty ? "" : " \u00B7 " + seg("Qty " + fmt(f.qty), bad.qty)) + " \u00B7 " + seg("level " + (f.level == null ? "?" : f.level), bad.level) +
      " \u00B7 " + seg(f.supply || "no supply", bad.supply) + (f.parent ? " \u00B7 " + seg("under " + f.parent, bad.parent) : "") + "</span>";
  }
  const KIND = { match: ["m-r-match", "on", "Match"], diff: ["m-r-diff", "warn", "Diff"], count: ["m-r-diff", "warn", "Diff"], total: ["m-r-diff", "warn", "Diff"], missing: ["m-r-missing", "err", "Missing"], ne: ["m-r-diff", "off", "Check manually"], depth: ["m-r-diff", "off", "Check manually"], present: ["m-r-missing", "err", "Must not exist"], alt: ["m-r-extra", "off", "Alternative"] };   // IVAL-V3.2
  const kindKey = (k) => (k === "count" || k === "total" || k === "present" ? "diff" : k === "depth" ? "ne" : k);
  function rightCell(r) {
    const f = r.found || [], bad = r.bad || {}, isD = r.type === "D";
    if (r.kind === "present") return '<td class="m-bad">' + f.slice(0, 6).map((x) => partLine(x, null, false)).join("") + ((r.count || 0) > 6 ? '<span class="iv-ln iv-more">+ ' + num(r.count - 6) + " more line(s)</span>" : "") + '<span class="iv-why">' + esc(r.reason || "Must NOT be in the BOM") + "</span></td>";
    if (r.kind === "alt") return '<td class="m-void"><span class="iv-void">' + esc(r.reason || "Not needed") + "</span></td>";
    if (r.kind === "match" && r.needless) return '<td><span style="color:#0f766e">not in the BOM, as required</span>' + (r.note ? '<span class="iv-why" style="color:#9298a0">' + esc(r.note) + "</span>" : "") + "</td>";
    if (r.kind === "missing") {
      const depth = r.reason && /pulled to level/.test(r.reason) ? '<span class="iv-why">' + esc(r.reason.replace(/^Not in the BOM\s*/, "")) + "</span>" : "";
      return '<td class="m-void"><span class="iv-void">' + (isD ? "no matching line in the BOM \u00B7 part count 0" + (r.want != null ? " (rule " + r.want + ")" : "") : "not in the BOM") + "</span>" + depth + "</td>";
    }
    if (r.kind === "ne" || r.kind === "depth") return '<td class="m-void"><span class="iv-void">' + esc(r.reason || "") + "</span></td>";
    let o = "<td" + (r.kind === "match" ? "" : ' class="m-bad"') + ">";
    if (isD) o += '<span class="iv-ln">' + seg("Part count " + (r.count == null ? f.length : r.count) + (r.want != null ? " (rule " + r.want + ")" : ""), r.kind === "count") + "</span>";
    const shown = f.slice(0, isD ? 6 : 4);
    o += shown.map((x) => partLine(x, r.kind === "match" ? null : bad, isD)).join("");
    if (isD && (r.count || 0) > shown.length) o += '<span class="iv-ln iv-more">+ ' + num(r.count - shown.length) + " more line(s)</span>";
    if (r.kind !== "match" && r.reason) o += '<span class="iv-why">' + esc(r.reason) + "</span>";
    return o + "</td>";
  }
  function rowHtml(r, rid) {
    const k = KIND[r.kind] || KIND.ne;
    return '<tr class="' + k[0] + '" data-k="' + kindKey(r.kind) + '" data-r="' + esc(rid) + '"><td><span class="iv-mono">' + esc(r.text) + '</span></td><td class="iv-mid"><span class="m-pill ' + k[1] + '">' + k[2] + "</span></td>" + rightCell(r) + "</tr>";
  }
  const PAIR_HEAD = '<colgroup><col style="width:38%"><col style="width:11%"><col style="width:51%"></colgroup><thead><tr class="m-ph"><th>Requested by NPDM rule</th><th>Result</th><th>In the NPDM BOM</th></tr></thead>';
  function ruleHtml(r) {
    const kinds = (r.rows || []).map((x) => kindKey(x.kind));
    if (P.chip === "extra" || P.chip === "role") return "";
    if (P.chip && kinds.indexOf(P.chip) < 0 && !(P.chip === "ne" && !r.rows.length && (r.st === "NE" || r.st === "NOSYNC"))) return "";
    const open = P.chip ? true : (P.open[r.obid] !== undefined ? P.open[r.obid] : r.st !== "OK");
    const pill = r.st === "OK" ? '<span class="m-pill on iv-gr">OK</span>' : r.st === "NG" ? '<span class="m-pill err iv-gr">NG</span>' : '<span class="m-pill warn iv-gr">' + (r.st === "NOSYNC" ? "Not synced" : "Check manually") + "</span>";
    let o = '<tr class="m-grp" data-iv="tog" data-rule="' + esc(r.obid) + '"><td colspan="3"><span class="iv-car">' + (open ? "\u25BE" : "\u25B8") + "</span>" + vno(r.no) + " " + esc(r.title) + (r.must ? '<span class="iv-must">Must</span>' : "") + (r.year ? '<span class="iv-g">' + esc(r.year) + "</span>" : "") + pill + "</td></tr>";
    if (!open) return o;
    if (r.description) o += '<tr class="m-r-sub"><td colspan="3"><span class="iv-desc">' + esc(r.description) + "</span></td></tr>";
    if (r.rows && r.rows.length) o += r.rows.filter((x) => !P.chip || kindKey(x.kind) === P.chip).map((x) => rowHtml(x, r.obid)).join("");
    else o += '<tr class="m-r-diff"><td colspan="3"><span class="iv-why" style="margin:0">' + esc(r.reason || "") + "</span></td></tr>";
    return o;
  }
  function extraRow(x) {
    const left = x.elsewhere && x.elsewhere.length ? "rule " + vnoList(x.elsewhere) + " mentions it, but NPDM does not apply it to this model" : "no rule mentions this P/N";
    const pill = x.role ? '<span class="m-pill warn" title="PRISM selects this P/N for this team (Rule > Master > Role), but no validation covers it">Role \u00B7 no rule</span>' : '<span class="m-pill off">No rule</span>';
    return '<tr class="m-r-extra" data-k="extra"><td class="m-void"><span class="iv-void">' + left + '</span></td><td class="iv-mid">' + pill + '</td><td><span class="m-pn iv-mono">' + esc(x.part_no) + "</span> \u00B7 " + esc(x.description || "") + " \u00B7 level " + (x.level == null ? "?" : x.level) + " \u00B7 Qty " + fmt(x.qty) + "</td></tr>";
  }
  const pairTable = (rows) => '<div class="m-pair-wrap"><table class="m-pair iv-pair">' + PAIR_HEAD.replace("<th>Requested by NPDM rule</th>", "<th>Requested by NPDM rule</th>") + "<tbody>" + rows + "</tbody></table></div>";
  function roleHtml(d) {
    const cnt = d.uncoveredCounts || {}, list = (d.uncovered || []).filter((x) => x.role);
    if (!cnt.role) return "";
    if (P.chip && P.chip !== "role") return "";
    const open = P.chip === "role" ? true : P.roleOpen;
    let o = '<div class="iv-sec iv-warn" data-iv="role"><span class="iv-car">' + (open ? "\u25BE" : "\u25B8") + "</span>Role P/N without validation <span>" + num(cnt.role) + " P/N that PRISM selects for " + esc(GN[d.group] || "this menu") + " (Rule &gt; Master &gt; Role), but that no rule NPDM applies to this model mentions. Warning, not NG.</span></div>";
    if (!open) return o;
    o += pairTable(list.map(extraRow).join(""));
    if (list.length < cnt.role) o += '<div class="iv-meta">Showing the first ' + num(list.length) + ". The full list is in Tools &gt; NPDM Validation Rule &gt; Rule Gap.</div>";
    return o;
  }
  function otherHtml(d) {
    const cnt = d.uncoveredCounts || {};
    const u = (d.uncovered || []).filter((x) => !x.role && (P.allPn || x.fam));
    const nFam = cnt.fam || 0, nAll = (cnt.fam || 0) + (cnt.rest || 0);
    if (P.chip && P.chip !== "extra") return "";
    if (!nAll) return "";
    const open = P.chip === "extra" ? true : P.extraOpen;
    let o = '<div class="iv-sec" data-iv="extra"><span class="iv-car">' + (open ? "\u25BE" : "\u25B8") + "</span>Other P/N in the BOM without a rule <span>" + num(nFam) + " in the P/N families of this menu" + (nAll > nFam ? ", " + num(nAll) + " in the whole BOM" : "") + ". Information only, not NG.</span></div>";
    if (!open) return o;
    o += '<div class="iv-tools" style="margin:2px 0 6px"><div class="iv-seg"><button type="button" data-iv="fam" class="' + (P.allPn ? "" : "on") + '">P/N families of this menu (' + num(nFam) + ')</button><button type="button" data-iv="allpn" class="' + (P.allPn ? "on" : "") + '">All P/N in BOM (' + num(nAll) + ")</button></div></div>";
    if (!u.length) return o + '<div class="iv-meta">Nothing to show.</div>';
    o += pairTable(u.map(extraRow).join(""));
    if (u.length >= 300) o += '<div class="iv-meta">Showing the first 300. The full list is in Tools &gt; NPDM Validation Rule &gt; Rule Gap.</div>';
    return o;
  }
  function chipsHtml(d) {
    const rc = d.rowCounts || {}, cnt = d.uncoveredCounts || {};
    const it = [["match", "Match", rc.match || 0, "ok"], ["diff", "Diff", rc.diff || 0, "warn"], ["missing", "Missing", rc.missing || 0, "ng"], ["role", "Role P/N no rule", cnt.role || 0, "warn"], ["extra", "No rule", (cnt.fam || 0) + (cnt.rest || 0), ""], ["ne", "Check manually", rc.ne || 0, "warn"]];
    return '<div class="iv-chips">' + it.map((x) => '<button type="button" class="iv-chip ' + x[3] + (P.chip === x[0] ? " on" : "") + '" data-iv="chip" data-k="' + x[0] + '"' + (x[2] ? "" : " disabled") + "><i></i>" + x[1] + " " + num(x[2]) + "</button>").join("") + "</div>";
  }
  function panelHtml() {
    if (P.loading && !P.data) return '<div class="iv-root"><div class="iv-note">Checking the BOM against the NPDM rules\u2026</div></div>';
    if (P.err && !P.data) return '<div class="iv-root"><div class="iv-err">' + esc(P.err) + '</div><div class="iv-tools"><button type="button" class="btn-light" data-iv="refresh">Try again</button></div></div>';
    const d = P.data; if (!d) return '<div class="iv-root"><div class="iv-note">Select a model.</div></div>';
    const bj = badgeOf(d), cnt = d.uncoveredCounts || {};
    let o = '<div class="iv-root"><div class="iv-head">' + bj[0] + '<span class="iv-cnt">' + esc(bj[1]) + "</span></div>";
    if (P.err) o += '<div class="iv-err">' + esc(P.err) + "</div>";
    if (cnt.role) o += '<div class="iv-warnline" data-iv="chip" data-k="role">\u26A0 ' + num(cnt.role) + " role P/N of " + esc(GN[d.group] || "this menu") + " have no validation rule. Click to see them.</div>";
    const bi = d.bomInfo;
    o += '<div class="iv-meta">Validation \u00B7 <b>' + esc(GN[d.group] || "") + "</b> (this menu). " + (bi ? "BOM in PRISM: " + num(bi.rows) + " lines, pulled down to NPDM level " + bi.maxLevel + (bi.maxLevel >= bi.expLevel ? " (the limit; deeper levels are not pulled)" : "") + (bi.storedAt ? " \u00B7 stored " + esc(bi.storedAt) + " WIB" : "") : "No full BOM stored yet") +
      (d.pulled ? " \u00B7 rules read " + esc(d.pulled.at) + " WIB by " + esc(d.pulled.by || "?") : "") + "</div>";
    o += '<div class="iv-tools"><button type="button" class="' + (d.overall === "NEED_BOM" || d.overall === "NOT_PULLED" ? "btn-dark" : "btn-light") + '" data-iv="pullbom"' + (P.busy ? " disabled" : "") + ">" + (P.busy ? "Pulling from NPDM\u2026" : "\u21BB Pull BOM + rules") + '</button><button type="button" class="btn-light" data-iv="refresh">Refresh</button></div>';
    if (d.overall === "NEED_BOM") o += '<div class="iv-note">This check reads the <b>full BOM</b> from NPDM (every P/N, not only the P/N PRISM selects for the team). Click <b>Pull BOM + rules</b> once for this model; the check then runs inside PRISM.</div>';
    else if (d.overall === "NOT_PULLED") o += '<div class="iv-note">The full BOM is stored. PRISM also needs to know which rules NPDM applies to this model (product group, tool, inch and so on are decided by NPDM). Click <b>Pull BOM + rules</b>.</div>';
    if (d.rules && d.rules.length) {
      o += chipsHtml(d);
      const body = d.rules.map(ruleHtml).join("");
      if (body) o += pairTable(body);
      else if (P.chip && P.chip !== "extra" && P.chip !== "role") o += '<div class="iv-meta">No rows for this filter.</div>';
    } else if (d.overall !== "NEED_BOM" && d.overall !== "NOT_PULLED") o += chipsHtml(d);
    o += roleHtml(d) + otherHtml(d);
    o += '<div class="iv-meta" style="margin-top:12px">Phase 1: for information only, not counted for Complete.</div></div>';
    return o;
  }
  function draw(box) { box.innerHTML = panelHtml(); }
  async function loadModel(id, group, box, keepOld) {
    P.loading = true; P.err = ""; if (!keepOld) P.data = null;
    draw(box);
    try { const j = await call("GET", "/model/" + id + "?group=" + group); if (P.id === id && P.group === group) P.data = j; }
    catch (e) { if (P.id === id) P.err = e.message; }
    if (P.id === id) { P.loading = false; draw(box); }
  }
  async function pullBom(box) {
    if (P.busy || !P.id) return;
    P.busy = true; P.err = ""; draw(box);
    const id = P.id;
    try {
      let bearer = await token();
      try { await call("POST", "/pull-bom", { model_id: id, bearer }); }
      catch (e) { if (e.needToken) { bearer = await token(); await call("POST", "/pull-bom", { model_id: id, bearer }); } else throw e; }
      toast("BOM and rules read from NPDM.", true); LST.at = 0;
    } catch (e) { P.err = e.message + " (If NPDM asked you to sign in: open internal.example.local, sign in, reload PRISM and try again.)"; }
    P.busy = false;
    if (P.id === id) await loadModel(id, P.group, box, true);
  }
  function panelTick() {
    if (window.PRISM_V4_NOVAL === true) return;   // PRISM V4: no Validation access
    const right = document.querySelector("#view-crosscheck .panel-right");
    if (!right) return;
    document.querySelectorAll(".m-tab-soon").forEach((e) => { if (/coming soon/i.test(e.textContent || "")) e.textContent = "NPDM"; });
    try { patchChip(); } catch (_) {}
    if (!right.classList.contains("m-val-active")) return;
    const box = document.getElementById("mValBox"); if (!box) return;
    let m = null; try { m = (typeof selectedModel !== "undefined") ? selectedModel : null; } catch (_) { m = null; }
    if (!m || !m.id) { if (box.getAttribute("data-iv") !== "none") { box.setAttribute("data-iv", "none"); box.innerHTML = '<div class="iv-root"><div class="iv-note">Select a model in the list.</div></div>'; } return; }
    const g = groupNow() || "L";                                            // the menu you are in decides the team
    const key = m.id + ":" + g + ":" + P.rev;
    if (box.getAttribute("data-iv") === key && box.querySelector(".iv-root")) return;
    box.setAttribute("data-iv", key);
    const same = P.id === m.id && P.group === g;
    if (!same) { P.chip = ""; P.open = {}; P.extraOpen = false; P.allPn = false; P.roleOpen = true; P.err = ""; P.busy = false; }
    P.id = m.id; P.group = g;
    loadModel(m.id, g, box, same && !!P.data);
  }

  // =========================================================================================================
  //  2. Model List: dot V, Validation cell of the Checking progress bar (+ filter), COUNT BY > Validation
  const LST = { group: "", data: null, at: 0, busy: false, sig: "" };
  const SD = {
    OK: ["ok", false, "Validation OK"], NG: ["ng", false, "Validation NG"], PARTIAL: ["idle", true, "Validation: check manually"], NO_RULE: ["idle", false, "Validation: no rule applies to this model"],
    NEED_BOM: ["idle", false, "Validation: Pull BOM needed"], NOT_PULLED: ["idle", false, "Validation: rules not pulled yet"], CALC: ["idle", false, "Validation: calculating"], EMPTY_BOM: ["idle", false, "Validation: empty BOM"]
  };
  function stateOf(m) {
    const g = groupNow(), d = (LST.data && LST.group === g && m) ? LST.data.map[m.model_suffix] : null;
    const code = d ? d[0] : "CALC", sd = SD[code] || SD.CALC;
    let tip = sd[2] + (g ? " (" + GN[g] + ")" : "");
    if (d) {
      if (code === "NG") tip += " \u00B7 " + d[1] + " of " + d[2] + " rules failed";
      else if (code === "PARTIAL") tip += " \u00B7 " + d[3] + " rule(s) to check";
      if (d[4]) tip += " \u00B7 " + d[4] + " role P/N without validation";
    }
    return { cls: sd[0], flag: sd[1] || !!(d && d[4]), tip, code };
  }
  const todayYmd = () => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
  // COUNT BY > Validation: ok | ng | pending | delayed | null (= not counted)
  function catOf(m) {
    const c = stateOf(m).code;
    if (c === "OK") return "ok";
    if (c === "NG") return "ng";
    if (String(m.status || "").toLowerCase().indexOf("waiting") >= 0) return null;
    const due = String(m.due_date || "").slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(due) && todayYmd() > due ? "delayed" : "pending";
  }
  async function loadSummary(g) {
    if (LST.busy) return; LST.busy = true;
    try {
      const j = await call("GET", "/summary?group=" + g);
      const sig = g + JSON.stringify(j.totals || {}) + (j.queued || 0);
      const changed = sig !== LST.sig;
      LST.data = j; LST.group = g; LST.at = Date.now(); LST.sig = sig;
      if (changed) afterSummary();
    } catch (_) { LST.at = Date.now(); LST.group = g; }
    LST.busy = false;
  }
  function afterSummary() {
    try { if (window.PM && typeof PM.decorateList === "function") PM.decorateList(); } catch (_) {}
    try { if (window.PMX && PMX.mode && PMX.mode() === "validation" && typeof buildModelTable === "function") buildModelTable(); } catch (_) {}
  }
  function applyList() {
    const d = LST.data; if (!d) return;
    const g = groupNow(), stamp = LST.at + ":" + g;
    const tb = document.getElementById("modelTableBody");
    if (tb && tb.offsetParent !== null) {
      tb.querySelectorAll("tr[data-suffix]").forEach((tr) => {
        if (tr.getAttribute("data-ivd") === stamp) return;
        tr.setAttribute("data-ivd", stamp);
        const dots = tr.querySelector(".m-dots"); if (!dots) return;
        let dot = null; dots.querySelectorAll(".m-dot").forEach((x) => { if (String(x.textContent || "").trim().charAt(0) === "V") dot = x; });
        if (!dot) return;
        const st = stateOf({ model_suffix: tr.getAttribute("data-suffix") });
        dot.classList.remove("ok", "ng", "idle", "na"); dot.classList.add(st.cls); dot.classList.toggle("flag", !!st.flag);
        const t = dots.getAttribute("title") || "";
        dots.setAttribute("title", /Validation:[^\n]*/.test(t) ? t.replace(/Validation:[^\n]*/, st.tip) : (t ? t + "\n" : "") + st.tip);
      });
    }
    document.querySelectorAll("#mCheckBar .m-cbar-c.soon").forEach((c) => { c.outerHTML = cbarHtml(); });      // fallback when methods.js was not patched
  }
  function patchChip() {
    const el = document.querySelector('#mChips [data-goto="val"]'); if (!el) return;
    let m = null; try { m = (typeof selectedModel !== "undefined") ? selectedModel : null; } catch (_) { m = null; }
    if (!m || !LST.data) return;
    const st = stateOf(m);
    const key = st.cls + "|" + st.flag + "|" + st.tip;
    if (el.getAttribute("data-ivs") === key) return;
    el.setAttribute("data-ivs", key);
    ["ok", "ng", "idle"].forEach((c) => el.classList.remove(c)); el.classList.add(st.cls); el.classList.toggle("flag", !!st.flag);
    const ci = el.querySelector(".m-ci"); if (ci) ci.innerHTML = st.cls === "ok" ? "&#10003;" : st.cls === "ng" ? "&#10005;" : "&ndash;";
    el.title = st.tip;
  }
  // ---- Validation filter (the Checking progress cell opens it) ----
  const IVF = { sel: new Set() };
  const FOPT = [["ok", "OK"], ["ng", "NG"], ["partial", "Check manually"], ["norule", "No rule"], ["notpulled", "Rules not pulled"], ["needbom", "Pull BOM needed"]];
  const FCODE = { OK: "ok", NG: "ng", PARTIAL: "partial", NO_RULE: "norule", NOT_PULLED: "notpulled", NEED_BOM: "needbom", EMPTY_BOM: "needbom", CALC: "calc" };
  const fLabel = () => FOPT.filter((o) => IVF.sel.has(o[0])).map((o) => o[1]).join(" + ");
  function cbarHtml() {
    const d = LST.data && LST.group === groupNow() ? LST.data : null, t = d ? d.totals : null;
    let n = t ? t.checked : 0, tot = t ? t.models : 0;
    const base = d && window.visibleRows && window.visibleRows.__ivBase ? window.visibleRows.__ivBase() : null;
    if (Array.isArray(base)) { tot = base.length; n = base.filter((m) => /^(OK|NG|PARTIAL|NO_RULE|EMPTY_BOM)$/.test(stateOf(m).code)).length; }
    const pct = tot ? Math.round(n * 100 / tot) : 0, on = IVF.sel.size > 0;
    return '<button type="button" class="m-cbar-c' + (on ? " on done" : "") + '" data-ivf="1" aria-pressed="' + (on ? "true" : "false") + '" title="' + esc("Validation (" + (GN[groupNow()] || "") + "): click to filter. OK " + (t ? t.ok : 0) + " \u00B7 NG " + (t ? t.ng : 0) + " \u00B7 Check manually " + (t ? t.partial : 0) + " \u00B7 No rule " + (t ? t.noRule : 0) + " \u00B7 Rules not pulled " + (t ? t.notPulled : 0) + " \u00B7 Pull BOM needed " + (t ? t.needBom : 0)) + '">' +
      '<span class="m-cbar-h"><b>Validation</b><em title="' + n + " / " + tot + '"><span class="m-cbar-n">' + num(n) + " / " + num(tot) + " \u00B7 </span>" + pct + "%</em></span>" +
      '<span class="m-cbar-bar"><i style="width:' + pct + '%"></i></span><span class="m-cbar-s">' + esc(on ? fLabel() : "Any") + "</span></button>";
  }
  function closePops() { document.querySelectorAll(".iv-pop,.iv-fpop").forEach((e) => e.remove()); RUN.open = false; }
  function placePop(pop, btn, width) {
    const r = btn.getBoundingClientRect();
    pop.style.top = Math.min(window.innerHeight - 80, r.bottom + 6) + "px";
    pop.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, r.right - width)) + "px";
  }
  function openFilter(btn) {
    closePops();
    const t = (LST.data && LST.data.totals) || {}, cn = { ok: t.ok, ng: t.ng, partial: t.partial, norule: t.noRule, notpulled: t.notPulled, needbom: t.needBom };
    const pop = document.createElement("div"); pop.className = "iv-fpop";
    pop.innerHTML = '<div class="iv-lbl">Validation \u00B7 ' + esc(GN[groupNow()] || "") + "</div>" + FOPT.map((o) => '<label><input type="checkbox" data-ivfc="' + o[0] + '"' + (IVF.sel.has(o[0]) ? " checked" : "") + "> " + o[1] + "<em>" + num(cn[o[0]]) + "</em></label>").join("") +
      '<div class="iv-ff"><button type="button" class="btn-light m-sm" data-ivr="fclear">Clear</button><button type="button" class="btn-dark m-sm" data-ivr="fapply">Apply</button></div>';
    document.body.appendChild(pop); placePop(pop, btn, 250);
  }
  function applyFilter(set) {
    IVF.sel = set;
    const tag = document.getElementById("filterTag");
    if (tag) { if (set.size) { tag.hidden = false; tag.textContent = "Validation: " + fLabel(); } else if (/^Validation:/.test(tag.textContent || "")) tag.hidden = true; }
    try { currentPage = 1; buildModelTable(); } catch (_) {}
  }
  (function wrapList() {
    const o = window.visibleRows;
    if (typeof o === "function" && !o.__iv) {
      const f = function () { let rows = o.apply(this, arguments); if (IVF.sel.size && LST.data) rows = rows.filter((m) => IVF.sel.has(FCODE[stateOf(m).code])); return rows; };
      f.__iv = true; f.__ivBase = function () { try { return o.apply(window, []); } catch (_) { return null; } }; window.visibleRows = f;   // IVAL-V3.1
    }
    const r = window.resetFilterState;
    if (typeof r === "function" && !r.__iv) {
      const g = function () { const out = r.apply(this, arguments); if (IVF.sel.size) { IVF.sel = new Set(); const tag = document.getElementById("filterTag"); if (tag && /^Validation:/.test(tag.textContent || "")) tag.hidden = true; } return out; };
      g.__iv = true; window.resetFilterState = g;
    }
  })();
  function listTick() {
    if (window.PRISM_V4_NOVAL === true) return;
    const tbl = document.querySelector("#view-crosscheck .model-table");
    if (!tbl || tbl.offsetParent === null) return;
    ensureRunBtn();
    const g = groupNow() || "L", age = Date.now() - LST.at;
    if (!LST.busy && (!LST.data || LST.group !== g || age > 60000 || (LST.data.queued > 0 && age > 4000))) loadSummary(g);
    applyList();
  }

  // =========================================================================================================
  //  3. THE RUN BUTTON:  Pull BOM + Automation + Validation in one place, with the auto-run settings
  const RUN = { open: false, steps: (function () { try { const j = JSON.parse(localStorage.getItem("ivRunSteps") || "null"); if (j && typeof j === "object") return { bom: !!j.bom, auto: !!j.auto, val: !!j.val }; } catch (_) {} return { bom: true, auto: true, val: true }; })(), refresh: false, ival: null, auto: null, bf: null, canEdit: false, loaded: false };
  function selIds() {
    try { const k = stageNow() + "|" + currentTeam; return Array.from((window.PM && PM.sel && PM.sel[k]) || []); } catch (_) { return []; }
  }
  function ensureRunBtn() {
    const wrap = document.querySelector("#view-crosscheck .m-head-actions"); if (!wrap) return;
    let b = document.getElementById("ivRunBtn");
    if (!b) {
      b = document.createElement("button"); b.type = "button"; b.id = "ivRunBtn"; b.className = "btn-dark iv-run";
      b.setAttribute("aria-haspopup", "dialog");
      const up = document.getElementById("mUploadBtn"); wrap.insertBefore(b, up || null);
    }
    const n = selIds().length, html = "&#9654; Run" + (n ? " (" + n + ")" : "") + ' <span class="iv-caret">&#9662;</span>';
    if (b.__html !== html) { b.innerHTML = html; b.__html = html; }
    b.title = n ? "Run Pull BOM, Automation and Validation for the " + n + " selected model(s)" : "Run, and the auto-run settings. Tick models in the list first to run.";
    const sub = document.getElementById("ivRunSub"); if (sub) sub.textContent = n ? n + " model" + (n === 1 ? "" : "s") + " selected" : "No model selected. Tick models in the list.";
    const go = document.querySelector('.iv-pop [data-ivr="go"]'); if (go) go.disabled = !n || !(RUN.steps.bom || RUN.steps.auto || RUN.steps.val);
    document.querySelectorAll(".iv-pop [data-ivr=\"only\"]").forEach((x) => { x.disabled = !n; });
  }
  const IV_NAMES = [["bom", "Pull BOM", "Latest BOM from NPDM, every level"], ["auto", "Automation", "NPDM simulation compared with the BOM"], ["val", "Validation", "Full BOM against the NPDM rules, per menu"]];
  const ivName = (m) => (m >= 60 ? (m / 60) + (m === 60 ? " hour" : " hours") : m + " min");
  const wibTxt = (iso) => { if (!iso) return "-"; const d = new Date(iso); return isNaN(d) ? String(iso) : d.toLocaleString("en-GB", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }) + " WIB"; };
  const sw = (id, on, dis) => '<label class="switch"><input type="checkbox" id="' + id + '"' + (on ? " checked" : "") + (dis ? " disabled" : "") + '><span class="knob"></span></label>';
  function autoHtml() {
    const dis = !RUN.canEdit, a = RUN.auto && RUN.auto.ok ? RUN.auto : null, c = a ? a.cfg : null, iv = RUN.ival || { autoAfterBom: true, autoInSync: false };
    let o = '<div class="iv-lbl">Auto run</div>';
    if (!RUN.loaded) return o + '<div class="iv-meta">Loading\u2026</div>';
    if (dis) o += '<div class="iv-lock">Only an admin can change these settings.</div>';
    o += '<div class="iv-sw"><span class="iv-sw-t">Pull rules and validate after every Pull BOM<small>The BOM, the rules NPDM applies and the result are kept together.</small></span>' + sw("ivAutoBom", iv.autoAfterBom, dis) + "</div>";
    o += '<div class="iv-sw"><span class="iv-sw-t">Also validate the models that Sync / Auto sync refreshes<small>One extra NPDM call per refreshed model.</small></span>' + sw("ivAutoSync", iv.autoInSync, dis) + "</div>";
    if (RUN.bf) o += '<div class="iv-sw"><span class="iv-sw-t">Auto-run Automation for Audit models<small>Part of Auto sync, for the Audit list.</small></span>' + sw("ivAutoAudit", RUN.bf.autoAutomation !== false, dis) + "</div>";
    if (c) {
      const ck = (id, on, label) => '<label><input type="checkbox" id="' + id + '"' + (on ? " checked" : "") + (dis ? " disabled" : "") + "> " + label + "</label>";
      const opts = (a.intervals || []).map((m) => '<option value="' + m + '"' + (m === c.intervalMin ? " selected" : "") + ">" + ivName(m) + "</option>").join("");
      o += '<div class="iv-as"><div class="iv-as-r"><b>Auto sync</b>' + sw("ivAsOn", c.enabled, dis) + '<span>every</span><select id="ivAsIv" class="iv-sel"' + (dis ? " disabled" : "") + ">" + opts + "</select></div>" +
        '<div class="iv-as-r">' + ck("ivAsModels", c.jobs.models.on, "Refresh Models") + ck("ivAsAppr", c.jobs.approvals.on, "Refresh Approvals") + "</div>" +
        '<div class="iv-as-r">' + ck("ivAsAuto", c.jobs.automation.on, "Automation for outdated models") + ck("ivAsNew", c.jobs.automation.includeNew, "+ models without Automation") + "</div>" +
        "<small>Last run: " + esc(a.last ? wibTxt(a.last.finishedAt || a.last.startedAt) + " \u00B7 " + a.last.status : "never") + " \u00B7 Next: " + esc(c.enabled ? wibTxt(a.nextRunAt) + " (when someone has PRISM open)" : "off") + "</small></div>";
    }
    if (!dis) o += '<div class="iv-go"><button type="button" class="btn-dark m-sm" data-ivr="saveauto">Save auto-run settings</button></div>';
    return o;
  }
  function runPopHtml() {
    const n = selIds().length;
    return '<div class="iv-pop-h"><b>Run</b><span id="ivRunSub">' + (n ? n + " model" + (n === 1 ? "" : "s") + " selected" : "No model selected. Tick models in the list.") + '</span><button type="button" class="iv-x" data-ivr="close" aria-label="Close">&times;</button></div>' +
      '<div class="iv-pop-b"><div class="iv-lbl">Steps</div><div class="iv-steps">' + IV_NAMES.map((s) => '<label class="iv-step' + (RUN.steps[s[0]] ? " on" : "") + '"><input type="checkbox" data-ivs="' + s[0] + '"' + (RUN.steps[s[0]] ? " checked" : "") + "><b>" + s[1] + "</b><small>" + s[2] + "</small></label>").join("") + "</div>" +
      '<div class="iv-order">Per model, in this order: BOM \u2192 Automation \u2192 Validation. It runs on the server, so it keeps going when you close the page.</div>' +
      '<div class="iv-go"><button type="button" class="btn-dark" data-ivr="go">&#9654; Run selected steps</button></div>' +
      '<div class="iv-only">Only one step: <button type="button" class="btn-light m-sm" data-ivr="only" data-s="bom">Pull BOM</button><button type="button" class="btn-light m-sm" data-ivr="only" data-s="auto">Automation</button><button type="button" class="btn-light m-sm" data-ivr="only" data-s="val">Validation</button></div>' +
      '<label class="iv-opt"><input type="checkbox" id="ivSkip"' + (window.PM && PM.skipFresh === false ? "" : " checked") + "> Skip models whose Automation is up to date</label>" +
      '<label class="iv-opt"><input type="checkbox" id="ivRefresh"' + (RUN.refresh ? " checked" : "") + "> Validation: read the rules NPDM applies again (slower)</label></div>" +
      '<div class="iv-auto" id="ivAutoBox">' + autoHtml() + "</div>";
  }
  async function loadRunCfg() {
    try {
      const [a, b, c] = await Promise.all([call("GET", "/cfg").catch(() => null), oldApi("GET", "/api/autosync"), oldApi("GET", "/api/models/batch/cfg")]);
      RUN.ival = a && a.cfg ? a.cfg : null; RUN.canEdit = !!(a && a.canEdit);
      RUN.auto = b && b.ok ? JSON.parse(JSON.stringify(b)) : null;
      RUN.bf = c && c.ok ? c : null;
    } catch (_) { /* the settings are optional */ }
    RUN.loaded = true;
    const box = document.getElementById("ivAutoBox"); if (box) box.innerHTML = autoHtml();
  }
  function openRun(btn) {
    if (document.querySelector(".iv-pop")) { closePops(); return; }
    closePops();
    const pop = document.createElement("div"); pop.className = "iv-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Run");
    pop.innerHTML = runPopHtml(); document.body.appendChild(pop); placePop(pop, btn, 410);
    RUN.open = true; ensureRunBtn();
    loadRunCfg();
  }
  async function startRun(steps, only) {
    const ids = selIds();
    if (!ids.length) { toast("Tick models in the list first.", false); return; }
    if (!steps.bom && !steps.auto && !steps.val) { toast("Choose at least one step.", false); return; }
    const names = IV_NAMES.filter((s) => steps[s[0]]).map((s) => s[1]).join(" + ");
    if (ids.length > 30 && !confirm("Run " + names + " for " + ids.length + " models? They run on the server; you can close this page.")) return;
    closePops();
    const skip = document.getElementById("ivSkip") ? document.getElementById("ivSkip").checked : (window.PM ? PM.skipFresh !== false : true);
    if (window.PM) PM.skipFresh = skip;
    const sk = document.getElementById("mSkipFresh"); if (sk) sk.checked = skip;
    if (steps.bom && !steps.auto && !steps.val && window.PM && PM.pullSelected) return PM.pullSelected();     // exactly what the old Pull BOM button did
    if (steps.auto && !steps.bom && !steps.val && window.PM && PM.runSelected) return PM.runSelected();        // exactly what the old Run Automation button did
    const body = { model_ids: ids, stage: stageNow(), steps, skip_fresh: skip, refresh_rules: RUN.refresh };
    let j;
    try {
      body.bearer = await token();
      try { j = await call("POST", "/run", body); }
      catch (e) { if (e.needToken) { body.bearer = await token(); j = await call("POST", "/run", body); } else throw e; }
    } catch (e) { toast(e.message, false); return; }
    if (window.PM) {
      PM.jobId = j.job.id; try { localStorage.setItem("pmJobId", PM.jobId); } catch (_) {}
      if (PM.hidden) PM.hidden = PM.hidden.filter((x) => x !== PM.jobId);
    }
    LST.at = 0;
    toast("Run started (" + names + ") for " + ids.length + " model(s). They stay selected.", true);
    if (window.PM && PM.pollJob) PM.pollJob(true);
    const log = document.getElementById("mLog"); if (log && log.scrollIntoView) log.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  async function saveAuto() {
    const q = (id) => document.getElementById(id);
    try {
      if (q("ivAutoBom")) { const r = await call("PUT", "/cfg", { cfg: { autoAfterBom: q("ivAutoBom").checked, autoInSync: q("ivAutoSync").checked } }); RUN.ival = r.cfg; }
      if (q("ivAutoAudit")) { const r = await oldApi("PUT", "/api/models/batch/cfg", { autoAutomation: q("ivAutoAudit").checked }); if (!r || r.ok !== true) throw new Error((r && r.error) || "Could not save the Audit setting."); RUN.bf = r; }
      if (q("ivAsOn") && RUN.auto && RUN.auto.cfg) {
        const cfg = { enabled: q("ivAsOn").checked, intervalMin: Number(q("ivAsIv").value), jobs: { models: { on: q("ivAsModels").checked }, approvals: { on: q("ivAsAppr").checked }, automation: { on: q("ivAsAuto").checked, includeNew: q("ivAsNew").checked } } };
        const r = await oldApi("PUT", "/api/autosync", { cfg });
        if (!r || r.ok !== true) throw new Error((r && r.error) || "Could not save Auto sync.");
      }
      toast("Auto-run settings saved.", true);
      loadRunCfg();
    } catch (e) { toast(e.message, false); }
  }

  // =========================================================================================================
  //  4. Rule Gap tab (inside Tools > NPDM Validation Rule)
  const G = { group: "L", scope: "role", q: "", data: null, loading: false, err: "", shown: 100, job: null, pollT: 0 };
  function redraw() { try { const T = window.NpdmVal && window.NpdmVal._t; if (T && T.S && T.S.tab === "G") T.draw(); } catch (_) {} }
  async function loadGap() {
    if (G.loading) return;
    G.loading = true; G.err = ""; redraw();
    try { G.data = await call("GET", "/gap?group=" + G.group + "&scope=" + G.scope); } catch (e) { G.err = e.message; G.data = null; }
    G.loading = false; redraw();
  }
  async function pollStatus() {
    try {
      const s = await call("GET", "/status"); G.job = s.job;
      if (!running(s.job)) {
        stopPoll();
        if (s.job && s.job.status === "done") toast("Rules pulled from NPDM.", true);
        else if (s.job && (s.job.status === "stopped" || s.job.status === "error")) toast("Pull " + s.job.status + (s.job.message ? ": " + s.job.message : "."), false);
        G.data = null; await loadGap(); return;
      }
      redraw();
    } catch (_) { /* try again on the next tick */ }
  }
  function startPoll() { if (!G.pollT) G.pollT = setInterval(pollStatus, 1500); }
  function stopPoll() { if (G.pollT) clearInterval(G.pollT); G.pollT = 0; }
  async function pullMissing() {
    const miss = G.data ? Math.max(0, (G.data.totalModels || 0) - (G.data.pulledModels || 0)) : 0;
    if (!miss) { toast("Every model already has its rules pulled.", true); return; }
    if (!confirm("This asks NPDM which rules apply to " + num(miss) + " model(s), a few at a time. It does not pull BOMs: use Run in the Model List for that. You can stop at any moment. Start?")) return;
    try { const j = await call("POST", "/pull", { scope: "missing", bearer: await token() }); G.job = j.job; startPoll(); redraw(); }
    catch (e) { toast(e.message, false); }
  }
  const SCOPES = [["role", "Role P/N only"], ["fam", "+ P/N families of the menu"], ["all", "Whole BOM (slower)"]];
  function gapHtml() {
    if (!G.data && !G.loading && !G.err) setTimeout(loadGap, 0);
    const d = G.data, run = running(G.job);
    let o = '<div class="rule-list"><div class="panel-head"><h3>Rule Gap <span class="nv-sub">P/N of the full BOMs that no rule NPDM applies to the model mentions</span></h3></div>';
    o += '<div class="iv-meta">Information only. <b>Role P/N</b> are the P/N that PRISM selects for the menu (Rule &gt; Master &gt; Role): if no rule covers them, the rule or its model scope may be missing. Other P/N (screws, tapes, carton parts) usually have no rule and are not an NG.</div>';
    o += '<div class="iv-tools"><select id="ivgGroup" class="iv-sel">' + ["L", "B", "P"].map((g) => '<option value="' + g + '"' + (G.group === g ? " selected" : "") + ">" + GN[g] + "</option>").join("") + "</select>" +
      '<select id="ivgScope" class="iv-sel">' + SCOPES.map((s) => '<option value="' + s[0] + '"' + (G.scope === s[0] ? " selected" : "") + ">" + s[1] + "</option>").join("") + "</select>" +
      '<input id="ivgQ" class="iv-in" placeholder="Search part no or description" value="' + esc(G.q) + '">' +
      '<button type="button" class="btn-dark" data-iv="gpull"' + (run ? " disabled" : "") + ">\u21BB Pull rules for models not pulled yet" + (d ? " (" + num(Math.max(0, d.totalModels - d.pulledModels)) + ")" : "") + "</button>" +
      (run ? '<button type="button" class="btn-light" data-iv="gstop">\u25A0 Stop</button>' : "") +
      '<a class="btn-light" href="' + esc(API + "/gap.csv?group=" + G.group + "&scope=" + G.scope) + '" download style="text-decoration:none">Export CSV</a></div>';
    if (run) { const c = G.job.counts || {}, done = (c.ok || 0) + (c.fail || 0); o += '<div class="iv-note">Pulling rules from NPDM: ' + num(done) + " / " + num(c.total) + (c.fail ? " \u00B7 " + num(c.fail) + " failed" : "") + '<div class="iv-bar"><i style="width:' + (G.job.pct || 0) + '%"></i></div></div>'; }
    if (G.err) o += '<div class="iv-err">' + esc(G.err) + ' <button type="button" class="btn-light" data-iv="gretry">Try again</button></div>';
    if (!d) return o + (G.loading ? '<div class="nv-empty">Calculating from the stored BOMs\u2026 this can take a few seconds.</div>' : "") + "</div>";
    o += '<div class="iv-meta">Full BOM stored for <b>' + num(d.bomModels) + "</b> of <b>" + num(d.totalModels) + "</b> B2C models \u00B7 rules pulled for <b>" + num(d.pulledModels) + "</b> \u00B7 checked here: <b>" + num(d.readyModels) + "</b> (both).</div>";
    if (!d.readyModels) return o + '<div class="nv-empty">No model has both its full BOM and its rules yet. Use <b>Run</b> in the Model List (or the Validation tab of a model): it stores the full BOM and the rules NPDM applies.</div></div>';
    const q = G.q.trim().toLowerCase();
    const rows = (d.rows || []).filter((r) => !q || r.part_no.toLowerCase().indexOf(q) >= 0 || String(r.description || "").toLowerCase().indexOf(q) >= 0);
    const lab = { none: "No rule at all", elsewhere: "A rule exists, not for these models", partial: "Covered for some models only" };
    if (!rows.length) return o + '<div class="nv-empty">' + (q ? "No P/N matches." : "Every P/N in this view is covered by a rule.") + "</div></div>";
    o += '<div class="rule-scroll" style="overflow-x:auto"><table class="iv-tbl"><thead><tr><th>Part No</th><th>Description</th><th>Models</th><th>Role P/N in</th><th>Not covered</th><th>Status</th><th>Rule(s)</th><th>Example models</th></tr></thead><tbody>' +
      rows.slice(0, G.shown).map((r) => '<tr><td class="iv-mono">' + esc(r.part_no) + "</td><td>" + esc(r.description) + "</td><td>" + num(r.models) + "</td><td>" + (r.roleModels ? '<span class="iv-pill iv-p-elsewhere">' + num(r.roleModels) + "</span>" : '<span class="nv-dash">\u2013</span>') + "</td><td><b>" + num(r.uncovered) + '</b></td><td><span class="iv-pill iv-p-' + esc(r.status) + '">' + esc(lab[r.status] || r.status) + "</span></td><td>" +
        (r.rules && r.rules.length ? vnoList(r.rules) : '<span class="nv-dash">\u2013</span>') + "</td><td>" + esc((r.examples || []).join(", ")) + "</td></tr>").join("") + "</tbody></table></div>";
    o += '<div class="iv-meta">Showing ' + num(Math.min(G.shown, rows.length)) + " of " + num(rows.length) + " P/N." + (rows.length > G.shown ? ' <button type="button" class="nv-link" data-iv="gmore">Show 100 more</button>' : "") + "</div>";
    return o + "</div>";
  }

  // =========================================================================================================
  //  events
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (!t || !t.closest) return;
    const rb = t.closest("#ivRunBtn"); if (rb) { e.preventDefault(); openRun(rb); return; }
    const fb = t.closest("[data-ivf]"); if (fb) { e.preventDefault(); e.stopPropagation(); if (document.querySelector(".iv-fpop")) closePops(); else openFilter(fb); return; }
    const rr = t.closest("[data-ivr]");
    if (rr) {
      const act = rr.getAttribute("data-ivr");
      if (act === "close") closePops();
      else if (act === "go") startRun({ bom: RUN.steps.bom, auto: RUN.steps.auto, val: RUN.steps.val });
      else if (act === "only") { const k = rr.getAttribute("data-s"); startRun({ bom: k === "bom", auto: k === "auto", val: k === "val" }, true); }
      else if (act === "saveauto") saveAuto();
      else if (act === "fapply") { const set = new Set(); document.querySelectorAll(".iv-fpop [data-ivfc]").forEach((c) => { if (c.checked) set.add(c.getAttribute("data-ivfc")); }); closePops(); applyFilter(set); }
      else if (act === "fclear") { closePops(); applyFilter(new Set()); }
      return;
    }
    if (!t.closest(".iv-pop,.iv-fpop")) { if (document.querySelector(".iv-pop,.iv-fpop")) closePops(); }
    const a = t.closest("[data-iv]"); if (!a) return;
    const act = a.getAttribute("data-iv"), box = document.getElementById("mValBox");
    if (act === "pullbom") { if (box) pullBom(box); }
    else if (act === "refresh") { P.rev++; P.err = ""; }
    else if (act === "chip") { const k = a.getAttribute("data-k"); P.chip = P.chip === k ? "" : k; if (box) draw(box); }
    else if (act === "tog") { if (t.closest(".iv-no")) return; const id = a.getAttribute("data-rule"), r = P.data && (P.data.rules || []).filter((x) => x.obid === id)[0]; if (r) { P.open[id] = !(P.open[id] !== undefined ? P.open[id] : r.st !== "OK"); if (box) draw(box); } }
    else if (act === "extra") { P.extraOpen = !P.extraOpen; if (box) draw(box); }
    else if (act === "role") { P.roleOpen = !P.roleOpen; if (box) draw(box); }
    else if (act === "fam") { P.allPn = false; if (box) draw(box); }
    else if (act === "allpn") { P.allPn = true; if (box) draw(box); }
    else if (act === "gpull") pullMissing();
    else if (act === "gstop") { call("POST", "/pull/stop", {}).then((j) => { G.job = j.job; redraw(); }).catch((x) => toast(x.message, false)); }
    else if (act === "gmore") { G.shown += 100; redraw(); }
    else if (act === "gretry") { G.err = ""; G.data = null; loadGap(); }
  });
  document.addEventListener("change", (e) => {
    const t = e.target; if (!t) return;
    if (t.getAttribute && t.getAttribute("data-ivs")) {
      const k = t.getAttribute("data-ivs"); RUN.steps[k] = !!t.checked;
      try { localStorage.setItem("ivRunSteps", JSON.stringify(RUN.steps)); } catch (_) {}
      const lab = t.closest(".iv-step"); if (lab) lab.classList.toggle("on", !!t.checked);
      ensureRunBtn(); return;
    }
    if (t.id === "ivRefresh") { RUN.refresh = !!t.checked; return; }
    if (t.id === "ivSkip") { if (window.PM) PM.skipFresh = !!t.checked; const sk = document.getElementById("mSkipFresh"); if (sk) sk.checked = !!t.checked; return; }
    if (t.id === "ivgGroup") { G.group = t.value; G.data = null; G.shown = 100; loadGap(); }
    else if (t.id === "ivgScope") { G.scope = t.value; G.data = null; G.shown = 100; loadGap(); }
  });
  document.addEventListener("input", (e) => { if (e.target && e.target.id === "ivgQ") { G.q = e.target.value; G.shown = 100; redraw(); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.querySelector(".iv-pop,.iv-fpop")) closePops(); });
  // right-click a validation number = copy it (the Validation tab, Rule Gap, and the "No." column of NPDM Validation Rule)
  function vnoAt(target) {
    if (!target || !target.closest) return "";
    const el = target.closest("[data-vno]"); if (el) return el.getAttribute("data-vno") || "";
    const td = target.closest("td");
    if (td && td.cellIndex === 0 && /^\d{4,8}$/.test((td.textContent || "").trim())) {
      const tb = td.closest("table"), th = tb && tb.querySelector("thead th");
      if (th && /^no\.?$/i.test((th.textContent || "").trim())) return td.textContent.trim();
    }
    return "";
  }
  document.addEventListener("contextmenu", (e) => {
    const no = vnoAt(e.target); if (!no) return;
    e.preventDefault();
    copyText(no).then(() => toast("Copied " + no, true), () => toast("Could not copy. Select the number and press Ctrl+C.", false));
  });
  // PRISM redraws the model list through these: keep the dot / strip right after every redraw, and refresh after a pull
  (function wrapPM() {
    if (!window.PM) return;
    if (typeof PM.decorateList === "function" && !PM.decorateList.__iv) {
      const o = PM.decorateList, f = function () { const r = o.apply(this, arguments); try { applyList(); ensureRunBtn(); } catch (_) {} return r; }; f.__iv = true; PM.decorateList = f;
    }
    if (typeof PM.afterSelect === "function" && !PM.afterSelect.__iv) {
      const o = PM.afterSelect, f = function () { const r = o.apply(this, arguments); try { patchChip(); } catch (_) {} return r; }; f.__iv = true; PM.afterSelect = f;
    }
    if (typeof PM.afterPull === "function" && !PM.afterPull.__iv) {
      const o = PM.afterPull, f = async function () { const r = await o.apply(this, arguments); LST.at = 0; P.rev++; return r; }; f.__iv = true; PM.afterPull = f;
    }
  })();
  setInterval(() => { try { panelTick(); } catch (_) {} }, 700);
  setInterval(() => { try { listTick(); } catch (_) {} }, 900);
  setTimeout(() => { call("GET", "/status").then((s) => { G.job = s.job; if (running(s.job)) startPoll(); }).catch(() => {}); }, 2500);

  window.NpdmIval = { gapHtml, cbarHtml, catOf, stateOf, groupNow, detectGroup: groupNow, vnoAt, _t: { panelHtml, badgeOf, ruleHtml, rowHtml, rightCell, roleHtml, otherHtml, chipsHtml, runPopHtml, autoHtml, P, G, LST, RUN, IVF, applyList, patchChip, FCODE } };
})();
