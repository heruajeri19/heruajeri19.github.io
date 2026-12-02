/* textures.js — tekstur realistis untuk kardus (kraft + flute + bump), EPS, manual, dan label */
import * as THREE from 'three';

const INK = '#26180b';
const INK_SOFT = 'rgba(38, 24, 11, 0.58)';
const FONT = '"Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
const MONO = '"JetBrains Mono", "Cascadia Mono", Consolas, monospace';

function rng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function makeTex(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ---------- Kardus (kraft) dengan serat alami & garis flute halus ---------- */
function drawKraft(g, w, h, seed = 7, baseHex = '#c89b66') {
  const r = rng(seed);
  g.fillStyle = baseHex;
  g.fillRect(0, 0, w, h);

  // variasi warna kertas halus (mottling)
  for (let i = 0; i < 40; i++) {
    const x = r() * w;
    const y = r() * h;
    const rad = 40 + r() * 110;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, r() > 0.5 ? 'rgba(130, 82, 34, 0.055)' : 'rgba(250, 224, 182, 0.06)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // serat pendek kraft
  const count = Math.min(4800, Math.floor(w * h * 0.0055));
  for (let i = 0; i < count; i++) {
    g.fillStyle = r() > 0.45 ? `rgba(74,44,16,${0.04 + r() * 0.08})` : `rgba(248,224,180,${0.04 + r() * 0.07})`;
    const fx = r() * w;
    const fy = r() * h;
    g.fillRect(fx, fy, 1 + r() * 4.5, 0.8 + r() * 1.4);
  }

  // garis flute bergelombang samar (khas karton bergelombang B/C-flute)
  for (let y = 0; y < h; y += 8) {
    g.fillStyle = 'rgba(65, 36, 10, 0.048)';
    g.fillRect(0, y, w, 2.5);
    g.fillStyle = 'rgba(255, 236, 200, 0.032)';
    g.fillRect(0, y + 3, w, 1.5);
  }
}

export function kraftTexture() {
  const c = canvas(512, 512);
  drawKraft(c.getContext('2d'), 512, 512, 7, '#c89b66');
  return makeTex(c, true);
}

/* Sisi dalam kardus (sedikit lebih gelap & hangat) */
export function kraftInnerTexture() {
  const c = canvas(512, 512);
  drawKraft(c.getContext('2d'), 512, 512, 19, '#b18452');
  return makeTex(c, true);
}

/* Tepi potongan karton bergelombang (flute edge) */
export function fluteEdgeTexture() {
  const c = canvas(256, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#9a6e3e';
  g.fillRect(0, 0, 256, 64);
  // lapisan liner atas & bawah
  g.fillStyle = '#c49660';
  g.fillRect(0, 0, 256, 10);
  g.fillRect(0, 54, 256, 10);
  // gelombang flute di tengah
  g.strokeStyle = '#d4a974';
  g.lineWidth = 4;
  g.beginPath();
  for (let x = 0; x <= 256; x += 2) {
    const y = 32 + Math.sin((x / 256) * Math.PI * 16) * 18;
    if (x === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  return makeTex(c, true);
}

/* Bump map kardus (memberi rasa tekstur kertas saat terkena cahaya) */
export function kraftBumpTexture() {
  const c = canvas(512, 512);
  const g = c.getContext('2d');
  const r = rng(42);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 8) {
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(0, y, 512, 3);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(0, y + 4, 512, 3);
  }
  for (let i = 0; i < 3200; i++) {
    const v = r() > 0.5 ? 210 : 50;
    g.fillStyle = `rgba(${v},${v},${v},0.16)`;
    g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ---------- EPS (styrofoam): butiran molded + bump ---------- */
export function epsTexture() {
  const c = canvas(512, 512);
  const g = c.getContext('2d');
  const r = rng(21);
  g.fillStyle = '#f5f4f0';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2200; i++) {
    const x = r() * 512;
    const y = r() * 512;
    const rad = 2.6 + r() * 4.2;
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.45)' : 'rgba(218,216,210,0.28)';
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = `rgba(90,94,105,${0.06 + r() * 0.08})`;
    g.lineWidth = 0.9;
    g.stroke();
  }
  return makeTex(c, true);
}

export function epsBumpTexture() {
  const c = canvas(512, 512);
  const g = c.getContext('2d');
  const r = rng(21);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2200; i++) {
    const x = r() * 512;
    const y = r() * 512;
    const rad = 2.6 + r() * 4.2;
    const grad = g.createRadialGradient(x - rad * 0.25, y - rad * 0.25, 0.4, x, y, rad);
    grad.addColorStop(0, 'rgba(255,255,255,0.45)');
    grad.addColorStop(0.75, 'rgba(130,130,130,0.2)');
    grad.addColorStop(1, 'rgba(30,30,30,0.5)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ---------- Piktogram penanganan standar ISO 780 ---------- */
function frame(g, x, y, s) {
  g.save();
  g.translate(x, y);
  g.lineWidth = s * 0.05;
  g.strokeStyle = INK;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeRect(0, 0, s, s);
}

function pictoUp(g, x, y, s) {
  frame(g, x, y, s);
  for (const ax of [0.32, 0.68]) {
    g.beginPath();
    g.moveTo(s * ax, s * 0.72);
    g.lineTo(s * ax, s * 0.2);
    g.moveTo(s * (ax - 0.12), s * 0.34);
    g.lineTo(s * ax, s * 0.2);
    g.lineTo(s * (ax + 0.12), s * 0.34);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(s * 0.18, s * 0.83);
  g.lineTo(s * 0.82, s * 0.83);
  g.stroke();
  g.restore();
}

function pictoFragile(g, x, y, s) {
  frame(g, x, y, s);
  g.beginPath();
  g.moveTo(s * 0.28, s * 0.18);
  g.lineTo(s * 0.72, s * 0.18);
  g.lineTo(s * 0.5, s * 0.54);
  g.closePath();
  g.moveTo(s * 0.5, s * 0.54);
  g.lineTo(s * 0.5, s * 0.8);
  g.moveTo(s * 0.34, s * 0.8);
  g.lineTo(s * 0.66, s * 0.8);
  g.stroke();
  g.beginPath();
  g.moveTo(s * 0.5, s * 0.18);
  g.lineTo(s * 0.44, s * 0.3);
  g.lineTo(s * 0.54, s * 0.38);
  g.stroke();
  g.restore();
}

function pictoDry(g, x, y, s) {
  frame(g, x, y, s);
  g.beginPath();
  g.arc(s * 0.5, s * 0.48, s * 0.29, Math.PI, 0);
  g.moveTo(s * 0.5, s * 0.48);
  g.lineTo(s * 0.5, s * 0.78);
  g.arc(s * 0.43, s * 0.78, s * 0.07, 0, Math.PI);
  g.stroke();
  g.beginPath();
  for (const dx of [0.3, 0.5, 0.7]) {
    g.moveTo(s * dx, s * 0.12);
    g.lineTo(s * (dx - 0.03), s * 0.19);
  }
  g.stroke();
  g.restore();
}

function pictoStack(g, x, y, s, maxN = '6') {
  frame(g, x, y, s);
  g.beginPath();
  g.moveTo(s * 0.18, s * 0.26);
  g.lineTo(s * 0.82, s * 0.26);
  g.moveTo(s * 0.18, s * 0.78);
  g.lineTo(s * 0.82, s * 0.78);
  g.stroke();
  g.fillStyle = INK;
  g.font = `700 ${Math.round(s * 0.42)}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(maxN, s * 0.5, s * 0.54);
  g.restore();
}

function drawQr(g, x, y, size, seed) {
  const r = rng(seed);
  const cells = 11;
  const cell = size / cells;
  g.fillStyle = '#fff';
  g.fillRect(x, y, size, size);
  g.fillStyle = INK;
  const finder = (cx, cy) => {
    g.fillRect(x + cx * cell, y + cy * cell, 3 * cell, 3 * cell);
    g.fillStyle = '#fff';
    g.fillRect(x + (cx + 0.6) * cell, y + (cy + 0.6) * cell, 1.8 * cell, 1.8 * cell);
    g.fillStyle = INK;
    g.fillRect(x + (cx + 1.05) * cell, y + (cy + 1.05) * cell, 0.9 * cell, 0.9 * cell);
  };
  finder(0, 0);
  finder(cells - 3, 0);
  finder(0, cells - 3);
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      const inFinder = (i < 4 && j < 4) || (i > cells - 5 && j < 4) || (i < 4 && j > cells - 5);
      if (!inFinder && r() > 0.46) g.fillRect(x + i * cell, y + j * cell, cell * 0.92, cell * 0.92);
    }
  }
}

function barcode(g, x, y, w, h, seed) {
  const r = rng(seed);
  g.fillStyle = INK;
  let cx = x;
  while (cx < x + w - 5) {
    const bw = 2 + Math.floor(r() * 4.5);
    if (r() > 0.34) g.fillRect(cx, y, bw, h);
    cx += bw + 2 + Math.floor(r() * 2.5);
  }
}

function fit(g, text, maxW, startSize, weight = '800') {
  let size = startSize;
  do {
    g.font = `${weight} ${size}px ${FONT}`;
    size -= 4;
  } while (g.measureText(text).width > maxW && size > 24);
}

/* ---------- Cetakan muka depan box ---------- */
export function drawPrint(c, { name, role }) {
  const W = c.width;
  const H = c.height;
  const g = c.getContext('2d');
  drawKraft(g, W, H, 11, '#c89b66');

  // garis tepi cetak & tanda potong sudut (registration marks)
  g.strokeStyle = 'rgba(38, 24, 11, 0.38)';
  g.lineWidth = 3;
  g.strokeRect(48, 48, W - 96, H - 96);

  // garis header teknis
  g.beginPath();
  g.moveTo(48, 134);
  g.lineTo(W - 48, 134);
  g.stroke();

  g.fillStyle = INK;
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';

  g.font = `600 26px ${MONO}`;
  g.fillText('FRAGILE  /  THIS SIDE UP  /  DO NOT CLAMP', 84, 102);

  // badge ukuran TV di kanan atas
  g.fillStyle = INK;
  g.fillRect(W - 266, 68, 184, 48);
  g.fillStyle = '#f4efe6';
  g.font = `700 26px ${MONO}`;
  g.fillText('55" 4K UHD', W - 248, 101);

  // siluet garis TV tipis di kanan tengah (ciri khas karton TV asli)
  g.strokeStyle = 'rgba(38, 24, 11, 0.22)';
  g.lineWidth = 4;
  g.strokeRect(W - 450, 210, 366, 214);
  g.strokeRect(W - 436, 224, 338, 186);
  g.beginPath();
  g.moveTo(W - 310, 424);
  g.lineTo(W - 310, 456);
  g.moveTo(W - 224, 424);
  g.lineTo(W - 224, 456);
  g.moveTo(W - 350, 456);
  g.lineTo(W - 184, 456);
  g.stroke();

  // nama (maks. 2 baris)
  g.fillStyle = INK;
  const words = (name || '').trim().toUpperCase().split(/\s+/).filter(Boolean);
  let lines = [words.join(' ')];
  if (words.length > 2) {
    const cut = Math.ceil(words.length / 2);
    lines = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
  }
  const startY = lines.length === 1 ? 370 : 310;
  lines.forEach((ln, i) => {
    fit(g, ln, W - 560, 132);
    g.fillText(ln, 84, startY + i * 138);
  });

  const roleY = startY + lines.length * 138 - 10;
  g.font = `600 34px ${MONO}`;
  g.fillStyle = INK_SOFT;
  g.fillText((role || '').toUpperCase(), 86, roleY + 24);

  // garis pemisah bawah
  g.strokeStyle = 'rgba(38, 24, 11, 0.28)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(84, H - 355);
  g.lineTo(W - 84, H - 355);
  g.stroke();

  // 4 piktogram standar ISO
  const ps = 128;
  const py = H - ps - 96;
  pictoUp(g, 84, py, ps);
  pictoFragile(g, 84 + (ps + 24), py, ps);
  pictoDry(g, 84 + (ps + 24) * 2, py, ps);
  pictoStack(g, 84 + (ps + 24) * 3, py, ps, '6');

  // catatan dimensi teknis di atas piktogram
  g.fillStyle = INK_SOFT;
  g.font = `500 22px ${MONO}`;
  g.fillText('DIM 1360 × 835 × 152 MM   ·   G.W. 17.4 KG   ·   B-FLUTE CORRUGATED', 84, py - 28);

  // stiker shipping label putih + barcode + QR
  const lw = 510;
  const lh = 236;
  const lx = W - lw - 84;
  const ly = H - lh - 96;
  g.fillStyle = '#f6f3ec';
  g.fillRect(lx, ly, lw, lh);
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.strokeRect(lx, ly, lw, lh);

  g.fillStyle = INK;
  g.font = `700 26px ${MONO}`;
  g.fillText('MODEL  PKG-' + ((hash(name || '') % 9000) + 1000), lx + 22, ly + 44);
  g.font = `500 20px ${MONO}`;
  g.fillStyle = INK_SOFT;
  g.fillText('PACKAGING R&D  ·  QTY 1 SET', lx + 22, ly + 76);

  barcode(g, lx + 22, ly + 100, lw - 168, 86, hash(name || 'x'));
  drawQr(g, lx + lw - 126, ly + 96, 102, hash((name || 'x') + 'qr'));

  g.fillStyle = INK;
  g.font = `500 18px ${MONO}`;
  g.fillText('S/N ' + String(hash(name || 'x')).padStart(12, '0').slice(0, 12), lx + 22, ly + 214);
}

export function printTexture(cfg) {
  const c = canvas(1400, 1000);
  drawPrint(c, cfg);
  const t = makeTex(c, false);
  t.userData.canvas = c;
  return t;
}

export function redrawPrint(texture, cfg) {
  drawPrint(texture.userData.canvas, cfg);
  texture.needsUpdate = true;
}

/* ---------- Sisi samping box (lubang pegangan / hand-hold + kode batch) ---------- */
export function sidePrintTexture() {
  const c = canvas(400, 1000);
  const g = c.getContext('2d');
  drawKraft(g, 400, 1000, 31, '#c49660');

  // lubang pegangan (hand-hold cutout)
  const hx = 95;
  const hy = 380;
  const hw = 210;
  const hh = 76;
  g.fillStyle = '#2d1c0e';
  g.beginPath();
  g.roundRect(hx, hy, hw, hh, 34);
  g.fill();
  g.strokeStyle = 'rgba(38, 24, 11, 0.55)';
  g.lineWidth = 4;
  g.stroke();

  // panah & keterangan angkat 2 orang
  g.fillStyle = INK;
  g.font = `700 24px ${MONO}`;
  g.textAlign = 'center';
  g.fillText('LIFT HERE', 200, hy - 22);
  g.font = `500 20px ${MONO}`;
  g.fillStyle = INK_SOFT;
  g.fillText('2-PERSON CARRY', 200, hy + hh + 38);

  // piktogram kecil & info samping
  pictoUp(g, 145, 640, 110);
  g.fillStyle = INK_SOFT;
  g.font = `600 20px ${MONO}`;
  g.fillText('FRONT FACE ->', 200, 840);
  g.fillText('RECYCLABLE PAP 20', 200, 882);

  return makeTex(c, false);
}

/* ---------- Flap atas dengan pita lakban (packing tape) ---------- */
export function flapTexture() {
  const c = canvas(1024, 256);
  const g = c.getContext('2d');
  drawKraft(g, 1024, 256, 17, '#c89b66');

  // pita lakban di tepi pertemuan flap
  g.fillStyle = 'rgba(226, 200, 152, 0.45)';
  g.fillRect(0, 0, 1024, 48);
  g.strokeStyle = 'rgba(130, 92, 42, 0.35)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, 48);
  g.lineTo(1024, 48);
  g.stroke();

  // petunjuk buka di flap
  g.fillStyle = INK_SOFT;
  g.font = `600 24px ${MONO}`;
  g.fillText('OPEN THIS SIDE  ·  DO NOT USE SHARP BLADE', 60, 154);

  return makeTex(c, false);
}

/* ---------- Buku Manual (Quick Setup Guide) ---------- */
export function manualTexture() {
  const c = canvas(840, 560);
  const g = c.getContext('2d');

  // latar kertas putih gading bersih
  g.fillStyle = '#f8f6f0';
  g.fillRect(0, 0, 840, 560);

  // garis lipatan punggung buku di kiri
  const spineGrad = g.createLinearGradient(0, 0, 34, 0);
  spineGrad.addColorStop(0, 'rgba(0,0,0,0.16)');
  spineGrad.addColorStop(0.5, 'rgba(0,0,0,0.03)');
  spineGrad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = spineGrad;
  g.fillRect(0, 0, 34, 560);

  // header gelap rapi
  g.fillStyle = '#1c1917';
  g.fillRect(0, 0, 840, 108);
  g.fillStyle = '#f8f6f0';
  g.font = `700 42px ${FONT}`;
  g.fillText('QUICK SETUP GUIDE', 44, 68);
  g.fillStyle = '#c89b66';
  g.font = `600 20px ${MONO}`;
  g.fillText('EN · ID · KR', 668, 66);

  // subjudul & nomor dokumen
  g.fillStyle = '#1c1917';
  g.font = `700 28px ${FONT}`;
  g.fillText('55" 4K UHD Display — Unpacking & Stand', 44, 166);
  g.fillStyle = '#57534e';
  g.font = `500 18px ${MONO}`;
  g.fillText('DOC NO. MFL-7184-2026  ·  REV 03', 44, 198);

  // 3 kotak langkah bergambar (1: keluarkan EPS, 2: pasang stand, 3: nyalakan)
  const drawStep = (idx, x, label) => {
    g.strokeStyle = '#d6d3cd';
    g.lineWidth = 2;
    g.strokeRect(x, 232, 232, 210);

    g.fillStyle = '#1c1917';
    g.fillRect(x, 232, 42, 36);
    g.fillStyle = '#f8f6f0';
    g.font = `700 20px ${MONO}`;
    g.fillText(String(idx), x + 15, 257);

    g.fillStyle = '#44403c';
    g.font = `600 18px ${FONT}`;
    g.fillText(label, x + 54, 257);

    g.strokeStyle = '#292524';
    g.lineWidth = 3.5;
    if (idx === 1) {
      g.strokeRect(x + 48, 304, 136, 92);
      g.beginPath();
      g.moveTo(x + 116, 304);
      g.lineTo(x + 116, 278);
      g.moveTo(x + 104, 290);
      g.lineTo(x + 116, 278);
      g.lineTo(x + 128, 290);
      g.stroke();
    } else if (idx === 2) {
      g.strokeRect(x + 44, 296, 144, 82);
      g.beginPath();
      g.moveTo(x + 86, 378);
      g.lineTo(x + 86, 404);
      g.moveTo(x + 146, 378);
      g.lineTo(x + 146, 404);
      g.moveTo(x + 68, 404);
      g.lineTo(x + 104, 404);
      g.moveTo(x + 128, 404);
      g.lineTo(x + 164, 404);
      g.stroke();
    } else {
      g.strokeRect(x + 44, 298, 144, 84);
      g.beginPath();
      g.arc(x + 116, 340, 18, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(x + 116, 326);
      g.lineTo(x + 116, 340);
      g.stroke();
    }
  };
  drawStep(1, 44, 'Lift EPS');
  drawStep(2, 304, 'Mount Stand');
  drawStep(3, 564, 'Power On');

  // footer manual
  g.fillStyle = '#c89b66';
  g.fillRect(44, 476, 148, 42);
  g.fillStyle = '#1c1917';
  g.font = `700 20px ${MONO}`;
  g.fillText('PRINTED ECO', 56, 504);

  g.fillStyle = '#57534e';
  g.font = `500 18px ${MONO}`;
  g.fillText('SOY INK  ·  RECYCLED PAPER', 214, 504);

  return makeTex(c, false);
}

/* Sisi tumpukan halaman buku manual */
export function pageEdgeTexture() {
  const c = canvas(128, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#efece4';
  g.fillRect(0, 0, 128, 64);
  for (let y = 4; y < 64; y += 5) {
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(0, y, 128, 1.5);
  }
  return makeTex(c, true);
}

/* ---------- Label Energi (gaya EU Energy Label modern yang tajam) ---------- */
export function energyLabelTexture() {
  const c = canvas(360, 540);
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 360, 540);

  // border luar
  g.strokeStyle = '#1e3a8a';
  g.lineWidth = 6;
  g.strokeRect(8, 8, 344, 524);

  // header biru + QR
  g.fillStyle = '#1d4ed8';
  g.fillRect(16, 16, 232, 64);
  g.fillStyle = '#ffffff';
  g.font = `800 32px ${FONT}`;
  g.fillText('ENERG', 28, 59);
  g.fillStyle = '#facc15';
  g.fillText('Y', 148, 59);
  drawQr(g, 260, 16, 82, 9182);

  // info model
  g.fillStyle = '#111827';
  g.font = `700 18px ${MONO}`;
  g.fillText('55PKG-OLED4K', 20, 108);
  g.fillStyle = '#6b7280';
  g.font = `500 15px ${MONO}`;
  g.fillText('2019/2013', 250, 108);

  // tangga kelas A–G berbentuk panah
  const cols = ['#16a34a', '#65a30d', '#a3e635', '#facc15', '#f59e0b', '#ea580c', '#dc2626'];
  const letters = 'ABCDEFG';
  cols.forEach((col, i) => {
    const y = 128 + i * 38;
    const w = 96 + i * 20;
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(20, y);
    g.lineTo(20 + w, y);
    g.lineTo(20 + w + 16, y + 15);
    g.lineTo(20 + w, y + 30);
    g.lineTo(20, y + 30);
    g.closePath();
    g.fill();

    g.fillStyle = i === 2 || i === 3 ? '#111827' : '#ffffff';
    g.font = `800 21px ${FONT}`;
    g.fillText(letters[i], 30, y + 22);
  });

  // penanda kelas B hitam tegas di kanan
  g.fillStyle = '#111827';
  g.beginPath();
  g.moveTo(268, 164);
  g.lineTo(340, 164);
  g.lineTo(340, 204);
  g.lineTo(268, 204);
  g.lineTo(248, 184);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffffff';
  g.font = `800 30px ${FONT}`;
  g.fillText('B', 292, 195);

  // kotak konsumsi daya
  g.strokeStyle = '#d1d5db';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(20, 408);
  g.lineTo(340, 408);
  g.stroke();

  g.fillStyle = '#111827';
  g.font = `800 44px ${FONT}`;
  g.fillText('72', 24, 462);
  g.font = `600 18px ${MONO}`;
  g.fillStyle = '#374151';
  g.fillText('kWh / 1000h', 86, 458);

  // ukuran layar di bawah
  g.fillStyle = '#111827';
  g.font = `600 17px ${MONO}`;
  g.fillText('139 cm / 55"   ·   3840 × 2160 px', 24, 508);

  return makeTex(c, false);
}

/* ---------- Label Spesifikasi / Rating Plate ---------- */
export function specLabelTexture(seed = 'x') {
  const c = canvas(480, 176);
  const g = c.getContext('2d');
  g.fillStyle = '#fbfaf7';
  g.fillRect(0, 0, 480, 176);
  g.strokeStyle = '#1f2937';
  g.lineWidth = 4;
  g.strokeRect(4, 4, 472, 168);

  // header kecil
  g.fillStyle = '#1f2937';
  g.fillRect(4, 4, 472, 34);
  g.fillStyle = '#fbfaf7';
  g.font = `700 18px ${MONO}`;
  g.fillText('RATING LABEL  ·  MODEL PKG-' + ((hash(seed) % 9000) + 1000), 16, 27);

  g.fillStyle = '#111827';
  g.font = `600 16px ${MONO}`;
  g.fillText('AC 100-240V ~ 50/60Hz   ·   MADE IN INDONESIA', 16, 62);
  g.fillStyle = '#4b5563';
  g.font = `700 18px ${FONT}`;
  g.fillText('CE   SNI   RoHS', 324, 88);

  barcode(g, 16, 76, 294, 58, hash(seed + 'b'));
  g.fillStyle = '#111827';
  g.font = `500 15px ${MONO}`;
  g.fillText('S/N ' + String(hash(seed + 'sn')).padStart(12, '0').slice(0, 12), 16, 156);

  return makeTex(c, false);
}

/* Titik bulat lembut untuk partikel latar (halus, opsional per tema) */
export function spriteTexture() {
  const c = canvas(64, 64);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
