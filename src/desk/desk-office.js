/* =====================================================================
   desk-office.js - Full Real-Time 3D Blender Room (small_office.glb)
   Loads the WebP-optimized Sketchfab/Blender 3D office with GLTFLoader,
   auto-calibrates world-space camera views from actual mesh bounding boxes,
   maps LIVE C:\SYSTEMS canvas onto the 3D monitor screen, wires 5 clickable
   3D hotspots + hover highlight + Bright/Sunset/Night lighting + Sculta disc drive.
   ===================================================================== */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import gsap from 'gsap';

const MOODS = {
  bright: {
    bg: 0xcfe2ee,
    hemiSky: 0xfff8ec,
    hemiGround: 0x7d6b58,
    hemiInt: 1.05,
    sunColor: 0xfff2d6,
    sunInt: 2.1,
    fillInt: 0.55,
    lampInt: 0.45,
    emissiveInt: 0.85,
    envInt: 0.52,
    exposure: 1.02,
    backdropTint: 0xffffff,
  },
  sunset: {
    bg: 0x5c3d46,
    hemiSky: 0xffc091,
    hemiGround: 0x3b2722,
    hemiInt: 0.72,
    sunColor: 0xff8942,
    sunInt: 1.85,
    fillInt: 0.35,
    lampInt: 1.8,
    emissiveInt: 2.2,
    envInt: 0.38,
    exposure: 0.96,
    backdropTint: 0xffb88c,
  },
  night: {
    bg: 0x0d1426,
    hemiSky: 0x4f6ba8,
    hemiGround: 0x12101a,
    hemiInt: 0.42,
    sunColor: 0x7da2e8,
    sunInt: 0.55,
    fillInt: 0.18,
    lampInt: 3.4,
    emissiveInt: 3.8,
    envInt: 0.22,
    exposure: 0.95,
    backdropTint: 0x263861,
  },
};

/* ---------- Live Animated Monitor OS CanvasTexture ---------- */
function createLiveScreenTexture() {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 432;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.flipY = true;

  const items = [
    ['PRISM', 'BOM Crosscheck', '#38bdf8'],
    ['MPS', 'Spec Approval', '#fb7185'],
    ['BCPRC', 'KPI Readiness', '#60a5fa'],
    ['GMATE', 'Item Checker', '#fbbf24'],
    ['NPRMS', 'NPD Schedule', '#818cf8'],
    ['P-ONE', 'Activity Hub', '#2dd4bf'],
    ['PCKG', 'Unified Portal', '#94a3b8'],
  ];

  function draw(t) {
    g.fillStyle = '#0f141e';
    g.fillRect(0, 0, c.width, c.height);

    g.fillStyle = '#182132';
    g.fillRect(0, 0, c.width, 36);
    ['#ef4444', '#f59e0b', '#22c55e'].forEach((col, i) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(20 + i * 16, 18, 5, 0, Math.PI * 2);
      g.fill();
    });
    g.fillStyle = 'rgba(226,232,240,0.8)';
    g.font = '600 13px monospace';
    g.fillText('C:\\SYSTEMS  ·  7 LIVE ENGINEERING APPS', 80, 22);

    g.fillStyle = '#131a27';
    g.fillRect(0, 36, 200, c.height - 36);
    const activeIdx = Math.floor(t * 0.45) % items.length;
    items.forEach(([code, sub, col], i) => {
      const y = 56 + i * 52;
      if (i === activeIdx) {
        g.fillStyle = 'rgba(56,189,248,0.18)';
        g.fillRect(10, y - 10, 180, 42);
        g.fillStyle = col;
        g.fillRect(10, y - 10, 4, 42);
      }
      g.fillStyle = i === activeIdx ? '#ffffff' : 'rgba(203,213,225,0.75)';
      g.font = '700 14px "Plus Jakarta Sans", sans-serif';
      g.fillText(code, 24, y + 7);
      g.fillStyle = 'rgba(148,163,184,0.7)';
      g.font = '500 11px "Plus Jakarta Sans", sans-serif';
      g.fillText(sub, 24, y + 23);
    });

    const [curCode, curSub, curCol] = items[activeIdx];
    g.fillStyle = '#ffffff';
    g.font = '700 24px "Plus Jakarta Sans", sans-serif';
    g.fillText(`${curCode} · ${curSub}`, 226, 86);
    g.fillStyle = '#94a3b8';
    g.font = '500 13px "Plus Jakarta Sans", sans-serif';
    g.fillText('Click monitor to insert disc & launch live system', 226, 110);

    const bars = [0.55, 0.84, 0.64, 0.94, 0.78, 0.90, 0.72, 0.92];
    bars.forEach((b, i) => {
      const wave = Math.sin(t * 2.0 + i * 0.75) * 0.07;
      const bh = Math.max(24, (b + wave) * 210);
      g.fillStyle = i % 2 === 0 ? curCol : '#34d399';
      g.fillRect(230 + i * 62, 390 - bh, 38, bh);
    });
    tex.needsUpdate = true;
  }
  draw(0);
  return { tex, draw };
}

