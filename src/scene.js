/* =====================================================================
   scene.js — adegan 3D: karton TV + packing EPS molded + manual + label + panel TV.
   Mendukung:
   - Scroll-driven staging (membuka flap, mengangkat EPS & manual, exploded view)
   - Rotasi bebas 360° dengan geser mouse / sentuh langsung pada objek 3D (+ inersia)
   - Toggle mode inspeksi (terurai / normal) dan reset sudut
   - Pencahayaan adaptif untuk 3 tema (editorial, studio, blueprint) × 2 mode (terang, gelap)
   ===================================================================== */
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SCREEN_VERT, SCREEN_FRAG } from './shaders.js';
import {
  kraftTexture,
  kraftInnerTexture,
  fluteEdgeTexture,
  kraftBumpTexture,
  epsTexture,
  epsBumpTexture,
  printTexture,
  redrawPrint,
  sidePrintTexture,
  flapTexture,
  manualTexture,
  pageEdgeTexture,
  energyLabelTexture,
  specLabelTexture,
  spriteTexture,
} from './textures.js';

const FOV = 40;
const CAM_Z = 6;
const BOX = { W: 2.1, H: 1.56, D: 0.5, T: 0.028 };
const FLAP_ANGLE = 2.02;
const TV_Y = -0.03;

/* Satu baris = satu panel di halaman. x: -1 kiri, 0 tengah, 1 kanan (dikali lebar layar). */
export const STAGES = [
  { x: 1, y: 0, s: 1.0, rx: -0.14, ry: 0.52, z: CAM_Z, open: 0, lift: 0, explode: 0, shell: 1, glow: 0.25, m: 1 },
  { x: -1, y: -0.05, s: 0.9, rx: -0.38, ry: -0.48, z: CAM_Z, open: 1, lift: 1, explode: 0, shell: 0.22, glow: 0.78, m: 1 },
  { x: 1, y: 0, s: 0.58, rx: -0.12, ry: 0.48, z: CAM_Z, open: 1, lift: 1, explode: 1, shell: 0.16, glow: 0.9, m: 0.7 },
  { x: 1.5, y: 1.0, s: 0.36, rx: -0.08, ry: 0.35, z: 8, open: 1, lift: 1, explode: 0.6, shell: 0.12, glow: 0.7, m: 0 },
  { x: 1, y: 0, s: 0.72, rx: -0.1, ry: 0.4, z: 6.4, open: 0.7, lift: 0.6, explode: 0.18, shell: 0.58, glow: 0.8, m: 1 },
  { x: -1, y: 0, s: 0.62, rx: -0.14, ry: -0.58, z: 6.5, open: 0.5, lift: 0.4, explode: 0.3, shell: 0.52, glow: 0.85, m: 1 },
  { x: 1, y: 0, s: 0.95, rx: -0.12, ry: 0.48, z: CAM_Z, open: 0, lift: 0, explode: 0, shell: 1, glow: 0.25, m: 1 },
];
const KEYS = Object.keys(STAGES[0]);

/* Karakter pencahayaan & gerak untuk 3 tema (tanpa kesan cyberpunk/neon berlebihan) */
const THEME_PARAMS = {
  editorial: { follow: 6.5, timeScale: 0.55, tilt: 0.45, bob: 0.032, edge: 0.18, cursorLight: 2.2, pop: 0.02, hemi: 2.1, key: 2.9, rim: 0.55, scan: 0, noise: 0.55, ripple: 0.35, dot: 0.035, dotOp: 0.14, damp: 0.75 },
  studio: { follow: 8.0, timeScale: 0.45, tilt: 0.38, bob: 0.022, edge: 0.12, cursorLight: 1.6, pop: 0.015, hemi: 2.25, key: 2.8, rim: 0.45, scan: 0, noise: 0.45, ripple: 0.25, dot: 0.028, dotOp: 0.08, damp: 0.85 },
  blueprint: { follow: 12.0, timeScale: 0.7, tilt: 0.55, bob: 0.025, edge: 0.58, cursorLight: 3.4, pop: 0.025, hemi: 1.9, key: 2.9, rim: 0.85, scan: 0.22, noise: 0.7, ripple: 0.45, dot: 0.036, dotOp: 0.24, damp: 0.9 },
};

