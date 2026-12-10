/* disc-player.js - Shared Optical Disc-Insert Player + Real Live Scaled System Preview + SFX */
import { LIVE_SYSTEM_URLS } from './site.config.js';

export const SHOWCASE_THEMES = {
  prism: {
    bg: 'linear-gradient(135deg,#174a3e,#3d927f)',
    accent: '#2f5d50',
    folder: '#38bdf8',
    bars: [64, 88, 52, 95, 76],
    kpis: [['128', 'Models'], ['100%', 'Accuracy'], ['4', 'Categories']],
    rows: [['55DEMO-A104', 'OK'], ['65DEMO-B209', 'CHECK'], ['43DEMO-C312', 'OK']],
    platform: 'Web App · Node + PGlite',
    focus: 'BOM Compose & Crosscheck',
  },
  mps: {
    bg: 'linear-gradient(135deg,#7c2d38,#cf5e5e)',
    accent: '#c2410c',
    folder: '#fb7185',
    bars: [78, 60, 92, 84, 70],
    kpis: [['35', 'P/N List'], ['2-Tier', 'Approval'], ['Auto', 'Remind']],
    rows: [['SPEC-2026-041', 'APPROVED'], ['SPEC-2026-042', 'REVIEW'], ['SPEC-2026-043', 'LOCKED']],
    platform: 'Web App · Workflow Engine',
    focus: 'Multi-Stage Spec Approval',
  },
  bcprc: {
    bg: 'linear-gradient(135deg,#1e3a8a,#3b82f6)',
    accent: '#2563eb',
    folder: '#60a5fa',
    bars: [94, 86, 100, 91, 97],
    kpis: [['94%', 'Checked'], ['6', 'Sub Teams'], ['Live', 'KPI TV']],
    rows: [['Hardware Team', '98%'], ['Packaging Team', '100%'], ['Software Team', '91%']],
    platform: 'Web App · KPI Dashboard',
    focus: 'Cross-Team Readiness Tracker',
  },
  gmate: {
    bg: 'linear-gradient(135deg,#854d0e,#d97706)',
    accent: '#d97706',
    folder: '#fbbf24',
    bars: [58, 90, 82, 96, 68],
    kpis: [['Dry-Run', 'Safe Mode'], ['Auto', 'Sync'], ['0', 'Missing']],
    rows: [['DEMO-PN-1048', 'VERIFIED'], ['DEMO-PN-2093', 'SYNCED'], ['DEMO-PN-3310', 'READY']],
    platform: 'Internal Tool · Automation',
    focus: 'Part Number Verification',
  },
  nprms: {
    bg: 'linear-gradient(135deg,#3730a3,#6366f1)',
    accent: '#4f46e5',
    folder: '#818cf8',
    bars: [70, 85, 64, 92, 88],
    kpis: [['Daily', 'Auto-Sync'], ['3', 'Sources'], ['Audit', 'Ready']],
    rows: [['55DEMO-A104', 'W42'], ['65DEMO-B209', 'W44'], ['75DEMO-S501', 'W46']],
    platform: 'Internal Tool · Master Sync',
    focus: 'NPD Schedule Consolidation',
  },
  pone: {
    bg: 'linear-gradient(135deg,#0f766e,#14b8a6)',
    accent: '#0d9488',
    folder: '#2dd4bf',
    bars: [82, 74, 94, 66, 90],
    kpis: [['Excel', 'Export'], ['PPTX', 'Report'], ['ID/EN', 'i18n']],
    rows: [['EPS Cost Down', 'DONE'], ['Energy Label V2', 'ACTIVE'], ['NPD 2026', 'TRACK']],
    platform: 'Web App · Team Workspace',
    focus: 'Packaging Activity Hub',
  },
  pckg: {
    bg: 'linear-gradient(135deg,#1f2937,#4b5563)',
    accent: '#334155',
    folder: '#94a3b8',
    bars: [90, 96, 84, 92, 98],
    kpis: [['7', 'Apps'], ['Tabs', 'Expand'], ['SSO', 'Roles']],
    rows: [['VERIBO · BOM', 'ONLINE'], ['SPECFLOW · Approval', 'ONLINE'], ['CHECKPULSE · KPI', 'ONLINE']],
    platform: 'Web Portal · Unified Hub',
    focus: '7-System Launcher & SSO',
  },
};

