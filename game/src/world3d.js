// world3d.js — renderer, sunset sky, lights, ground + pit + finish line + backdrop.
import * as THREE from '../vendor/three.module.min.js';
import { makeGlowSprite } from './fx.js';

export function makeCheckerTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) {
    g.fillStyle = (x + y) % 2 ? '#111' : '#f5f5f5'; g.fillRect(x * 16, y * 16, 16, 16);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeTntTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#c81e1e'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#f5f5f5'; g.fillRect(0, 44, 128, 40);
  g.fillStyle = '#111'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('TNT', 64, 65);
  g.fillStyle = '#ffdd55'; g.fillRect(54, 0, 20, 10);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; // VERY HIGH shadows
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  // Volumetric-feel fog (v2): exponential fog so distant haze thickens with
  // depth; density is set per quality tier by fx2.js. Sky shader ignores fog.
  scene.fog = new THREE.FogExp2(0x2a1238, 0.0035);

  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);

  // ---- sunset sky dome (gradient shader, sun glow baked in) ----
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x12082b) },
      mid: { value: new THREE.Color(0x6b1e5e) },
      low: { value: new THREE.Color(0xff7b2f) },
      sunDir: { value: new THREE.Vector3(-0.45, 0.16, -0.88).normalize() },
      sunCol: { value: new THREE.Color(0xffd9a0) },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vDir; uniform vec3 top, mid, low, sunCol; uniform vec3 sunDir;
      void main(){
        float h = clamp(vDir.y, -0.08, 1.0);
        vec3 col = mix(low, mid, smoothstep(0.0, 0.22, h));
        col = mix(col, top, smoothstep(0.18, 0.65, h));
        float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
        col += sunCol * (pow(s, 220.0) * 1.4 + pow(s, 18.0) * 0.55 + pow(s, 4.0) * 0.22);
        // faint horizon band
        col += vec3(1.0, 0.45, 0.15) * pow(max(0.0, 1.0 - abs(vDir.y) * 6.0), 3.0) * 0.18;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 20), skyMat);
  scene.add(sky);

  // stars (upper sky only)
  {
    const n = 260, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = 0.25 + Math.random() * 1.1, r = 260;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * r; pos[i * 3 + 1] = Math.sin(e) * r; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: 0xdde4ff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.75, fog: false });
    scene.add(new THREE.Points(g, m));
  }

  // ---- sun glow sprite + drifting clouds ----
  const sun = makeGlowSprite(0xffc27a, 90, 0.95);
  sun.position.set(-95, 34, -190); scene.add(sun);
  const sunCore = makeGlowSprite(0xfff3cf, 34, 1);
  sunCore.position.copy(sun.position); scene.add(sunCore);
  const clouds = [];
  for (let i = 0; i < 12; i++) {
    const c = makeGlowSprite(i % 2 ? 0xff9a66 : 0xb678ff, 26 + Math.random() * 30, 0.16 + Math.random() * 0.12);
    c.position.set((Math.random() - 0.5) * 320, 42 + Math.random() * 42, -120 - Math.random() * 90);
    c.material.rotation = Math.random() * Math.PI;
    scene.add(c); clouds.push(c);
  }

  // ---- lights ----
  const sunLight = new THREE.DirectionalLight(0xffb36b, 3.2);
  sunLight.position.set(-38, 42, -62);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048); // ULTRA shadow resolution
  sunLight.shadow.camera.left = -42; sunLight.shadow.camera.right = 42;
  sunLight.shadow.camera.top = 42; sunLight.shadow.camera.bottom = -42;
  sunLight.shadow.camera.near = 5; sunLight.shadow.camera.far = 200;
  sunLight.shadow.bias = -0.0004; sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight); scene.add(sunLight.target);
  const hemi = new THREE.HemisphereLight(0x8a5cff, 0x2a1608, 0.85);
  scene.add(hemi);
  const rim = new THREE.DirectionalLight(0x2ee6ff, 0.7);
  rim.position.set(40, 18, 50); scene.add(rim);
  // warm point lights over the arena
  const warm1 = new THREE.PointLight(0xff8a3d, 260, 55, 1.8); warm1.position.set(-14, 9, -8); scene.add(warm1);
  const warm2 = new THREE.PointLight(0xff3df0, 160, 50, 1.8); warm2.position.set(16, 8, 10); scene.add(warm2);

  // ---- ground: 4 tiles leaving a glowing pit (bridge gap) ----
  // pit rect: x in [-4, 4], z in [-18, -10]
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x241d33, roughness: 0.85, metalness: 0.15 });
  const groundTop = new THREE.MeshStandardMaterial({ color: 0x2e2547, roughness: 0.6, metalness: 0.35 });
  function tile(x0, x1, z0, z1, mat) {
    const w = x1 - x0, d = z1 - z0;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1, d), mat || groundMat);
    m.position.set((x0 + x1) / 2, -0.5, (z0 + z1) / 2);
    m.receiveShadow = true; scene.add(m); return m;
  }
  tile(-70, -4, -70, 70); tile(4, 70, -70, 70);
  tile(-4, 4, -10, 70, groundTop); tile(-4, 4, -70, -18, groundTop);
  // pit walls + lava glow floor
  const pitWallMat = new THREE.MeshStandardMaterial({ color: 0x120a1e, roughness: 0.9 });
  const pitFloor = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x3a0d02, emissive: 0xff4400, emissiveIntensity: 1.6, roughness: 0.4 }));
  pitFloor.position.set(0, -6.2, -14); scene.add(pitFloor);
  const pitGlow = makeGlowSprite(0xff5500, 16, 0.55); pitGlow.position.set(0, -4.6, -14); scene.add(pitGlow);
  // pit side walls (visual)
  for (const [x, z, w, d] of [[0, -18, 8, 0.4], [0, -10, 8, 0.4], [-4, -14, 0.4, 8], [4, -14, 0.4, 8]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 6, d), pitWallMat);
    wall.position.set(x, -3, z); scene.add(wall);
  }
  // glowing pit edge strips
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xff7b2f });
  for (const [x, z, w, d] of [[0, -18.1, 8.4, 0.22], [0, -9.9, 8.4, 0.22], [-4.1, -14, 0.22, 8.4], [4.1, -14, 0.22, 8.4]]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), edgeMat);
    e.position.set(x, 0.03, z); scene.add(e);
  }
  // neon grid lines on the arena floor
  const grid = new THREE.GridHelper(120, 60, 0x2ee6ff, 0x3a2a66);
  grid.position.y = 0.02; grid.material.transparent = true; grid.material.opacity = 0.22; scene.add(grid);
  // arena ring
  const ring = new THREE.Mesh(new THREE.RingGeometry(25.6, 26.4, 96),
    new THREE.MeshBasicMaterial({ color: 0x2ee6ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; scene.add(ring);
  const ringGlow = makeGlowSprite(0x2ee6ff, 54, 0.12); ringGlow.position.set(0, 1, 0); scene.add(ringGlow);

  // ---- finish line (z = +20), wide enough for the west car lane (x=-14) ----
  const finishTex = makeCheckerTexture();
  const finish = new THREE.Mesh(new THREE.PlaneGeometry(32, 1.6),
    new THREE.MeshStandardMaterial({ map: finishTex, roughness: 0.5, emissive: 0xffffff, emissiveMap: finishTex, emissiveIntensity: 0.25 }));
  finish.rotation.x = -Math.PI / 2; finish.position.set(0, 0.04, 20); finish.receiveShadow = true; scene.add(finish);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x111122, roughness: 0.4, metalness: 0.7, emissive: 0x2ee6ff, emissiveIntensity: 0.7 });
  for (const x of [-16.2, 16.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 5.4, 12), postMat);
    post.position.set(x, 2.7, 20); post.castShadow = true; scene.add(post);
    const tip = makeGlowSprite(0x2ee6ff, 3.2, 0.9); tip.position.set(x, 5.5, 20); scene.add(tip);
  }
  const bannerGlow = makeGlowSprite(0xffc93d, 12, 0.35); bannerGlow.position.set(0, 5, 20); scene.add(bannerGlow);

  // ---- distant city silhouette ring (drama backdrop) ----
  const cityMat = new THREE.MeshStandardMaterial({ color: 0x1a0f30, roughness: 1, metalness: 0 });
  const city = new THREE.Group();
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + rnd() * 0.1;
    const r = 95 + rnd() * 55;
    const w = 6 + rnd() * 14, h = 10 + rnd() * 42, d = 6 + rnd() * 10;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cityMat);
    b.position.set(Math.cos(a) * r, h / 2 - 0.5, Math.sin(a) * r);
    b.rotation.y = -a; city.add(b);
    if (rnd() < 0.5) { // lit windows strip
      const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, h * 0.5),
        new THREE.MeshBasicMaterial({ color: rnd() < 0.5 ? 0xffb36b : 0x2ee6ff, transparent: true, opacity: 0.5 }));
      win.position.set(Math.cos(a) * (r - d / 2 - 0.1), h / 2, Math.sin(a) * (r - d / 2 - 0.1));
      win.rotation.y = -a - Math.PI / 2; city.add(win);
    }
  }
  scene.add(city);

  // ---- start ramp (decorative platform, east side — clear of the car lane) ----
  const rampBase = new THREE.Mesh(new THREE.BoxGeometry(4, 0.5, 6),
    new THREE.MeshStandardMaterial({ color: 0x3a2a55, roughness: 0.6, metalness: 0.3 }));
  rampBase.position.set(16, 0.25, 8); rampBase.receiveShadow = true; rampBase.castShadow = true; scene.add(rampBase);

  return { renderer, scene, camera, sunLight, hemi, clouds, sun, sunCore, pitGlow, pitFloor };
}

export function resizeWorld(w, canvas, camera) {
  const width = canvas.clientWidth || window.innerWidth;
  const height = canvas.clientHeight || window.innerHeight;
  w.renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
