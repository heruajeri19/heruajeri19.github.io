/* =====================================================================
   desk-scene.js — Tahap 2B: POV Menghadap Jendela Lebar + Taman + Bukit Hijau + Kincir Angin Berputar!
   Dilengkapi PMREM RoomEnvironment (pantulan PBR alami), tirai lembut bergerak,
   awan melayang, sinar matahari, uap kopi, debu cahaya, dan 5 objek interaktif.
   ===================================================================== */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import gsap from 'gsap';
import { kraftTexture, printTexture, epsTexture, energyLabelTexture, spriteTexture } from '../textures.js';

const CAMERA_VIEWS = {
  home: { pos: [0.0, 1.88, 3.15], target: [0.0, 1.38, -2.0] },
  about: { pos: [-1.15, 1.72, 1.55], target: [-1.45, 1.48, -0.55] },
  systems: { pos: [-0.28, 1.46, 1.38], target: [-0.32, 1.32, -0.35] },
  packaging: { pos: [1.38, 1.62, 1.68], target: [1.08, 1.12, -0.1] },
  journey: { pos: [-0.95, 1.62, 1.48], target: [-0.92, 0.92, 0.25] },
  contact: { pos: [0.76, 1.48, 1.58], target: [0.72, 0.98, 0.25] },
};

const MOODS = {
  bright: {
    skyTop: '#4e97d6',
    skyMid: '#94c9ec',
    skyBot: '#f5e8ce',
    fog: 0xc8e0d8,
    hemiSky: 0xfff6e6,
    hemiGround: 0x8f7b62,
    hemiInt: 0.68,
    sunColor: 0xffecc4,
    sunInt: 1.38,
    fillInt: 0.28,
    envInt: 0.34,
    lampInt: 0.25,
    beamColor: 0xfff1c9,
    beamOp: 0.04,
    exposure: 0.92,
    bloomStr: 0.0,
    bloomThresh: 1.45,
    nightOp: 0.0,
    cloudCol: 0xf4efe6,
    cloudEmissive: 0.05,
  },
  sunset: {
    skyTop: '#2c2347',
    skyMid: '#c46359',
    skyBot: '#f2b872',
    fog: 0xb5755e,
    hemiSky: 0xffb885,
    hemiGround: 0x452d24,
    hemiInt: 0.52,
    sunColor: 0xff853d,
    sunInt: 1.15,
    fillInt: 0.2,
    envInt: 0.28,
    lampInt: 2.4,
    beamColor: 0xffa65c,
    beamOp: 0.06,
    exposure: 0.90,
    bloomStr: 0.14,
    bloomThresh: 1.25,
    nightOp: 0.15,
    cloudCol: 0xf0b294,
    cloudEmissive: 0.06,
  },
  night: {
    skyTop: '#090e21',
    skyMid: '#142042',
    skyBot: '#25365c',
    fog: 0x131d36,
    hemiSky: 0x627eb5,
    hemiGround: 0x16141d,
    hemiInt: 0.34,
    sunColor: 0x8fb0eb,
    sunInt: 0.42,
    fillInt: 0.08,
    envInt: 0.16,
    lampInt: 4.8,
    beamColor: 0x8aaae8,
    beamOp: 0.025,
    exposure: 0.94,
    bloomStr: 0.24,
    bloomThresh: 1.12,
    nightOp: 1.0,
    cloudCol: 0x2c3b5e,
    cloudEmissive: 0.0,
  },
};

