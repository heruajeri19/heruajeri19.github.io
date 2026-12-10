/* ============================================================================
 *  user-identity.js (v9.1) — user identity in the top-right corner.
 *  The name now comes ONLY from SSO on the server (GET api/me), the same way
 *  as the other systems. No prompt, no manual name, no click-to-rename.
 *   - Name: SSO full name shown in Title Case (display only; the DB keeps the
 *     exact SSO value — the server overwrites "by" with the SSO name).
 *   - Subtitle: full SSO department, e.g. "Part Leader/LGERC TV ...".
 *   - No / expired SSO: "Not signed in" (yellow banner comes from nprms-v9.js).
 *  window.__prmsUser.get() is still used by qsg-ui.js for "Verified By".
 * ========================================================================== */
(function () {
  "use strict";
  var currentName = "";
  var currentDept = "";
  var state = "loading"; // loading | ok | none | expired

  // Remove the old manually-typed name from this browser.
  try { localStorage.removeItem("prms.user.name"); localStorage.removeItem("prms.user.asked"); } catch (e) {}

  // "HERU AJERI RAMADHANI" -> "Heru Ajeri Ramadhani" (display only)
  function prettify(raw) {
    var s = String(raw || "").trim().replace(/\s+/g, " ");
    if (!s) return "";
    if (s === s.toUpperCase() || s === s.toLowerCase()) {
      s = s.toLowerCase().replace(/(^|[\s(\-'])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); });
    }
    return s;
  }
  function initialsOf(name) {
    var parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "--";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  function paint() {
    var box = document.getElementById("userBox");
    var av = document.getElementById("userAvatar");
    var tx = document.getElementById("userText");
    if (!av || !tx) return;
    if (box) { box.style.cursor = "default"; box.title = currentName ? "Signed in via SSO" : ""; }
    if (state === "ok" && currentName) {
      av.textContent = initialsOf(currentName);
      tx.innerHTML = esc(currentName) + (currentDept ? '<br/><span class="user-team">' + esc(currentDept) + "</span>" : "");
    } else if (state === "loading") {
      av.textContent = "--";
      tx.innerHTML = '<span class="user-team">Loading…</span>';
    } else {
      av.textContent = "--";
      tx.innerHTML = "Not signed in" + '<br/><span class="user-team">' +
        (state === "expired" ? "Session expired — refresh the page" : "Open via the published app (SSO)") + "</span>";
    }
  }

  function load() {
    fetch("api/me", { credentials: "same-origin" })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var i = d && d.identity;
        if (!d || !d.found || !i) { state = "none"; currentName = ""; currentDept = ""; }
        else if (i.expired) { state = "expired"; currentName = ""; currentDept = ""; }
        else { state = "ok"; currentName = prettify(i.fullName || i.sso); currentDept = String(i.department || "").trim(); }
        paint();
        try { document.dispatchEvent(new CustomEvent("prms:user-changed", { detail: { name: currentName } })); } catch (e) {}
      })
      .catch(function () { state = "none"; paint(); });
  }

  function mount() {
    if (!document.getElementById("userBox")) { setTimeout(mount, 300); return; }
    paint();
    load();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();

  window.__prmsUser = {
    get: function () { return currentName; },
    initials: function () { return initialsOf(currentName); },
    // Kept for compatibility: the name can no longer be set manually.
    set: function () { return false; },
    ask: function () {},
    pretty: prettify,
  };
})();

