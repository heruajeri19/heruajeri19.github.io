/* =====================================================================
   desk-scene.js — Ruangan Meja Kerja 3D "Cozy Bright & Lo-Fi" untuk Packaging R&D Engineer.
   5 objek interaktif di meja (hover highlight + kamera fly-to halus):
     about     -> Corkboard & catatan dampak di dinding
     systems   -> Monitor ultrawide aktif (7 Sistem Digital)
     packaging -> Prototipe miniatur Kardus TV + EPS (bisa terbuka!)
     journey   -> Sketchbook / Binder CV terbuka + pena
     contact   -> Smartphone di stand kayu + mug kopi beruap
   ===================================================================== */
import * as THREE from 'three';
import gsap from 'gsap';
import { kraftTexture, printTexture, epsTexture, energyLabelTexture, spriteTexture } from '../textures.js';

const CAMERA_VIEWS = {
  home: { pos: [0.35, 2.25, 4.15], target: [0.05, 1.12, -0.15] },
  about: { pos: [-1.05, 2.08, 1.85], target: [-1.18, 1.98, -0.95] },
  systems: { pos: [0.02, 1.54, 1.75], target: [-0.02, 1.44, -0.35] },
  packaging: { pos: [1.55, 1.78, 1.92], target: [1.18, 1.15, -0.05] },
  journey: { pos: [-1.12, 1.72, 1.65], target: [-1.05, 0.92, 0.22] },
  contact: { pos: [0.85, 1.56, 1.78], target: [0.76, 1.0, 0.25] },
};

const MOODS = {
  bright: {
    bg: 0xf4eee4,
    fog: 0xf4eee4,
    skyTop: '#cfe8f8',
    skyBot: '#fff6e5',
    hemiSky: 0xfffaf0,
    hemiGround: 0xd9c3a3,
    hemiInt: 1.55,
    sunColor: 0xfff3d6,
    sunInt: 2.55,
    lampInt: 0.4,
    beamColor: 0xfff4d2,
    beamOp: 0.11,
  },
  sunset: {
    bg: 0x2c2321,
    fog: 0x2c2321,
    skyTop: '#4e3b5c',
    skyBot: '#f4a261',
    hemiSky: 0xffd2a6,
    hemiGround: 0x5c3d2e,
    hemiInt: 0.95,
    sunColor: 0xff9b54,
    sunInt: 2.1,
    lampInt: 3.6,
    beamColor: 0xffb36b,
    beamOp: 0.14,
  },
};

