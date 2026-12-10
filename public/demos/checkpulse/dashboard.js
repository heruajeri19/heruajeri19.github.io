// dashboard.js - [BCPRC r7.4] Dashboard (salinan versi sebelumnya = dashboard.js.bak-r74).
//  - Filter atas: Development Year, BOM Type (MP / Dev), Model (All Pages + 4 scope).
//  - 4 kartu periode + Expand (pop-up). Klik kartu Last/This/Next Week = ganti minggu tabel Team & PIC.
//  - Team / PIC Progress (Sen-Jum + Total + Now), search & filter di header kolom.
//  - Pop-up floating (geser / resize / dobel-klik maximize), rows per page s.d. 1000.
//  - r7.4: status Delay, nama PIC delay merah, BOM Assign + Compose Time (+ filter), riwayat Due Date (hover),
//          comment per Role+Team (+ gambar) dengan kolom Comment di sebelah role, Bulk Comment + Undo,
//          Save filter ikut menyimpan filter dashboard utama.
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var nf = function (n) { return Number(n || 0).toLocaleString("en-US"); };
  var pc = function (n, t) { return t ? Math.round((n * 100) / t) : 0; };
  var LS = "bcprc.r7.f";
  var SCOPES = [["all", "All Pages"], ["B2B_HQ", "B2B HQ"], ["B2C_HQ", "B2C HQ"], ["B2B_RC", "B2B RC"], ["B2C_RC", "B2C RC"]];
  var WKKEY = { "-1": "last", "0": "this", "1": "next" };
  var S = { page: "mp", scope: "all", myear: "all", wk: 0, tp: 3, ta: 0, teamQ: "", picQ: "", picDept: "", picKey: "", data: null, loaded: false, seq: 0 };
  try {
    var j = JSON.parse(localStorage.getItem(LS) || "null");
    if (j) { if (j.page === "development") S.page = "development"; if (SCOPES.some(function (s) { return s[0] === j.scope; })) S.scope = j.scope; if (/^\d{2}Y$/.test(j.myear || "")) S.myear = j.myear; if (+j.tp > 0) S.tp = +j.tp; if (+j.ta >= 0 && j.ta != null) S.ta = +j.ta; }
  } catch (e) { /* abaikan */ }
  function save() { try { localStorage.setItem(LS, JSON.stringify({ page: S.page, scope: S.scope, myear: S.myear, tp: S.tp, ta: S.ta })); } catch (e) { /* abaikan */ } }

  function api(path, opt) {
    opt = opt || {};
    var init = { method: opt.method || "GET", credentials: "same-origin", headers: { "X-RCX": "1" } };
    if (opt.body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(opt.body); }
    return fetch("api/rcx7/" + path, init).then(function (r) { return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; }); }).catch(function (e) { return { ok: false, error: e.message }; });
  }
  var toastT;
  function toast(msg, bad) {
    var t = $("#r7Toast"); if (!t) { t = document.createElement("div"); t.id = "r7Toast"; document.body.appendChild(t); }
    t.className = "r7-toast show" + (bad ? " bad" : ""); t.textContent = msg;
    clearTimeout(toastT); toastT = setTimeout(function () { t.className = "r7-toast"; }, bad ? 6000 : 3000);
  }

  /* ------------------------------------------------------------------ ikon */
  function ico(p, sw) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2) + '" stroke-linecap="round" stroke-linejoin="round">' + p + "</svg>"; }
  var IC = {
    clock: ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    cal: ico('<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><path d="M8 14h2M12 14h2M16 14h.01M8 17.5h2M12 17.5h2"/>'),
    target: ico('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>'),
    expand: ico('<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>'),
    team: ico('<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3.5 19c.5-3.2 2.7-5 5.5-5s5 1.8 5.5 5M15.5 14.4c2.6-.2 4.5 1.2 5 4.1"/>'),
    user: ico('<circle cx="12" cy="8" r="4"/><path d="M4.5 20c.7-4 3.5-6 7.5-6s6.8 2 7.5 6"/>'),
    bars: ico('<path d="M5 20V11M12 20V5M19 20v-6"/>', 2.6),
    doc: ico('<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>'),
    dl: ico('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>'),
    search: ico('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
    filter: ico('<path d="M4 5h16l-6 7.5V19l-4 1.5v-8z"/>'),
    mark: ico('<path d="M6 3h12v18l-6-4.5L6 21z"/>'),
    close: ico('<path d="M6 6l12 12M18 6L6 18"/>', 2.2),
    cmt: ico('<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'),
    img: ico('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/>'),
    hist: ico('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>'),
  };

  /* ------------------------------------------------------------------ kartu */
  var CARD = {
    last: { title: "Last Week & Older", sub: "Target Total", icon: IC.clock, cls: "k-last", wk: -1 },
    this: { title: "This Week", sub: "Target Total", icon: IC.cal, cls: "k-this", wk: 0 },
    next: { title: "Next Week", sub: "Target Total", icon: IC.cal, cls: "k-next", wk: 1 },
    total: { title: "Target Total", sub: "All Periods", icon: IC.target, cls: "k-total", wk: null },
  };
  function cardHtml(k, c, wk) {
    var m = CARD[k], tot = c.total, comp = c.complete, lines = [], redN = 0, grayN = 0, per;
    if (k === "last") {
      redN = c.delayed; grayN = c.working;
      lines.push(["ok", "Complete", comp], ["gray", "Remains", c.working], ["bad", "Delayed", c.delayed]);   /* R75-1 */
      per = "Up to last week (≤ " + esc(wk.last) + ")";
    } else if (k === "total") {
      redN = c.delayed; grayN = c.working;
      lines.push(["ok", "Complete", comp], ["gray", "Remains", c.working], ["bad", "Delayed", c.delayed]);
      per = "All Time";
    } else {
      if (k === "this") { redN = c.delayed; grayN = c.working; lines.push(["ok", "Complete", comp], ["gray", "Remains", c.working], ["bad", "Delayed", c.delayed]); }   /* R75-2 */
      else { grayN = c.working + c.delayed; lines.push(["ok", "Complete", comp], ["gray", "Remains", grayN]); }
      per = k === "this" ? "This week (" + esc(wk.this) + ")" : "Next week (" + esc(wk.next) + ")";
    }
    var cp = pc(comp, tot), rp = pc(redN, tot), sel = m.wk !== null;
    var on = sel && m.wk === S.wk;
    return '<div class="r7-card ' + m.cls + (sel ? " sel" : "") + (on ? " on" : "") + '"' + (sel ? ' data-week="' + m.wk + '" title="Show Team & PIC progress for ' + (m.wk < 0 ? "last week" : m.wk > 0 ? "next week" : "this week") + '" tabindex="0" role="button"' : "") + ">" +
      (on ? '<span class="r7-onb">Showing in tables</span>' : "") +
      '<div class="r7-ch"><span class="r7-ic">' + m.icon + '</span><div class="r7-ct"><b>' + m.title + "</b><small>" + m.sub + "</small><strong>" + nf(tot) + "</strong></div>" +
      '<button type="button" class="r7-ex" data-card="' + k + '" title="Expand: ' + m.title + '" aria-label="Expand ' + m.title + '">' + IC.expand + "</button></div>" +
      '<div class="r7-cb"><div class="r7-ring" style="--g:' + cp + ";--r:" + rp + '"><div><b>' + cp + "%</b><span>Completed</span></div></div>" +
      '<ul class="r7-ln">' + lines.map(function (l) { return '<li><i class="' + l[0] + '"></i><span>' + l[1] + "</span><b>" + nf(l[2]) + "</b><em>(" + pc(l[2], tot) + "%)</em></li>"; }).join("") + "</ul></div>" +
      '<div class="r7-pb"><i class="ok" style="width:' + (tot ? (comp * 100) / tot : 0) + '%"></i><i class="gray" style="width:' + (tot ? (grayN * 100) / tot : 0) + '%"></i><i class="bad" style="width:' + (tot && k !== "next" /* R75-3 */ ? (redN * 100) / tot : 0) + '%"></i></div>' +
      '<div class="r7-per"><span class="r7-pi">' + (k === "total" ? IC.target : IC.cal) + "</span><div><small>Period</small><b>" + per + "</b></div></div></div>";
  }

  /* ------------------------------------------------------------------ tabel Team / PIC */
  function cellHtml(c) {
    if (c.state === "nodata") return '<td class="c-nd">—</td>';
    return '<td class="c-' + c.state + '"><b>' + nf(c.remain) + "</b> / " + c.pct + "%</td>";
  }
  function colgroup() { return '<colgroup><col class="w-n"/><col class="w-nm"/><col class="w-d"/><col class="w-d"/><col class="w-d"/><col class="w-d"/><col class="w-d"/><col class="w-t"/><col class="w-now"/><col class="w-ex"/></colgroup>'; }
  function fltActive(kind) { return kind === "team" ? !!S.teamQ : !!(S.picQ || S.picDept || S.picKey); }
  function headRow(d, nameLabel, kind) {
    return '<tr><th class="n">#</th><th class="nm"><button type="button" class="r7-hf' + (fltActive(kind) ? " on" : "") + '" data-flt="' + kind + '" title="Search / filter">' +
      "<span>" + nameLabel + "</span>" + IC.search + "</button></th>" +
      d.week.days.map(function (x) { return '<th class="dy' + (x.today ? " td" : "") + '"><b>' + x.dow + "</b><small>" + x.md + "</small></th>"; }).join("") +
      '<th class="tt"><b>Total</b><small>BOM</small></th><th class="tt"><b>Now</b><small>today</small></th><th class="ex">Expand</th></tr>';
  }
  function nowCell(n) { return '<td class="c-now"><b>' + nf(n.remain) + "</b> / " + n.pct + "%</td>"; }
  var byTotal = function (a, b) { return b.total - a.total || String(a.label).localeCompare(String(b.label)); };
  var has = function (s, q) { return String(s || "").toLowerCase().indexOf(q) >= 0; };
  /* tsel: pilihan team yang ditampilkan (disimpan per browser) */
  var HK = "bcprc.r7.hideTeams";
  var HID = (function () { try { return new Set(JSON.parse(localStorage.getItem(HK) || "[]")); } catch (e) { return new Set(); } })();
  function saveHid() { try { localStorage.setItem(HK, JSON.stringify(Array.from(HID))); } catch (e) { /* abaikan */ } }
  function tselLabel(d) { var n = d.departments.length, h = d.departments.filter(function (t) { return HID.has(t.key); }).length; return h ? "Teams " + (n - h) + "/" + n : "Teams: all"; }
  function tselBtn(d) { return '<button type="button" class="r7-lk r7-tsel' + (HID.size ? " on" : "") + '" data-tsel="1" title="Choose which teams are shown in Team / PIC Progress">' + IC.team + " <span>" + esc(tselLabel(d)) + "</span></button>"; }
  function teamRows(d) {
    var q = S.teamQ.toLowerCase();
    var list = d.teams.filter(function (t) { return !HID.has(t.key) && (!q || has(t.label, q) || has(t.key, q)); }).sort(byTotal);
    return list.map(function (t, i) {
      return '<tr><td class="n">' + (i + 1) + '</td><td class="nm wr" title="' + esc(t.key) + '"><span>' + esc(t.label) + "</span></td>" + t.cells.map(cellHtml).join("") +
        '<td class="c-tot">' + nf(t.total) + "</td>" + nowCell(t.now) +
        '<td class="ex"><button type="button" class="r7-ex sm" data-ex="dept" data-k="' + esc(t.key) + '" data-n="' + esc(t.label) + '" title="Expand ' + esc(t.label) + '">' + IC.expand + "</button></td></tr>";
    }).join("") || '<tr><td colspan="10" class="empty">' + (q ? "No team matches “" + esc(S.teamQ) + "”." : "No team has BOM due in this week for this filter.") + "</td></tr>";
  }
  function picFiltered(d) {
    var q = S.picQ.toLowerCase();
    return d.pics.filter(function (p) {
      return !HID.has(p.dept) && (!S.picDept || p.dept === S.picDept) && (!S.picKey || p.key === S.picKey) && (!q || has(p.key, q) || has(p.fullName, q) || has(p.deptLabel, q) || has(p.dept, q));
    }).sort(byTotal);
  }
  function picRows(d) {
    return picFiltered(d).map(function (p, i) {
      return '<tr><td class="n">' + (i + 1) + '</td><td class="nm" title="' + esc(p.fullName) + '"><b>' + esc(p.label) + "</b><small>" + esc(p.deptLabel) + "</small></td>" + p.cells.map(cellHtml).join("") +
        '<td class="c-tot">' + nf(p.total) + "</td>" + nowCell(p.now) +
        '<td class="ex"><button type="button" class="r7-ex sm" data-ex="pic" data-k="' + esc(p.key) + '" data-n="' + esc(p.label) + '" data-d="' + esc(p.deptLabel) + '" title="Expand ' + esc(p.label) + '">' + IC.expand + "</button></td></tr>";
    }).join("") || '<tr><td colspan="10" class="empty">No PIC matches this filter.</td></tr>';
  }
  function picOptions(d) {
    var list = d.pics.filter(function (p) { return !HID.has(p.dept) && (!S.picDept || p.dept === S.picDept); }).map(function (p) { return p.key; }).sort();
    if (S.picKey && list.indexOf(S.picKey) < 0) S.picKey = "";
    return '<option value="">All PIC (' + list.length + ")</option>" + list.map(function (k) { return '<option value="' + esc(k) + '"' + (S.picKey === k ? " selected" : "") + ">" + esc(k) + "</option>"; }).join("");
  }
  function legend() { return '<div class="r7-lg"><span><i class="ok"></i>On Track</span><span><i class="warn"></i>Attention</span><span><i class="red"></i>No Progress</span><span><i class="nd"></i>No Data</span></div>'; }
  function weekPill(d) { return '<div class="r7-wp"><span class="r7-pi">' + IC.cal + "</span><div><b>" + esc(d.week.name) + " (" + esc(d.week.label) + ")</b><small>" + esc(d.week.range) + "</small></div></div>"; }
  function searchBox(id, ph, val) { return '<label class="r7-search sm">' + IC.search + '<input id="' + id + '" type="text" placeholder="' + ph + '" autocomplete="off" value="' + esc(val) + '"/></label>'; }

  /* ------------------------------------------------------------------ BOM Trends */
  function niceStep(max, n) { var raw = max / n, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
  /* R76-trend */
  function trendSvg(sl, cw) {
    var H = Math.max(260, Math.min(380, Math.round((cw || 760) * 0.4))), L = 56, R = 58, T = 26, B = 62, W = Math.max(cw || 760, L + R + sl.length * 40), iw = W - L - R, ih = H - T - B;
    var maxB = Math.max.apply(null, sl.map(function (s) { return s.total; }).concat([1])), maxA = Math.max(sl[sl.length - 1].accum, 1);
    var sb = niceStep(maxB, 5), mb = Math.ceil(maxB / sb) * sb || sb, sa = niceStep(maxA, 5), ma = Math.ceil(maxA / sa) * sa || sa;
    var step = iw / sl.length, bw = Math.min(54, step * 0.58), g = "", y, v;
    var hit = function (a0, a1, b0, b1) { return a0 < b1 && b0 < a1; };
    for (v = 0; v <= mb + 1e-9; v += sb) { y = T + ih - (v / mb) * ih; g += '<line class="gl" x1="' + L + '" y1="' + y + '" x2="' + (W - R) + '" y2="' + y + '"/><text class="ax" x="' + (L - 8) + '" y="' + (y + 3.5) + '" text-anchor="end">' + nf(v) + "</text>"; }
    for (v = 0; v <= ma + 1e-9; v += sa) { y = T + ih - (v / ma) * ih; g += '<text class="ax acc" x="' + (W - R + 8) + '" y="' + (y + 3.5) + '">' + nf(v) + "</text>"; }
    var bars = "", segs = [], pts = [], labels = "", selBg = "";
    sl.forEach(function (s, k) {
      var cx = L + step * k + step / 2, x = cx - bw / 2, yb = T + ih;
      if ((s.up ? 2 : s.off) === S.wk) selBg += '<rect class="selbg" x="' + (cx - step / 2) + '" y="' + T + '" width="' + step + '" height="' + (ih + 38) + '" rx="6"/>';
      [["c", s.complete], ["p", s.processing], ["w", s.working]].forEach(function (p) {
        if (!p[1]) return;
        var h = (p[1] / mb) * ih; yb -= h;
        bars += '<rect class="b-' + p[0] + '" x="' + x + '" y="' + yb + '" width="' + bw + '" height="' + h + '"><title>' + s.label + (s.tag ? " (" + s.tag + ")" : "") + " · " + { c: "Completed", p: "Processing", w: "Working" }[p[0]] + ": " + nf(p[1]) + "</title></rect>";
        if (h > 13 && bw > 22) segs.push({ k: k, cx: cx, top: yb, h: h, v: p[1] });
      });
      bars += '<text class="bt" x="' + cx + '" y="' + (yb - 6) + '" text-anchor="middle">' + nf(s.total) + "</text>";
      pts.push([cx, T + ih - (s.accum / ma) * ih, s.accum, yb]);
      labels += '<text class="xl" x="' + cx + '" y="' + (H - 30) + '" text-anchor="middle">' + s.label + "</text>" + (s.tag ? '<text class="xl s" x="' + cx + '" y="' + (H - 15) + '" text-anchor="middle">(' + s.tag + ")</text>" : "");
    });
    /* label Accumulated = pil di atas titik (pindah ke bawah titik bila menabrak angka total bar) */
    var pills = pts.map(function (p) {
      var w = String(nf(p[2])).length * 6.6 + 14, top = p[1] - 25;
      if (hit(top, top + 17, p[3] - 19, p[3] - 3) && p[1] + 8 + 17 <= T + ih + 2) top = p[1] + 8;
      return { cx: p[0], w: w, top: top, v: p[2], py: p[1] };
    });
    /* angka di dalam segmen bar: geser / sembunyikan bila bertabrakan dengan pil */
    var segTxt = "";
    segs.forEach(function (sg) {
      var pl = pills[sg.k], ty = sg.top + sg.h / 2;
      if (hit(ty - 8, ty + 8, pl.top - 2, pl.top + 19)) {
        var ok = false;
        [sg.top + sg.h - 9, sg.top + 9].forEach(function (c) { if (!ok && c >= sg.top + 9 && c <= sg.top + sg.h - 9 && !hit(c - 8, c + 8, pl.top - 2, pl.top + 19)) { ty = c; ok = true; } });
        if (!ok) return;
      }
      segTxt += '<text class="bv" x="' + sg.cx + '" y="' + (ty + 3.5) + '" text-anchor="middle">' + nf(sg.v) + "</text>";
    });
    var line = '<polyline class="ln" points="' + pts.map(function (p) { return p[0] + "," + p[1]; }).join(" ") + '"/>' +
      pts.map(function (p) { return '<circle class="pt" cx="' + p[0] + '" cy="' + p[1] + '" r="4"><title>Accumulated: ' + nf(p[2]) + "</title></circle>"; }).join("") +
      pills.map(function (p) { return '<rect class="plb" x="' + (p.cx - p.w / 2) + '" y="' + p.top + '" width="' + p.w + '" height="17" rx="8.5"/><text class="pl" x="' + p.cx + '" y="' + (p.top + 12.3) + '" text-anchor="middle">' + nf(p.v) + "</text>"; }).join("");
    var ya = '<text class="ay" transform="translate(14 ' + (T + ih / 2) + ') rotate(-90)" text-anchor="middle">Weekly Changes (BOM)</text><text class="ay acc" transform="translate(' + (W - 10) + " " + (T + ih / 2) + ') rotate(90)" text-anchor="middle">Accumulated Total (BOM)</text>';
    return '<svg class="r7-svg r7-tclk" data-l="' + L + '" data-step="' + step + '" data-w="' + W + '" data-fw="' + (cw || 0) + '" style="width:' + W + 'px;height:' + H + 'px;max-height:none"' + ' viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet">' + selBg + g + bars + segTxt + line + labels + ya + "</svg>";
  }
  function tctl() {
    var o = function (list, cur, f) { return list.map(function (n) { return '<option value="' + n + '"' + (+cur === n ? " selected" : "") + ">" + f(n) + "</option>"; }).join(""); };
    return '<div class="r7-tctl"><label>Past <select id="r7Tp">' + o([3, 4, 8, 12, 26, 52], S.tp, function (n) { return n + " weeks"; }) + '</select></label><label>Ahead <select id="r7Ta">' + o([0, 2, 4, 8, 12, 26], S.ta, function (n) { return n ? n + " weeks" : "Next + Upcoming"; }) + "</select></label></div>";
  }
  function trendCard(d) {
    return '<section class="r7-panel"><div class="r7-ph"><span class="r7-ic mr">' + IC.bars + '</span><div class="r7-pt"><b>BOM Trends</b><small>Weekly changes by status and accumulated total (BOM) &middot; click a week to show it in Team &amp; PIC Progress</small></div>' +
      '<div class="r7-lg inl"><span><i class="ok"></i>Completed</span><span><i class="blue"></i>Processing</span><span><i class="gray"></i>Working</span><span><i class="line"></i>Accumulated Total (BOM)</span></div>' + tctl() + '</div>' +
      '<div class="r7-chart">' + trendSvg(d.trend, chartW()) + "</div></section>";
  }
  function pdrCard() {
    return '<section class="r7-panel r7-pdr"><div class="r7-ph"><span class="r7-ic mr">' + IC.doc + '</span><div class="r7-pt"><b>Weekly PDR Status</b><small>BOM quantity by PDR status and region (BOM Admin)</small></div>' +
      '<button type="button" class="r7-btn" disabled title="Available when PDR data is connected">' + IC.dl + " Download</button></div>" +
      '<div class="r7-chart ghost"><div class="gb"><i style="height:62%"></i><i style="height:48%"></i><i style="height:74%"></i><i style="height:36%"></i><i style="height:58%"></i><i style="height:42%"></i></div>' +
      '<div class="r7-soon"><b>Coming soon</b><small>PDR status by region will appear here once the PDR data source is connected.</small></div></div></section>';
  }

  /* ------------------------------------------------------------------ halaman */
  function topBar(d) {
    var yrs = [["all", "All"]].concat((d.years || []).map(function (y) { return [y, y]; }));
    if (S.myear !== "all" && !yrs.some(function (y) { return y[0] === S.myear; })) yrs.push([S.myear, S.myear]);
    var grp = function (label, key, items, cur) {
      return '<div class="r7-fg"><span>' + label + '</span><div class="r7-seg">' + items.map(function (it) { return '<button type="button" data-g="' + key + '" data-v="' + esc(it[0]) + '" class="' + (String(cur) === String(it[0]) ? "on" : "") + '">' + esc(it[1]) + "</button>"; }).join("") + "</div></div>";
    };
    return '<div class="r7-fbar">' + grp("Development Year", "myear", yrs, S.myear) + '<i class="vl"></i>' + grp("BOM Type", "page", [["mp", "MP BOM"], ["development", "Dev BOM"]], S.page) + '<i class="vl"></i>' + grp("Model", "scope", SCOPES, S.scope) + "</div>";
  }
  /* ---- filter pop-over dari header kolom ---- */
  function fltNote(kind) {
    if (!fltActive(kind)) return '<span class="r7-fn" data-fn="' + kind + '"></span>';
    var a = [];
    if (kind === "team") a.push("“" + S.teamQ + "”");
    else { if (S.picDept) a.push("Team: " + ((S.data && S.data.departments.filter(function (t) { return t.key === S.picDept; })[0]) || { label: S.picDept }).label); if (S.picKey) a.push("PIC: " + S.picKey); if (S.picQ) a.push("“" + S.picQ + "”"); }
    return '<span class="r7-fn" data-fn="' + kind + '">' + IC.filter + " " + esc(a.join(" · ")) + ' <button type="button" class="r7-lk" data-clr="' + kind + '">Clear</button></span>';
  }
  function refreshFlt(kind) {
    var d = S.data; if (!d) return;
    if (kind === "team") $("#r7TeamBody").innerHTML = teamRows(d); else $("#r7PicBody").innerHTML = picRows(d);
    var n = $('[data-fn="' + kind + '"]'); if (n) n.outerHTML = fltNote(kind);
    var b = $('[data-flt="' + kind + '"]'); if (b) b.classList.toggle("on", fltActive(kind));
  }
  function closeFlt() { var p = $("#r7Flt"); if (p) p.remove(); }
  function openFlt(btn) {
    var kind = btn.getAttribute("data-flt"), old = $("#r7Flt");
    closeFlt(); if (old && old.getAttribute("data-k") === kind) return;
    var d = S.data, p = document.createElement("div");
    p.id = "r7Flt"; p.className = "r7-pop r7 r7-fltp"; p.setAttribute("data-k", kind);
    p.innerHTML = kind === "team"
      ? "<b>Search team</b>" + searchBox("r7TeamQ", "Type team name…", S.teamQ)
      : "<b>Search / filter PIC</b>" + searchBox("r7PicQ", "Type PIC name or team…", S.picQ) +
        '<label class="r7-sel">Team<select id="r7PicDept"><option value="">All Teams</option>' + d.departments.filter(function (t) { return !HID.has(t.key); }).map(function (t) { return '<option value="' + esc(t.key) + '"' + (S.picDept === t.key ? " selected" : "") + ">" + esc(t.label) + "</option>"; }).join("") + "</select></label>" +
        '<label class="r7-sel">PIC<select id="r7PicKey">' + picOptions(d) + "</select></label>";
    p.innerHTML += '<div class="r7-ff"><button type="button" class="r7-lk" data-clr="' + kind + '">Clear</button><button type="button" class="r7-btn dk sm" data-fclose="1">Done</button></div>';
    document.body.appendChild(p);
    placeFlt();
    var inp = $("input", p); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
  }
  function clearFlt(kind) {
    if (kind === "team") S.teamQ = ""; else { S.picQ = ""; S.picDept = ""; S.picKey = ""; }
    var p = $("#r7Flt"); if (p) $$("input,select", p).forEach(function (x) { x.value = ""; });
    if (p && kind === "pic") $("#r7PicKey", p).innerHTML = picOptions(S.data);
    refreshFlt(kind);
  }
  document.addEventListener("click", function (e) {
    var p = $("#r7Flt");
    var c = e.target.closest("[data-clr]"); if (c) { clearFlt(c.getAttribute("data-clr")); return; }
    if (e.target.closest("[data-fclose]")) { closeFlt(); return; }
    var b = e.target.closest("[data-flt]"); if (b) { openFlt(b); return; }
    if (p && !p.contains(e.target)) closeFlt();
  });
  function placeFlt() {
    var p = $("#r7Flt"); if (!p) return;
    var btn = $('[data-flt="' + p.getAttribute("data-k") + '"]'); if (!btn) { closeFlt(); return; }
    var r = btn.getBoundingClientRect();
    p.style.left = Math.max(10, Math.min(r.left, window.innerWidth - p.offsetWidth - 12)) + "px"; p.style.top = (r.bottom + 6) + "px";
  }
  window.addEventListener("scroll", placeFlt, true); window.addEventListener("resize", placeFlt);

  /* tsel: pop-up pilih team */
  function closeTsel() { var p = $("#r7Tsel"); if (p) p.remove(); }
  function tselRefresh() {
    var d = S.data; if (!d) return;
    if (S.picDept && HID.has(S.picDept)) { S.picDept = ""; S.picKey = ""; }
    $("#r7TeamBody").innerHTML = teamRows(d); $("#r7PicBody").innerHTML = picRows(d);
    $$("[data-tsel]").forEach(function (b) { b.classList.toggle("on", HID.size > 0); var s = $("span", b); if (s) s.textContent = tselLabel(d); });
    var n = $('[data-fn="pic"]'); if (n) n.outerHTML = fltNote("pic");
  }
  function placeTsel() { var p = $("#r7Tsel"), b = $("[data-tsel]"); if (!p || !b) return; var r = b.getBoundingClientRect(); var top = r.bottom + 6, h = p.offsetHeight; if (top + h > window.innerHeight - 10) top = Math.max(10, r.top - h - 6); if (top + h > window.innerHeight - 10) top = Math.max(10, window.innerHeight - h - 10); p.style.left = Math.max(10, Math.min(r.left, window.innerWidth - p.offsetWidth - 12)) + "px"; p.style.top = top + "px"; }
  function openTsel(btn) {
    var old = $("#r7Tsel"); closeTsel(); closeFlt(); if (old && old.getAttribute("data-from") === (btn.closest("section") || {}).id) return;
    var d = S.data, p = document.createElement("div");
    p.id = "r7Tsel"; p.className = "r7-pop r7 r7-fltp"; p.setAttribute("data-from", (btn.closest("section") || {}).id || "x");
    p.innerHTML = "<b>Teams shown in Team / PIC Progress</b><small class=\"mu\">Unchecked teams are hidden from both tables (this browser only). Cards and Expand totals are not changed.</small>" +
      '<div style="display:flex;flex-direction:column;gap:5px;max-height:44vh;overflow:auto">' +
      d.departments.map(function (t) { return '<label style="display:flex;gap:7px;align-items:center;cursor:pointer"><input type="checkbox" data-tdept="' + esc(t.key) + '"' + (HID.has(t.key) ? "" : " checked") + "/> <span>" + esc(t.label) + "</span></label>"; }).join("") + "</div>" +
      '<div class="r7-ff"><span><button type="button" class="r7-lk" data-tall="1">Select all</button> &nbsp; <button type="button" class="r7-lk" data-tnone="1">Select none</button></span><button type="button" class="r7-btn dk sm" data-tclose="1">Done</button></div>';
    document.body.appendChild(p); placeTsel();
  }
  document.addEventListener("click", function (e) {
    var p = $("#r7Tsel");
    var b = e.target.closest("[data-tsel]"); if (b) { openTsel(b); return; }
    if (e.target.closest("[data-tclose]")) { closeTsel(); return; }
    if (e.target.closest("[data-tall]") && p) { HID.clear(); saveHid(); $$("input[data-tdept]", p).forEach(function (x) { x.checked = true; }); tselRefresh(); return; }
    if (e.target.closest("[data-tnone]") && p) { S.data.departments.forEach(function (t) { HID.add(t.key); }); saveHid(); $$("input[data-tdept]", p).forEach(function (x) { x.checked = false; }); tselRefresh(); return; }
    if (p && !p.contains(e.target)) closeTsel();
  });
  document.addEventListener("change", function (e) {
    var k = e.target && e.target.getAttribute && e.target.getAttribute("data-tdept"); if (k == null || !S.data) return;
    if (e.target.checked) HID.delete(k); else HID.add(k);
    saveHid(); tselRefresh();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && $("#r7Tsel")) closeTsel(); });
  window.addEventListener("scroll", placeTsel, true); window.addEventListener("resize", placeTsel);
  (function () { var st = document.createElement("style"); st.textContent = ".r7-tsel{display:inline-flex;align-items:center;gap:5px;margin-left:10px;padding:2px 8px;border:1px solid var(--r7-ln,#d9dde6);border-radius:999px;font-size:11px}.r7-tsel svg{width:12px;height:12px}.r7-tsel.on{border-color:#a6192e;color:#a6192e}"; document.head.appendChild(st); })();

  /* trend: lebar grafik mengikuti ukuran kartu / layar */
  function chartW() { var r = $("#dashRoot"); return Math.max(320, Math.floor(((r ? r.clientWidth : 1200) - 100) / 2)); }
  function fitTrend() {
    var sv = $("svg.r7-tclk"); if (!sv || !S.data || !S.data.trend) return;
    var host = sv.parentNode, cs = window.getComputedStyle(host), avail = Math.floor(host.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0));
    if (!(avail > 240) || Math.abs(avail - (+sv.getAttribute("data-fw") || 0)) < 6) return;
    host.innerHTML = trendSvg(S.data.trend, avail);
  }
  (function () {
    var t = null, go = function () { clearTimeout(t); t = setTimeout(fitTrend, 120); };
    window.addEventListener("resize", go);
    if (window.ResizeObserver) { var o = new ResizeObserver(go), r = document.getElementById("dashRoot"); if (r) o.observe(r); else document.addEventListener("DOMContentLoaded", function () { var q = document.getElementById("dashRoot"); if (q) o.observe(q); }); }
    var st = document.createElement("style"); st.textContent = ".r7-two>*{min-width:0}.r7-chart{min-width:0}"; document.head.appendChild(st);
  })();
  /* trend: klik minggu + pengaturan Past / Ahead */
  document.addEventListener("click", function (e) {
    var sv = e.target.closest && e.target.closest("svg.r7-tclk"); if (!sv || !S.data || !S.data.trend) return;
    var r = sv.getBoundingClientRect(), W = +sv.getAttribute("data-w"), L = +sv.getAttribute("data-l"), step = +sv.getAttribute("data-step");
    var x = ((e.clientX - r.left) / r.width) * W, k = Math.floor((x - L) / step), s = S.data.trend[k];
    if (!s) return;
    var off = s.up ? 2 : s.off; if (S.wk === off && off !== 0) off = 0;
    pickWeek(off);
  });
  document.addEventListener("change", function (e) {
    var id = e.target && e.target.id;
    if (id === "r7Tp") { S.tp = +e.target.value; save(); load(); }
    else if (id === "r7Ta") { S.ta = +e.target.value; save(); load(); }
  });
  (function () { var st = document.createElement("style"); st.textContent = ".r7-chart{overflow-x:auto}.r7-tclk{cursor:pointer}.r7-svg .selbg{fill:rgba(166,25,46,.13)}.r7-tctl{display:flex;gap:10px;margin-left:auto;align-items:center;font-size:11px;color:var(--r7-mu);flex-wrap:wrap}.r7-tctl select{background:var(--r7-bg1);color:var(--r7-tx);border:1px solid var(--r7-ln);border-radius:7px;padding:3px 6px;font-size:11px;margin-left:4px}"; document.head.appendChild(st); })();

  function render(d) {
    var root = $("#dashRoot"); if (!root) return;
    S.data = d;
    if (S.picDept && !d.departments.some(function (t) { return t.key === S.picDept; })) S.picDept = "";
    closeFlt();
    root.innerHTML = '<div class="r7">' +
      '<header class="r7-hd"><div><h1>BCPRC BOM Dashboard</h1><p>Overview of target progress, team workload and changes</p></div>' +
      '<div class="r7-hr"><span class="r7-logo"><i>LG</i>LG Electronics</span><span class="r7-asof">' + IC.cal + "<span>Data as of " + esc(d.asOf || "-") + "</span></span></div></header>" +
      topBar(d) +
      '<div class="r7-cards">' + ["last", "this", "next", "total"].map(function (k) { return cardHtml(k, d.cards[k], d.week.labels); }).join("") + "</div>" +
      '<div class="r7-two">' +
      '<section class="r7-panel"><div class="r7-ph"><span class="r7-ic mr">' + IC.team + '</span><div class="r7-pt"><b>Team Progress ' + esc(d.week.name) + "</b><small>Daily progress by team (Remain BOM / Progress %)</small></div>" + weekPill(d) + "</div>" +
      '<div class="r7-sub">' + legend() + tselBtn(d) + fltNote("team") + "</div>" +
      '<div class="r7-scroll"><table class="r7-t">' + colgroup() + "<thead>" + headRow(d, "Team", "team") + '</thead><tbody id="r7TeamBody">' + teamRows(d) + "</tbody></table></div></section>" +
      '<section class="r7-panel"><div class="r7-ph"><span class="r7-ic mr">' + IC.user + '</span><div class="r7-pt"><b>PIC Progress ' + esc(d.week.name) + "</b><small>Daily progress by PIC (Remain BOM / Progress %)</small></div>" + weekPill(d) + "</div>" +
      '<div class="r7-sub">' + legend() + tselBtn(d) + fltNote("pic") + "</div>" +
      '<div class="r7-scroll"><table class="r7-t">' + colgroup() + "<thead>" + headRow(d, "PIC Name / Team Name", "pic") + '</thead><tbody id="r7PicBody">' + picRows(d) + "</tbody></table></div></section></div>" +
      '<div class="r7-two">' + trendCard(d) + pdrCard() + "</div></div>";
  }
  function load(cb) {
    var root = $("#dashRoot"); if (!root) return;
    var my = ++S.seq;
    if (!S.loaded) root.innerHTML = '<div class="r7"><div class="r7-load">Loading dashboard…</div></div>';
    var p = new URLSearchParams({ page: S.page, scope: S.scope, myear: S.myear, wk: S.wk, fYear: "all", tp: S.tp, ta: S.ta });
    api("dash?" + p).then(function (d) {
      if (my !== S.seq) return;
      if (!d.ok) { root.innerHTML = '<div class="r7"><div class="r7-load bad"><b>Failed to load the dashboard.</b><br/>' + esc(d.error || "") + "</div></div>"; return; }
      S.loaded = true; render(d); fitTrend(); if (cb) cb();
    });
  }

  /* ------------------------------------------------------------------ pop-up daftar BOM */
  var M = null, searchT = null;
  var PERIOD = [["before", "Before this week"], ["last", "Last week"], ["this", "This week"], ["next", "Next week"], ["upcoming", "Upcoming"]];
  var STATUS = [["working", "Working"], ["delay", "Delay"], ["complete", "Complete"]];
  var COMPOSE = [["red", "Red (< 10 workdays)"], ["ok", "OK"], ["blank", "Blank"]];
  var SORTCOL = { suffix: "model_suffix", changeNo: "change_no", year: "model_year", state: "change_state", assign: "assign_at", release: "release_date_bom", due: "due_date_bom", compose: "compose" };
  function periodsOf(origin) { return { last: ["before", "last"], this: ["this"], next: ["next"], total: [] }[origin] || [WKKEY[String(S.wk)]]; }
  function qs(noPaging) {
    var p = new URLSearchParams({ page: S.page, scope: S.scope, myear: S.myear, fYear: "all", origin: M.origin, wk: M.wk, periods: M.periods.join(","), status: M.status.join(","), compose: M.compose, q: M.q, dept: M.dept || "", pic: M.pic || "", sortBy: M.sortBy, sortDir: M.sortDir });
    if (!noPaging) { p.set("pageNo", M.pageNo); p.set("size", M.size); }
    return p;
  }
  function openModal(o) {
    closeModal();
    var d = S.data, wl = d ? d.week.labels : {}, wkLbl = d ? d.week.label : "";
    var meta = { last: ["Last Week & Older", IC.clock, "", "k-last"], this: ["This Week", IC.cal, wl.this, "k-this"], next: ["Next Week", IC.cal, wl.next, "k-next"], total: ["Target Total", IC.target, "", "k-total"] };
    var m = meta[o.origin] || [o.title, o.origin === "pic" ? IC.user : IC.team, wkLbl, "k-this"];
    M = { origin: o.origin, wk: S.wk, dept: o.dept || "", pic: o.pic || "", title: o.title || m[0], icon: m[1], badge: m[2] || "", tone: m[3], sub: o.sub || "", periods: periodsOf(o.origin).slice(), status: [], compose: "", q: "", sortBy: "", sortDir: "asc", pageNo: 1, size: 10, data: null, seq: 0, checked: {} };
    var isTP = o.origin === "dept" || o.origin === "pic";
    var ov = document.createElement("div"); ov.className = "r7-ov"; ov.id = "r7Ov";
    ov.innerHTML = '<div class="r7-modal r7" role="dialog" aria-modal="true">' +
      '<div class="r7-mh"><span class="r7-ic big">' + IC.bars + '</span><span class="r7-ic big ' + M.tone + '">' + M.icon + "</span>" +
      '<div class="r7-mt"><h2>' + esc(M.title) + (M.badge ? "<em>" + esc(M.badge) + "</em>" : "") + "</h2><p><b>" + esc(isTP ? (o.origin === "pic" ? "PIC model list" : "Team model list") : M.title + " Statistics") + "</b> " + esc(M.sub || "Filtered from " + M.title + " card") + "</p></div>" +
      '<button type="button" class="r7-x" id="r7Close" aria-label="Close">' + IC.close + "</button></div>" +
      '<div class="r7-sum" id="r7Sum"></div>' +
      '<div class="r7-fr"><div class="r7-fl"><span class="lb">Status</span><div class="r7-ch2" id="r7St"></div></div><div class="r7-fl"><span class="lb">Period (Due Date BOM)</span><div class="r7-ch2" id="r7Pr"></div></div>' +
      '<div class="r7-fl"><span class="lb">Compose</span><div class="r7-ch2" id="r7Cp"></div></div>' +
      '<div class="r7-sp"></div><label class="r7-search">' + IC.search + '<input id="r7Q" type="text" placeholder="Search model, change no, creator, PIC…" autocomplete="off"/></label>' +
      '<button type="button" class="r7-btn" id="r7Bc">' + IC.cmt + ' Bulk Comment</button>' +
      '<button type="button" class="r7-btn" id="r7Tf">' + IC.filter + ' Task Filter <i class="r7-bd" id="r7TfN" hidden>0</i></button><button type="button" class="r7-btn" id="r7Sv">' + IC.mark + " Save filter</button></div>" +
      '<div class="r7-tw"><table class="r7-lt"><thead id="r7Th"></thead><tbody id="r7Tb"><tr><td class="empty" colspan="12">Loading…</td></tr></tbody></table></div>' +
      '<div class="r7-ft"><span id="r7Info"></span><span class="r7-rp">Rows per page <select id="r7Size"><option>10</option><option>20</option><option>50</option><option>100</option><option>200</option><option>500</option><option>1000</option></select></span><span class="r7-pg" id="r7Pg"></span><button type="button" class="r7-btn dk" id="r7Dl">' + IC.dl + " Download</button></div></div>";
    document.body.appendChild(ov);
    document.body.classList.add("r7-lock");
    initFloat(ov);
    ov.addEventListener("mousedown", function (e) { if (e.target === ov) closeModal(); });
    $("#r7Close", ov).addEventListener("click", closeModal);
    $("#r7Q", ov).addEventListener("input", function (e) { clearTimeout(searchT); var v = e.target.value.trim(); searchT = setTimeout(function () { if (!M) return; M.q = v; M.pageNo = 1; fetchList(); }, 300); });
    $("#r7Size", ov).addEventListener("change", function (e) { M.size = +e.target.value; M.pageNo = 1; fetchList(); });
    $("#r7Dl", ov).addEventListener("click", function () { window.location = "api/rcx7/export?" + qs(true); });
    $("#r7Tf", ov).addEventListener("click", function (e) { e.stopPropagation(); openPresets(e.currentTarget); });
    $("#r7Sv", ov).addEventListener("click", openSave);
    $("#r7Bc", ov).addEventListener("click", openBulk);
    ov.addEventListener("click", modalClick);
    ov.addEventListener("change", function (e) {
      if (e.target.id === "r7All") { $$("#r7Tb .r7-cb").forEach(function (x) { x.checked = e.target.checked; M.checked[x.getAttribute("data-o")] = e.target.checked; }); paintChecked(); }
      else if (e.target.classList.contains("r7-cb")) { M.checked[e.target.getAttribute("data-o")] = e.target.checked; paintChecked(); }
    });
    paintChips(); loadPresetCount(); fetchList();
  }
  function checkedList() { return M ? Object.keys(M.checked).filter(function (k) { return M.checked[k]; }) : []; }
  function paintChecked() { var b = $("#r7Bc"); if (!b) return; var n = checkedList().length; b.innerHTML = IC.cmt + " Bulk Comment" + (n ? ' <i class="r7-bd">' + n + "</i>" : ""); }

  /* ---- pop-up floating: geser lewat header, resize lewat tepi/sudut, dobel-klik header = maximize ---- */
  var FKEY = "bcprc.r7.modal";
  function initFloat(ov) {
    var m = $(".r7-modal", ov); if (!m) return;
    ["n", "s", "e", "w", "ne", "nw", "se", "sw"].forEach(function (d) { var h = document.createElement("div"); h.className = "r7-rz r7-rz-" + d; h.setAttribute("data-rz", d); m.appendChild(h); });
    var hd = $(".r7-mh", m); if (hd) { hd.classList.add("r7-drag"); hd.title = "Drag to move · double-click to maximize / restore"; }
    var VW = function () { return document.documentElement.clientWidth; }, VH = function () { return window.innerHeight; };
    var minW = function () { return Math.min(720, VW() - 16); }, minH = function () { return Math.min(420, VH() - 16); };
    var cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    function fit(b) { b.w = cl(b.w, minW(), VW()); b.h = cl(b.h, minH(), VH()); b.x = cl(b.x, 0, VW() - b.w); b.y = cl(b.y, 0, VH() - b.h); return b; }
    function paint() { m.style.left = box.x + "px"; m.style.top = box.y + "px"; m.style.width = box.w + "px"; m.style.height = box.h + "px"; }
    function persist() { try { localStorage.setItem(FKEY, JSON.stringify(box)); } catch (e) { /* abaikan */ } }
    var saved = null; try { saved = JSON.parse(localStorage.getItem(FKEY) || "null"); } catch (e) { /* abaikan */ }
    var r0 = m.getBoundingClientRect();
    var box = saved && saved.w > 0 ? { x: saved.x, y: saved.y, w: saved.w, h: saved.h } : { x: r0.left, y: r0.top, w: r0.width, h: r0.height };
    ov.classList.add("r7-float"); box = fit(box); paint();
    var restoreBox = null;
    m.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      var rz = e.target.getAttribute && e.target.getAttribute("data-rz");
      var onHead = !rz && e.target.closest(".r7-mh") && !e.target.closest("button,input,select,a,label");
      if (!rz && !onHead) return;
      e.preventDefault();
      var sx = e.clientX, sy = e.clientY, b0 = { x: box.x, y: box.y, w: box.w, h: box.h };
      m.classList.add("r7-moving"); document.body.classList.add("r7-dragging");
      document.body.style.cursor = rz ? getComputedStyle(e.target).cursor : "move";
      function mv(ev) {
        var dx = ev.clientX - sx, dy = ev.clientY - sy, b = { x: b0.x, y: b0.y, w: b0.w, h: b0.h };
        if (!rz) { b.x = cl(b0.x + dx, 0, VW() - b0.w); b.y = cl(b0.y + dy, 0, VH() - b0.h); }
        else {
          if (rz.indexOf("e") >= 0) b.w = cl(b0.w + dx, minW(), VW() - b0.x);
          if (rz.indexOf("w") >= 0) { b.w = cl(b0.w - dx, minW(), b0.x + b0.w); b.x = b0.x + b0.w - b.w; }
          if (rz.indexOf("s") >= 0) b.h = cl(b0.h + dy, minH(), VH() - b0.y);
          if (rz.indexOf("n") >= 0) { b.h = cl(b0.h - dy, minH(), b0.y + b0.h); b.y = b0.y + b0.h - b.h; }
        }
        box = b; restoreBox = null; paint();
      }
      function up() {
        window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
        m.classList.remove("r7-moving"); document.body.classList.remove("r7-dragging"); document.body.style.cursor = "";
        persist();
      }
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    });
    if (hd) hd.addEventListener("dblclick", function (e) {
      if (e.target.closest("button,input,select,a,label")) return;
      if (restoreBox) { box = fit(restoreBox); restoreBox = null; }
      else { restoreBox = { x: box.x, y: box.y, w: box.w, h: box.h }; box = { x: 0, y: 0, w: VW(), h: VH() }; }
      paint(); persist();
    });
    function onResize() { if (!document.body.contains(m)) { window.removeEventListener("resize", onResize); return; } box = fit(box); paint(); }
    window.addEventListener("resize", onResize);
  }
  function closeModal() {
    ["#r7Ov", "#r7Pop", "#r7Ov2", "#r7Ov3", "#r7Tip"].forEach(function (s) { var x = $(s); if (x) x.remove(); });
    document.body.classList.remove("r7-lock"); M = null;
  }
  function chipsHtml(items, cur, key) { return items.map(function (it) { return '<button type="button" class="r7-chip' + (cur.indexOf(it[0]) >= 0 ? " on" : "") + '" data-chip="' + key + '" data-v="' + it[0] + '">' + it[1] + "</button>"; }).join(""); }
  function paintChips() {
    if (!M) return;
    $("#r7St").innerHTML = chipsHtml(STATUS, M.status, "status"); $("#r7Pr").innerHTML = chipsHtml(PERIOD, M.periods, "periods");
    $("#r7Cp").innerHTML = chipsHtml(COMPOSE, M.compose ? [M.compose] : [], "compose");
  }
  function modalClick(e) {
    var c = e.target.closest("[data-chip]");
    if (c) {
      var k = c.getAttribute("data-chip"), v = c.getAttribute("data-v");
      if (k === "compose") M.compose = M.compose === v ? "" : v;
      else { var a = M[k], i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); }
      M.pageNo = 1; paintChips(); fetchList(); return;
    }
    var s = e.target.closest("[data-sort]");
    if (s) {
      var col = SORTCOL[s.getAttribute("data-sort")];
      if (M.sortBy !== col) { M.sortBy = col; M.sortDir = "asc"; } else if (M.sortDir === "asc") M.sortDir = "desc"; else { M.sortBy = ""; M.sortDir = "asc"; }
      M.pageNo = 1; fetchList(); return;
    }
    var g = e.target.closest("[data-pg]");
    if (g && !g.disabled) { var t = g.getAttribute("data-pg"), D = M.data; M.pageNo = t === "first" ? 1 : t === "prev" ? D.page - 1 : t === "next" ? D.page + 1 : t === "last" ? D.pages : +t; fetchList(); return; }
    var cm = e.target.closest("[data-cmt]");
    if (cm) { openEditor(cm.getAttribute("data-o"), cm.getAttribute("data-cmt"), cm.getAttribute("data-s")); return; }
  }
  function fetchList() {
    var my = ++M.seq;
    api("list?" + qs(false)).then(function (d) {
      if (!M || my !== M.seq) return;
      if (!d.ok) { $("#r7Tb").innerHTML = '<tr><td class="empty bad" colspan="12">' + esc(d.error || "Failed to load.") + "</td></tr>"; return; }
      M.data = d; paintSummary(d); paintTable(d); paintFoot(d); paintChecked();
    });
  }
  function paintSummary(d) {
    var s = d.summary;
    $("#r7Sum").innerHTML = '<div class="t"><small>Target Total</small><b>' + nf(s.total) + '</b></div><i class="vl"></i>' +
      '<div class="t"><small><i class="dot ok"></i>Complete</small><b>' + nf(s.complete) + "</b><em>(" + pc(s.complete, s.total) + "%)</em></div>" +
      '<div class="t"><small><i class="dot gray"></i>Remains</small><b>' + nf(s.remains) + "</b><em>(" + pc(s.remains, s.total) + "%)</em></div>" +
      (s.delayed ? '<div class="t"><small><i class="dot bad"></i>Delayed</small><b>' + nf(s.delayed) + "</b><em>(" + pc(s.delayed, s.total) + "%)</em></div>" : "") +
      '<div class="r7-big"><div class="r7-pb lg"><i class="ok" style="width:' + (s.total ? (s.complete * 100) / s.total : 0) + '%"></i><i class="gray" style="width:' + (s.total ? ((s.remains - s.delayed) * 100) / s.total : 0) + '%"></i><i class="bad" style="width:' + (s.total ? (s.delayed * 100) / s.total : 0) + '%"></i></div></div><b class="pp">' + s.pct + "%</b>";
  }
  function head(key, label) {
    var col = SORTCOL[key], on = M.sortBy === col, arrow = on ? (M.sortDir === "asc" ? "▲" : "▼") : "↕";
    return '<th><span class="th-in"><span class="lab" data-sort="' + key + '">' + label + '</span><span class="so' + (on ? " on" : "") + '" data-sort="' + key + '">' + arrow + "</span></span></th>";
  }
  function stateChip(r) {
    if (r.status === "delay") return '<span class="r7-sc delay" title="Change State: ' + esc(r.state || "-") + '">Delay</span>';
    return '<span class="r7-sc ' + r.status + '">' + esc(r.state || "-") + "</span>";
  }
  function dueCell(r) {
    var h = r.dh || [];
    return '<td class="due' + (r.status === "delay" ? " late" : "") + '"' + (h.length ? ' data-dh="' + esc(JSON.stringify(h)) + '"' : "") + ">" + esc(r.due || "-") + (h.length ? ' <i class="r7-chg" title="Due date changed">' + IC.hist + "</i>" : "") + "</td>";
  }
  function composeCell(r) {
    var c = r.compose; if (!c) return '<td class="mu">-</td>';
    var tip = c.days + " calendar day(s)" + (c.wd != null ? " · " + c.wd + " working day(s)" : " · Due Date is before BOM Assign");
    return '<td class="cp' + (c.red ? " red" : "") + '" title="' + esc(tip) + '">' + c.days + " day" + (Math.abs(c.days) === 1 ? "" : "s") + "</td>";
  }
  function cmCell(r, t, scoped) {
    var list = (r.cm && r.cm[t.key]) || [];
    if (!list.length) return '<td class="cmc"><button type="button" class="r7-cadd" data-cmt="' + esc(t.key) + '" data-o="' + esc(r.obid) + '" data-s="' + esc(r.suffix) + '">+ comment</button></td>';
    return '<td class="cmc"><div class="r7-cmb" data-cmt="' + esc(t.key) + '" data-o="' + esc(r.obid) + '" data-s="' + esc(r.suffix) + '" title="' + esc(list.map(function (c) { return (scoped ? "" : c.dl + ": ") + c.t + (c.by ? " — " + c.by : ""); }).join("\n")) + '">' +
      list.map(function (c) { return "<div>" + (scoped ? "" : "<b>" + esc(c.dl) + ":</b> ") + esc(c.t || "") + (c.im.length ? ' <i class="r7-imn">' + IC.img + c.im.length + "</i>" : "") + "</div>"; }).join("") + "</div></td>";
  }
  function paintTable(d) {
    var teams = d.teams, scoped = !!d.cellDept, ncol = 9;
    teams.forEach(function (t) { ncol += t.cm ? 2 : 1; });
    $("#r7Th").innerHTML = '<tr><th class="cb"><input type="checkbox" id="r7All" aria-label="Select all"/></th>' + head("suffix", "Model Suffix") + head("changeNo", "Change No") + head("year", "Year") + head("state", "Change State") +
      head("assign", "BOM Assign") + head("release", "Release Date BOM") + head("due", "Due Date BOM") + head("compose", "Compose Time") +
      teams.map(function (t) { return '<th class="rl">' + esc(t.label) + "</th>" + (t.cm ? '<th class="rl cmh">Comment · ' + esc(t.label) + "</th>" : ""); }).join("") + "</tr>";
    $("#r7Tb").innerHTML = d.rows.length ? d.rows.map(function (r) {
      var cells = teams.map(function (t) {
        var as = r.as.filter(function (a) { return a.t === t.key; });
        var names = as.length ? as.map(function (a) { return '<span class="pn' + (a.c ? " done" : a.d ? " late" : "") + (a.me ? " me" : "") + '" title="' + esc(a.f) + (a.c ? " — Complete" : a.d ? " — Delay" : " — Not complete") + '">' + esc(a.n) + "</span>"; }).join(" ") : '<span class="mu">-</span>';
        var add = as.length ? '<button type="button" class="r7-cbt" data-cmt="' + esc(t.key) + '" data-o="' + esc(r.obid) + '" data-s="' + esc(r.suffix) + '" title="Comment for ' + esc(t.label) + '">' + IC.cmt + "</button>" : "";
        return '<td class="rc">' + names + add + "</td>" + (t.cm ? cmCell(r, t, scoped) : "");
      }).join("");
      return '<tr class="st-' + r.status + '"><td class="cb"><input type="checkbox" class="r7-cb" data-o="' + esc(r.obid) + '"' + (M.checked[r.obid] ? " checked" : "") + '/></td><td class="md">' + esc(r.suffix) + "</td><td>" + esc(r.changeNo || "-") + "</td><td>" + esc(r.year || "-") + "</td><td>" + stateChip(r) + "</td>" +
        "<td>" + (r.assign ? esc(r.assign.slice(0, 10)) + '<small class="mu"> ' + esc(r.assign.slice(11)) + "</small>" : '<span class="mu">-</span>') + "</td><td>" + esc(r.release || "-") + "</td>" + dueCell(r) + composeCell(r) + cells + "</tr>";
    }).join("") : '<tr><td class="empty" colspan="' + ncol + '">No BOM matches the current filter.</td></tr>';
  }
  function pageList(cur, n) {
    if (n <= 7) return Array.apply(null, Array(n)).map(function (_, i) { return i + 1; });
    if (cur <= 4) return [1, 2, 3, 4, 5, "…", n];
    if (cur >= n - 3) return [1, "…", n - 4, n - 3, n - 2, n - 1, n];
    return [1, "…", cur - 1, cur, cur + 1, "…", n];
  }
  function paintFoot(d) {
    var from = d.total ? (d.page - 1) * d.size + 1 : 0, to = Math.min(d.total, d.page * d.size);
    $("#r7Info").textContent = "Showing " + nf(from) + " - " + nf(to) + " of " + nf(d.total) + " results";
    $("#r7Size").value = String(d.size);
    $("#r7Pg").innerHTML = '<button type="button" data-pg="first" ' + (d.page <= 1 ? "disabled" : "") + ' aria-label="First">«</button><button type="button" data-pg="prev" ' + (d.page <= 1 ? "disabled" : "") + ' aria-label="Previous">‹</button>' +
      pageList(d.page, d.pages).map(function (p) { return p === "…" ? '<span class="el">…</span>' : '<button type="button" data-pg="' + p + '" class="' + (p === d.page ? "on" : "") + '">' + p + "</button>"; }).join("") +
      '<button type="button" data-pg="next" ' + (d.page >= d.pages ? "disabled" : "") + ' aria-label="Next">›</button><button type="button" data-pg="last" ' + (d.page >= d.pages ? "disabled" : "") + ' aria-label="Last">»</button>';
  }

  /* ---- tooltip riwayat Due Date ---- */
  document.addEventListener("mouseover", function (e) {
    var td = e.target.closest && e.target.closest("[data-dh]"), tip = $("#r7Tip");
    if (!td) { if (tip) tip.remove(); return; }
    if (tip && tip.__td === td) return;
    if (tip) tip.remove();
    var h = []; try { h = JSON.parse(td.getAttribute("data-dh")); } catch (x) { /* abaikan */ }
    tip = document.createElement("div"); tip.id = "r7Tip"; tip.className = "r7-tip r7"; tip.__td = td;
    tip.innerHTML = "<b>Due Date BOM history</b>" + h.map(function (x) { return "<div><small>" + esc(x.at) + " WIB</small><span>" + esc(x.from) + " → <b>" + esc(x.to) + "</b></span></div>"; }).join("");
    document.body.appendChild(tip);
    var r = td.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(r.left, window.innerWidth - tip.offsetWidth - 8)) + "px";
    tip.style.top = (r.bottom + tip.offsetHeight + 8 > window.innerHeight ? r.top - tip.offsetHeight - 6 : r.bottom + 6) + "px";
  });

  /* ---- editor comment (per baris + role) ---- */
  var ED = null;
  function compress(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), out = "";
        for (var tries = 0; tries < 4; tries++) {
          var w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
          var c = document.createElement("canvas"); c.width = w; c.height = h;
          var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
          var q = 0.85; out = c.toDataURL("image/jpeg", q);
          while (out.length > 1300000 && q > 0.45) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
          if (out.length <= 1300000) break;
          scale *= 0.7;
        }
        URL.revokeObjectURL(url);
        if (out.length > 1300000) reject(new Error("Image is too large even after compression.")); else resolve(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Could not read this image.")); };
      img.src = url;
    });
  }
  function closeEditor() { var o = $("#r7Ov2"); if (o) o.remove(); document.removeEventListener("paste", onPaste, true); ED = null; }
  function openEditor(obid, team, suffix) {
    closeEditor();
    var scoped = M && M.data && M.data.cellDept;
    var o = document.createElement("div"); o.id = "r7Ov2"; o.className = "r7-ov top";
    o.innerHTML = '<div class="r7-sv r7 wide"><button type="button" class="r7-x sm" id="r7EdX" aria-label="Close">' + IC.close + "</button><h3>Comment · " + esc(team) + '</h3><p class="mu"><b>' + esc(suffix) + "</b> · comment berlaku untuk role + team (department). Tersambung ke MP BOM dan semua pop-up.</p>" +
      '<div id="r7EdBody"><div class="mu">Loading…</div></div></div>';
    document.body.appendChild(o);
    o.addEventListener("mousedown", function (e) { if (e.target === o && !$$("textarea", o).some(function (t) { return t.value !== t.defaultValue; })) closeEditor(); });
    $("#r7EdX", o).addEventListener("click", closeEditor);
    api("comment?" + new URLSearchParams({ obid: obid, team: team, dept: scoped || "" })).then(function (d) {
      if (!$("#r7EdBody")) return;
      if (!d.ok) { $("#r7EdBody").innerHTML = '<div class="r7-warn">' + esc(d.error || "Failed to load.") + "</div>"; return; }
      ED = { obid: obid, team: team, slots: d.slots, imgs: d.slots.map(function (s) { return { keep: s.images.slice(), add: [] }; }), focus: 0 };
      paintEditor();
      document.addEventListener("paste", onPaste, true);
    });
  }
  function paintEditor() {
    var box = $("#r7EdBody"); if (!box || !ED) return;
    box.innerHTML = ED.slots.length ? ED.slots.map(function (s, i) {
      var mem = s.members.map(function (x) { return '<span class="pn' + (x.completed ? " done" : "") + '">' + esc(x.username) + "</span>"; }).join(" ");
      var im = ED.imgs[i], n = im.keep.length + im.add.length;
      var thumbs = im.keep.map(function (id, k) { return '<span class="r7-th"><img src="api/rcx7/img/' + encodeURIComponent(id) + '" alt="image" data-zoom="api/rcx7/img/' + encodeURIComponent(id) + '"/>' + (s.canEdit ? '<button type="button" data-rmk="' + i + ":" + k + '" title="Remove">×</button>' : "") + "</span>"; }).join("") +
        im.add.map(function (u, k) { return '<span class="r7-th new"><img src="' + u + '" alt="new image" data-zoom="' + u + '"/><button type="button" data-rma="' + i + ":" + k + '" title="Remove">×</button></span>'; }).join("");
      var hist = s.history.length ? '<details class="r7-hist"><summary>History (' + s.history.length + ")</summary>" + s.history.map(function (h) { return '<div><small>' + esc(h.by) + " · " + esc(h.at) + "</small> " + (h.del ? '<i class="mu">(comment deleted)</i>' : esc(h.text)) + "</div>"; }).join("") + "</details>" : "";
      return '<div class="r7-slot" data-i="' + i + '"><div class="r7-slh"><b>' + esc(s.deptLabel) + "</b><span>" + mem + "</span></div>" +
        (s.canEdit ? '<textarea maxlength="500" rows="3" data-ta="' + i + '" placeholder="Comment for this role + team…">' + esc(s.__draft != null ? s.__draft : s.latest ? s.latest.text : "") + "</textarea>" : '<div class="r7-ro">' + (s.latest ? esc(s.latest.text) : '<span class="mu">No comment yet.</span>') + "</div>") +
        '<div class="r7-imgs">' + thumbs + (s.canEdit && n < 3 ? '<button type="button" class="r7-btn sm" data-pick="' + i + '">' + IC.img + ' Add image</button><span class="mu">or paste (Ctrl+V) · max 3</span>' : "") + "</div>" +
        '<div class="r7-sf"><span class="mu">' + (s.latest ? esc(s.latest.by) + " · " + esc(s.latest.at) + " WIB" : "") + (s.canEdit ? "" : " · Only members of this role + team (or admin) can write here.") + "</span>" +
        (s.canEdit ? '<span class="r7-sbt">' + (s.latest || s.images.length ? '<button type="button" class="r7-btn sm danger" data-cdel="' + i + '" title="Delete this comment (kept in History)">Delete</button>' : "") + '<button type="button" class="r7-btn dk sm" data-sv="' + i + '">Save</button></span>' : "") + "</div>" + hist + "</div>";
    }).join("") : '<div class="mu">This role is not assigned on this model.</div>';
    box.onclick = function (e) {
      var t = e.target;
      var rk = t.closest("[data-rmk]"); if (rk) { var a = rk.getAttribute("data-rmk").split(":"); ED.imgs[+a[0]].keep.splice(+a[1], 1); keepText(); paintEditor(); return; }
      var ra = t.closest("[data-rma]"); if (ra) { var b = ra.getAttribute("data-rma").split(":"); ED.imgs[+b[0]].add.splice(+b[1], 1); keepText(); paintEditor(); return; }
      var pk = t.closest("[data-pick]"); if (pk) { ED.focus = +pk.getAttribute("data-pick"); pickFile(); return; }
      var z = t.closest("[data-zoom]"); if (z) { window.open(z.getAttribute("data-zoom"), "_blank", "noopener"); return; }
      var dl = t.closest("[data-cdel]"); if (dl) { delSlot(+dl.getAttribute("data-cdel"), dl); return; }
      var sv = t.closest("[data-sv]"); if (sv) saveSlot(+sv.getAttribute("data-sv"), sv);
    };
    box.onfocusin = function (e) { var ta = e.target.closest && e.target.closest("[data-ta]"); if (ta) ED.focus = +ta.getAttribute("data-ta"); };
  }
  function keepText() { $$("#r7EdBody [data-ta]").forEach(function (ta) { ED.slots[+ta.getAttribute("data-ta")].__draft = ta.value; }); }
  function addImage(file) {
    if (!ED) return;
    var i = ED.focus || 0, s = ED.slots[i]; if (!s || !s.canEdit) return;
    var im = ED.imgs[i]; if (im.keep.length + im.add.length >= 3) return toast("Max 3 images per comment.", true);
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return toast("Please use a PNG, JPEG or WebP image.", true);
    compress(file).then(function (u) { keepText(); im.add.push(u); paintEditor(); }).catch(function (e) { toast(e.message, true); });
  }
  function pickFile() { var inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/png,image/jpeg,image/webp"; inp.onchange = function () { if (inp.files && inp.files[0]) addImage(inp.files[0]); }; inp.click(); }
  function onPaste(e) {
    if (!ED) return;
    var items = (e.clipboardData && e.clipboardData.items) || [];
    for (var k = 0; k < items.length; k++) if (items[k].type && items[k].type.indexOf("image/") === 0) { var f = items[k].getAsFile(); if (f) { e.preventDefault(); addImage(f); return; } }
  }
  function delSlot(i, btn) {
    var s = ED.slots[i], t = String((s.latest && s.latest.text) || "").trim();
    if (t.length > 80) t = t.slice(0, 80) + "…";
    if (!confirm("Delete this comment" + (t ? ':\n\n"' + t + '"' : "") + "\n\nIt will disappear from this pop-up, MP BOM and exports. The change stays in History.")) return;
    btn.disabled = true;
    api("comment", { method: "POST", body: { obid: ED.obid, team: s.team, department: s.department, text: "", keep: [], add: [], del: true } }).then(function (r) {
      btn.disabled = false;
      if (!r.ok) return toast(r.error || "Failed to delete.", true);
      toast("Comment deleted."); closeEditor(); if (M) fetchList();
    });
  }
  function saveSlot(i, btn) {
    var s = ED.slots[i], ta = $('#r7EdBody [data-ta="' + i + '"]'), im = ED.imgs[i];
    btn.disabled = true;
    api("comment", { method: "POST", body: { obid: ED.obid, team: s.team, department: s.department, text: ta ? ta.value : "", keep: im.keep, add: im.add } }).then(function (r) {
      btn.disabled = false;
      if (!r.ok) return toast(r.error || "Failed to save.", true);
      toast("Comment saved."); closeEditor(); if (M) fetchList();
    });
  }

  /* ---- Bulk Comment ---- */
  var BC = null;
  function closeBulk() { var o = $("#r7Ov3"); if (o) o.remove(); BC = null; }
  function openBulk() {
    closeBulk();
    var chk = checkedList();
    BC = { target: chk.length ? "checked" : "all", pair: "", mode: "skip", seq: 0, t: null, prev: null };
    var o = document.createElement("div"); o.id = "r7Ov3"; o.className = "r7-ov top";
    o.innerHTML = '<div class="r7-sv r7 wide"><button type="button" class="r7-x sm" id="r7BcX" aria-label="Close">' + IC.close + '</button><h3>Bulk comment</h3><p class="mu">Writes one comment to every selected model where the role + team has <b>not approved yet</b>. You can only write for roles + teams you belong to (admin: any).</p>' +
      '<label>Target</label><div class="r7-radios"><label class="ck"><input type="radio" name="r7bt" value="checked"' + (BC.target === "checked" ? " checked" : "") + (chk.length ? "" : " disabled") + "/> Checked rows (" + chk.length + ')</label><label class="ck"><input type="radio" name="r7bt" value="all"' + (BC.target === "all" ? " checked" : "") + "/> All rows in the current filter (" + nf(M.data ? M.data.total : 0) + ")</label></div>" +
      '<label>Role + Team</label><select id="r7Bp"><option value="">Loading…</option></select>' +
      '<label>Comment</label><textarea id="r7Bt" rows="3" maxlength="500" placeholder="e.g. On leave, complete tomorrow"></textarea>' +
      '<label>If a comment already exists</label><div class="r7-radios"><label class="ck"><input type="radio" name="r7bm" value="skip" checked/> Skip <span class="mu">— fill empty slots only</span></label><label class="ck"><input type="radio" name="r7bm" value="replace"/> Replace <span class="mu">— overwrite the old comment</span></label><label class="ck"><input type="radio" name="r7bm" value="append"/> Append <span class="mu">— add after the old comment with " | "</span></label></div>' +
      '<div class="nt" id="r7Bprev">Pick a role + team and type a comment to see what will be written.</div><div id="r7Blast"></div>' +
      '<div class="r7-sf"><span class="mu" id="r7Bm"></span><span><button type="button" class="r7-btn" id="r7Bc0">Cancel</button> <button type="button" class="r7-btn dk" id="r7Bgo" disabled>Apply</button></span></div></div>';
    document.body.appendChild(o);
    o.addEventListener("mousedown", function (e) { if (e.target === o && !$("#r7Bt").value.trim()) closeBulk(); });
    $("#r7BcX", o).addEventListener("click", closeBulk); $("#r7Bc0", o).addEventListener("click", closeBulk);
    o.addEventListener("change", function (e) {
      if (e.target.name === "r7bt") { BC.target = e.target.value; BC.pair = ""; preview(true); }
      else if (e.target.name === "r7bm") { BC.mode = e.target.value; preview(); }
      else if (e.target.id === "r7Bp") { BC.pair = e.target.value; preview(); }
    });
    $("#r7Bt", o).addEventListener("input", function () { clearTimeout(BC.t); BC.t = setTimeout(preview, 300); });
    $("#r7Bgo", o).addEventListener("click", applyBulk);
    preview(true); loadLast();
  }
  function bulkBody() { return { obids: BC.target === "checked" ? checkedList() : null, pair: BC.pair, mode: BC.mode, text: $("#r7Bt") ? $("#r7Bt").value : "" }; }
  function preview(reloadPairs) {
    if (!BC) return;
    var my = ++BC.seq, go = $("#r7Bgo"); if (go) go.disabled = true;
    api("bulk/preview?" + qs(true), { method: "POST", body: bulkBody() }).then(function (d) {
      if (!BC || my !== BC.seq || !$("#r7Bprev")) return;
      if (!d.ok) { $("#r7Bprev").innerHTML = '<span class="bad">' + esc(d.error || "Failed.") + "</span>"; return; }
      var sel = $("#r7Bp");
      if (reloadPairs || sel.options.length <= 1) {
        if (!BC.pair && d.pairs.length) {
          var pref = M && M.data && M.data.cellDept ? d.pairs.filter(function (p) { return (p.department || "(none)") === M.data.cellDept || p.department === M.data.cellDept; }) : [];
          BC.pair = (pref[0] || d.pairs[0]).pair; preview(); 
        }
        sel.innerHTML = d.pairs.length ? d.pairs.map(function (p) { return '<option value="' + esc(p.pair) + '"' + (p.pair === BC.pair ? " selected" : "") + ">" + esc(p.teamLabel + " · " + p.deptLabel) + " (" + p.slots + " pending)</option>"; }).join("") : '<option value="">No pending role + team you can write in this selection</option>';
      }
      BC.prev = d;
      var h = "<b>" + nf(d.rows) + "</b> model(s) in target";
      if (d.pair) {
        h += " · <b>" + nf(d.slots) + "</b> pending slot(s)";
        if (!d.hasText) h += '<br/><span class="mu">Type a comment to see what will be written.</span>';
        else {
          h += '<br/>Will write <b class="ok">' + nf(d.willWrite) + "</b> comment(s)";
          var sk = []; if (d.skip.exists) sk.push(nf(d.skip.exists) + " already have a comment"); if (d.skip.same) sk.push(nf(d.skip.same) + " already contain this text"); if (d.skip.tooLong) sk.push(nf(d.skip.tooLong) + " would exceed 500 characters");
          if (sk.length) h += " · skipped: " + sk.join(", ");
          if (d.overLimit) h += '<div class="bad">More than ' + nf(d.limit) + " comments in one action. Narrow the filter first.</div>";
        }
      }
      $("#r7Bprev").innerHTML = h;
      if (go) go.disabled = !(d.pair && d.hasText && d.willWrite > 0 && !d.overLimit);
    });
  }
  function applyBulk() {
    var d = BC && BC.prev; if (!d || !d.willWrite) return;
    if (!confirm("Write this comment to " + d.willWrite + " slot(s)?\n\n\"" + $("#r7Bt").value.trim() + "\"\n\nYou can undo it afterwards (your last bulk comment, within 24 hours).")) return;
    var go = $("#r7Bgo"); go.disabled = true; go.textContent = "Saving…";
    api("bulk/apply?" + qs(true), { method: "POST", body: bulkBody() }).then(function (r) {
      if (!r.ok) { toast(r.error || "Failed to save.", true); go.textContent = "Apply"; preview(); return; }
      closeBulk(); toast("Bulk comment saved: " + r.written + " comment(s)."); if (M) { M.checked = {}; fetchList(); }
    });
  }
  function loadLast() {
    api("bulk/last").then(function (d) {
      var box = $("#r7Blast"); if (!box) return;
      var l = d && d.ok ? d.last : null; if (!l) { box.innerHTML = ""; return; }
      var t = String(l.text || ""); if (t.length > 70) t = t.slice(0, 70) + "…";
      box.innerHTML = '<div class="r7-last"><span>Your last bulk comment: “<b>' + esc(t) + "</b>” · " + esc(l.team) + " · " + esc(l.dept) + " · " + nf(l.written) + " comment(s) · " + esc(l.at) + ' WIB</span><button type="button" class="r7-btn sm" id="r7Bundo">Undo</button></div>';
      $("#r7Bundo").addEventListener("click", function () {
        if (!confirm("Undo your last bulk comment (" + l.written + " comment(s))? They will be removed.")) return;
        api("bulk/undo", { method: "POST", body: {} }).then(function (r) {
          if (!r.ok) return toast(r.error || "Undo failed.", true);
          toast("Undone: " + r.removed + " comment(s) removed."); loadLast(); preview(); if (M) fetchList();
        });
      });
    });
  }

  /* ---- Task Filter (preset) ---- */
  var presets = [];
  function loadPresetCount() { return api("presets?page=" + S.page).then(function (d) { if (!M) return; presets = d && d.ok ? d.items : []; var n = $("#r7TfN"); if (n) { n.textContent = presets.length; n.hidden = !presets.length; } }); }
  function descr(f) {
    var a = [], d = f.dash || {};
    if (d.scope && d.scope !== "all") a.push("Model: " + d.scope); if (d.myear && d.myear !== "all") a.push("Year: " + d.myear); if (d.wk) a.push("Tables: " + (d.wk < 0 ? "last week" : "next week"));
    if (d.teamQ) a.push("Team search: " + d.teamQ); if (d.picDept) a.push("PIC team: " + d.picDept); if (d.picKey) a.push("PIC: " + d.picKey); if (d.picQ) a.push("PIC search: " + d.picQ);
    if (f.status) a.push("Status: " + f.status); if (f.periods) a.push("Period: " + f.periods); if (f.compose) a.push("Compose: " + f.compose); if (f.q) a.push("Search: " + f.q); if (f.dept) a.push("Team: " + f.dept); if (f.pic) a.push("PIC: " + f.pic);
    return a.join(" | ") || "(no filter)";
  }
  function openPresets(anchor) {
    var old = $("#r7Pop"); if (old) { old.remove(); return; }
    loadPresetCount().then(function () {
      if (!M) return;
      var p = document.createElement("div"); p.id = "r7Pop"; p.className = "r7-pop r7";
      p.innerHTML = '<b>Task Filter</b> <span class="mu">(' + presets.length + ')</span><div class="pl">' + (presets.length ? presets.map(function (x) {
        var left = x.expiresAt ? Math.max(0, Math.ceil((Date.parse(x.expiresAt) - Date.now()) / 86400000)) : null;
        return '<div class="pi"><div><b>' + esc(x.name) + "</b><small>" + (x.shared ? "shared" : "private") + " · " + esc(x.by) + (left != null ? " · " + left + " day(s) left" : "") + "</small><small>" + esc(descr(x.filters)) + '</small></div><div><button type="button" class="r7-lk" data-ap="' + x.id + '">Use</button>' + (x.mine ? '<button type="button" class="r7-lk bad" data-del="' + x.id + '">Delete</button>' : "") + "</div></div>";
      }).join("") : '<div class="mu">No saved Task Filter yet. Set the filters, then click "Save filter".</div>') + "</div>";
      document.body.appendChild(p);
      var r = anchor.getBoundingClientRect(), w = p.offsetWidth;
      p.style.left = Math.max(10, Math.min(r.left, window.innerWidth - w - 12)) + "px"; p.style.top = (r.bottom + 6) + "px";
      p.addEventListener("click", function (e) {
        var a = e.target.closest("[data-ap]"), x = e.target.closest("[data-del]");
        if (a) { var it = presets.filter(function (z) { return z.id === a.getAttribute("data-ap"); })[0]; if (it) { applyPreset(it.filters || {}); p.remove(); toast("Task Filter applied: " + it.name); } }
        if (x) { if (!confirm("Delete this Task Filter?")) return; api("presets?id=" + encodeURIComponent(x.getAttribute("data-del")), { method: "DELETE" }).then(function (r2) { p.remove(); if (!r2.ok) return toast(r2.error || "Failed.", true); loadPresetCount(); }); }
      });
    });
  }
  function applyPreset(f) {
    M.status = (f.status || "").split(",").filter(Boolean); M.periods = (f.periods || "").split(",").filter(Boolean); M.compose = f.compose || ""; M.q = f.q || "";
    if (f.dept) M.dept = f.dept; if (f.pic) M.pic = f.pic;
    $("#r7Q").value = M.q; M.pageNo = 1; paintChips();
    var d = f.dash, dashChanged = false;
    if (d) {
      ["scope", "myear"].forEach(function (k) { if (d[k] && S[k] !== d[k]) { S[k] = d[k]; dashChanged = true; } });
      if (typeof d.wk === "number" && S.wk !== d.wk) { S.wk = d.wk; dashChanged = true; }
      S.teamQ = d.teamQ || ""; S.picQ = d.picQ || ""; S.picDept = d.picDept || ""; S.picKey = d.picKey || "";
      save();
      if (dashChanged) load(); else if (S.data) { refreshFlt("team"); refreshFlt("pic"); }
    }
    fetchList();
  }
  document.addEventListener("click", function (e) { var p = $("#r7Pop"); if (p && !p.contains(e.target) && !e.target.closest("#r7Tf")) p.remove(); });
  function openSave() {
    var f = { status: M.status.join(","), periods: M.periods.join(","), compose: M.compose, q: M.q, dept: M.dept, pic: M.pic,
      dash: { scope: S.scope, myear: S.myear, wk: S.wk, teamQ: S.teamQ, picQ: S.picQ, picDept: S.picDept, picKey: S.picKey } };
    var o = document.createElement("div"); o.id = "r7Ov2"; o.className = "r7-ov top";
    o.innerHTML = '<div class="r7-sv r7"><h3>Save filter (Task Filter)</h3><p class="mu">Saves the pop-up filters <b>and</b> the dashboard filters (Development Year, Model, week, Team/PIC filters).</p><label>Name *</label><input type="text" id="r7Sn" maxlength="80" placeholder="e.g. Delay this week - Packaging"/>' +
      '<label>Active filter</label><div class="nt">' + esc(descr(f)) + '</div><label class="ck"><input type="checkbox" id="r7Ss"/> Share with all users (expires automatically after 14 days)</label><div class="r7-sf"><span class="mu" id="r7Sm"></span><span><button type="button" class="r7-btn" id="r7Sc">Cancel</button> <button type="button" class="r7-btn dk" id="r7Sg">Save</button></span></div></div>';
    document.body.appendChild(o);
    $("#r7Sn", o).focus();
    $("#r7Sc", o).addEventListener("click", function () { o.remove(); });
    o.addEventListener("mousedown", function (e) { if (e.target === o) o.remove(); });
    $("#r7Sg", o).addEventListener("click", function () {
      var name = $("#r7Sn", o).value.trim(); if (!name) { $("#r7Sm", o).textContent = "Name is required."; return; }
      api("presets", { method: "POST", body: { name: name, page: S.page, filters: f, shared: $("#r7Ss", o).checked } }).then(function (d) { if (!d.ok) { $("#r7Sm", o).textContent = d.error || "Failed to save."; return; } o.remove(); toast("Filter saved: " + name); loadPresetCount(); });
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && $("#r7Flt")) { closeFlt(); return; }
    if (e.key === "Enter" && e.target && e.target.closest && e.target.closest("#r7Flt")) { closeFlt(); return; }
    if (e.key === "Escape") {
      if ($("#r7Ov3")) { if (!$("#r7Bt").value.trim()) closeBulk(); return; }
      var s = $("#r7Ov2"); if (s) { if (!$$("textarea", s).some(function (t) { return t.value !== t.defaultValue; })) { closeEditor(); s.remove(); } return; }
      var p = $("#r7Pop"); if (p) { p.remove(); return; } if (M) closeModal(); return;
    }
    if ((e.key === "Enter" || e.key === " ") && e.target && e.target.matches && e.target.matches(".r7-card[data-week]")) { e.preventDefault(); pickWeek(+e.target.getAttribute("data-week")); }
  });

  /* ------------------------------------------------------------------ events halaman */
  function pickWeek(w) { if (S.wk === w) return; S.wk = w; load(); }
  document.addEventListener("click", function (e) {
    var root = $("#dashRoot"); if (!root || !root.contains(e.target)) return;
    var g = e.target.closest("[data-g]");
    if (g) { var k = g.getAttribute("data-g"), v = g.getAttribute("data-v"); if (S[k] === v) return; S[k] = v; save(); load(); return; }
    var c = e.target.closest("[data-card]");
    if (c) { openModal({ origin: c.getAttribute("data-card") }); return; }
    var x = e.target.closest("[data-ex]");
    if (x) {
      var kind = x.getAttribute("data-ex"), key = x.getAttribute("data-k"), name = x.getAttribute("data-n"), wn = S.data.week.name + " (" + S.data.week.label + ")";
      openModal(kind === "dept" ? { origin: "dept", dept: key, title: name, sub: "Roles of this team only · " + wn } : { origin: "pic", pic: key, title: name, sub: (x.getAttribute("data-d") || "") + " · " + wn });
      return;
    }
    var w = e.target.closest(".r7-card[data-week]");
    if (w) pickWeek(+w.getAttribute("data-week"));
  });
  document.addEventListener("change", function (e) {
    if (!S.data || !e.target) return;
    if (e.target.id === "r7PicDept") { S.picDept = e.target.value; S.picKey = ""; $("#r7PicKey").innerHTML = picOptions(S.data); refreshFlt("pic"); }
    else if (e.target.id === "r7PicKey") { S.picKey = e.target.value; refreshFlt("pic"); }
  });
  document.addEventListener("input", function (e) {
    if (!S.data || !e.target) return;
    if (e.target.id === "r7TeamQ") { S.teamQ = e.target.value.trim(); refreshFlt("team"); }
    else if (e.target.id === "r7PicQ") { S.picQ = e.target.value.trim(); refreshFlt("pic"); }
  });

  window.__bcprcDashboardShow = function () { load(); };
  window.__bcprcDashboardRefresh = function () { if (S.loaded) load(); };
})();
