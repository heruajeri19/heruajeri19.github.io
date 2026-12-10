// ============================================================================
//  detail-ui.js — NPRMS v14
//   1. Right panel "Part Number Information": model identity (KR site + GMES) with
//      copy buttons, and a scrollable W/O history table + "Last changes" tab.
//   2. Two copy buttons beside every ModelSuffix in the table
//      (KR-site model / GMES model) + a small legend.
//  Loaded AFTER app.js and workboard.js. Data: GET api/history/<model> (already used by the hover tip).
// ============================================================================
(function () {
  "use strict";
  window.__nprmsDetailV14 = true;   // tells workboard.js to skip its old "Plan & history" block

  var IC_KR = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
  var IC_G = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/></svg>';

  var css = [
    ".cp-wrap{display:inline-flex;gap:3px;margin-left:8px;vertical-align:middle}",
    ".cp-btn{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border-radius:6px;cursor:pointer;",
    "  background:transparent;border:1px solid transparent;opacity:.65;transition:all .12s}",
    ".cp-btn:hover{opacity:1;background:var(--accent-soft,#fbeef0)}",
    ".cp-kr{color:var(--accent,#a6192e)} .cp-g{color:#2563eb} .cp-g:hover{background:rgba(37,99,235,.12)}",
    ".cp-btn.done{opacity:1;color:#1a7f4b;background:rgba(26,127,75,.12)}",
    ".cp-legend{display:flex;align-items:center;gap:14px;font-size:11px;color:var(--muted,#8a919e);margin:-2px 0 8px}",
    ".cp-legend span{display:inline-flex;align-items:center;gap:4px}",
    ".cp-legend .k{color:var(--accent,#a6192e)} .cp-legend .g{color:#2563eb}",
    "#cpToast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:400;background:#1f2937;color:#fff;font-size:12px;",
    "  padding:8px 14px;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.25);opacity:0;pointer-events:none;transition:opacity .15s;max-width:70vw;white-space:pre-line}",
    "#cpToast.show{opacity:1}",
    /* identity block */
    ".dv-id{margin:0 0 10px;padding:8px 10px;border:1px solid var(--line,#e6e8ec);border-radius:10px;background:var(--bg,#f7f8fa)}",
    ".dv-line{display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:2px 0;font-size:12px}",
    ".dv-lab{flex:0 0 92px;font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted,#8a919e)}",
    ".dv-lab.kr{color:var(--accent,#a6192e)} .dv-lab.g{color:#2563eb}",
    ".dv-val{font-weight:700;font-size:13px;word-break:break-all}",
    ".dv-chip{font-size:11px;padding:1px 7px;border-radius:10px;background:rgba(37,99,235,.1);color:#2563eb;font-weight:600}",
    ".dv-note{font-size:11px;color:var(--muted,#8a919e)}",
    /* sections */
    ".dv-sec{margin-top:12px}",
    ".dv-tabs{display:flex;align-items:center;flex-wrap:wrap;gap:4px;border-bottom:1px solid var(--line,#e6e8ec);margin-bottom:8px}",
    ".dv-tabs button{border:none;background:none;cursor:pointer;font:inherit;font-size:12px;font-weight:600;white-space:nowrap;color:var(--muted,#8a919e);padding:6px 10px;border-bottom:2px solid transparent;margin-bottom:-1px}",
    ".dv-tabs button.on{color:var(--accent,#a6192e);border-bottom-color:var(--accent,#a6192e)}",
    ".dv-tabs button i{font-style:normal;font-size:10px;background:var(--accent-soft,#fbeef0);color:var(--accent,#a6192e);border-radius:9px;padding:0 6px;margin-left:4px}",
    ".dv-meta{margin-left:auto;white-space:nowrap;font-size:11px;color:var(--muted,#8a919e)}",
    ".dv-tool{display:flex;align-items:center;gap:6px;margin-bottom:6px;flex-wrap:wrap}",
    ".dv-q{flex:1 1 100%;min-width:0;font:inherit;font-size:12px;padding:5px 8px;border:1px solid var(--line,#e6e8ec);border-radius:7px;background:var(--card,#fff);color:var(--text,#2b2f36)}",
    ".dv-f{border:1px solid var(--line,#e6e8ec);background:var(--card,#fff);color:var(--text,#2b2f36);border-radius:14px;padding:3px 10px;font:inherit;font-size:11px;cursor:pointer}",
    ".dv-f.on{background:var(--accent,#a6192e);border-color:var(--accent,#a6192e);color:#fff}",
    ".dv-scroll{max-height:clamp(220px,40vh,440px);overflow:auto;border:1px solid var(--line,#e6e8ec);border-radius:8px}",
    ".dv-tbl{width:100%;border-collapse:separate;border-spacing:0;font-size:12px;min-width:400px}",
    ".dv-tbl th{position:sticky;top:0;z-index:1;background:var(--card,#fff);text-align:left;font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;",
    "  color:var(--muted,#8a919e);padding:7px 8px;border-bottom:1px solid var(--line,#e6e8ec);white-space:nowrap}",
    ".dv-tbl td{padding:6px 8px;border-bottom:1px solid var(--line-soft,#f1f2f4);vertical-align:top}",
    ".dv-tbl tr.dv-r{cursor:pointer} .dv-tbl tr.dv-r:hover td{background:var(--accent-soft,#fbeef0)}",
    ".dv-tbl .r{text-align:right;font-variant-numeric:tabular-nums} .dv-tbl .nw{white-space:nowrap}",
    ".dv-tbl tr.dim td{opacity:.55}",
    ".dv-wo{font-weight:700} .dv-sub{display:block;font-size:10.5px;color:var(--muted,#8a919e);margin-top:1px}",
    ".dv-d{display:inline-block;font-size:10px;font-weight:700;border-radius:8px;padding:0 5px;margin-left:5px;background:#fff3cd;color:#8a6100}",
    ".dv-chg td{background:var(--bg,#f7f8fa);font-size:11.5px}",
    ".dv-chg .ln{padding:1px 0}",
    ".dv-old{color:#d33a2c;text-decoration:line-through} .dv-new{color:#1a7f4b;font-weight:600}",
    ".dv-empty{padding:16px;text-align:center;color:var(--muted,#8a919e);font-size:12px}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\n/g, "&#10;"); }
  function $(sel, root) { return (root || document).querySelector(sel); }

  // ------------------------------------------------------------------ copy
  var toastEl = null, toastT = null;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.id = "cpToast"; document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove("show"); }, 1800);
  }
  function legacyCopy(text) {
    var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0"; document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand("copy"); } catch (e) { }
    ta.remove(); return ok;
  }
  function copyText(text, btn, label) {
    function done(ok) {
      if (ok) {
        toast("Copied " + label + ":\n" + text);
        if (btn) { btn.classList.add("done"); setTimeout(function () { btn.classList.remove("done"); }, 1200); }
      } else toast("Copy failed. Select the text manually.");
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(legacyCopy(text)); });
    else done(legacyCopy(text));
  }
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest(".cp-btn") : null;
    if (!b) return;
    e.stopPropagation(); e.preventDefault();
    copyText(b.getAttribute("data-cp") || "", b, b.classList.contains("cp-g") ? "GMES model" : "KR site model");
  }, true);

  function btn(kind, text, tip) {
    return '<button type="button" class="cp-btn ' + (kind === "g" ? "cp-g" : "cp-kr") + '" data-cp="' + esc(text) + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' + (kind === "g" ? IC_G : IC_KR) + "</button>";
  }
  // used by app.js in every table row
  window.nprmsCopyBtns = function (r) {
    var kr = r.modelSuffix, g = (r.gmes && r.gmes.length) ? r.gmes : [kr];
    return '<span class="cp-wrap">' +
      btn("k", kr, "Copy model (KR site): " + kr) +
      btn("g", g.join("\n"), "Copy model GMES" + (g.length > 1 ? " (" + g.length + " models)" : "") + ": " + g.join(", ")) + "</span>";
  };
  function legend() {
    if ($(".cp-legend")) return;
    var chips = $("#wbChips"); if (!chips) return;
    var l = document.createElement("div"); l.className = "cp-legend";
    l.innerHTML = '<span>Copy:</span><span class="k">' + IC_KR + ' <b>Model (KR site)</b></span><span class="g">' + IC_G + " <b>Model GMES</b></span>";
    chips.insertAdjacentElement("afterend", l);
  }

  // ------------------------------------------------------- right panel
  var tipTag = '<span class="src-tag src-db">DB NPDM</span>';
  function identity(d) {
    var g = (d.gmesSuffixes && d.gmesSuffixes.length) ? d.gmesSuffixes : [d.gmesSuffix || d.modelSuffix];
    var same = g.length === 1 && String(g[0]).toUpperCase() === String(d.modelSuffix).toUpperCase();
    var gv;
    if (same) gv = '<b class="dv-val">' + esc(g[0]) + '</b><span class="dv-note">same as KR site model</span>';
    else {
      gv = g.slice(0, 6).map(function (x) { return '<span class="dv-chip">' + esc(x) + "</span>"; }).join("");
      if (g.length > 6) gv += '<span class="dv-note">+' + (g.length - 6) + " more</span>";
    }
    return '<div class="dv-id">' +
      '<div class="dv-line"><span class="dv-lab kr">Model KR site</span><b class="dv-val">' + esc(d.modelSuffix) + "</b>" + tipTag +
      btn("k", d.modelSuffix, "Copy model (KR site): " + d.modelSuffix) + "</div>" +
      '<div class="dv-line"><span class="dv-lab g">Model GMES' + (g.length > 1 ? " (" + g.length + ")" : "") + "</span>" + gv +
      btn("g", g.join("\n"), "Copy model GMES: " + g.join(", ")) + "</div>" +
      (d.resolvedVia === "reference" ? '<div class="dv-line"><span class="dv-lab"></span><span class="dv-note">KR site model is taken from the NPDM reference model.</span></div>' : "") +
      "</div>";
  }

  function woRow(w, multi) {
    var tag = (w.source === "GMES1" ? "GMES 1.0" : "GMES 2.0") + (w.site ? " " + w.site : "");
    var n = (w.changes || []).length;
    var h = '<tr class="dv-r' + (w.current ? "" : " dim") + '" data-k="' + esc((w.wo || "") + "|" + (w.model || "") + "|" + (w.source || "")) + '">' +
      '<td><span class="dv-wo">' + esc(w.wo || "(no W/O)") + "</span>" + (n ? '<span class="dv-d" title="' + n + ' change(s) - click to see">&Delta;' + n + "</span>" : "") +
      '<span class="dv-sub">' + esc(tag) + (multi && w.model ? " &middot; " + esc(w.model) : "") + (w.current ? "" : " &middot; not in latest sync") + "</span></td>" +
      '<td class="nw">' + esc(w.start || "-") + (w.end && w.end !== w.start ? '<span class="dv-sub">&rarr; ' + esc(w.end) + "</span>" : "") + '</td><td class="r">' + esc(w.qty || "-") + "</td><td>" + esc(w.line || "-") +
      '</td><td class="nw">' + esc((w.addedText || "-").slice(5, 16)) + (w.initial ? '<span class="dv-sub">initial load</span>' : "") + "</td></tr>";
    if (n) {
      h += '<tr class="dv-chg" hidden><td colspan="5">' + w.changes.map(changeLn).join("") + "</td></tr>";
    }
    return h;
  }
  function changeLn(c) {
    if (c.kind === "added") return '<div class="ln"><span class="dv-note">' + esc(c.atText) + "</span> " + (c.wo ? "W/O added" : "Model added") + "</div>";
    return '<div class="ln"><span class="dv-note">' + esc(c.atText) + "</span> " + esc(c.field) + ': <span class="dv-old">' + esc(c.oldValue == null || c.oldValue === "" ? "(empty)" : c.oldValue) +
      '</span> &rarr; <span class="dv-new">' + esc(c.newValue == null || c.newValue === "" ? "(empty)" : c.newValue) + "</span></div>";
  }

  function build(d) {
    var box = $("#partContent"); if (!box || !d || d.notFound) return;
    var head = $(".part-model", box); if (!head) return;
    var old = $(".dv-sec", box); if (old) old.remove();
    head.outerHTML = identity(d);
    var sec = document.createElement("div"); sec.className = "dv-sec";
    sec.innerHTML = '<div class="dv-tabs"><button type="button" class="on" data-t="wo">W/O history <i>&hellip;</i></button><button type="button" data-t="chg">Last changes <i>&hellip;</i></button><span class="dv-meta"></span></div><div class="dv-body"><div class="dv-empty">Loading&hellip;</div></div>';
    box.appendChild(sec);
    var enc = encodeURIComponent(d.modelSuffix);
    var multi = (d.gmesSuffixes || []).length > 1;
    fetch("api/history/" + enc).then(function (r) { return r.json(); }).then(function (h) {
      if (!sec.parentNode) return;
      var body = $(".dv-body", sec), tabs = sec.querySelectorAll(".dv-tabs button"), meta = $(".dv-meta", sec);
      if (!h || !h.ok || !h.known) { tabs[0].querySelector("i").textContent = "0"; tabs[1].querySelector("i").textContent = "0"; body.innerHTML = '<div class="dv-empty">No W/O data yet for this model. It appears after the next Data Sync.</div>'; return; }
      var all = h.workOrders || [], cur = all.filter(function (w) { return w.current; });
      var chg = h.changes || [];
      tabs[0].querySelector("i").textContent = cur.length; tabs[1].querySelector("i").textContent = h.changeCount != null ? h.changeCount : chg.length;
      meta.textContent = "First added " + (h.addedText || "-") + (h.initial ? " (initial load)" : "");
      var tab = "wo", flt = "cur", qs = "";
      function draw() {
        if (tab === "wo") {
          var list = (flt === "cur" ? cur : all).filter(function (w) {
            if (!qs) return true; var t = (w.wo + " " + (w.line || "") + " " + (w.model || "") + " " + (w.start || "") + " " + (w.customer || "")).toLowerCase(); return t.indexOf(qs) >= 0;
          });
          body.innerHTML = '<div class="dv-tool"><input class="dv-q" placeholder="Search W/O, line, date..." value="' + esc(qs) + '">' +
            '<button type="button" class="dv-f' + (flt === "cur" ? " on" : "") + '" data-f="cur">Active ' + cur.length + '</button><button type="button" class="dv-f' + (flt === "all" ? " on" : "") + '" data-f="all">All ' + all.length + "</button></div>" +
            '<div class="dv-scroll"><table class="dv-tbl"><thead><tr><th>W/O</th><th>Start / End</th><th class="r">Qty</th><th>Line</th><th>Added</th></tr></thead><tbody>' +
            (list.length ? list.map(function (w) { return woRow(w, multi); }).join("") : '<tr><td colspan="5" class="dv-empty">No W/O matches.</td></tr>') + "</tbody></table></div>";
          var q = $(".dv-q", body); if (q && qs) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
        } else {
          body.innerHTML = '<div class="dv-scroll"><table class="dv-tbl"><thead><tr><th>Time (WIB)</th><th>W/O</th><th>Change</th></tr></thead><tbody>' +
            (chg.length ? chg.map(function (c) {
              return '<tr><td class="nw">' + esc(c.atText) + '</td><td class="dv-wo">' + esc(c.wo || "-") + "</td><td>" + (c.kind === "added" ? (c.wo ? "W/O added" : "Model added") :
                esc(c.field) + ': <span class="dv-old">' + esc(c.oldValue == null || c.oldValue === "" ? "(empty)" : c.oldValue) + '</span> &rarr; <span class="dv-new">' + esc(c.newValue == null || c.newValue === "" ? "(empty)" : c.newValue) + "</span>") + "</td></tr>";
            }).join("") : '<tr><td colspan="3" class="dv-empty">No changes since the first load.</td></tr>') + "</tbody></table></div>" +
            (h.changeCount > chg.length ? '<div class="dv-note" style="margin-top:4px">Showing the latest ' + chg.length + " of " + h.changeCount + " changes. Full log is in the Excel export (sheet Change Log).</div>" : "");
        }
      }
      tabs.forEach(function (b) { b.addEventListener("click", function () { tab = b.getAttribute("data-t"); tabs.forEach(function (x) { x.classList.toggle("on", x === b); }); draw(); }); });
      body.addEventListener("click", function (e) {
        var f = e.target.closest && e.target.closest(".dv-f"); if (f) { flt = f.getAttribute("data-f"); draw(); return; }
        var tr = e.target.closest && e.target.closest("tr.dv-r"); if (tr) { var n = tr.nextElementSibling; if (n && n.classList.contains("dv-chg")) n.hidden = !n.hidden; }
      });
      body.addEventListener("input", function (e) { if (e.target.classList && e.target.classList.contains("dv-q")) { qs = e.target.value.trim().toLowerCase(); draw(); } });
      draw();
    }).catch(function () { var b = $(".dv-body", sec); if (b) b.innerHTML = '<div class="dv-empty">History unavailable.</div>'; });
  }

  document.addEventListener("prms:model-loaded", function (e) { try { build(e.detail); } catch (err) { if (window.console) console.error("[detail-ui]", err); } });
  document.addEventListener("prms:page-changed", function () { setTimeout(legend, 50); });
  function init() { legend(); var n = 0, t = setInterval(function () { legend(); if ($(".cp-legend") || ++n > 40) clearInterval(t); }, 250); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(init, 0); }); else setTimeout(init, 0);
})();

