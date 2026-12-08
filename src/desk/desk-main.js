/* desk-main.js — Controller Cozy Bright & Lo-Fi 3D Desk + 16:9 Showcase + Supabase Sync */
import { createDeskScene } from './desk-scene.js';
import { createLofiAudio } from './lofi-audio.js';
import { loadLocalStore, fetchRemoteStore } from '../cms.js';
import { LINKS, LIVE_SYSTEM_URLS } from '../site.config.js';
import { h } from '../demo.js';

const $ = (s, r = document) => r.querySelector(s);

let store = loadLocalStore();
let lang = (JSON.parse(localStorage.getItem('portfolio.settings.v1') || '{}').lang === 'en') ? 'en' : 'id';
let mood = 'bright';
let activeSection = null;

// Auto-wake SnapDeploy di background
(() => {
  const u = Object.values(LIVE_SYSTEM_URLS).find(Boolean);
  if (u) fetch(`${new URL(u).origin}/health`, { mode: 'no-cors' }).catch(() => {});
})();

const LABELS = {
  id: {
    about: 'Tentang & Dampak',
    systems: '7 Sistem Digital',
    packaging: 'Kemasan TV & Keahlian',
    journey: 'Perjalanan & CV',
    contact: 'Kontak',
    welcome: 'Klik objek di meja untuk <em>menjelajah.</em>',
    liveTag: 'Live System',
    toolTag: 'Internal Tool',
  },
  en: {
    about: 'About & Impact',
    systems: '7 Digital Systems',
    packaging: 'TV Packaging & Skills',
    journey: 'Journey & CV',
    contact: 'Contact',
    welcome: 'Click any desk object to <em>explore.</em>',
    liveTag: 'Live System',
    toolTag: 'Internal Tool',
  },
};

/* ---------- Palet kartu 16:9 ala studio showcase untuk tiap sistem ---------- */
const SHOWCASE_THEMES = {
  prism: { bg: 'linear-gradient(135deg,#1d5c4c,#439a86)', dot: '#2f5d50', kpis: [['128', 'Models'], ['100%', 'Accuracy'], ['4', 'Categories']], rows: [['55DEMO-A104', 'OK'], ['65DEMO-B209', 'CHECK'], ['43DEMO-C312', 'OK']] },
  mps: { bg: 'linear-gradient(135deg,#8c3b46,#d46a6a)', dot: '#c2410c', kpis: [['35', 'P/N List'], ['2-Tier', 'Approval'], ['Auto', 'Remind']], rows: [['MPS-2026-041', 'APPROVED'], ['MPS-2026-042', 'REVIEW'], ['MPS-2026-043', 'LOCKED']] },
  bcprc: { bg: 'linear-gradient(135deg,#1e3a8a,#3b82f6)', dot: '#2563eb', kpis: [['94%', 'Checked'], ['6', 'Sub Teams'], ['Live', 'KPI TV']], rows: [['Hardware Team', '98%'], ['Packaging Team', '100%'], ['Software Team', '91%']] },
  gmate: { bg: 'linear-gradient(135deg,#92400e,#d97706)', dot: '#d97706', kpis: [['Dry-Run', 'Safe Mode'], ['Auto', 'Sync'], ['0', 'Missing']], rows: [['DEMO-PN-1048', 'VERIFIED'], ['DEMO-PN-2093', 'SYNCED'], ['DEMO-PN-3310', 'READY']] },
  nprms: { bg: 'linear-gradient(135deg,#3730a3,#6366f1)', dot: '#4f46e5', kpis: [['Daily', 'Auto-Sync'], ['3', 'Sources'], ['Audit', 'Ready']], rows: [['55DEMO-A104', 'W42'], ['65DEMO-B209', 'W44'], ['75DEMO-S501', 'W46']] },
  pone: { bg: 'linear-gradient(135deg,#0f766e,#14b8a6)', dot: '#0d9488', kpis: [['Excel', 'Export'], ['PPTX', 'Report'], ['ID/EN', 'i18n']], rows: [['EPS Cost Down', 'DONE'], ['Energy Label V2', 'ACTIVE'], ['NPD 2026', 'TRACK']] },
  pckg: { bg: 'linear-gradient(135deg,#1f2937,#4b5563)', dot: '#334155', kpis: [['7', 'Apps'], ['Tabs', 'Expand'], ['SSO', 'Roles']], rows: [['PRISM · BOM', 'ONLINE'], ['MPS · Approval', 'ONLINE'], ['BCPRC · KPI', 'ONLINE']] },
};