/* Label breakdown komponen */
const CALLOUTS = [
  { id: 'front', text: 'Box · karton', kind: 'box', side: 'l', local: [-0.2, 0.72, 0] },
  { id: 'epsTop', text: 'Packing · EPS atas', kind: 'packing', side: 'r', local: [0.85, 0.1, 0], lift: true, dy: 16 },
  { id: 'manual', text: 'Manual', kind: 'manual', side: 'l', local: [-0.45, 0, 0], lift: true, dy: -16 },
  { id: 'labels', text: 'Label', kind: 'label', side: 'r', local: [0.62, -0.14, 0.03] },
  { id: 'tv', text: 'Panel TV', kind: 'tv', side: 'l', local: [-0.9, 0.2, 0], lift: true },
  { id: 'epsBottom', text: 'Packing · EPS bawah', kind: 'packing', side: 'r', sm: false, local: [0.85, 0.1, 0] },
  { id: 'bottom', text: 'Box · alas', kind: 'box', side: 'l', sm: false, local: [-0.7, 0, 0] },
];

const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function createScene({ renderer, config, theme, reduceMotion, isNarrow, onDragStart, onDragEnd, onUserRotate }) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.1, 100);
  camera.position.z = CAM_Z;

  const accent = new THREE.Color(theme.accent);
  const accent2 = new THREE.Color(theme.accent2);
  let TP = THEME_PARAMS[theme.theme] || THEME_PARAMS.editorial;
  let light = theme.mode === 'light';

  /* ---------- Pencahayaan Studio ---------- */
  const hemi = new THREE.HemisphereLight(0xfffaf2, 0x2b2219, TP.hemi);
  const key = new THREE.DirectionalLight(0xfff4e4, TP.key);
  key.position.set(3.4, 4.4, 5.2);
  const fill = new THREE.DirectionalLight(0xdce8f8, 0.9);
  fill.position.set(-4.2, 1.5, 3.5);
  const rim = new THREE.DirectionalLight(accent, TP.rim);
  rim.position.set(-3.8, 2.4, -3.6);
  const cursorLight = new THREE.PointLight(0xfff5e6, 0, 8, 1.5);
  scene.add(hemi, key, fill, rim, cursorLight);

  /* ---------- Material Karton, EPS, Manual, Label ---------- */
  const kraftMap = kraftTexture();
  const kraftInnerMap = kraftInnerTexture();
  const fluteMap = fluteEdgeTexture();
  const kraftBump = kraftBumpTexture();
  const printMap = printTexture(config);
  const sideMap = sidePrintTexture();
  const flapMap = flapTexture();
  const epsMap = epsTexture();
  const epsBump = epsBumpTexture();

  const shellMats = [];
  const makeKraftMat = (map, opts = {}) => {
    const m = new THREE.MeshStandardMaterial({
      map,
      bumpMap: opts.noBump ? null : kraftBump,
      bumpScale: opts.noBump ? 0 : 0.008,
      roughness: opts.roughness ?? 0.86,
      metalness: 0,
      side: THREE.DoubleSide,
      transparent: true,
    });
    shellMats.push(m);
    return m;
  };

  const outerKraft = makeKraftMat(kraftMap);
  const innerKraft = makeKraftMat(kraftInnerMap, { roughness: 0.92 });
  const fluteEdge = makeKraftMat(fluteMap, { noBump: true, roughness: 0.95 });
  const printedFront = makeKraftMat(printMap, { roughness: 0.82 });
  const printedSide = makeKraftMat(sideMap, { roughness: 0.85 });
  const printedFlap = makeKraftMat(flapMap, { roughness: 0.78 });

  // Urutan material BoxGeometry: [+x, -x, +y, -y, +z, -z]
  const frontMats = [fluteEdge, fluteEdge, fluteEdge, fluteEdge, printedFront, innerKraft];
  const backMats = [fluteEdge, fluteEdge, fluteEdge, fluteEdge, innerKraft, outerKraft];
  const leftMats = [innerKraft, printedSide, fluteEdge, fluteEdge, fluteEdge, fluteEdge];
  const rightMats = [printedSide, innerKraft, fluteEdge, fluteEdge, fluteEdge, fluteEdge];
  const bottomMats = [fluteEdge, fluteEdge, innerKraft, outerKraft, fluteEdge, fluteEdge];
  const flapMats = [fluteEdge, fluteEdge, printedFlap, innerKraft, fluteEdge, fluteEdge];

  const epsMat = new THREE.MeshStandardMaterial({
    map: epsMap,
    bumpMap: epsBump,
    bumpScale: 0.012,
    color: 0xf0efe9,
    roughness: 0.94,
    metalness: 0,
  });
  const edgeMat = new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.16, depthWrite: false });

  /* ---------- Konstruksi Bagian 3D ---------- */
  const box = new THREE.Group();
  const rig = new THREE.Group();
  rig.add(box);
  scene.add(rig);

  const hitMeshes = [];
  const withEdges = (mesh, angle = 28) => {
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, angle), edgeMat));
    return mesh;
  };

  const { W, H, D, T } = BOX;
  const panel = (sx, sy, sz, mat) => {
    const m = withEdges(new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat));
    hitMeshes.push(m);
    return m;
  };

  const parts = {
    front: { obj: panel(W, H, T, frontMats), home: [0, 0, D / 2 - T / 2], fly: [0, 0, 1.72] },
    back: { obj: panel(W, H, T, backMats), home: [0, 0, -D / 2 + T / 2], fly: [0, 0, -1.72] },
    left: { obj: panel(T, H, D - 2 * T, leftMats), home: [-W / 2 + T / 2, 0, 0], fly: [-1.52, 0, 0] },
    right: { obj: panel(T, H, D - 2 * T, rightMats), home: [W / 2 - T / 2, 0, 0], fly: [1.52, 0, 0] },
    bottom: { obj: panel(W - 2 * T, T, D - 2 * T, bottomMats), home: [0, -H / 2 + T / 2, 0], fly: [0, -1.55, 0] },
  };

  // Tutup atas: dua flap dengan engsel di tepi atas depan / belakang
  const makeFlap = (dir) => {
    const pivot = new THREE.Group();
    const m = panel(W, T, D / 2, flapMats);
    m.position.z = -dir * (D / 4);
    pivot.add(m);
    return pivot;
  };
  parts.flapF = { obj: makeFlap(1), home: [0, H / 2, D / 2], fly: [0, 0, 1.72], flap: 1 };
  parts.flapB = { obj: makeFlap(-1), home: [0, H / 2, -D / 2], fly: [0, 0, -1.72], flap: -1 };

  // Packing: bantalan EPS molded dengan bevel + corner bolsters (lebih realistis seperti cetakan EPS asli)
  const CUSH_H = 0.275;
  const buildEpsAssembly = () => {
    const group = new THREE.Group();
    const w = 0.43;
    const slotW = 0.036;
    const slotD = 0.085;
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, CUSH_H);
    s.lineTo(slotW, CUSH_H);
    s.lineTo(slotW, CUSH_H - slotD);
    s.lineTo(-slotW, CUSH_H - slotD);
    s.lineTo(-slotW, CUSH_H);
    s.lineTo(-w / 2, CUSH_H);
    s.closePath();

    const len = W - 0.14;
    const mainGeo = new THREE.ExtrudeGeometry(s, {
      depth: len,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    mainGeo.translate(0, 0, -len / 2);
    mainGeo.rotateY(Math.PI / 2);
    const uv = mainGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.65, uv.getY(i) * 0.65);

    const mainMesh = withEdges(new THREE.Mesh(mainGeo, epsMat), 32);
    group.add(mainMesh);
    hitMeshes.push(mainMesh);

    // Corner bumper ribs di kiri & kanan (pelindung sudut khas EPS TV)
    const cornerGeo = new THREE.BoxGeometry(0.14, CUSH_H + 0.04, 0.44);
    for (const sx of [-1, 1]) {
      const cap = withEdges(new THREE.Mesh(cornerGeo, epsMat), 32);
      cap.position.set(sx * (len / 2 - 0.04), (CUSH_H + 0.04) / 2, 0);
      group.add(cap);
      hitMeshes.push(cap);
    }

    // Center support rib (penahan tengah + ruang kabel)
    const ribGeo = new THREE.BoxGeometry(0.24, CUSH_H * 0.72, 0.455);
    const rib = withEdges(new THREE.Mesh(ribGeo, epsMat), 32);
    rib.position.set(0, (CUSH_H * 0.72) / 2, 0);
    group.add(rib);
    hitMeshes.push(rib);

    return group;
  };

  const epsBottom = buildEpsAssembly();
  const epsTop = buildEpsAssembly();
  epsTop.rotation.z = Math.PI;
  const cushBottomY = -H / 2 + T;
  const cushTopY = TV_Y + 0.53 - 0.08 + CUSH_H;
  parts.epsBottom = { obj: epsBottom, home: [0, cushBottomY, 0], fly: [0, -1.0, 0] };
  parts.epsTop = { obj: epsTop, home: [0, cushTopY, 0], fly: [0, 0.48, 0], liftY: 1.45 };

  // Manual: Quick Setup Guide dengan tekstur pinggiran kertas berlapis
  const manualCoverMat = new THREE.MeshStandardMaterial({ map: manualTexture(), roughness: 0.62, metalness: 0 });
  const pageEdgeMat = new THREE.MeshStandardMaterial({ map: pageEdgeTexture(), roughness: 0.85 });
  const backCoverMat = new THREE.MeshStandardMaterial({ color: 0xefece4, roughness: 0.78 });
  const manual = withEdges(
    new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.034, 0.38),
      [pageEdgeMat, pageEdgeMat, manualCoverMat, backCoverMat, pageEdgeMat, pageEdgeMat],
    ),
    30,
  );
  hitMeshes.push(manual);
  parts.manual = { obj: manual, home: [0, cushTopY + 0.022, 0], fly: [0, 1.08, 0], liftY: 1.45 };

  // Panel TV: bezel tipis + bingkai logam halus + panel belakang + LED indikator
  const tv = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.35, metalness: 0.68 });
  const backPanelMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.55, metalness: 0.35 });
  const bezel = withEdges(
    new THREE.Mesh(new THREE.BoxGeometry(1.86, 1.06, 0.044), [frameMat, frameMat, frameMat, frameMat, frameMat, backPanelMat]),
    30,
  );
  tv.add(bezel);
  hitMeshes.push(bezel);

  // housing belakang tipis (electronics bump khas TV modern)
  const rearBump = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.44, 0.026), backPanelMat);
  rearBump.position.set(0, -0.22, -0.032);
  tv.add(rearBump);
  hitMeshes.push(rearBump);

  // LED standby kecil di tengah bawah bezel
  const led = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 0.008, 0.004),
    new THREE.MeshBasicMaterial({ color: 0xd9a464 }),
  );
  led.position.set(0, -0.522, 0.023);
  tv.add(led);

  const screenUniforms = {
    uTime: { value: 0 },
    uGlow: { value: 0.25 },
    uHover: { value: 0 },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uAccent: { value: accent.clone() },
    uAccent2: { value: accent2.clone() },
    uDark: { value: new THREE.Color(0x0a0d11) },
    uScan: { value: TP.scan },
    uScale: { value: TP.noise },
    uRipple: { value: TP.ripple },
  };
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.81, 1.01),
    new THREE.ShaderMaterial({ vertexShader: SCREEN_VERT, fragmentShader: SCREEN_FRAG, uniforms: screenUniforms }),
  );
  screen.position.z = 0.023;
  tv.add(screen);
  parts.tv = { obj: tv, home: [0, TV_Y, 0], fly: [0, 0, 0] };

  // Label di depan layar: stiker energi & rating plate dengan ketebalan halus
  const labels = new THREE.Group();
  const labelSide = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.7 });
  const energyFront = new THREE.MeshStandardMaterial({ map: energyLabelTexture(), roughness: 0.36, metalness: 0.04 });
  const energy = new THREE.Mesh(
    new THREE.BoxGeometry(0.31, 0.46, 0.005),
    [labelSide, labelSide, labelSide, labelSide, energyFront, labelSide],
  );
  energy.position.set(0.62, -0.14, 0.036);

  const specFront = new THREE.MeshStandardMaterial({ map: specLabelTexture(config.name), roughness: 0.42, metalness: 0.02 });
  const spec = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.165, 0.005),
    [labelSide, labelSide, labelSide, labelSide, specFront, labelSide],
  );
  spec.position.set(-0.58, -0.39, 0.036);

  labels.add(withEdges(energy, 30), withEdges(spec, 30));
  hitMeshes.push(energy, spec);
  parts.labels = { obj: labels, home: [0, TV_Y, 0], fly: [0, 0, 0.82] };

  for (const p of Object.values(parts)) box.add(p.obj);

  /* ---------- Partikel latar lembut ---------- */
  const COUNT = 320;
  const pos = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 18;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 12;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 9 - 2.5;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pMat = new THREE.PointsMaterial({ color: accent, size: TP.dot, map: spriteTexture(), transparent: true, opacity: TP.dotOp, depthWrite: false, alphaTest: 0.01 });
  const particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);

  /* ---------- Callout (label breakdown komponen) ---------- */
  const host = document.querySelector('#callouts');
  const callouts = CALLOUTS.map((c) => {
    const e = document.createElement('div');
    e.className = `callout callout--${c.kind} callout--${c.side}${c.sm === false ? ' callout--hide-sm' : ''}`;
    e.append(document.createElement('i'), document.createElement('span'));
    e.lastChild.textContent = c.text;
    host?.append(e);
    return { ...c, el: e, v: new THREE.Vector3() };
  });

  /* ---------- State scroll, intro, dan mode inspeksi manual ---------- */
  const state = { ...STAGES[0], progress: 0 };
  const view = { ...STAGES[0] };
  const v = { ...STAGES[0] };

  const inspect = { active: false, k: 0 };
  const intro = { k: reduceMotion || scrollY > 60 ? 0 : 1 };
  let introTl = null;
  function skipIntro() {
    if (intro.k === 0) return;
    introTl?.kill();
    gsap.to(intro, { k: 0, duration: 0.7, ease: 'power2.out', overwrite: true });
  }
  function playIntro() {
    if (intro.k === 0) return;
    for (const ev of ['wheel', 'touchstart', 'keydown']) addEventListener(ev, skipIntro, { once: true, passive: true });
    let frames = 0;
    const waitFrames = () => {
      if (++frames < 4) return;
      gsap.ticker.remove(waitFrames);
      if (intro.k === 0) return;
      introTl = gsap.timeline();
      introTl.to(intro, { k: 0, duration: 2.6, ease: 'power3.inOut', delay: 1.4 });
    };
    gsap.ticker.add(waitFrames);
  }

  const halfWidth = () => Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * CAM_Z * camera.aspect;
  const sideX = () => (isNarrow() ? 0 : halfWidth() * 0.52);

  /* ---------- Interaksi: Hover + Drag-to-Rotate 360° (Mouse & Touch) ---------- */
  const pointer = { tx: 0, ty: 0, x: 0, y: 0, active: false };
  const userRot = { x: 0, y: 0, vx: 0, vy: 0, dragging: false, lastX: 0, lastY: 0, pointerId: null, hasRotated: false };
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmp = new THREE.Vector3();

  const isUiTarget = (el) => !!el?.closest?.('a, button, input, select, textarea, dialog, .card, .settings, .nav, .phone-overlay, .scene-controls');

  const hitTest3D = (clientX, clientY) => {
    ndc.set((clientX / innerWidth) * 2 - 1, -((clientY / innerHeight) * 2 - 1));
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObjects(hitMeshes, false).length > 0;
  };

  addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    if (isUiTarget(e.target)) return;
    if (!hitTest3D(e.clientX, e.clientY)) return;

    skipIntro();
    userRot.dragging = true;
    userRot.pointerId = e.pointerId;
    userRot.lastX = e.clientX;
    userRot.lastY = e.clientY;
    userRot.vx = 0;
    userRot.vy = 0;
    document.body.classList.add('is-dragging-3d');
    onDragStart?.();
  });

  addEventListener(
    'pointermove',
    (e) => {
      pointer.tx = (e.clientX / innerWidth) * 2 - 1;
      pointer.ty = -((e.clientY / innerHeight) * 2 - 1);
      pointer.active = true;

      if (userRot.dragging && e.pointerId === userRot.pointerId) {
        const dx = e.clientX - userRot.lastX;
        const dy = e.clientY - userRot.lastY;
        userRot.lastX = e.clientX;
        userRot.lastY = e.clientY;

        const sens = e.pointerType === 'touch' ? 0.011 : 0.0085;
        userRot.y += dx * sens;
        userRot.x = THREE.MathUtils.clamp(userRot.x + dy * sens, -1.35, 1.35);
        userRot.vy = dx * sens * 0.45;
        userRot.vx = dy * sens * 0.45;

        if (!userRot.hasRotated && (Math.abs(userRot.x) > 0.05 || Math.abs(userRot.y) > 0.05)) {
          userRot.hasRotated = true;
          onUserRotate?.(true);
        }
      }
    },
    { passive: true },
  );

  // Cegah scroll halaman saat sedang memutar objek 3D lewat sentuhan di HP
  addEventListener(
    'touchmove',
    (e) => {
      if (userRot.dragging) e.preventDefault();
    },
    { passive: false },
  );

  const endDrag = (e) => {
    if (userRot.dragging && (e.pointerId === undefined || e.pointerId === userRot.pointerId)) {
      userRot.dragging = false;
      userRot.pointerId = null;
      document.body.classList.remove('is-dragging-3d');
      onDragEnd?.();
    }
    if (e.pointerType && e.pointerType !== 'mouse') pointer.active = false;
  };
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);
  document.documentElement.addEventListener('mouseleave', () => {
    pointer.active = false;
    document.body.classList.remove('is-over-3d');
  });

  // Double-click pada objek 3D untuk mengembalikan sudut semula
  addEventListener('dblclick', (e) => {
    if (isUiTarget(e.target)) return;
    if (hitTest3D(e.clientX, e.clientY)) resetRotation();
  });

  function resetRotation() {
    userRot.vx = 0;
    userRot.vy = 0;
    userRot.hasRotated = false;
    onUserRotate?.(false);
    gsap.to(userRot, { x: 0, y: 0, duration: 0.75, ease: 'power3.out', overwrite: true });
  }

  function toggleInspect(force) {
    inspect.active = typeof force === 'boolean' ? force : !inspect.active;
    skipIntro();
    gsap.to(inspect, { k: inspect.active ? 1 : 0, duration: 0.85, ease: 'power3.inOut', overwrite: true });
    return inspect.active;
  }

  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    ScrollTrigger.refresh();
  });

  /* ---------- Scroll -> state ---------- */
  function bindScroll(panels) {
    if (reduceMotion) return;
    for (let i = 1; i < panels.length; i++) {
      const to = STAGES[Math.min(i, STAGES.length - 1)];
      const from = STAGES[Math.min(i - 1, STAGES.length - 1)];
      gsap.fromTo(
        state,
        { ...from },
        {
          ...to,
          ease: 'power2.inOut',
          immediateRender: false,
          scrollTrigger: { trigger: panels[i], start: 'top 88%', end: 'top 22%', scrub: 1 },
        },
      );
    }
    ScrollTrigger.create({
      trigger: '#story',
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => (state.progress = self.progress),
    });
  }

  /* ---------- Tema ---------- */
  function applyThemeParams() {
    hemi.intensity = TP.hemi * (light ? 1.12 : 0.85);
    key.intensity = TP.key * (light ? 1.05 : 0.92);
    fill.intensity = light ? 1.0 : 0.65;
    rim.intensity = TP.rim * (light ? 0.45 : 0.9);
    pMat.size = TP.dot;
    pMat.opacity = TP.dotOp * (light ? 0.65 : 1);
    screenUniforms.uScan.value = TP.scan;
    screenUniforms.uScale.value = TP.noise;
    screenUniforms.uRipple.value = TP.ripple;
  }
  applyThemeParams();

  /* ---------- Loop render ---------- */
  let time = 0;
  let hoverBox = 0;
  let hoverScreen = 0;

  function applyPose() {
    const e = v.explode;
    for (const p of Object.values(parts)) {
      const [hx, hy, hz] = p.home;
      let y = hy + p.fly[1] * e;
      if (p.liftY) y += p.liftY * v.lift;
      p.obj.position.set(hx + p.fly[0] * e, y, hz + p.fly[2] * e);
      if (p.flap) p.obj.rotation.x = p.flap * v.open * FLAP_ANGLE;
    }
    const solid = v.shell > 0.98;
    for (const m of shellMats) {
      m.opacity = v.shell;
      m.depthWrite = solid;
    }
  }

  let paused = false;
  gsap.ticker.add((_, deltaTime) => {
    if (paused) return;
    const dt = Math.min(deltaTime / 1000, 0.05);
    if (!reduceMotion) time += dt * TP.timeScale;

    // Inersia rotasi bebas setelah dilepas
    if (!userRot.dragging && (Math.abs(userRot.vx) > 0.0001 || Math.abs(userRot.vy) > 0.0001)) {
      userRot.y += userRot.vy;
      userRot.x = THREE.MathUtils.clamp(userRot.x + userRot.vx, -1.35, 1.35);
      const decay = Math.exp(-5.5 * dt);
      userRot.vx *= decay;
      userRot.vy *= decay;
    }

    const lam = reduceMotion ? 200 : TP.follow;
    for (const k of KEYS) view[k] = damp(view[k], state[k], lam, dt);

    pointer.x = damp(pointer.x, pointer.tx, 6 * TP.damp + 1, dt);
    pointer.y = damp(pointer.y, pointer.ty, 6 * TP.damp + 1, dt);

    Object.assign(v, view);
    const blend = Math.max(intro.k, inspect.k);
    if (blend > 0.001) {
      v.explode = v.explode + (1 - v.explode) * blend;
      v.open = v.open + (1 - v.open) * blend;
      v.lift = v.lift + (1 - v.lift) * blend;
      v.shell = v.shell + (0.28 - v.shell) * blend;
      v.glow = v.glow + (0.9 - v.glow) * blend;
      v.s = v.s + (0.62 - v.s) * blend;
      if (intro.k > 0.001) {
        v.rx = v.rx + (-0.12 - v.rx) * intro.k;
        v.ry = v.ry + 0.85 * intro.k;
      }
    }

    applyPose();

    const lift = isNarrow() ? 0.95 : 0;
    const fit = isNarrow() ? 0.66 * v.m : 1;
    const bob = userRot.dragging ? 0 : Math.sin(time * 0.8) * TP.bob;
    const tiltFactor = userRot.dragging ? 0 : TP.tilt;

    rig.position.set(v.x * sideX() + pointer.x * 0.14 * tiltFactor, v.y + lift + bob + pointer.y * 0.09 * tiltFactor, 0);
    rig.scale.setScalar(v.s * fit * (1 + hoverBox * TP.pop));

    const targetRx = v.rx + userRot.x - pointer.y * 0.14 * tiltFactor;
    const targetRy = v.ry + userRot.y + pointer.x * 0.28 * tiltFactor + (userRot.hasRotated ? 0 : Math.sin(time * 0.35) * 0.05);
    const rotLam = userRot.dragging ? 28 : 7 * TP.damp + 1;
    rig.rotation.x = damp(rig.rotation.x, targetRx, rotLam, dt);
    rig.rotation.y = damp(rig.rotation.y, targetRy, rotLam, dt);

    camera.position.z = v.z;
    rig.updateMatrixWorld(true);

    tmp.set(pointer.x * 3.0, pointer.y * 1.8, 2.8);
    cursorLight.position.lerp(tmp, 0.22);
    cursorLight.intensity = damp(cursorLight.intensity, pointer.active && !reduceMotion ? TP.cursorLight : 0, 4, dt);

    let overBox = 0;
    let overScreen = 0;
    if (pointer.active && !reduceMotion) {
      ndc.set(pointer.tx, pointer.ty);
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.intersectObjects(hitMeshes, false)[0]) overBox = 1;
      const sHit = raycaster.intersectObject(screen, false)[0];
      if (sHit && v.shell < 0.9) {
        overScreen = 1;
        screenUniforms.uMouse.value.lerp(sHit.uv, 0.35);
      }
    }
    document.body.classList.toggle('is-over-3d', overBox > 0 && !userRot.dragging);
    hoverBox = damp(hoverBox, overBox, 6, dt);
    hoverScreen = damp(hoverScreen, overScreen, 5, dt);

    edgeMat.opacity = Math.min(0.85, (0.14 + (1 - v.shell) * 0.42 + hoverBox * 0.22) * TP.edge * (light ? 1.25 : 1));
    screenUniforms.uTime.value = time;
    screenUniforms.uGlow.value = v.glow;
    screenUniforms.uHover.value = hoverScreen;

    particles.rotation.y = time * 0.018 + pointer.x * 0.05;
    particles.position.y = state.progress * 1.2 + pointer.y * 0.08;

    const show = smooth(0.82, 1, v.explode);
    const showLift = smooth(0.8, 1, v.lift) * (1 - smooth(0.15, 0.4, v.explode)) * smooth(0.8, 1, v.open);
    for (const c of callouts) {
      const part = parts[c.id];
      c.v.set(...c.local);
      part.obj.localToWorld(c.v);
      c.v.project(camera);
      const x = (c.v.x * 0.5 + 0.5) * innerWidth;
      const y = (-c.v.y * 0.5 + 0.5) * innerHeight + (c.dy || 0);
      if (show > 0.01 && !c.w) c.w = c.el.offsetWidth;
      const w = c.w || 90;
      const cx = c.side === 'r' ? Math.min(x, innerWidth - w - 10) : Math.max(x, w + 10);
      c.el.style.opacity = Math.max(show, c.lift ? showLift : 0).toFixed(3);
      c.el.style.transform = `translate3d(${cx.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }

    renderer.render(scene, camera);
  });
  gsap.ticker.lagSmoothing(0);

  return {
    bindScroll,
    playIntro,
    resetRotation,
    toggleInspect,
    setConfig(cfg) {
      redrawPrint(printMap, cfg);
      specFront.map.dispose?.();
      specFront.map = specLabelTexture(cfg.name);
      specFront.needsUpdate = true;
    },
    setPaused(val) {
      paused = val;
    },
    setCalloutLabels(labels) {
      if (!labels) return;
      for (const c of callouts) {
        if (labels[c.id]) {
          c.el.lastChild.textContent = labels[c.id];
          c.w = 0;
        }
      }
    },
    setTheme(t) {
      callouts.forEach((c) => (c.w = 0));
      TP = THEME_PARAMS[t.theme] || THEME_PARAMS.editorial;
      light = t.mode === 'light';
      accent.set(t.accent);
      accent2.set(t.accent2);
      rim.color.copy(accent);
      edgeMat.color.copy(accent);
      pMat.color.copy(accent);
      screenUniforms.uAccent.value.copy(accent);
      screenUniforms.uAccent2.value.copy(accent2);
      applyThemeParams();
    },
  };
}
