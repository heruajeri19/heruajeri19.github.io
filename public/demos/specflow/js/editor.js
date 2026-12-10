/* editor.js — tiny self-contained rich-text editor with table + image support,
 * an image annotation tool (colored OUTLINE boxes), a visual text-colour
 * swatch picker, and (for the main Description editor only) a reusable
 * Description Template manager. No CDN dependencies. */
"use strict";

(function () {
  const ALLOWED_TAGS = new Set([
    "P", "BR", "B", "STRONG", "I", "EM", "U", "S", "STRIKE", "SUB", "SUP",
    "H1", "H2", "H3", "H4", "UL", "OL", "LI", "A", "BLOCKQUOTE", "CODE", "PRE",
    "HR", "SPAN", "DIV", "TABLE", "THEAD", "TBODY", "TR", "TD", "TH", "IMG",
  ]);
  const ALLOWED_ATTR = {
    A: ["href", "target", "rel", "title"], IMG: ["src", "alt", "title", "width", "height"],
    TD: ["colspan", "rowspan"], TH: ["colspan", "rowspan"],
    SPAN: ["style"], P: ["style"], DIV: ["style"], TABLE: ["style"], TR: ["style"],
  };
  const SAFE_STYLE = /^(color|background-color|text-align|font-weight|font-style|text-decoration|width)$/i;

  function sanitizeStyle(value) {
    return String(value || "").split(";").map((d) => d.trim()).filter(Boolean)
      .filter((d) => {
        const [prop, val] = d.split(":");
        if (!prop || !val) return false;
        if (!SAFE_STYLE.test(prop.trim())) return false;
        return !/(url\s*\(|expression|javascript:|vbscript:)/i.test(val);
      }).join("; ");
  }

  const DROP_WITH_CONTENT = new Set([
    "SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "APPLET", "LINK", "META",
    "BASE", "FORM", "INPUT", "BUTTON", "SELECT", "TEXTAREA", "NOSCRIPT", "SVG",
  ]);

  function sanitize(html) {
    const doc = document.implementation.createHTMLDocument("x");
    doc.body.innerHTML = String(html || "");

    const walk = (node) => {
      let child = node.firstChild;
      while (child) {
        const next = child.nextSibling;
        if (child.nodeType === 3) { child = next; continue; }
        if (child.nodeType !== 1) { child.remove(); child = next; continue; }

        if (DROP_WITH_CONTENT.has(child.tagName)) { child.remove(); child = next; continue; }

        if (!ALLOWED_TAGS.has(child.tagName)) {
          const first = child.firstChild;
          while (child.firstChild) node.insertBefore(child.firstChild, child);
          child.remove();
          child = first || next;
          continue;
        }

        const allowed = ALLOWED_ATTR[child.tagName] || [];
        for (const attr of [...child.attributes]) {
          const name = attr.name.toLowerCase();
          if (name.startsWith("on") || !allowed.includes(name)) { child.removeAttribute(attr.name); continue; }
          if (name === "style") {
            const clean = sanitizeStyle(attr.value);
            if (clean) child.setAttribute("style", clean); else child.removeAttribute("style");
          }
          if ((name === "href" || name === "src") &&
              /^\s*(javascript|vbscript|data(?!:image\/(png|jpe?g|gif|webp);))/i.test(attr.value)) {
            child.removeAttribute(attr.name);
          }
        }
        if (child.tagName === "A" && child.getAttribute("href")) {
          child.setAttribute("target", "_blank"); child.setAttribute("rel", "noopener noreferrer");
        }
        walk(child);
        child = next;
      }
    };
    walk(doc.body);
    return doc.body.innerHTML;
  }

  // ===========================================================================
  // Image annotation — colored OUTLINE boxes, size set by dragging.
  // ===========================================================================
  const ANNOTATE_COLORS = [
    { key: "red", label: "Red", css: "#e53935" },
    { key: "blue", label: "Blue", css: "#1e88e5" },
    { key: "green", label: "Green", css: "#43a047" },
  ];
  const BOX_LINE_WIDTH_FRAC = 0.006;

  function openAnnotator(imgEl) {
    const srcImg = new Image();
    srcImg.crossOrigin = "anonymous";
    srcImg.onload = () => buildAnnotatorUI(imgEl, srcImg);
    srcImg.onerror = () => alert("Could not load this image for annotation.");
    srcImg.src = imgEl.src;
  }

  function buildAnnotatorUI(imgEl, srcImg) {
    const nw = srcImg.naturalWidth || srcImg.width;
    const nh = srcImg.naturalHeight || srcImg.height;

    const overlay = document.createElement("div");
    overlay.className = "annotate-overlay";
    overlay.innerHTML = `
      <div class="annotate-box">
        <div class="annotate-head">
          <b>Mark up image</b>
          <span class="muted">Drag on the image to draw a box — its size follows how far you drag.</span>
        </div>
        <div class="annotate-toolbar">
          ${ANNOTATE_COLORS.map((c, i) => `<button type="button" class="annotate-color${i === 0 ? " active" : ""}"
              data-color="${c.key}" style="--sw:${c.css}" title="${c.label} box">${c.label}</button>`).join("")}
          <span class="annotate-spacer"></span>
          <button type="button" class="btn sm" id="annUndo">↺ Undo last</button>
          <button type="button" class="btn sm" id="annClear">Clear all</button>
        </div>
        <div class="annotate-canvas-wrap">
          <canvas class="annotate-canvas"></canvas>
        </div>
        <div class="annotate-foot">
          <button type="button" class="btn primary" id="annDone">✓ Done</button>
          <button type="button" class="btn" id="annCancel">Cancel</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const canvas = overlay.querySelector(".annotate-canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = nw;
    canvas.height = nh;

    const fit = () => {
      const maxW = Math.min(window.innerWidth * 0.86, 980);
      const maxH = window.innerHeight * 0.6;
      const scale = Math.min(1, maxW / nw, maxH / nh);
      canvas.style.width = Math.round(nw * scale) + "px";
      canvas.style.height = Math.round(nh * scale) + "px";
    };
    fit();
    window.addEventListener("resize", fit);

    const boxes = [];
    let activeColor = ANNOTATE_COLORS[0].key;
    let drag = null;

    function colorCss(key) { return (ANNOTATE_COLORS.find((c) => c.key === key) || ANNOTATE_COLORS[0]).css; }

    function redraw(liveBox) {
      ctx.clearRect(0, 0, nw, nh);
      ctx.drawImage(srcImg, 0, 0, nw, nh);
      const lw = Math.max(2, Math.round(Math.max(nw, nh) * BOX_LINE_WIDTH_FRAC));
      const all = liveBox ? [...boxes, liveBox] : boxes;
      for (const b of all) {
        ctx.strokeStyle = colorCss(b.color);
        ctx.lineWidth = lw;
        ctx.strokeRect(b.x + lw / 2, b.y + lw / 2, Math.max(1, b.w - lw), Math.max(1, b.h - lw));
      }
    }
    redraw();

    function toCanvasCoords(evt) {
      const rect = canvas.getBoundingClientRect();
      const p = evt.touches && evt.touches.length ? evt.touches[0] : (evt.changedTouches && evt.changedTouches.length ? evt.changedTouches[0] : evt);
      const cx = p.clientX - rect.left;
      const cy = p.clientY - rect.top;
      return { x: (cx / rect.width) * nw, y: (cy / rect.height) * nh };
    }
    function boxFrom(p0, p1) {
      return {
        x: Math.min(p0.x, p1.x), y: Math.min(p0.y, p1.y),
        w: Math.abs(p1.x - p0.x), h: Math.abs(p1.y - p0.y), color: activeColor,
      };
    }

    const onDown = (e) => { e.preventDefault(); drag = toCanvasCoords(e); };
    const onMove = (e) => {
      if (!drag) return;
      e.preventDefault();
      redraw(boxFrom(drag, toCanvasCoords(e)));
    };
    const onUp = (e) => {
      if (!drag) return;
      const b = boxFrom(drag, toCanvasCoords(e));
      drag = null;
      if (b.w >= 4 && b.h >= 4) boxes.push(b);
      redraw();
    };
    canvas.addEventListener("mousedown", onDown);
    canvas.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    canvas.addEventListener("touchstart", onDown, { passive: false });
    canvas.addEventListener("touchmove", onMove, { passive: false });
    canvas.addEventListener("touchend", onUp);

    overlay.querySelectorAll(".annotate-color").forEach((btn) => {
      btn.addEventListener("click", () => {
        overlay.querySelectorAll(".annotate-color").forEach((x) => x.classList.remove("active"));
        btn.classList.add("active");
        activeColor = btn.dataset.color;
      });
    });
    overlay.querySelector("#annUndo").onclick = () => { boxes.pop(); redraw(); };
    overlay.querySelector("#annClear").onclick = () => { boxes.length = 0; redraw(); };

    function cleanup() {
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("resize", fit);
      overlay.remove();
    }
    overlay.querySelector("#annCancel").onclick = cleanup;
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) cleanup(); });

    overlay.querySelector("#annDone").onclick = () => {
      let dataUrl;
      try { dataUrl = canvas.toDataURL("image/png"); }
      catch (e) {
        alert("Could not save the markup — this usually happens with images loaded from an external link. " +
          "Paste or upload the image as a file instead, then annotate that copy.");
        return;
      }
      imgEl.src = dataUrl;
      cleanup();
    };
  }

  function decorateImages(area) {
    area.querySelectorAll("img").forEach((img) => {
      if (img.closest(".annotate-wrap")) return;
      const wrap = document.createElement("span");
      wrap.className = "annotate-wrap";
      wrap.contentEditable = "false";
      img.parentNode.insertBefore(wrap, img);
      wrap.appendChild(img);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "annotate-btn";
      btn.title = "Add colored marker boxes to this image";
      btn.textContent = "✏️ Mark up";
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); openAnnotator(img); });
      wrap.appendChild(btn);
    });
  }

  function stripScaffolding(html) {
    const tmp = document.implementation.createHTMLDocument("x");
    tmp.body.innerHTML = html;
    tmp.body.querySelectorAll(".annotate-wrap").forEach((wrap) => {
      const img = wrap.querySelector("img");
      if (img) wrap.replaceWith(img); else wrap.remove();
    });
    tmp.body.querySelectorAll(".annotate-btn").forEach((b) => b.remove());
    return tmp.body.innerHTML;
  }

  // ===========================================================================
  // Point 4: visual colour-swatch picker (replaces the old prompt()-based one)
  // ===========================================================================
  const TEXT_COLORS = [
    "#000000", "#434343", "#666666", "#999999", "#b7b7b7", "#d9d9d9", "#efefef", "#ffffff",
    "#a6192e", "#e53935", "#f4511e", "#fb8c00", "#fdd835", "#7cb342", "#43a047", "#00897b",
    "#00acc1", "#1e88e5", "#3949ab", "#5e35b1", "#8e24aa", "#d81b60", "#6d4c41", "#546e7a",
  ];

  const BUTTONS = [
    { g: [
      { cmd: "bold", label: "B", title: "Bold", style: "font-weight:800" },
      { cmd: "italic", label: "I", title: "Italic", style: "font-style:italic" },
      { cmd: "underline", label: "U", title: "Underline", style: "text-decoration:underline" },
      { cmd: "strikeThrough", label: "S", title: "Strikethrough", style: "text-decoration:line-through" },
    ]},
    { g: [
      { block: "H2", label: "H2", title: "Heading 2" }, { block: "H3", label: "H3", title: "Heading 3" },
      { block: "P", label: "¶", title: "Normal text" },
    ]},
    { g: [
      { cmd: "insertUnorderedList", label: "• —", title: "Bullet list" },
      { cmd: "insertOrderedList", label: "1.", title: "Numbered list" },
      { block: "BLOCKQUOTE", label: "❝", title: "Quote" },
    ]},
    { g: [
      { act: "link", label: "🔗", title: "Insert link" }, { act: "unlink", label: "⛓", title: "Remove link" },
      { act: "color", label: "A", title: "Text colour", style: "color:#a6192e;font-weight:700" },
      { act: "image", label: "🖼", title: "Insert image (paste or choose file)" },
      { cmd: "removeFormat", label: "✕", title: "Clear formatting" },
    ]},
    { g: [
      { act: "table", label: "▦", title: "Insert table" }, { act: "rowAfter", label: "+R", title: "Add row below" },
      { act: "colAfter", label: "+C", title: "Add column right" }, { act: "delRow", label: "−R", title: "Delete row" },
      { act: "delCol", label: "−C", title: "Delete column" }, { act: "delTable", label: "−▦", title: "Delete table" },
    ]},
  ];

  function cellFromSelection(root) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    let n = sel.getRangeAt(0).startContainer;
    while (n && n !== root) { if (n.nodeType === 1 && (n.tagName === "TD" || n.tagName === "TH")) return n; n = n.parentNode; }
    return null;
  }

  const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (file.size > MAX_IMAGE_BYTES) return reject(new Error("Image is larger than 4MB — please resize/crop it first."));
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(fr.error || new Error("Could not read the image"));
      fr.readAsDataURL(file);
    });
  }

  // ===========================================================================
  // PATCH 2026-10-08 — text-colour picker is now a NON-modal popover.
  // Root cause of the bug: the old picker called window.modal(), which overwrites
  // #modalHost — i.e. it replaced the Approve/Reject popup this editor lives in —
  // and the swatch click then ran closeModal(), which closed everything.
  // ===========================================================================
  let COLOR_POP = null;
  function closeColorPop() {
    if (COLOR_POP) { COLOR_POP.remove(); COLOR_POP = null; }
    document.removeEventListener("mousedown", colorPopOutside, true);
    document.removeEventListener("keydown", colorPopKey, true);
  }
  function colorPopOutside(e) {
    if (!COLOR_POP || COLOR_POP.contains(e.target)) return;
    if (COLOR_POP._owner && COLOR_POP._owner.contains(e.target)) return; // the "A" button toggles it itself
    closeColorPop();
  }
  function colorPopKey(e) { if (e.key === "Escape") closeColorPop(); }
  window.closeRteColorPop = closeColorPop; // app.js closeModal() calls this
  window.createEditor = function createEditor(mountEl, initialHTML, opts) {
    opts = opts || {};
    mountEl.innerHTML = "";
    mountEl.classList.add("rte");

    const bar = document.createElement("div");
    bar.className = "rte-toolbar";
    const area = document.createElement("div");
    area.className = "rte-area";
    area.contentEditable = "true";
    area.spellcheck = false;
    area.innerHTML = sanitize(initialHTML || "") || "<p><br></p>";
    const source = document.createElement("textarea");
    source.className = "rte-source hidden";
    source.spellcheck = false;

    const fileInput = document.createElement("input");
    fileInput.type = "file"; fileInput.accept = "image/png,image/jpeg,image/gif,image/webp"; fileInput.className = "hidden";

    const exec = (cmd, val) => { area.focus(); document.execCommand(cmd, false, val ?? null); };
    const setBlock = (tag) => { area.focus(); document.execCommand("formatBlock", false, tag); };

    const insertImage = (dataUrl) => {
      area.focus();
      document.execCommand("insertHTML", false, `<img src="${dataUrl}" style="max-width:100%">`);
      decorateImages(area);
    };

    // PATCH 2026-10-08 — remember the text selection so it survives clicking inside the colour popover
    let savedRange = null;
    const rememberSelection = () => {
      const s = window.getSelection();
      if (s && s.rangeCount && area.contains(s.getRangeAt(0).commonAncestorContainer)) savedRange = s.getRangeAt(0).cloneRange();
    };
    const restoreSelection = () => {
      area.focus();
      if (!savedRange) return;
      const s = window.getSelection();
      s.removeAllRanges();
      s.addRange(savedRange);
    };
    const applyColor = (c) => {
      restoreSelection();
      document.execCommand("styleWithCSS", false, true); // <span style="color:…"> survives sanitize(); <font> would not
      document.execCommand("foreColor", false, c);
      document.execCommand("styleWithCSS", false, false);
      rememberSelection();
    };
    const actions = {
      link() {
        const url = prompt("Link URL:", "https://");
        if (!url) return;
        area.focus(); document.execCommand("createLink", false, url);
        area.querySelectorAll('a[href]').forEach((a) => { a.target = "_blank"; a.rel = "noopener noreferrer"; });
      },
      unlink() { exec("unlink"); },
      color(btn) {
        // PATCH 2026-10-08: popover anchored to the "A" button — never touches #modalHost
        if (COLOR_POP && COLOR_POP._owner === btn) return closeColorPop(); // click "A" again = close
        closeColorPop();
        rememberSelection();
        const pop = document.createElement("div");
        pop.className = "rte-colorpop";
        pop._owner = btn;
        pop.innerHTML =
          `<div class="color-grid">${TEXT_COLORS.map((c) => `<button type="button" class="color-swatch" style="--c:${c}" data-c="${c}" title="${c}"></button>`).join("")}</div>` +
          `<div class="rte-colorpop-custom"><label>Custom colour</label><input type="color" value="#a6192e"></div>`;
        // keep the text selection alive while clicking inside the popover (the native colour input needs its own mousedown)
        pop.addEventListener("mousedown", (e) => { if (!e.target.closest("input")) e.preventDefault(); });
        pop.querySelectorAll(".color-swatch").forEach((sw) => {
          sw.onclick = () => { applyColor(sw.dataset.c); closeColorPop(); };
        });
        pop.querySelector("input[type=color]").onchange = (e) => { applyColor(e.target.value); closeColorPop(); };
        document.body.appendChild(pop);
        const r = btn.getBoundingClientRect();
        const w = pop.offsetWidth, h = pop.offsetHeight;
        pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + "px";
        pop.style.top = (r.bottom + 6 + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6) + "px";
        COLOR_POP = pop;
        document.addEventListener("mousedown", colorPopOutside, true);
        document.addEventListener("keydown", colorPopKey, true);
      },
      image() { fileInput.click(); },
      template() {
        if (!window.api) return;
        window.api("/api/meta/description-templates").then((r) => {
          const list = (r.templates || []).map((t) => `
            <div class="tpl-row">
              <div class="tpl-info"><b>${window.escHtml ? window.escHtml(t.title) : t.title}</b>
                <div class="muted">${(t.content || "").replace(/<[^>]+>/g, " ").trim().slice(0, 90) || "(empty)"}${(t.content||"").length>90?"…":""}</div></div>
              <div class="flex"><button class="btn sm primary" data-use="${t.id}">Use</button>
                <button class="btn sm danger" data-del="${t.id}">🗑</button></div>
            </div>`).join("") || `<p class="muted">No templates saved yet — save the current description below to create your first one.</p>`;

          window.modal("Description Templates", `
            <div class="tpl-list">${list}</div>
            <div class="field" style="margin-top:14px;border-top:1px solid var(--border);padding-top:14px">
              <label>💾 Save current description as a new template</label>
              <input id="tplTitle" placeholder="Template title, e.g. Standard QSG note">
            </div>
            <div class="flex"><button class="btn primary" id="tplSaveGo">Save as template</button>
              <button class="btn" onclick="closeModal()">Close</button></div>`,
            (host) => {
              host.querySelectorAll("[data-use]").forEach((btn) => {
                btn.onclick = () => {
                  const t = (r.templates || []).find((x) => String(x.id) === btn.dataset.use);
                  if (!t) return;
                  const plain = area.innerHTML.replace(/<[^>]+>/g, "").trim();
                  if (plain && !confirm("Replace the current description with this template?")) return;
                  area.innerHTML = sanitize(t.content) || "<p><br></p>";
                  decorateImages(area);
                  window.closeModal();
                };
              });
              host.querySelectorAll("[data-del]").forEach((btn) => {
                btn.onclick = async () => {
                  if (!confirm("Delete this template?")) return;
                  try { await window.api(`/api/meta/description-templates/${btn.dataset.del}`, { method: "DELETE" }); actions.template(); }
                  catch (e) { alert(e.message); }
                };
              });
              host.querySelector("#tplSaveGo").onclick = async () => {
                const title = host.querySelector("#tplTitle").value.trim();
                if (!title) return alert("Give the template a title first.");
                try {
                  await window.api("/api/meta/description-templates", { method: "POST", body: { title, content: stripScaffolding(area.innerHTML) } });
                  actions.template();
                } catch (e) { alert(e.message); }
              };
            }, true);
        }).catch((e) => alert(e.message));
      },
      table() {
        const spec = prompt("Table size — rows x columns:", "3x3");
        if (!spec) return;
        const m = String(spec).match(/(\d+)\s*[xX*]\s*(\d+)/);
        const rows = Math.min(Math.max(m ? +m[1] : 3, 1), 40);
        const cols = Math.min(Math.max(m ? +m[2] : 3, 1), 15);
        let html = '<table><thead><tr>';
        for (let c = 0; c < cols; c++) html += `<th>Heading ${c + 1}</th>`;
        html += "</tr></thead><tbody>";
        for (let r = 0; r < rows - 1; r++) { html += "<tr>"; for (let c = 0; c < cols; c++) html += "<td><br></td>"; html += "</tr>"; }
        html += "</tbody></table><p><br></p>";
        area.focus(); document.execCommand("insertHTML", false, html);
      },
      rowAfter() {
        const cell = cellFromSelection(area);
        if (!cell) return alert("Put the cursor inside a table cell first.");
        const tr = cell.parentNode;
        const clone = tr.cloneNode(true);
        clone.querySelectorAll("td,th").forEach((c) => { const td = document.createElement("td"); td.innerHTML = "<br>"; c.replaceWith(td); });
        tr.parentNode.insertBefore(clone, tr.nextSibling);
      },
      colAfter() {
        const cell = cellFromSelection(area);
        if (!cell) return alert("Put the cursor inside a table cell first.");
        const idx = [...cell.parentNode.children].indexOf(cell);
        const table = cell.closest("table");
        table.querySelectorAll("tr").forEach((tr) => {
          const ref = tr.children[idx]; const isHead = ref && ref.tagName === "TH";
          const c = document.createElement(isHead ? "th" : "td"); c.innerHTML = isHead ? "Heading" : "<br>";
          tr.insertBefore(c, ref ? ref.nextSibling : null);
        });
      },
      delRow() {
        const cell = cellFromSelection(area);
        if (!cell) return alert("Put the cursor inside a table cell first.");
        const tr = cell.parentNode; const table = cell.closest("table");
        if (table.querySelectorAll("tr").length <= 1) return actions.delTable();
        tr.remove();
      },
      delCol() {
        const cell = cellFromSelection(area);
        if (!cell) return alert("Put the cursor inside a table cell first.");
        const idx = [...cell.parentNode.children].indexOf(cell);
        const table = cell.closest("table");
        if (cell.parentNode.children.length <= 1) return actions.delTable();
        table.querySelectorAll("tr").forEach((tr) => { if (tr.children[idx]) tr.children[idx].remove(); });
      },
      delTable() {
        const cell = cellFromSelection(area);
        if (!cell) return alert("Put the cursor inside a table cell first.");
        if (confirm("Delete this whole table?")) cell.closest("table").remove();
      },
    };

    for (const group of BUTTONS) {
      const wrap = document.createElement("div"); wrap.className = "rte-group";
      for (const b of group.g) {
        const btn = document.createElement("button");
        btn.type = "button"; btn.className = "rte-btn"; btn.title = b.title; btn.textContent = b.label;
        if (b.style) btn.setAttribute("style", b.style);
        btn.addEventListener("mousedown", (e) => e.preventDefault());
        btn.addEventListener("click", () => {
          if (b.cmd) exec(b.cmd); else if (b.block) setBlock(b.block); else if (b.act && actions[b.act]) actions[b.act](btn);
        });
        wrap.appendChild(btn);
      }
      bar.appendChild(wrap);
    }

    if (opts.templates) {
      const wrap = document.createElement("div"); wrap.className = "rte-group";
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "rte-btn"; btn.title = "Insert a saved description template";
      btn.textContent = "📄 Template";
      btn.style.width = "auto"; btn.style.padding = "0 9px";
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", () => actions.template());
      wrap.appendChild(btn);
      bar.appendChild(wrap);
    }

    const spacer = document.createElement("div"); spacer.className = "rte-spacer"; bar.appendChild(spacer);
    const srcBtn = document.createElement("button");
    srcBtn.type = "button"; srcBtn.className = "rte-btn"; srcBtn.textContent = "Source"; srcBtn.title = "Toggle raw HTML";
    srcBtn.addEventListener("mousedown", (e) => e.preventDefault());
    srcBtn.addEventListener("click", () => {
      const showingSource = !source.classList.contains("hidden");
      if (showingSource) {
        area.innerHTML = sanitize(source.value); source.classList.add("hidden"); area.classList.remove("hidden"); srcBtn.classList.remove("on");
        decorateImages(area);
      } else {
        source.value = sanitize(stripScaffolding(area.innerHTML)); area.classList.add("hidden"); source.classList.remove("hidden"); srcBtn.classList.add("on");
      }
    });
    bar.appendChild(srcBtn);

    fileInput.addEventListener("change", async () => {
      const f = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (!f) return;
      try { insertImage(await fileToDataUrl(f)); }
      catch (e) { alert(e.message); }
    });

    area.addEventListener("paste", async (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      const imgItem = items && [...items].find((it) => it.type && it.type.startsWith("image/"));
      if (imgItem) {
        e.preventDefault();
        const file = imgItem.getAsFile();
        try { insertImage(await fileToDataUrl(file)); } catch (err) { alert(err.message); }
        return;
      }
      const html = e.clipboardData && e.clipboardData.getData("text/html");
      const text = e.clipboardData && e.clipboardData.getData("text/plain");
      if (html) { e.preventDefault(); document.execCommand("insertHTML", false, sanitize(html)); decorateImages(area); }
      else if (text && /\t/.test(text)) {
        e.preventDefault();
        const rows = text.trim().split(/\r?\n/).map((r) => r.split("\t"));
        let h = "<table><thead><tr>";
        rows[0].forEach((c) => (h += `<th>${c.replace(/</g, "&lt;")}</th>`));
        h += "</tr></thead><tbody>";
        rows.slice(1).forEach((r) => { h += "<tr>"; r.forEach((c) => (h += `<td>${c.replace(/</g, "&lt;") || "<br>"}</td>`)); h += "</tr>"; });
        h += "</tbody></table><p><br></p>";
        document.execCommand("insertHTML", false, h);
      }
    });

    mountEl.appendChild(bar); mountEl.appendChild(area); mountEl.appendChild(source); mountEl.appendChild(fileInput);
    decorateImages(area);

    return {
      root: mountEl,
      getHTML() {
        const raw = source.classList.contains("hidden") ? area.innerHTML : source.value;
        const clean = sanitize(stripScaffolding(raw));
        return /^\s*(<p>\s*(<br\s*\/?>)?\s*<\/p>)?\s*$/i.test(clean) ? "" : clean;
      },
      setHTML(html) { area.innerHTML = sanitize(html || "") || "<p><br></p>"; source.value = area.innerHTML; decorateImages(area); },
      focus() { area.focus(); },
    };
  };

  window.sanitizeRichText = sanitize;
})();