let stylesInjected = false;
export function ensureDiscStyles() {
  if (stylesInjected || document.getElementById('disc-player-styles')) {
    stylesInjected = true;
    return;
  }
  stylesInjected = true;
  const style = document.createElement('style');
  style.id = 'disc-player-styles';
  style.textContent = `
/* ---------- Living 16:9 Motion Preview (Video-like CSS loop) ---------- */
.lp-wrap {
  position: relative;
  aspect-ratio: 16 / 10;
  border-radius: 13px;
  overflow: hidden;
  padding: 10px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, 0.14);
}
.lp-wrap::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(115deg, transparent 35%, rgba(255, 255, 255, 0.16) 50%, transparent 65%);
  transform: translateX(-120%);
  animation: lpSheen 5.6s ease-in-out infinite;
  pointer-events: none;
}
@keyframes lpSheen {
  0%, 62% { transform: translateX(-120%); }
  100% { transform: translateX(130%); }
}
.lp-win {
  position: relative;
  z-index: 2;
  width: 100%;
  height: 100%;
  border-radius: 9px;
  overflow: hidden;
  background: #ffffff;
  color: #1b1f17;
  box-shadow: 0 12px 26px rgba(0, 0, 0, 0.28);
  display: flex;
  flex-direction: column;
}
.lp-bar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 5px 8px;
  background: #171a15;
  color: #fff;
  font: 600 8.5px var(--mono, ui-monospace, monospace);
}
.lp-bar i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.4);
  display: inline-block;
}
.lp-bar i:nth-child(1) { background: #ef6b62; }
.lp-bar i:nth-child(2) { background: #f2be4f; }
.lp-bar i:nth-child(3) { background: #62c554; }
.lp-bar span { margin-left: 4px; opacity: 0.92; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lp-live {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 7.5px;
  letter-spacing: 0.05em;
  color: #86efac;
}
.lp-live::before {
  content: "";
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #4ade80;
  animation: lpBlink 1.5s ease-in-out infinite;
}
@keyframes lpBlink { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
.lp-body {
  flex: 1;
  padding: 7px 8px;
  display: grid;
  gap: 5px;
  align-content: start;
  background: #faf8f4;
}
.lp-top {
  display: grid;
  grid-template-columns: 1.55fr 1fr;
  gap: 5px;
  align-items: stretch;
}
.lp-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; }
.lp-kpi {
  background: #fff;
  border: 1px solid rgba(0, 0, 0, 0.07);
  border-radius: 5px;
  padding: 3px 4px;
}
.lp-kpi b { display: block; font-size: 10px; line-height: 1.1; color: var(--lp-accent, #2f5d50); }
.lp-kpi small { font-size: 6.5px; color: #666; text-transform: uppercase; letter-spacing: 0.03em; }
.lp-chart {
  background: #fff;
  border: 1px solid rgba(0, 0, 0, 0.07);
  border-radius: 5px;
  padding: 4px 5px 3px;
  display: flex;
  align-items: flex-end;
  gap: 3px;
  min-height: 28px;
}
.lp-chart span {
  flex: 1;
  border-radius: 2px 2px 0 0;
  background: var(--lp-accent, #2f5d50);
  opacity: 0.85;
  transform-origin: bottom;
  animation: lpBarWave 3.2s ease-in-out infinite;
}
.lp-chart span:nth-child(2) { animation-delay: 0.28s; }
.lp-chart span:nth-child(3) { animation-delay: 0.56s; }
.lp-chart span:nth-child(4) { animation-delay: 0.84s; }
.lp-chart span:nth-child(5) { animation-delay: 1.12s; }
@keyframes lpBarWave {
  0%, 100% { transform: scaleY(0.84); opacity: 0.72; }
  50% { transform: scaleY(1.04); opacity: 1; }
}
.lp-rows { display: grid; gap: 3px; position: relative; }
.lp-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #fff;
  border: 1px solid rgba(0, 0, 0, 0.07);
  border-radius: 4px;
  padding: 2.5px 6px;
  font: 600 7.5px var(--mono, ui-monospace, monospace);
  color: #2f332b;
  animation: lpRowPulse 4.5s ease-in-out infinite;
}
.lp-row:nth-child(2) { animation-delay: 1.5s; }
.lp-row:nth-child(3) { animation-delay: 3s; }
@keyframes lpRowPulse {
  0%, 24%, 100% { border-color: rgba(0, 0, 0, 0.07); background: #fff; }
  12% { border-color: var(--lp-accent, #2f5d50); background: #f1f7f4; }
}
.lp-pill {
  padding: 1px 5px;
  border-radius: 999px;
  font-size: 6.5px;
  color: #fff;
  background: var(--lp-accent, #2f5d50);
}
/* Real Live Scaled App Preview Frame inside 16:9 Card */
.lp-wrap--real {
  padding: 0;
  background: #0f141e;
}
.lp-real-frame {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: 12px;
  background: #111827;
}
.lp-real-frame iframe {
  position: absolute;
  top: 0;
  left: 0;
  width: 360%;
  height: 360%;
  border: 0;
  transform: scale(0.2778);
  transform-origin: top left;
  pointer-events: none;
  background: #ffffff;
}
.lp-real-badge {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 4;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(15, 20, 30, 0.82);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #86efac;
  font: 700 9px var(--mono, ui-monospace, monospace);
  letter-spacing: 0.08em;
  pointer-events: none;
}
.lp-real-badge::before {
  content: "";
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #4ade80;
  animation: lpBlink 1.5s ease-in-out infinite;
}

/* Peeking optical disc badge on hover */
.lp-disc-peek {
  position: absolute;
  right: -24px;
  bottom: 10px;
  z-index: 3;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background:
    radial-gradient(circle at center, #1b1f17 0 8px, rgba(255,255,255,0.65) 8.5px 11px, transparent 11.5px),
    conic-gradient(from 40deg, #e7e5e4, #99f6e4, #fde68a, #c7d2fe, #e7e5e4, #a7f3d0, #e7e5e4);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.34);
  border: 1.5px solid rgba(255, 255, 255, 0.8);
  opacity: 0;
  transform: translateX(18px) rotate(-40deg);
  transition: transform 0.38s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s;
  pointer-events: none;
}
.sc-card:hover .lp-disc-peek,
.card:hover .lp-disc-peek,
.finder-preview:hover .lp-disc-peek {
  opacity: 1;
  transform: translateX(-16px) rotate(120deg);
}

/* ---------- Optical Disc-Insert Player Overlay ---------- */
.disc-overlay {
  position: absolute;
  inset: 0;
  z-index: 15;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: radial-gradient(circle at 50% 30%, color-mix(in srgb, var(--bg, #f4eee4) 94%, var(--accent, #2f5d50) 6%), var(--bg, #f4eee4));
  transition: opacity 0.38s ease, transform 0.38s ease;
}
.disc-overlay.is-done {
  opacity: 0;
  transform: scale(1.02);
  pointer-events: none;
}
.disc-stage {
  width: min(360px, 100%);
  display: grid;
  justify-items: center;
  gap: 14px;
  text-align: center;
}
.disc-slot-wrap {
  position: relative;
  width: 248px;
  height: 156px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
}
.disc-platter-mask {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 112px;
  overflow: hidden;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  pointer-events: none;
}
.disc-platter {
  width: 116px;
  height: 116px;
  border-radius: 50%;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    radial-gradient(circle at center, #181a17 0 14px, rgba(255,255,255,0.75) 14.5px 19px, transparent 19.5px),
    conic-gradient(from 0deg, #f3f0ea, #99f6e4, #fde68a, #bfdbfe, #f5d0fe, #f3f0ea, #a7f3d0, #f3f0ea);
  border: 2px solid rgba(255, 255, 255, 0.85);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.25);
  animation: discSlideIn 1.05s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.disc-platter::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: conic-gradient(from 90deg, rgba(255,255,255,0.45), transparent 28%, rgba(255,255,255,0.3) 50%, transparent 78%, rgba(255,255,255,0.45));
  animation: discSpin 1.1s linear infinite;
}
.disc-label {
  position: relative;
  z-index: 2;
  margin-top: -54px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(20, 24, 20, 0.86);
  color: #fff;
  font: 700 8.5px var(--mono, ui-monospace, monospace);
  letter-spacing: 0.08em;
}
@keyframes discSlideIn {
  0% { transform: translateY(-22px) scale(0.96); opacity: 0; }
  22% { transform: translateY(4px) scale(1); opacity: 1; }
  52% { transform: translateY(8px) scale(1); opacity: 1; }
  100% { transform: translateY(96px) scale(0.95); opacity: 0.96; }
}
@keyframes discSpin {
  to { transform: rotate(360deg); }
}
.disc-drive {
  position: relative;
  z-index: 4;
  width: 244px;
  height: 54px;
  border-radius: 13px;
  background: linear-gradient(180deg, #e7e3da 0%, #cfc9be 55%, #b9b2a5 100%);
  border: 1px solid rgba(27, 31, 23, 0.22);
  box-shadow: 0 14px 28px -10px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.85);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 18px;
}
.disc-slot {
  width: 172px;
  height: 6px;
  border-radius: 999px;
  background: #141713;
  box-shadow: inset 0 2px 3px rgba(0, 0, 0, 0.85), 0 1px 0 rgba(255, 255, 255, 0.65);
}
.disc-drive-foot {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font: 600 9px var(--mono, ui-monospace, monospace);
  color: #46433c;
  letter-spacing: 0.08em;
}
.disc-led {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #f59e0b;
  box-shadow: 0 0 8px #f59e0b;
  animation: discLedPulse 0.7s ease-in-out infinite;
  transition: background 0.25s, box-shadow 0.25s;
}
.disc-overlay.is-ready .disc-led {
  background: #10b981;
  box-shadow: 0 0 10px #10b981;
  animation: none;
}
@keyframes discLedPulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}
.disc-meta {
  width: 100%;
  display: grid;
  gap: 7px;
}
.disc-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink, #1b1f17);
}
.disc-head b {
  font-family: var(--mono, ui-monospace, monospace);
  color: var(--accent, #2f5d50);
}
.disc-track {
  height: 6px;
  border-radius: 999px;
  background: var(--chip-bg, rgba(27, 31, 23, 0.09));
  overflow: hidden;
}
.disc-fill {
  display: block;
  height: 100%;
  width: 12%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--kraft, #945d1c), var(--accent, #2f5d50));
  transition: width 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}
.disc-step {
  font-family: var(--mono, ui-monospace, monospace);
  font-size: 11px;
  color: var(--muted, #52574d);
}
@media (prefers-reduced-motion: reduce) {
  .lp-wrap::after, .lp-chart span, .lp-row, .disc-platter::after { animation: none; }
}
`;
  document.head.append(style);
}

