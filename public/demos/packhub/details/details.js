/* P-One — Details editor (slides with images, text, shapes, align & distribute).
   Separate module: public/details/details.js + details.css. Uses window.P1 helpers from app.js. */
(function () {
  "use strict";
  const W = 1280, H = 720;
  const S = { open: false };
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const P1 = () => window.P1;
  const t = (k, p) => P1().t(k, p);
  const esc = (s) => P1().esc(s);
  const ic = (n) => P1().ic(n);
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const SWATCH = ["#111827", "#ffffff", "#ef4444", "#f97316", "#f59e0b", "#22c55e", "#14b8a6", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899", "#94a3b8", "transparent"];

  /* ---------- geometry ---------- */
  function bbox(o) {
    if (o.type === "line") { const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2); return { x, y, w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) }; }
    return { x: o.x, y: o.y, w: o.w, h: o.h };
  }
  function moveBy(o, dx, dy) { if (o.type === "line") { o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; } else { o.x += dx; o.y += dy; } }
  function unionBox(list) {
    if (!list.length) return null;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    list.forEach((o) => { const b = bbox(o); x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.w); y2 = Math.max(y2, b.y + b.h); });
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }
  const r1 = (v) => Math.round(v * 10) / 10;

  /* ---------- rendering ---------- */
  function textHtml(o, editable) {
    if (o.text == null && o.type !== "text") return "";
    const st = `font-size:${o.fontSize || 28}px;color:${o.color || "#111827"};font-weight:${o.bold ? 800 : 400};font-style:${o.italic ? "italic" : "normal"};text-align:${o.align || (o.type === "text" ? "left" : "center")};text-decoration:${o.underline ? "underline" : "none"}`;
    return `<div class="dz-txt ${o.type === "text" ? "" : "mid"} v-${o.valign || (o.type === "text" ? "top" : "middle")}"><div class="dz-tin" style="${st}" ${editable ? 'spellcheck="false"' : ""}>${esc(o.text || "")}</div></div>`;
  }
  function objHtml(o, interactive) {
    const a = interactive ? `data-oid="${o.id}"` : "";
    if (o.type === "line") {
      const ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1); const sw = o.width || 4; const L = 10 + sw * 3; const Wd = 6 + sw * 2;
      const head = o.arrow !== false ? (() => {
        const bx = o.x2 - Math.cos(ang) * L, by = o.y2 - Math.sin(ang) * L;
        const px = Math.cos(ang + Math.PI / 2) * Wd / 2, py = Math.sin(ang + Math.PI / 2) * Wd / 2;
        return `<polygon points="${r1(o.x2)},${r1(o.y2)} ${r1(bx + px)},${r1(by + py)} ${r1(bx - px)},${r1(by - py)}" fill="${o.color || "#111827"}"/>`;
      })() : "";
      const ex = o.arrow !== false ? o.x2 - Math.cos(ang) * L * 0.8 : o.x2, ey = o.arrow !== false ? o.y2 - Math.sin(ang) * L * 0.8 : o.y2;
      return `<svg class="dz-obj dz-line" ${a} viewBox="0 0 ${W} ${H}" style="opacity:${o.opacity == null ? 1 : o.opacity}"><line x1="${r1(o.x1)}" y1="${r1(o.y1)}" x2="${r1(ex)}" y2="${r1(ey)}" stroke="${o.color || "#111827"}" stroke-width="${sw}" stroke-linecap="round" ${o.dash ? 'stroke-dasharray="12 10"' : ""}/>${head}${interactive ? `<line class="hit" ${a} x1="${o.x1}" y1="${o.y1}" x2="${o.x2}" y2="${o.y2}" stroke="transparent" stroke-width="${Math.max(18, sw + 12)}"/>` : ""}</svg>`;
    }
    const base = `left:${r1(o.x)}px;top:${r1(o.y)}px;width:${r1(o.w)}px;height:${r1(o.h)}px;opacity:${o.opacity == null ? 1 : o.opacity}`;
    if (o.type === "image") return `<div class="dz-obj dz-img" ${a} style="${base};border-radius:${o.radius || 0}px"><img src="api/details/images/${o.imageId}" alt="" draggable="false"></div>`;
    const fill = o.fill || "transparent"; const stroke = o.stroke && o.stroke !== "transparent" ? `border:${o.strokeWidth || 3}px solid ${o.stroke};` : "";
    const radius = o.type === "ellipse" ? "50%" : (o.radius || 0) + "px";
    return `<div class="dz-obj dz-${o.type}" ${a} style="${base};background:${fill};${stroke}border-radius:${radius}">${textHtml(o, interactive)}</div>`;
  }
  function slideHtml(data, interactive) {
    const d = data || {};
    return `<div class="dz-canvas" style="background:${d.bg || "#ffffff"}">${(d.objects || []).map((o) => objHtml(o, interactive)).join("")}</div>`;
  }
  function thumb(data, w) {
    w = w || 176; const k = w / W;
    return `<div class="dz-thumb" style="width:${w}px;height:${Math.round(w * 9 / 16)}px"><div class="dz-scale" style="transform:scale(${k})">${slideHtml(data, false)}</div></div>`;
  }

  /* ---------- state ---------- */
  function cur() { return S.slides[S.idx]; }
  function objs() { return cur() ? cur().data.objects : []; }
  function byId(id) { return objs().find((o) => o.id === id); }
  function selected() { return objs().filter((o) => S.sel.includes(o.id)); }

  /* ---------- history ---------- */
  function snapshot() { const s = cur(); if (!s) return; s.hist = s.hist || { undo: [], redo: [] }; s.hist.undo.push(JSON.stringify(s.data)); if (s.hist.undo.length > 60) s.hist.undo.shift(); s.hist.redo = []; }
  function undo() { const s = cur(); if (!s || !s.hist || !s.hist.undo.length) return; s.hist.redo.push(JSON.stringify(s.data)); s.data = JSON.parse(s.hist.undo.pop()); S.sel = S.sel.filter((id) => byId(id)); commit(true); }
  function redo() { const s = cur(); if (!s || !s.hist || !s.hist.redo.length) return; s.hist.undo.push(JSON.stringify(s.data)); s.data = JSON.parse(s.hist.redo.pop()); S.sel = S.sel.filter((id) => byId(id)); commit(true); }

  /* ---------- save ---------- */
  function setSaveState(st) { S.saveState = st; const el = $("#dzSave"); if (el) { el.className = "dz-save " + st; el.innerHTML = st === "saving" ? `<span class="dz-spin"></span>${esc(t("dz_saving"))}` : st === "error" ? `${ic("x")}${esc(t("dz_saveError"))}` : `${ic("check")}${esc(t("dz_saved"))}`; } }
  function scheduleSave(s) {
    s = s || cur(); if (!s) return; s.dirty = true; setSaveState("saving");
    clearTimeout(s.timer); s.timer = setTimeout(() => saveNow(s), 700);
  }
  async function saveNow(s) {
    if (!s || !s.dirty) return;
    clearTimeout(s.timer); s.dirty = false;
    try { await P1().api("PATCH", "details/" + s.id, { data: s.data, title: s.title }); if (!S.slides.some((x) => x.dirty)) setSaveState("saved"); }
    catch (e) { s.dirty = true; setSaveState("error"); P1().toast(e.message, "err"); }
  }
  async function flushAll() { await Promise.all(S.slides.filter((s) => s.dirty).map(saveNow)); }

  function commit(noSnap) { renderStage(); renderThumbs(true); renderProps(); scheduleSave(); }

  /* ---------- open / close ---------- */
  async function open(opts) {
    if (S.open) await close(true);
    Object.assign(S, { open: true, type: opts.type, id: opts.id, title: opts.title || "", slides: [], idx: 0, sel: [], editing: null, clip: null, saveState: "saved" });
    const root = document.createElement("div"); root.id = "dz"; root.className = "dz";
    root.innerHTML = `<div class="dz-top"><button class="dz-ib" data-dz="close" title="${esc(t("dz_close"))}">${ic("chevL")}</button>
      <div class="dz-ttl"><div class="dz-kicker">${ic("slides")} ${esc(t("details"))} · ${esc(t(S.type === "task" ? "task" : "project"))}</div><div class="dz-name">${esc(S.title)}</div></div>
      <input class="dz-stitle" id="dzTitle" placeholder="${esc(t("dz_slideTitle"))}" maxlength="200">
      <span class="dz-save saved" id="dzSave"></span>
      <button class="dz-ib" data-dz="undo" title="${esc(t("undo"))} (Ctrl+Z)">${ic("undo")}</button><button class="dz-ib flip" data-dz="redo" title="${esc(t("dz_redo"))} (Ctrl+Y)">${ic("undo")}</button>
      <button class="dz-ib" data-dz="help" title="${esc(t("shortcuts"))}">${ic("keyboard")}</button>
      <button class="dz-btn primary" data-dz="close">${esc(t("dz_done"))}</button></div>
      <div class="dz-body"><aside class="dz-slides"><div class="dz-sl" id="dzSlides"></div><button class="dz-add" data-dz="addSlide">${ic("plus")}${esc(t("dz_addSlide"))}</button></aside>
      <div class="dz-main"><div class="dz-tools" id="dzTools"></div><div class="dz-wrap" id="dzWrap"><div class="dz-stage" id="dzStage"></div><div class="dz-empty hidden" id="dzEmpty"></div></div></div>
      <aside class="dz-props" id="dzProps"></aside></div>
      <input type="file" id="dzFile" accept="image/*" multiple hidden>`;
    document.body.appendChild(root);
    document.documentElement.classList.add("dz-on");
    setSaveState("saved");
    renderTools();
    bind(root);
    try {
      const r = await P1().api("GET", `details/${S.type}/${S.id}`);
      S.slides = r.slides.map((s) => ({ ...s, data: { bg: (s.data && s.data.bg) || "#ffffff", objects: (s.data && s.data.objects) || [] } }));
      if (!S.slides.length) await addSlide(true);
      if (opts.slide) { const i = S.slides.findIndex((s) => s.id === opts.slide); if (i >= 0) S.idx = i; }
      renderAll();
    } catch (e) { P1().toast(e.message, "err"); close(); }
  }
  async function close(silent) {
    if (!S.open) return;
    if (S.editing) stopEdit();
    await flushAll();
    S.open = false;
    const root = $("#dz"); if (root) { root.classList.add("out"); setTimeout(() => root.remove(), 220); }
    document.documentElement.classList.remove("dz-on");
    window.removeEventListener("resize", fit);
    if (!silent) { await P1().refresh(true); if (P1().loadThumbs) P1().loadThumbs(S.type, S.id); }
  }

  /* ---------- slides ---------- */
  async function addSlide(silent, data, after) {
    const so = after != null ? after : (S.slides.length ? S.slides[S.slides.length - 1].sort_order + 1 : 1);
    const r = await P1().api("POST", `details/${S.type}/${S.id}`, { data: data || { bg: "#ffffff", objects: [] }, sort_order: so });
    const s = { ...r.slide, data: { bg: r.slide.data.bg || "#ffffff", objects: r.slide.data.objects || [] } };
    S.slides.push(s); S.slides.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    S.idx = S.slides.indexOf(s); S.sel = [];
    if (!silent) renderAll();
    return s;
  }
  async function duplicateSlide(i) {
    const s = S.slides[i]; const next = S.slides[i + 1];
    const so = next ? (s.sort_order + next.sort_order) / 2 : s.sort_order + 1;
    const d = clone(s.data); d.objects.forEach((o) => { o.id = uid(); });
    await addSlide(false, d, so);
  }
  async function deleteSlide(i) {
    const s = S.slides[i]; if (!s) return;
    if (!confirm(t("dz_confirmDelete"))) return;
    try {
      await P1().api("DELETE", "details/" + s.id);
      S.slides.splice(i, 1); if (S.idx >= S.slides.length) S.idx = Math.max(0, S.slides.length - 1); S.sel = [];
      if (!S.slides.length) await addSlide(true);
      renderAll();
      P1().toast(t("dz_slideDeleted"), "undo", { label: t("undo"), icon: "slides", run: async () => { await addSlide(false, s.data, s.sort_order); } });
    } catch (e) { P1().toast(e.message, "err"); }
  }
  async function moveSlide(i, d) {
    const j = i + d; if (j < 0 || j >= S.slides.length) return;
    const a = S.slides[i], b = S.slides[j];
    let so1 = b.sort_order, so2 = a.sort_order; if (so1 === so2) { so1 = so2 + d; }
    a.sort_order = so1; b.sort_order = so2;
    S.slides.sort((x, y) => x.sort_order - y.sort_order || x.id - y.id); S.idx = S.slides.indexOf(a);
    renderAll();
    try { await Promise.all([P1().api("PATCH", "details/" + a.id, { sort_order: so1 }), P1().api("PATCH", "details/" + b.id, { sort_order: so2 })]); } catch (e) { P1().toast(e.message, "err"); }
  }
  function goSlide(i) { if (S.editing) stopEdit(); S.idx = Math.max(0, Math.min(S.slides.length - 1, i)); S.sel = []; renderAll(); }

  /* ---------- render ---------- */
  function renderAll() { renderThumbs(); renderStage(); renderProps(); const ti = $("#dzTitle"); if (ti && cur()) ti.value = cur().title || ""; fit(); }
  function renderThumbs(onlyCurrent) {
    const box = $("#dzSlides"); if (!box) return;
    if (onlyCurrent && box.children.length === S.slides.length) {
      const el = box.children[S.idx]; if (el) { const th = el.querySelector(".dz-thumbbox"); if (th) th.innerHTML = thumb(cur().data, 168); }
      return;
    }
    box.innerHTML = S.slides.map((s, i) => `<div class="dz-si ${i === S.idx ? "on" : ""}" data-dz="go" data-i="${i}"><span class="dz-num">${i + 1}</span>
      <div class="dz-thumbbox">${thumb(s.data, 168)}</div>
      <div class="dz-sact"><button data-dz="slideUp" data-i="${i}" title="${esc(t("dz_moveUp"))}" ${i === 0 ? "disabled" : ""}>${ic("chevU")}</button><button data-dz="slideDown" data-i="${i}" title="${esc(t("dz_moveDown"))}" ${i === S.slides.length - 1 ? "disabled" : ""}>${ic("chevD")}</button><button data-dz="dupSlide" data-i="${i}" title="${esc(t("dz_duplicate"))}">${ic("layers")}</button><button data-dz="delSlide" data-i="${i}" title="${esc(t("delete"))}">${ic("trash")}</button></div></div>`).join("");
  }
  function renderStage() {
    const st = $("#dzStage"); if (!st || !cur()) return;
    const sel = selected();
    let overlay = "";
    sel.forEach((o) => {
      if (o.type === "line") { overlay += `<div class="dz-h ep" data-h="p1" data-oid="${o.id}" style="left:${o.x1}px;top:${o.y1}px"></div><div class="dz-h ep" data-h="p2" data-oid="${o.id}" style="left:${o.x2}px;top:${o.y2}px"></div>`; return; }
      overlay += `<div class="dz-selbox" style="left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px"></div>`;
      if (sel.length === 1) ["nw", "n", "ne", "e", "se", "s", "sw", "w"].forEach((h) => { const hx = h.includes("w") ? o.x : h.includes("e") ? o.x + o.w : o.x + o.w / 2; const hy = h.includes("n") ? o.y : h.includes("s") ? o.y + o.h : o.y + o.h / 2; overlay += `<div class="dz-h ${h}" data-h="${h}" data-oid="${o.id}" style="left:${hx}px;top:${hy}px"></div>`; });
    });
    if (sel.length > 1) { const u = unionBox(sel); overlay += `<div class="dz-groupbox" style="left:${u.x}px;top:${u.y}px;width:${u.w}px;height:${u.h}px"></div>`; }
    st.innerHTML = slideHtml(cur().data, true) + `<div class="dz-overlay">${overlay}<div id="dzGuides"></div><div id="dzMarquee" class="dz-marquee hidden"></div></div>`;
    $$(".dz-obj", st).forEach((el) => { if (S.sel.includes(el.dataset.oid)) el.classList.add("sel"); });
    const em = $("#dzEmpty"); if (em) { em.classList.toggle("hidden", objs().length > 0); em.innerHTML = `${ic("camera")}<b>${esc(t("dz_emptyTitle"))}</b><span>${esc(t("dz_emptyHint"))}</span>`; }
    if (S.editing) { const el = $(`.dz-obj[data-oid="${S.editing}"] .dz-tin`, st); if (el) startEditEl(el, !!S.editSelAll); S.editSelAll = false; }
  }
  function fit() {
    const wrap = $("#dzWrap"), st = $("#dzStage"); if (!wrap || !st) return;
    const k = Math.min((wrap.clientWidth - 40) / W, (wrap.clientHeight - 40) / H);
    S.k = Math.max(0.1, k);
    st.style.transform = `translate(-50%, -50%) scale(${S.k})`;
    st.style.setProperty("--k", S.k);
  }

  function btn(act, icon, title, extra) { return `<button class="dz-tb" data-dz="${act}" title="${esc(title)}" ${extra || ""}>${icon}</button>`; }
  const SVG = {
    text: '<svg viewBox="0 0 24 24"><path d="M5 6V4h14v2 M12 4v16 M9 20h6"/></svg>',
    rect: '<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="12" rx="2"/></svg>',
    ellipse: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="8" ry="6"/></svg>',
    line: '<svg viewBox="0 0 24 24"><path d="M5 19 19 5 M12 5h7v7"/></svg>',
    image: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/></svg>',
    al: '<svg viewBox="0 0 24 24"><path d="M4 3v18 M8 7h10 M8 15h6"/></svg>',
    ac: '<svg viewBox="0 0 24 24"><path d="M12 3v18 M6 7h12 M8 15h8"/></svg>',
    ar: '<svg viewBox="0 0 24 24"><path d="M20 3v18 M6 7h10 M10 15h6"/></svg>',
    at: '<svg viewBox="0 0 24 24"><path d="M3 4h18 M7 8v10 M15 8v6"/></svg>',
    am: '<svg viewBox="0 0 24 24"><path d="M3 12h18 M7 6v12 M15 8v8"/></svg>',
    ab: '<svg viewBox="0 0 24 24"><path d="M3 20h18 M7 6v10 M15 10v6"/></svg>',
    dh: '<svg viewBox="0 0 24 24"><path d="M3 4v16 M21 4v16 M9 8h6v8H9z"/></svg>',
    dv: '<svg viewBox="0 0 24 24"><path d="M4 3h16 M4 21h16 M8 9h8v6H8z"/></svg>',
    front: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2" fill="currentColor" fill-opacity=".35"/><path d="M4 16V4h12"/></svg>',
    back: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="12" height="12" rx="2"/><path d="M8 20h12V8" /></svg>',
    dup: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M3 6h18 M8 6V4h8v2 M19 6l-1 14H6L5 6"/></svg>',
  };
  function renderTools() {
    const el = $("#dzTools"); if (!el) return;
    el.innerHTML = `<div class="dz-group">${btn("addText", SVG.text, t("dz_text") + " (T)")}${btn("addRect", SVG.rect, t("dz_rect") + " (R)")}${btn("addEllipse", SVG.ellipse, t("dz_ellipse") + " (O)")}${btn("addLine", SVG.line, t("dz_arrow") + " (L)")}${btn("addImage", SVG.image, t("dz_image"))}</div>
      <div class="dz-sep"></div>
      <div class="dz-group" id="dzAlign"><span class="dz-lbl">${esc(t("dz_align"))}</span>${btn("al", SVG.al, t("dz_alignLeft"))}${btn("ac", SVG.ac, t("dz_alignCenter"))}${btn("ar", SVG.ar, t("dz_alignRight"))}${btn("at", SVG.at, t("dz_alignTop"))}${btn("am", SVG.am, t("dz_alignMiddle"))}${btn("ab", SVG.ab, t("dz_alignBottom"))}${btn("dh", SVG.dh, t("dz_distH"))}${btn("dv", SVG.dv, t("dz_distV"))}</div>
      <div class="dz-sep"></div>
      <div class="dz-group">${btn("front", SVG.front, t("dz_front"))}${btn("back", SVG.back, t("dz_back"))}${btn("dup", SVG.dup, t("dz_duplicate") + " (Ctrl+D)")}${btn("del", SVG.del, t("delete") + " (Del)")}</div>
      <div class="dz-hint">${ic("camera")} ${esc(t("dz_pasteHint"))}</div>`;
  }
  function updateToolState() {
    const n = S.sel.length;
    $$("#dzAlign .dz-tb").forEach((b) => { const a = b.dataset.dz; b.disabled = n === 0 || ((a === "dh" || a === "dv") && n < 3); });
    ["front", "back", "dup", "del"].forEach((a) => { const b = $(`.dz-tb[data-dz="${a}"]`); if (b) b.disabled = n === 0; });
  }
  function swatches(prop, val) {
    return `<div class="dz-sw">${SWATCH.map((c) => `<button class="${val === c ? "on" : ""} ${c === "transparent" ? "none" : ""}" style="--c:${c}" data-dz="prop" data-p="${prop}" data-v="${c}" title="${c}"></button>`).join("")}<label class="dz-cpick" title="${esc(t("dz_custom"))}"><input type="color" value="${/^#[0-9a-f]{6}$/i.test(val || "") ? val : "#3b82f6"}" data-dzc="${prop}"></label></div>`;
  }
  function renderProps() {
    const el = $("#dzProps"); if (!el || !cur()) return;
    updateToolState();
    const sel = selected(); const o = sel[0];
    if (!sel.length) {
      el.innerHTML = `<div class="dz-ph">${esc(t("dz_slide"))}</div><div class="dz-pl">${esc(t("dz_background"))}</div>${swatches("bg", cur().data.bg)}
        <div class="dz-tip">${esc(t("dz_tips"))}</div>`;
      return;
    }
    const types = new Set(sel.map((x) => x.type));
    const hasText = sel.some((x) => x.type === "text" || x.type === "rect" || x.type === "ellipse");
    const hasFill = sel.some((x) => x.type === "rect" || x.type === "ellipse" || x.type === "text");
    const isLine = types.size === 1 && types.has("line");
    let h = `<div class="dz-ph">${esc(sel.length > 1 ? t("dz_nSelected", { n: sel.length }) : t("dz_t_" + o.type))}</div>`;
    if (hasFill) h += `<div class="dz-pl">${esc(t("dz_fill"))}</div>${swatches("fill", o.fill)}`;
    if (hasText) {
      h += `<div class="dz-pl">${esc(t("dz_textStyle"))}</div>${swatches("color", o.color)}
        <div class="dz-row"><button class="dz-tb sm" data-dz="fs" data-v="-4">A−</button><input type="number" class="dz-num-in" value="${o.fontSize || 28}" min="8" max="200" data-dzn="fontSize"><button class="dz-tb sm" data-dz="fs" data-v="4">A+</button></div>
        <div class="dz-row">${["bold", "italic", "underline"].map((k) => `<button class="dz-tb sm ${o[k] ? "on" : ""}" data-dz="toggle" data-p="${k}" style="${k === "bold" ? "font-weight:900" : k === "italic" ? "font-style:italic" : "text-decoration:underline"}">${k[0].toUpperCase()}</button>`).join("")}
        <span class="dz-vs"></span>${["left", "center", "right"].map((a) => `<button class="dz-tb sm ${(o.align || (o.type === "text" ? "left" : "center")) === a ? "on" : ""}" data-dz="prop" data-p="align" data-v="${a}">${a === "left" ? SVG.al : a === "center" ? SVG.ac : SVG.ar}</button>`).join("")}</div>
        <div class="dz-row">${["top", "middle", "bottom"].map((a) => `<button class="dz-tb sm ${(o.valign || (o.type === "text" ? "top" : "middle")) === a ? "on" : ""}" data-dz="prop" data-p="valign" data-v="${a}">${a === "top" ? SVG.at : a === "middle" ? SVG.am : SVG.ab}</button>`).join("")}</div>`;
    }
    if (types.has("rect") || types.has("ellipse") || types.has("image")) {
      h += `<div class="dz-pl">${esc(t("dz_border"))}</div>${swatches("stroke", o.stroke || "transparent")}`;
      if (types.has("rect") || types.has("image")) h += `<div class="dz-row"><span class="dz-mini">${esc(t("dz_radius"))}</span><input type="range" min="0" max="80" value="${o.radius || 0}" data-dzn="radius"></div>`;
    }
    if (isLine) {
      h += `<div class="dz-pl">${esc(t("dz_lineColor"))}</div>${swatches("color", o.color)}
        <div class="dz-row"><span class="dz-mini">${esc(t("dz_thickness"))}</span><input type="range" min="1" max="24" value="${o.width || 4}" data-dzn="width"></div>
        <div class="dz-row"><button class="dz-tb sm ${o.arrow !== false ? "on" : ""}" data-dz="toggleArrow">${esc(t("dz_arrowHead"))}</button><button class="dz-tb sm ${o.dash ? "on" : ""}" data-dz="toggle" data-p="dash">${esc(t("dz_dashed"))}</button></div>`;
    }
    h += `<div class="dz-row"><span class="dz-mini">${esc(t("dz_opacity"))}</span><input type="range" min="10" max="100" value="${Math.round((o.opacity == null ? 1 : o.opacity) * 100)}" data-dzn="opacity"></div>`;
    if (sel.length === 1 && o.type !== "line") {
      h += `<div class="dz-pl">${esc(t("dz_position"))}</div><div class="dz-xywh">${["x", "y", "w", "h"].map((k) => `<label><span>${k.toUpperCase()}</span><input type="number" value="${Math.round(o[k])}" data-dzn="${k}"></label>`).join("")}</div>`;
      if (o.type === "image") h += `<button class="dz-btn sm" data-dz="resetImg" style="margin-top:8px">${esc(t("dz_fitSlide"))}</button>`;
    }
    el.innerHTML = h;
  }

  /* ---------- create objects ---------- */
  function placeNew(w, h) { const n = objs().length % 8; return { x: (W - w) / 2 + n * 18 - 60, y: (H - h) / 2 + n * 18 - 40 }; }
  function addObj(o) { snapshot(); o.id = uid(); objs().push(o); S.sel = [o.id]; commit(); return o; }
  function addText(text) { const p = placeNew(520, 90); const o = addObj({ type: "text", x: p.x, y: p.y, w: 520, h: 90, text: text || t("dz_newText"), fontSize: 36, color: "#111827", bold: !text, fill: "transparent" }); if (!text) setTimeout(() => startEdit(o.id, true), 30); }
  function addShape(type) { const p = placeNew(300, 180); addObj({ type, x: p.x, y: p.y, w: type === "ellipse" ? 220 : 300, h: type === "ellipse" ? 220 : 180, fill: "#3b82f6", color: "#ffffff", fontSize: 26, radius: type === "rect" ? 16 : 0, text: "" }); }
  function addLine() { const p = placeNew(360, 0); addObj({ type: "line", x1: p.x, y1: p.y + 40, x2: p.x + 360, y2: p.y + 40, color: "#ef4444", width: 5, arrow: true }); }
  async function addImageFile(file, at) {
    if (!file || !/^image\//.test(file.type)) return;
    setSaveState("saving");
    try {
      const img = await P1().compressImage(file, 1600, 0.86);
      const r = await P1().api("POST", "details/images", { data: img.data });
      const k = Math.min(1, (W * 0.7) / img.w, (H * 0.7) / img.h);
      const w = Math.round(img.w * k), h = Math.round(img.h * k);
      const pos = at ? { x: at.x - w / 2, y: at.y - h / 2 } : placeNew(w, h);
      addObj({ type: "image", imageId: r.id, x: Math.round(pos.x), y: Math.round(pos.y), w, h, nw: img.w, nh: img.h, radius: 0 });
    } catch (e) { P1().toast(e.message, "err"); setSaveState("error"); }
  }

  /* ---------- align / distribute ---------- */
  function align(kind) {
    const sel = selected(); if (!sel.length) return;
    snapshot();
    const ref = sel.length === 1 ? { x: 0, y: 0, w: W, h: H } : unionBox(sel);
    if (kind === "dh" || kind === "dv") {
      if (sel.length < 3) return;
      const horiz = kind === "dh";
      const items = sel.map((o) => ({ o, b: bbox(o) })).sort((a, b) => (horiz ? a.b.x - b.b.x : a.b.y - b.b.y));
      const total = items.reduce((s, x) => s + (horiz ? x.b.w : x.b.h), 0);
      const span = horiz ? ref.w : ref.h; const gap = (span - total) / (items.length - 1);
      let pos = horiz ? ref.x : ref.y;
      items.forEach(({ o, b }) => { if (horiz) moveBy(o, pos - b.x, 0); else moveBy(o, 0, pos - b.y); pos += (horiz ? b.w : b.h) + gap; });
    } else {
      sel.forEach((o) => {
        const b = bbox(o);
        if (kind === "al") moveBy(o, ref.x - b.x, 0);
        if (kind === "ac") moveBy(o, ref.x + ref.w / 2 - (b.x + b.w / 2), 0);
        if (kind === "ar") moveBy(o, ref.x + ref.w - (b.x + b.w), 0);
        if (kind === "at") moveBy(o, 0, ref.y - b.y);
        if (kind === "am") moveBy(o, 0, ref.y + ref.h / 2 - (b.y + b.h / 2));
        if (kind === "ab") moveBy(o, 0, ref.y + ref.h - (b.y + b.h));
      });
    }
    commit();
  }
  function zorder(front) {
    const list = objs(); const sel = selected(); if (!sel.length) return;
    snapshot();
    const rest = list.filter((o) => !S.sel.includes(o.id));
    cur().data.objects = front ? rest.concat(sel) : sel.concat(rest);
    commit();
  }
  function duplicate() {
    const sel = selected(); if (!sel.length) return;
    snapshot();
    const copies = sel.map((o) => { const c = clone(o); c.id = uid(); moveBy(c, 24, 24); return c; });
    cur().data.objects.push(...copies); S.sel = copies.map((c) => c.id); commit();
  }
  function removeSel() {
    if (!S.sel.length) return;
    snapshot(); cur().data.objects = objs().filter((o) => !S.sel.includes(o.id)); S.sel = []; commit();
  }
  function setProp(p, v) {
    if (p === "bg") { snapshot(); cur().data.bg = v; commit(); return; }
    const sel = selected(); if (!sel.length) return;
    snapshot();
    sel.forEach((o) => {
      if (p === "fill" && (o.type === "line" || o.type === "image")) return;
      if (p === "color" || p === "fill" || p === "stroke" || p === "align" || p === "valign") o[p] = v;
      else if (p === "radius" && (o.type === "rect" || o.type === "image")) o.radius = v;
      else if (p === "width" && o.type === "line") o.width = v;
      else if (p === "fontSize" && o.type !== "line" && o.type !== "image") o.fontSize = Math.max(8, Math.min(200, v));
      else if (p === "opacity") o.opacity = Math.max(0.1, Math.min(1, v));
      else if (["x", "y", "w", "h"].includes(p) && o.type !== "line") { o[p] = (p === "w" || p === "h") ? Math.max(10, v) : v; }
    });
    commit();
  }

  /* ---------- text editing ---------- */
  function startEdit(id, selectAll) {
    const o = byId(id); if (!o || o.type === "line" || o.type === "image") return;
    if (o.text == null) o.text = "";
    S.editing = id; S.sel = [id]; S.editSelAll = !!selectAll;
    renderStage(); renderProps();
  }
  function startEditEl(el, selectAll) {
    el.contentEditable = "true"; el.closest(".dz-obj").classList.add("editing");
    S.editText = el.innerText; S.editSnap = JSON.stringify(cur().data);
    el.focus({ preventScroll: true });
    const r = document.createRange(); r.selectNodeContents(el); if (!selectAll) r.collapse(false);
    const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    el.onblur = () => setTimeout(() => { if (S.editing) stopEdit(); }, 0);
  }
  function stopEdit() {
    const id = S.editing; if (!id) return;
    const el = $(`#dzStage .dz-obj[data-oid="${id}"] .dz-tin`);
    S.editing = null;
    const o = byId(id);
    if (o && el) {
      const txt = el.innerText.replace(/\n$/, "");
      if (txt !== (o.text || "")) { const s = cur(); s.hist = s.hist || { undo: [], redo: [] }; s.hist.undo.push(S.editSnap); s.hist.redo = []; o.text = txt; }
      if (o.type === "text" && !txt.trim()) { cur().data.objects = objs().filter((x) => x.id !== id); S.sel = []; }
    }
    commit();
  }

  /* ---------- pointer interaction ---------- */
  function toStage(e) { const r = $("#dzStage").getBoundingClientRect(); return { x: (e.clientX - r.left) / S.k, y: (e.clientY - r.top) / S.k }; }
  function snapLines(exclude) {
    const xs = [0, W / 2, W], ys = [0, H / 2, H];
    objs().forEach((o) => { if (exclude.includes(o.id)) return; const b = bbox(o); xs.push(b.x, b.x + b.w / 2, b.x + b.w); ys.push(b.y, b.y + b.h / 2, b.y + b.h); });
    return { xs, ys };
  }
  function snapDelta(box, lines) {
    const th = 6 / Math.max(0.3, S.k);
    let bx = null, by = null, gx = null, gy = null;
    [box.x, box.x + box.w / 2, box.x + box.w].forEach((v) => lines.xs.forEach((L) => { const d = L - v; if (Math.abs(d) <= th && (bx == null || Math.abs(d) < Math.abs(bx))) { bx = d; gx = L; } }));
    [box.y, box.y + box.h / 2, box.y + box.h].forEach((v) => lines.ys.forEach((L) => { const d = L - v; if (Math.abs(d) <= th && (by == null || Math.abs(d) < Math.abs(by))) { by = d; gy = L; } }));
    return { dx: bx || 0, dy: by || 0, gx, gy };
  }
  function showGuides(gx, gy) {
    const g = $("#dzGuides"); if (!g) return;
    g.innerHTML = (gx != null ? `<div class="dz-guide v" style="left:${gx}px"></div>` : "") + (gy != null ? `<div class="dz-guide h" style="top:${gy}px"></div>` : "");
  }
  function onDown(e) {
    if (e.button !== 0) return;
    const stage = $("#dzStage"); if (!stage) return;
    if (!stage.contains(e.target)) {
      if (e.target.closest("#dzWrap") && S.sel.length) { if (S.editing) stopEdit(); S.sel = []; renderStage(); renderProps(); }
      return;
    }
    if (S.editing && e.target.closest(".dz-obj.editing")) return;
    if (S.editing) stopEdit();
    e.preventDefault();
    const pt = toStage(e);
    const hEl = e.target.closest(".dz-h");
    if (hEl) {
      const o = byId(hEl.dataset.oid); if (!o) return;
      snapshot();
      S.drag = { mode: "resize", h: hEl.dataset.h, o, start: pt, orig: clone(o), lines: snapLines([o.id]) };
    } else {
      const oEl = e.target.closest("[data-oid]");
      if (oEl) {
        const id = oEl.dataset.oid;
        const nowT = Date.now();
        if (S.lastDown && S.lastDown.id === id && nowT - S.lastDown.t < 450 && !e.shiftKey) { S.lastDown = null; startEdit(id, true); return; }
        S.lastDown = { id, t: nowT };
        if (e.shiftKey || e.ctrlKey || e.metaKey) { S.sel = S.sel.includes(id) ? S.sel.filter((x) => x !== id) : S.sel.concat(id); renderStage(); renderProps(); return; }
        if (!S.sel.includes(id)) S.sel = [id];
        const sel = selected();
        S.drag = { mode: "move", start: pt, origs: sel.map((o) => ({ o, c: clone(o) })), box: unionBox(sel), lines: snapLines(S.sel), moved: false };
        renderStage(); renderProps();
      } else {
        S.sel = e.shiftKey ? S.sel : []; renderStage(); renderProps();
        S.drag = { mode: "marquee", start: pt, base: S.sel.slice() };
      }
    }
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp, { once: true });
  }
  function onMove(e) {
    const d = S.drag; if (!d) return;
    const pt = toStage(e); let dx = pt.x - d.start.x, dy = pt.y - d.start.y;
    if (d.mode === "move") {
      if (!d.moved && Math.hypot(dx, dy) < 2) return;
      if (!d.moved) { d.moved = true; snapshot(); }
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const sn = e.altKey ? { dx: 0, dy: 0 } : snapDelta({ x: d.box.x + dx, y: d.box.y + dy, w: d.box.w, h: d.box.h }, d.lines);
      dx += sn.dx; dy += sn.dy; showGuides(sn.gx, sn.gy);
      d.origs.forEach(({ o, c }) => { Object.assign(o, clone(c)); moveBy(o, Math.round(dx), Math.round(dy)); });
      liveUpdate();
    } else if (d.mode === "resize") {
      const o = d.o, c = d.orig;
      if (o.type === "line") {
        let x = pt.x, y = pt.y;
        if (e.shiftKey) { const ox = d.h === "p1" ? c.x2 : c.x1, oy = d.h === "p1" ? c.y2 : c.y1; const ang = Math.round(Math.atan2(y - oy, x - ox) / (Math.PI / 4)) * (Math.PI / 4); const len = Math.hypot(x - ox, y - oy); x = ox + Math.cos(ang) * len; y = oy + Math.sin(ang) * len; }
        if (d.h === "p1") { o.x1 = Math.round(x); o.y1 = Math.round(y); } else { o.x2 = Math.round(x); o.y2 = Math.round(y); }
      } else {
        let x1 = c.x, y1 = c.y, x2 = c.x + c.w, y2 = c.y + c.h; const h = d.h;
        if (h.includes("w")) x1 = c.x + dx; if (h.includes("e")) x2 = c.x + c.w + dx;
        if (h.includes("n")) y1 = c.y + dy; if (h.includes("s")) y2 = c.y + c.h + dy;
        const keep = (o.type === "image" && h.length === 2 && !e.shiftKey) || (o.type !== "image" && e.shiftKey && h.length === 2);
        if (keep) {
          const ratio = c.w / c.h; let w = Math.abs(x2 - x1), hh = Math.abs(y2 - y1);
          if (w / ratio > hh) hh = w / ratio; else w = hh * ratio;
          if (h.includes("w")) x1 = x2 - w; else x2 = x1 + w;
          if (h.includes("n")) y1 = y2 - hh; else y2 = y1 + hh;
        }
        o.x = Math.round(Math.min(x1, x2)); o.y = Math.round(Math.min(y1, y2)); o.w = Math.max(10, Math.round(Math.abs(x2 - x1))); o.h = Math.max(10, Math.round(Math.abs(y2 - y1)));
      }
      liveUpdate();
    } else if (d.mode === "marquee") {
      const x = Math.min(pt.x, d.start.x), y = Math.min(pt.y, d.start.y), w = Math.abs(pt.x - d.start.x), h = Math.abs(pt.y - d.start.y);
      const m = $("#dzMarquee"); if (m) { m.classList.remove("hidden"); Object.assign(m.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" }); }
      const hit = objs().filter((o) => { const b = bbox(o); return b.x < x + w && b.x + b.w > x && b.y < y + h && b.y + b.h > y; }).map((o) => o.id);
      S.sel = Array.from(new Set(d.base.concat(hit)));
      $$("#dzStage .dz-obj").forEach((el) => el.classList.toggle("sel", S.sel.includes(el.dataset.oid)));
    }
  }
  function liveUpdate() {
    const st = $("#dzStage"); if (!st) return;
    const canvas = $(".dz-canvas", st); if (!canvas) return;
    canvas.outerHTML = slideHtml(cur().data, true);
    $$(".dz-obj", st).forEach((el) => { if (S.sel.includes(el.dataset.oid)) el.classList.add("sel"); });
    const ov = $(".dz-overlay", st); const g = $("#dzGuides"); const gh = g ? g.innerHTML : "";
    const sel = selected(); let overlay = "";
    sel.forEach((o) => {
      if (o.type === "line") { overlay += `<div class="dz-h ep" data-h="p1" data-oid="${o.id}" style="left:${o.x1}px;top:${o.y1}px"></div><div class="dz-h ep" data-h="p2" data-oid="${o.id}" style="left:${o.x2}px;top:${o.y2}px"></div>`; return; }
      overlay += `<div class="dz-selbox" style="left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px"></div>`;
    });
    if (ov) ov.innerHTML = overlay + `<div id="dzGuides">${gh}</div><div id="dzMarquee" class="dz-marquee hidden"></div>`;
  }
  function onUp() {
    document.removeEventListener("pointermove", onMove);
    const d = S.drag; S.drag = null; showGuides(null, null);
    if (!d) return;
    if (d.mode === "move" && !d.moved) { renderStage(); return; }
    if (d.mode === "marquee") { renderStage(); renderProps(); return; }
    commit();
  }

  /* ---------- clipboard / keys ---------- */
  function onPaste(e) {
    if (!S.open) return;
    const img = P1().clipboardImage(e);
    if (S.editing && !img) {
      e.preventDefault();
      const txt = (e.clipboardData && e.clipboardData.getData("text/plain")) || "";
      document.execCommand("insertText", false, txt);
      return;
    }
    if (img) { e.preventDefault(); addImageFile(img); return; }
    const tag = (document.activeElement || {}).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const txt = (e.clipboardData && e.clipboardData.getData("text/plain")) || "";
    e.preventDefault();
    if (txt === "p1-objects" && S.clip) {
      snapshot();
      const copies = S.clip.map((o) => { const c = clone(o); c.id = uid(); moveBy(c, 24, 24); return c; });
      S.clip = copies.map(clone);
      cur().data.objects.push(...copies); S.sel = copies.map((c) => c.id); commit();
    } else if (txt.trim()) addText(txt.trim().slice(0, 4000));
  }
  function onCopy(e, cut) {
    if (!S.open || S.editing) return;
    const tag = (document.activeElement || {}).tagName; if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (!S.sel.length) return;
    e.preventDefault();
    S.clip = selected().map(clone);
    e.clipboardData.setData("text/plain", "p1-objects");
    if (cut) removeSel();
  }
  function onKey(e) {
    if (!S.open) return;
    const k = e.key; const ctrl = e.ctrlKey || e.metaKey;
    if (S.editing) {
      if (k === "Escape") { e.preventDefault(); const el = $(`#dzStage .dz-obj[data-oid="${S.editing}"] .dz-tin`); if (el) el.blur(); stopEdit(); }
      e.stopPropagation();
      return;
    }
    const tag = (document.activeElement || {}).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") { if (k === "Escape") document.activeElement.blur(); return; }
    e.stopPropagation();
    if (ctrl && k.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); return; }
    if (ctrl && (k.toLowerCase() === "y" || (k.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); redo(); return; }
    if (ctrl && k.toLowerCase() === "d") { e.preventDefault(); duplicate(); return; }
    if (ctrl && k.toLowerCase() === "a") { e.preventDefault(); S.sel = objs().map((o) => o.id); renderStage(); renderProps(); return; }
    if (ctrl && k.toLowerCase() === "s") { e.preventDefault(); flushAll(); return; }
    if (k === "Delete" || k === "Backspace") { if (S.sel.length) { e.preventDefault(); removeSel(); } return; }
    if (k === "Escape") { e.preventDefault(); if (S.sel.length) { S.sel = []; renderStage(); renderProps(); } else close(); return; }
    if (k.startsWith("Arrow") && S.sel.length) {
      e.preventDefault(); const st = e.shiftKey ? 10 : 1;
      if (!S.nudging) { snapshot(); S.nudging = true; } clearTimeout(S.nudgeT); S.nudgeT = setTimeout(() => { S.nudging = false; }, 600);
      selected().forEach((o) => moveBy(o, k === "ArrowLeft" ? -st : k === "ArrowRight" ? st : 0, k === "ArrowUp" ? -st : k === "ArrowDown" ? st : 0));
      commit(); return;
    }
    if (k === "Enter" && S.sel.length === 1) { e.preventDefault(); startEdit(S.sel[0], true); return; }
    if (k === "PageDown") { e.preventDefault(); goSlide(S.idx + 1); return; }
    if (k === "PageUp") { e.preventDefault(); goSlide(S.idx - 1); return; }
    if (ctrl || e.altKey) return;
    const lk = k.toLowerCase();
    if (lk === "t") { e.preventDefault(); addText(); } else if (lk === "r") { e.preventDefault(); addShape("rect"); }
    else if (lk === "o") { e.preventDefault(); addShape("ellipse"); } else if (lk === "l") { e.preventDefault(); addLine(); }
    else if (k === "?") { e.preventDefault(); help(); }
  }
  function help() {
    P1().toast(t("dz_helpText"));
  }

  /* ---------- binding ---------- */
  function bind(root) {
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-dz]"); if (!b || b.disabled) return;
      const a = b.dataset.dz; const i = b.dataset.i != null ? +b.dataset.i : null;
      e.stopPropagation();
      ({
        close: () => close(), undo, redo, help,
        addSlide: () => addSlide(false, null).catch((err) => P1().toast(err.message, "err")),
        go: () => goSlide(i), slideUp: () => moveSlide(i, -1), slideDown: () => moveSlide(i, 1), dupSlide: () => duplicateSlide(i), delSlide: () => deleteSlide(i),
        addText: () => addText(), addRect: () => addShape("rect"), addEllipse: () => addShape("ellipse"), addLine, addImage: () => $("#dzFile").click(),
        al: () => align("al"), ac: () => align("ac"), ar: () => align("ar"), at: () => align("at"), am: () => align("am"), ab: () => align("ab"), dh: () => align("dh"), dv: () => align("dv"),
        front: () => zorder(true), back: () => zorder(false), dup: duplicate, del: removeSel,
        prop: () => setProp(b.dataset.p, b.dataset.v),
        toggle: () => { const sel = selected(); if (!sel.length) return; snapshot(); const v = !sel[0][b.dataset.p]; sel.forEach((o) => { o[b.dataset.p] = v; }); commit(); },
        toggleArrow: () => { const sel = selected(); snapshot(); const v = sel[0].arrow === false; sel.forEach((o) => { if (o.type === "line") o.arrow = v; }); commit(); },
        fs: () => { const sel = selected(); if (!sel.length) return; snapshot(); sel.forEach((o) => { if (o.type !== "line" && o.type !== "image") o.fontSize = Math.max(8, Math.min(200, (o.fontSize || 28) + +b.dataset.v)); }); commit(); },
        resetImg: () => { const o = selected()[0]; if (!o) return; snapshot(); const r = Math.min(W / (o.nw || o.w), H / (o.nh || o.h)); o.w = Math.round((o.nw || o.w) * r); o.h = Math.round((o.nh || o.h) * r); o.x = Math.round((W - o.w) / 2); o.y = Math.round((H - o.h) / 2); commit(); },
      }[a] || (() => {}))();
    });
    root.addEventListener("change", (e) => {
      const n = e.target.closest("[data-dzn]"); if (n) { let v = +n.value; if (n.dataset.dzn === "opacity") v = v / 100; setProp(n.dataset.dzn, v); return; }
      const c = e.target.closest("[data-dzc]"); if (c) setProp(c.dataset.dzc, c.value);
      if (e.target.id === "dzFile") { Array.from(e.target.files || []).forEach((f) => addImageFile(f)); e.target.value = ""; }
    });
    root.addEventListener("input", (e) => {
      if (e.target.id === "dzTitle" && cur()) { cur().title = e.target.value; scheduleSave(); }
    });
    root.addEventListener("dblclick", (e) => {
      if (S.editing) return;
      let o = e.target.closest("#dzStage [data-oid]");
      if (!o) { const hit = document.elementFromPoint(e.clientX, e.clientY); o = hit && hit.closest("#dzStage [data-oid]"); }
      if (o) startEdit(o.dataset.oid, true);
    });
    root.addEventListener("pointerdown", onDown);
    const wrap = $("#dzWrap", root);
    wrap.addEventListener("dragover", (e) => { e.preventDefault(); wrap.classList.add("drop"); });
    wrap.addEventListener("dragleave", () => wrap.classList.remove("drop"));
    wrap.addEventListener("drop", (e) => { e.preventDefault(); wrap.classList.remove("drop"); const at = $("#dzStage") ? toStage(e) : null; Array.from(e.dataTransfer.files || []).forEach((f) => addImageFile(f, at)); });
    window.addEventListener("resize", fit);
    root.addEventListener("scroll", (e) => {
      const el = e.target; if (!el || el === document || !el.classList) return;
      if (el.classList.contains("dz-sl") || el.classList.contains("dz-props")) return;
      if (el.scrollTop || el.scrollLeft) { el.scrollTop = 0; el.scrollLeft = 0; }
    }, true);
  }
  document.addEventListener("paste", onPaste);
  document.addEventListener("copy", (e) => onCopy(e, false));
  document.addEventListener("cut", (e) => onCopy(e, true));
  document.addEventListener("keydown", onKey, true);
  window.addEventListener("beforeunload", () => { if (S.open) flushAll(); });

  window.P1Details = { open, close, isOpen: () => !!S.open, thumb, _state: S };
})();
