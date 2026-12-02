/* =====================================================================
   main.js — titik masuk: bilingual (ID/EN), 3 tema, smooth scroll desktop,
   native touch scroll mobile, dan objek 3D interaktif.
   ===================================================================== */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

import { getContent } from './content.js';
import { renderStats, renderSkills, renderSystems, renderTimeline, renderContact, renderCases, glossify } from './ui.js';
import { initMedia, renderMedia, loadMedia } from './media.js';
import { initSettings } from './settings.js';
import { resolveTheme, applyTheme, THEME_ORDER, THEME_LABELS } from './theme.js';
import { initPhonePreview } from './phone.js';

gsap.registerPlugin(ScrollTrigger);

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isCoarsePointer = matchMedia('(pointer: coarse)').matches;
const isNarrow = () => innerWidth <= 820;
const $ = (s) => document.querySelector(s);

/* Deteksi mode lokal/dev vs publik */
const isLocalHost = /^(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
const allowDevTools = isLocalHost || /[?&]edit=1/.test(location.search);
document.body.classList.toggle('is-public', !allowDevTools);

const MOTION = {
  editorial: { lerp: 0.08, y: 24, dur: 0.85, ease: 'power3.out', stagger: 0.07 },
  studio: { lerp: 0.1, y: 18, dur: 0.7, ease: 'power2.out', stagger: 0.05 },
  blueprint: { lerp: 0.11, y: 24, dur: 0.75, ease: 'power3.out', stagger: 0.06 },
};
let motion = MOTION.editorial;

/* ---------- 1. Smooth scroll (desktop saja; HP memakai native momentum scroll agar super halus) ---------- */
let lenis = null;
if (!reduceMotion && !isCoarsePointer) {
  lenis = new Lenis({ lerp: motion.lerp, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
}
gsap.ticker.add((time) => lenis?.raf(time * 1000));
gsap.ticker.lagSmoothing(0);

const lockScroll = () => lenis?.stop();
const unlockScroll = () => lenis?.start();

document.querySelectorAll('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const target = document.querySelector(a.getAttribute('href'));
    if (!target) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(target, { duration: 1.25 });
    else target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  });
});

/* ---------- 2. Bahasa (ID / EN) + render seluruh konten ---------- */
let currentLang = 'id';
let isInspecting = false;
let hasMountedContent = false;

function renderLanguage(lang, cfg) {
  currentLang = lang === 'en' ? 'en' : 'id';
  document.documentElement.lang = currentLang;
  const { ui, callouts } = getContent(currentLang);

  // Navbar links
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const [, key] = el.dataset.i18n.split('.');
    if (ui.nav[key]) el.textContent = ui.nav[key];
  });

  // Static headings & copy
  $('#hero-eyebrow').textContent = ui.heroEyebrow;
  $('#hero-title').innerHTML = ui.heroTitle;
  $('#hero-lead').innerHTML = ui.heroLead(cfg.name, cfg.role, cfg.company);
  $('#hero-hint').textContent = ui.heroHint;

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

  // Kontrol 3D & tombol bahasa
  $('#scene-hint').textContent = ui.sceneHint;
  $('#scene-explode').textContent = isInspecting ? ui.sceneClose : ui.sceneExplode;
  $('#scene-reset').textContent = ui.sceneReset;
  $('#lang-btn').textContent = currentLang === 'id' ? 'EN' : 'ID';
  $('#lang-btn').title = currentLang === 'id' ? 'Switch to English' : 'Ganti ke Bahasa Indonesia';

  // Render bagian dinamis
  renderStats(currentLang, hasMountedContent);
  renderSkills(currentLang);
  renderCases(currentLang);
  renderTimeline(currentLang);
  renderSystems({ onModalOpen: lockScroll, onModalClose: unlockScroll }, currentLang);
  renderContact(cfg, settings.open, currentLang);

  // Pasang glosarium pada panel konten
  document.querySelectorAll('[data-panel]').forEach((p) => glossify(p, currentLang));
  scene?.setCalloutLabels(callouts);

  if (hasMountedContent) {
    gsap.set('.reveal', { opacity: 1, y: 0 });
    ScrollTrigger.refresh();
  }
  hasMountedContent = true;
}

/* Foto profil statis (opsional): public/Profil.jpg atau public/profile.jpg */
let staticProfile = '';
(async () => {
  for (const name of ['Profil.jpg', 'profile.jpg']) {
    try {
      const r = await fetch(name, { method: 'HEAD' });
      if (r.ok && /image/i.test(r.headers.get('content-type') || '')) {
        staticProfile = name;
        renderMedia(media.get(), staticProfile);
        break;
      }
    } catch {}
  }
})();

/* Tombol unduh CV muncul otomatis jika file public/CV.pdf atau public/cv.pdf ada */
(async () => {
  const link = $('#cv-link');
  if (!link) return;
  for (const name of ['CV.pdf', 'cv.pdf']) {
    try {
      const r = await fetch(name, { method: 'HEAD' });
      if (r.ok && /pdf/i.test(r.headers.get('content-type') || '')) {
        link.href = name;
        link.hidden = false;
        break;
      }
    } catch {}
  }
})();

/* ---------- 3. Pengaturan + 3 tema + bahasa + foto ---------- */
const media = initMedia({ onChange: (m) => renderMedia(m, staticProfile) });
renderMedia(loadMedia());
let scene = null;
let currentTheme = null;
const settings = initSettings({
  onChange: apply,
  onOpen: lockScroll,
  onClose: unlockScroll,
  getAccent: () => currentTheme?.accent,
});