/* ---------- Lightweight standalone disc-insert SFX (when lofi-audio isn't loaded, e.g. Lite mode) ---------- */
export function playStandaloneDiscSfx() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.3);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.032, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);

    const latch = ctx.createOscillator();
    const lg = ctx.createGain();
    latch.type = 'sine';
    latch.frequency.setValueAtTime(700, now + 0.32);
    latch.frequency.exponentialRampToValueAtTime(500, now + 0.38);
    lg.gain.setValueAtTime(0.0001, now + 0.32);
    lg.gain.linearRampToValueAtTime(0.036, now + 0.33);
    lg.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    latch.connect(lg);
    lg.connect(ctx.destination);
    latch.start(now + 0.32);
    latch.stop(now + 0.42);
    setTimeout(() => ctx.close().catch(() => {}), 600);
  } catch {}
}

/* ---------- Render Real Live Scaled Preview HTML (actual app UI, not mockup!) ---------- */
export function buildLivePreviewHTML(s, compact = false) {
  ensureDiscStyles();
  const st = SHOWCASE_THEMES[s.id] || SHOWCASE_THEMES.pckg;
  const liveUrl = (s.liveUrl || LIVE_SYSTEM_URLS[s.id] || '').trim();
  if (liveUrl) {
    return `
      <div class="lp-wrap lp-wrap--real" style="--lp-accent:${st.accent}">
        <div class="lp-real-frame">
          <iframe src="${liveUrl}" title="${s.code} live preview" loading="lazy" tabindex="-1" aria-hidden="true"></iframe>
          <span class="lp-real-badge">LIVE</span>
        </div>
        <span class="lp-disc-peek" aria-hidden="true"></span>
      </div>`;
  }
  const rows = compact ? st.rows.slice(0, 2) : st.rows;
  return `
    <div class="lp-wrap" style="background:${st.bg};--lp-accent:${st.accent}">
      <div class="lp-win">
        <div class="lp-bar">
          <i></i><i></i><i></i>
          <span>${s.code} · ${s.title}</span>
          <em class="lp-live">LIVE</em>
        </div>
        <div class="lp-body">
          <div class="lp-top">
            <div class="lp-kpis">${st.kpis.map(([v, l]) => `<div class="lp-kpi"><b>${v}</b><small>${l}</small></div>`).join('')}</div>
            <div class="lp-chart">${st.bars.map((v) => `<span style="height:${v}%"></span>`).join('')}</div>
          </div>
          <div class="lp-rows">${rows.map(([a, b]) => `<div class="lp-row"><span>${a}</span><span class="lp-pill">${b}</span></div>`).join('')}</div>
        </div>
      </div>
      <span class="lp-disc-peek" aria-hidden="true"></span>
    </div>`;
}

