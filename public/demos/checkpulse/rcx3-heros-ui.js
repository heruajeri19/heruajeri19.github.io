/* rcx3-heros-ui.js - [BCPRC v4] panel "Tarik data HEROS dari API" di Report Center > Model Year (port dari halaman Sync BOMcheck).
   Menempel ke #x3-t-year buatan rcx3-ui.js lewat MutationObserver (rcx3-ui.js tidak diubah). Teks data disisipkan lewat node teks, bukan innerHTML. */
(function () {
  "use strict";
  if (window.__x3h) return;
  var BASE = (function () { var p = location.pathname; if (!/\/$/.test(p) && !/\.[a-z0-9]+$/i.test(p)) p += "/"; return p.replace(/[^/]*$/, ""); })();
  var MAXYEARS = 4;
  var S = { st: null, job: null, busy: false, force: false, shrink: false, sel: null, extra: [], newYear: "", loading: false, ver: 0 };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var fmtT = function (t) { return t ? new Date(t).toLocaleString("en-GB", { hour12: false }) : "—"; };
  var num = function (n) { return Number(n || 0).toLocaleString("en-US"); };
  var STATUS = { imported: ["Diimpor", "g"], unchanged: ["Tidak berubah", "g"], "dry-run": ["Uji (tidak menulis)", "y"], error: ["Gagal", "r"] };

  function el(tag, props) {
    var n = document.createElement(tag), kids = Array.prototype.slice.call(arguments, 2);
    if (props) for (var k in props) { var v = props[k]; if (v == null || v === false) continue; if (k === "class") n.className = v; else if (k === "style") n.setAttribute("style", v); else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), v); else if (k === "value" || k === "checked" || k === "disabled" || k === "selected") n[k] = v; else n.setAttribute(k, v === true ? "" : v); }
    (function add(l) { l.forEach(function (c) { if (c == null || c === false) return; if (Array.isArray(c)) return add(c); n.appendChild(c && c.nodeType ? c : document.createTextNode(String(c))); }); })(kids);
    return n;
  }
  function clear(n) { n.textContent = ""; return n; }
  var toastT;
  function toast(msg, bad) {
    var t = document.getElementById("x3Toast"); if (!t) { t = document.createElement("div"); t.id = "x3Toast"; document.body.appendChild(t); }
    t.className = "x3-toast" + (bad ? " bad" : ""); t.textContent = msg; t.style.display = "";
    clearTimeout(toastT); toastT = setTimeout(function () { t.style.display = "none"; }, bad ? 9000 : 3500);
  }
  async function api(path, opt) {
    opt = opt || {}; var last = "";
    for (var i = 1; i <= 3; i++) {
      var r, t;
      try { r = await fetch(BASE + "api/rcx3h/" + path, { method: opt.method || "GET", credentials: "same-origin", cache: "no-store", headers: Object.assign({ "X-RCX": "1" }, opt.body ? { "Content-Type": "application/json" } : {}), body: opt.body ? JSON.stringify(opt.body) : undefined }); t = await r.text(); }
      catch (e) { last = "network: " + e.message; if (i < 3) { await sleep(400 * i); continue; } throw new Error(last); }
      var j = null; try { j = JSON.parse(t); } catch (_) { /* bukan JSON */ }
      if (j) { if (!r.ok || j.ok === false) { var er = new Error(j.error || ("HTTP " + r.status)); er.status = r.status; throw er; } return j; }
      last = "HTTP " + r.status + " · isi: \"" + String(t).slice(0, 60).replace(/\s+/g, " ") + "\"";
      if (r.status === 403 && !t && i < 3) { await sleep(400 * i); continue; }
      throw new Error("Respons bukan JSON. " + last);
    }
    throw new Error(last);
  }

  var css = ".x3h-b{display:inline-block;padding:1px 9px;border-radius:999px;font-size:11px;font-weight:700;background:var(--surface-3,#262c36);color:var(--text-mute,#8a93a3)}" +
    ".x3h-b.g{background:rgba(46,157,91,.18);color:var(--x3-release,#2e9d5b)}.x3h-b.r{background:rgba(229,72,77,.18);color:var(--x3-delay,#e5484d)}.x3h-b.y{background:rgba(209,154,0,.2);color:var(--x3-working,#d19a00)}" +
    ".x3h-bar{height:8px;background:var(--surface-3,#262c36);border-radius:20px;overflow:hidden;margin:8px 0 2px}.x3h-bar>i{display:block;height:100%;background:var(--accent,#4f8cff);transition:width .3s}" +
    ".x3h-kv{display:grid;grid-template-columns:120px 1fr;gap:4px 10px;font-size:12px}.x3h-kv>span:nth-child(odd){color:var(--text-mute,#8a93a3)}" +
    ".x3h-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px;margin-top:10px}.x3h-sub{border:1px solid var(--line,#2a3140);border-radius:10px;padding:10px 12px}.x3h-sub h4{margin:0 0 6px}" +
    ".x3h-ok{color:var(--x3-release,#2e9d5b)}.x3h-bad{color:var(--x3-delay,#e5484d)}.x3h-warn{color:var(--x3-working,#d19a00)}";
  (function () { var s = document.createElement("style"); s.id = "x3hCss"; s.textContent = css; document.head.appendChild(s); })();

  /* ---------------- data & pilihan tahun ---------------- */
  function displayedYears() {
    var set = {}; (S.st ? S.st.years : []).forEach(function (y) { set[y.year] = y; });
    S.extra.forEach(function (y) { if (!set[y]) set[y] = { year: y, active: false, data: { rows: 0, models: 0 }, api: {}, extra: true }; });
    return Object.keys(set).map(Number).sort(function (a, b) { return a - b; }).map(function (y) { return set[y]; });
  }
  function selection() {
    var ys = displayedYears();
    if (!S.sel) S.sel = new Set(ys.filter(function (y) { return y.active; }).map(function (y) { return y.year; }));
    return ys.filter(function (y) { return S.sel.has(y.year); }).map(function (y) { return y.year; });
  }
  function kpi(v, label, sub) { return el("div", { class: "x3-kpi" }, el("b", null, v), el("span", null, label + (sub ? " · " + sub : ""))); }
  function resultTable(results) {
    var tb = el("tbody");
    results.forEach(function (r) {
      var s = STATUS[r.status] || [r.status, ""], bad = r.status === "error", imp = r.imported;
      tb.appendChild(el("tr", null, el("td", null, el("b", null, r.year)), el("td", null, el("span", { class: "x3h-b " + s[1] }, s[0])),
        el("td", null, bad ? "—" : num(r.rowsApi)), el("td", null, bad ? "—" : num(r.models)), el("td", null, bad ? "—" : num(r.drop)),
        el("td", null, bad ? "—" : (r.bytes / 1048576).toFixed(1) + " MB · " + r.ms + " ms" + (r.fromCache ? " (dari memori)" : "")), el("td", null, r.label || "—"),
        el("td", null, r.picRoles && r.picRoles.length ? r.picRoles.join(", ") : "—"),
        el("td", null, r.existingRows != null ? num(r.existingRows) + " → " + (r.status === "imported" ? num((imp && imp.rows) || r.rows) : "(tidak diganti)") : (r.status === "dry-run" ? "(tidak ditulis)" : "—")),
        el("td", null, imp && imp.modelYears ? num(imp.modelYears.assigned) + " model" + (imp.modelYears.conflicts ? " (" + imp.modelYears.conflicts + " di >1 tahun)" : "") : "—"),
        el("td", { class: bad ? "x3h-bad" : "" }, r.message || "")));
    });
    return el("div", { class: "x3-scroll" }, el("table", { class: "x3-t" }, el("thead", null, el("tr", null, ["Year", "Hasil", "Baris di API", "Model Name", "Drop", "Ukuran · waktu", "Label versi", "Peran PIC", "Baris di BCPRC", "Year terisi", "Catatan"].map(function (h) { return el("th", null, h); }))), tb));
  }

  /* ---------------- gambar panel ---------------- */
  function draw(card) {
    var st = S.st, admin = st.isAdmin, sc = st.sched.cfg, c = st.config;
    selection(); clear(card);
    var active = st.years.filter(function (y) { return y.active; });
    var totRows = active.reduce(function (a, y) { return a + (y.data.rows || 0); }, 0), totModels = active.reduce(function (a, y) { return a + (y.data.models || 0); }, 0);
    var drop = S.job && S.job.results ? S.job.results.filter(function (r) { return r.status !== "error" && r.drop != null; }).reduce(function (a, r) { return a + r.drop; }, 0) : null;
    card.appendChild(el("h3", null, "Tarik data HEROS dari API ", el("span", { class: "x3-mute", style: "font-weight:400" }, "(sama dengan BOMcheck)")));
    card.appendChild(el("div", { class: "x3-note" }, "Sumber: API cache HEROS milik tim RC (alamat bawaan, tanpa token — sama seperti BOMcheck). Data tahun yang ditarik diganti penuh, lalu kolom Year di MP/Dev BOM diisi dari Model Name (tahun 2027 → 27Y). Baris Drop tidak dipakai untuk Year. Entri yang diisi lewat paste tidak ditimpa."));
    card.appendChild(el("div", { class: "x3-kpis", style: "margin-top:8px" },
      kpi(String(active.length), "Tahun aktif", active.map(function (y) { return y.year; }).join(" · ") || "—"), kpi(num(totRows), "Baris HEROS di BCPRC"), kpi(num(totModels), "Model Name", "tahun aktif"),
      kpi(drop == null ? "—" : num(drop), "Drop", drop == null ? "belum ada uji/tarik" : "hasil terakhir"), kpi(sc.enabled ? (("0" + sc.hour).slice(-2) + ":00") : "Mati", "Jadwal harian", sc.enabled ? sc.tz : "belum aktif")));
    // --- tahun ---
    var tb = el("tbody");
    displayedYears().forEach(function (y) {
      var cb = el("input", { type: "checkbox", checked: S.sel.has(y.year), disabled: !admin || S.busy, "data-hy": String(y.year), onchange: function () { if (cb.checked) S.sel.add(y.year); else S.sel.delete(y.year); } });
      var d = y.data || {}, a = y.api || {}, la = a.lastAttempt;
      tb.appendChild(el("tr", null, el("td", { class: "l" }, cb, " ", el("b", null, y.year), y.active ? "" : el("span", { class: "x3-mute" }, y.extra ? " (baru dipilih)" : " (tidak aktif)")),
        el("td", { class: "l" }, d.rows ? [num(d.rows) + " baris · " + num(d.models) + " model", el("div", { class: "x3-meta" }, (d.label || "") + " · " + fmtT(d.at) + (d.by ? " · " + d.by : ""))] : el("span", { class: "x3h-warn" }, "belum ada data")),
        el("td", { class: "l" }, la ? [el("span", { class: "x3h-b " + (la.status === "error" ? "r" : "g") }, (STATUS[la.status] || [la.status])[0]), el("div", { class: "x3-meta" }, fmtT(la.at) + (la.message ? " · " + la.message : ""))] : el("span", { class: "x3-mute" }, "belum pernah")),
        el("td", null, a.nextManualAt ? el("span", { class: "x3-meta" }, "unduhan berikut ≥ " + fmtT(a.nextManualAt)) : "siap"),
        el("td", null, admin && d.rows ? el("button", { type: "button", class: "x3-link bad", disabled: S.busy, onclick: function () { removeYear(y.year); } }, "hapus") : "")));
    });
    var ny = el("input", { type: "number", min: "2015", max: "2040", placeholder: "mis. 2028", value: S.newYear, disabled: !admin || S.busy, style: "width:110px", oninput: function () { S.newYear = ny.value; } });
    var forceCb = el("input", { type: "checkbox", checked: S.force, disabled: !admin, onchange: function () { S.force = forceCb.checked; } });
    var shrinkCb = el("input", { type: "checkbox", checked: S.shrink, disabled: !admin, onchange: function () { S.shrink = shrinkCb.checked; } });
    card.appendChild(el("h4", null, "Tahun ", el("span", { class: "x3-mute", style: "font-weight:400" }, "(pilih maks " + MAXYEARS + " tahun per penarikan)")));
    card.appendChild(el("div", { class: "x3-scroll" }, el("table", { class: "x3-t" }, el("thead", null, el("tr", null, ["Tahun", "Data di BCPRC", "Tarikan API terakhir", "Jatah", ""].map(function (h) { return el("th", null, h); }))), tb)));
    card.appendChild(el("div", { class: "x3-row", style: "margin-top:8px" }, el("span", { class: "x3-mute" }, "Tahun lain (2015–2040):"), ny, el("button", { type: "button", class: "x3-btn", disabled: !admin || S.busy, onclick: addYear }, "Tambah tahun")));
    card.appendChild(el("div", { class: "x3-row", style: "margin-top:8px" },
      el("button", { type: "button", class: "x3-btn", "data-x3h": "test", disabled: !admin || S.busy, onclick: function () { run(true); } }, "Uji (tanpa menulis)"),
      el("button", { type: "button", class: "x3-btn pri", "data-x3h": "pull", disabled: !admin || S.busy, onclick: function () { run(false); } }, "Tarik & ganti data"),
      el("label", { style: "text-transform:none;letter-spacing:0;margin:0" }, forceCb, " Impor walau isi tidak berubah"), el("label", { style: "text-transform:none;letter-spacing:0;margin:0" }, shrinkCb, " Izinkan hasil jauh lebih kecil dari data lama")));
    card.appendChild(admin ? el("div", { class: "x3-note" }, "“Uji” mengunduh dan merangkum tanpa mengubah data. “Tarik & ganti” memakai hasil uji yang masih baru (maks 5 menit) tanpa mengunduh dua kali.") : el("div", { class: "x3-warn" }, "Hanya admin yang bisa menarik data. Anda bisa melihat statusnya."));
    // --- hasil ---
    var rc = el("div", { class: "x3h-sub", style: "margin-top:10px" }, el("h4", null, "Hasil")), j = S.job;
    if (!j) rc.appendChild(el("div", { class: "x3-note" }, "Belum ada penarikan pada sesi ini."));
    else {
      rc.appendChild(el("div", { class: "x3-note" }, j.dryRun ? "Uji" : "Tarik", " oleh ", el("b", null, j.by), " · mulai ", fmtT(j.startedAt), " · ", j.state === "running" ? el("b", null, "berjalan" + (j.currentYear ? " (tahun " + j.currentYear + ")" : "") + "…") : j.state === "done" ? el("b", { class: "x3h-ok" }, "selesai " + fmtT(j.endedAt)) : el("b", { class: "x3h-bad" }, "gagal: " + j.message)));
      if (j.state === "running") { var pct = j.years && j.years.length ? Math.round(j.results.length * 100 / j.years.length) : 0, fill = el("i"); fill.setAttribute("style", "width:" + pct + "%"); rc.appendChild(el("div", { class: "x3h-bar" }, fill)); }
      if (j.results.length) rc.appendChild(resultTable(j.results));
    }
    card.appendChild(rc);
    // --- jadwal + API ---
    var off = !admin || st.schedulerOff;
    var en = el("input", { type: "checkbox", checked: sc.enabled, disabled: off });
    var hr = el("select", { disabled: off }, Array.from({ length: 24 }, function (_, h) { return el("option", { value: String(h), selected: h === sc.hour }, ("0" + h).slice(-2) + ":00"); }));
    var tz = el("select", { disabled: off }, ["Asia/Jakarta", "Asia/Seoul", "UTC"].map(function (z) { return el("option", { value: z, selected: z === sc.tz }, z); }));
    var daily = st.sched.daily && st.sched.daily.years ? Object.keys(st.sched.daily.years).sort().map(function (k) {
      var s = st.sched.daily.years[k];
      return el("div", { class: "x3-meta" }, k + ": ", s.ok ? el("span", { class: "x3h-ok" }, (STATUS[s.status] || [s.status])[0]) : el("span", { class: "x3h-bad" }, "gagal" + (s.final ? " (tidak diulang)" : " (percobaan " + s.attempts + "/" + st.sched.retry.max + ")")), s.message ? " · " + s.message : "", s.lastAt ? " · " + fmtT(s.lastAt) : "");
    }) : [];
    card.appendChild(el("div", { class: "x3h-cols" },
      el("div", { class: "x3h-sub" }, el("h4", null, "Jadwal harian ", el("span", { class: "x3-mute", style: "font-weight:400" }, "(di dalam server, tanpa login)")),
        st.schedulerOff ? el("div", { class: "x3-warn" }, "Jadwal dimatikan oleh env HEROS_API_SCHED=off.") : null,
        el("div", { class: "x3-row" }, el("label", { style: "text-transform:none;letter-spacing:0;margin:0" }, en, " Aktif"), el("span", { class: "x3-mute" }, "Jam"), hr, tz, el("button", { type: "button", class: "x3-btn pri", disabled: off, onclick: function () { saveSched(en.checked, Number(hr.value), tz.value); } }, "Simpan jadwal")),
        el("div", { class: "x3-note" }, sc.enabled ? ["Tarikan berikut: ", el("b", null, fmtT(st.sched.nextRunAt)), " (waktu browser) · jendela " + st.sched.windowHours + " jam; bila server mati lalu hidup lagi di dalam jendela, tarikan hari itu dikejar."] : "Jadwal MATI. Aktifkan setelah tarikan manual pertama Anda verifikasi."),
        el("div", { class: "x3-note" }, "Kegagalan sementara (timeout / API tidak terjangkau) diulang maks " + st.sched.retry.max + "× dengan jeda " + st.sched.retry.gapMin + " menit; akses ditolak, tahun kosong, atau hasil mencurigakan tidak diulang."),
        st.sched.lock ? el("div", { class: "x3-warn" }, "Kunci penarikan dipegang oleh " + (st.sched.lock.by || "proses lain") + " sejak " + fmtT(st.sched.lock.since) + ".") : null,
        daily.length ? el("div", { style: "margin-top:6px" }, el("b", null, "Hari ini"), daily) : null),
      el("div", { class: "x3h-sub" }, el("h4", null, "API"), el("div", { class: "x3h-kv" },
        el("span", null, "Alamat"), el("span", null, c.base + "?heros_db=" + c.db + "&year=…"), el("span", null, "Token"), el("span", null, c.tokenSet ? "terpasang (HEROS_API_TOKEN)" : "tidak dipakai (API terbuka untuk jaringan LG)"),
        el("span", null, "Batas"), el("span", null, "satu unduhan per tahun tiap " + c.minIntervalMin + " menit · timeout " + c.timeoutSec + " detik · maks " + c.maxMB + " MB"),
        el("span", null, "Year terisi"), el("span", null, st.modelYears && st.modelYears.length ? st.modelYears.map(function (m) { return m.year + ": " + num(m.models); }).join(" · ") : "belum ada"),
        el("span", null, "Etika"), el("span", null, "API milik tim Todo dan dibatasi; cache-nya disinkron sekali sehari. Jangan menarik lebih sering dari yang perlu.")))));
  }
  function redraw() { var c = document.getElementById("x3H"); if (c && S.st) draw(c); }
  function addYear() {
    var y = Number(S.newYear);
    if (!Number.isInteger(y) || y < 2015 || y > 2040) { toast("Isi tahun 2015–2040.", true); return; }
    if (S.extra.indexOf(y) < 0 && !(S.st && S.st.years.some(function (x) { return x.year === y; }))) S.extra.push(y);
    selection(); S.sel.add(y); S.newYear = ""; redraw();
  }
  async function load() { S.st = await api("status"); if (S.st.job && (!S.job || S.job.id !== S.st.job.id)) S.job = S.st.job; redraw(); }
  async function run(dry) {
    var years = selection();
    if (!years.length) { toast("Pilih minimal satu tahun.", true); return; }
    if (years.length > MAXYEARS) { toast("Maksimal " + MAXYEARS + " tahun per penarikan.", true); return; }
    if (!dry && window.confirm && !window.confirm("Data HEROS tahun " + years.join(", ") + " di BCPRC akan DIGANTI penuh dengan data dari API, dan kolom Year diperbarui. Lanjutkan?")) return;
    S.busy = true; redraw();
    try {
      var r = await api("pull", { method: "POST", body: { years: years, dryRun: dry, force: S.force, allowShrink: S.shrink } });
      S.job = r.job; redraw();
      for (var i = 0; i < 600; i++) { await sleep(1200); var j = (await api("job?id=" + encodeURIComponent(r.job.id))).job; S.job = j; redraw(); if (j.state !== "running") break; }
      var bad = S.job.results.filter(function (x) { return x.status === "error"; }).length;
      toast(bad ? bad + " tahun gagal — lihat tabel Hasil." : (dry ? "Uji selesai (tidak ada yang ditulis)." : "Penarikan selesai. Kolom Year diperbarui."), !!bad);
    } catch (e) { toast(e.message, true); }
    S.busy = false;
    try { await load(); } catch (e) { toast(e.message, true); }
  }
  async function removeYear(y) {
    if (window.confirm && !window.confirm("Hapus data HEROS tahun " + y + " dari BCPRC? Year model yang berasal dari tahun ini ikut hilang.")) return;
    try { await api("year?year=" + y, { method: "DELETE" }); S.extra = S.extra.filter(function (x) { return x !== y; }); if (S.sel) S.sel.delete(y); toast("Data HEROS " + y + " dihapus."); await load(); } catch (e) { toast(e.message, true); }
  }
  async function saveSched(enabled, hour, tz) {
    try { await api("schedule", { method: "PUT", body: { enabled: enabled, hour: hour, tz: tz } }); toast(enabled ? "Jadwal aktif: tiap hari " + ("0" + hour).slice(-2) + ":00 " + tz + "." : "Jadwal dimatikan."); await load(); }
    catch (e) { toast(e.message, true); }
  }

  /* ---------------- pemasangan ke halaman Model Year / Settings milik rcx3-ui.js ---------------- */
  function hideOldHeros() {   // blok "2) Dari HEROS API" lama (butuh URL manual) diganti panel baru
    var year = document.getElementById("x3-t-year"); if (!year) return;
    [].slice.call(year.querySelectorAll("b")).forEach(function (b) { if (/^2\)\s*Dari HEROS API/i.test(b.textContent || "")) { var d = b.parentElement; if (d && d.id !== "x3H") d.style.display = "none"; } });
    var set = document.getElementById("x3-t-settings");
    if (set) [].slice.call(set.querySelectorAll("label")).forEach(function (l) { if (/^(URL HEROS API|HEROS DB)/i.test((l.textContent || "").trim())) { var d = l.parentElement; if (d && !d.getAttribute("data-x3h-hid")) { d.setAttribute("data-x3h-hid", "1"); d.style.display = "none"; } } });
  }
  function inject() {
    var host = document.getElementById("x3-t-year"); if (!host) return;
    hideOldHeros();
    if (document.getElementById("x3H") || !host.querySelector(".x3-card")) return;
    var card = el("div", { class: "x3-card x3-form", id: "x3H" }, el("div", { class: "x3-mute" }, "Memuat panel HEROS…"));
    var after = null; [].slice.call(host.querySelectorAll(".x3-card")).forEach(function (c) { var h = c.querySelector("h3"); if (!after && h && /^Ambil data/i.test(h.textContent || "")) after = c; });
    if (after) host.insertBefore(card, after); else host.appendChild(card);
    if (S.st) draw(card);
    S.loading = true;
    load().catch(function (e) { clear(card).appendChild(el("div", { class: "x3-warn" }, "Panel HEROS gagal dimuat: " + e.message)); }).then(function () { S.loading = false; });
  }
  var pend = false;
  function schedule() { if (pend) return; pend = true; (window.requestAnimationFrame || setTimeout)(function () { pend = false; try { inject(); } catch (e) { /* jangan ganggu halaman */ } }); }
  new MutationObserver(schedule).observe(document.body || document.documentElement, { childList: true, subtree: true });
  schedule();
  window.__x3h = { S: S, load: load, run: run, api: api };
})();
