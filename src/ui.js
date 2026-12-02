/* ui.js — merender bagian halaman bilingual (ID / EN) dan mengatur modal detail sistem */
import { getContent } from './content.js';
import { LINKS, LIVE_SYSTEM_URLS } from './site.config.js';
import { h } from './demo.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const $ = (sel, root = document) => root.querySelector(sel);

function el(tag, className, html) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (html != null) n.innerHTML = html;
  return n;
}

let activeLang = 'id';
let modalInitialized = false;
let modalHooks = {};
let systemsExpanded = false;

export function renderStats(lang = activeLang, instant = false) {
  const { stats } = getContent(lang);
  const host = $('#stats');
  host.replaceChildren();
  stats.forEach((s) => {
    const card = el('div', 'stat reveal');
    card.innerHTML = `
      <div class="stat-num"><span>${s.prefix ?? ''}</span><b data-count="${s.value}">${instant ? s.value : 0}</b><span>${s.suffix ?? ''}</span></div>
      <p class="stat-label">${s.label}</p>
      <p class="stat-note">${s.note}</p>`;
    host.append(card);
  });
}

export function renderCases(lang = activeLang) {
  const { cases } = getContent(lang);
  const host = $('#cases-list');
  host.replaceChildren();
  cases.forEach((k) => {
    const card = el('article', 'case reveal');
    card.innerHTML = `
      <p class="case-tag">${k.tag}</p>
      <h3>${k.title}</h3>
      <p class="case-metric"><b>${k.metric}</b><span>${k.metricNote}</span></p>
      <ul>${k.did.map((d) => `<li>${d}</li>`).join('')}</ul>
      <p class="case-result">${k.result}</p>`;
    host.append(card);
  });
}

