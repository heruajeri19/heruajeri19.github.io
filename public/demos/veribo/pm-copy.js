// public/pm-copy.js  -  one reliable "copy to clipboard" for PRISM.
//
//   window.PM_copy(text)  ->  Promise
//     resolves  : the text is on the clipboard (browser clipboard, or the classic textarea method)
//     rejects   : both failed; a small box with the text already selected is shown ("press Ctrl+C"),
//                 so the user can still copy it by hand. The box closes by itself after the copy.
//
// Why: navigator.clipboard.writeText() can be REFUSED by the browser at random moments (window not focused, page inside a frame
// without clipboard permission, the click was too long ago). The old code either gave up at once, or reported "Copied"
// even when the copy had failed. Now: 1) clipboard API  2) hidden textarea + execCommand  3) a box to copy by hand.
(function () {
  "use strict";
  if (window.PM_copy) return;

  function legacy(text) {
    let ta = null;
    try {
      ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.setAttribute("aria-hidden", "true");
      ta.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none";
      // inside the open dialog (if any), so the browser keeps the focus where it is allowed to copy
      const host = document.querySelector(".modal-overlay:not([hidden]) .modal, [role=dialog]") || document.body;
      host.appendChild(ta);
      ta.focus({ preventScroll: true });
      ta.select();
      ta.setSelectionRange(0, text.length);
      return !!document.execCommand("copy");
    } catch (_) {
      return false;
    } finally {
      if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
    }
  }

  let box = null;
  function closeBox() {
    if (box && box.parentNode) box.parentNode.removeChild(box);
    box = null;
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("copy", onCopy, true);
  }
  function onKey(e) { if (e.key === "Escape") closeBox(); }
  function onCopy() {
    if (!box) return;
    const m = box.querySelector(".pmcp-msg");
    if (m) { m.textContent = "Copied."; m.style.color = "#1e9e56"; }
    setTimeout(closeBox, 700);
  }
  function manual(text) {
    closeBox();
    box = document.createElement("div");
    box.setAttribute("role", "dialog");
    box.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:100000;width:min(460px,92vw);background:#fff;border:1px solid #e6e8ee;" +
      "border-radius:12px;box-shadow:0 14px 40px rgba(20,20,43,.28);padding:12px 14px;font:13px Inter,Arial,sans-serif;color:#30304b";
    const long = text.length > 160;
    box.innerHTML = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><b style="font-size:13px">Could not copy automatically</b>' +
      '<span class="pmcp-msg" style="color:#d0342c;font-size:12px">Press Ctrl+C (the text is selected)</span>' +
      '<button type="button" class="pmcp-x" aria-label="Close" style="margin-left:auto;border:none;background:none;font-size:18px;line-height:1;cursor:pointer;color:#81899C">&times;</button></div>' +
      '<textarea readonly style="width:100%;box-sizing:border-box;height:' + (long ? 120 : 38) + 'px;resize:vertical;border:1px solid #dfe3ea;border-radius:8px;padding:8px;font:12px ui-monospace,Menlo,Consolas,monospace;color:#30304b"></textarea>';
    const ta = box.querySelector("textarea");
    ta.value = text;
    document.body.appendChild(box);
    box.querySelector(".pmcp-x").addEventListener("click", closeBox);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("copy", onCopy, true);
    setTimeout(function () { try { ta.focus({ preventScroll: true }); ta.select(); ta.setSelectionRange(0, text.length); } catch (_) {} }, 0);
  }

  window.PM_copy = function (text) {
    text = String(text == null ? "" : text);
    const fallback = function () {
      if (legacy(text)) return;
      manual(text);
      throw new Error("copy blocked");
    };
    if (navigator.clipboard && window.isSecureContext && typeof navigator.clipboard.writeText === "function") {
      let p;
      try { p = Promise.resolve(navigator.clipboard.writeText(text)); } catch (e) { p = Promise.reject(e); }
      return p.then(function () {}, function () { return fallback(); });     // refused -> classic method -> manual box
    }
    try { fallback(); } catch (e) { return Promise.reject(e); }
    return Promise.resolve();
  };
})();
