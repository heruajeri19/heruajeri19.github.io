// ============================================================================
//  history-tip.js — NPRMS v10: hover tooltip "history changes" for Model and W/O.
//  Loaded AFTER app.js. It does not touch app.js: it listens (event delegation)
//  for the cells that app.js marks with data-hist="model" / data-hist="wo".
//   - Hover a Model cell : when it was added + latest changes of its W/Os.
//   - Hover a W/O cell   : every W/O of that model (source, site, added date)
//                          with the changes of each one.
//  Data comes from GET api/history/<suffix> (cached 60 s per model).
// ============================================================================
(function () {
  "use strict";
  var css = [
    ".hist-dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--accent,#a50034);margin-left:6px;vertical-align:middle}",
    ".hist-cell{cursor:help}",
    ".wo-more{display:inline-block;font-size:10px;padding:0 6px;border-radius:8px;background:var(--accent-soft,#f4e3e8);color:var(--accent,#a50034);font-weight:600;margin-left:4px}",
    ".wo-none{color:var(--muted,#9aa1ac)}",
    "#histTip{position:fixed;z-index:300;display:none;pointer-events:none;max-width:440px;min-width:240px;max-height:60vh;overflow:hidden;",
    "  background:var(--card,#fff);color:var(--text,#1f2937);border:1px solid var(--line,#e3e6ea);border-radius:10px;",
    "  box-shadow:0 12px 34px rgba(20,30,50,.18);padding:10px 12px;font-size:12px;line-height:1.45}",
    "#histTip.show{display:block}",
    "#histTip .ht-h{font-weight:700;font-size:12px;margin-bottom:2px}",
    "#histTip .ht-sub{color:var(--muted,#6b7280);margin-bottom:6px}",
    "#histTip .ht-sec{font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted,#6b7280);margin:8px 0 3px}",
    "#histTip .ht-row{padding:3px 0;border-top:1px solid var(--line,#eceff2)}",
    "#histTip .ht-row:first-of-type{border-top:none}",
    "#histTip .ht-t{color:var(--muted,#6b7280);font-variant-numeric:tabular-nums}",
    "#histTip .ht-wo{font-weight:700}",
    "#histTip .ht-tag{display:inline-block;font-size:10px;padding:0 6px;border-radius:8px;background:var(--accent-soft,#f4e3e8);color:var(--accent,#a50034);margin-left:4px}",
    "#histTip .ht-old{color:#d33a2c;text-decoration:line-through}",
    "#histTip .ht-new{color:#1a7f4b;font-weight:600}",
    "#histTip .ht-none{color:var(--muted,#6b7280);font-style:italic}",
    "#histTip .ht-chg{margin:1px 0 0 10px}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  var tip = document.createElement("div"); tip.id = "histTip"; document.body.appendChild(tip);
  var cache = {};            // suffix -> { at, data }
  var timer = null, curCell = null, seq = 0;

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function val(v) { return v == null || v === "" ? "(empty)" : esc(v); }

  function changeLine(c, withWo) {
    var who = withWo ? '<span class="ht-wo">' + esc(c.wo || c.model) + "</span> " : "";
    if (c.kind === "added") {
      return '<div class="ht-chg"><span class="ht-t">' + esc(c.atText) + "</span> " + who + (c.wo ? "W/O added" : "model added") + "</div>";
    }
    return '<div class="ht-chg"><span class="ht-t">' + esc(c.atText) + "</span> " + who + esc(c.field) + ": " +
      '<span class="ht-old">' + val(c.oldValue) + '</span> &rarr; <span class="ht-new">' + val(c.newValue) + "</span></div>";
  }

  // v14: GMES model(s) behind the displayed (KR site) model, with their own W/O numbers
  function gmesBlock(d) {
    var g = d.gmes || []; if (!g.length) return "";
    var by = {};
    (d.workOrders || []).forEach(function (w) {
      var k = w.model || ""; var o = by[k] || (by[k] = { n: 0, cur: 0, min: null, max: null, qty: 0, added: null });
      o.n++; if (w.current) o.cur++; if (w.start && (!o.min || w.start < o.min)) o.min = w.start; if (w.start && (!o.max || w.start > o.max)) o.max = w.start;
      o.qty += Number(w.qty) || 0; if (w.addedText && (!o.added || w.addedText < o.added)) o.added = w.addedText;
    });
    var same = g.length === 1 && String(g[0]).toUpperCase() === String(suffixOf(d)).toUpperCase();
    var h = '<div class="ht-sec">GMES model' + (g.length > 1 ? "s (" + g.length + ")" : "") + (same ? " &middot; same as KR site" : "") + "</div>";
    g.slice(0, 6).forEach(function (m) {
      var o = by[m];
      h += '<div class="ht-row"><span class="ht-wo">' + esc(m) + "</span>" +
        (o ? ' <span class="ht-tag">' + o.cur + " active W/O</span><br><span class=\"ht-t\">Start " + esc(o.min || "-") + (o.max && o.max !== o.min ? " &rarr; " + esc(o.max) : "") + " &middot; Qty " + o.qty + (o.added ? " &middot; Added " + esc(o.added) + " WIB" : "") + "</span>"
           : ' <span class="ht-tag">no W/O</span>') + "</div>";
    });
    if (g.length > 6) h += '<div class="ht-none">+' + (g.length - 6) + " more GMES models</div>";
    return h;
  }
  function suffixOf(d) { return d && d.modelSuffix || ""; }
  function renderModel(suffix, d) {
    var h = '<div class="ht-h">' + esc(suffix) + "</div>";
    h += gmesBlock(d);
    if (!d.known) return h + '<div class="ht-none">No W/O history yet. It appears after the next Data Sync.</div>';
    h += '<div class="ht-sub">Added: <b>' + esc(d.addedText) + " WIB</b>" + (d.initial ? ' <span class="ht-tag">initial load</span>' : "") + "</div>";
    var ch = d.changes || [];
    if (!ch.length) return h + '<div class="ht-none">No changes since it was added.</div>';
    h += '<div class="ht-sec">Changes (latest ' + Math.min(ch.length, 10) + (d.changeCount > 10 ? " of " + d.changeCount : "") + ")</div>";
    ch.slice(0, 10).forEach(function (c) { h += changeLine(c, true); });
    return h;
  }

  function renderWo(suffix, d) {
    var h = '<div class="ht-h">Work orders &middot; ' + esc(suffix) + "</div>";
    var list = (d.workOrders || []).filter(function (w) { return w.wo; });
    if (!list.length) return h + '<div class="ht-none">No W/O data for this model yet.</div>';
    var cur = list.filter(function (w) { return w.current; });
    var show = (cur.length ? cur : list).slice(0, 12);
    h += '<div class="ht-sub">' + (cur.length ? cur.length : list.length) + " W/O" + (cur.length && cur.length !== list.length ? " in the latest sync (" + list.length + " known)" : "") + "</div>";
    show.forEach(function (w) {
      h += '<div class="ht-row"><span class="ht-wo">' + esc(w.wo) + "</span> " +
        '<span class="ht-tag">' + esc(w.source === "GMES1" ? "GMES 1.0" : "GMES 2.0") + (w.site ? " " + esc(w.site) : "") + "</span>" +
        (w.initial ? ' <span class="ht-tag">initial load</span>' : "") + "<br>" +
        '<span class="ht-t">Added ' + esc(w.addedText) + " WIB" +
        (w.start ? " &middot; Start " + esc(w.start) : "") + (w.qty ? " &middot; Qty " + esc(w.qty) : "") + "</span>";
      (w.changes || []).slice(0, 4).forEach(function (c) { h += changeLine(c, false); });
      h += "</div>";
    });
    var more = (cur.length ? cur : list).length - show.length;
    if (more > 0) h += '<div class="ht-none" style="margin-top:4px">+' + more + " more W/O</div>";
    return h;
  }

  function place(cell) {
    var r = cell.getBoundingClientRect();
    tip.style.left = "0px"; tip.style.top = "0px";
    var w = tip.offsetWidth, hgt = tip.offsetHeight;
    var left = Math.min(Math.max(8, r.left), window.innerWidth - w - 10);
    var top = r.bottom + 6;
    if (top + hgt > window.innerHeight - 8) top = Math.max(8, r.top - hgt - 6);
    tip.style.left = left + "px"; tip.style.top = top + "px";
  }

  function hide() { clearTimeout(timer); tip.classList.remove("show"); curCell = null; seq++; }

  function load(suffix) {
    var c = cache[suffix];
    if (c && Date.now() - c.at < 60000) return Promise.resolve(c.data);
    return fetch("api/history/" + encodeURIComponent(suffix)).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.ok) cache[suffix] = { at: Date.now(), data: d };
      return d;
    });
  }

  function show(cell) {
    var tr = cell.parentElement, enc = tr && tr.getAttribute("data-suffix");
    if (!enc) return;
    var suffix; try { suffix = decodeURIComponent(enc); } catch (e) { suffix = enc; }
    var mode = cell.getAttribute("data-hist");
    var my = ++seq;
    tip.innerHTML = '<div class="ht-none">Loading history...</div>';
    tip.classList.add("show"); place(cell);
    load(suffix).then(function (d) {
      if (my !== seq || curCell !== cell) return;
      tip.innerHTML = (!d || !d.ok) ? '<div class="ht-none">History is not available (' + esc(d && d.error || "error") + ").</div>"
        : (mode === "wo" ? renderWo(suffix, d) : renderModel(suffix, d));
      place(cell);
    }).catch(function () {
      if (my !== seq) return;
      tip.innerHTML = '<div class="ht-none">History could not be loaded.</div>'; place(cell);
    });
  }

  document.addEventListener("mouseover", function (e) {
    var cell = e.target && e.target.closest ? e.target.closest("td[data-hist]") : null;
    if (!cell || cell === curCell) return;
    curCell = cell; clearTimeout(timer);
    timer = setTimeout(function () { show(cell); }, 250);
  });
  document.addEventListener("mouseout", function (e) {
    var cell = e.target && e.target.closest ? e.target.closest("td[data-hist]") : null;
    if (!cell) return;
    if (e.relatedTarget && cell.contains(e.relatedTarget)) return;
    hide();
  });
  document.addEventListener("click", hide, true);
  window.addEventListener("scroll", hide, true);
  window.addEventListener("resize", hide);
})();

