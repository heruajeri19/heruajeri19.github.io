/* =====================================================================
   desk-stage.js - Photorealistic 2.5D Studio Desk Engine (Opsi A)
   Pixel-aligned Bright / Sunset / Night studio renders + smooth 3D mouse
   parallax + GSAP camera fly-to zoom + live monitor OS + live LED clock
   + spinning optical disc + rising coffee steam + ambient particles.
   ===================================================================== */
import gsap from 'gsap';

const CAMERA_ZOOM = {
  home:      { scale: 1.04, x: 0,    y: 0    },
  about:     { scale: 1.48, x: 26,   y: 12   },
  systems:   { scale: 1.42, x: 2,    y: -6   },
  packaging: { scale: 1.56, x: -20,  y: -18  },
  journey:   { scale: 1.54, x: 24,   y: -26  },
  contact:   { scale: 1.58, x: -28,  y: -22  },
};

const HOTSPOTS = [
  { id: 'about',     tag: 'ABOUT',     left: 10.6, top: 18.0, width: 20.6, height: 36.0 },
  { id: 'systems',   tag: 'SYSTEMS',   left: 27.6, top: 39.6, width: 36.8, height: 47.0 },
  { id: 'packaging', tag: 'PACKAGING', left: 64.6, top: 71.5, width: 13.0, height: 13.5 },
  { id: 'journey',   tag: 'JOURNEY',   left: 6.2,  top: 83.2, width: 23.0, height: 12.6 },
  { id: 'contact',   tag: 'CONTACT',   left: 76.8, top: 70.2, width: 18.4, height: 23.2 },
];