/* ---------- Tekstur Prosedural ---------- */
function woodTexture(base = '#d4b287', grain = '#b58d5e') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 200; i++) {
    g.fillStyle = i % 2 === 0 ? `${grain}26` : 'rgba(255,248,236,0.12)';
    const y = (i / 200) * 512;
    g.fillRect(0, y, 512, 1 + (i % 4));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function corkboardTexture(cfg) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 360;
  const g = c.getContext('2d');
  g.fillStyle = '#c89e6e';
  g.fillRect(0, 0, 512, 360);
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = i % 2 ? 'rgba(90,56,24,0.08)' : 'rgba(255,235,205,0.09)';
    g.fillRect(Math.random() * 512, Math.random() * 360, 3, 2);
  }
  const note = (x, y, w, h, rot, bg, title, sub) => {
    g.save();
    g.translate(x + w / 2, y + h / 2);
    g.rotate(rot);
    g.fillStyle = 'rgba(27,31,23,0.16)';
    g.fillRect(-w / 2 + 4, -h / 2 + 5, w, h);
    g.fillStyle = bg;
    g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle = '#2f5d50';
    g.beginPath();
    g.arc(0, -h / 2 + 10, 5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1b1f17';
    g.font = '700 22px "Plus Jakarta Sans", sans-serif';
    g.textAlign = 'center';
    g.fillText(title, 0, 4);
    g.fillStyle = '#52574d';
    g.font = '500 13px "Plus Jakarta Sans", sans-serif';
    g.fillText(sub, 0, 26);
    g.restore();
  };
  note(26, 36, 146, 118, -0.04, '#fffdf8', 'Rp 2 Miliar', 'Cost Savings');
  note(184, 30, 146, 118, 0.03, '#f3f7f4', '24 Engineers', 'Part Leader');
  note(342, 40, 146, 118, -0.02, '#fdf6eb', '9 Months', 'Korea HQ');
  note(76, 186, 360, 134, 0.01, '#ffffff', cfg?.name || 'Heru Ajeri Ramadhani', cfg?.role || 'Packaging R&D Engineer');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function createMonitorCanvas() {
  const c = document.createElement('canvas');
  c.width = 860;
  c.height = 420;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  function draw(t) {
    g.fillStyle = '#141923';
    g.fillRect(0, 0, 860, 420);
    // Top macOS-style bar
    g.fillStyle = '#1e2534';
    g.fillRect(0, 0, 860, 38);
    ['#ef4444', '#f59e0b', '#22c55e'].forEach((col, i) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(22 + i * 18, 19, 5, 0, Math.PI * 2);
      g.fill();
    });
    g.fillStyle = 'rgba(255,255,255,0.65)';
    g.font = '600 13px monospace';
    g.fillText('C:\\SYSTEMS  ·  7 LIVE ENGINEERING APPS', 90, 23);

    // Sidebar folder list
    g.fillStyle = '#181f2c';
    g.fillRect(0, 38, 190, 382);
    const items = ['VERIBO · BOM', 'SPECFLOW · App', 'CHECKPULSE · KPI', 'PARTGUARD · Part', 'LAUNCHSYNC · Plan', 'PACKHUB · Tasks', 'ENGDECK · Portal'];
    const activeIdx = Math.floor(t * 0.4) % items.length;
    items.forEach((it, i) => {
      if (i === activeIdx) {
        g.fillStyle = 'rgba(59,130,246,0.28)';
        g.fillRect(12, 54 + i * 46, 166, 36);
      }
      g.fillStyle = i === activeIdx ? '#60a5fa' : '#94a3b8';
      g.fillRect(24, 65 + i * 46, 16, 12);
      g.fillStyle = i === activeIdx ? '#ffffff' : 'rgba(241,245,249,0.72)';
      g.font = '500 14px "Plus Jakarta Sans", sans-serif';
      g.fillText(it, 50, 77 + i * 46);
    });

    // Main animated chart card
    g.fillStyle = '#ffffff';
    g.font = '700 22px "Plus Jakarta Sans", sans-serif';
    g.fillText(items[activeIdx], 220, 82);
    g.fillStyle = '#94a3b8';
    g.font = '500 13px "Plus Jakarta Sans", sans-serif';
    g.fillText('Click monitor to insert disc & launch live system', 220, 108);

    const bars = [0.52, 0.78, 0.64, 0.9, 0.84, 0.95, 0.72, 0.88];
    bars.forEach((b, i) => {
      const wave = Math.sin(t * 1.6 + i * 0.7) * 0.06;
      const h = (b + wave) * 180;
      g.fillStyle = i % 2 === 0 ? '#38bdf8' : '#34d399';
      g.fillRect(225 + i * 74, 360 - h, 44, h);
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
  g.fillStyle = 'rgba(27,31,23,0.14)';
  g.fillRect(254, 0, 4, 340);
  g.fillStyle = '#1b1f17';
  g.font = '700 20px "Plus Jakarta Sans", sans-serif';
  g.fillText('RESUME & JOURNEY', 26, 46);
  const yrs = ['2019 · AutoCAD & PKM', '2022 · B.Eng Unand', '2022 · LG Korea HQ', '2024 · Part Leader', '2025 · Value Innovation'];
  yrs.forEach((y, i) => {
    g.fillStyle = '#2f5d50';
    g.fillRect(28, 76 + i * 44, 8, 8);
    g.fillStyle = '#3b3f36';
    g.font = '500 15px "Plus Jakarta Sans", sans-serif';
    g.fillText(y, 46, 85 + i * 44);
  });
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
  g.fillRect(0, 0, 256, 108);
  g.fillStyle = '#ffffff';
  g.font = '700 22px "Plus Jakarta Sans", sans-serif';
  g.fillText('Let’s Talk', 24, 68);
  ['Email', 'LinkedIn', 'WhatsApp', 'GitHub', 'Instagram'].forEach((r, i) => {
    g.fillStyle = '#ffffff';
    g.fillRect(20, 132 + i * 56, 216, 44);
    g.strokeStyle = 'rgba(27,31,23,0.12)';
    g.strokeRect(20, 132 + i * 56, 216, 44);
    g.fillStyle = '#1b1f17';
    g.font = '600 16px "Plus Jakarta Sans", sans-serif';
    g.fillText(r, 36, 160 + i * 56);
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
  renderer.toneMappingExposure = MOODS.bright.exposure;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(MOODS.bright.fog, 14, 46);

  // PMREM RoomEnvironment agar logam, kaca, keramik & kayu memantulkan cahaya studio alami!
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = MOODS.bright.envInt;

  const getAdaptiveFov = () => {
    const aspect = innerWidth / Math.max(1, innerHeight);
    if (aspect < 0.72) return 66;
    if (aspect < 1.0) return 56;
    return 44;
  };
  const camera = new THREE.PerspectiveCamera(getAdaptiveFov(), innerWidth / innerHeight, 0.1, 80);
  camera.position.set(...CAMERA_VIEWS.home.pos);
  const lookTarget = new THREE.Vector3(...CAMERA_VIEWS.home.target);
  camera.lookAt(lookTarget);

  /* ---------- Tahap 4: Selective Cinematic Bloom Post-Processing (HDR-only, anti overexposed!) ---------- */
  let useComposer = innerWidth > 680;
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), MOODS.bright.bloomStr, 0.45, MOODS.bright.bloomThresh);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  /* ---------- Langit Gradasi (Sky Backdrop) ---------- */
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 512;
  skyCanvas.height = 512;
  const skyG = skyCanvas.getContext('2d');
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  function paintSky(top, mid, bot) {
    const gr = skyG.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, top);
    gr.addColorStop(0.55, mid);
    gr.addColorStop(1, bot);
    skyG.fillStyle = gr;
    skyG.fillRect(0, 0, 512, 512);
    skyTex.needsUpdate = true;
  }
  paintSky(MOODS.bright.skyTop, MOODS.bright.skyMid, MOODS.bright.skyBot);
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(52, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }),
  );
  scene.add(skyDome);

  /* ---------- Pencahayaan Cozy Bright & Lo-Fi ---------- */
  const hemi = new THREE.HemisphereLight(MOODS.bright.hemiSky, MOODS.bright.hemiGround, MOODS.bright.hemiInt);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(MOODS.bright.sunColor, MOODS.bright.sunInt);
  sun.position.set(5.5, 7.5, -8.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 28;
  sun.shadow.camera.left = -5;
  sun.shadow.camera.right = 5;
  sun.shadow.camera.top = 5;
  sun.shadow.camera.bottom = -3;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const interiorFill = new THREE.DirectionalLight(0xfff0d6, MOODS.bright.fillInt);
  interiorFill.position.set(-2.5, 3.2, 4.0);
  scene.add(interiorFill);

  const lampLight = new THREE.PointLight(0xffbe6b, MOODS.bright.lampInt, 5.2, 1.8);
  lampLight.position.set(-1.35, 1.46, -0.2);
  scene.add(lampLight);

  /* =====================================================================
     DUNIA LUAR JENDELA: TAMAN + BUKIT HIJAU BERLAPIS + KINCIR ANGIN + AWAN
     ===================================================================== */
  const outside = new THREE.Group();
  scene.add(outside);

  // 1. Halaman taman dekat jendela (rumput hangat + jalur batu)
  const gardenGround = new THREE.Mesh(
    new THREE.PlaneGeometry(50, 26),
    new THREE.MeshStandardMaterial({ color: 0x8db86c, roughness: 0.95 }),
  );
  gardenGround.rotation.x = -Math.PI / 2;
  gardenGround.position.set(0, -0.15, -14);
  gardenGround.receiveShadow = true;
  outside.add(gardenGround);

  // 2. Tiga lapis bukit hijau bergelombang (Ghibli / Lo-Fi rolling hills)
  function makeHill(width, depth, height, color, x, y, z, seed = 1) {
    const geo = new THREE.PlaneGeometry(width, depth, 48, 24);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const bump =
        Math.sin(vx * 0.24 + seed) * Math.cos(vz * 0.22 + seed) * height * 0.55 +
        Math.cos(vx * 0.11 - seed * 1.3) * height * 0.45;
      const edgeFade = Math.max(0, 1 - Math.abs(vz) / (depth * 0.52));
      pos.setY(i, Math.max(0, (bump + height * 0.5) * edgeFade));
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.94, flatShading: false }));
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    return mesh;
  }
  outside.add(makeHill(28, 12, 2.4, 0x7cb060, -2.5, -0.2, -11.5, 1.2));
  outside.add(makeHill(38, 16, 4.4, 0x5c9653, 3.2, -0.3, -18.5, 2.7));
  outside.add(makeHill(52, 20, 6.8, 0x457b4e, -1.0, -0.4, -27.0, 4.1));

  // 3. Pepohonan & semak taman yang bergoyang lembut
  const gardenTrees = [];
  function makeTree(x, z, scale = 1, color = 0x548c4d) {
    const g = new THREE.Group();
    g.position.set(x, -0.15, z);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11 * scale, 0.16 * scale, 1.2 * scale, 10),
      new THREE.MeshStandardMaterial({ color: 0x7a5438, roughness: 0.9 }),
    );
    trunk.position.y = 0.6 * scale;
    const crown = new THREE.Group();
    crown.position.y = 1.35 * scale;
    const cMat = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
    for (const [cx, cy, cz, r] of [[0, 0.2, 0, 0.72], [-0.42, -0.05, 0.2, 0.52], [0.42, -0.02, -0.15, 0.56], [0.05, 0.55, 0.1, 0.48]]) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r * scale, 2), cMat);
      b.position.set(cx * scale, cy * scale, cz * scale);
      crown.add(b);
    }
    g.add(trunk, crown);
    outside.add(g);
    gardenTrees.push({ crown, phase: x * 0.7 });
  }
  makeTree(-4.2, -5.2, 1.05, 0x568f4f);
  makeTree(-2.4, -7.2, 0.85, 0x6ba35c);
  makeTree(3.8, -5.8, 1.12, 0x4f864a);
  makeTree(5.6, -8.5, 0.95, 0x629957);
  makeTree(-5.8, -9.8, 1.25, 0x4a7f47);

  // Semak bunga kecil di halaman dekat jendela
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x6ca459, roughness: 0.9 });
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xfff0b8, roughness: 0.7 });
  for (const [bx, bz, s] of [[-1.6, -3.8, 0.55], [0.8, -4.4, 0.48], [2.4, -3.6, 0.62], [-3.0, -4.1, 0.5]]) {
    const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), bushMat);
    bush.scale.set(1.3, 0.75, 1.0);
    bush.position.set(bx, 0.1, bz);
    outside.add(bush);
    for (let f = 0; f < 3; f++) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), flowerMat);
      fl.position.set(bx + (f - 1) * 0.22, 0.38, bz + 0.25);
      outside.add(fl);
    }
  }

  // 4. KINCIR ANGIN 3D DI ATAS BUKIT HIJAU (Proporsi Ramping + Jendela Hangat saat Malam)
  const windmill = new THREE.Group();
  windmill.position.set(2.85, 1.75, -13.5);
  windmill.rotation.y = -0.25;
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xe6ddd0, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xa64e36, roughness: 0.72 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2d7c5, roughness: 0.65 });
  const woodTrim = new THREE.MeshStandardMaterial({ color: 0x6b472d, roughness: 0.82 });
  const wmWinMat = new THREE.MeshStandardMaterial({ color: 0xffd78a, emissive: 0xffb347, emissiveIntensity: 0.0, roughness: 0.3 });

  const wmTower = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 2.75, 20), towerMat);
  wmTower.position.y = 1.375;
  const wmCap = new THREE.Mesh(new THREE.ConeGeometry(0.39, 0.72, 20), roofMat);
  wmCap.position.y = 3.05;
  const wmDoor = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.44, 0.08, 3, 0.02), woodTrim);
  wmDoor.position.set(0, 0.24, 0.49);
  const wmWin = new THREE.Mesh(new THREE.CircleGeometry(0.11, 14), wmWinMat);
  wmWin.position.set(0, 1.42, 0.41);

  // Rotor + 4 bilah kincir angin ramping klasik
  const rotor = new THREE.Group();
  rotor.position.set(0, 2.48, 0.35);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.22, 16), woodTrim);
  hub.rotation.x = Math.PI / 2;
  rotor.add(hub);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(new RoundedBoxGeometry(0.045, 1.62, 0.036, 2, 0.008), woodTrim);
    spar.position.y = 0.81;
    const sail = new THREE.Mesh(new RoundedBoxGeometry(0.24, 1.24, 0.014, 2, 0.005), bladeMat);
    sail.position.set(0.13, 0.96, 0.01);
    sail.rotation.y = 0.14;
    arm.add(spar, sail);
    rotor.add(arm);
  }
  windmill.add(wmTower, wmCap, wmDoor, wmWin, rotor);
  outside.add(windmill);

  // Kincir angin kedua lebih jauh di bukit kiri untuk kedalaman lanskap
  const windmill2 = windmill.clone();
  windmill2.position.set(-4.6, 2.85, -21.0);
  windmill2.scale.setScalar(0.82);
  windmill2.rotation.y = 0.22;
  const rotor2 = windmill2.children[4];
  outside.add(windmill2);

  // 5. Awan lembut + Langit Malam (Bulan, Bintang Berkelip & Kunang-kunang di Taman!)
  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: MOODS.bright.cloudCol, roughness: 0.95, emissive: 0xfff5e4, emissiveIntensity: MOODS.bright.cloudEmissive });
  for (let i = 0; i < 7; i++) {
    const cl = new THREE.Group();
    for (const [cx, cy, cz, r] of [[0, 0, 0, 0.95], [-0.85, -0.15, 0.1, 0.68], [0.85, -0.1, -0.1, 0.72], [0.2, 0.35, 0, 0.62]]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
      puff.scale.set(1.3, 0.72, 0.85);
      puff.position.set(cx, cy, cz);
      cl.add(puff);
    }
    cl.position.set(-16 + i * 5.6, 6.2 + (i % 3) * 1.1, -24 - (i % 2) * 6);
    outside.add(cl);
    clouds.push(cl);
  }

  // Bulan & Bintang & Kunang-kunang (muncul mulus saat mode Night!)
  const moonMat = new THREE.MeshBasicMaterial({ color: 0xfff2cc, transparent: true, opacity: 0, fog: false });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.95, 24, 24), moonMat);
  moon.position.set(-3.2, 7.6, -32);
  outside.add(moon);

  const starCount = 140;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 44;
    starPos[i * 3 + 1] = 3.2 + Math.random() * 14;
    starPos[i * 3 + 2] = -26 - Math.random() * 14;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xfff4d6, size: 0.14, transparent: true, opacity: 0, fog: false, depthWrite: false });
  const stars = new THREE.Points(starGeo, starMat);
  outside.add(stars);

  const fireflyCount = 26;
  const ffPos = new Float32Array(fireflyCount * 3);
  const ffBase = [];
  for (let i = 0; i < fireflyCount; i++) {
    const x = (Math.random() - 0.5) * 9;
    const y = 0.5 + Math.random() * 1.9;
    const z = -3.4 - Math.random() * 5.5;
    ffPos[i * 3] = x;
    ffPos[i * 3 + 1] = y;
    ffPos[i * 3 + 2] = z;
    ffBase.push({ x, y, z, ph: Math.random() * Math.PI * 2 });
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const fireflyMat = new THREE.PointsMaterial({ color: 0xffe07d, size: 0.09, transparent: true, opacity: 0, depthWrite: false });
  const fireflies = new THREE.Points(ffGeo, fireflyMat);
  outside.add(fireflies);

  /* =====================================================================
     INTERIOR RUANG KERJA: DINDING HANGAT + KUSEN KAYU BULAT + TIRAI BERLIPAT + MEJA ROUNDED
     ===================================================================== */
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xd9cebc, roughness: 0.92 });
  const oakTex = woodTexture('#b68b5e', '#8f663e');
  const deskMatWood = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.52 });
  const sillMat = new THREE.MeshStandardMaterial({ color: 0x8f6743, roughness: 0.58 });

  // Lantai kayu dalam ruangan
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 8), new THREE.MeshStandardMaterial({ map: woodTexture('#a37b54', '#7e5a39'), roughness: 0.78 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 2.2);
  floor.receiveShadow = true;
  scene.add(floor);

  // Dinding depan dengan bukaan jendela panoramik lebar (4.2m x 2.1m!)
  const wallZ = -1.05;
  const wallBottom = new THREE.Mesh(new THREE.BoxGeometry(10, 1.05, 0.24), wallMat);
  wallBottom.position.set(0, 0.525, wallZ);
  const wallTop = new THREE.Mesh(new THREE.BoxGeometry(10, 1.8, 0.24), wallMat);
  wallTop.position.set(0, 4.05, wallZ);
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.2, 0.24), wallMat);
  wallLeft.position.set(-3.6, 2.1, wallZ);
  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.2, 0.24), wallMat);
  wallRight.position.set(3.6, 2.1, wallZ);
  scene.add(wallBottom, wallTop, wallLeft, wallRight);

  // Kusen & sill kayu hangat bertepi bulat (tidak kotak kaku!)
  const sill = new THREE.Mesh(new RoundedBoxGeometry(4.42, 0.085, 0.36, 4, 0.022), sillMat);
  sill.position.set(0, 1.06, wallZ + 0.05);
  const topTrim = new THREE.Mesh(new RoundedBoxGeometry(4.42, 0.085, 0.32, 4, 0.022), sillMat);
  topTrim.position.set(0, 3.16, wallZ + 0.02);
  const mullionL = new THREE.Mesh(new RoundedBoxGeometry(0.055, 2.1, 0.14, 3, 0.015), sillMat);
  mullionL.position.set(-0.75, 2.1, wallZ);
  const mullionR = new THREE.Mesh(new RoundedBoxGeometry(0.055, 2.1, 0.14, 3, 0.015), sillMat);
  mullionR.position.set(0.75, 2.1, wallZ);
  scene.add(sill, topTrim, mullionL, mullionR);

  // Tirai linen berlipat (pleated fabric geometry, bukan papan rata!)
  const makePleatedCurtain = () => {
    const geo = new THREE.PlaneGeometry(0.78, 2.28, 18, 12);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      p.setZ(i, Math.sin(x * 22) * 0.036 + Math.cos(y * 1.4) * 0.012);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const curtainMat = new THREE.MeshStandardMaterial({ color: 0xc9beaa, roughness: 0.94, transparent: true, opacity: 0.88, side: THREE.DoubleSide });
  const curtainL = new THREE.Mesh(makePleatedCurtain(), curtainMat);
  curtainL.position.set(-1.82, 2.12, wallZ + 0.18);
  const curtainR = new THREE.Mesh(makePleatedCurtain(), curtainMat);
  curtainR.position.set(1.82, 2.12, wallZ + 0.18);
  scene.add(curtainL, curtainR);

  // Berkas sinar matahari / bulan halus masuk ke meja
  const beamMat = new THREE.MeshBasicMaterial({ color: MOODS.bright.beamColor, transparent: true, opacity: MOODS.bright.beamOp, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4), beamMat);
  beam.position.set(0.2, 1.65, -0.2);
  beam.rotation.set(0.55, 0.18, 0.12);
  scene.add(beam);

  // Meja Oak bertepi bulat halus (RoundedBoxGeometry)
  const deskTop = new THREE.Mesh(new RoundedBoxGeometry(3.45, 0.075, 1.32, 5, 0.022), deskMatWood);
  deskTop.position.set(0, 0.86, -0.08);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  scene.add(deskTop);
  for (const [lx, lz] of [[-1.55, -0.58], [1.55, -0.58], [-1.55, 0.44], [1.55, 0.44]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.84, 18), deskMatWood);
    leg.position.set(lx, 0.42, lz);
    leg.castShadow = true;
    scene.add(leg);
  }
  const matMesh = new THREE.Mesh(new RoundedBoxGeometry(1.85, 0.008, 0.66, 3, 0.004), new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.94 }));
  matMesh.position.set(-0.08, 0.902, 0.08);
  matMesh.receiveShadow = true;
  scene.add(matMesh);

  // Lampu meja sage di kiri + Tanaman pot terakota di kanan
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-1.46, 0.9, -0.32);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.03, 24), new THREE.MeshStandardMaterial({ color: 0x4a7c59, roughness: 0.42, metalness: 0.15 }));
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.56, 12), new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.32, metalness: 0.45 }));
  lampPole.position.y = 0.29;
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.18, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x4a7c59, roughness: 0.4, side: THREE.DoubleSide }));
  lampShade.position.set(0.06, 0.54, 0.04);
  lampShade.rotation.z = -0.35;
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff3d1, emissive: 0xffd280, emissiveIntensity: 0.8 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), bulbMat);
  bulb.position.set(0.05, 0.5, 0.04);
  lampGroup.add(lampBase, lampPole, lampShade, bulb);
  scene.add(lampGroup);

  const plantGroup = new THREE.Group();
  plantGroup.position.set(1.48, 0.9, -0.44);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.18, 20), new THREE.MeshStandardMaterial({ color: 0xc97452, roughness: 0.85 }));
  pot.position.y = 0.09;
  const leavesGroup = new THREE.Group();
  leavesGroup.position.y = 0.17;
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f7d58, roughness: 0.62, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), leafMat);
    leaf.scale.set(0.55, 1.45, 0.16);
    leaf.position.set(Math.cos(a) * 0.085, 0.1 + (i % 2) * 0.05, Math.sin(a) * 0.085);
    leaf.rotation.set(Math.sin(a) * 0.5, -a, -Math.cos(a) * 0.5);
    leavesGroup.add(leaf);
  }
  plantGroup.add(pot, leavesGroup);
  scene.add(plantGroup);

  /* =====================================================================
     5 OBJEK INTERAKTIF DI MEJA (Membiarkan Pemandangan Jendela Tetap Lega!)
     ===================================================================== */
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

  // [1] ABOUT: Papan Corkboard Stand bertepi bulat di kiri meja
  const aboutGroup = new THREE.Group();
  aboutGroup.position.set(-1.42, 1.38, -0.62);
  aboutGroup.rotation.y = 0.45;
  const boardFrame = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.58, 0.04, 4, 0.015), sillMat);
  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.50), new THREE.MeshStandardMaterial({ map: corkboardTexture(config), roughness: 0.88 }));
  boardFace.position.z = 0.022;
  aboutGroup.add(boardFrame, boardFace);
  scene.add(aboutGroup);
  register('about', aboutGroup, 1.38);

  // [2] SYSTEMS: Monitor + Slotted Disc Player Drive + Keyboard + Mouse
  const sysGroup = new THREE.Group();
  sysGroup.position.set(-0.32, 0.9, -0.34);
  const alumMat = new THREE.MeshStandardMaterial({ color: 0xd8d5cf, roughness: 0.28, metalness: 0.65 });
  const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.016, 0.2), alumMat);
  standBase.position.y = 0.008;
  const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.24, 0.036), alumMat);
  standNeck.position.set(0, 0.13, -0.04);
  const monitorBody = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.54, 0.04), new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.38, metalness: 0.45 }));
  monitorBody.position.set(0, 0.46, 0);
  const monitorScreen = createMonitorCanvas();
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.13, 0.49), new THREE.MeshBasicMaterial({ map: monitorScreen.tex }));
  screenMesh.position.set(0, 0.46, 0.022);

  // Mini Slotted Optical Disc Player Drive di bawah kanan monitor!
  const driveBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.036, 0.24), alumMat);
  driveBody.position.set(0.46, 0.018, 0.06);
  const driveSlot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.006, 0.006), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  driveSlot.position.set(0.46, 0.022, 0.181);
  const driveLed = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
  driveLed.position.set(0.58, 0.022, 0.181);

  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.022, 0.19), new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.72 }));
  kb.position.set(-0.06, 0.015, 0.36);
  const keyAccent = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.01, 0.038), new THREE.MeshStandardMaterial({ color: 0xc97452, roughness: 0.65 }));
  keyAccent.position.set(0.14, 0.03, 0.4);
  const mouse = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.042, 6, 12), new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.42 }));
  mouse.rotation.x = Math.PI / 2;
  mouse.scale.set(1, 1, 0.6);
  mouse.position.set(0.32, 0.018, 0.37);

  sysGroup.add(standBase, standNeck, monitorBody, screenMesh, driveBody, driveSlot, driveLed, kb, keyAccent, mouse);
  scene.add(sysGroup);
  register('systems', sysGroup, 0.9);

  // [3] PACKAGING: Prototipe Miniatur Kardus TV + EPS + Label Energi (di kanan meja)
  const pkgGroup = new THREE.Group();
  pkgGroup.position.set(1.08, 0.9, -0.06);
  pkgGroup.rotation.y = -0.45;
  const kraftMat = new THREE.MeshStandardMaterial({ map: kraftTexture(), roughness: 0.85 });
  const frontPrintMat = new THREE.MeshStandardMaterial({ map: printTexture(config), roughness: 0.8 });
  const miniBody = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.41, 0.17), [kraftMat, kraftMat, kraftMat, kraftMat, frontPrintMat, kraftMat]);
  miniBody.position.y = 0.205;
  const miniFlap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.014, 0.17), kraftMat);
  miniFlap.position.set(0, 0.415, 0);
  const miniEps = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.075, 0.13), new THREE.MeshStandardMaterial({ map: epsTexture(), roughness: 0.95 }));
  miniEps.position.set(0, 0.39, 0);
  const miniLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.15), new THREE.MeshStandardMaterial({ map: energyLabelTexture(), roughness: 0.35 }));
  miniLabel.position.set(0.17, 0.22, 0.087);
  pkgGroup.add(miniBody, miniFlap, miniEps, miniLabel);
  scene.add(pkgGroup);
  register('packaging', pkgGroup, 0.9);

  // [4] JOURNEY & CV: Sketchbook / Binder Terbuka bertepi halus + Pena
  const journeyGroup = new THREE.Group();
  journeyGroup.position.set(-1.02, 0.905, 0.22);
  journeyGroup.rotation.y = 0.22;
  const cover = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.02, 0.36, 3, 0.007), new THREE.MeshStandardMaterial({ color: 0x82511a, roughness: 0.78 }));
  cover.position.y = 0.01;
  const paperSide = new THREE.MeshStandardMaterial({ color: 0xf4efe4 });
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.024, 0.33), [paperSide, paperSide, new THREE.MeshStandardMaterial({ map: sketchbookTexture(), roughness: 0.78 }), paperSide, paperSide, paperSide]);
  pages.position.y = 0.02;
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 12), new THREE.MeshStandardMaterial({ color: 0x2f5d50, roughness: 0.35, metalness: 0.2 }));
  pen.rotation.z = Math.PI / 2;
  pen.rotation.y = 0.3;
  pen.position.set(0.22, 0.038, 0.11);
  journeyGroup.add(cover, pages, pen);
  scene.add(journeyGroup);
  register('journey', journeyGroup, 0.905);

  // [5] CONTACT: Smartphone di Stand Kayu + Mug Kopi Beruap
  const contactGroup = new THREE.Group();
  contactGroup.position.set(0.72, 0.9, 0.25);
  const dock = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.028, 0.1), deskMatWood);
  dock.position.set(-0.08, 0.014, 0);
  const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.21, 0.015), new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.3, metalness: 0.65 }));
  phoneBody.position.set(-0.08, 0.115, -0.01);
  phoneBody.rotation.x = -0.22;
  const phoneScr = new THREE.Mesh(new THREE.PlaneGeometry(0.102, 0.192), new THREE.MeshBasicMaterial({ map: phoneScreenTexture() }));
  phoneScr.position.set(-0.08, 0.115, -0.001);
  phoneScr.rotation.x = -0.22;

  const mugMat = new THREE.MeshStandardMaterial({ color: 0xeae3d7, roughness: 0.35, metalness: 0.05 });
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.054, 0.115, 22), mugMat);
  mug.position.set(0.15, 0.058, 0.04);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.052, 18), new THREE.MeshStandardMaterial({ color: 0x4b2e1b, roughness: 0.2 }));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.set(0.15, 0.113, 0.04);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.009, 8, 16, Math.PI), mugMat);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.21, 0.06, 0.04);
  contactGroup.add(dock, phoneBody, phoneScr, mug, coffee, handle);
  scene.add(contactGroup);
  register('contact', contactGroup, 0.9);

  /* =====================================================================
     TAHAP 3 & 4: LOAD 8 MODEL STUDIO (.GLB SCULTA) + SOFT CONTACT SHADOWS
     ===================================================================== */
  // Soft Contact Shadows di permukaan meja oak agar semua objek menempel solid
  const contactShadowTex = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 6, 64, 64, 60);
    gr.addColorStop(0, 'rgba(18, 16, 12, 0.42)');
    gr.addColorStop(0.55, 'rgba(18, 16, 12, 0.18)');
    gr.addColorStop(1, 'rgba(18, 16, 12, 0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const shadowMat = new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false });
  const addContactShadow = (x, z, sx, sz) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), shadowMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.901, z);
    scene.add(m);
  };
  addContactShadow(-1.46, -0.32, 0.34, 0.34); // Lampu
  addContactShadow(-0.32, -0.34, 0.56, 0.32); // Monitor stand
  addContactShadow(0.14, -0.28, 0.44, 0.34);  // Disc drive
  addContactShadow(-0.38, 0.02, 0.68, 0.28);  // Keyboard
  addContactShadow(0.0, 0.03, 0.16, 0.2);     // Mouse
  addContactShadow(1.08, -0.06, 0.72, 0.36);  // Kardus TV
  addContactShadow(-1.02, 0.22, 0.68, 0.46);  // Sketchbook
  addContactShadow(0.64, 0.25, 0.24, 0.2);    // Phone dock
  addContactShadow(0.87, 0.29, 0.22, 0.22);   // Mug kopi
  addContactShadow(1.48, -0.44, 0.34, 0.34);  // Pot tanaman

  const gltfLoader = new GLTFLoader();
  let glbPlantRoot = null;
  let glbDiscMesh = null;
  let glbDiscBaseZ = 0;

  function loadHeroGLB(url, { parent, replace = [], pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, hotspotId = null, onLoaded = null }) {
    gltfLoader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        root.position.set(...pos);
        root.rotation.set(...rot);
        root.scale.setScalar(scale);
        root.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (hotspotId) obj.userData.hotspotId = hotspotId;
          }
        });
        replace.forEach((m) => parent.remove(m));
        parent.add(root);
        onLoaded?.(root);
      },
      undefined,
      () => {},
    );
  }

  // 1. Lampu Arsitek Sage & Brass
  loadHeroGLB('models/desk-lamp.glb', {
    parent: lampGroup,
    replace: [lampBase, lampPole, lampShade, bulb],
    pos: [0, 0, 0],
    rot: [0, 0.35, 0],
  });

  // 2. Tanaman Pot Terakota + Saucer + Daun Berlapis
  loadHeroGLB('models/potted-plant.glb', {
    parent: plantGroup,
    replace: [pot, leavesGroup],
    pos: [0, 0, 0],
    onLoaded: (root) => { glbPlantRoot = root; },
  });

  // 3. CNC Aluminum Optical Disc Drive + Peeking Disc (animasi masuk slot!)
  loadHeroGLB('models/disc-drive.glb', {
    parent: sysGroup,
    replace: [driveBody, driveSlot, driveLed],
    pos: [0.46, 0, 0.06],
    hotspotId: 'systems',
    onLoaded: (root) => {
      root.traverse((o) => {
        if (o.isMesh && /disc/i.test(o.name)) {
          glbDiscMesh = o;
          glbDiscBaseZ = o.position.z;
        }
      });
    },
  });

  // 4. Mechanical Keyboard 75% (Individual Beveled Keycaps + Brass Knob)
  loadHeroGLB('models/mech-keyboard.glb', {
    parent: sysGroup,
    replace: [kb, keyAccent],
    pos: [-0.06, 0, 0.36],
    hotspotId: 'systems',
  });

  // 5. Artisan Ceramic Coffee Mug + Cork Coaster
  loadHeroGLB('models/coffee-mug.glb', {
    parent: contactGroup,
    replace: [mug, coffee, handle],
    pos: [0.15, 0, 0.04],
    rot: [0, -0.5, 0],
    hotspotId: 'contact',
  });

  // 6. Slim Studio Monitor Frame + CNC Aluminum Stand
  loadHeroGLB('models/monitor-frame.glb', {
    parent: sysGroup,
    replace: [standBase, standNeck, monitorBody],
    pos: [0, 0, 0],
    hotspotId: 'systems',
  });

  // 7. Sculpted Ergonomic Wireless Mouse + Brass Wheel
  loadHeroGLB('models/ergo-mouse.glb', {
    parent: sysGroup,
    replace: [mouse],
    pos: [0.32, 0, 0.37],
    hotspotId: 'systems',
  });

  // 8. Walnut Phone Dock + Brushed Titanium Smartphone Frame
  loadHeroGLB('models/phone-dock.glb', {
    parent: contactGroup,
    replace: [dock, phoneBody],
    pos: [-0.08, 0, -0.008],
    hotspotId: 'contact',
  });

  function triggerDiscInsert(inserted = true) {
    if (!glbDiscMesh) return;
    gsap.to(glbDiscMesh.position, {
      z: inserted ? glbDiscBaseZ - 0.085 : glbDiscBaseZ,
      duration: 0.72,
      ease: 'power3.inOut',
      overwrite: true,
    });
    gsap.to(glbDiscMesh.rotation, {
      y: glbDiscMesh.rotation.y + (inserted ? Math.PI * 3 : -Math.PI * 2),
      duration: 0.85,
      ease: 'power2.out',
    });
  }

  // Uap kopi halus & debu emas di sinar jendela
  const steamTex = spriteTexture();
  const steamSprites = [];
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }));
    sp.scale.set(0.085, 0.085, 1);
    sp.position.set(0.87, 1.04 + i * 0.06, 0.29);
    sp.userData.phase = i / 6;
    scene.add(sp);
    steamSprites.push(sp);
  }

  const dustCount = 80;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 4.2;
    dustPos[i * 3 + 1] = 0.9 + Math.random() * 2.1;
    dustPos[i * 3 + 2] = -0.9 + Math.random() * 2.2;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffe8b6, size: 0.042, map: steamTex, transparent: true, opacity: 0.5, depthWrite: false }));
  scene.add(dust);

  /* ---------- Interaksi Raycasting + Touch Pinch Zoom / Pan + Kamera Fly-To ---------- */
  const raycaster = new THREE.Raycaster();
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const userCam = { zoom: 0, panX: 0 };
  let hoveredId = null;
  let focusedId = 'home';

  const getHit = (clientX, clientY) => {
    const ndc = new THREE.Vector2((clientX / innerWidth) * 2 - 1, -((clientY / innerHeight) * 2 - 1));
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(interactables.map((it) => it.group), true);
    return hits[0]?.object?.userData?.hotspotId || null;
  };

  // Multi-touch pinch-to-zoom & 1-finger drag pan (HP) + mouse wheel zoom (Desktop)
  const activeTouches = new Map();
  let pinchStartDist = 0;
  let pinchStartZoom = 0;
  let dragStartX = 0;
  let dragStartPan = 0;
  let movedDistance = 0;

  canvas.addEventListener('pointerdown', (e) => {
    activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    movedDistance = 0;
    if (activeTouches.size === 1) {
      dragStartX = e.clientX;
      dragStartPan = userCam.panX;
    } else if (activeTouches.size === 2) {
      const pts = [...activeTouches.values()];
      pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartZoom = userCam.zoom;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (activeTouches.has(e.pointerId)) {
      const prev = activeTouches.get(e.pointerId);
      movedDistance += Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
      activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activeTouches.size === 2 && pinchStartDist > 10) {
        const pts = [...activeTouches.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const delta = (pinchStartDist - dist) * 0.012;
        userCam.zoom = THREE.MathUtils.clamp(pinchStartZoom + delta, -0.9, 2.8);
        return;
      }
      if (activeTouches.size === 1 && e.pointerType === 'touch' && movedDistance > 8) {
        const dx = (e.clientX - dragStartX) / Math.max(240, innerWidth);
        userCam.panX = THREE.MathUtils.clamp(dragStartPan - dx * 2.4, -1.35, 1.35);
        return;
      }
    }

    if (e.pointerType !== 'touch') {
      pointer.tx = (e.clientX / innerWidth) * 2 - 1;
      pointer.ty = -((e.clientY / innerHeight) * 2 - 1);
      const hit = getHit(e.clientX, e.clientY);
      if (hit !== hoveredId) {
        hoveredId = hit;
        canvas.style.cursor = hit ? 'pointer' : 'default';
        onHover?.(hit, e.clientX, e.clientY, true);
      } else if (hit) {
        onHover?.(hit, e.clientX, e.clientY, false);
      }
    }
  });

  const endPointer = (e) => {
    activeTouches.delete(e.pointerId);
    if (activeTouches.size < 2) pinchStartDist = 0;
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener('wheel', (e) => {
    userCam.zoom = THREE.MathUtils.clamp(userCam.zoom + e.deltaY * 0.0022, -0.9, 2.8);
  }, { passive: true });

  canvas.addEventListener('click', (e) => {
    if (movedDistance > 12) return;
    const hit = getHit(e.clientX, e.clientY);
    if (hit) {
      focus(hit);
      onSelect?.(hit);
    }
  });

  const camAnim = { px: CAMERA_VIEWS.home.pos[0], py: CAMERA_VIEWS.home.pos[1], pz: CAMERA_VIEWS.home.pos[2], tx: CAMERA_VIEWS.home.target[0], ty: CAMERA_VIEWS.home.target[1], tz: CAMERA_VIEWS.home.target[2] };

  function focus(id = 'home') {
    focusedId = id;
    const v = CAMERA_VIEWS[id] || CAMERA_VIEWS.home;
    const aspect = innerWidth / Math.max(1, innerHeight);
    const isPortrait = aspect < 0.8;
    const zBoost = isPortrait && id === 'home' ? 2.35 : isPortrait ? 0.95 : innerWidth <= 760 ? 1.15 : 0;
    gsap.to(userCam, { zoom: 0, panX: 0, duration: 0.7, ease: 'power2.out' });
    gsap.to(camAnim, {
      px: v.pos[0],
      py: v.pos[1] + (isPortrait && id === 'home' ? 0.18 : 0),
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
    paintSky(m.skyTop, m.skyMid, m.skyBot);
    const targetFog = new THREE.Color(m.fog);
    gsap.to(scene.fog.color, { r: targetFog.r, g: targetFog.g, b: targetFog.b, duration: 0.9 });
    hemi.color.setHex(m.hemiSky);
    hemi.groundColor.setHex(m.hemiGround);
    gsap.to(hemi, { intensity: m.hemiInt, duration: 0.9 });
    sun.color.setHex(m.sunColor);
    gsap.to(sun, { intensity: m.sunInt, duration: 0.9 });
    gsap.to(interiorFill, { intensity: m.fillInt, duration: 0.9 });
    gsap.to(scene, { environmentIntensity: m.envInt, duration: 0.9 });
    gsap.to(lampLight, { intensity: m.lampInt, duration: 0.9 });
    beamMat.color.setHex(m.beamColor);
    gsap.to(beamMat, { opacity: m.beamOp, duration: 0.9 });
    bulbMat.emissiveIntensity = name === 'night' ? 3.2 : name === 'sunset' ? 2.1 : 0.6;
    wmWinMat.emissiveIntensity = name === 'night' ? 2.4 : name === 'sunset' ? 0.9 : 0.0;
    cloudMat.color.setHex(m.cloudCol);
    cloudMat.emissiveIntensity = m.cloudEmissive;
    gsap.to(moonMat, { opacity: m.nightOp, duration: 0.9 });
    gsap.to(starMat, { opacity: m.nightOp * 0.92, duration: 0.9 });
    gsap.to(fireflyMat, { opacity: m.nightOp * 0.85, duration: 0.9 });
    renderer.toneMappingExposure = m.exposure;
    gsap.to(bloomPass, {
      strength: m.bloomStr,
      threshold: m.bloomThresh,
      duration: 0.9,
    });
  }

  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
    useComposer = innerWidth > 680;
    camera.fov = getAdaptiveFov();
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    focus(focusedId);
  });

  /* ---------- Render Loop ---------- */
  let t = 0;
  let lastMonitorDraw = 0;
  let pkgOpen = 0;

  gsap.ticker.add((_, dtMs) => {
    const dt = Math.min(dtMs / 1000, 0.05);
    t += dt;

    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;

    const parallax = focusedId === 'home' ? 0.24 : 0.06;
    camera.position.set(
      camAnim.px + pointer.x * parallax + userCam.panX,
      camAnim.py + pointer.y * parallax * 0.55,
      camAnim.pz + userCam.zoom,
    );
    lookTarget.set(camAnim.tx + userCam.panX * 0.85, camAnim.ty, camAnim.tz);
    camera.lookAt(lookTarget);

    // Hover lift halus
    for (const it of interactables) {
      const targetY = it.baseY + (hoveredId === it.id ? 0.032 : 0);
      it.group.position.y += (targetY - it.group.position.y) * 0.14;
    }

    // Miniatur kardus TV terbuka saat hover/fokus
    const wantOpen = hoveredId === 'packaging' || focusedId === 'packaging' ? 1 : 0;
    pkgOpen += (wantOpen - pkgOpen) * 0.1;
    miniFlap.position.y = 0.415 + pkgOpen * 0.15;
    miniFlap.rotation.x = -pkgOpen * 0.55;
    miniEps.position.y = 0.39 + pkgOpen * 0.22;

    // Kincir angin berputar halus di bukit hijau!
    rotor.rotation.z -= dt * 0.72;
    if (rotor2) rotor2.rotation.z -= dt * 0.55;

    // Awan melayang pelan melintasi jendela
    for (const cl of clouds) {
      cl.position.x += dt * 0.22;
      if (cl.position.x > 22) cl.position.x = -22;
    }

    // Pepohonan luar & tanaman meja + tirai bergoyang pelan tertiup angin
    for (const tr of gardenTrees) {
      tr.crown.rotation.z = Math.sin(t * 0.9 + tr.phase) * 0.035;
    }
    leavesGroup.rotation.z = Math.sin(t * 1.1) * 0.04;
    if (glbPlantRoot) glbPlantRoot.rotation.z = Math.sin(t * 1.1) * 0.025;
    curtainL.rotation.y = Math.sin(t * 0.85) * 0.045;
    curtainR.rotation.y = -Math.sin(t * 0.85 + 1.1) * 0.045;

    // Uap kopi naik
    for (const sp of steamSprites) {
      const p = (sp.userData.phase + t * 0.22) % 1;
      sp.position.y = 1.03 + p * 0.34;
      sp.position.x = 0.87 + Math.sin(p * 6 + t) * 0.02;
      sp.material.opacity = Math.sin(p * Math.PI) * 0.22;
      const sc = 0.055 + p * 0.075;
      sp.scale.set(sc, sc, 1);
    }

    dust.rotation.y = t * 0.02;
    if (fireflyMat.opacity > 0.01) {
      const fp = ffGeo.attributes.position;
      for (let i = 0; i < fireflyCount; i++) {
        const b = ffBase[i];
        fp.setXYZ(i, b.x + Math.sin(t * 0.7 + b.ph) * 0.35, b.y + Math.cos(t * 1.1 + b.ph) * 0.22, b.z);
      }
      fp.needsUpdate = true;
    }
    if (t - lastMonitorDraw > 0.14) {
      lastMonitorDraw = t;
      monitorScreen.draw(t);
    }

    if (useComposer) composer.render();
    else renderer.render(scene, camera);
  });

  focus('home');
  return { focus, setMood, triggerDiscInsert };
}
