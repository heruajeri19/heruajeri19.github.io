/* =====================================================================
   scene.js — Panggung 3D terbingkai untuk Kemasan TV (Kardus, EPS, Manual, Label, Panel TV).
   - Dirender di dalam kontainer .stage-3d (ResizeObserver), tidak pernah menimpa teks.
   - 3 mode pose: closed (Tutup) | open (Buka) | exploded (Uraikan)
   - Rotasi bebas 360° dengan geser mouse / sentuhan + inersia halus + double-click reset.
   ===================================================================== */
import * as THREE from 'three';
import gsap from 'gsap';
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
} from './textures.js';

const FOV = 38;
const BOX = { W: 2.1, H: 1.56, D: 0.5, T: 0.028 };
const FLAP_ANGLE = 2.02;
const TV_Y = -0.03;

const POSES = {
  closed: { s: 1.0, z: 5.1, open: 0, lift: 0, explode: 0, shell: 1, glow: 0.25, rx: -0.14, ry: 0.48 },
  open: { s: 0.86, z: 5.7, open: 1, lift: 0.95, explode: 0.08, shell: 0.35, glow: 0.78, rx: -0.28, ry: -0.36 },
  exploded: { s: 0.62, z: 6.2, open: 1, lift: 1, explode: 1, shell: 0.22, glow: 0.92, rx: -0.14, ry: 0.44 },
};
const POSE_KEYS = Object.keys(POSES.closed);

/* Keyframe per-section (7 panel) untuk mode "3D: Scroll" — persis berlawanan sisi dengan teks */
const SCROLL_STAGES = [
  /* 0: #top (teks kiri -> 3D kanan, tutup) */
  { x: 1.0, y: 0.0, s: 0.98, z: 6.0, open: 0, lift: 0, explode: 0, shell: 1, glow: 0.28, rx: -0.14, ry: 0.52 },
  /* 1: #impact (teks kanan -> 3D kiri, buka + EPS terangkat) */
  { x: -1.0, y: -0.04, s: 0.88, z: 6.0, open: 1, lift: 1, explode: 0, shell: 0.22, glow: 0.86, rx: -0.38, ry: -0.48 },
  /* 2: #craft (teks kiri -> 3D kanan, exploded penuh) */
  { x: 1.0, y: 0.0, s: 0.58, z: 6.0, open: 1, lift: 1, explode: 1, shell: 0.16, glow: 0.95, rx: -0.12, ry: 0.48 },
  /* 3: #systems (teks penuh tengah -> 3D disembunyikan rapi agar kartu 100% bersih) */
  { x: 1.8, y: 1.4, s: 0.001, z: 9.0, open: 1, lift: 1, explode: 0.5, shell: 0, glow: 0, rx: -0.08, ry: 0.35 },
  /* 4: #cases (teks kiri -> 3D kanan) */
  { x: 1.0, y: 0.0, s: 0.72, z: 6.4, open: 0.7, lift: 0.6, explode: 0.18, shell: 0.55, glow: 0.84, rx: -0.1, ry: 0.4 },
  /* 5: #journey (teks kanan -> 3D kiri) */
  { x: -1.0, y: 0.0, s: 0.64, z: 6.4, open: 0.5, lift: 0.4, explode: 0.3, shell: 0.5, glow: 0.88, rx: -0.14, ry: -0.58 },
  /* 6: #contact (teks kiri -> 3D kanan, menutup kembali) */
  { x: 1.0, y: 0.0, s: 0.94, z: 6.0, open: 0, lift: 0, explode: 0, shell: 1, glow: 0.28, rx: -0.12, ry: 0.48 },
];