/* ---------- Map mesh names in small_office.glb to our 5 portfolio hotspots ---------- */
function classifyHotspot(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('wallpicture') || n.includes('painting')) {
    if (n.includes('desk')) return 'packaging';
    return 'about';
  }
  if (n.includes('screen') || n.includes('keyboard')) return 'systems';
  if (n.includes('cupboard')) return 'packaging';
  if (n.includes('notepad')) return 'journey';
  if (n.includes('pot') || n.includes('leaves') || n.includes('clock')) return 'contact';
  return null;
}

export function createDeskOffice({ canvas, onSelect, onHover, onProgress, onReady }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = MOODS.bright.exposure;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(MOODS.bright.bg);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = MOODS.bright.envInt;

  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.05, 100);
  camera.position.set(1.8, 1.35, 1.6);
  const lookTarget = new THREE.Vector3(0, 0.9, 0);
  camera.lookAt(lookTarget);

  /* ---------- Studio Lighting ---------- */
  const hemi = new THREE.HemisphereLight(MOODS.bright.hemiSky, MOODS.bright.hemiGround, MOODS.bright.hemiInt);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(MOODS.bright.sunColor, MOODS.bright.sunInt);
  sun.position.set(-4.5, 4.2, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const fillLight = new THREE.DirectionalLight(0xfff5e4, MOODS.bright.fillInt);
  fillLight.position.set(3.5, 2.8, 3.0);
  scene.add(fillLight);

  const ceilingLamp = new THREE.PointLight(0xffcf87, MOODS.bright.lampInt, 7.5, 1.6);
  ceilingLamp.position.set(0, 2.1, 0);
  scene.add(ceilingLamp);

  const monitorScreen = createLiveScreenTexture();
  const hotspotMeshes = [];
  const meshBoxes = {};
  let emissiveMat = null;
  let backdropMat = null;
  let glbDiscMesh = null;
  let glbDiscBaseZ = 0;

  // Exact interior camera views calibrated from small_office.glb world bounding box
  // Room interior: X [-1.25..1.25], Y [0.00..2.50], Z [-1.25..3.23] (Window at Z = -1.65)
  const views = {
    home:      { pos: [-0.26, 1.48, 1.95], target: [0.10, 1.18, -0.85] },
    about:     { pos: [-0.42, 1.64, 0.36], target: [1.22, 1.68, 0.33] },
    systems:   { pos: [0.48, 1.16, 0.22],  target: [0.59, 1.10, -0.69] },
    packaging: { pos: [-0.30, 0.96, 1.42], target: [1.08, 0.52, 1.62] },
    journey:   { pos: [0.14, 1.38, 0.12],  target: [0.14, 0.87, -0.62] },
    contact:   { pos: [-0.42, 1.24, 0.10], target: [-1.04, 0.98, -1.04] },
  };
  const camAnim = {
    px: views.home.pos[0], py: views.home.pos[1], pz: views.home.pos[2],
    tx: views.home.target[0], ty: views.home.target[1], tz: views.home.target[2],
  };

  const gltfLoader = new GLTFLoader();
  gltfLoader.load(
    'models/small_office.glb',
    (gltf) => {
      const root = gltf.scene;
      scene.add(root);
      root.updateWorldMatrix(true, true);

      // Hitung bounding box seluruh ruangan & posisikan lantai di Y = 0
      const floorMesh = root.getObjectByName('Small Office_Floor_0');
      if (floorMesh) {
        const fb = new THREE.Box3().setFromObject(floorMesh);
        root.position.y -= fb.min.y;
        root.updateWorldMatrix(true, true);
      }

      // Traverse seluruh mesh: aktifkan shadow, klasifikasi hotspot, ganti tekstur Screen, catat bounding box!
      root.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = true;
        obj.receiveShadow = true;

        const name = obj.name || '';
        const box = new THREE.Box3().setFromObject(obj);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        meshBoxes[name] = { box, center, size, obj };

        // Layar monitor hidup!
        if (name.includes('Screen')) {
          obj.material = new THREE.MeshStandardMaterial({
            map: monitorScreen.tex,
            emissive: new THREE.Color(0xffffff),
            emissiveMap: monitorScreen.tex,
            emissiveIntensity: 0.55,
            roughness: 0.25,
            metalness: 0.1,
          });
        }

        // Lampu plafon emissive
        if (name.includes('LightEmissive')) {
          emissiveMat = obj.material;
          if (emissiveMat) {
            emissiveMat.emissive = new THREE.Color(0xffdfa6);
            emissiveMat.emissiveIntensity = MOODS.bright.emissiveInt;
          }
          ceilingLamp.position.copy(center).add(new THREE.Vector3(0, -0.18, 0));
        }

        // Backdrop luar jendela (biar ikut berubah warna saat Bright/Sunset/Night!)
        if (name.includes('Backdrop')) {
          backdropMat = obj.material;
          obj.castShadow = false;
        }

        const hs = classifyHotspot(name);
        if (hs) {
          obj.userData.hotspotId = hs;
          hotspotMeshes.push(obj);
        }
      });

      // Posisi matahari dari luar jendela (-Z) masuk ke dalam ruangan
      sun.position.set(-0.4, 3.2, -4.2);

      // Tambahkan Sculta Optical Disc Drive di atas meja tepat di sebelah kiri monitor!
      const table = meshBoxes['Small Office_Table_0'];
      const screen = meshBoxes['Small Office_Screen_0'];
      if (table && screen) {
        gltfLoader.load('models/disc-drive.glb', (dGltf) => {
          const drive = dGltf.scene;
          drive.position.set(screen.center.x - 0.36, table.box.max.y, screen.center.z + 0.08);
          drive.scale.setScalar(0.78);
          drive.traverse((o) => {
            if (o.isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
              o.userData.hotspotId = 'systems';
              hotspotMeshes.push(o);
              if (/disc/i.test(o.name)) {
                glbDiscMesh = o;
                glbDiscBaseZ = o.position.z;
              }
            }
          });
          scene.add(drive);
        });
      }

      onProgress?.(100);
      onReady?.();
    },
    (xhr) => {
      if (xhr.total) onProgress?.(Math.min(96, Math.round((xhr.loaded / xhr.total) * 100)));
    },
    (err) => {
      console.error('Failed to load small_office.glb', err);
      onReady?.();
    },
  );

  /* ---------- Raycasting Hover & Click + Smooth Mouse Parallax / Drag ---------- */
  const raycaster = new THREE.Raycaster();
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let hoveredId = null;
  let focusedId = 'home';

  const getHit = (clientX, clientY) => {
    const ndc = new THREE.Vector2((clientX / innerWidth) * 2 - 1, -((clientY / innerHeight) * 2 - 1));
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(hotspotMeshes, false);
    return hits[0]?.object?.userData?.hotspotId || null;
  };

  canvas.addEventListener('pointermove', (e) => {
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
  });

  canvas.addEventListener('click', (e) => {
    const hit = getHit(e.clientX, e.clientY);
    if (hit) {
      focus(hit);
      onSelect?.(hit);
    }
  });

  function focus(id = 'home') {
    focusedId = id;
    const v = views[id] || views.home;
    gsap.to(camAnim, {
      px: v.pos[0],
      py: v.pos[1],
      pz: v.pos[2],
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
    const bgCol = new THREE.Color(m.bg);
    gsap.to(scene.background, { r: bgCol.r, g: bgCol.g, b: bgCol.b, duration: 0.9 });
    hemi.color.setHex(m.hemiSky);
    hemi.groundColor.setHex(m.hemiGround);
    gsap.to(hemi, { intensity: m.hemiInt, duration: 0.9 });
    sun.color.setHex(m.sunColor);
    gsap.to(sun, { intensity: m.sunInt, duration: 0.9 });
    gsap.to(fillLight, { intensity: m.fillInt, duration: 0.9 });
    gsap.to(ceilingLamp, { intensity: m.lampInt, duration: 0.9 });
    gsap.to(scene, { environmentIntensity: m.envInt, duration: 0.9 });
    if (emissiveMat) gsap.to(emissiveMat, { emissiveIntensity: m.emissiveInt, duration: 0.9 });
    if (backdropMat && backdropMat.color) {
      const bc = new THREE.Color(m.backdropTint);
      gsap.to(backdropMat.color, { r: bc.r, g: bc.g, b: bc.b, duration: 0.9 });
    }
    renderer.toneMappingExposure = m.exposure;
  }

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

  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });

  /* ---------- Render Loop ---------- */
  let t = 0;
  let lastScreenDraw = 0;
  gsap.ticker.add((_, dtMs) => {
    const dt = Math.min(dtMs / 1000, 0.05);
    t += dt;

    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;

    const pAmt = focusedId === 'home' ? 0.14 : 0.04;
    const cx = THREE.MathUtils.clamp(camAnim.px + pointer.x * pAmt, -1.06, 1.06);
    const cy = THREE.MathUtils.clamp(camAnim.py + pointer.y * pAmt * 0.6, 0.45, 2.25);
    camera.position.set(cx, cy, camAnim.pz);
    lookTarget.set(camAnim.tx, camAnim.ty, camAnim.tz);
    camera.lookAt(lookTarget);

    if (t - lastScreenDraw > 0.14) {
      lastScreenDraw = t;
      monitorScreen.draw(t);
    }

    renderer.render(scene, camera);
  });

  return { focus, setMood, triggerDiscInsert };
}