function apply(cfg) {
  document.querySelectorAll('[data-bind]').forEach((n) => (n.textContent = cfg[n.dataset.bind] ?? ''));
  document.title = `${cfg.name} · ${cfg.role}`;

  currentTheme = resolveTheme(cfg);
  applyTheme(currentTheme);
  motion = MOTION[currentTheme.theme] || MOTION.editorial;
  if (lenis) lenis.options.lerp = motion.lerp;

  renderLanguage(cfg.lang || 'id', cfg);

  const themeLabel = THEME_LABELS[currentTheme.theme] || 'Editorial';
  const prefix = getContent(currentLang).ui.themePrefix;
  $('#theme-btn').textContent = isNarrow() ? themeLabel : `${prefix}: ${themeLabel}`;
  $('#theme-btn').title = 'Editorial / Studio / Blueprint';
  $('#mode-btn').textContent = currentTheme.mode === 'dark' ? '☾' : '☀';
  $('#mode-btn').title = currentTheme.mode === 'dark' ? 'Light mode' : 'Dark mode';

  scene?.setConfig(cfg);
  scene?.setTheme(currentTheme);
}

$('#lang-btn').addEventListener('click', () => {
  settings.update({ lang: currentLang === 'id' ? 'en' : 'id' });
});
$('#theme-btn').addEventListener('click', () => {
  const cur = currentTheme?.theme || 'editorial';
  const next = THEME_ORDER[(THEME_ORDER.indexOf(cur) + 1) % THEME_ORDER.length];
  settings.update({ theme: next });
});
$('#mode-btn').addEventListener('click', () => settings.update({ mode: currentTheme.mode === 'dark' ? 'light' : 'dark' }));
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => settings.get().mode === 'auto' && apply(settings.get()));

apply(settings.get());

addEventListener('storage', (e) => e.key === 'portfolio.settings.v1' && settings.reload());

initPhonePreview({
  onOpen: () => {
    lockScroll();
    scene?.setPaused(true);
  },
  onClose: () => {
    unlockScroll();
    scene?.setPaused(false);
  },
});

/* ---------- 4. Animasi halaman ---------- */
function setupPageAnimations() {
  const panels = gsap.utils.toArray('[data-panel]');
  const counter = $('#count');

  panels.forEach((panel, i) => {
    ScrollTrigger.create({
      trigger: panel,
      start: 'top 50%',
      end: 'bottom 50%',
      onToggle: (self) => {
        if (self.isActive && counter) counter.textContent = String(i + 1).padStart(2, '0');
      },
    });
  });

  if (!reduceMotion && !isCoarsePointer) {
    const items = gsap.utils.toArray('.reveal');
    gsap.set(items, { opacity: 0, y: motion.y });
    ScrollTrigger.batch(items, {
      start: 'top 90%',
      onEnter: (b) => gsap.to(b, { opacity: 1, y: 0, duration: motion.dur, ease: motion.ease, stagger: motion.stagger, overwrite: true }),
      onLeaveBack: (b) => gsap.to(b, { opacity: 0, y: motion.y, duration: motion.dur * 0.5, overwrite: true }),
    });
  }

  document.querySelectorAll('[data-count]').forEach((n) => {
    const target = Number(n.dataset.count);
    if (reduceMotion) {
      n.textContent = target;
      return;
    }
    const o = { v: 0 };
    ScrollTrigger.create({
      trigger: n,
      start: 'top 88%',
      once: true,
      onEnter: () =>
        gsap.to(o, { v: target, duration: motion.dur * 1.4, ease: 'power2.out', onUpdate: () => (n.textContent = Math.round(o.v)) }),
    });
  });

  gsap.to('#bar', {
    scaleX: 1,
    ease: 'none',
    scrollTrigger: { trigger: '#story', start: 'top top', end: 'bottom bottom', scrub: true },
  });

  return panels;
}
const panels = setupPageAnimations();

$('#to-top')?.addEventListener('click', () => {
  if (!lenis) window.scrollTo({ top: 0, behavior: 'smooth' });
});

/* ---------- 5. Adegan 3D + kontrol putar bebas & inspeksi ---------- */
const explodeBtn = $('#scene-explode');
const resetBtn = $('#scene-reset');

(async () => {
  try {
    const [THREE, { createScene }] = await Promise.all([import('three'), import('./scene.js')]);
    const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true, powerPreference: 'high-performance' });
    scene = createScene({
      renderer,
      config: settings.get(),
      theme: currentTheme,
      reduceMotion,
      isNarrow,
      onDragStart: lockScroll,
      onDragEnd: unlockScroll,
      onUserRotate: (rotated) => {
        if (resetBtn) resetBtn.hidden = !rotated;
      },
    });
    scene.setCalloutLabels(getContent(currentLang).callouts);
    scene.bindScroll(panels);
    scene.playIntro();
    ScrollTrigger.refresh();

    explodeBtn?.addEventListener('click', () => {
      isInspecting = scene.toggleInspect();
      document.body.classList.toggle('is-inspecting-3d', isInspecting);
      const ui = getContent(currentLang).ui;
      explodeBtn.classList.toggle('is-active', isInspecting);
      explodeBtn.setAttribute('aria-pressed', String(isInspecting));
      explodeBtn.textContent = isInspecting ? ui.sceneClose : ui.sceneExplode;
    });
    resetBtn?.addEventListener('click', () => scene.resetRotation());
  } catch (err) {
    console.warn('WebGL tidak tersedia, memakai tampilan cadangan.', err);
    document.documentElement.classList.add('no-webgl');
  }
})();