export function renderSkills(lang = activeLang) {
  const { skillGroups } = getContent(lang);
  const host = $('#skills');
  host.replaceChildren();
  skillGroups.forEach((g) => {
    const box = el('div', 'skill-group reveal');
    box.innerHTML = `<h3>${g.title}</h3><ul>${g.items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
    host.append(box);
  });
}

export function renderTimeline(lang = activeLang) {
  const { timeline, certs } = getContent(lang);
  const host = $('#timeline');
  host.replaceChildren();
  timeline.forEach((t) => {
    const li = el('li', 'tl-item reveal');
    li.innerHTML = `<span class="tl-when">${t.when}</span><div><h3>${t.title}</h3><p>${t.text}</p></div>`;
    host.append(li);
  });
  const certHost = $('#certs');
  certHost.replaceChildren();
  certs.forEach((c) => certHost.append(el('li', null, c)));
}

/* ---------- Kartu sistem + modal ---------- */
export function renderSystems(hooks, lang = activeLang) {
  if (hooks) modalHooks = hooks;
  activeLang = lang;
  const { systems, ui } = getContent(lang);
  const grid = $('#systems-grid');
  const dlg = $('#sys-modal');
  const body = $('#sys-modal-body');
  const more = $('#systems-more');
  let lastFocus = null;

  grid.replaceChildren();
  grid.classList.toggle('is-open', systemsExpanded);

  systems.forEach((s, i) => {
    const card = el('button', 'card reveal');
    card.type = 'button';
    card.dataset.id = s.id;
    card.innerHTML = `
      <span class="card-idx">${String(i + 1).padStart(2, '0')}</span>
      <span class="card-code">${s.code}</span>
      <span class="card-benefit">${s.benefit}</span>
      <span class="card-title">${s.title}</span>
      <span class="card-chips">${s.highlights.map((f) => `<i>${f}</i>`).join('')}</span>
      <span class="card-more">${ui.cardMore}</span>`;
    card.addEventListener('click', () => open(s, card));
    if (!s.featured) card.classList.add('is-extra');
    grid.append(card);
  });

  const extraCount = grid.querySelectorAll('.is-extra').length;
  more.setAttribute('aria-expanded', String(systemsExpanded));
  more.textContent = systemsExpanded ? ui.systemsLess : ui.systemsMore(extraCount);

  if (!modalInitialized) {
    modalInitialized = true;
    more.addEventListener('click', () => {
      const curUi = getContent(activeLang).ui;
      const extras = grid.querySelectorAll('.is-extra');
      systemsExpanded = grid.classList.toggle('is-open');
      more.setAttribute('aria-expanded', String(systemsExpanded));
      more.textContent = systemsExpanded ? curUi.systemsLess : curUi.systemsMore(extras.length);
      if (systemsExpanded) gsap.fromTo(extras, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.55, stagger: 0.06, ease: 'power2.out', overwrite: true });
      ScrollTrigger.refresh();
    });

    const close = () => dlg.close();
    $('#sys-modal-close').addEventListener('click', close);
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) close();
    });
    dlg.addEventListener('close', () => {
      modalHooks.onModalClose?.();
      lastFocus?.focus({ preventScroll: true });
    });
  }

  function open(s, from) {
    const curUi = getContent(activeLang).ui;
    lastFocus = from;
    body.innerHTML = `
      <p class="eyebrow"><span class="dot"></span> ${curUi.modalEyebrow} · ${s.code}</p>
      <h2 id="sys-modal-title">${s.title}</h2>
      <p class="modal-purpose"><strong>${curUi.modalPurposeLabel}</strong> ${s.purpose}</p>
      <div id="sys-app"></div>
      <div class="modal-cols">
        <section>
          <h3>${curUi.modalFeaturesTitle}</h3>
          <ul class="feat">${s.features.map((f) => `<li>${f}</li>`).join('')}</ul>
        </section>
        <section>
          <h3>${curUi.modalStackTitle}</h3>
          <ul class="chips">${s.stack.map((t) => `<li>${t}</li>`).join('')}</ul>
          <p class="fine">${curUi.modalFine}</p>
        </section>
      </div>`;
    glossify(body, activeLang);
    mountApp($('#sys-app', body), s, curUi);
    dlg.showModal();
    modalHooks.onModalOpen?.();
  }
}

/* ---------- Tautan kontak ---------- */
export function renderContact(cfg, openSettings, lang = activeLang) {
  const { ui } = getContent(lang);
  const host = $('#contact-links');
  host.replaceChildren();
  let filled = 0;
  LINKS.forEach((l) => {
    const raw = (cfg[l.key] || '').trim();
    if (!raw) return;
    filled++;
    const a = document.createElement('a');
    a.className = 'contact-link';
    a.href = l.href(raw);
    a.target = l.key === 'email' ? '_self' : '_blank';
    a.rel = 'noopener noreferrer';
    const k = document.createElement('span');
    k.textContent = l.label;
    const v = document.createElement('b');
    v.textContent = l.key === 'whatsapp' ? '+' + raw.replace(/\D/g, '') : l.text(raw);
    a.append(k, v);
    host.append(a);
  });
  if (!filled) {
    const p = document.createElement('p');
    p.className = 'contact-empty';
    p.append(ui.contactEmpty);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = ui.contactSetup;
    btn.addEventListener('click', openSettings);
    p.append(btn);
    host.append(p);
  }
}

/* ---------- Glosarium: bungkus istilah teknis (sekali per bagian) ---------- */
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
export function glossify(root, lang = activeLang) {
  const { glossary } = getContent(lang);
  const terms = Object.keys(glossary).sort((x, y) => y.length - x.length);
  const re = new RegExp('(^|[^A-Za-z0-9])(' + terms.map(escRe).join('|') + ')(?![A-Za-z0-9])', 'g');
  const SKIP = 'script,style,button,a,.term,h1,h2,select,option,input,textarea,.brand,.card,.callout';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement && !n.parentElement.closest(SKIP) && n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  const seen = new Set();
  for (const node of nodes) {
    const text = node.nodeValue;
    re.lastIndex = 0;
    let last = 0;
    let m;
    let changed = false;
    const frag = document.createDocumentFragment();
    while ((m = re.exec(text))) {
      const term = m[2];
      if (seen.has(term)) continue;
      seen.add(term);
      const start = m.index + m[1].length;
      frag.append(text.slice(last, start));
      const s = document.createElement('span');
      s.className = 'term';
      s.tabIndex = 0;
      s.dataset.tip = glossary[term];
      s.textContent = term;
      frag.append(s);
      last = start + term.length;
      changed = true;
    }
    if (changed) {
      frag.append(text.slice(last));
      node.replaceWith(frag);
    }
  }
}

/* ---------- Jendela aplikasi mini: tab layar + isi interaktif ---------- */
async function mountApp(host, s, ui) {
  const { DEMO } = await import('./demo-screens.js');
  const screens = DEMO[s.id] || [];
  if (!screens.length) return;
  const ctx = { root: host };
  const caption = h('p', { class: 'app-caption' });
  const view = h('div', { class: 'app-view' });
  const tabs = h('div', { class: 'app-tabs', role: 'tablist' });

  const show = (i) => {
    [...tabs.children].forEach((b, k) => b.setAttribute('aria-selected', String(k === i)));
    caption.replaceChildren(h('b', { text: ui.featurePrefix }), screens[i].feature);
    view.replaceChildren(screens[i].render(ctx));
    view.classList.remove('is-in');
    void view.offsetWidth;
    view.classList.add('is-in');
  };
  screens.forEach((sc, i) => tabs.append(h('button', { type: 'button', role: 'tab', class: 'app-tab', onclick: () => show(i), text: sc.title })));

  const fsBtn = h('button', { type: 'button', class: 'app-fs', text: '⛶' });
  const appEl = h(
    'div',
    { class: 'app' },
    h('div', { class: 'app-bar' }, h('span', { class: 'app-dots' }, h('i'), h('i'), h('i')), h('b', { text: s.code }), h('span', { class: 'app-badge', text: ui.previewBadge }), fsBtn),
    h('div', { class: 'app-body' }, tabs, h('div', { class: 'app-main' }, caption, view)),
  );
  host.append(appEl);
  enableFullscreen(appEl, fsBtn);
  show(0);
  attachLive(appEl, s, fsBtn, ui);
}

/* Sistem asli (front + back):
   1. Jika LIVE_SYSTEM_URLS[id] diisi (URL HTTPS publik, mis. Render/Koyeb), langsung pakai itu.
   2. Jika dijalankan lokal (localhost / LAN), otomatis cek port 4101-4105.
   3. Jika tidak terjangkau, tetap tampil preview interaktif sintetis. */
const LIVE_PORTS = { prism: 4101, mps: 4102, bcprc: 4103, pckg: 4104, pone: 4105 };
const isLocalEnv = () => /^(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);

async function attachLive(appEl, s, fsBtn, ui) {
  const configuredUrl = (LIVE_SYSTEM_URLS[s.id] || '').trim();
  let url = configuredUrl;
  if (!url) {
    if (!isLocalEnv()) return;
    const port = LIVE_PORTS[s.id];
    if (!port) return;
    url = `http://${location.hostname || 'localhost'}:${port}/`;
  }
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 5000);
    await fetch(url, { mode: 'no-cors', signal: ctl.signal });
    clearTimeout(t);
  } catch {
    return;
  }
  const bar = appEl.querySelector('.app-bar');
  const mock = appEl.querySelector('.app-body');
  const frame = h('div', { class: 'app-live' }, h('iframe', { src: url, title: s.title + ' (live)', loading: 'lazy' }));
  const badge = bar.querySelector('.app-badge');
  const sw = h('button', { type: 'button', class: 'app-mode' });
  let live = true;
  const apply = () => {
    mock.hidden = live;
    frame.hidden = !live;
    badge.textContent = live ? ui.liveBadge : ui.previewBadge;
    sw.textContent = live ? (activeLang === 'en' ? 'Show mockup' : 'Lihat preview tiruan') : (activeLang === 'en' ? 'Show live app' : 'Lihat sistem asli');
  };
  sw.addEventListener('click', () => {
    live = !live;
    apply();
  });
  bar.insertBefore(sw, fsBtn);
  mock.after(frame);
  apply();
}

export function enableFullscreen(appEl, btn) {
  const dlg = appEl.closest('dialog');
  const isFull = () => appEl.classList.contains('is-full');
  const set = (on) => {
    appEl.classList.toggle('is-full', on);
    btn.textContent = on ? '✕' : '⛶';
    btn.title = on ? 'Keluar layar penuh (Esc)' : 'Layar penuh';
    btn.setAttribute('aria-label', btn.title);
    if (on) appEl.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  };
  set(false);
  btn.addEventListener('click', () => set(!isFull()));
  appEl.querySelector('.app-bar')?.addEventListener('dblclick', () => set(!isFull()));
  document.addEventListener('fullscreenchange', () => !document.fullscreenElement && isFull() && set(false));
  dlg?.addEventListener('cancel', (e) => {
    if (isFull()) {
      e.preventDefault();
      set(false);
    }
  });
  dlg?.addEventListener('close', () => isFull() && set(false));
}
