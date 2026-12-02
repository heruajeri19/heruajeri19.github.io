/* ui.js — Render konten portofolio dari CMS store (bilingual ID/EN) + aksi Edit/Hapus Admin */
import { LINKS, LIVE_SYSTEM_URLS } from './site.config.js';
import { h } from './demo.js';

const $ = (sel, root = document) => root.querySelector(sel);

function el(tag, className, html) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (html != null) n.innerHTML = html;
  return n;
}

let modalBound = false;
let systemsExpanded = false;
let activeLang = 'id';
let currentData = null;
let currentLiveUrls = {};
let currentIsAdmin = false;
let adminCallbacks = {};

function makeAdminBar(onEdit, onDelete) {
  const bar = el('div', 'item-admin-bar');
  const editBtn = el('button', 'mini-act', 'Edit');
  editBtn.type = 'button';
  editBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onEdit();
  });
  const delBtn = el('button', 'mini-act mini-act--del', 'Hapus');
  delBtn.type = 'button';
  delBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onDelete();
  });
  bar.append(editBtn, delBtn);
  return bar;
}

export function renderPortfolio({ data, profile, liveSystems, lang, isAdmin, admin }) {
  activeLang = lang;
  currentData = data;
  currentLiveUrls = liveSystems || {};
  currentIsAdmin = !!isAdmin;
  adminCallbacks = admin || {};
  const { ui, stats, skillGroups, systems, cases, timeline, certs } = data;

  // Navbar
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const [, key] = node.dataset.i18n.split('.');
    if (key === 'cases') node.textContent = lang === 'en' ? 'Case Studies' : 'Studi Kasus';
    else if (ui.nav?.[key]) node.textContent = ui.nav[key];
  });

  // Hero & static texts
  $('#hero-eyebrow').textContent = ui.heroEyebrow;
  $('#hero-title').innerHTML = ui.heroTitle;
  const leadStr = String(ui.heroLead || '')
    .replaceAll('{name}', profile.name || '')
    .replaceAll('{role}', profile.role || '')
    .replaceAll('{company}', profile.company || '');
  $('#hero-lead').innerHTML = leadStr;
  $('#hero-hint').textContent = ui.heroHint;
  $('#hero-cta-contact').textContent = lang === 'en' ? 'Get in touch' : 'Hubungi Saya';
  $('#hero-cv-link').textContent = ui.downloadCv;

  $('#pose-closed').textContent = lang === 'en' ? 'Closed' : 'Tutup';
  $('#pose-open').textContent = lang === 'en' ? 'Open' : 'Buka';
  $('#pose-exploded').textContent = lang === 'en' ? 'Explode' : 'Uraikan';
  $('#scene-reset').textContent = lang === 'en' ? 'Reset' : 'Reset';

  $('#impact-eyebrow').textContent = ui.impactEyebrow;
  $('#impact-title').innerHTML = ui.impactTitle;
  $('#impact-lead').textContent = ui.impactLead;

  $('#craft-eyebrow').textContent = ui.craftEyebrow;
  $('#craft-title').innerHTML = ui.craftTitle;
  $('#craft-lead').innerHTML = ui.craftLead;
  $('#gallery-title').textContent = ui.galleryTitle;

  $('#systems-eyebrow').textContent = ui.systemsEyebrow;
  $('#systems-title').innerHTML = ui.systemsTitle;
  $('#systems-lead').innerHTML = ui.systemsLead;
  $('#systems-fine').textContent = ui.systemsFine;

  $('#cases-eyebrow').textContent = ui.casesEyebrow;
  $('#cases-title').innerHTML = ui.casesTitle;
  $('#cases-lead').textContent = ui.casesLead;

  $('#journey-eyebrow').textContent = ui.journeyEyebrow;
  $('#journey-title').innerHTML = ui.journeyTitle;
  $('#certs-title').textContent = ui.certsTitle;

  $('#contact-eyebrow').textContent = ui.contactEyebrow;
  $('#contact-title').innerHTML = ui.contactTitle;
  $('#contact-lead').textContent = ui.contactLead;
  $('#to-top').textContent = ui.toTop;
  $('#cv-link').textContent = ui.downloadCv;

  // Toggle "+ Tambah" buttons for Admin
  document.querySelectorAll('.admin-add-btn').forEach((b) => (b.hidden = !isAdmin));

  // 1. Stats
  const statsHost = $('#stats');
  statsHost.replaceChildren();
  stats.forEach((s, idx) => {
    const card = el('div', 'stat');
    card.innerHTML = `
      <div class="stat-num"><span>${s.prefix ?? ''}</span><b>${s.value}</b><span>${s.suffix ?? ''}</span></div>
      <p class="stat-label">${s.label}</p>
      <p class="stat-note">${s.note}</p>`;
    card.append(makeAdminBar(() => adminCallbacks.editStat?.(idx), () => adminCallbacks.deleteStat?.(idx)));
    card.addEventListener('dblclick', () => isAdmin && adminCallbacks.editStat?.(idx));
    statsHost.append(card);
  });

  // 2. Skills
  const skillsHost = $('#skills');
  skillsHost.replaceChildren();
  skillGroups.forEach((g, gIdx) => {
    const box = el('div', 'skill-group');
    const head = el('div', 'skill-group-head');
    const title = el('h3', null, g.title);
    title.addEventListener('dblclick', () => isAdmin && adminCallbacks.editSkillGroup?.(gIdx));
    head.append(title);
    if (isAdmin) {
      const grpBtns = el('div', null);
      grpBtns.style.display = 'flex';
      grpBtns.style.gap = '4px';
      const addChip = el('button', 'mini-act', '+ Skill');
      addChip.type = 'button';
      addChip.addEventListener('click', () => adminCallbacks.addSkillItem?.(gIdx));
      const editGrp = el('button', 'mini-act', 'Edit');
      editGrp.type = 'button';
      editGrp.addEventListener('click', () => adminCallbacks.editSkillGroup?.(gIdx));
      const delGrp = el('button', 'mini-act mini-act--del', 'Hapus');
      delGrp.type = 'button';
      delGrp.addEventListener('click', () => adminCallbacks.deleteSkillGroup?.(gIdx));
      grpBtns.append(addChip, editGrp, delGrp);
      head.append(grpBtns);
    }
    const ul = el('ul');
    g.items.forEach((item, iIdx) => {
      const li = el('li');
      const txt = el('span', null, item);
      li.append(txt);
      li.addEventListener('dblclick', (e) => {
        if (!isAdmin) return;
        e.stopPropagation();
        adminCallbacks.editSkillItem?.(gIdx, iIdx);
      });
      const del = el('button', 'chip-del', '×');
      del.type = 'button';
      del.title = 'Hapus skill';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        adminCallbacks.deleteSkillItem?.(gIdx, iIdx);
      });
      li.append(del);
      ul.append(li);
    });
    box.append(head, ul);
    skillsHost.append(box);
  });

  // 3. Systems
  const grid = $('#systems-grid');
  grid.replaceChildren();
  grid.classList.toggle('is-open', systemsExpanded || isAdmin);
  systems.forEach((s, i) => {
    const card = el('div', 'card');
    card.role = 'button';
    card.tabIndex = 0;
    card.dataset.id = s.id;
    card.innerHTML = `
      <span class="card-idx">${String(i + 1).padStart(2, '0')}</span>
      <span class="card-code">${s.code}</span>
      <span class="card-benefit">${s.benefit}</span>
      <span class="card-title">${s.title}</span>
      <span class="card-chips">${(s.highlights || []).map((f) => `<i>${f}</i>`).join('')}</span>
      <span class="card-more">${ui.cardMore}</span>`;
    card.append(makeAdminBar(() => adminCallbacks.editSystem?.(i), () => adminCallbacks.deleteSystem?.(i)));
    card.addEventListener('click', () => openSystemModal(s, card));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openSystemModal(s, card);
      }
    });
    card.addEventListener('dblclick', (e) => {
      if (!isAdmin) return;
      e.stopPropagation();
      adminCallbacks.editSystem?.(i);
    });
    if (!s.featured && !isAdmin) card.classList.add('is-extra');
    grid.append(card);
  });

  const moreBtn = $('#systems-more');
  const extraCount = systems.filter((s) => !s.featured).length;
  moreBtn.hidden = isAdmin || extraCount === 0;
  moreBtn.setAttribute('aria-expanded', String(systemsExpanded));
  moreBtn.textContent = systemsExpanded ? ui.systemsLess : String(ui.systemsMore || '').replace('{n}', String(extraCount));

  if (!modalBound) {
    modalBound = true;
    moreBtn.addEventListener('click', () => {
      systemsExpanded = grid.classList.toggle('is-open');
      const curUi = currentData.ui;
      const cnt = currentData.systems.filter((s) => !s.featured).length;
      moreBtn.setAttribute('aria-expanded', String(systemsExpanded));
      moreBtn.textContent = systemsExpanded ? curUi.systemsLess : String(curUi.systemsMore || '').replace('{n}', String(cnt));
    });
    const dlg = $('#sys-modal');
    $('#sys-modal-close').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  }

  // 4. Case Studies
  const casesHost = $('#cases-list');
  casesHost.replaceChildren();
  cases.forEach((k, idx) => {
    const card = el('article', 'case');
    card.innerHTML = `
      <p class="case-tag">${k.tag}</p>
      <h3>${k.title}</h3>
      <p class="case-metric"><b>${k.metric}</b><span>${k.metricNote}</span></p>
      <ul>${(k.did || []).map((d) => `<li>${d}</li>`).join('')}</ul>
      <p class="case-result">${k.result}</p>`;
    card.append(makeAdminBar(() => adminCallbacks.editCase?.(idx), () => adminCallbacks.deleteCase?.(idx)));
    card.addEventListener('dblclick', () => isAdmin && adminCallbacks.editCase?.(idx));
    casesHost.append(card);
  });

  // 5. Timeline & Certs
  const tlHost = $('#timeline');
  tlHost.replaceChildren();
  timeline.forEach((t, idx) => {
    const li = el('li', 'tl-item');
    li.innerHTML = `<span class="tl-when">${t.when}</span><div><h3>${t.title}</h3><p>${t.text}</p></div>`;
    li.append(makeAdminBar(() => adminCallbacks.editTimeline?.(idx), () => adminCallbacks.deleteTimeline?.(idx)));
    li.addEventListener('dblclick', () => isAdmin && adminCallbacks.editTimeline?.(idx));
    tlHost.append(li);
  });

  const certHost = $('#certs');
  certHost.replaceChildren();
  certs.forEach((c, idx) => {
    const li = el('li');
    li.append(el('span', null, c));
    li.addEventListener('dblclick', () => isAdmin && adminCallbacks.editCert?.(idx));
    const del = el('button', 'chip-del', '×');
    del.type = 'button';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      adminCallbacks.deleteCert?.(idx);
    });
    li.append(del);
    certHost.append(li);
  });

  // 6. Contacts
  const contactHost = $('#contact-links');
  contactHost.replaceChildren();
  let filled = 0;
  LINKS.forEach((l) => {
    const raw = (profile[l.key] || '').trim();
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
    contactHost.append(a);
  });
  if (!filled) {
    contactHost.append(el('p', 'contact-empty', ui.contactEmpty));
  }

  // Glosarium (lewati saat mode Admin agar tidak mengganggu double-click edit)
  if (!isAdmin && data.glossary) {
    document.querySelectorAll('[data-panel]').forEach((p) => glossify(p, data.glossary));
  }
}

