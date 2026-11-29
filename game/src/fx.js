// fx.js — particles, glow sprites, lightning, camera shake, slow-mo.
import * as THREE from '../vendor/three.module.min.js';

function radialTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, inner); grad.addColorStop(0.35, outer); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const glowTex = radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.35)');
export const fireTex = radialTexture('rgba(255,240,180,1)', 'rgba(255,90,20,0.4)');
export const smokeTex = radialTexture('rgba(200,190,210,0.55)', 'rgba(120,110,140,0.12)');

export function makeGlowSprite(color, scale, opacity = 0.9) {
  const m = new THREE.SpriteMaterial({
    map: glowTex, color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const s = new THREE.Sprite(m); s.scale.setScalar(scale); return s;
}

// ---- particle pool (one Points cloud, fixed budget, no per-frame allocation) ----
const MAX = 1400;
export class Particles {
  constructor(scene) {
    this.scene = scene;
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.maxLife = new Float32Array(MAX);
    this.size = new Float32Array(MAX);
    this.baseSize = new Float32Array(MAX);
    this.grav = new Float32Array(MAX);
    this.head = 0; this.alive = 0; this.scale = 1; // v2: quality tier particle budget (1 / 0.8 / 0.5)
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      uniforms: {},
      vertexShader: `attribute float size; varying vec3 vC;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0);
        gl_PointSize = size * (240.0 / max(1.0,-mv.z)); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC;
        void main(){ vec2 uv = gl_PointCoord - 0.5; float d = length(uv);
        if (d > 0.5) discard; float a = smoothstep(0.5, 0.05, d); gl_FragColor = vec4(vC, a); }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }
  spawn(x, y, z, vx, vy, vz, life, r, g, b, size, grav = -9) {
    const i = this.head; this.head = (this.head + 1) % MAX;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
    this.life[i] = life; this.maxLife[i] = life; this.size[i] = size; this.baseSize[i] = size; this.grav[i] = grav;
  }
  burst(p, n, opt) {
    n = Math.max(1, Math.round(n * this.scale));
    const { speed = 6, up = 4, life = 0.9, color = [1, 0.6, 0.2], size = 1.6, grav = -9, spread = 1 } = opt || {};
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.35) * Math.PI;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.spawn(p.x + (Math.random() - 0.5) * spread, p.y + (Math.random() - 0.5) * spread * 0.5, p.z + (Math.random() - 0.5) * spread,
        Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + up * Math.random(), Math.sin(a) * Math.cos(e) * s,
        life * (0.6 + Math.random() * 0.8),
        color[0] * (0.8 + Math.random() * 0.4), color[1] * (0.8 + Math.random() * 0.4), color[2] * (0.8 + Math.random() * 0.4),
        size * (0.7 + Math.random() * 0.7), grav);
    }
  }
  explosion(p, power = 1) {
    this.burst(p, 46, { speed: 9 * power, up: 5, life: 0.8, color: [1, 0.62, 0.15], size: 2.4, grav: -4 });
    this.burst(p, 26, { speed: 5 * power, up: 7, life: 1.3, color: [1, 0.25, 0.08], size: 1.8, grav: -6 });
    this.burst(p, 22, { speed: 2.5, up: 2, life: 1.8, color: [0.45, 0.42, 0.5], size: 3.4, grav: 1.5 });
  }
  dust(p, n = 10) { this.burst(p, n, { speed: 2.2, up: 1.2, life: 1.1, color: [0.62, 0.55, 0.62], size: 2.6, grav: 0.6 }); }
  confetti(p) {
    const cols = [[1, 0.8, 0.2], [0.15, 0.9, 1], [1, 0.25, 0.9], [0.3, 1, 0.5], [1, 0.5, 0.2]];
    const n = Math.max(10, Math.round(90 * this.scale));
    for (let k = 0; k < n; k++) {
      const c = cols[k % cols.length];
      this.spawn(p.x, p.y + Math.random() * 2, p.z,
        (Math.random() - 0.5) * 7, 4 + Math.random() * 7, (Math.random() - 0.5) * 7,
        1.6 + Math.random(), c[0], c[1], c[2], 1.5, -5.5);
    }
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { if (this.size[i] !== 0) { this.size[i] = 0; any = true; } continue; }
      any = true;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] += this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.pos[i * 3 + 1] < 0.05 && this.grav[i] < 0) { this.pos[i * 3 + 1] = 0.05; this.vel[i * 3 + 1] *= -0.3; this.vel[i * 3] *= 0.7; this.vel[i * 3 + 2] *= 0.7; }
      const f = Math.max(0, this.life[i] / this.maxLife[i]);
      this.size[i] = this.baseSize[i] * (0.35 + 0.65 * f);
      if (this.life[i] <= 0) this.size[i] = 0;
    }
    if (any) {
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.color.needsUpdate = true;
      this.points.geometry.attributes.size.needsUpdate = true;
    }
  }
}

// ---- expanding shockwave ring ----
export class Shockwaves {
  constructor(scene) { this.scene = scene; this.list = []; }
  add(p, color = 0xffaa33, maxR = 9) {
    const geo = new THREE.RingGeometry(0.85, 1, 48);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2; m.position.copy(p); m.position.y = Math.max(0.15, p.y);
    this.scene.add(m); this.list.push({ m, t: 0, maxR });
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i]; s.t += dt * 2.2;
      const r = 0.5 + s.t * s.maxR;
      s.m.scale.setScalar(r); s.m.material.opacity = Math.max(0, 0.9 - s.t);
      if (s.t >= 1) { this.scene.remove(s.m); s.m.geometry.dispose(); s.m.material.dispose(); this.list.splice(i, 1); }
    }
  }
}

// ---- lightning bolt (jagged line, double flash) ----
export class Lightning {
  constructor(scene) {
    this.scene = scene;
    this.line = null; this.t = 0; this.active = false; this.nextIn = 6 + Math.random() * 8;
    this.flashLight = new THREE.PointLight(0xbfd4ff, 0, 300, 1.4);
    this.flashLight.position.set(0, 60, -60); scene.add(this.flashLight);
  }
  strike() {
    if (this.line) { this.scene.remove(this.line); this.line.geometry.dispose(); this.line.material.dispose(); }
    const x0 = (Math.random() - 0.5) * 130, z0 = -55 - Math.random() * 45;
    const pts = [new THREE.Vector3(x0, 70, z0)];
    let x = x0, z = z0;
    for (let y = 66; y > 4; y -= 7) { x += (Math.random() - 0.5) * 12; z += (Math.random() - 0.5) * 8; pts.push(new THREE.Vector3(x, y, z)); }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0xd6e6ff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending });
    this.line = new THREE.Line(geo, mat); this.line.renderOrder = 4;
    this.scene.add(this.line); this.t = 0; this.active = true;
    this.flashLight.position.set(x, 55, z); this.flashLight.intensity = 900;
    return { x, z };
  }
  update(dt, onThunder) {
    this.nextIn -= dt;
    if (this.nextIn <= 0 && !this.active) {
      const p = this.strike();
      this.nextIn = 8 + Math.random() * 12;
      if (onThunder) setTimeout(onThunder, 700 + Math.random() * 900);
      return p;
    }
    if (this.active) {
      this.t += dt;
      // double flash: bright, dip, bright, fade
      const f = this.t < 0.09 ? 1 : this.t < 0.16 ? 0.25 : this.t < 0.3 ? 0.85 : Math.max(0, 1 - (this.t - 0.3) / 0.25);
      if (this.line) this.line.material.opacity = f;
      this.flashLight.intensity = 900 * f;
      if (this.t > 0.55) {
        this.active = false; this.flashLight.intensity = 0;
        if (this.line) { this.scene.remove(this.line); this.line.geometry.dispose(); this.line.material.dispose(); this.line = null; }
      }
    }
    return null;
  }
}

// ---- camera shake + slow-mo state ----
export class Drama {
  constructor() {
    this.shake = 0; this.slowUntil = 0; this.slowScale = 0.3; this.time = 0;
  }
  addShake(a) { this.shake = Math.min(1.2, this.shake + a); }
  slowmo(seconds, scale = 0.28) { this.slowUntil = this.time + seconds; this.slowScale = scale; }
  get timeScale() { return this.time < this.slowUntil ? this.slowScale : 1; }
  update(dt) { this.time += dt; this.shake = Math.max(0, this.shake - dt * 1.6); }
  offset(out) {
    if (this.shake <= 0.01) { out.set(0, 0, 0); return out; }
    const s = this.shake * this.shake * 0.55;
    out.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    return out;
  }
}
