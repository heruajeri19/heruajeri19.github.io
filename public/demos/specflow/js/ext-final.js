/* ext-final.js — PATCH 2026-11-23: mass approval on the Final Approval page.
 * Tick several MPS (or "select all ready") → ONE note → Approve all. Rejecting stays one by one (each NG needs its own reason). */
"use strict";
(function () {
  const X = (window.MPSX = window.MPSX || {});
  const orig = window.viewFinal || (typeof viewFinal === "function" ? viewFinal : null);
  // app.js declares viewFinal as a plain function; route() calls it by name, so we re-declare through the global object too.
  async function enhanced() {
    await orig();
    const cards = [...document.querySelectorAll("#view > .card")].filter((c) => c.querySelector("[onclick^='finalDecide']"));
    if (cards.length < 2) return;                                  // nothing to "mass" approve
    const bar = document.createElement("div");
    bar.className = "card final-bulk-bar";
    bar.innerHTML = `<div class="flex-between" style="flex-wrap:wrap;gap:8px">
      <div><label class="check-inline"><input type="checkbox" id="fbAll"><span><b>Select all</b></span></label>
        <span class="muted" id="fbCount" style="margin-left:10px">0 selected</span></div>
      <button class="btn ok" id="fbGo" disabled>✅ Approve selected…</button></div>`;
    cards[0].parentNode.insertBefore(bar, cards[0]);
    cards.forEach((c) => {
      const m = (c.querySelector("[onclick^='finalDecide']").getAttribute("onclick").match(/finalDecide\((\d+)/) || [])[1];
      if (!m) return;
      const h = c.querySelector("h3");
      const ck = document.createElement("input");
      ck.type = "checkbox"; ck.className = "fb-ck"; ck.value = m; ck.style.marginRight = "10px";
      h.prepend(ck);
    });
    const cks = () => [...document.querySelectorAll(".fb-ck")];
    const upd = () => { const n = cks().filter((c) => c.checked).length; $("#fbCount").textContent = `${n} selected`; $("#fbGo").disabled = !n; $("#fbGo").textContent = n ? `✅ Approve ${n} selected…` : "✅ Approve selected…"; };
    $("#fbAll").onchange = (e) => { cks().forEach((c) => (c.checked = e.target.checked)); upd(); };
    cks().forEach((c) => (c.onchange = upd));
    $("#fbGo").onclick = () => {
      const ids = cks().filter((c) => c.checked).map((c) => Number(c.value));
      const codes = cks().filter((c) => c.checked).map((c) => c.closest(".card").querySelector("h3").textContent.trim().split(" — ")[0]);
      commentEditorModal(`Approve ${ids.length} MPS — one note for all`, true, async (comment) => {
        try {
          const r = await api("/api/approvals/final-bulk", { method: "POST", body: { mps_ids: ids, comment } });
          closeModal();
          const bad = r.results.filter((x) => !x.ok);
          if (bad.length) modal("Mass approval result", `<p><b>${r.approved}</b> approved · <b style="color:var(--danger,#c0392b)">${r.failed}</b> could not be approved</p>
            <div class="table-wrap"><table><tbody>${bad.map((x) => `<tr><td class="mono">${esc(x.ticket_code)}</td><td>${esc(x.message)}</td></tr>`).join("")}</tbody></table></div>
            <div class="flex" style="margin-top:12px"><button class="btn primary" onclick="closeModal()">OK</button></div>`);
          else toast(`${r.approved} MPS approved`);
          refreshCounts(); route();
        } catch (e) { toast(e.message, true); }
      });
      void codes;
    };
  }
  window.viewFinal = enhanced;
})();
