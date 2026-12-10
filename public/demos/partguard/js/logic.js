/* Pure UI logic (no DOM). Loaded by the browser as window.GM_LOGIC and by node tests. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GM_LOGIC = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var WIN_DAYS = { all: null, w1: 7, w2: 14, m1: 30 };
  var REGISTERED = { in_gmes: 1, on_approval: 1 };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function dayDiff(iso, today) {
    var a = Date.parse(iso + "T00:00:00Z"), b = Date.parse(today + "T00:00:00Z");
    return isNaN(a) || isNaN(b) ? null : Math.round((a - b) / 86400000);
  }
  // window = prod date within N days from today (overdue dates are included: they are the most urgent)
  function inWindow(prod, win, today) {
    if (!WIN_DAYS[win]) return true;
    if (!prod) return false;
    var d = dayDiff(prod, today);
    return d !== null && d <= WIN_DAYS[win];
  }
  function isRegistered(r) { return !!REGISTERED[r.state]; }

  function haystack(r, labels) {
    return [r.model_suffix, r.region, r.pic, r.prod_date, r.part_no, r.item_id, r.item_name, r.value, labels[r.state] || r.state, r.approval_id, r.source || "", r.caption || ""].join(" \u0001 ").toLowerCase();
  }
  function colValue(r, key) { return key === "pic" && !r.pic ? "" : r[key] == null ? "" : String(r[key]); }

  // o = { q, filters:{key:value}, showReg, win, today, labels }
  function applyFilters(rows, o) {
    var q = String(o.q || "").trim().toLowerCase();
    var f = o.filters || {};
    var keys = Object.keys(f).filter(function (k) { return f[k] !== "" && f[k] != null; });
    var stateSet = f.state && REGISTERED[f.state];
    return rows.filter(function (r) {
      if (!o.showReg && !stateSet && isRegistered(r)) return false;
      if (!inWindow(r.prod_date, o.win || "all", o.today)) return false;
      if (q && haystack(r, o.labels || {}).indexOf(q) < 0) return false;
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i], want = String(f[k]), have = colValue(r, k);
        if (k === "region" || k === "pic" || k === "state") { if (want === "__none__" ? have !== "" : have !== want) return false; }
        else if (have.toLowerCase().indexOf(want.toLowerCase()) < 0) return false;
      }
      return true;
    });
  }
  function sortRows(rows, key, dir) {
    if (!key || !dir) return rows.slice();
    return rows.slice().sort(function (a, b) {
      var av = colValue(a, key), bv = colValue(b, key);
      if (av === bv) return a.id - b.id;
      if (av === "") return 1;
      if (bv === "") return -1;
      return av.localeCompare(bv, undefined, { numeric: true, sensitivity: "base" }) * dir;
    });
  }
  function paginate(rows, page, size) {
    var pages = Math.max(1, Math.ceil(rows.length / size));
    var p = Math.min(Math.max(1, page), pages);
    return { page: p, pages: pages, total: rows.length, from: rows.length ? (p - 1) * size + 1 : 0, to: Math.min(rows.length, p * size), rows: rows.slice((p - 1) * size, p * size) };
  }
  function regionStats(rows, win, today) {
    var m = {};
    rows.forEach(function (r) {
      if (isRegistered(r) || !inWindow(r.prod_date, win, today)) return;
      m[r.region] = (m[r.region] || 0) + 1;
    });
    return Object.keys(m).map(function (k) { return { region: k, count: m[k] }; }).sort(function (a, b) { return b.count - a.count || a.region.localeCompare(b.region); });
  }
  function kpis(rows) {
    var k = { rows: rows.length, missing: 0, ready: 0, no_rule: 0, conflict: 0, unsupported: 0, blocked_file: 0, unchecked: 0, check_error: 0, in_gmes: 0, on_approval: 0, unitsReady: 0 };
    var units = {};
    rows.forEach(function (r) {
      if (k[r.state] != null) k[r.state]++;
      if (!isRegistered(r)) k.missing++;
      if (r.state === "ready") units[r.model + "|" + r.item_id] = 1;
    });
    k.unitsReady = Object.keys(units).length;
    return k;
  }
  function distinct(rows, key) {
    var s = {};
    rows.forEach(function (r) { s[colValue(r, key)] = 1; });
    return Object.keys(s).sort(function (a, b) { return a.localeCompare(b); });
  }
  function fmtYmd(y) { return /^\d{8}$/.test(String(y || "")) ? y.slice(0, 4) + "-" + y.slice(4, 6) + "-" + y.slice(6) : String(y || ""); }
  function pct(done, total) { return total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0; }

  return { applyFilters: applyFilters, sortRows: sortRows, paginate: paginate, regionStats: regionStats, kpis: kpis, distinct: distinct, inWindow: inWindow, dayDiff: dayDiff, esc: esc, fmtYmd: fmtYmd, pct: pct, isRegistered: isRegistered };
});

