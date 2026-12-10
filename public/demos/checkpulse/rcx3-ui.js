/* rcx3-ui.js - [BCPRC v3] UI: filter Status/Periode/Task Filter di MP & Dev BOM, comment per Team+Role,
   menu Report Center (report builder, Region Mapping, Model Year, Settings). Memakai global app.js: state, load, buildHeader. */
(function () {
  "use strict";
  if (window.__x3) return;
  var X = (window.__x3 = {});
  var ST = { isAdmin: false, me: null, settings: null, slots: {}, presets: [], tpl: null, tab: "report", shell: false, R: { page: "mp", scope: "B2C_RC", year: "", myear: [] }, rep: null, years: [], yearInfo: null, drag: null };
  var STATUS = [["working", "Working"], ["delay", "Delay"], ["complete", "Complete"]];
  var PERIOD = [["before", "Before this week"], ["last", "Last week"], ["this", "This week"], ["next", "Next week"], ["upcoming", "Upcoming"]];
  var SCOPES = [["B2B_HQ", "B2B HQ"], ["B2C_HQ", "B2C HQ"], ["B2B_RC", "B2B RC"], ["B2C_RC", "B2C RC"]];
  var BLOCK_LABEL = { kpi: "KPI Summary (This Week)", matrix: "Weekly Matrix (Model x Region x Minggu)", remain: "Remain Unfinished per Team + Diff", issue: "This Week Issue", comments: "Comment per Tim", detail: "Detail List (sheet Detail)" };
  var SVG_BUBBLE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/></svg>';

  /* ---------------- util ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function nf(n) { return Number(n || 0).toLocaleString("en-US"); }
  function noop() {}
  function api(path, opt) {
    opt = opt || {};
    var init = { method: opt.method || "GET", credentials: "same-origin", headers: { "X-RCX": "1" } };
    if (opt.body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(opt.body); }
    return fetch("api/rcx3/" + path, init).then(function (r) { return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; }); }).catch(function (e) { return { ok: false, error: e.message }; });
  }
  var toastT;
  function toast(msg, bad) {
    var t = $("#x3Toast"); if (!t) { t = document.createElement("div"); t.id = "x3Toast"; document.body.appendChild(t); }
    t.className = "x3-toast" + (bad ? " bad" : ""); t.textContent = msg; t.style.display = "";
    clearTimeout(toastT); toastT = setTimeout(function () { t.style.display = "none"; }, bad ? 6000 : 2800);
  }
  function closeModal() { var o = $("#x3Modal"); if (o) o.remove(); }
  function modal(html, cls) {
    closeModal();
    var o = document.createElement("div"); o.id = "x3Modal"; o.className = "x3-overlay";
    o.innerHTML = '<div class="x3-modal ' + (cls || "") + '"><button type="button" class="x3-x" aria-label="Close">&times;</button>' + html + "</div>";
    document.body.appendChild(o);
    o.addEventListener("mousedown", function (e) { if (e.target !== o) return; var ta = $("textarea", o); if (ta && ta.value.trim() && ta.getAttribute("data-keep") === "1") return; closeModal(); });
    $(".x3-x", o).addEventListener("click", closeModal);
    return o.firstChild;
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeModal(); closePop(); } });
  function closePop() { var p = $("#x3Pop"); if (p) p.remove(); }
  function popAt(anchor, html) {
    closePop();
    var p = document.createElement("div"); p.id = "x3Pop"; p.className = "x3-pop"; p.innerHTML = html; document.body.appendChild(p);
    var r = anchor.getBoundingClientRect(), left = r.left + window.scrollX, w = p.offsetWidth;
    if (left + w > window.scrollX + window.innerWidth - 12) left = window.scrollX + window.innerWidth - w - 12;
    p.style.left = Math.max(10, left) + "px"; p.style.top = r.bottom + window.scrollY + 6 + "px";
    return p;
  }
  document.addEventListener("click", function (e) { var p = $("#x3Pop"); if (p && !p.contains(e.target) && !e.target.closest("[data-x3pop]")) closePop(); });
  function cookie(n) { var m = document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)")); return m ? decodeURIComponent(m[1]) : ""; }
  function download(path, body, fname) {
    return fetch("api/rcx3/" + path, { method: "POST", credentials: "same-origin", headers: { "X-RCX": "1", "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(j.error || "HTTP " + r.status); });
      return r.blob();
    }).then(function (b) { var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = fname; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); });
  }

  /* ---------------- settings (warna, mode polos) ---------------- */
  function applySettings(s) {
    ST.settings = s; var r = document.documentElement;
    r.style.setProperty("--x3-working", s.colors.working); r.style.setProperty("--x3-release", s.colors.release); r.style.setProperty("--x3-delay", s.colors.delay);
    r.setAttribute("data-x3-colors", "1"); r.setAttribute("data-x3-plain", s.plain ? "1" : "0"); r.setAttribute("data-x3-nobubble", s.hideRowBubble ? "1" : "0");
  }
  function loadSettings() { return api("settings").then(function (d) { if (d && d.ok) { ST.isAdmin = !!d.isAdmin; applySettings(d.settings); } return d; }); }

  /* ---------------- bar filter MP / Dev BOM ---------------- */
  function hasState() { return typeof state !== "undefined" && state && state.f; }
  function csvOf(k) { return hasState() && state.f[k] ? String(state.f[k]).split(",").filter(Boolean) : []; }
  function chips(group, items, cls) {
    var cur = csvOf(group);
    return items.map(function (it) { return '<button type="button" class="x3-chip ' + (cls ? cls + it[0] : "") + (cur.indexOf(it[0]) >= 0 ? " on" : "") + '" data-g="' + group + '" data-k="' + it[0] + '">' + esc(it[1]) + "</button>"; }).join("");
  }
  function barHtml() {
    return '<span class="x3-lbl">Status</span><span class="x3-chips" id="x3St">' + chips("fStatus", STATUS, "s-") + "</span>" +
      '<span class="x3-lbl">Period (Due Date BOM)</span><span class="x3-chips" id="x3Pr">' + chips("fPeriod", PERIOD) + "</span>" +
      '<span class="x3-sp"></span><button type="button" class="x3-btn" data-a="presets" data-x3pop="1">Task Filter<i class="x3-badge" id="x3PresetN" style="display:none">0</i></button>' +
      '<button type="button" class="x3-btn" data-a="savef">Save filter</button>';
  }
  function paintBar() {
    var b = $("#x3Bar"); if (!b || !hasState()) return;
    $("#x3St", b).innerHTML = chips("fStatus", STATUS, "s-"); $("#x3Pr", b).innerHTML = chips("fPeriod", PERIOD);
  }
  function reload() { state.n = 1; if (typeof buildHeader === "function") buildHeader(); if (typeof load === "function") load(); }
  function mountBar(tries) {
    if ($("#x3Bar")) return;
    var anchor = $(".scope-tabbar");
    if (!anchor) { if (tries < 100) setTimeout(function () { mountBar(tries + 1); }, 300); return; }
    var b = document.createElement("div"); b.id = "x3Bar"; b.className = "x3-bar"; b.innerHTML = barHtml();
    anchor.parentNode.insertBefore(b, anchor.nextSibling);
    b.addEventListener("click", function (e) {
      var c = e.target.closest(".x3-chip");
      if (c) {
        var g = c.getAttribute("data-g"), k = c.getAttribute("data-k"), cur = csvOf(g), i = cur.indexOf(k);
        if (i >= 0) cur.splice(i, 1); else cur.push(k);
        if (cur.length) state.f[g] = cur.join(","); else delete state.f[g];
        paintBar(); reload(); return;
      }
      var a = e.target.closest("[data-a]"); if (!a) return;
      if (a.getAttribute("data-a") === "presets") openPresets(a);
      if (a.getAttribute("data-a") === "savef") openSave();
    });
    loadPresetCount();
  }
  function describe(f) {
    var names = { fStatus: "Status", fPeriod: "Period", fMyear: "Year", fSuffix: "Model", fChangeNo: "Change No", fState: "Change State", gsearch: "Search", fScope: "Scope" };
    return Object.keys(f).filter(function (k) { return k !== "sortBy" && k !== "sortDir"; }).map(function (k) { return (names[k] || k.replace(/^f/, "")) + ": " + f[k]; }).join(" | ") || "(tidak ada filter)";
  }
  function currentFilters() {
    var f = {}; Object.keys(state.f).forEach(function (k) { if (state.f[k]) f[k] = String(state.f[k]); });
    f.fScope = state.scope; var s = $("#search"); if (s && s.value) f.gsearch = s.value; return f;
  }
  function loadPresetCount() {
    return api("presets?page=" + (hasState() ? state.page : "mp")).then(function (d) {
      if (!d || !d.ok) return; ST.presets = d.items || []; var n = $("#x3PresetN"); if (n) { n.textContent = ST.presets.length; n.style.display = ST.presets.length ? "" : "none"; }
    });
  }
  function openSave() {
    var f = currentFilters(), act = Object.keys(f).filter(function (k) { return k !== "fScope"; }).length;
    var m = modal('<h3>Save filter (Task Filter)</h3><div class="x3-mute">Filter yang sedang aktif akan disimpan dan bisa dipakai lagi dengan 1 klik.</div>' +
      '<label class="x3-l">Nama *</label><input type="text" id="x3Pn" maxlength="80" placeholder="mis. Delay minggu ini - OLED"/>' +
      '<label class="x3-l">Filter aktif</label><div class="x3-note" id="x3Pd">' + esc(describe(f)) + "</div>" + (act ? "" : '<div class="x3-warn">Belum ada filter aktif selain tab scope.</div>') +
      '<label class="x3-l" style="text-transform:none;letter-spacing:0"><input type="checkbox" id="x3Ps"/> Bagikan ke semua user (kedaluwarsa otomatis 14 hari)</label>' +
      '<div class="x3-foot"><span></span><span><button type="button" class="x3-btn" id="x3Pc">Cancel</button> <button type="button" class="x3-btn pri" id="x3Pg">Save</button></span></div>');
    $("#x3Pn", m).focus(); $("#x3Pc", m).addEventListener("click", closeModal);
    $("#x3Pg", m).addEventListener("click", function () {
      var name = $("#x3Pn", m).value.trim(); if (!name) return toast("Nama wajib diisi.", true);
      api("presets", { method: "POST", body: { name: name, page: state.page, filters: f, shared: $("#x3Ps", m).checked } }).then(function (d) {
        if (!d.ok) return toast(d.error || "Gagal menyimpan.", true); closeModal(); toast("Filter tersimpan: " + name); loadPresetCount();
      });
    });
  }
  function openPresets(anchor) {
    api("presets?page=" + state.page).then(function (d) {
      if (!d.ok) return toast(d.error || "Gagal memuat.", true);
      ST.presets = d.items || [];
      var h = '<b>Task Filter</b> <span class="x3-mute">(' + ST.presets.length + ")</span><div style=\"margin-top:8px\">" + (ST.presets.length ? ST.presets.map(function (p) {
        var left = p.expiresAt ? Math.max(0, Math.ceil((Date.parse(p.expiresAt) - Date.now()) / 86400000)) : null;
        return '<div class="x3-pi"><div><b>' + esc(p.name) + "</b><small>" + (p.shared ? "dibagikan" : "pribadi") + " &middot; " + esc(p.by) + (left != null ? " &middot; " + left + " hari lagi" : "") + "</small><br/><small>" + esc(describe(p.filters)) + "</small></div><div><button type=\"button\" class=\"x3-btn pri\" data-ap=\"" + esc(p.id) + '">Apply</button>' + (p.mine || ST.isAdmin ? ' <button type="button" class="x3-link bad" data-del="' + esc(p.id) + '">Delete</button>' : "") + "</div></div>";
      }).join("") : '<div class="x3-mute">Belum ada Task Filter. Atur filter lalu klik "Save filter".</div>') + "</div>";
      var pop = popAt(anchor, h);
      pop.addEventListener("click", function (e) {
        var a = e.target.closest("[data-ap]"), x = e.target.closest("[data-del]");
        if (a) { var p = ST.presets.filter(function (z) { return z.id === a.getAttribute("data-ap"); })[0]; if (p) { applyPreset(p); closePop(); } }
        if (x) { if (!confirm("Hapus Task Filter ini?")) return; api("presets?id=" + encodeURIComponent(x.getAttribute("data-del")), { method: "DELETE" }).then(function (r) { if (!r.ok) return toast(r.error || "Gagal.", true); closePop(); loadPresetCount(); toast("Dihapus."); }); }
      });
    });
  }
  function applyPreset(p) {
    var f = p.filters || {}; state.f = {};
    Object.keys(f).forEach(function (k) { if (/^f[A-Za-z0-9]+$/.test(k) && k !== "fScope") state.f[k] = String(f[k]); });
    if (f.fScope && SCOPES.some(function (s) { return s[0] === f.fScope; })) state.scope = f.fScope;
    if (f.sortBy) { state.sortBy = f.sortBy; state.sortDir = f.sortDir === "asc" ? "asc" : "desc"; }
    var s = $("#search"); if (s) s.value = f.gsearch || "";
    $$("#scopeTabs button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-v") === state.scope); });
    if (typeof updateScopeHint === "function") updateScopeHint();
    paintBar(); reload(); toast("Task Filter dipakai: " + p.name);
  }

  /* ---------------- comment per Team + Role ---------------- */
  function decorate() {
    var tds = $$("#body td[data-x3-obid]"); if (!tds.length) return;
    var seen = {}, obids = []; tds.forEach(function (td) { var o = td.getAttribute("data-x3-obid"); if (o && !seen[o]) { seen[o] = 1; obids.push(o); } });
    api("comments/slots", { method: "POST", body: { obids: obids } }).then(function (d) { if (d && d.ok) { ST.slots = d.slots || {}; paintIcons(); } });
    paintIcons();
  }
  function paintIcons() {
    $$("#body td[data-x3-obid]").forEach(function (td) {
      var names = $(".names", td); if (!names) return;
      var o = td.getAttribute("data-x3-obid"), t = td.getAttribute("data-x3-team"), txt = ST.slots[o] && ST.slots[o][t], b = $(".x3-cm", names);
      if (!b) { b = document.createElement("button"); b.type = "button"; b.className = "x3-cm"; b.innerHTML = SVG_BUBBLE; names.appendChild(b); }
      b.classList.toggle("has", !!txt); b.title = txt ? txt.join("\n") : "Tulis comment untuk role/team ini";
    });
  }
  function mountBody(tries) {
    var body = $("#body"); if (!body) { if (tries < 100) setTimeout(function () { mountBody(tries + 1); }, 300); return; }
    if (body.getAttribute("data-x3")) return; body.setAttribute("data-x3", "1");
    body.addEventListener("click", function (e) {
      var b = e.target.closest(".x3-cm"); if (!b) return; e.stopPropagation();
      var td = b.closest("td"); openThread(td.getAttribute("data-x3-obid"), td.getAttribute("data-x3-team"), b.closest("tr"));
    });
  }
  function openThread(obid, team, tr) {
    var m = modal('<h3>Comment role &amp; team</h3><div class="x3-mute" id="x3Th">Memuat&hellip;</div><div id="x3Sl"></div>', "wide");
    api("comments/team?obid=" + encodeURIComponent(obid) + "&team=" + encodeURIComponent(team)).then(function (d) {
      if (!$("#x3Sl", m)) return;
      if (!d.ok) { $("#x3Th", m).textContent = d.error || "Gagal memuat."; return; }
      $("#x3Th", m).innerHTML = "<b>" + esc(d.suffix) + "</b> &middot; comment berlaku untuk <b>role</b> (kolom: HW, Mechanical, ...) + <b>team</b> (department) &mdash; semua anggota role + team yang sama bisa menulis atas nama mereka.";
      $("#x3Sl", m).innerHTML = d.slots.length ? d.slots.map(function (s, i) {
        var mem = s.members.map(function (x) { return x.completed ? "<s>" + esc(x.name) + "</s>" : esc(x.name); }).join(", ");
        var hist = s.history.length ? "<details><summary class=\"x3-meta\">Riwayat (" + s.history.length + ")</summary>" + s.history.map(function (h) { return '<div class="x3-meta">' + esc(h.by) + " &middot; " + esc(String(h.at || "").slice(0, 16).replace("T", " ")) + ": " + esc(h.text) + "</div>"; }).join("") + "</details>" : "";
        return '<div class="x3-slot" data-i="' + i + '"><h4>' + esc(s.teamLabel) + " &middot; " + esc(s.deptLabel) + '</h4><div class="x3-mem">' + mem + "</div>" +
          (s.canEdit ? '<textarea maxlength="500" data-keep="1" rows="3" placeholder="Comment untuk role + team ini...">' + esc(s.latest ? s.latest.text : "") + '</textarea><div class="x3-foot"><span class="x3-meta">' + (s.latest ? esc(s.latest.by) + " &middot; " + esc(String(s.latest.at || "").slice(0, 16).replace("T", " ")) + " &middot; " : "") + 'kosongkan lalu Save untuk menghapus</span><button type="button" class="x3-btn pri" data-sv="' + i + '">Save</button></div>'
            : '<div>' + (s.latest ? esc(s.latest.text) + '<div class="x3-meta">' + esc(s.latest.by) + " &middot; " + esc(String(s.latest.at || "").slice(0, 16).replace("T", " ")) + "</div>" : '<span class="x3-mute">Belum ada comment.</span>') + '</div><div class="x3-note">Hanya anggota role + team ini (atau admin) yang bisa menulis.</div>') + hist + "</div>";
      }).join("") : '<div class="x3-mute">Tidak ada role ini pada model tersebut.</div>';
      $("#x3Sl", m).addEventListener("click", function (e) {
        var b = e.target.closest("[data-sv]"); if (!b) return; var i = +b.getAttribute("data-sv"), s = d.slots[i], ta = $(".x3-slot[data-i='" + i + "'] textarea", m);
        b.disabled = true;
        api("comments/team", { method: "POST", body: { obid: obid, team: s.team, department: s.department, text: ta.value } }).then(function (r) {
          b.disabled = false; if (!r.ok) return toast(r.error || "Gagal menyimpan.", true);
          toast("Comment tersimpan."); closeModal();
          api("comments/slots", { method: "POST", body: { obids: [obid] } }).then(function (z) { if (z.ok) { if (z.slots[obid]) ST.slots[obid] = z.slots[obid]; else delete ST.slots[obid]; paintIcons(); } });
        });
      });
    });
  }

  /* hook: respons /api/dashboard -> sinkronkan chip + ikon comment */
  var _fetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var p = _fetch(input, init);
    try { var url = typeof input === "string" ? input : (input && input.url) || ""; if (/(^|\/)api\/dashboard\?/.test(url)) p.then(function (res) { res.clone().json().then(function () { setTimeout(function () { paintBar(); decorate(); }, 60); }).catch(noop); }).catch(noop); } catch (e) { /* jangan ganggu request */ }
    return p;
  };

  /* ================= REPORT CENTER ================= */
  function shellHtml() {
    return '<div class="pic-head"><div><h2>Report Center</h2><div class="sub">Report progres BOM (seperti email Status BOM), mapping region &amp; model year, dan pengaturan tampilan. Hanya <b>admin</b> yang bisa mengubah template &amp; pengaturan.</div></div></div>' +
      '<div class="x3-tabs" id="x3Tabs"><button data-t="report" class="on">Report</button><button data-t="mapping">Region Mapping</button><button data-t="year">Model Year</button><button data-t="settings">Settings</button></div>' +
      '<div id="x3-t-report"></div><div id="x3-t-mapping" hidden></div><div id="x3-t-year" hidden></div><div id="x3-t-settings" hidden></div>';
  }
  function renderCenter() {
    var root = $("#rcx3Root"); if (!root) return;
    if (!ST.shell) {
      ST.shell = true; root.innerHTML = shellHtml();
      $("#x3Tabs", root).addEventListener("click", function (e) { var b = e.target.closest("button[data-t]"); if (b) showTab(b.getAttribute("data-t")); });
      root.addEventListener("click", centerClick); root.addEventListener("change", centerChange);
      root.addEventListener("dragstart", dragStart); root.addEventListener("dragover", dragOver); root.addEventListener("drop", dragDrop); root.addEventListener("dragend", function () { var c = $("#x3Canvas"); if (c) c.classList.remove("over"); });
    }
    loadSettings().then(function () { showTab(ST.tab); });
  }
  function showTab(t) {
    ST.tab = t;
    $$("#x3Tabs button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-t") === t); });
    ["report", "mapping", "year", "settings"].forEach(function (k) { var e = $("#x3-t-" + k); if (e) e.hidden = k !== t; });
    if (t === "report") drawReportTab(); else if (t === "mapping") drawMapping(); else if (t === "year") drawYear(); else drawSettings();
  }
  function adminNote() { return ST.isAdmin ? "" : '<div class="x3-warn">Anda bukan admin: halaman ini hanya bisa dilihat. Minta admin (env BCPRC_ADMINS) untuk mengubah.</div>'; }

  /* ---------- tab Report ---------- */
  function drawReportTab() {
    var host = $("#x3-t-report"); if (!host) return;
    if (!ST.tpl && ST.settings) ST.tpl = JSON.parse(JSON.stringify(ST.settings.template));
    if (!ST.R.inited) { ST.R.inited = true; var c = cookie("bcprc_year"); ST.R.year = c === "all" ? "" : /^\d{4}$/.test(c) ? c : String(new Date().getFullYear()); }
    Promise.all([api("model-year"), fetch("api/rcx/years", { credentials: "same-origin" }).then(function (r) { return r.json(); }).catch(function () { return {}; })]).then(function (z) {
      ST.yearInfo = z[0]; ST.years = (z[1] && z[1].years) || [];
      var yo = '<option value="">All years</option>' + ST.years.map(function (y) { return '<option value="' + y + '"' + (String(y) === ST.R.year ? " selected" : "") + ">" + y + "</option>"; }).join("");
      var my = ((ST.yearInfo && ST.yearInfo.byYear) || []).map(function (y) { return y.year; }).concat(["-"]);
      host.innerHTML = '<div class="x3-card x3-form"><h3>Filter report</h3><div class="x3-row">' +
        '<div><label>Page</label><select data-r="page"><option value="mp"' + (ST.R.page === "mp" ? " selected" : "") + '>MP BOM</option><option value="development"' + (ST.R.page === "development" ? " selected" : "") + ">Dev BOM</option></select></div>" +
        '<div><label>Scope</label><select data-r="scope">' + SCOPES.map(function (s) { return '<option value="' + s[0] + '"' + (ST.R.scope === s[0] ? " selected" : "") + ">" + s[1] + "</option>"; }).join("") + "</select></div>" +
        '<div><label>Due Date BOM year</label><select data-r="year">' + yo + "</select></div>" +
        '<div><label>Model Year (HEROS)</label><span class="x3-chips" id="x3Rm">' + my.map(function (y) { return '<button type="button" class="x3-chip' + (ST.R.myear.indexOf(y) >= 0 ? " on" : "") + '" data-my="' + esc(y) + '">' + (y === "-" ? "(tanpa year)" : esc(y)) + "</button>"; }).join("") + "</span></div></div>" +
        '<div class="x3-note">Weekly matrix memakai <b>Due Date BOM</b> (target BOM). Header minggu <b>11/2W</b> = tanggal Senin minggu itu. Kolom Diff membandingkan dengan snapshot hari sebelumnya (disimpan otomatis tiap jam).</div></div>' +
        '<div class="x3-card"><h3>Template report <span class="x3-mute" style="font-weight:400">' + (ST.isAdmin ? "(drag blok untuk mengatur urutan; Save template berlaku untuk semua user &amp; Excel)" : "(ditetapkan admin)") + "</span></h3>" + builderHtml() + "</div>" +
        '<div class="x3-card"><div class="x3-row"><button type="button" class="x3-btn pri" data-a="preview">Preview</button><button type="button" class="x3-btn pri" data-a="export">Export Excel</button><span class="x3-mute" id="x3Rmsg"></span></div><div id="x3Prev" style="margin-top:12px"></div></div>';
    });
  }
  function builderHtml() {
    var t = ST.tpl; if (!t) return '<div class="x3-mute">Memuat&hellip;</div>';
    var used = t.blocks.map(function (b) { return b.type; }), free = Object.keys(BLOCK_LABEL).filter(function (k) { return used.indexOf(k) < 0; });
    var canvas = t.blocks.map(function (b, i) {
      return '<div class="x3-blk' + (b.enabled === false ? " off" : "") + (ST.isAdmin ? "" : " fixed") + '" ' + (ST.isAdmin ? 'draggable="true"' : "") + ' data-blk="' + b.type + '" data-from="c" data-i="' + i + '"><span>' + (ST.isAdmin ? "&#9776; " : "") + esc(BLOCK_LABEL[b.type]) + '</span><span><label><input type="checkbox" data-en="' + i + '" ' + (b.enabled !== false ? "checked" : "") + (ST.isAdmin ? "" : " disabled") + "/> aktif</label>" + (ST.isAdmin ? ' <button type="button" class="x3-link bad" data-rm="' + i + '">&times;</button>' : "") + "</span></div>";
    }).join("") || '<span class="x3-mute">Drag blok ke sini</span>';
    var pal = free.map(function (k) { return '<div class="x3-blk" draggable="true" data-blk="' + k + '" data-from="p"><span>' + esc(BLOCK_LABEL[k]) + "</span></div>"; }).join("") || '<span class="x3-mute">Semua blok sudah dipakai</span>';
    return '<div class="x3-split"><div>' + (ST.isAdmin ? "<b>Blok tersedia</b>" + pal : "") + '<div class="x3-form" style="margin-top:10px"><label>Minggu ke belakang</label><input type="number" min="0" max="8" data-tp="weeksBack" value="' + t.weeksBack + '"' + (ST.isAdmin ? "" : " disabled") + '/><label style="margin-top:8px">Minggu ke depan</label><input type="number" min="0" max="12" data-tp="weeksFwd" value="' + t.weeksFwd + '"' + (ST.isAdmin ? "" : " disabled") + '/><label style="margin-top:8px">Scope KPI</label><select data-tp="kpiScope"' + (ST.isAdmin ? "" : " disabled") + '><option value="thisWeek"' + (t.kpiScope !== "all" ? " selected" : "") + '>Minggu ini</option><option value="all"' + (t.kpiScope === "all" ? " selected" : "") + ">Semua baris filter</option></select></div></div>" +
      '<div><b>Susunan report</b> <span class="x3-mute">(urutan = urutan di preview &amp; Excel)</span><div class="x3-canvas" id="x3Canvas">' + canvas + "</div>" + (ST.isAdmin ? '<div style="margin-top:8px"><button type="button" class="x3-btn" data-a="savetpl">Save template (semua user)</button></div>' : "") + "</div></div>";
  }
  function redrawBuilder() { var c = $("#x3Canvas"); if (!c) return; var card = c.closest(".x3-card"); card.innerHTML = '<h3>Template report <span class="x3-mute" style="font-weight:400">' + (ST.isAdmin ? "(drag blok untuk mengatur urutan; Save template berlaku untuk semua user &amp; Excel)" : "(ditetapkan admin)") + "</span></h3>" + builderHtml(); }
  function dragStart(e) { var b = e.target.closest && e.target.closest("[data-blk]"); if (!b || !ST.isAdmin) return; ST.drag = { type: b.getAttribute("data-blk"), from: b.getAttribute("data-from"), i: +b.getAttribute("data-i") }; try { e.dataTransfer.setData("text/plain", ST.drag.type); e.dataTransfer.effectAllowed = "move"; } catch (_) { /* IE */ } }
  function dragOver(e) { var c = e.target.closest && e.target.closest("#x3Canvas"); if (c && ST.drag) { e.preventDefault(); c.classList.add("over"); } }
  function dragDrop(e) {
    var c = e.target.closest && e.target.closest("#x3Canvas"); if (!c || !ST.drag) return; e.preventDefault(); c.classList.remove("over");
    var kids = $$(".x3-blk", c), at = kids.length;
    for (var i = 0; i < kids.length; i++) { var r = kids[i].getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) { at = i; break; } }
    var bl = ST.tpl.blocks, d = ST.drag; ST.drag = null;
    if (d.from === "p") { if (bl.some(function (b) { return b.type === d.type; })) return; bl.splice(at, 0, { type: d.type, enabled: true }); }
    else { var it = bl.splice(d.i, 1)[0]; bl.splice(d.i < at ? at - 1 : at, 0, it); }
    redrawBuilder();
  }
  function reportBody() { return { page: ST.R.page, scope: ST.R.scope, year: ST.R.year, myear: ST.R.myear, template: ST.isAdmin ? ST.tpl : undefined }; }
  function pct(n, t) { return t ? (100 * n / t).toFixed(1) + "%" : "0%"; }
  function kpiHtml(k) {
    function c(l, n, cls) { return '<div class="x3-kpi ' + cls + '"><b>' + nf(n) + "</b><span>" + l + (cls !== "x3-d" && l !== "Total" ? " &middot; " + pct(n, k.total) : "") + "</span></div>"; }
    return '<div class="x3-kpis">' + c("Working", k.working, "x3-w") + c("Processing", k.processing, "x3-w") + c("Complete", k.complete, "x3-r") + c("Total", k.total, "") + c("Delay", k.delay, "x3-d") + "</div>";
  }
  function matrixHtml(rep) {
    var h = '<div class="x3-scroll"><table class="x3-t"><thead><tr><th rowspan="2">Model</th><th rowspan="2">Region</th>' + rep.cols.map(function (c) { return '<th colspan="3" class="' + (c.current ? "x3-cur" : "") + '">' + esc(c.label) + "</th>"; }).join("") + "</tr><tr>" + rep.cols.map(function () { return '<th class="x3-w">Working</th><th class="x3-w">Process</th><th class="x3-r">Complete</th>'; }).join("") + "</tr></thead><tbody>";
    rep.matrix.forEach(function (m) { h += '<tr><td class="l">' + esc(m.group) + '</td><td class="l">' + esc(m.region) + "</td>" + rep.cols.map(function (c) { var x = m.cells[c.key] || {}; return '<td class="x3-w">' + (x.working || "") + '</td><td class="x3-w">' + (x.processing || "") + '</td><td class="x3-r">' + (x.complete || "") + "</td>"; }).join("") + "</tr>"; });
    h += '<tr><th colspan="2">Total</th>' + rep.cols.map(function (c) { var t = rep.totals[c.key]; return "<th>" + t.working + "</th><th>" + t.processing + "</th><th>" + t.complete + "</th>"; }).join("") + '</tr><tr><th colspan="2">%</th>' + rep.cols.map(function (c) { var t = rep.totals[c.key], s = t.working + t.processing + t.complete; return "<th>" + pct(t.working, s) + "</th><th></th><th>" + pct(t.complete, s) + "</th>"; }).join("") + "</tr></tbody></table></div>";
    return rep.matrix.length ? h : '<div class="x3-mute">Tidak ada model pada filter ini.</div>';
  }
  function remainHtml(rm) {
    var dl = function (d) { return d ? d.slice(5).replace("-", "/") : "-"; };
    return '<div class="x3-scroll"><table class="x3-t"><thead><tr><th>Teams</th><th>Remain Unfinished Role ' + dl(rm.prevDay) + "</th><th>Remain Unfinished Role " + dl(rm.today) + '</th><th class="x3-cur">Diff.</th></tr></thead><tbody>' + rm.rows.map(function (t) {
      var d = t.prev == null ? null : t.now - t.prev;
      return '<tr><td class="l">' + esc(t.label) + "</td><td>" + (t.prev == null ? "-" : t.prev) + "</td><td>" + t.now + '</td><td class="' + (d > 0 ? "x3-up" : d < 0 ? "x3-down" : "") + '">' + (d == null ? "-" : d) + "</td></tr>";
    }).join("") + "</tbody></table></div>" + (rm.rows.some(function (t) { return t.prev == null; }) ? '<div class="x3-note">Snapshot hari sebelumnya belum ada; Diff muncul mulai hari berikutnya.</div>' : "");
  }
  function detailHtml(rep) {
    var cls = { complete: "x3-r", working: "x3-w", processing: "x3-w" };
    return '<div class="x3-scroll" style="max-height:420px"><table class="x3-t"><thead><tr><th>MP Model Suffix</th><th>Group</th><th>Region</th><th>Year</th><th>Due</th><th>Week</th><th>Delay days</th><th>Status</th><th>Change No</th><th>Remain roles</th></tr></thead><tbody>' + rep.detail.map(function (x) {
      return '<tr><td class="l">' + esc(x.suffix) + "</td><td>" + esc(x.group) + "</td><td>" + esc(x.region) + "</td><td>" + esc(x.year || "-") + "</td><td>" + esc(x.due) + "</td><td>" + esc(x.week) + '</td><td class="' + (x.delay ? "x3-d" : "") + '">' + (x.delayDays || "") + '</td><td class="' + (x.delay ? "x3-d" : cls[x.status]) + '">' + esc(x.status) + (x.delay ? " (delay)" : "") + "</td><td>" + esc(x.changeNo) + "</td><td>" + x.remainRoles + "</td></tr>";
    }).join("") + "</tbody></table></div>" + '<div class="x3-note">Tampil ' + rep.detail.length + " dari " + rep.detailTotal + " baris (Excel memuat semua).</div>";
  }
  function commentsHtml(list, total) {
    return list.length ? '<div class="x3-scroll" style="max-height:300px"><table class="x3-t"><thead><tr><th>Model</th><th>Role</th><th>Team (Department)</th><th>Comment</th><th>Oleh</th></tr></thead><tbody>' + list.map(function (c) { return '<tr><td class="l">' + esc(c.model) + '</td><td class="l">' + esc(c.teamLabel) + '</td><td class="l">' + esc(c.deptLabel) + '</td><td class="l" style="white-space:normal">' + esc(c.text) + "</td><td>" + esc(c.by) + "</td></tr>"; }).join("") + "</tbody></table></div>" : '<div class="x3-mute">Belum ada comment pada model di filter ini.</div>';
  }
  function renderReport(d) {
    var rep = d.report, h = '<div class="x3-note"><b>' + esc(d.page) + "</b> &middot; " + esc(d.scope) + " &middot; " + esc(rep.today) + " (" + esc(rep.weekHeaderToday) + ") &middot; " + rep.count + " model</div>";
    rep.template.blocks.forEach(function (b) {
      if (b.enabled === false) return;
      if (b.type === "kpi") h += "<h4>" + BLOCK_LABEL.kpi + "</h4>" + kpiHtml(rep.kpi);
      if (b.type === "matrix") h += "<h4>" + BLOCK_LABEL.matrix + "</h4>" + matrixHtml(rep);
      if (b.type === "remain") h += "<h4>" + BLOCK_LABEL.remain + "</h4>" + remainHtml(rep.remain);
      if (b.type === "issue") h += "<h4>" + BLOCK_LABEL.issue + "</h4><div>" + (esc(rep.issueText) || '<span class="x3-mute">-</span>') + "</div>";
      if (b.type === "comments") h += "<h4>" + BLOCK_LABEL.comments + " (" + rep.commentsTotal + ")</h4>" + commentsHtml(rep.comments, rep.commentsTotal);
      if (b.type === "detail") h += "<h4>" + BLOCK_LABEL.detail + "</h4>" + detailHtml(rep);
    });
    return h;
  }
  function doPreview() {
    var m = $("#x3Rmsg"); if (m) m.textContent = "Memuat..."; $("#x3Prev").innerHTML = "";
    api("report/preview", { method: "POST", body: reportBody() }).then(function (d) { if (m) m.textContent = ""; if (!d.ok) { $("#x3Prev").innerHTML = '<div class="x3-warn">' + esc(d.error || "Gagal.") + "</div>"; return; } ST.rep = d; $("#x3Prev").innerHTML = renderReport(d); });
  }
  function doExport() {
    var m = $("#x3Rmsg"); if (m) m.textContent = "Membuat Excel...";
    download("report/export", reportBody(), "BCPRC_Report_" + new Date().toISOString().slice(0, 10) + ".xlsx").then(function () { if (m) m.textContent = ""; toast("Excel dibuat."); }).catch(function (e) { if (m) m.textContent = ""; toast(e.message, true); });
  }

  /* ---------- tab Region Mapping ---------- */
  var MAP = [];
  function drawMapping() {
    var host = $("#x3-t-mapping"); host.innerHTML = '<div class="x3-mute">Memuat&hellip;</div>';
    api("region").then(function (d) {
      if (!d.ok) { host.innerHTML = '<div class="x3-warn">' + esc(d.error) + "</div>"; return; }
      MAP = d.rows.map(function (r) { return { suffix: r.suffix, region: r.region }; });
      var un = (d.unmapped || []).map(function (u) { return '<span class="x3-chipbtn">' + esc(u.suffix) + " &middot; " + u.models + " model" + (u.mapped ? " (region kosong)" : "") + "</span>"; }).join("");
      host.innerHTML = adminNote() + '<div class="x3-card x3-form"><h3>Region Mapping <span class="x3-mute" style="font-weight:400">buyer suffix (digit 2-3 suffix) &rarr; region</span></h3><div class="x3-row"><div style="flex:1"><input type="text" id="x3Mf" placeholder="filter suffix / region"/></div>' +
        '<button type="button" class="x3-btn" data-a="mapadd"' + (ST.isAdmin ? "" : " disabled") + '>+ Tambah</button><button type="button" class="x3-btn pri" data-a="mapsave"' + (ST.isAdmin ? "" : " disabled") + '>Simpan</button><button type="button" class="x3-btn" data-a="mapsync"' + (ST.isAdmin ? "" : " disabled") + '>Sync dari PRISM</button></div>' +
        '<div class="x3-note">Data awal = mapping PRISM (' + d.rows.length + " suffix). Baris merah = region masih kosong (model tampil tanpa region di report). &quot;Sync dari PRISM&quot; memakai URL PRISM di Settings dan sesi SSO Anda.</div>" + (un ? '<div class="x3-warn">Buyer suffix di data tapi belum ber-region: ' + un + "</div>" : "") +
        '<div class="x3-scroll" style="max-height:48vh;margin-top:8px"><table class="x3-t x3-map"><thead><tr><th>Buyer Suffix</th><th>Region</th><th></th></tr></thead><tbody id="x3Mb"></tbody></table></div></div>';
      paintMap();
    });
  }
  function paintMap() {
    var f = ($("#x3Mf") ? $("#x3Mf").value : "").toLowerCase(), tb = $("#x3Mb"); if (!tb) return;
    tb.innerHTML = MAP.map(function (m, i) { return { m: m, i: i }; }).filter(function (x) { return !f || (x.m.suffix + " " + x.m.region).toLowerCase().indexOf(f) >= 0; }).map(function (x) {
      var dis = ST.isAdmin ? "" : " disabled";
      return '<tr class="' + (x.m.region ? "" : "nor") + '"><td><input type="text" maxlength="4" data-ms="' + x.i + '" value="' + esc(x.m.suffix) + '"' + dis + '/></td><td><input type="text" maxlength="20" data-mr="' + x.i + '" value="' + esc(x.m.region) + '"' + dis + "/></td><td>" + (ST.isAdmin ? '<button type="button" class="x3-link bad" data-md="' + x.i + '">&times;</button>' : "") + "</td></tr>";
    }).join("");
  }

  /* ---------- tab Model Year ---------- */
  function drawYear() {
    var host = $("#x3-t-year"); host.innerHTML = '<div class="x3-mute">Memuat&hellip;</div>';
    api("model-year").then(function (d) {
      if (!d.ok) { host.innerHTML = '<div class="x3-warn">' + esc(d.error) + "</div>"; return; }
      ST.yearInfo = d; var cy = new Date().getFullYear(), yrs = [cy - 1, cy, cy + 1, cy + 2];
      host.innerHTML = adminNote() + '<div class="x3-card x3-form"><h3>Model Year <span class="x3-mute" style="font-weight:400">data year per model (sumber: HEROS / PRISM)</span></h3>' +
        '<div class="x3-kpis">' + (d.byYear.map(function (y) { return '<div class="x3-kpi"><b>' + nf(y.models) + "</b><span>" + esc(y.year) + "</span></div>"; }).join("") || '<div class="x3-warn">Belum ada data year. Gunakan salah satu sumber di bawah.</div>') + "</div>" +
        '<div class="x3-note">' + nf(d.total) + " model punya year &middot; update terakhir " + esc(d.updatedAt ? String(d.updatedAt).slice(0, 16).replace("T", " ") : "-") + " &middot; model di tabel BCPRC: " + nf(d.dataModels) + ", <b>belum punya year: " + nf(d.unmatched) + "</b>" + (d.examples.length ? " (mis. " + esc(d.examples.slice(0, 6).join(", ")) + ")" : "") + "</div></div>" +
        '<div class="x3-card x3-form"><h3>Ambil data</h3><div class="x3-two"><div><b>1) Dari PRISM</b> <span class="x3-mute">(Model Master / HEROS yang sudah ada di PRISM)</span><div class="x3-row" style="margin-top:6px"><button type="button" class="x3-btn pri" data-a="ysyncprism"' + (ST.isAdmin ? "" : " disabled") + '>Sync dari PRISM</button></div></div>' +
        '<div><b>2) Dari HEROS API</b> <span class="x3-mute">(URL di Settings atau env HEROS_API_BASE)</span><div class="x3-row" style="margin-top:6px">' + yrs.map(function (y) { return '<label style="margin:0;text-transform:none;letter-spacing:0"><input type="checkbox" data-hy="' + y + '"' + (y >= cy && y <= cy + 1 ? " checked" : "") + (ST.isAdmin ? "" : " disabled") + "/> " + y + "</label>"; }).join("") + '<button type="button" class="x3-btn pri" data-a="ysyncheros"' + (ST.isAdmin ? "" : " disabled") + '>Sync HEROS</button><button type="button" class="x3-btn" data-a="yprobe"' + (ST.isAdmin ? "" : " disabled") + '>Probe</button></div></div></div>' +
        '<h4>3) Paste dari Excel <span class="x3-mute" style="font-weight:400">(MODEL &lt;tab/koma/spasi&gt; YEAR, contoh OLED83G7WUA 27Y)</span></h4><textarea id="x3Yt" rows="5" placeholder="OLED83G7WUA&#9;27Y&#10;85MRGB893CUA&#9;27Y"' + (ST.isAdmin ? "" : " disabled") + '></textarea><div class="x3-row" style="margin-top:6px"><label style="margin:0;text-transform:none;letter-spacing:0"><input type="checkbox" id="x3Yr"' + (ST.isAdmin ? "" : " disabled") + '/> ganti semua data (hapus dulu yang lama)</label><button type="button" class="x3-btn pri" data-a="yimport"' + (ST.isAdmin ? "" : " disabled") + '>Import</button></div><div id="x3Ymsg" class="x3-note"></div></div>' +
        '<div class="x3-card x3-form"><h3>Cari model</h3><div class="x3-row"><div style="flex:1"><input type="text" id="x3Yq" placeholder="mis. OLED83"/></div><button type="button" class="x3-btn" data-a="ysearch">Cari</button></div><div id="x3Yl" style="margin-top:8px"></div></div>';
    });
  }
  function yMsg(t, bad) { var e = $("#x3Ymsg"); if (e) { e.textContent = t; e.style.color = bad ? "var(--bad,#ef4444)" : ""; } if (bad) toast(t, true); }

  /* ---------- tab Settings ---------- */
  function drawSettings() {
    var host = $("#x3-t-settings"), s = ST.settings; if (!s) { host.innerHTML = '<div class="x3-mute">Memuat&hellip;</div>'; return; }
    var dis = ST.isAdmin ? "" : " disabled", kv = function (o) { return Object.keys(o).map(function (k) { return k + ":" + o[k]; }).join(","); };
    host.innerHTML = adminNote() + '<div class="x3-card x3-form"><h3>Warna status</h3><div class="x3-colors"><label><input type="color" data-sc="working" value="' + s.colors.working + '"' + dis + '/> Working</label><label><input type="color" data-sc="release" value="' + s.colors.release + '"' + dis + '/> Release / Complete</label><label><input type="color" data-sc="delay" value="' + s.colors.delay + '"' + dis + '/> Delay</label></div>' +
      '<label style="margin-top:10px;text-transform:none;letter-spacing:0"><input type="checkbox" data-sp="plain"' + (s.plain ? " checked" : "") + dis + '/> Tampilan polos seperti BCP (tanpa bubble &amp; tanpa warna role di tabel MP/Dev BOM)</label><label style="margin-top:6px;text-transform:none;letter-spacing:0"><input type="checkbox" data-sp="hideRowBubble"' + (s.hideRowBubble ? " checked" : "") + dis + '/> Sembunyikan ikon comment lama per baris (di samping Model Suffix, fitur v2) - comment sekarang per role + team</label><div class="x3-note">Warna dipakai di tabel, chip filter, preview report, dan Excel (Excel memakai versi lebih terang).</div></div>' +
      '<div class="x3-card x3-form"><h3>Aturan model &amp; region</h3><div class="x3-two"><div><label>Group model (SERI:jumlah digit)</label><input type="text" data-sf="modelDigits" value="' + esc(kv(s.modelDigits)) + '"' + dis + '/><div class="x3-note">MRGB:1,QNED:1 &rarr; 85MRGB893CUA = MRGB8, 75QNED75BUA = QNED7. Seri lain (NU, OLED, LC) memakai nama seri saja.</div></div>' +
      '<div><label>Posisi buyer suffix</label><div class="x3-row"><div><input type="number" min="0" max="6" data-sf="bstart" value="' + s.buyerPos.start + '"' + dis + '/></div><div><input type="number" min="1" max="4" data-sf="blen" value="' + s.buyerPos.len + '"' + dis + '/></div></div><div class="x3-note">Mulai karakter ke- (0=pertama) &amp; panjang. Default 1 &amp; 2: SUSFDIR &rarr; US.</div></div>' +
      '<div><label>Singkatan region di report</label><input type="text" data-sf="regionAbbr" value="' + esc(kv(s.regionAbbr)) + '"' + dis + '/><div class="x3-note">EUROPE:EU,KOREA:KR,CHINA:CN,JAPAN:JP</div></div></div></div>' +
      '<div class="x3-card x3-form"><h3>Status Working / Processing / Complete</h3><div class="x3-two"><div><label>Regex Complete (Change State)</label><input type="text" data-sf="rxc" value="' + esc(s.statusRules.complete) + '"' + dis + '/></div><div><label>Regex Processing (Change State)</label><input type="text" data-sf="rxp" value="' + esc(s.statusRules.processing) + '"' + dis + '/></div></div><div class="x3-note">Baris juga dianggap Complete bila semua PIC sudah Approved. Delay = belum Complete &amp; Due Date lewat &amp; masih ada PIC belum selesai (aturan yang sama dengan tabel). Change State yang ada di data: <span id="x3States" class="x3-mute">memuat&hellip;</span></div></div>' +
      '<div class="x3-card x3-form"><h3>Comment &amp; teks report</h3><div class="x3-two"><div><label>Siapa boleh comment per role + team</label><select data-sf="cscope"' + dis + '><option value="member"' + (s.commentScope === "member" ? " selected" : "") + '>Anggota role + team itu (dan admin)</option><option value="anyone"' + (s.commentScope === "anyone" ? " selected" : "") + '>Semua user SSO</option></select></div><div><label>This Week Issue (teks di report)</label><textarea data-sf="issue" rows="2"' + dis + ">" + esc(s.issueText) + "</textarea></div></div></div>" +
      '<div class="x3-card x3-form"><h3>Sumber data</h3><div class="x3-two"><div><label>URL PRISM (https://...)</label><input type="text" data-sf="prism" value="' + esc(s.sources.prismBase) + '"' + dis + '/><div class="x3-note">Dipakai untuk Sync region &amp; model year (GET /api/region dan /api/pm/model-years dengan sesi SSO Anda).</div></div><div><label>URL HEROS API</label><input type="text" data-sf="herosb" value="' + esc(s.sources.herosBase) + '"' + dis + '/><div class="x3-note">Kosong = env HEROS_API_BASE. Token (bila perlu) hanya lewat env HEROS_API_TOKEN.</div></div><div><label>HEROS DB (heros_db)</label><input type="text" data-sf="herosd" value="' + esc(s.sources.herosDb) + '"' + dis + '/></div></div></div>' +
      '<div class="x3-row"><button type="button" class="x3-btn pri" data-a="setsave"' + dis + '>Simpan Settings</button><button type="button" class="x3-btn" data-a="snap"' + dis + '>Ambil snapshot sekarang</button><span class="x3-mute" id="x3Smsg"></span></div>';
    fetch("api/facets?pageType=mp&facetFor=state&fScope=B2C_RC", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (f) { var e = $("#x3States"); if (e) e.textContent = (f.values || []).join(" | ") || "-"; }).catch(noop);
  }
  function parseKv(txt, num) { var o = {}; String(txt || "").split(",").forEach(function (p) { var i = p.indexOf(":"); if (i < 1) return; var k = p.slice(0, i).trim(), v = p.slice(i + 1).trim(); if (k && v) o[k] = num ? parseInt(v, 10) : v; }); return o; }
  function collectSettings() {
    var r = $("#x3-t-settings"), g = function (k) { var e = $("[data-sf='" + k + "']", r); return e ? e.value : ""; }, c = {};
    $$("[data-sc]", r).forEach(function (e) { c[e.getAttribute("data-sc")] = e.value; });
    return { colors: c, plain: $("[data-sp='plain']", r).checked, hideRowBubble: $("[data-sp='hideRowBubble']", r).checked, modelDigits: parseKv(g("modelDigits"), true), buyerPos: { start: parseInt(g("bstart"), 10), len: parseInt(g("blen"), 10) }, regionAbbr: parseKv(g("regionAbbr")), statusRules: { complete: g("rxc"), processing: g("rxp") }, commentScope: g("cscope"), issueText: g("issue"), sources: { prismBase: g("prism"), herosBase: g("herosb"), herosDb: g("herosd") } };
  }

  /* ---------- event delegasi halaman ---------- */
  function centerChange(e) {
    var t = e.target;
    if (t.matches("[data-r]")) { ST.R[t.getAttribute("data-r")] = t.value; }
    else if (t.matches("[data-en]")) { ST.tpl.blocks[+t.getAttribute("data-en")].enabled = t.checked; redrawBuilder(); }
    else if (t.matches("[data-tp]")) { var k = t.getAttribute("data-tp"); ST.tpl[k] = k === "kpiScope" ? t.value : parseInt(t.value, 10) || 0; }
    else if (t.matches("[data-sc]")) { var cs = {}; $$("[data-sc]").forEach(function (x) { cs[x.getAttribute("data-sc")] = x.value; }); applySettings(Object.assign({}, ST.settings, { colors: cs })); }
    else if (t.matches("[data-sp='plain']")) { applySettings(Object.assign({}, ST.settings, { plain: t.checked })); }
    else if (t.matches("[data-sp='hideRowBubble']")) { applySettings(Object.assign({}, ST.settings, { hideRowBubble: t.checked })); }
    else if (t.matches("[data-ms]")) { MAP[+t.getAttribute("data-ms")].suffix = t.value.toUpperCase(); }
    else if (t.matches("[data-mr]")) { MAP[+t.getAttribute("data-mr")].region = t.value.toUpperCase(); }
  }
  function centerClick(e) {
    var t = e.target, my = t.closest("[data-my]");
    if (my) { var y = my.getAttribute("data-my"), i = ST.R.myear.indexOf(y); if (i >= 0) ST.R.myear.splice(i, 1); else ST.R.myear.push(y); my.classList.toggle("on"); return; }
    var rm = t.closest("[data-rm]"); if (rm) { ST.tpl.blocks.splice(+rm.getAttribute("data-rm"), 1); redrawBuilder(); return; }
    var md = t.closest("[data-md]"); if (md) { MAP.splice(+md.getAttribute("data-md"), 1); paintMap(); return; }
    var a = t.closest("[data-a]"); if (!a) return; var act = a.getAttribute("data-a");
    if (act === "preview") doPreview();
    else if (act === "export") doExport();
    else if (act === "savetpl") api("settings", { method: "PUT", body: { template: ST.tpl } }).then(function (d) { if (!d.ok) return toast(d.error || "Gagal.", true); ST.settings = d.settings; ST.tpl = JSON.parse(JSON.stringify(d.settings.template)); redrawBuilder(); toast("Template disimpan untuk semua user."); });
    else if (act === "mapadd") { MAP.unshift({ suffix: "", region: "" }); paintMap(); }
    else if (act === "mapsave") api("region", { method: "PUT", body: { rows: MAP } }).then(function (d) { if (!d.ok) return toast(d.error || "Gagal.", true); toast("Mapping tersimpan (" + d.rows.length + ")."); drawMapping(); });
    else if (act === "mapsync") { a.disabled = true; api("region/sync-prism", { method: "POST", body: {} }).then(function (d) { a.disabled = false; if (!d.ok) return toast(d.error || "Gagal.", true); toast("Sync PRISM: " + d.fromPrism + " suffix (sebelum " + d.before + ", sesudah " + d.after + ")."); drawMapping(); }); }
    else if (act === "ysyncprism") { a.disabled = true; yMsg("Menarik dari PRISM..."); api("model-year/sync", { method: "POST", body: { source: "prism" } }).then(function (d) { a.disabled = false; if (!d.ok) return yMsg(d.error || "Gagal.", true); toast("PRISM: " + d.models + " model (" + d.added + " baru, " + d.changed + " berubah)."); drawYear(); }); }
    else if (act === "ysyncheros") { var ys = $$("[data-hy]:checked").map(function (c) { return +c.getAttribute("data-hy"); }); a.disabled = true; yMsg("Menarik dari HEROS API (bisa 1-2 menit)..."); api("model-year/sync", { method: "POST", body: { source: "heros", years: ys } }).then(function (d) { a.disabled = false; if (!d.ok) return yMsg(d.error || "Gagal.", true); toast("HEROS: " + d.models + " model (" + d.added + " baru, " + d.changed + " berubah)."); drawYear(); }); }
    else if (act === "yprobe") { var sel1 = $$("[data-hy]:checked")[0], py = sel1 ? +sel1.getAttribute("data-hy") : new Date().getFullYear(); yMsg("Probe..."); api("model-year/probe?year=" + py).then(function (d) { if (!d.ok) return yMsg(d.error || "Gagal.", true); yMsg("HTTP " + d.status + ", " + nf(d.bytes) + " byte, baris: " + d.rowCount + ", kolom nama model: " + (d.modelKey || "TIDAK DITEMUKAN") + ", model terbaca: " + d.models + ", contoh: " + (d.sample || []).join(", ") + (d.modelKey ? "" : " | kolom: " + (d.keys || []).join(", "))); }); }
    else if (act === "yimport") api("model-year/import", { method: "POST", body: { text: $("#x3Yt").value, replace: $("#x3Yr").checked } }).then(function (d) { if (!d.ok) return yMsg(d.error || "Gagal.", true); toast("Import: " + d.models + " model (" + d.added + " baru, " + d.changed + " berubah)" + (d.badCount ? ", " + d.badCount + " baris dilewati" : "") + "."); drawYear(); });
    else if (act === "ysearch") api("model-year?q=" + encodeURIComponent($("#x3Yq").value)).then(function (d) { var e = $("#x3Yl"); e.innerHTML = d.list && d.list.length ? d.list.map(function (x) { return '<span class="x3-chipbtn">' + esc(x.model_name) + " &middot; <b>" + esc(x.year_code) + "</b> &middot; " + esc(x.source) + "</span>"; }).join("") : '<span class="x3-mute">Tidak ada.</span>'; });
    else if (act === "setsave") api("settings", { method: "PUT", body: collectSettings() }).then(function (d) { if (!d.ok) return toast(d.error || "Gagal.", true); applySettings(d.settings); ST.tpl = null; toast("Settings tersimpan."); drawSettings(); });
    else if (act === "snap") api("snapshot", { method: "POST", body: {} }).then(function (d) { var m = $("#x3Smsg"); if (m) m.textContent = d.ok ? "Snapshot " + d.day + ": " + d.rows + " baris." : (d.error || d.message || "Gagal"); });
  }
  document.addEventListener("input", function (e) { if (e.target && e.target.id === "x3Mf") paintMap(); });

  /* ---------------- init ---------------- */
  function onPage(p) {
    if (p === "mp" || p === "development") { mountBar(0); mountBody(0); loadPresetCount(); setTimeout(function () { paintBar(); }, 200); }
    if (p === "rcx3") renderCenter();
  }
  document.addEventListener("bcprc:page-changed", function (e) { onPage(e.detail && e.detail.page); });
  X.state = ST; X.api = api;
  loadSettings();
})();
