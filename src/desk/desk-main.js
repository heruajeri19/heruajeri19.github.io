/* desk-main.js - Controller Cozy Bright & Lo-Fi 3D Desk + Finder C:\SYSTEMS + Disc Player + SFX */
import { createDeskScene } from './desk-scene.js';
import { createLofiAudio } from './lofi-audio.js';
import { SHOWCASE_THEMES, buildLivePreviewHTML, createDiscLoader } from '../disc-player.js';
import { loadLocalStore, fetchRemoteStore } from '../cms.js';
import { LINKS, LIVE_SYSTEM_URLS } from '../site.config.js';
import { h } from '../demo.js';

const $ = (s, r = document) => r.querySelector(s);

let store = loadLocalStore();
let lang = (JSON.parse(localStorage.getItem('portfolio.settings.v1') || '{}').lang === 'en') ? 'en' : 'id';
let mood = 'bright';
let activeSection = null;
let systemsView = 'finder'; // 'finder' | 'grid'
let selectedSystemId = 'prism';

// Static live demos di /demos/ tidak butuh auto-wake server eksternal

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
    openDisc: 'Masukkan Disk & Buka',
    infoTitle: 'Informasi Sistem',
    roleLabel: 'Peran',
    roleVal: 'Packaging Eng · Full-Stack',
    platformLabel: 'Platform',
    statusLabel: 'Status',
    focusLabel: 'Fokus',
    previewFile: 'Preview.live · Motion Demo',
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
    openDisc: 'Insert Disc & Launch',
    infoTitle: 'Information',
    roleLabel: 'Role',
    roleVal: 'Packaging Eng · Full-Stack',
    platformLabel: 'Platform',
    statusLabel: 'Status',
    focusLabel: 'Focus',
    previewFile: 'Preview.live · Motion Demo',
  },
};

function curData() {
  return store.content[lang] || store.content.id;
}

// Lo-Fi Ambient Music + Tactile SFX
const audio = createLofiAudio();