function sampleSectionStage() {
  const panels = [...document.querySelectorAll('[data-panel]')];
  if (!panels.length) return SCROLL_STAGES[0];
  const mid = scrollY + innerHeight * 0.5;

  // Jika sedang berada di dalam section #systems (meski 7 kartu dibuka penuh), tahan di stage #systems
  const sysPanel = panels[3];
  if (sysPanel && mid >= sysPanel.offsetTop + 40 && mid <= sysPanel.offsetTop + sysPanel.offsetHeight - 40) {
    return SCROLL_STAGES[3];
  }

  const centers = panels.map((el) => el.offsetTop + el.offsetHeight * 0.5);
  let idx = 0;
  for (let i = 0; i < centers.length - 1; i++) {
    if (mid >= centers[i]) idx = i;
  }
  const next = Math.min(idx + 1, SCROLL_STAGES.length - 1);
  const c0 = centers[idx];
  const c1 = centers[next];
  const t = c1 > c0 ? smooth(0, 1, (mid - c0) / (c1 - c0)) : 0;
  const a = SCROLL_STAGES[Math.min(idx, SCROLL_STAGES.length - 1)];
  const b = SCROLL_STAGES[next];
  const out = {};
  for (const k of ['x', 'y', ...POSE_KEYS]) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

const THEME_PARAMS = {
  editorial: { hemi: 2.15, key: 2.85, rim: 0.5, edge: 0.16, scan: 0, noise: 0.5, ripple: 0.3 },
  studio: { hemi: 2.25, key: 2.75, rim: 0.4, edge: 0.12, scan: 0, noise: 0.4, ripple: 0.25 },
  blueprint: { hemi: 1.95, key: 2.85, rim: 0.8, edge: 0.55, scan: 0.2, noise: 0.65, ripple: 0.4 },
};

const CALLOUTS = [
  { id: 'front', text: 'Box · karton', kind: 'box', side: 'l', local: [-0.2, 0.72, 0] },
  { id: 'epsTop', text: 'Packing · EPS atas', kind: 'packing', side: 'r', local: [0.85, 0.1, 0], lift: true, dy: 14 },
  { id: 'manual', text: 'Manual', kind: 'manual', side: 'l', local: [-0.45, 0, 0], lift: true, dy: -14 },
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

export function createScene({ container, canvas, calloutHost, config, theme, reduceMotion, onUserRotate }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.z = POSES.closed.z;

  const accent = new THREE.Color(theme.accent);
  const accent2 = new THREE.Color(theme.accent2);
  let TP = THEME_PARAMS[theme.theme] || THEME_PARAMS.editorial;
  let light = theme.mode === 'light';

  /* ---------- Pencahayaan Studio ---------- */
  const hemi = new THREE.HemisphereLight(0xfffaf2, 0x2b2219, TP.hemi);
  const key = new THREE.DirectionalLight(0xfff4e4, TP.key);
  key.position.set(3.4, 4.4, 5.2);
  const fill = new THREE.DirectionalLight(0xdce8f8, 0.95);
  fill.position.set(-4.2, 1.5, 3.5);
  const rim = new THREE.DirectionalLight(accent, TP.rim);
  rim.position.set(-3.8, 2.4, -3.6);
  scene.add(hemi, key, fill, rim);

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

  const withEdges = (mesh, angle = 28) => {
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, angle), edgeMat));
    return mesh;
  };

  const { W, H, D, T } = BOX;
  const panel = (sx, sy, sz, mat) => withEdges(new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat));

  const parts = {
    front: { obj: panel(W, H, T, frontMats), home: [0, 0, D / 2 - T / 2], fly: [0, 0, 1.55] },
    back: { obj: panel(W, H, T, backMats), home: [0, 0, -D / 2 + T / 2], fly: [0, 0, -1.55] },
    left: { obj: panel(T, H, D - 2 * T, leftMats), home: [-W / 2 + T / 2, 0, 0], fly: [-1.42, 0, 0] },
    right: { obj: panel(T, H, D - 2 * T, rightMats), home: [W / 2 - T / 2, 0, 0], fly: [1.42, 0, 0] },
    bottom: { obj: panel(W - 2 * T, T, D - 2 * T, bottomMats), home: [0, -H / 2 + T / 2, 0], fly: [0, -1.42, 0] },
  };

  const makeFlap = (dir) => {
    const pivot = new THREE.Group();
    const m = panel(W, T, D / 2, flapMats);
    m.position.z = -dir * (D / 4);
    pivot.add(m);
    return pivot;
  };
  parts.flapF = { obj: makeFlap(1), home: [0, H / 2, D / 2], fly: [0, 0, 1.55], flap: 1 };
  parts.flapB = { obj: makeFlap(-1), home: [0, H / 2, -D / 2], fly: [0, 0, -1.55], flap: -1 };

  // EPS Molded Cushions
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

    group.add(withEdges(new THREE.Mesh(mainGeo, epsMat), 32));

    const cornerGeo = new THREE.BoxGeometry(0.14, CUSH_H + 0.04, 0.44);
    for (const sx of [-1, 1]) {
      const cap = withEdges(new THREE.Mesh(cornerGeo, epsMat), 32);
      cap.position.set(sx * (len / 2 - 0.04), (CUSH_H + 0.04) / 2, 0);
      group.add(cap);
    }

    const rib = withEdges(new THREE.Mesh(new THREE.BoxGeometry(0.24, CUSH_H * 0.72, 0.455), epsMat), 32);
    rib.position.set(0, (CUSH_H * 0.72) / 2, 0);
    group.add(rib);
    return group;
  };

  const epsBottom = buildEpsAssembly();
  const epsTop = buildEpsAssembly();
  epsTop.rotation.z = Math.PI;
  const cushBottomY = -H / 2 + T;
  const cushTopY = TV_Y + 0.53 - 0.08 + CUSH_H;
  parts.epsBottom = { obj: epsBottom, home: [0, cushBottomY, 0], fly: [0, -0.92, 0] };
  parts.epsTop = { obj: epsTop, home: [0, cushTopY, 0], fly: [0, 0.45, 0], liftY: 1.28 };

  // Manual Book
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
  parts.manual = { obj: manual, home: [0, cushTopY + 0.022, 0], fly: [0, 0.98, 0], liftY: 1.28 };

  // Panel TV
  const tv = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.35, metalness: 0.68 });
  const backPanelMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.55, metalness: 0.35 });
  const bezel = withEdges(
    new THREE.Mesh(new THREE.BoxGeometry(1.86, 1.06, 0.044), [frameMat, frameMat, frameMat, frameMat, frameMat, backPanelMat]),
    30,
  );
  tv.add(bezel);
  const rearBump = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.44, 0.026), backPanelMat);
  rearBump.position.set(0, -0.22, -0.032);
  tv.add(rearBump);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.008, 0.004), new THREE.MeshBasicMaterial({ color: 0xd9a464 }));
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

  // Labels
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
  parts.labels = { obj: labels, home: [0, TV_Y, 0], fly: [0, 0, 0.78] };

  for (const p of Object.values(parts)) box.add(p.obj);

  /* ---------- Callouts di dalam kontainer 3D ---------- */
  const callouts = CALLOUTS.map((c) => {
    const e = document.createElement('div');
    e.className = `callout callout--${c.kind} callout--${c.side}${c.sm === false ? ' callout--hide-sm' : ''}`;
    e.append(document.createElement('i'), document.createElement('span'));
    e.lastChild.textContent = c.text;
    calloutHost?.append(e);
    return { ...c, el: e, v: new THREE.Vector3() };
  });

  /* ---------- Ukuran responsif mengikuti kontainer .stage-3d ---------- */
  let stageW = container.clientWidth || 480;
  let stageH = container.clientHeight || 420;
  const resize = () => {
    stageW = Math.max(200, container.clientWidth);
    stageH = Math.max(200, container.clientHeight);
    renderer.setSize(stageW, stageH, false);
    camera.aspect = stageW / stageH;
    camera.updateProjectionMatrix();
    callouts.forEach((c) => (c.w = 0));
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  /* ---------- State pose + Mode Layout (stage vs scroll) + Kursor + Drag 360° ---------- */
  let layoutMode = 'stage'; // 'stage' | 'scroll'
  let scrollPoseOverride = false;
  const targetPose = { x: 0, y: 0, ...POSES.closed };
  const view = { x: 0, y: 0, ...POSES.closed };
  const userRot = { x: 0, y: 0, vx: 0, vy: 0, dragging: false, lastX: 0, lastY: 0, pointerId: null, hasRotated: false };
  const pointer = { tx: 0, ty: 0, x: 0, y: 0 };
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const isUiTarget = (el) => !!el?.closest?.('a, button, input, select, textarea, dialog, .card, .nav, .stage-bar, .admin-bar');

  const hitBoxAt = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -(((clientY - rect.top) / rect.height) * 2 - 1));
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObject(box, true).length > 0;
  };

  const startDrag = (e) => {
    if (e.button && e.button !== 0) return;
    userRot.dragging = true;
    userRot.pointerId = e.pointerId;
    userRot.lastX = e.clientX;
    userRot.lastY = e.clientY;
    userRot.vx = 0;
    userRot.vy = 0;
    container.classList.add('is-dragging');
    document.body.classList.add('is-dragging-3d');
  };

  addEventListener('pointerdown', (e) => {
    if (layoutMode === 'stage') {
      if (e.target !== canvas) return;
      canvas.setPointerCapture?.(e.pointerId);
      startDrag(e);
    } else {
      if (isUiTarget(e.target)) return;
      if (!hitBoxAt(e.clientX, e.clientY)) return;
      startDrag(e);
    }
  });

  addEventListener(
    'pointermove',
    (e) => {
      pointer.tx = (e.clientX / innerWidth) * 2 - 1;
      pointer.ty = -((e.clientY / innerHeight) * 2 - 1);

      if (userRot.dragging && e.pointerId === userRot.pointerId) {
        const dx = e.clientX - userRot.lastX;
        const dy = e.clientY - userRot.lastY;
        userRot.lastX = e.clientX;
        userRot.lastY = e.clientY;
        const sens = e.pointerType === 'touch' ? 0.012 : 0.009;
        userRot.y += dx * sens;
        userRot.x = THREE.MathUtils.clamp(userRot.x + dy * sens, -1.35, 1.35);
        userRot.vy = dx * sens * 0.4;
        userRot.vx = dy * sens * 0.4;
        if (!userRot.hasRotated && (Math.abs(userRot.x) > 0.04 || Math.abs(userRot.y) > 0.04)) {
          userRot.hasRotated = true;
          onUserRotate?.(true);
        }
      } else if (layoutMode === 'scroll' && e.pointerType === 'mouse') {
        const over = !isUiTarget(e.target) && hitBoxAt(e.clientX, e.clientY);
        document.body.classList.toggle('is-over-3d', over);
      }
    },
    { passive: true },
  );

  const endDrag = (e) => {
    if (!userRot.dragging || (e.pointerId !== undefined && e.pointerId !== userRot.pointerId)) return;
    userRot.dragging = false;
    userRot.pointerId = null;
    container.classList.remove('is-dragging');
    document.body.classList.remove('is-dragging-3d');
  };
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);
  addEventListener('dblclick', (e) => {
    if (isUiTarget(e.target)) return;
    if (e.target === canvas || (layoutMode === 'scroll' && hitBoxAt(e.clientX, e.clientY))) resetRotation();
  });

  function resetRotation() {
    userRot.vx = 0;
    userRot.vy = 0;
    userRot.hasRotated = false;
    onUserRotate?.(false);
    gsap.to(userRot, { x: 0, y: 0, duration: 0.7, ease: 'power3.out', overwrite: true });
  }

  function setPose(name) {
    const p = POSES[name] || POSES.closed;
    if (layoutMode === 'scroll') {
      scrollPoseOverride = true;
      Object.assign(targetPose, p, { x: targetPose.x, y: 0, s: Math.max(p.s, 0.62) });
    } else {
      Object.assign(targetPose, p);
    }
  }

  // Saat pengguna scroll lagi di mode Scroll, kembalikan kontrol animasi ke scroll
  let lastScrollY = scrollY;
  addEventListener(
    'scroll',
    () => {
      if (layoutMode === 'scroll' && scrollPoseOverride && Math.abs(scrollY - lastScrollY) > 40) {
        scrollPoseOverride = false;
      }
      lastScrollY = scrollY;
    },
    { passive: true },
  );

  function setLayoutMode(mode) {
    layoutMode = mode === 'scroll' ? 'scroll' : 'stage';
    scrollPoseOverride = false;
    if (layoutMode === 'stage') {
      targetPose.x = 0;
      targetPose.y = 0;
    }
    requestAnimationFrame(resize);
  }

  function applyThemeParams() {
    hemi.intensity = TP.hemi * (light ? 1.1 : 0.88);
    key.intensity = TP.key * (light ? 1.05 : 0.92);
    fill.intensity = light ? 1.0 : 0.65;
    rim.intensity = TP.rim * (light ? 0.45 : 0.85);
    screenUniforms.uScan.value = TP.scan;
    screenUniforms.uScale.value = TP.noise;
    screenUniforms.uRipple.value = TP.ripple;
  }
  applyThemeParams();

  /* ---------- Render loop ---------- */
  let time = 0;
  let paused = false;

  gsap.ticker.add((_, deltaTime) => {
    if (paused) return;
    const dt = Math.min(deltaTime / 1000, 0.05);
    if (!reduceMotion) time += dt * 0.65;

    if (!userRot.dragging && (Math.abs(userRot.vx) > 0.0001 || Math.abs(userRot.vy) > 0.0001)) {
      userRot.y += userRot.vy;
      userRot.x = THREE.MathUtils.clamp(userRot.x + userRot.vx, -1.35, 1.35);
      const decay = Math.exp(-5.5 * dt);
      userRot.vx *= decay;
      userRot.vy *= decay;
    }

    if (layoutMode === 'scroll' && !scrollPoseOverride) {
      Object.assign(targetPose, sampleSectionStage());
    }

    pointer.x = damp(pointer.x, pointer.tx, 6, dt);
    pointer.y = damp(pointer.y, pointer.ty, 6, dt);

    const lam = reduceMotion ? 200 : 6.5;
    for (const k of ['x', 'y', ...POSE_KEYS]) view[k] = damp(view[k], targetPose[k], lam, dt);

    const e = view.explode;
    for (const p of Object.values(parts)) {
      const [hx, hy, hz] = p.home;
      let y = hy + p.fly[1] * e;
      if (p.liftY) y += p.liftY * view.lift;
      p.obj.position.set(hx + p.fly[0] * e, y, hz + p.fly[2] * e);
      if (p.flap) p.obj.rotation.x = p.flap * view.open * FLAP_ANGLE;
    }
    const solid = view.shell > 0.98;
    for (const m of shellMats) {
      m.opacity = view.shell;
      m.depthWrite = solid;
    }

    const isFull = container.classList.contains('is-full');
    const isScroll = layoutMode === 'scroll' && !isFull;
    const narrowScale = isFull ? 1 : stageW < 420 ? 0.78 : isScroll && stageW < 820 ? 0.68 : 1;
    const bob = userRot.dragging || reduceMotion ? 0 : Math.sin(time * 0.9) * 0.03;
    const halfW = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * view.z * camera.aspect;
    const posX = isScroll ? (stageW < 900 ? 0 : view.x * halfW * 0.52) + pointer.x * 0.18 : 0;
    const posY = (isScroll ? view.y + pointer.y * 0.12 : 0) + bob;
    rig.position.set(posX, posY, 0);
    rig.scale.setScalar(isFull ? Math.max(view.s, 0.72) : view.s * narrowScale);

    const idleSpin = userRot.hasRotated || reduceMotion ? 0 : Math.sin(time * 0.45) * 0.1;
    const mouseTiltX = isScroll && !reduceMotion ? -pointer.y * 0.24 : -pointer.y * 0.08;
    const mouseTiltY = isScroll && !reduceMotion ? pointer.x * 0.46 : pointer.x * 0.14;
    const rotLam = userRot.dragging ? 28 : 7;
    rig.rotation.x = damp(rig.rotation.x, view.rx + userRot.x + (userRot.dragging ? 0 : mouseTiltX), rotLam, dt);
    rig.rotation.y = damp(rig.rotation.y, view.ry + userRot.y + idleSpin + (userRot.dragging ? 0 : mouseTiltY), rotLam, dt);

    camera.position.z = view.z;
    rig.updateMatrixWorld(true);

    edgeMat.opacity = Math.min(0.8, (0.14 + (1 - view.shell) * 0.4) * TP.edge * (light ? 1.2 : 1));
    screenUniforms.uTime.value = time;
    screenUniforms.uGlow.value = view.glow;

    // Proyeksi callout relatif terhadap kontainer .stage-3d
    const show = smooth(0.75, 1, view.explode);
    const showLift = smooth(0.75, 1, view.lift) * (1 - smooth(0.15, 0.4, view.explode)) * smooth(0.75, 1, view.open);
    for (const c of callouts) {
      const part = parts[c.id];
      c.v.set(...c.local);
      part.obj.localToWorld(c.v);
      c.v.project(camera);
      const x = (c.v.x * 0.5 + 0.5) * stageW;
      const y = (-c.v.y * 0.5 + 0.5) * stageH + (c.dy || 0);
      if (show > 0.01 && !c.w) c.w = c.el.offsetWidth;
      const w = c.w || 88;
      const cx = c.side === 'r' ? Math.min(x, stageW - w - 8) : Math.max(x, w + 8);
      const cy = Math.min(Math.max(y, 16), stageH - 52);
      c.el.style.opacity = Math.max(show, c.lift ? showLift : 0).toFixed(3);
      c.el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
    }

    renderer.render(scene, camera);
  });
  gsap.ticker.lagSmoothing(0);

  return {
    setPose,
    setLayoutMode,
    resetRotation,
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
      TP = THEME_PARAMS[t.theme] || THEME_PARAMS.editorial;
      light = t.mode === 'light';
      accent.set(t.accent);
      accent2.set(t.accent2);
      rim.color.copy(accent);
      edgeMat.color.copy(accent);
      screenUniforms.uAccent.value.copy(accent);
      screenUniforms.uAccent2.value.copy(accent2);
      applyThemeParams();
    },
  };
}