function curData() {
  return store.content[lang] || store.content.id;
}

/* ---------- Render isi drawer per objek meja ---------- */
function openSection(id) {
  activeSection = id;
  const data = curData();
  const profile = store.profile;
  const panel = $('#desk-panel');
  const eyebrow = $('#panel-eyebrow');
  const title = $('#panel-title');
  const body = $('#panel-body');

  document.querySelectorAll('.leg-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.go === id));
  $('#desk-welcome').classList.add('is-hidden');
  body.replaceChildren();

  if (id === 'about') {
    eyebrow.textContent = data.ui.impactEyebrow;
    title.innerHTML = data.ui.impactTitle;
    const lead = String(data.ui.heroLead || '')
      .replaceAll('{name}', profile.name || '')
      .replaceAll('{role}', profile.role || '')
      .replaceAll('{company}', profile.company || '');
    const p = document.createElement('p');
    p.className = 'd-lead';
    p.innerHTML = lead;
    const grid = document.createElement('div');
    grid.className = 'd-grid-2';
    data.stats.forEach((s) => {
      const card = document.createElement('div');
      card.className = 'd-card';
      card.innerHTML = `<div class="d-num"><span>${s.prefix || ''}</span>${s.value}<span>${s.suffix || ''}</span></div><p class="d-label">${s.label}</p><p class="d-note">${s.note}</p>`;
      grid.append(card);
    });
    body.append(p, grid);
  } else if (id === 'systems') {
    eyebrow.textContent = data.ui.systemsEyebrow;
    title.innerHTML = data.ui.systemsTitle;
    const p = document.createElement('p');
    p.className = 'd-lead';
    p.innerHTML = data.ui.systemsLead;
    const grid = document.createElement('div');
    grid.className = 'showcase-grid';
    data.systems.forEach((s) => {
      const st = SHOWCASE_THEMES[s.id] || SHOWCASE_THEMES.pckg;
      const isLive = !!(s.liveUrl || store.liveSystems[s.id] || LIVE_SYSTEM_URLS[s.id]);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'sc-card';
      card.innerHTML = `
        <div class="sc-thumb" style="background:${st.bg}">
          <div class="sc-win">
            <div class="sc-win-bar"><i></i><i></i><i></i><span>${s.code} · ${s.title}</span></div>
            <div class="sc-win-body">
              <div class="sc-kpis">${st.kpis.map(([v, l]) => `<div class="sc-kpi"><b>${v}</b><small>${l}</small></div>`).join('')}</div>
              <div class="sc-rows">${st.rows.map(([a, b]) => `<div class="sc-row"><span>${a}</span><span class="sc-pill">${b}</span></div>`).join('')}</div>
            </div>
          </div>
        </div>
        <div class="sc-foot">
          <span>${s.code} · ${s.title}</span>
          <span class="sc-cat"><i style="background:${st.dot}"></i>${isLive ? LABELS[lang].liveTag : LABELS[lang].toolTag}</span>
        </div>`;
      card.addEventListener('click', () => openSystemModal(s));
      grid.append(card);
    });
    body.append(p, grid);
  } else if (id === 'packaging') {
    eyebrow.textContent = data.ui.craftEyebrow;
    title.innerHTML = data.ui.craftTitle;
    const p = document.createElement('p');
    p.className = 'd-lead';
    p.innerHTML = data.ui.craftLead;
    const skGrid = document.createElement('div');
    skGrid.className = 'd-grid-2';
    data.skillGroups.forEach((g) => {
      const c = document.createElement('div');
      c.className = 'd-card';
      c.innerHTML = `<p class="panel-eyebrow">${g.title}</p><ul class="d-chips">${g.items.map((x) => `<li>${x}</li>`).join('')}</ul>`;
      skGrid.append(c);
    });
    const caseWrap = document.createElement('div');
    caseWrap.style.display = 'grid';
    caseWrap.style.gap = '10px';
    data.cases.forEach((cs) => {
      const c = document.createElement('div');
      c.className = 'd-card';
      c.innerHTML = `<p class="panel-eyebrow">${cs.tag} · ${cs.metric}</p><p class="d-label">${cs.title}</p><p class="d-note">${cs.result}</p>`;
      caseWrap.append(c);
    });
    body.append(p, skGrid, caseWrap);
  } else if (id === 'journey') {
    eyebrow.textContent = data.ui.journeyEyebrow;
    title.innerHTML = data.ui.journeyTitle;
    const ol = document.createElement('ol');
    ol.className = 'd-tl';
    data.timeline.forEach((t) => {
      const li = document.createElement('li');
      li.innerHTML = `<small>${t.when}</small><h4>${t.title}</h4><p>${t.text}</p>`;
      ol.append(li);
    });
    const certs = document.createElement('div');
    certs.className = 'd-card';
    certs.innerHTML = `<p class="panel-eyebrow">${data.ui.certsTitle}</p><ul class="d-chips">${data.certs.map((c) => `<li>${c}</li>`).join('')}</ul>`;
    const cvBtn = document.createElement('a');
    cvBtn.className = 'd-btn';
    cvBtn.href = 'CV.pdf';
    cvBtn.download = '';
    cvBtn.textContent = data.ui.downloadCv;
    body.append(ol, certs, cvBtn);
  } else if (id === 'contact') {
    eyebrow.textContent = data.ui.contactEyebrow;
    title.innerHTML = data.ui.contactTitle;
    const p = document.createElement('p');
    p.className = 'd-lead';
    p.textContent = data.ui.contactLead;
    const list = document.createElement('div');
    list.style.display = 'grid';
    list.style.gap = '9px';
    LINKS.forEach((l) => {
      const raw = (profile[l.key] || '').trim();
      if (!raw) return;
      const a = document.createElement('a');
      a.className = 'd-contact';
      a.href = l.href(raw);
      a.target = l.key === 'email' ? '_self' : '_blank';
      a.rel = 'noopener noreferrer';
      a.innerHTML = `<span>${l.label}</span><b>${l.key === 'whatsapp' ? '+' + raw.replace(/\D/g, '') : l.text(raw)}</b>`;
      list.append(a);
    });
    body.append(p, list);
  }

  panel.hidden = false;
}

function closeSection() {
  activeSection = null;
  $('#desk-panel').hidden = true;
  $('#desk-welcome').classList.remove('is-hidden');
  document.querySelectorAll('.leg-btn').forEach((b) => b.classList.remove('is-active'));
  deskScene.focus('home');
}

/* ---------- Modal Live System ---------- */
const sysModal = $('#sys-modal');
$('#sys-modal-close').addEventListener('click', () => sysModal.close());
sysModal.addEventListener('click', (e) => { if (e.target === sysModal) sysModal.close(); });

async function openSystemModal(s) {
  const ui = curData().ui;
  const body = $('#sys-modal-body');
  body.innerHTML = `
    <p class="panel-eyebrow">${ui.modalEyebrow} · ${s.code}</p>
    <h2 id="sys-modal-title" style="font-family:var(--serif);font-size:2rem;font-weight:400;margin:4px 0 8px">${s.title}</h2>
    <p class="d-lead" style="margin-bottom:14px"><strong>${ui.modalPurposeLabel}</strong> ${s.purpose}</p>
    <div id="sys-app"></div>`;

  const host = $('#sys-app', body);
  const { DEMO } = await import('../demo-screens.js');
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
  host.append(appEl);
  fsBtn.addEventListener('click', () => appEl.classList.toggle('is-full'));
  show(0);

  // Sambungkan live SnapDeploy + loading screen persentase
  const liveUrl = (s.liveUrl || store.liveSystems[s.id] || LIVE_SYSTEM_URLS[s.id] || '').trim();
  if (liveUrl) {
    const bar = appEl.querySelector('.app-bar');
    const mock = appEl.querySelector('.app-body');
    const badge = bar.querySelector('.app-badge');
    const sw = h('button', { type: 'button', class: 'app-mode', text: lang === 'en' ? 'Show mockup' : 'Lihat preview tiruan' });
    bar.insertBefore(sw, fsBtn);

    const pctEl = h('b', { text: '15%' });
    const fillEl = h('i', { class: 'sys-load-fill' });
    fillEl.style.width = '15%';
    const loader = h('div', { class: 'sys-loader' }, h('div', { class: 'sys-loader-card' }, h('div', { class: 'sys-load-head' }, h('span', { text: `Menyiapkan ${s.code}...` }), pctEl), h('div', { class: 'sys-load-track' }, fillEl)));
    const iframe = h('iframe', { title: s.title });
    const frame = h('div', { class: 'app-live' }, loader, iframe);
    mock.after(frame);

    let live = true;
    const apply = () => {
      mock.hidden = live;
      frame.hidden = !live;
      badge.textContent = live ? ui.liveBadge : ui.previewBadge;
      sw.textContent = live ? (lang === 'en' ? 'Show mockup' : 'Lihat preview tiruan') : (lang === 'en' ? 'Show live app' : 'Lihat sistem asli');
    };
    sw.addEventListener('click', () => { live = !live; apply(); });
    apply();

    let pct = 15;
    let done = false;
    const tmr = setInterval(() => {
      if (done) return;
      pct = Math.min(92, pct + 5);
      pctEl.textContent = `${pct}%`;
      fillEl.style.width = `${pct}%`;
    }, 380);
    const finish = () => {
      if (done) return;
      done = true;
      clearInterval(tmr);
      pctEl.textContent = '100%';
      fillEl.style.width = '100%';
      setTimeout(() => loader.classList.add('is-done'), 200);
      setTimeout(() => loader.remove(), 550);
    };
    iframe.addEventListener('load', finish);
    try {
      const hr = await fetch(`${new URL(liveUrl).origin}/health`);
      if (!hr.ok) throw new Error('offline');
      iframe.src = liveUrl;
      setTimeout(finish, 8000);
    } catch {
      done = true;
      clearInterval(tmr);
      loader.remove();
      live = false;
      apply();
    }
  }
  sysModal.showModal();
}

/* ---------- Boot 3D Cozy Desk ---------- */
const tipEl = $('#hover-tip');
const deskScene = createDeskScene({
  canvas: $('#desk-gl'),
  config: store.profile,
  onSelect: (id) => openSection(id),
  onHover: (id, x, y) => {
    if (!id) {
      tipEl.hidden = true;
      return;
    }
    tipEl.textContent = LABELS[lang][id] || id;
    tipEl.style.left = `${x}px`;
    tipEl.style.top = `${y}px`;
    tipEl.hidden = false;
  },
});

// Hilangkan loader halus
$('#loader-fill').style.width = '100%';
setTimeout(() => $('#desk-loader').classList.add('is-done'), 350);

// Sync bahasa & tombol navigasi
function applyLabels() {
  $('#desk-name').textContent = store.profile.name || 'Heru Ajeri Ramadhani';
  $('#welcome-title').innerHTML = LABELS[lang].welcome;
  $('#lang-btn').textContent = lang === 'id' ? 'EN' : 'ID';
  document.querySelectorAll('[data-leg]').forEach((el) => {
    el.textContent = LABELS[lang][el.dataset.leg] || el.textContent;
  });
  if (activeSection) openSection(activeSection);
}
applyLabels();

document.querySelectorAll('.leg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.go;
    if (activeSection === id) closeSection();
    else {
      deskScene.focus(id);
      openSection(id);
    }
  });
});