/* ---------- Render Finder C:\SYSTEMS + 16:9 Showcase ---------- */
function renderSystemsBody(body, data) {
  const t = LABELS[lang];
  const systems = data.systems || [];
  if (!systems.some((x) => x.id === selectedSystemId) && systems[0]) {
    selectedSystemId = systems[0].id;
  }

  // Window chrome bar ala macOS Finder (C:\SYSTEMS + toggle Columns / Grid)
  const finder = document.createElement('div');
  finder.className = 'finder-win';

  const topbar = document.createElement('div');
  topbar.className = 'finder-bar';
  topbar.innerHTML = `
    <div class="finder-left">
      <span class="finder-dots"><i></i><i></i><i></i></span>
      <span class="finder-path">C:\\SYSTEMS</span>
    </div>
    <div class="finder-views" role="tablist" aria-label="View mode">
      <button type="button" class="fv-btn ${systemsView === 'finder' ? 'is-on' : ''}" data-view="finder" title="Column Explorer">◫</button>
      <button type="button" class="fv-btn ${systemsView === 'grid' ? 'is-on' : ''}" data-view="grid" title="16:9 Showcase Grid">⊞</button>
    </div>`;
  topbar.querySelectorAll('.fv-btn').forEach((btn) => {
    btn.addEventListener('mouseenter', () => audio.playHover());
    btn.addEventListener('click', () => {
      audio.playClick();
      systemsView = btn.dataset.view;
      renderSystemsBody(body, data);
    });
  });

  const stage = document.createElement('div');
  stage.className = 'finder-stage';

  if (systemsView === 'finder') {
    const activeSys = systems.find((x) => x.id === selectedSystemId) || systems[0];
    const st = SHOWCASE_THEMES[activeSys.id] || SHOWCASE_THEMES.pckg;
    const isLive = !!(activeSys.liveUrl || store.liveSystems[activeSys.id] || LIVE_SYSTEM_URLS[activeSys.id]);

    const cols = document.createElement('div');
    cols.className = 'finder-cols';

    // Kolom 1: Daftar Folder Sistem
    const listCol = document.createElement('div');
    listCol.className = 'finder-list';
    systems.forEach((s) => {
      const th = SHOWCASE_THEMES[s.id] || SHOWCASE_THEMES.pckg;
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `finder-item ${s.id === activeSys.id ? 'is-active' : ''}`;
      row.innerHTML = `
        <span class="f-folder" style="--fc:${th.folder}" aria-hidden="true"></span>
        <span class="f-name">${s.code} <small>${s.title}</small></span>
        <span class="f-chev">›</span>`;
      row.addEventListener('mouseenter', () => audio.playHover());
      row.addEventListener('click', () => {
        audio.playClick();
        selectedSystemId = s.id;
        renderSystemsBody(body, data);
      });
      listCol.append(row);
    });

    // Kolom 2: Detail & Metadata
    const infoCol = document.createElement('div');
    infoCol.className = 'finder-info';
    infoCol.innerHTML = `
      <h3 class="fi-title">${activeSys.code} · ${activeSys.title}</h3>
      <p class="fi-sub">${isLive ? t.liveTag : t.toolTag} · ${(activeSys.stack || []).slice(0, 2).join(' · ')}</p>
      <p class="fi-benefit">${activeSys.benefit}</p>
      <p class="fi-purpose">${activeSys.purpose}</p>
      <h4 class="fi-h">${t.infoTitle}</h4>
      <dl class="fi-meta">
        <div><dt>${t.roleLabel}</dt><dd>${t.roleVal}</dd></div>
        <div><dt>${t.platformLabel}</dt><dd>${st.platform}</dd></div>
        <div><dt>${t.statusLabel}</dt><dd>${isLive ? t.liveTag : t.toolTag}</dd></div>
        <div><dt>${t.focusLabel}</dt><dd>${st.focus}</dd></div>
      </dl>`;

    // Kolom 3: Animated Live Preview + Tombol Insert Disc
    const prevCol = document.createElement('div');
    prevCol.className = 'finder-preview';
    prevCol.innerHTML = `
      ${buildLivePreviewHTML(activeSys, false)}
      <p class="fp-file">${t.previewFile}</p>
      <button type="button" class="fp-open">
        <span class="fp-disc-ico" aria-hidden="true">◉</span>
        <span>${t.openDisc}</span>
      </button>`;
    const openBtn = prevCol.querySelector('.fp-open');
    openBtn.addEventListener('mouseenter', () => audio.playHover());
    openBtn.addEventListener('click', () => {
      audio.playClick();
      openSystemModal(activeSys);
    });
    prevCol.querySelector('.lp-wrap')?.addEventListener('click', () => {
      audio.playClick();
      openSystemModal(activeSys);
    });

    cols.append(listCol, infoCol, prevCol);
    stage.append(cols);
  } else {
    // Mode 16:9 Showcase Grid dengan animasi hidup
    const grid = document.createElement('div');
    grid.className = 'showcase-grid';
    systems.forEach((s) => {
      const st = SHOWCASE_THEMES[s.id] || SHOWCASE_THEMES.pckg;
      const isLive = !!(s.liveUrl || store.liveSystems[s.id] || LIVE_SYSTEM_URLS[s.id]);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'sc-card';
      card.innerHTML = `
        ${buildLivePreviewHTML(s, false)}
        <div class="sc-foot">
          <span>${s.code} · ${s.title}</span>
          <span class="sc-cat"><i style="background:${st.accent}"></i>${isLive ? t.liveTag : t.toolTag}</span>
        </div>`;
      card.addEventListener('mouseenter', () => audio.playHover());
      card.addEventListener('click', () => {
        audio.playClick();
        openSystemModal(s);
      });
      grid.append(card);
    });
    stage.append(grid);
  }

  finder.append(topbar, stage);
  body.replaceChildren(finder);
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

  panel.classList.toggle('desk-panel--wide', id === 'systems');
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
    renderSystemsBody(body, data);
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
      a.addEventListener('mouseenter', () => audio.playHover());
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

/* ---------- Modal Live System + Optical Disc-Insert Player ---------- */
const sysModal = $('#sys-modal');
$('#sys-modal-close').addEventListener('click', () => {
  audio.playClick();
  sysModal.close();
});
sysModal.addEventListener('close', () => deskScene.triggerDiscInsert?.(false));
sysModal.addEventListener('click', (e) => { if (e.target === sysModal) sysModal.close(); });

async function openSystemModal(s) {
  deskScene.triggerDiscInsert?.(true);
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
  screens.forEach((sc, i) => tabs.append(h('button', { type: 'button', role: 'tab', class: 'app-tab', onclick: () => { audio.playClick(); show(i); }, text: sc.title })));

  const fsBtn = h('button', { type: 'button', class: 'app-fs', text: '⛶' });
  const appEl = h(
    'div',
    { class: 'app' },
    h('div', { class: 'app-bar' }, h('span', { class: 'app-dots' }, h('i'), h('i'), h('i')), h('b', { text: s.code }), h('span', { class: 'app-badge', text: ui.previewBadge }), fsBtn),
    h('div', { class: 'app-body' }, tabs, h('div', { class: 'app-main' }, caption, view)),
  );
  host.append(appEl);
  fsBtn.addEventListener('click', () => {
    audio.playClick();
    appEl.classList.toggle('is-full');
  });
  show(0);

  const liveUrl = (s.liveUrl || store.liveSystems[s.id] || LIVE_SYSTEM_URLS[s.id] || '').trim();
  const disc = createDiscLoader({
    code: s.code,
    title: s.title,
    lang,
    playSfx: () => audio.playDiscInsert(),
  });

  if (liveUrl) {
    const bar = appEl.querySelector('.app-bar');
    const mock = appEl.querySelector('.app-body');
    const badge = bar.querySelector('.app-badge');
    const sw = h('button', { type: 'button', class: 'app-mode', text: lang === 'en' ? 'Show mockup' : 'Lihat preview tiruan' });
    bar.insertBefore(sw, fsBtn);

    const iframe = h('iframe', { title: s.title });
    const rotFs = h('button', { type: 'button', class: 'rotate-btn rotate-btn--primary', text: lang === 'en' ? 'Full Screen ⛶' : 'Layar Penuh ⛶' });
    rotFs.addEventListener('click', () => fsBtn.click());
    const rotTab = h('a', { class: 'rotate-btn', href: liveUrl, target: '_blank', rel: 'noopener', text: lang === 'en' ? 'Open New Tab ↗' : 'Buka Tab Baru ↗' });
    const rotBanner = h(
      'div',
      { class: 'rotate-hint' },
      h('span', { class: 'rotate-ico', 'aria-hidden': 'true', text: '📱' }),
      h(
        'div',
        { class: 'rotate-txt' },
        h('b', { text: lang === 'en' ? 'Rotate phone to Landscape' : 'Putar HP menyamping (Landscape)' }),
        h('span', { text: lang === 'en' ? 'Desktop dashboard looks much wider in landscape.' : 'Tampilan sistem desktop jauh lebih lega saat layar menyamping.' }),
      ),
      h('div', { class: 'rotate-acts' }, rotFs, rotTab),
    );
    const frame = h('div', { class: 'app-live' }, disc.el, iframe);
    mock.after(rotBanner, frame);

    let live = true;
    const apply = () => {
      mock.hidden = live;
      rotBanner.hidden = !live;
      frame.hidden = !live;
      badge.textContent = live ? ui.liveBadge : ui.previewBadge;
      sw.textContent = live ? (lang === 'en' ? 'Show mockup' : 'Lihat preview tiruan') : (lang === 'en' ? 'Show live app' : 'Lihat sistem asli');
    };
    sw.addEventListener('click', () => { audio.playClick(); live = !live; apply(); });
    apply();

    iframe.addEventListener('load', () => disc.finish());
    sysModal.showModal();
    if (!/^https?:\/\//i.test(liveUrl)) {
      disc.setPct(82, lang === 'en' ? 'Opening live system...' : 'Membuka sistem live...');
      iframe.src = liveUrl;
      setTimeout(() => disc.finish(), 5000);
    } else {
      try {
        const hr = await fetch(`${new URL(liveUrl).origin}/health`);
        if (!hr.ok) throw new Error('offline');
        disc.setPct(82, lang === 'en' ? 'Opening application...' : 'Membuka aplikasi...');
        iframe.src = liveUrl;
        setTimeout(() => disc.finish(), 8500);
      } catch {
        disc.abort();
        live = false;
        apply();
      }
    }
  } else {
    // Sistem non-live (GMATE / NPRMS): tetap tampilkan animasi disk masuk sebelum layar mockup
    const mock = appEl.querySelector('.app-body');
    mock.style.position = 'relative';
    mock.append(disc.el);
    sysModal.showModal();
    disc.finish();
  }
}

/* ---------- Boot Full 3D Cozy Desk (desk-scene.js + 8 Sculta .glb) ---------- */
const tipEl = $('#hover-tip');
const deskScene = createDeskScene({
  canvas: $('#desk-gl'),
  config: store.profile,
  onSelect: (id) => {
    audio.playClick();
    openSection(id);
  },
  onHover: (id, x, y, changed) => {
    if (changed && id) audio.playHover();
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

$('#loader-fill').style.width = '100%';
setTimeout(() => $('#desk-loader').classList.add('is-done'), 350);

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
  btn.addEventListener('mouseenter', () => audio.playHover());
  btn.addEventListener('click', () => {
    audio.playClick();
    const id = btn.dataset.go;
    if (activeSection === id) closeSection();
    else {
      deskScene.focus(id);
      openSection(id);
    }
  });
});

document.querySelectorAll('.desk-chip, .desk-brand').forEach((el) => {
  el.addEventListener('mouseenter', () => audio.playHover());
});

$('#panel-close').addEventListener('click', () => { audio.playClick(); closeSection(); });
$('#desk-home-btn').addEventListener('click', () => { audio.playClick(); closeSection(); });

addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  const map = { '1': 'about', '2': 'systems', '3': 'packaging', '4': 'journey', '5': 'contact' };
  if (map[e.key]) {
    audio.playClick();
    deskScene.focus(map[e.key]);
    openSection(map[e.key]);
  } else if (e.key === 'Escape' && !sysModal.open && activeSection) {
    closeSection();
  }
});

const MOOD_LIST = [
  { id: 'bright', label: '☀ Bright' },
  { id: 'sunset', label: '🌇 Sunset' },
  { id: 'night', label: '🌙 Night' },
];
let moodIdx = 0;

$('#mood-btn').addEventListener('click', () => {
  audio.playClick();
  moodIdx = (moodIdx + 1) % MOOD_LIST.length;
  const cur = MOOD_LIST[moodIdx];
  mood = cur.id;
  document.body.dataset.mood = mood;
  $('#mood-btn').textContent = cur.label;
  deskScene.setMood(mood);
});

$('#lang-btn').addEventListener('click', () => {
  audio.playClick();
  lang = lang === 'id' ? 'en' : 'id';
  applyLabels();
});

$('#music-btn').addEventListener('click', () => {
  const on = audio.toggle();
  $('#music-btn').setAttribute('aria-pressed', String(on));
});

fetchRemoteStore().then((remote) => {
  if (remote) {
    store = remote;
    applyLabels();
  }
});