/* ---------- Modal Sistem + Preview / Live App ---------- */
function openSystemModal(s) {
  const dlg = $('#sys-modal');
  const body = $('#sys-modal-body');
  const ui = currentData.ui;
  body.innerHTML = `
    <p class="eyebrow"><span class="dot"></span> ${ui.modalEyebrow} · ${s.code}</p>
    <h2 id="sys-modal-title">${s.title}</h2>
    <p class="modal-purpose"><strong>${ui.modalPurposeLabel}</strong> ${s.purpose}</p>
    <div id="sys-app"></div>
    <div class="modal-cols">
      <section>
        <h3>${ui.modalFeaturesTitle}</h3>
        <ul class="feat">${(s.features || []).map((f) => `<li>${f}</li>`).join('')}</ul>
      </section>
      <section>
        <h3>${ui.modalStackTitle}</h3>
        <ul class="chips">${(s.stack || []).map((t) => `<li>${t}</li>`).join('')}</ul>
        <p class="fine">${ui.modalFine}</p>
      </section>
    </div>`;
  if (currentData.glossary) glossify(body, currentData.glossary);
  mountApp($('#sys-app', body), s, ui);
  dlg.showModal();
}

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
function glossify(root, glossary) {
  const terms = Object.keys(glossary).sort((x, y) => y.length - x.length);
  if (!terms.length) return;
  const re = new RegExp('(^|[^A-Za-z0-9])(' + terms.map(escRe).join('|') + ')(?![A-Za-z0-9])', 'g');
  const SKIP = 'script,style,button,a,.term,h1,h2,select,option,input,textarea,.brand,.card,.callout,.item-admin-bar';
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

async function mountApp(host, s, ui) {
  const { DEMO } = await import('./demo-screens.js');
  const screens = DEMO[s.id] || [];
  const ctx = { root: host };
  const caption = h('p', { class: 'app-caption' });
  const view = h('div', { class: 'app-view' });
  const tabs = h('div', { class: 'app-tabs', role: 'tablist' });

  const show = (i) => {
    if (!screens[i]) return;
    [...tabs.children].forEach((b, k) => b.setAttribute('aria-selected', String(k === i)));
    caption.replaceChildren(h('b', { text: ui.featurePrefix }), screens[i].feature);
    view.replaceChildren(screens[i].render(ctx));
  };
  screens.forEach((sc, i) => tabs.append(h('button', { type: 'button', role: 'tab', class: 'app-tab', onclick: () => show(i), text: sc.title })));

  const fsBtn = h('button', { type: 'button', class: 'app-fs', text: '⛶' });
  const appEl = h(
    'div',
    { class: 'app' },
    h('div', { class: 'app-bar' }, h('span', { class: 'app-dots' }, h('i'), h('i'), h('i')), h('b', { text: s.code }), h('span', { class: 'app-badge', text: ui.previewBadge }), fsBtn),
    h('div', { class: 'app-body' }, tabs, h('div', { class: 'app-main' }, caption, view)),
  );
  if (screens.length) {
    host.append(appEl);
    enableFullscreen(appEl, fsBtn);
    show(0);
    attachLive(appEl, s, fsBtn, ui);
  } else {
    attachLive(host, s, fsBtn, ui);
  }
}

const LIVE_PORTS = { prism: 4101, mps: 4102, bcprc: 4103, pckg: 4104, pone: 4105 };
const isLocalEnv = () => /^(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);

async function attachLive(appEl, s, fsBtn, ui) {
  const configuredUrl = (s.liveUrl || currentLiveUrls[s.id] || LIVE_SYSTEM_URLS[s.id] || '').trim();
  let baseUrl = configuredUrl;
  if (!baseUrl) {
    if (!isLocalEnv()) return;
    const port = LIVE_PORTS[s.id];
    if (!port) return;
    baseUrl = `http://${location.hostname || 'localhost'}:${port}/`;
  }
  const url = currentIsAdmin ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}adminMode=1` : baseUrl;

  const bar = appEl.querySelector('.app-bar');
  const mock = appEl.querySelector('.app-body');
  if (!bar || !mock) return;
  const badge = bar.querySelector('.app-badge');
  const sw = h('button', { type: 'button', class: 'app-mode', text: activeLang === 'en' ? 'Show mockup' : 'Lihat preview tiruan' });
  bar.insertBefore(sw, fsBtn);

  // Loading screen berpersentase yang halus (menghilangkan layar putih saat container bangun)
  const pctEl = h('b', { class: 'sys-load-pct', text: '12%' });
  const fillEl = h('i', { class: 'sys-load-fill' });
  fillEl.style.width = '12%';
  const stepEl = h('p', {
    class: 'sys-load-step',
    text: activeLang === 'en' ? `Waking ${s.code} container...` : `Menghubungkan server ${s.code}...`,
  });
  const loader = h(
    'div',
    { class: 'sys-loader' },
    h(
      'div',
      { class: 'sys-loader-card' },
      h('span', { class: 'sys-load-tag', text: `${s.code} · LIVE DEMO` }),
      h('div', { class: 'sys-load-head' }, h('span', { text: activeLang === 'en' ? 'Preparing live system' : 'Menyiapkan sistem asli' }), pctEl),
      h('div', { class: 'sys-load-track' }, fillEl),
      stepEl,
    ),
  );

  const iframe = h('iframe', { title: s.title + ' (live)' });
  const frame = h('div', { class: 'app-live' }, loader, iframe);
  mock.after(frame);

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
  apply();

  // Animasi persentase realistis (12% -> 92% selama wakeup, lalu 100% saat iframe selesai muat)
  let pct = 12;
  let done = false;
  const setPct = (v, msg) => {
    pct = Math.max(pct, Math.min(100, v));
    pctEl.textContent = `${Math.round(pct)}%`;
    fillEl.style.width = `${pct}%`;
    if (msg) stepEl.textContent = msg;
  };
  const ticker = setInterval(() => {
    if (done) return;
    const step = pct < 50 ? 5.5 : pct < 80 ? 2.4 : 0.7;
    const next = Math.min(93, pct + step);
    const msg =
      next < 45
        ? activeLang === 'en' ? `Waking ${s.code} server...` : `Membangunkan server ${s.code}...`
        : next < 78
          ? activeLang === 'en' ? 'Loading TO-BE database...' : 'Memuat database TO-BE...'
          : activeLang === 'en' ? 'Rendering interface...' : 'Menyiapkan antarmuka...';
    setPct(next, msg);
  }, 420);

  const finishLoad = () => {
    if (done) return;
    done = true;
    clearInterval(ticker);
    setPct(100, activeLang === 'en' ? 'Ready!' : 'Siap digunakan!');
    setTimeout(() => loader.classList.add('is-done'), 260);
    setTimeout(() => loader.remove(), 650);
  };

  iframe.addEventListener('load', finishLoad);

  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 35000);
    const origin = new URL(baseUrl).origin;
    const hr = await fetch(`${origin}/health`, { signal: ctl.signal });
    clearTimeout(t);
    if (!hr.ok) throw new Error('Gateway not ready');
    setPct(82, activeLang === 'en' ? 'Opening application...' : 'Membuka aplikasi...');
    iframe.src = url;
    // Fallback jika iframe.onload terlambat
    setTimeout(finishLoad, 9000);
  } catch {
    done = true;
    clearInterval(ticker);
    loader.remove();
    live = false;
    apply();
    sw.textContent = activeLang === 'en' ? 'Open live app ↗' : 'Buka sistem asli ↗';
    sw.onclick = () => window.open(url, '_blank', 'noopener');
  }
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
