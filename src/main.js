/* =====================================================================
   main.js — titik masuk: menyambungkan data, pengaturan, 3 tema, scroll halus, animasi, dan 3D.
   ===================================================================== */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

import { renderStats, renderSkills, renderSystems, renderTimeline, renderContact, renderCases, glossify } from './ui.js';
import { initMedia, renderMedia, loadMedia } from './media.js';
import { initSettings } from './settings.js';
import { resolveTheme, applyTheme, THEME_ORDER, THEME_LABELS } from './theme.js';
import { initPhonePreview } from './phone.js';

gsap.registerPlugin(ScrollTrigger);

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isNarrow = () => innerWidth <= 820;
const $ = (s) => document.querySelector(s);

/* Deteksi mode lokal/dev vs publik: sembunyikan Preview HP & ⚙ di domain publik (kecuali ?edit=1) */
const isLocalHost = /^(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
const allowDevTools = isLocalHost || /[?&]edit=1/.test(location.search);
document.body.classList.toggle('is-public', !allowDevTools);

/* Karakter gerak tiap tema */
const MOTION = {
  editorial: { lerp: 0.08, y: 28, dur: 0.95, ease: 'power3.out', stagger: 0.08 },
  studio: { lerp: 0.1, y: 20, dur: 0.75, ease: 'power2.out', stagger: 0.06 },
  blueprint: { lerp: 0.11, y: 30, dur: 0.8, ease: 'power3.out', stagger: 0.07 },
};
let motion = MOTION.editorial;

/* ---------- 1. Smooth scroll (Lenis) disambung ke ScrollTrigger ---------- */
let lenis = null;
if (!reduceMotion) {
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
    if (lenis) lenis.scrollTo(target, { duration: 1.4 });
    else target.scrollIntoView();
  });
});

/* ---------- 2. Render konten dari data ---------- */
renderStats();
renderSkills();
renderCases();
renderTimeline();
renderSystems({ onModalOpen: lockScroll, onModalClose: unlockScroll });
document.querySelectorAll('[data-panel]').forEach((p) => glossify(p));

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

/* ---------- 3. Pengaturan + 3 tema + foto ---------- */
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

  const themeLabel = THEME_LABELS[currentTheme.theme] || 'Editorial';
  $('#theme-btn').textContent = `Tema: ${themeLabel}`;
  $('#theme-btn').title = 'Klik untuk berganti antara Editorial, Studio, dan Blueprint';
  $('#mode-btn').textContent = currentTheme.mode === 'dark' ? '☾' : '☀';
  $('#mode-btn').title = currentTheme.mode === 'dark' ? 'Beralih ke mode terang' : 'Beralih ke mode gelap';

  renderContact(cfg, settings.open);
  scene?.setConfig(cfg);
  scene?.setTheme(currentTheme);
}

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

  if (!reduceMotion) {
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
        gsap.to(o, { v: target, duration: motion.dur * 1.5, ease: 'power2.out', onUpdate: () => (n.textContent = Math.round(o.v)) }),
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
  if (!lenis) window.scrollTo({ top: 0 });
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
    scene.bindScroll(panels);
    scene.playIntro();
    ScrollTrigger.refresh();

    explodeBtn?.addEventListener('click', () => {
      const on = scene.toggleInspect();
      explodeBtn.classList.toggle('is-active', on);
      explodeBtn.setAttribute('aria-pressed', String(on));
      explodeBtn.textContent = on ? 'Tutup 3D' : 'Uraikan 3D';
    });
    resetBtn?.addEventListener('click', () => scene.resetRotation());
  } catch (err) {
    console.warn('WebGL tidak tersedia, memakai tampilan cadangan.', err);
    document.documentElement.classList.add('no-webgl');
  }
})();