export function createDeskStage({ container, config, onSelect, onHover, onReady }) {
  container.innerHTML = `
    <div class="studio-camera" id="studio-camera">
      <div class="studio-canvas">
        <!-- 3 Pixel-Aligned Photorealistic Renders -->
        <img class="studio-img is-visible" data-mood-img="bright" src="desk-bg/desk-bright.jpg" alt="Cozy Bright Studio Desk" decoding="async" />
        <img class="studio-img" data-mood-img="sunset" src="desk-bg/desk-sunset.jpg" alt="Cozy Sunset Studio Desk" decoding="async" />
        <img class="studio-img" data-mood-img="night" src="desk-bg/desk-night.jpg" alt="Cozy Night Studio Desk" decoding="async" />

        <!-- Live Ambient Particle Canvas (dust motes in Bright/Sunset, fireflies + twinkling stars in Night) -->
        <canvas class="studio-particles" aria-hidden="true"></canvas>

        <!-- Live LED Clock Sign above Pegboard -->
        <div class="studio-led-sign" aria-hidden="true">
          <div class="led-line">BASED IN INDONESIA</div>
          <div class="led-line">LOCAL TIME <span class="led-clock">--:--</span></div>
        </div>

        <!-- Live Animated Monitor OS Screen -->
        <div class="studio-monitor-screen" aria-hidden="true">
          <canvas class="mon-canvas" width="640" height="360"></canvas>
          <div class="mon-glare"></div>
        </div>

        <!-- Live Optical CD/Disc Player Indicator & Spinning Disc -->
        <div class="studio-disc-bay" id="studio-disc-bay" aria-hidden="true">
          <div class="bay-disc"></div>
          <div class="bay-screen">
            <i class="bay-led"></i>
            <span class="bay-txt">READY · 7 APPS</span>
          </div>
        </div>

        <!-- Live Smartphone Screen Glow -->
        <div class="studio-phone-screen" aria-hidden="true">
          <div class="ph-head">Let's Talk</div>
          <div class="ph-bars"><i></i><i></i><i></i></div>
        </div>

        <!-- Live Rising Coffee Steam Wisps -->
        <div class="studio-steam" aria-hidden="true">
          <span></span><span></span><span></span>
        </div>

        <!-- 5 Interactive Glowing Hotspots -->
        <div class="studio-hotspots">
          ${HOTSPOTS.map((hs) => `
            <button type="button" class="studio-hs" data-hs="${hs.id}" style="left:${hs.left}%;top:${hs.top}%;width:${hs.width}%;height:${hs.height}%" aria-label="${hs.tag}">
              <span class="hs-pill"><i class="hs-dot"></i>${hs.tag}</span>
            </button>`).join('')}
        </div>
      </div>
    </div>`;

  const cameraEl = container.querySelector('#studio-camera');
  const imgs = [...container.querySelectorAll('.studio-img')];
  const brightImg = container.querySelector('[data-mood-img="bright"]');
  const clockEl = container.querySelector('.led-clock');
  const monCanvas = container.querySelector('.mon-canvas');
  const monCtx = monCanvas.getContext('2d');
  const pCanvas = container.querySelector('.studio-particles');
  const pCtx = pCanvas.getContext('2d');
  const discBay = container.querySelector('#studio-disc-bay');
  const bayTxt = container.querySelector('.bay-txt');

  // Notify loader when primary Bright render finishes loading
  if (brightImg.complete) onReady?.();
  else {
    brightImg.addEventListener('load', () => onReady?.(), { once: true });
    brightImg.addEventListener('error', () => onReady?.(), { once: true });
  }

  /* ---------- Live Indonesia Local Time Clock ---------- */
  function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const sep = now.getSeconds() % 2 === 0 ? ':' : ' ';
    clockEl.textContent = `${hh}${sep}${mm}`;
  }
  updateClock();
  const clockTmr = setInterval(updateClock, 1000);

  /* ---------- Live Animated Monitor OS Canvas ---------- */
  const SYS_ITEMS = [
    ['PRISM', 'BOM Crosscheck', '#38bdf8'],
    ['MPS', 'Spec Approval', '#fb7185'],
    ['BCPRC', 'KPI Readiness', '#60a5fa'],
    ['GMATE', 'Item Checker', '#fbbf24'],
    ['NPRMS', 'NPD Schedule', '#818cf8'],
    ['P-ONE', 'Activity Hub', '#2dd4bf'],
    ['PCKG', 'Unified Portal', '#94a3b8'],
  ];

  function drawMonitor(t) {
    const g = monCtx;
    const W = monCanvas.width;
    const H = monCanvas.height;
    g.fillStyle = '#0f141e';
    g.fillRect(0, 0, W, H);

    // Top bar
    g.fillStyle = '#182030';
    g.fillRect(0, 0, W, 30);
    ['#ef4444', '#f59e0b', '#22c55e'].forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(16 + i * 14, 15, 4, 0, Math.PI * 2);
      g.fill();
    });
    g.fillStyle = 'rgba(226,232,240,0.72)';
    g.font = '600 11px monospace';
    g.fillText('C:\\SYSTEMS  ·  LIVE PACKAGING R&D SUITE', 70, 19);

    // Left sidebar
    g.fillStyle = '#131a27';
    g.fillRect(0, 30, 168, H - 30);
    const activeIdx = Math.floor(t * 0.45) % SYS_ITEMS.length;
    SYS_ITEMS.forEach(([code, sub, col], i) => {
      const y = 44 + i * 43;
      if (i === activeIdx) {
        g.fillStyle = 'rgba(56, 189, 248, 0.16)';
        g.fillRect(10, y - 6, 148, 34);
        g.fillStyle = col;
        g.fillRect(10, y - 6, 3, 34);
      }
      g.fillStyle = i === activeIdx ? '#ffffff' : 'rgba(203,213,225,0.72)';
      g.font = '700 12px "Plus Jakarta Sans", sans-serif';
      g.fillText(code, 22, y + 8);
      g.fillStyle = 'rgba(148,163,184,0.68)';
      g.font = '500 9.5px "Plus Jakarta Sans", sans-serif';
      g.fillText(sub, 22, y + 21);
    });

    // Right main live panel
    const [curCode, curSub, curCol] = SYS_ITEMS[activeIdx];
    g.fillStyle = '#ffffff';
    g.font = '700 20px "Plus Jakarta Sans", sans-serif';
    g.fillText(`${curCode} · ${curSub}`, 192, 70);
    g.fillStyle = '#94a3b8';
    g.font = '500 11px "Plus Jakarta Sans", sans-serif';
    g.fillText('Click monitor to open Explorer & insert optical disc', 192, 90);

    // 3 KPI cards
    const kpis = [['128', 'MODELS'], ['100%', 'ACCURACY'], ['ONLINE', 'STATUS']];
    kpis.forEach(([v, l], i) => {
      const kx = 192 + i * 142;
      g.fillStyle = '#182132';
      g.fillRect(kx, 108, 130, 52);
      g.fillStyle = i === 2 ? '#34d399' : curCol;
      g.font = '700 17px monospace';
      g.fillText(v, kx + 12, 133);
      g.fillStyle = '#64748b';
      g.font = '600 9px monospace';
      g.fillText(l, kx + 12, 149);
    });

    // Animated KPI bars
    const bars = [0.55, 0.82, 0.64, 0.94, 0.78, 0.88, 0.71, 0.91];
    bars.forEach((b, i) => {
      const wave = Math.sin(t * 2.1 + i * 0.75) * 0.08;
      const bh = Math.max(18, (b + wave) * 145);
      g.fillStyle = i % 2 === 0 ? curCol : '#34d399';
      g.fillRect(196 + i * 52, 332 - bh, 32, bh);
    });
  }

  /* ---------- Ambient Window Particles (Sunlight Dust vs Night Fireflies) ---------- */
  let currentMood = 'bright';
  const particles = Array.from({ length: 34 }, () => ({
    x: 0.48 + Math.random() * 0.44,
    y: 0.12 + Math.random() * 0.56,
    r: 1.2 + Math.random() * 2.4,
    ph: Math.random() * Math.PI * 2,
    sp: 0.35 + Math.random() * 0.65,
  }));

  function resizeParticles() {
    const rect = pCanvas.getBoundingClientRect();
    pCanvas.width = Math.max(1, Math.round(rect.width));
    pCanvas.height = Math.max(1, Math.round(rect.height));
  }
  resizeParticles();
  addEventListener('resize', resizeParticles);

  function drawParticles(t) {
    const W = pCanvas.width;
    const H = pCanvas.height;
    pCtx.clearRect(0, 0, W, H);
    const isNight = currentMood === 'night';
    for (const p of particles) {
      const px = (p.x + Math.sin(t * 0.32 * p.sp + p.ph) * 0.018) * W;
      const py = (p.y + Math.cos(t * 0.42 * p.sp + p.ph) * 0.022) * H;
      const alpha = (0.35 + 0.65 * Math.abs(Math.sin(t * p.sp + p.ph))) * (isNight ? 0.85 : 0.42);
      pCtx.beginPath();
      pCtx.arc(px, py, isNight ? p.r * 1.15 : p.r, 0, Math.PI * 2);
      pCtx.fillStyle = isNight ? `rgba(255, 228, 128, ${alpha})` : `rgba(255, 248, 220, ${alpha})`;
      pCtx.fill();
    }
  }

  /* ---------- Smooth 3D Mouse Parallax + GSAP Camera Fly-To Zoom ---------- */
  const cam = { scale: CAMERA_ZOOM.home.scale, x: 0, y: 0 };
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  let focusedId = 'home';

  addEventListener('pointermove', (e) => {
    ptr.tx = (e.clientX / innerWidth - 0.5) * 2;
    ptr.ty = (e.clientY / innerHeight - 0.5) * 2;
  });

  function focus(id = 'home') {
    focusedId = id;
    const z = CAMERA_ZOOM[id] || CAMERA_ZOOM.home;
    const isMobile = innerWidth <= 760;
    gsap.to(cam, {
      scale: isMobile && id !== 'home' ? Math.min(1.26, z.scale) : z.scale,
      x: isMobile ? z.x * 0.45 : z.x,
      y: isMobile ? z.y * 0.45 : z.y,
      duration: 0.95,
      ease: 'power3.inOut',
      overwrite: true,
    });
  }

  function setMood(mood = 'bright') {
    currentMood = mood;
    imgs.forEach((im) => im.classList.toggle('is-visible', im.dataset.moodImg === mood));
  }

  function triggerDiscInsert(inserted = true) {
    discBay.classList.toggle('is-spinning', inserted);
    bayTxt.textContent = inserted ? 'READING DISC...' : 'READY · 7 APPS';
  }

  /* ---------- Hotspot Hover & Click Wiring ---------- */
  container.querySelectorAll('.studio-hs').forEach((btn) => {
    const id = btn.dataset.hs;
    btn.addEventListener('pointerenter', (e) => onHover?.(id, e.clientX, e.clientY, true));
    btn.addEventListener('pointermove', (e) => onHover?.(id, e.clientX, e.clientY, false));
    btn.addEventListener('pointerleave', () => onHover?.(null, 0, 0, true));
    btn.addEventListener('click', () => {
      focus(id);
      onSelect?.(id);
    });
  });

  /* ---------- Render Ticker ---------- */
  let t = 0;
  let lastMon = 0;
  gsap.ticker.add((_, dtMs) => {
    const dt = Math.min(dtMs / 1000, 0.05);
    t += dt;
    ptr.x += (ptr.tx - ptr.x) * 0.065;
    ptr.y += (ptr.ty - ptr.y) * 0.065;

    const pAmt = focusedId === 'home' ? 1.55 : 0.45;
    const rotY = -ptr.x * (focusedId === 'home' ? 1.8 : 0.5);
    const rotX = ptr.y * (focusedId === 'home' ? 1.2 : 0.35);
    const tx = cam.x - ptr.x * pAmt;
    const ty = cam.y - ptr.y * pAmt * 0.7;

    cameraEl.style.transform = `perspective(1400px) rotateX(${rotX.toFixed(3)}deg) rotateY(${rotY.toFixed(3)}deg) translate3d(${tx.toFixed(3)}%, ${ty.toFixed(3)}%, 0) scale(${cam.scale.toFixed(4)})`;

    drawParticles(t);
    if (t - lastMon > 0.12) {
      lastMon = t;
      drawMonitor(t);
    }
  });

  return {
    focus,
    setMood,
    triggerDiscInsert,
    destroy: () => clearInterval(clockTmr),
  };
}
