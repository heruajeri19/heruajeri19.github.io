// ============================================================================
//  heros-ui.js — NPRMS v12: menu "Settings" = PIC (Label & Manual, Box) + Heros.
//  The old PIC page keeps working; this file renames the menu / title and adds a
//  third tab "Heros" (Year Model from HEROS, same flow as BCPRC Report Center > Model Year).
//  Calls: /api/heros/status | pull | job/:id | year | year/delete | schedule | import | model | rebuild
// ============================================================================
(function () {
  "use strict";
  var STYLE = [
    "#hrPanel{display:none}#hrPanel.show{display:block}",
    ".hr-wrap{background:var(--card);border:1px solid var(--line);border-radius:0 12px 12px 12px;padding:18px;display:flex;flex-direction:column;gap:16px}",
    ".hr-note{font-size:var(--fs-xs);color:var(--muted);line-height:1.6}",
    ".hr-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}",
    ".hr-kpi{border:1px solid var(--line);border-radius:10px;padding:11px 14px;background:var(--card)}",
    ".hr-kpi .n{font-size:clamp(18px,1.3vw,26px);font-weight:800;font-variant-numeric:tabular-nums}",
    ".hr-kpi .l{font-size:var(--fs-xs);color:var(--muted);font-weight:600}.hr-kpi .s{font-size:10px;color:var(--muted);margin-top:2px}",
    ".hr-card{border:1px solid var(--line);border-radius:10px;padding:14px 16px}",
    ".hr-card h3{font-size:var(--fs-h3);margin:0 0 3px}",
    ".hr-card .sub{font-size:var(--fs-xs);color:var(--muted);margin-bottom:10px;line-height:1.55}",
    ".hr-tbl{width:100%;border-collapse:collapse;font-size:var(--fs-sm)}",
    ".hr-tbl th{text-align:left;font-size:var(--fs-xs);color:var(--muted);font-weight:700;padding:6px 8px;border-bottom:1px solid var(--line)}",
    ".hr-tbl td{padding:8px;border-bottom:1px solid var(--line-soft,var(--line));font-variant-numeric:tabular-nums}",
    ".hr-tbl input[type=checkbox]{width:15px;height:15px;cursor:pointer}",
    ".hr-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}",
    ".hr-btn{border:1px solid var(--line);background:var(--card);color:var(--text);border-radius:8px;padding:7px 13px;font-size:var(--fs-sm);font-weight:600;cursor:pointer;font-family:inherit}",
    ".hr-btn:hover:not(:disabled){border-color:var(--accent);color:var(--accent)}",
    ".hr-btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}.hr-btn.pri:hover:not(:disabled){background:var(--accent-deep);color:#fff}",
    ".hr-btn:disabled{opacity:.5;cursor:default}",
    ".hr-btn.del{padding:3px 9px;color:var(--red)}",
    ".hr-in,.hr-card select,.hr-card textarea{border:1px solid var(--line);background:var(--card);color:var(--text);border-radius:8px;padding:7px 9px;font-size:var(--fs-sm);font-family:inherit}",
    ".hr-card textarea{width:100%;min-height:90px;box-sizing:border-box;font-family:monospace;font-size:var(--fs-xs)}",
    ".hr-msg{font-size:var(--fs-sm);padding:8px 11px;border-radius:8px;margin-top:10px;background:var(--line-soft,var(--line));line-height:1.55;white-space:pre-line}",
    ".hr-msg.ok{background:rgba(26,127,75,.12);color:var(--green)}.hr-msg.err{background:rgba(211,58,44,.12);color:var(--red)}",
    ".hr-chip{display:inline-block;font-size:10px;font-weight:700;padding:1px 8px;border-radius:9px;color:#fff;background:#8a919e}",
    ".hr-chip.ok{background:var(--green)}.hr-chip.warn{background:#d99a00}.hr-chip.bad{background:var(--red)}",
    ".hr-2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}",
    ".hr-kv{display:grid;grid-template-columns:auto 1fr;gap:3px 14px;font-size:var(--fs-xs)}.hr-kv span:nth-child(odd){color:var(--muted)}",
    "@media(max-width:1000px){.hr-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.hr-2{grid-template-columns:minmax(0,1fr)}}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = STYLE; document.head.appendChild(st);

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function num(n) { return Number(n || 0).toLocaleString("en-US"); }
  function when(ms) { if (!ms) return "-"; try { return new Date(ms).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }); } catch (e) { return String(ms); } }

  function api(url, body) {
    var opt = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
    return fetch(url, opt).then(function (r) { return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; }); });
  }

  var S = { data: null, sel: {}, job: null, timer: null, msg: null, busy: false };

  // ----------------------------------------------------------- install the tab
  function install() {
    var tabs = $("#page-pic .pic-tabs"), head = $("#page-pic .pic-page-head h2");
    if (!tabs) return false;
    if ($("#hrTab")) return true;
    if (head) head.textContent = "Settings";
    var btn = document.createElement("button");
    btn.className = "pic-tab"; btn.id = "hrTab"; btn.type = "button"; btn.setAttribute("data-tab", "heros"); btn.textContent = "Heros";
    tabs.appendChild(btn);
    var panel = document.createElement("div"); panel.id = "hrPanel";
    var card = $("#page-pic .pic-card");
    card.parentNode.insertBefore(panel, card.nextSibling);
    btn.addEventListener("click", function () { open(); });
    $$("#page-pic .pic-tab").forEach(function (b) {
      if (b === btn) return;
      b.addEventListener("click", function () { close(); });
    });
    return true;
  }
  function open() {
    $$("#page-pic .pic-tab").forEach(function (b) { b.classList.toggle("active", b.id === "hrTab"); });
    var card = $("#page-pic .pic-card"); if (card) card.style.display = "none";
    var sub = $("#picSub");
    if (sub) sub.innerHTML = "<b>Heros</b>: Year Model diturunkan dari data HEROS (API cache tim RC). Tahun HEROS 2027 &rarr; <b>27Y</b>. Hasilnya dipakai untuk kolom <b>Year</b>, filter, dan export di Model Drawing Status.";
    $("#hrPanel").classList.add("show");
    refresh();
  }
  function close() {
    var card = $("#page-pic .pic-card"); if (card) card.style.display = "";
    var p = $("#hrPanel"); if (p) p.classList.remove("show");
    stopPoll();
  }

  // ------------------------------------------------------------------ render
  function refresh() {
    return api("api/heros/status").then(function (d) { S.data = d; render(); });
  }
  function msgHtml() { return S.msg ? '<div class="hr-msg ' + (S.msg.kind || "") + '">' + S.msg.html + "</div>" : ""; }
  function chipFor(r) {
    if (!r.rows) return '<span class="hr-chip">belum ada</span>';
    return '<span class="hr-chip ok">tersimpan</span>';
  }
  function render() {
    var d = S.data, el = $("#hrPanel"); if (!el) return;
    if (!d || !d.ok) { el.innerHTML = '<div class="hr-wrap"><div class="hr-msg err">Tidak bisa memuat status Heros: ' + esc(d && d.error) + '</div></div>'; return; }
    var rows = 0, models = 0, active = [];
    d.years.forEach(function (y) { rows += y.rows; models += y.models; if (y.rows) active.push(y.year); });
    var byYear = {}, tot = 0, pasted = 0;
    d.modelYears.forEach(function (m) { byYear[m.year] = (byYear[m.year] || 0) + m.models; tot += m.models; if (m.source === "paste") pasted += m.models; });
    var yearTxt = Object.keys(byYear).sort().map(function (k) { return k + ": " + num(byYear[k]); }).join(" · ") || "belum ada";
    var sc = d.schedule, h = [];
    h.push('<div class="hr-wrap">');
    h.push('<div class="hr-kpis">' +
      '<div class="hr-kpi"><div class="n">' + active.length + '</div><div class="l">Tahun tersimpan</div><div class="s">' + esc(active.join(" · ") || "-") + "</div></div>" +
      '<div class="hr-kpi"><div class="n">' + num(rows) + '</div><div class="l">Baris HEROS di NPRMS</div></div>' +
      '<div class="hr-kpi"><div class="n">' + num(models) + '</div><div class="l">Model name (HEROS)</div></div>' +
      '<div class="hr-kpi"><div class="n">' + num(tot) + '</div><div class="l">Model dengan Year</div><div class="s">' + esc(yearTxt) + (pasted ? " · paste " + num(pasted) : "") + "</div></div></div>");

    h.push('<div class="hr-card"><h3>Tarik data HEROS dari API</h3><div class="sub">Sumber: <b>' + esc(d.config.base) + '</b> (db <b>' + esc(d.config.db) + '</b>, ' + (d.config.tokenSet ? "token terpasang" : "tanpa token") + "). " +
      "Data tahun yang ditarik <b>diganti penuh</b>, lalu kolom Year diperbarui. Isi yang sama tidak diimpor ulang. Batas: satu unduhan per tahun per " + d.config.minIntervalMin + " menit; hasil kurang dari 50% data lama ditolak.</div>");
    h.push('<table class="hr-tbl"><thead><tr><th></th><th>Tahun HEROS</th><th>Year</th><th>Terakhir ditarik (WIB)</th><th>Baris</th><th>Model</th><th>Oleh</th><th>Status</th><th></th></tr></thead><tbody>');
    d.years.forEach(function (y) {
      var code = String(y.year).slice(-2) + "Y";
      h.push('<tr><td><input type="checkbox" data-hy="' + y.year + '"' + (S.sel[y.year] === undefined ? (y.active ? " checked" : "") : (S.sel[y.year] ? " checked" : "")) + "></td><td><b>" + y.year + "</b></td><td>" + code + "</td><td>" + esc(when(y.syncedMs)) + "</td><td>" + num(y.rows) + "</td><td>" + num(y.models) + "</td><td>" + esc(y.by || "-") + "</td><td>" + chipFor(y) + '</td><td>' + (y.rows ? '<button class="hr-btn del" data-del="' + y.year + '" title="Hapus data tahun ini">&times;</button>' : "") + "</td></tr>");
    });
    h.push("</tbody></table>");
    h.push('<div class="hr-row"><button class="hr-btn" id="hrTest"' + (S.busy ? " disabled" : "") + '>Uji dulu (tanpa menyimpan)</button><button class="hr-btn pri" id="hrPull"' + (S.busy ? " disabled" : "") + '>Tarik data tahun terpilih</button>' +
      '<span style="flex:1"></span><input class="hr-in" id="hrNewYear" type="number" min="2015" max="2040" placeholder="mis. 2028" style="width:100px"><button class="hr-btn" id="hrAddYear">+ Tambah tahun</button><button class="hr-btn" id="hrRebuild" title="Hitung ulang Year dari data yang sudah tersimpan">Hitung ulang Year</button></div>');
    if (d.lock && !S.busy) h.push('<div class="hr-msg">Sedang ditarik oleh <b>' + esc(d.lock.by) + "</b>. Tunggu selesai.</div>");
    h.push('<div id="hrMsg">' + msgHtml() + "</div></div>");

    h.push('<div class="hr-2"><div class="hr-card"><h3>Jadwal tarik harian</h3><div class="sub">Default <b>mati</b>. Bila aktif, server menarik semua tahun tersimpan satu kali sehari (jendela 8 jam sejak jam yang dipilih), gagal sementara diulang maksimal 3 kali.' + (sc.off ? ' <b style="color:var(--red)">Dimatikan oleh env HEROS_API_SCHED=off.</b>' : "") + "</div>");
    h.push('<div class="hr-row" style="margin-top:0"><label><input type="checkbox" id="hrSchOn"' + (sc.enabled ? " checked" : "") + "> Aktif</label> Jam <select id=\"hrSchHour\">" + Array.apply(null, Array(24)).map(function (_, i) { return '<option value="' + i + '"' + (i === sc.hour ? " selected" : "") + ">" + (i < 10 ? "0" : "") + i + ":00</option>"; }).join("") + "</select>" +
      '<select id="hrSchTz">' + ["Asia/Jakarta", "Asia/Seoul", "UTC"].map(function (z) { return '<option' + (z === sc.tz ? " selected" : "") + ">" + z + "</option>"; }).join("") + '</select><button class="hr-btn" id="hrSchSave">Simpan jadwal</button></div>');
    var nxt = sc.enabled ? "Berikutnya: <b>" + esc(when(sc.nextMs)) + "</b> WIB." : "Jadwal tidak aktif.";
    var td = "";
    if (sc.today && sc.today.years) td = "<br>Hari ini: " + Object.keys(sc.today.years).map(function (y) { var s = sc.today.years[y]; return y + " " + (s.status === "ok" ? "OK" : "gagal (" + (s.attempts || 1) + "x)"); }).join(" · ");
    h.push('<div class="hr-note" style="margin-top:8px">' + nxt + td + "</div></div>");

    h.push('<div class="hr-card"><h3>Isi manual (paste)</h3><div class="sub">Satu model per baris: <b>MODEL &lt;tab&gt; 27Y</b> (boleh juga 2027). Model name dibaca sebelum titik pertama. Entri paste <b>tidak ditimpa</b> oleh tarikan HEROS.</div>' +
      '<textarea id="hrPaste" placeholder="55QNED80BSA&#9;27Y&#10;65QNED70BSA&#9;27Y"></textarea><div class="hr-row"><label class="hr-note"><input type="checkbox" id="hrPasteRep"> Ganti semua entri paste sebelumnya</label><span style="flex:1"></span><button class="hr-btn pri" id="hrImport">Impor</button></div><div id="hrPasteMsg"></div></div></div>');

    h.push('<div class="hr-card"><h3>Cari model</h3><div class="sub">Cek Year suatu model (mis. <b>55QNED80BSA</b>).</div><div class="hr-row" style="margin-top:0"><input class="hr-in" id="hrQ" placeholder="model name (min. 2 huruf)" style="width:260px"><button class="hr-btn" id="hrSearch">Cari</button></div><div id="hrQRes" class="hr-note" style="margin-top:8px"></div></div>');
    h.push("</div>");
    el.innerHTML = h.join("");
    wire();
  }

  function selYears() { return $$("#hrPanel [data-hy]:checked").map(function (c) { return +c.getAttribute("data-hy"); }); }
  function setMsg(kind, html) { S.msg = html ? { kind: kind, html: html } : null; var m = $("#hrMsg"); if (m) m.innerHTML = msgHtml(); }
  function wire() {
    var el = $("#hrPanel");
    $$("[data-hy]", el).forEach(function (c) { c.onchange = function () { S.sel[c.getAttribute("data-hy")] = c.checked; }; });
    $("#hrTest", el).onclick = function () { runPull(true); };
    $("#hrPull", el).onclick = function () { runPull(false); };
    $("#hrAddYear", el).onclick = function () {
      var y = +$("#hrNewYear", el).value;
      api("api/heros/year", { year: y }).then(function (r) { if (!r.ok) return setMsg("err", esc(r.error || "Gagal.")); setMsg("ok", "Tahun " + y + " ditambahkan."); refresh(); });
    };
    $("#hrRebuild", el).onclick = function () {
      setMsg("", "Menghitung ulang Year…");
      api("api/heros/rebuild", {}).then(function (r) { setMsg(r.ok ? "ok" : "err", r.ok ? "Year dihitung ulang: " + num(r.assigned) + " model" + (r.conflicts ? " (" + r.conflicts + " model ada di lebih dari satu tahun)" : "") + "." : esc(r.error)); refresh(); });
    };
    $$("[data-del]", el).forEach(function (b) {
      b.onclick = function () {
        var y = +b.getAttribute("data-del");
        if (!window.confirm("Hapus data HEROS tahun " + y + " dari NPRMS? Year model yang berasal dari tahun ini ikut hilang.")) return;
        api("api/heros/year/delete", { year: y }).then(function (r) { setMsg(r.ok ? "ok" : "err", r.ok ? "Data HEROS " + y + " dihapus." : esc(r.error)); refresh(); });
      };
    });
    $("#hrSchSave", el).onclick = function () {
      api("api/heros/schedule", { enabled: $("#hrSchOn", el).checked, hour: +$("#hrSchHour", el).value, tz: $("#hrSchTz", el).value }).then(function (r) { setMsg(r.ok ? "ok" : "err", r.ok ? "Jadwal disimpan." : esc(r.error)); refresh(); });
    };
    $("#hrImport", el).onclick = function () {
      var out = $("#hrPasteMsg", el);
      api("api/heros/import", { text: $("#hrPaste", el).value, replace: $("#hrPasteRep", el).checked }).then(function (r) {
        out.innerHTML = '<div class="hr-msg ' + (r.ok ? "ok" : "err") + '">' + (r.ok ? num(r.imported) + " model diimpor" + (r.skipped ? ", " + r.skipped + " baris dilewati" : "") + "." : esc(r.error)) + "</div>";
        if (r.ok) { $("#hrPaste", el).value = ""; refresh(); }
      });
    };
    var go = function () {
      var q = $("#hrQ", el).value.trim();
      api("api/heros/model?q=" + encodeURIComponent(q)).then(function (r) {
        var o = $("#hrQRes", el);
        if (!r.ok) { o.textContent = r.error; return; }
        o.innerHTML = r.list.length ? r.list.slice(0, 30).map(function (x) { return "<b>" + esc(x.model_name) + "</b> &rarr; " + esc(x.year_code) + ' <span style="opacity:.7">(' + esc(x.source) + ")</span>"; }).join("<br>") + (r.list.length > 30 ? "<br>… " + r.list.length + " hasil" : "") : "Tidak ditemukan.";
      });
    };
    $("#hrSearch", el).onclick = go;
    $("#hrQ", el).onkeydown = function (e) { if (e.key === "Enter") go(); };
  }

  // -------------------------------------------------------------- pull + poll
  function runPull(dry) {
    var years = selYears();
    if (!years.length) return setMsg("err", "Pilih minimal satu tahun.");
    if (!dry && !window.confirm("Data HEROS tahun " + years.join(", ") + " di NPRMS akan DIGANTI penuh dengan data dari API, dan kolom Year diperbarui. Lanjutkan?")) return;
    S.busy = true; render();
    setMsg("", (dry ? "Menguji" : "Menarik") + " data HEROS… (bisa 1–2 menit per tahun)");
    api("api/heros/pull", { years: years, dry: !!dry }).then(function (r) {
      if (!r.ok) { S.busy = false; render(); return setMsg("err", esc(r.error || "Gagal memulai.")); }
      poll(r.job);
    });
  }
  function stopPoll() { if (S.timer) { clearInterval(S.timer); S.timer = null; } }
  function poll(id) {
    stopPoll();
    var tick = function () {
      api("api/heros/job/" + encodeURIComponent(id)).then(function (r) {
        if (!r.ok) { stopPoll(); S.busy = false; render(); return setMsg("err", esc(r.error)); }
        var j = r.job;
        if (j.state !== "done") { setMsg("", (j.dry ? "Menguji" : "Menarik") + " tahun " + esc(j.current) + "… (" + j.results.length + "/" + j.years.length + " selesai)"); return; }
        stopPoll(); S.busy = false;
        var lines = j.results.map(function (x) {
          if (!x.ok) return "• " + x.year + ": GAGAL — " + esc(x.error);
          var t = { imported: "diimpor", unchanged: "isi sama dengan data tersimpan (tidak diimpor ulang)", ready: "siap diimpor (uji)" }[x.status] || x.status;
          return "• " + x.year + ": " + t + " — " + num(x.rows) + " baris, " + num(x.models) + " model" + (x.assigned != null ? ", Year terisi " + num(x.assigned) + " model" + (x.conflicts ? " (" + x.conflicts + " di >1 tahun)" : "") : "");
        });
        var okAll = j.results.every(function (x) { return x.ok; });
        refresh().then(function () { setMsg(okAll ? "ok" : "err", (j.dry ? "Hasil uji:\n" : "Selesai:\n") + lines.join("\n")); });
      });
    };
    S.timer = setInterval(tick, 1500); tick();
  }

  // ------------------------------------------------------------------- start
  var tries = 0, iv = setInterval(function () { tries++; if (install() || tries > 60) clearInterval(iv); }, 300);
})();

