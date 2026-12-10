// public/prism-v43-dash.js  -  PRISM V4.3: "Validation" in the Dashboard METHOD filter (All methods / Self Check / Automation / Judgement / Validation).
//   Every Dashboard item { t: team, m: model suffix, due, bf, mt.rs } gets its status from the stored Validation result of its team:
//     LABEL -> Label rules, MANUAL -> Manual rules, BOX / PACKING -> Box & Packing rules (group P)
//     OK or No rule -> OK   |   NG -> NG   |   not validated yet / check manually -> Pending (Delayed when past the due date)
//     Waiting for Release stays Waiting for Release (same as the other methods)
//   Accounts without Validation access see the button greyed out ("Coming soon").
//   Works next to methods.js: it hooks DASH.items so methods.js' own mapping is kept for the other methods.
(function () {
  "use strict";
  if (window.PRISM_V43_DASH) return;
  window.PRISM_V43_DASH = true;
  const BASE = (typeof API_BASE === "string" ? API_BASE : "");
  const $ = (s, r) => (r || document).querySelector(s);
  const TEAM_G = { LABEL: "L", MANUAL: "B", BOX: "P", PACKING: "P", BOXPACK: "P" };
  const S = { data: {}, at: 0, busy: false, err: "" };
  const TTL = 60 * 1000;
  const getPM = () => (window.PM || null);
  const isVal = () => { const pm = getPM(); return !!(pm && pm.dashMethod === "VAL"); };
  const noVal = () => window.PRISM_V4_NOVAL === true;
  const getDash = () => { try { return typeof DASH !== "undefined" ? DASH : null; } catch (_) { return null; } };
  const toast = (m, ok) => { try { showToast(m, ok); } catch (_) {} };

  async function loadSummaries() {
    if (S.busy) return; S.busy = true;
    try {
      const out = {};
      await Promise.all(["L", "B", "P"].map(async (g) => {
        const r = await fetch(BASE + "api/npdm-ival/summary?group=" + g, { credentials: "same-origin", headers: { "X-PM": "1" } });
        const j = await r.json().catch(() => null);
        if (!r.ok || !j || j.ok === false) throw new Error((j && j.error) || ("HTTP " + r.status));
        out[g] = j.map || {};
      }));
      S.data = out; S.err = "";
    } catch (e) { S.err = String(e && e.message || e); }
    S.at = Date.now(); S.busy = false;
    if (isVal()) rerender();
  }
  const fresh = () => S.at && Date.now() - S.at < TTL;

  function stOf(i, today) {
    const mt = i.mt || {};
    if (mt.rs === "Waiting for Release" || i.st === "Waiting for Release") return "Waiting for Release";
    const g = TEAM_G[String(i.t || "").toUpperCase()];
    const d = g && S.data[g] ? S.data[g][i.m] : null, code = d ? d[0] : "";
    if (code === "OK" || code === "NO_RULE") return "OK";
    if (code === "NG") return "NG";
    const late = !!(i.due && /^\d{4}-/.test(i.due) && today && today > i.due && !i.bf);
    return late ? "Delayed" : "Pending";
  }
  function mapVal(arr, today) { return (arr || []).map((i) => Object.assign({}, i, { st: stOf(i, today) })); }

  // methods.js does:  DASH.__mapped = __raw.map(mapItem); DASH.items = DASH.__mapped;   (mapItem leaves the item as is for "VAL")
  // the setter below replaces that array by the Validation statuses and keeps DASH.__mapped equal to it, so __raw is never overwritten.
  function hook(D) {
    if (!D || D.__v43) return;
    let cur = D.items;
    try {
      Object.defineProperty(D, "items", {
        configurable: true, enumerable: true,
        get() { return cur; },
        set(v) {
          if (isVal() && Array.isArray(v) && !noVal()) {
            const out = mapVal(v, D.today);
            cur = out;
            try { D.__mapped = out; } catch (_) {}
          } else cur = v;
        }
      });
      Object.defineProperty(D, "__v43", { value: true, enumerable: false });
    } catch (_) { /* frozen object: nothing to do */ }
  }

  let rerendering = false;
  function rerender() {
    if (rerendering) return; rerendering = true;
    try { if (typeof dashResetFilters === "function") dashResetFilters(); } catch (_) {}
    try { if (typeof renderDashboard === "function") renderDashboard(); } catch (_) {}
    rerendering = false;
  }

  function addButton() {
    const el = $("#mDashFilter"); if (!el) return;
    let b = el.querySelector('[data-dm="VAL"]');
    if (!b) {
      b = document.createElement("button"); b.type = "button"; b.className = "m-df"; b.setAttribute("data-dm", "VAL");
      b.textContent = "Validation";
      b.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        if (noVal()) { toast("Validation: coming soon.", false); return; }
        const pm = getPM(); if (!pm) return;
        pm.dashMethod = "VAL"; try { localStorage.setItem("pmDashMethod", "VAL"); } catch (_) {}
        if (!fresh()) loadSummaries();
        rerender();
      });
      el.appendChild(b);
    }
    const on = isVal() && !noVal();
    b.classList.toggle("on", on);
    if (on) Array.from(el.querySelectorAll("[data-dm]")).forEach((x) => { if (x !== b) x.classList.remove("on"); });
    b.style.opacity = noVal() ? ".45" : "";
    b.title = noVal() ? "Validation: coming soon" : "Status from Validation only (NPDM rules on the full BOM). OK and No rule = OK, NG = NG, not validated yet = Pending" + (S.err ? "\nCould not read the results: " + S.err : "");
  }

  // the person who has no Validation access but kept "VAL" from before: back to All methods
  function guard() {
    const pm = getPM();
    if (pm && pm.dashMethod === "VAL" && noVal()) { pm.dashMethod = "ALL"; try { localStorage.setItem("pmDashMethod", "ALL"); } catch (_) {} rerender(); }
  }

  (function wrap() {
    const o = window.renderDashboard;
    if (typeof o !== "function" || o.__v43) return;
    const f = function () {
      hook(getDash());
      if (isVal() && !noVal() && !fresh()) loadSummaries();
      const r = o.apply(this, arguments);
      try { addButton(); } catch (_) {}
      return r;
    };
    f.__v43 = true;
    window.renderDashboard = f;
  })();

  setInterval(() => {
    try { hook(getDash()); } catch (_) {}
    try { guard(); } catch (_) {}
    try { addButton(); } catch (_) {}
    try { const v = $("#view-dashboard"); if (isVal() && v && v.offsetParent !== null && S.at && Date.now() - S.at > TTL) loadSummaries(); } catch (_) {}
  }, 800);

  window.PRISM_V43 = { _t: { stOf, mapVal, hook, S, loadSummaries, addButton } };
})();
