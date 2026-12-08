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

  // Dynamic camera views (auto-calibrated once small_office.glb loads!)
  const views = {
    home:      { pos: [1.6, 1.3, 1.5], target: [0, 0.9, 0] },
    about:     { pos: [1.1, 1.3, 1.1], target: [0, 1.1, 0] },
    systems:   { pos: [0.8, 1.0, 0.8], target: [0, 0.9, 0] },
    packaging: { pos: [1.0, 1.0, 1.0], target: [0, 0.8, 0] },
    journey:   { pos: [0.9, 1.0, 0.9], target: [0, 0.8, 0] },
    contact:   { pos: [1.1, 1.1, 1.1], target: [0, 0.9, 0] },
  };
  const camAnim = { px: 1.6, py: 1.3, pz: 1.5, tx: 0, ty: 0.9, tz: 0 };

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

      // Auto-kalibrasi kamera dari posisi nyata Table, Chair, Window, Screen, Painting, Notepad, Pot!
      const table = meshBoxes['Small Office_Table_0'];
      const screen = meshBoxes['Small Office_Screen_0'];
      const chair = meshBoxes['Small Office_Chair_0'];
      const win = meshBoxes['Small Office_Window_0'];
      const paintings = meshBoxes['Small Office_WallPictureFrames_0'] || meshBoxes['Small Office_Painting2_0'];
      const notepad = meshBoxes['Small Office_NotepadBook_0'];
      const deskPaint = meshBoxes['Small Office_DeskPainting_0'] || meshBoxes['Small Office_Cupboard_0'];
      const pot = meshBoxes['Small Office_Pot_0'] || meshBoxes['Small Office_Clockface_0'];

      if (table && screen && chair) {
        // Vektor arah dari meja ke kursi (= sisi pengguna duduk di depan meja!)
        const deskC = table.center.clone();
        const chairC = chair.center.clone();
        const toUser = new THREE.Vector3(chairC.x - deskC.x, 0, chairC.z - deskC.z);
        if (toUser.lengthSq() < 0.01) toUser.set(1, 0, 0);
        toUser.normalize();

        // Arah sinar matahari datang dari luar jendela masuk ke ruangan
        if (win) {
          const sunDir = win.center.clone().sub(deskC).normalize();
          sun.position.copy(win.center).addScaledVector(sunDir, 3.8).add(new THREE.Vector3(0, 2.5, 0));
        }

        // Home POV: duduk elegan agak mundur di belakang kursi, memandang meja + monitor + jendela + lukisan
        const homeTarget = screen.center.clone().lerp(deskC, 0.35);
        homeTarget.y = Math.max(table.box.max.y + 0.16, screen.center.y);
        const homePos = homeTarget.clone()
          .addScaledVector(toUser, 1.95)
          .add(new THREE.Vector3(0, 0.42, 0));

        // Geser sedikit menyamping agar komposisi ruangan, jendela & lukisan terlihat lega
        const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), toUser).normalize();
        homePos.addScaledVector(side, 0.35);

        views.home = { pos: [homePos.x, homePos.y, homePos.z], target: [homeTarget.x, homeTarget.y, homeTarget.z] };

        // [2] Systems: fokus tepat ke layar monitor & keyboard
        const sysT = screen.center.clone();
        const sysP = sysT.clone().addScaledVector(toUser, 0.92).add(new THREE.Vector3(0, 0.12, 0));
        views.systems = { pos: [sysP.x, sysP.y, sysP.z], target: [sysT.x, sysT.y, sysT.z] };

        // [1] About: fokus ke galeri lukisan dinding
        if (paintings) {
          const abT = paintings.center.clone();
          const abDir = homePos.clone().sub(abT).setY(0).normalize();
          const abP = abT.clone().addScaledVector(abDir, 1.35).add(new THREE.Vector3(0, 0.05, 0));
          views.about = { pos: [abP.x, abP.y, abP.z], target: [abT.x, abT.y, abT.z] };
        }

        // [3] Packaging: fokus ke sudut meja kanan / cupboard
        if (deskPaint) {
          const pkT = deskPaint.center.clone();
          const pkP = pkT.clone().addScaledVector(toUser, 1.05).add(new THREE.Vector3(0, 0.28, 0));
          views.packaging = { pos: [pkP.x, pkP.y, pkP.z], target: [pkT.x, pkT.y, pkT.z] };
        }

        // [4] Journey & CV: fokus ke NotepadBook di atas meja
        if (notepad) {
          const jrT = notepad.center.clone();
          const jrP = jrT.clone().addScaledVector(toUser, 0.78).add(new THREE.Vector3(0, 0.48, 0));
          views.journey = { pos: [jrP.x, jrP.y, jrP.z], target: [jrT.x, jrT.y, jrT.z] };
        }

        // [5] Contact: fokus ke tanaman pot / sudut meja
        if (pot) {
          const ctT = pot.center.clone();
          const ctP = ctT.clone().addScaledVector(toUser, 1.05).add(new THREE.Vector3(0, 0.34, 0));
          views.contact = { pos: [ctP.x, ctP.y, ctP.z], target: [ctT.x, ctT.y, ctT.z] };
        }

        // Tambahkan Sculta Optical Disc Drive di atas meja tepat di sebelah monitor!
        gltfLoader.load('models/disc-drive.glb', (dGltf) => {
          const drive = dGltf.scene;
          const drivePos = screen.center.clone()
            .addScaledVector(side, -0.34)
            .addScaledVector(toUser, 0.08);
          drivePos.y = table.box.max.y;
          drive.position.copy(drivePos);
          drive.lookAt(drivePos.clone().add(toUser));
          drive.scale.setScalar(0.75);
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

      // Snap awal ke home tanpa loncatan
      camAnim.px = views.home.pos[0];
      camAnim.py = views.home.pos[1];
      camAnim.pz = views.home.pos[2];
      camAnim.tx = views.home.target[0];
      camAnim.ty = views.home.target[1];
      camAnim.tz = views.home.target[2];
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

    const pAmt = focusedId === 'home' ? 0.18 : 0.05;
    camera.position.set(camAnim.px + pointer.x * pAmt, camAnim.py + pointer.y * pAmt * 0.65, camAnim.pz);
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