/* ---------- Tekstur prosedural hangat (kayu oak, gabus, layar monitor, buku sketsa) ---------- */
function woodTexture(base = '#d4b48c', grain = '#b89468') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 180; i++) {
    g.fillStyle = i % 2 === 0 ? `${grain}26` : 'rgba(255,248,236,0.12)';
    const y = (i / 180) * 512;
    g.fillRect(0, y, 512, 1 + (i % 4));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function corkboardTexture(cfg) {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 420;
  const g = c.getContext('2d');
  // Gabus hangat
  g.fillStyle = '#c89e6e';
  g.fillRect(0, 0, 640, 420);
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = i % 2 ? 'rgba(90,56,24,0.08)' : 'rgba(255,235,205,0.09)';
    g.fillRect(Math.random() * 640, Math.random() * 420, 3, 2);
  }
  // 3 kartu catatan pinned
  const note = (x, y, w, h, rot, bg, title, sub) => {
    g.save();
    g.translate(x + w / 2, y + h / 2);
    g.rotate(rot);
    g.fillStyle = 'rgba(27,31,23,0.16)';
    g.fillRect(-w / 2 + 4, -h / 2 + 6, w, h);
    g.fillStyle = bg;
    g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle = '#2f5d50';
    g.beginPath();
    g.arc(0, -h / 2 + 12, 6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1b1f17';
    g.font = '700 28px "Plus Jakarta Sans", sans-serif';
    g.textAlign = 'center';
    g.fillText(title, 0, 4);
    g.fillStyle = '#52574d';
    g.font = '500 15px "Plus Jakarta Sans", sans-serif';
    g.fillText(sub, 0, 32);
    g.restore();
  };
  note(42, 56, 172, 138, -0.04, '#fffdf8', 'Rp 2 Miliar', 'Cost Innovation');
  note(234, 48, 172, 138, 0.03, '#f3f7f4', '24 Engineers', 'Part Leader');
  note(426, 62, 172, 138, -0.02, '#fdf6eb', '9 Months', 'Korea HQ R&D');
  note(135, 224, 370, 146, 0.015, '#ffffff', cfg?.name || 'Heru Ajeri Ramadhani', cfg?.role || 'Packaging R&D Engineer');

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function createMonitorCanvas() {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 420;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  function draw(t) {
    // Latar terang bersih ala dashboard PRISM / Engineering Studio
    g.fillStyle = '#faf8f4';
    g.fillRect(0, 0, 960, 420);
    // Sidebar
    g.fillStyle = '#1b1f17';
    g.fillRect(0, 0, 170, 420);
    g.fillStyle = '#f5efe4';
    g.font = '700 22px "Plus Jakarta Sans", sans-serif';
    g.fillText('PRISM · DX', 24, 48);
    const items = ['Dashboard', 'PRISM BOM', 'MPS Approval', 'BCPRC KPI', 'P-ONE Tasks', 'PCKG Portal'];
    items.forEach((it, i) => {
      if (i === 1) {
        g.fillStyle = '#2f5d50';
        g.fillRect(16, 76 + i * 44, 138, 34);
      }
      g.fillStyle = i === 1 ? '#ffffff' : 'rgba(245,239,228,0.68)';
      g.font = '500 15px "Plus Jakarta Sans", sans-serif';
      g.fillText(it, 28, 98 + i * 44);
    });

    // Header bar
    g.fillStyle = '#1b1f17';
    g.font = '700 24px "Plus Jakarta Sans", sans-serif';
    g.fillText('7 Engineering Systems · Live Overview', 202, 52);

    // 4 KPI cards
    const kpis = [
      { l: 'TOTAL MODELS', v: '128', c: '#2f5d50' },
      { l: 'BOM ACCURACY', v: '100%', c: '#945d1c' },
      { l: 'ACTIVE APPS', v: '7 LIVE', c: '#1d4ed8' },
      { l: 'COST SAVED', v: 'Rp 2B', c: '#2f5d50' },
    ];
    kpis.forEach((k, i) => {
      const x = 202 + i * 182;
      g.fillStyle = '#ffffff';
      g.fillRect(x, 78, 168, 86);
      g.strokeStyle = 'rgba(27,31,23,0.12)';
      g.lineWidth = 2;
      g.strokeRect(x, 78, 168, 86);
      g.fillStyle = '#6b7066';
      g.font = '600 11px monospace';
      g.fillText(k.l, x + 14, 104);
      g.fillStyle = k.c;
      g.font = '700 28px "Plus Jakarta Sans", sans-serif';
      g.fillText(k.v, x + 14, 144);
    });

    // Live animated chart bars
    g.fillStyle = '#ffffff';
    g.fillRect(202, 186, 714, 204);
    g.strokeStyle = 'rgba(27,31,23,0.12)';
    g.strokeRect(202, 186, 714, 204);
    g.fillStyle = '#1b1f17';
    g.font = '600 14px "Plus Jakarta Sans", sans-serif';
    g.fillText('Monthly BOM Crosscheck & Approval Throughput', 222, 216);

    const bars = [0.58, 0.72, 0.66, 0.85, 0.91, 0.78, 0.95, 0.88, 0.96, 0.82];
    bars.forEach((b, i) => {
      const wave = Math.sin(t * 1.4 + i * 0.6) * 0.04;
      const h = (b + wave) * 124;
      const x = 232 + i * 66;
      g.fillStyle = i % 3 === 0 ? '#945d1c' : '#2f5d50';
      g.fillRect(x, 362 - h, 38, h);
    });
    tex.needsUpdate = true;
  }

  draw(0);
  return { tex, draw };
}

function sketchbookTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 340;
  const g = c.getContext('2d');
  g.fillStyle = '#fbf8f1';
  g.fillRect(0, 0, 512, 340);
  // Garis tengah buku
  g.fillStyle = 'rgba(27,31,23,0.14)';
  g.fillRect(254, 0, 4, 340);
  // Halaman kiri: timeline
  g.fillStyle = '#1b1f17';
  g.font = '700 20px "Plus Jakarta Sans", sans-serif';
  g.fillText('RESUME & JOURNEY', 26, 46);
  const yrs = ['2019 · AutoCAD & PKM', '2022 · B.Eng Unand', '2022 · LG R&D Korea HQ', '2024 · Part Leader (24)', '2025 · Value Innovation'];
  yrs.forEach((y, i) => {
    g.fillStyle = '#2f5d50';
    g.fillRect(28, 76 + i * 44, 8, 8);
    g.fillStyle = '#3b3f36';
    g.font = '500 15px "Plus Jakarta Sans", sans-serif';
    g.fillText(y, 46, 85 + i * 44);
  });
  // Halaman kanan: sketsa dieline TV box
  g.strokeStyle = '#945d1c';
  g.lineWidth = 2.5;
  g.strokeRect(286, 62, 190, 130);
  g.setLineDash([6, 5]);
  g.strokeRect(306, 82, 150, 90);
  g.setLineDash([]);
  g.fillStyle = '#52574d';
  g.font = '600 14px monospace';
  g.fillText('55" EPS + CARTON SPEC', 286, 224);
  g.fillText('CLICK TO OPEN CV ->', 286, 258);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function phoneScreenTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 460;
  const g = c.getContext('2d');
  g.fillStyle = '#f9f7f2';
  g.fillRect(0, 0, 256, 460);
  g.fillStyle = '#2f5d50';
  g.fillRect(0, 0, 256, 110);
  g.fillStyle = '#ffffff';
  g.font = '700 22px "Plus Jakarta Sans", sans-serif';
  g.fillText('Let’s Talk', 24, 68);
  const rows = ['Email', 'LinkedIn', 'WhatsApp', 'GitHub', 'Instagram'];
  rows.forEach((r, i) => {
    g.fillStyle = '#ffffff';
    g.fillRect(20, 134 + i * 56, 216, 44);
    g.strokeStyle = 'rgba(27,31,23,0.12)';
    g.strokeRect(20, 134 + i * 56, 216, 44);
    g.fillStyle = '#1b1f17';
    g.font = '600 16px "Plus Jakarta Sans", sans-serif';
    g.fillText(r, 36, 162 + i * 56);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createDeskScene({ canvas, config, onSelect, onHover }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(MOODS.bright.bg);
  scene.fog = new THREE.Fog(MOODS.bright.fog, 7.5, 16);

  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 40);
  camera.position.set(...CAMERA_VIEWS.home.pos);
  const lookTarget = new THREE.Vector3(...CAMERA_VIEWS.home.target);
  camera.lookAt(lookTarget);

  /* ---------- Pencahayaan Cozy Bright & Lo-Fi ---------- */
  const hemi = new THREE.HemisphereLight(MOODS.bright.hemiSky, MOODS.bright.hemiGround, MOODS.bright.hemiInt);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(MOODS.bright.sunColor, MOODS.bright.sunInt);
  sun.position.set(-4.8, 4.6, 2.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 16;
  sun.shadow.camera.left = -4;
  sun.shadow.camera.right = 4;
  sun.shadow.camera.top = 4;
  sun.shadow.camera.bottom = -2;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0xeef6ff, 0.55);
  fill.position.set(4, 2.6, 3.5);
  scene.add(fill);

  const lampLight = new THREE.PointLight(0xffcb80, MOODS.bright.lampInt, 4.5, 2);
  lampLight.position.set(-1.35, 1.42, -0.32);
  scene.add(lampLight);

  /* ---------- Ruangan (Lantai Oak, Dinding Krem, Jendela Sinar Matahari) ---------- */
  const oakTex = woodTexture('#d6b892', '#b99365');
  const floorMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.78 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf6f0e5, roughness: 0.92 });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), wallMat);
  backWall.position.set(0, 3, -1.05);
  backWall.receiveShadow = true;
  scene.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), wallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-2.6, 3, 2);
  leftWall.receiveShadow = true;
  scene.add(leftWall);

  // Jendela terang di dinding kiri + bingkai kayu + berkas sinar matahari
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 256;
  skyCanvas.height = 256;
  const skyG = skyCanvas.getContext('2d');
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  function paintSky(top, bot) {
    const gr = skyG.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, top);
    gr.addColorStop(1, bot);
    skyG.fillStyle = gr;
    skyG.fillRect(0, 0, 256, 256);
    skyTex.needsUpdate = true;
  }
  paintSky(MOODS.bright.skyTop, MOODS.bright.skyBot);

  const winGroup = new THREE.Group();
  winGroup.position.set(-2.56, 2.05, 0.15);
  winGroup.rotation.y = Math.PI / 2;
  const winPane = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.7), new THREE.MeshBasicMaterial({ map: skyTex }));
  winGroup.add(winPane);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xfffaf2, roughness: 0.65 });
  const bar = (w, h, x, y) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), frameMat);
    m.position.set(x, y, 0.02);
    return m;
  };
  winGroup.add(bar(2.02, 0.09, 0, 0.88), bar(2.02, 0.09, 0, -0.88), bar(0.09, 1.85, -0.97, 0), bar(0.09, 1.85, 0.97, 0), bar(0.05, 1.7, 0, 0), bar(1.9, 0.05, 0, 0.1));
  scene.add(winGroup);

  // Berkas sinar matahari hangat menembus jendela
  const beamMat = new THREE.MeshBasicMaterial({
    color: MOODS.bright.beamColor,
    transparent: true,
    opacity: MOODS.bright.beamOp,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.2), beamMat);
  beam.position.set(-0.95, 1.55, 0.15);
  beam.rotation.set(-0.22, 0.35, -0.45);
  scene.add(beam);

  /* ---------- Meja Kerja Oak + Desk Mat + Rak Dinding ---------- */
  const deskMatWood = new THREE.MeshStandardMaterial({ map: woodTexture('#d9b68c', '#ba9062'), roughness: 0.62 });
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.075, 1.35), deskMatWood);
  deskTop.position.set(0, 0.86, 0);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  scene.add(deskTop);

  const legMat = new THREE.MeshStandardMaterial({ color: 0xc8a275, roughness: 0.72 });
  for (const [lx, lz] of [[-1.5, -0.52], [1.5, -0.52], [-1.5, 0.52], [1.5, 0.52]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.84, 16), legMat);
    leg.position.set(lx, 0.42, lz);
    leg.castShadow = true;
    scene.add(leg);
  }

  // Desk mat tenun krem
  const matMesh = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.008, 0.68), new THREE.MeshStandardMaterial({ color: 0xede6d8, roughness: 0.95 }));
  matMesh.position.set(-0.08, 0.902, 0.12);
  matMesh.receiveShadow = true;
  scene.add(matMesh);

  // Rak dinding atas kanan + buku warna pastel hangat
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.045, 0.24), deskMatWood);
  shelf.position.set(0.92, 2.22, -0.92);
  shelf.castShadow = true;
  scene.add(shelf);
  const bookColors = [0x2f5d50, 0xc89b66, 0xd97757, 0x456990, 0xe9d8a6];
  bookColors.forEach((col, i) => {
    const bk = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.22 + (i % 2) * 0.04, 0.16), new THREE.MeshStandardMaterial({ color: col, roughness: 0.78 }));
    bk.position.set(0.42 + i * 0.075, 2.36 + (i % 2) * 0.02, -0.92);
    bk.castShadow = true;
    scene.add(bk);
  });

  // Lampu meja hijau sage (Cozy accent)
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-1.42, 0.9, -0.4);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.03, 24), new THREE.MeshStandardMaterial({ color: 0x4a7c59, roughness: 0.5 }));
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.56, 12), new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.4, metalness: 0.3 }));
  lampPole.position.set(0, 0.29, 0);
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.18, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x4a7c59, roughness: 0.45, side: THREE.DoubleSide }));
  lampShade.position.set(0.06, 0.54, 0.04);
  lampShade.rotation.z = -0.35;
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff3d1, emissive: 0xffd280, emissiveIntensity: 0.8 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), bulbMat);
  bulb.position.set(0.05, 0.5, 0.04);
  lampGroup.add(lampBase, lampPole, lampShade, bulb);
  scene.add(lampGroup);

  // Tanaman pot terakota di pojok kanan belakang (daun bergoyang halus)
  const plantGroup = new THREE.Group();
  plantGroup.position.set(1.42, 0.9, -0.42);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.19, 20), new THREE.MeshStandardMaterial({ color: 0xc97452, roughness: 0.85 }));
  pot.position.y = 0.095;
  pot.castShadow = true;
  plantGroup.add(pot);
  const leavesGroup = new THREE.Group();
  leavesGroup.position.y = 0.18;
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f7d58, roughness: 0.65, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), leafMat);
    leaf.scale.set(0.55, 1.45, 0.16);
    leaf.position.set(Math.cos(a) * 0.09, 0.11 + (i % 2) * 0.05, Math.sin(a) * 0.09);
    leaf.rotation.set(Math.sin(a) * 0.5, -a, -Math.cos(a) * 0.5);
    leaf.castShadow = true;
    leavesGroup.add(leaf);
  }
  plantGroup.add(leavesGroup);
  scene.add(plantGroup);

  /* ---------- 5 OBJEK INTERAKTIF (Click / Hover / Fly-To) ---------- */
  const interactables = [];
  const register = (id, group, baseY) => {
    group.userData.hotspotId = id;
    group.traverse((o) => {
      if (o.isMesh) {
        o.userData.hotspotId = id;
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    interactables.push({ id, group, baseY });
  };

  // [1] ABOUT: Corkboard di dinding kiri-tengah
  const aboutGroup = new THREE.Group();
  aboutGroup.position.set(-1.18, 1.98, -1.0);
  const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.78, 0.045), deskMatWood);
  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshStandardMaterial({ map: corkboardTexture(config), roughness: 0.88 }));
  boardFace.position.z = 0.025;
  aboutGroup.add(boardFrame, boardFace);
  scene.add(aboutGroup);
  register('about', aboutGroup, 1.98);

  // [2] SYSTEMS: Monitor Ultrawide + Keyboard + Mouse
  const sysGroup = new THREE.Group();
  sysGroup.position.set(-0.04, 0.9, -0.32);
  const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.22), new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.35, metalness: 0.5 }));
  standBase.position.y = 0.01;
  const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.04), new THREE.MeshStandardMaterial({ color: 0xc8c4bc, roughness: 0.35, metalness: 0.5 }));
  standNeck.position.set(0, 0.15, -0.04);
  const monitorBody = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.62, 0.045), new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.4, metalness: 0.4 }));
  monitorBody.position.set(0, 0.52, 0);
  const monitorScreen = createMonitorCanvas();
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.56), new THREE.MeshBasicMaterial({ map: monitorScreen.tex }));
  screenMesh.position.set(0, 0.52, 0.025);
  // Keyboard mekanikal warna krem & terakota
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.024, 0.2), new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.75 }));
  kb.position.set(-0.06, 0.016, 0.42);
  const keyAccent = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.01, 0.04), new THREE.MeshStandardMaterial({ color: 0xc97452, roughness: 0.7 }));
  keyAccent.position.set(0.16, 0.032, 0.46);
  const mouse = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.045, 6, 12), new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.5 }));
  mouse.rotation.x = Math.PI / 2;
  mouse.scale.set(1, 1, 0.6);
  mouse.position.set(0.36, 0.02, 0.43);
  sysGroup.add(standBase, standNeck, monitorBody, screenMesh, kb, keyAccent, mouse);
  scene.add(sysGroup);
  register('systems', sysGroup, 0.9);

  // [3] PACKAGING: Prototipe Miniatur Kardus TV + EPS + Label Energi (bisa terbuka!)
  const pkgGroup = new THREE.Group();
  pkgGroup.position.set(1.14, 0.9, -0.02);
  pkgGroup.rotation.y = -0.42;
  const kraftMat = new THREE.MeshStandardMaterial({ map: kraftTexture(), roughness: 0.85 });
  const frontPrintMat = new THREE.MeshStandardMaterial({ map: printTexture(config), roughness: 0.8 });
  const miniBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.18), [kraftMat, kraftMat, kraftMat, kraftMat, frontPrintMat, kraftMat]);
  miniBody.position.y = 0.22;
  const miniFlap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.015, 0.18), kraftMat);
  miniFlap.position.set(0, 0.445, 0);
  const miniEps = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.14), new THREE.MeshStandardMaterial({ map: epsTexture(), roughness: 0.95 }));
  miniEps.position.set(0, 0.42, 0);
  const miniLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.16), new THREE.MeshStandardMaterial({ map: energyLabelTexture(), roughness: 0.4 }));
  miniLabel.position.set(0.18, 0.24, 0.092);
  pkgGroup.add(miniBody, miniFlap, miniEps, miniLabel);
  scene.add(pkgGroup);
  register('packaging', pkgGroup, 0.9);

  // [4] JOURNEY & CV: Sketchbook / Binder Terbuka + Pena
  const journeyGroup = new THREE.Group();
  journeyGroup.position.set(-1.05, 0.905, 0.22);
  journeyGroup.rotation.y = 0.24;
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.022, 0.39), new THREE.MeshStandardMaterial({ color: 0x945d1c, roughness: 0.82 }));
  cover.position.y = 0.011;
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.026, 0.36), [
    new THREE.MeshStandardMaterial({ color: 0xf4efe4 }),
    new THREE.MeshStandardMaterial({ color: 0xf4efe4 }),
    new THREE.MeshStandardMaterial({ map: sketchbookTexture(), roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0xf4efe4 }),
    new THREE.MeshStandardMaterial({ color: 0xf4efe4 }),
    new THREE.MeshStandardMaterial({ color: 0xf4efe4 }),
  ]);
  pages.position.y = 0.022;
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.26, 12), new THREE.MeshStandardMaterial({ color: 0x2f5d50, roughness: 0.4 }));
  pen.rotation.z = Math.PI / 2;
  pen.rotation.y = 0.3;
  pen.position.set(0.24, 0.042, 0.12);
  journeyGroup.add(cover, pages, pen);
  scene.add(journeyGroup);
  register('journey', journeyGroup, 0.905);

  // [5] CONTACT: Smartphone di Stand Kayu + Mug Kopi Beruap
  const contactGroup = new THREE.Group();
  contactGroup.position.set(0.76, 0.9, 0.26);
  const dock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.11), deskMatWood);
  dock.position.set(-0.08, 0.015, 0);
  const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.016), new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.35, metalness: 0.6 }));
  phoneBody.position.set(-0.08, 0.12, -0.01);
  phoneBody.rotation.x = -0.22;
  const phoneScr = new THREE.Mesh(new THREE.PlaneGeometry(0.106, 0.2), new THREE.MeshBasicMaterial({ map: phoneScreenTexture() }));
  phoneScr.position.set(-0.08, 0.12, -0.001);
  phoneScr.rotation.x = -0.22;

  // Mug kopi keramik hangat + uap
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.12, 20), new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.45 }));
  mug.position.set(0.16, 0.06, 0.04);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.054, 18), new THREE.MeshStandardMaterial({ color: 0x4b2e1b, roughness: 0.25 }));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.set(0.16, 0.118, 0.04);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 8, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.45 }));
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.22, 0.062, 0.04);
  contactGroup.add(dock, phoneBody, phoneScr, mug, coffee, handle);
  scene.add(contactGroup);
  register('contact', contactGroup, 0.9);

  // Uap kopi halus melayang ke atas
  const steamSprites = [];
  const steamTex = spriteTexture();
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }));
    sp.scale.set(0.09, 0.09, 1);
    sp.position.set(0.92, 1.05 + i * 0.06, 0.3);
    sp.userData.phase = i / 6;
    scene.add(sp);
    steamSprites.push(sp);
  }

  // Debu emas melayang lembut di berkas sinar matahari
  const dustCount = 90;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 4.5;
    dustPos[i * 3 + 1] = 0.8 + Math.random() * 2.2;
    dustPos[i * 3 + 2] = -0.8 + Math.random() * 2.2;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ color: 0xffe8b6, size: 0.045, map: steamTex, transparent: true, opacity: 0.55, depthWrite: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  /* ---------- Raycasting Hover & Click + Parallax Kursor ---------- */
  const raycaster = new THREE.Raycaster();
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let hoveredId = null;
  let focusedId = 'home';

  const getHit = (clientX, clientY) => {
    const ndc = new THREE.Vector2((clientX / innerWidth) * 2 - 1, -((clientY / innerHeight) * 2 - 1));
    raycaster.setFromCamera(ndc, camera);
    const meshes = interactables.map((it) => it.group);
    const hits = raycaster.intersectObjects(meshes, true);
    return hits[0]?.object?.userData?.hotspotId || null;
  };

  canvas.addEventListener('pointermove', (e) => {
    pointer.tx = (e.clientX / innerWidth) * 2 - 1;
    pointer.ty = -((e.clientY / innerHeight) * 2 - 1);
    const hit = getHit(e.clientX, e.clientY);
    if (hit !== hoveredId) {
      hoveredId = hit;
      canvas.style.cursor = hit ? 'pointer' : 'default';
      onHover?.(hit, e.clientX, e.clientY);
    } else if (hit) {
      onHover?.(hit, e.clientX, e.clientY);
    }
  });

  canvas.addEventListener('click', (e) => {
    const hit = getHit(e.clientX, e.clientY);
    if (hit) {
      focus(hit);
      onSelect?.(hit);
    }
  });

  /* ---------- Kamera Fly-To Sinematik ---------- */
  const camAnim = { px: CAMERA_VIEWS.home.pos[0], py: CAMERA_VIEWS.home.pos[1], pz: CAMERA_VIEWS.home.pos[2], tx: CAMERA_VIEWS.home.target[0], ty: CAMERA_VIEWS.home.target[1], tz: CAMERA_VIEWS.home.target[2] };

  function focus(id = 'home') {
    focusedId = id;
    const v = CAMERA_VIEWS[id] || CAMERA_VIEWS.home;
    const isNarrow = innerWidth <= 760;
    const zBoost = isNarrow && id === 'home' ? 1.55 : isNarrow ? 0.55 : 0;
    gsap.to(camAnim, {
      px: v.pos[0],
      py: v.pos[1],
      pz: v.pos[2] + zBoost,
      tx: v.target[0],
      ty: v.target[1],
      tz: v.target[2],
      duration: 1.15,
      ease: 'power3.inOut',
      overwrite: true,
    });
  }

  function setMood(name = 'bright') {
    const m = MOODS[name] || MOODS.bright;
    paintSky(m.skyTop, m.skyBot);
    const targetBg = new THREE.Color(m.bg);
    gsap.to(scene.background, { r: targetBg.r, g: targetBg.g, b: targetBg.b, duration: 0.9 });
    gsap.to(scene.fog.color, { r: targetBg.r, g: targetBg.g, b: targetBg.b, duration: 0.9 });
    hemi.color.setHex(m.hemiSky);
    hemi.groundColor.setHex(m.hemiGround);
    gsap.to(hemi, { intensity: m.hemiInt, duration: 0.9 });
    sun.color.setHex(m.sunColor);
    gsap.to(sun, { intensity: m.sunInt, duration: 0.9 });
    gsap.to(lampLight, { intensity: m.lampInt, duration: 0.9 });
    beamMat.color.setHex(m.beamColor);
    gsap.to(beamMat, { opacity: m.beamOp, duration: 0.9 });
    bulbMat.emissiveIntensity = name === 'sunset' ? 2.4 : 0.75;
  }

  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    focus(focusedId);
  });

  /* ---------- Render Loop (60fps halus) ---------- */
  let t = 0;
  let lastMonitorDraw = 0;
  let pkgOpen = 0;

  gsap.ticker.add((_, dtMs) => {
    const dt = Math.min(dtMs / 1000, 0.05);
    t += dt;

    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;

    const parallax = focusedId === 'home' ? 0.22 : 0.06;
    camera.position.set(camAnim.px + pointer.x * parallax, camAnim.py + pointer.y * parallax * 0.55, camAnim.pz);
    lookTarget.set(camAnim.tx, camAnim.ty, camAnim.tz);
    camera.lookAt(lookTarget);

    // Hover lift halus pada objek interaktif
    for (const it of interactables) {
      const targetY = it.baseY + (hoveredId === it.id ? 0.032 : 0);
      it.group.position.y += (targetY - it.group.position.y) * 0.14;
    }

    // Miniatur kardus TV terbuka & mengangkat EPS saat di-hover atau difokuskan!
    const wantOpen = hoveredId === 'packaging' || focusedId === 'packaging' ? 1 : 0;
    pkgOpen += (wantOpen - pkgOpen) * 0.1;
    miniFlap.position.y = 0.445 + pkgOpen * 0.16;
    miniFlap.rotation.x = -pkgOpen * 0.55;
    miniEps.position.y = 0.42 + pkgOpen * 0.24;

    // Tanaman bergoyang lembut
    leavesGroup.rotation.z = Math.sin(t * 1.1) * 0.04;
    leavesGroup.rotation.x = Math.cos(t * 0.8) * 0.03;

    // Uap kopi naik perlahan
    for (const sp of steamSprites) {
      const p = (sp.userData.phase + t * 0.22) % 1;
      sp.position.y = 1.03 + p * 0.36;
      sp.position.x = 0.92 + Math.sin(p * 6 + t) * 0.02;
      sp.material.opacity = Math.sin(p * Math.PI) * 0.24;
      const sc = 0.06 + p * 0.08;
      sp.scale.set(sc, sc, 1);
    }

    // Debu sinar matahari
    dust.rotation.y = t * 0.025;
    dust.position.y = Math.sin(t * 0.4) * 0.06;

    // Animasi layar monitor (10fps cukup untuk hemat CPU)
    if (t - lastMonitorDraw > 0.12) {
      lastMonitorDraw = t;
      monitorScreen.draw(t);
    }

    renderer.render(scene, camera);
  });

  focus('home');
  return { focus, setMood };
}
