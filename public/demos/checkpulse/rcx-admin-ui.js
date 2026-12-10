/* rcx-admin-ui.js - [ADM-2] Menu sidebar + halaman "Admin Settings" (hanya tampil untuk admin). */
(function () {
  "use strict";
  var PAGE = "admins", ST = { list: [], q: "", me: "", busy: false, msg: "", bad: false, ready: false };
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function api(path, method, body) {
    var o = { method: method || "GET", credentials: "same-origin", headers: { "X-RCX": "1" } };
    if (body) { o.headers["Content-Type"] = "application/json"; o.body = JSON.stringify(body); }
    return fetch("api/admins" + (path || ""), o).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; }).then(function (d) {
        if (!d || d.ok === false) throw new Error((d && d.error) || ("HTTP " + r.status));
        return d;
      });
    });
  }
  function css() {
    if ($("#adm-css")) return;
    var s = document.createElement("style"); s.id = "adm-css";
    s.textContent =
      "#page-admins .adm-card{border:1px solid rgba(127,127,127,.25);border-radius:12px;padding:16px;margin-top:14px;background:rgba(127,127,127,.05)}" +
      "#page-admins .adm-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}" +
      "#page-admins .adm-row input[type=text]{padding:8px 10px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit;min-width:180px;font:inherit}" +
      "#page-admins .adm-btn{padding:8px 14px;border-radius:8px;border:1px solid rgba(127,127,127,.4);background:transparent;color:inherit;cursor:pointer;font:inherit}" +
      "#page-admins .adm-btn.pri{background:#a50034;border-color:#a50034;color:#fff}" +
      "#page-admins .adm-btn:disabled{opacity:.5;cursor:default}" +
      "#page-admins .adm-t{width:100%;border-collapse:collapse;margin-top:10px;font-size:13px}" +
      "#page-admins .adm-t th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.04em;opacity:.7;padding:8px;border-bottom:1px solid rgba(127,127,127,.3)}" +
      "#page-admins .adm-t td{padding:8px;border-bottom:1px solid rgba(127,127,127,.15)}" +
      "#page-admins .adm-tag{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;border:1px solid rgba(127,127,127,.4)}" +
      "#page-admins .adm-tag.lock{background:rgba(165,0,52,.12);border-color:rgba(165,0,52,.4)}" +
      "#page-admins .adm-msg{margin-top:10px;font-size:13px;color:#1a7f37}#page-admins .adm-msg.bad{color:#c62828}" +
      "#page-admins .adm-x{color:#c62828;cursor:pointer;background:none;border:0;font:inherit}" +
      "#page-admins .adm-mute{opacity:.7;font-size:12px}";
    document.head.appendChild(s);
  }
  function fdate(v) { return v ? String(v).slice(0, 16).replace("T", " ") : ""; }
  function rows() {
    var k = ST.q.trim().toLowerCase();
    return ST.list.filter(function (a) { return !k || a.sso.indexOf(k) >= 0 || String(a.name || "").toLowerCase().indexOf(k) >= 0; });
  }
  function render() {
    var el = $("#page-admins"); if (!el) return;
    var keep = $("#adm-q", el), foc = keep && document.activeElement === keep, pos = keep ? keep.selectionStart : 0;
    var rs = rows(), b = ST.busy ? " disabled" : "";
    var body = rs.map(function (a) {
      var tag = a.locked ? '<span class="adm-tag lock">terkunci (' + esc(a.source) + ")</span>" : '<span class="adm-tag">' + esc(a.source === "mapping" ? "Business Mapping" : a.source) + "</span>";
      var act = a.locked ? '<span class="adm-mute">-</span>' : '<button type="button" class="adm-x" data-del="' + esc(a.sso) + '"' + b + ">Hapus</button>";
      return "<tr><td><b>" + esc(a.sso) + "</b>" + (a.sso === ST.me ? ' <span class="adm-mute">(Anda)</span>' : "") + "</td><td>" + esc(a.name) + "</td><td>" + tag + "</td><td>" + esc(a.by) + (a.at ? ' <span class="adm-mute">' + esc(fdate(a.at)) + "</span>" : "") + "</td><td>" + act + "</td></tr>";
    }).join("") || '<tr><td colspan="5" class="adm-mute">Tidak ada data.</td></tr>';
    el.innerHTML =
      '<div class="pic-head"><div><h2>Admin Settings</h2><div class="sub">Admin boleh mengubah Builder, Settings, HEROS, dan semua pengaturan Report Center. Admin terkunci berasal dari server (env/bootstrap) dan tidak bisa dihapus dari sini.</div></div></div>' +
      '<div class="adm-card"><div class="adm-row"><input type="text" id="adm-id" placeholder="SSO ID (mis. nama.belakang)" maxlength="64"/><input type="text" id="adm-nm" placeholder="Nama (opsional)" maxlength="120"/>' +
      '<button type="button" class="adm-btn pri" id="adm-add"' + b + '>+ Tambah admin</button>' +
      '<span style="flex:1"></span><label class="adm-mute"><input type="checkbox" id="adm-rs"/> termasuk yang pernah dihapus</label>' +
      '<button type="button" class="adm-btn" id="adm-sync"' + b + '>Sync dari Business Mapping</button></div>' +
      '<div class="adm-msg' + (ST.bad ? " bad" : "") + '" id="adm-msg" role="status">' + esc(ST.msg) + "</div></div>" +
      '<div class="adm-card"><div class="adm-row"><input type="text" id="adm-q" placeholder="Cari SSO ID / nama..." value="' + esc(ST.q) + '"/><span class="adm-mute">' + rs.length + " / " + ST.list.length + " admin</span></div>" +
      '<table class="adm-t"><thead><tr><th>SSO ID</th><th>Nama</th><th>Sumber</th><th>Ditambahkan oleh</th><th></th></tr></thead><tbody>' + body + "</tbody></table></div>";
    if (foc) { var n = $("#adm-q", el); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } }
  }
  function say(m, bad) { ST.msg = m || ""; ST.bad = !!bad; }
  function run(p, ok) {
    ST.busy = true; render();
    return p.then(function (d) { if (d.admins) ST.list = d.admins; say(ok ? ok(d) : "", false); })
      .catch(function (e) { say(e.message || String(e), true); })
      .then(function () { ST.busy = false; render(); });
  }
  function load() {
    return api("").then(function (d) { ST.list = d.admins || []; ST.me = d.me || ""; ST.ready = true; render(); })
      .catch(function (e) { say(e.message, true); render(); });
  }
  function bind(el) {
    el.addEventListener("click", function (e) {
      var t = e.target;
      if (t.id === "adm-add") {
        var id = $("#adm-id", el).value, nm = $("#adm-nm", el).value;
        if (!id.trim()) { say("SSO ID wajib diisi.", true); render(); return; }
        run(api("", "POST", { sso: id, name: nm }), function (d) { return "Admin ditambahkan: " + d.sso; });
      } else if (t.id === "adm-sync") {
        var rs = !!($("#adm-rs", el) || {}).checked;
        run(api("/sync", "POST", { restore: rs }), function (d) { var r = d.result || {}; return "Sync selesai: " + r.added + " baru, " + r.restored + " dipulihkan (dari " + r.total + " creator di Business Mapping)."; });
      } else if (t.getAttribute && t.getAttribute("data-del")) {
        var s = t.getAttribute("data-del");
        if (!window.confirm("Hapus admin " + s + "?" + (s === ST.me ? "\nAnda akan kehilangan akses admin." : ""))) return;
        run(api("/" + encodeURIComponent(s), "DELETE"), function () { return "Admin dihapus: " + s; }).then(function () { if (s === ST.me) location.reload(); });
      }
    });
    el.addEventListener("input", function (e) { if (e.target.id === "adm-q") { ST.q = e.target.value; render(); } });
    el.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.target.id === "adm-id" || e.target.id === "adm-nm")) { var b = $("#adm-add", el); if (b) b.click(); } });
  }
  function setLabel(root, text) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, done = false;
    while ((n = w.nextNode())) { if (n.nodeValue.trim().length > 2) { n.nodeValue = text; done = true; break; } }
    return done;
  }
  function manualSwitch() {
    document.querySelectorAll(".nav-item").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-page") === PAGE); });
    document.querySelectorAll(".page").forEach(function (p) { p.classList.toggle("active", p.id === "page-admins"); });
    var t = $("#pageTitle"); if (t) t.textContent = "Admin Settings";
    var sb = $("#syncBtn"); if (sb) sb.style.display = "none";
    load();
  }
  function mount() {
    if ($('.nav-item[data-page="' + PAGE + '"]')) return true;
    var tpl = $('.nav-item[data-page="personalize"]') || $('.nav-item[data-page="rcx3"]') || $(".nav-item");
    var host = $("#page-rcx3") || $("#page-pic") || $("#page-personalize");
    if (!tpl || !host || !host.parentNode) return false;
    css();
    var sec = document.createElement("section"); sec.className = "page"; sec.id = "page-admins"; host.parentNode.appendChild(sec); bind(sec);
    var b = tpl.cloneNode(true); b.classList.remove("active"); b.removeAttribute("id"); b.setAttribute("data-page", PAGE); b.title = "Admin Settings"; b.style.display = "none";
    setLabel(b, "Admin Settings");
    var svg = b.querySelector("svg");
    if (svg) { if (!svg.getAttribute("viewBox")) svg.setAttribute("viewBox", "0 0 24 24"); svg.innerHTML = '<path d="M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 12l2 2 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'; }
    tpl.parentNode.insertBefore(b, tpl.nextSibling);
    b.addEventListener("click", function (e) { e.preventDefault(); if (typeof window.__bcprcSwitchTo === "function") window.__bcprcSwitchTo(PAGE); else manualSwitch(); });
    document.addEventListener("bcprc:page-changed", function (e) { if (e.detail && e.detail.page === PAGE) load(); });
    api("/me").then(function (d) { if (d.isAdmin) { b.style.display = ""; ST.me = d.sso || ""; } else { b.remove(); sec.remove(); } }).catch(function () { b.remove(); sec.remove(); });
    return true;
  }
  var tries = 0, iv = setInterval(function () { if (mount() || ++tries > 60) clearInterval(iv); }, 300);
})();