/* ---------- Create Optical Disc-Insert Loader Overlay ---------- */
export function createDiscLoader({ code, title, lang = 'id', playSfx = null }) {
  ensureDiscStyles();
  if (typeof playSfx === 'function') playSfx();
  else playStandaloneDiscSfx();

  const mountedAt = performance.now();
  const el = document.createElement('div');
  el.className = 'disc-overlay';
  el.innerHTML = `
    <div class="disc-stage">
      <div class="disc-slot-wrap">
        <div class="disc-platter-mask">
          <div class="disc-platter">
            <span class="disc-label">${code}</span>
          </div>
        </div>
        <div class="disc-drive">
          <div class="disc-slot"></div>
          <div class="disc-drive-foot">
            <span>OPTICAL DRIVE · ${code}</span>
            <i class="disc-led"></i>
          </div>
        </div>
      </div>
      <div class="disc-meta">
        <div class="disc-head">
          <span>${lang === 'en' ? `Loading ${code} Disc` : `Memasukkan Disk ${code}`}</span>
          <b class="disc-pct">14%</b>
        </div>
        <div class="disc-track"><i class="disc-fill"></i></div>
        <p class="disc-step">${lang === 'en' ? `Inserting ${title} disc into drive...` : `Memasukkan disk ${title} ke player...`}</p>
      </div>
    </div>`;

  const pctEl = el.querySelector('.disc-pct');
  const fillEl = el.querySelector('.disc-fill');
  const stepEl = el.querySelector('.disc-step');

  let pct = 14;
  let done = false;

  const setPct = (v, msg) => {
    pct = Math.max(pct, Math.min(100, v));
    pctEl.textContent = `${Math.round(pct)}%`;
    fillEl.style.width = `${pct}%`;
    if (msg) stepEl.textContent = msg;
  };

  const ticker = setInterval(() => {
    if (done) return;
    const step = pct < 50 ? 6 : pct < 80 ? 2.8 : 0.8;
    const next = Math.min(93, pct + step);
    const msg =
      next < 45
        ? (lang === 'en' ? `Spinning up ${code} optical drive...` : `Memutar disk ${code} di player...`)
        : next < 78
          ? (lang === 'en' ? 'Mounting TO-BE system data...' : 'Memuat data sistem TO-BE...')
          : (lang === 'en' ? 'Rendering live interface...' : 'Menyiapkan tampilan layar...');
    setPct(next, msg);
  }, 380);

  const finish = () => {
    if (done) return;
    done = true;
    clearInterval(ticker);
    // Pastikan animasi disk masuk (min 900ms) sempat terlihat mulus
    const wait = Math.max(0, 920 - (performance.now() - mountedAt));
    setTimeout(() => {
      el.classList.add('is-ready');
      setPct(100, lang === 'en' ? 'Disc mounted. Ready!' : 'Disk terbaca. Siap digunakan!');
      setTimeout(() => el.classList.add('is-done'), 280);
      setTimeout(() => el.remove(), 680);
    }, wait);
  };

  const abort = () => {
    done = true;
    clearInterval(ticker);
    el.remove();
  };

  return { el, setPct, finish, abort };
}