$('#panel-close').addEventListener('click', closeSection);
$('#desk-home-btn').addEventListener('click', closeSection);

// Shortcut keyboard [1]..[5] dan Esc
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  const map = { '1': 'about', '2': 'systems', '3': 'packaging', '4': 'journey', '5': 'contact' };
  if (map[e.key]) {
    deskScene.focus(map[e.key]);
    openSection(map[e.key]);
  } else if (e.key === 'Escape' && !sysModal.open && activeSection) {
    closeSection();
  }
});

// Mood Bright / Lo-Fi Sunset
$('#mood-btn').addEventListener('click', () => {
  mood = mood === 'bright' ? 'sunset' : 'bright';
  document.body.dataset.mood = mood;
  $('#mood-btn').textContent = mood === 'bright' ? '☀ Bright' : '☾ Sunset';
  deskScene.setMood(mood);
});

// Bahasa ID / EN
$('#lang-btn').addEventListener('click', () => {
  lang = lang === 'id' ? 'en' : 'id';
  applyLabels();
});

// Lo-Fi Ambient Music
const audio = createLofiAudio();
$('#music-btn').addEventListener('click', () => {
  const on = audio.toggle();
  $('#music-btn').setAttribute('aria-pressed', String(on));
});

// Sync data remote dari Supabase (supaya editan /admin langsung tampil di Cozy 3D!)
fetchRemoteStore().then((remote) => {
  if (remote) {
    store = remote;
    applyLabels();
  }
});
