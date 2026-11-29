// fx2.js — TOPPLE CITY 3D v2 visual-effects integration (authored in-session).
//
// Wires the vendored NEON VICE effect modules (game/vendor/*.min.js, loaded as
// classic scripts before this module; their factories live on
// window.NeonVicePost / window.NeonViceEffects) into the game loop, plus
// authored v2 effects of our own: lens flare on explosions, blob-shadow
// contact darkening (FAKE ambient occlusion), lava bounce light (FAKE global
// illumination), wrap-lighting emissive tint (FAKE subsurface scattering),
// and the quality-tier system. Nothing here changes gameplay: parts,
// physics, presets and challenges are untouched.
//
// Honesty map (see BUILD-NOTES.md for the full list):
//   REAL  — HDR bloom, ACES grade, vignette, film grain, chromatic
//           aberration, fake-DoF blend (all inside the post pipeline),
//           verlet cloth flags, animated caustics texture on the lava,
//           glass-shard debris, particle fire/smoke/sparks.
//   FAKE  — god-ray light shafts (additive cones, not computed light),
//           wet-floor streaks (stand-in for screen-space reflections),
//           blob shadows (stand-in for SSAO), lava bounce light +
//           hemisphere light (stand-in for global illumination), wrap
//           emissive tint (stand-in for subsurface scattering).
//   NEVER — true path-traced ray tracing, real Lumen, real fluid simulation.

import * as THREE from '../vendor/three.module.min.js';
import { makeGlowSprite } from './fx.js';

// ---- quality tiers (default High) ----
// pixelRatio cap / shadow map / post pipeline / DoF / bloom strength /
// god-ray intensity / particle budget / wet streaks / fog density / blobs.
export const QUALITY_TIERS = {
  veryhigh: { label: 'VERY HIGH', pixelRatio: 2, shadow: 2048, post: true, dof: true, bloom: 0.9, godrays: 1, particles: 1, wet: 0.7, fog: 0.0045, blobs: true },
  high: { label: 'HIGH', pixelRatio: 1.5, shadow: 1024, post: true, dof: false, bloom: 0.7, godrays: 1, particles: 0.8, wet: 0.55, fog: 0.0035, blobs: true },
  medium: { label: 'MEDIUM', pixelRatio: 1, shadow: 512, post: false, dof: false, bloom: 0, godrays: 0, particles: 0.5, wet: 0, fog: 0.002, blobs: false },
};
export const QUALITY_ORDER = ['high', 'veryhigh', 'medium'];

function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.6)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); return t;
}

export function createFx2(scene, W, fx, canvas) {
  const E = window.NeonViceEffects || {};
  const renderer = W.renderer;
  const api = { tier: 'high', post: null, ready: false, errors: [] };
  const need = (name, fn) => {
    if (typeof fn !== 'function') { api.errors.push('missing effect factory: ' + name); return null; }
    try { return fn(); } catch (err) { api.errors.push(name + ': ' + (err && err.message ? err.message : err)); return null; }
  };

  // ---- post pipeline: HDR bloom + FAKE DoF + ACES + vignette/grain/CA ----
  api.post = need('post', () => window.NeonVicePost.createPost(renderer, { enabled: true, exposure: 1.15 }));

  // ---- god-ray shafts (FAKE): sunset shafts over the city + one over lava ----
  api.rays = need('godrays', () => E.createGodRays(scene, [
    { x: -28, y: 26, z: -42 }, { x: -18, y: 22, z: -58 },
    { x: -38, y: 28, z: -28 }, { x: 0, y: 14, z: -14 },
  ]));

  // ---- verlet cloth flags (REAL cloth sim, simple) ----
  api.flags = [];
  for (const [x, y, z] of [[-10, 3.4, -6], [8.5, 3.4, -6], [14, 3.4, 14]]) {
    const f = need('cloth', () => E.createFlag(scene, x, y, z));
    if (f) api.flags.push(f);
  }

  // ---- lava caustics (FAKE light pattern: animated drawn texture) ----
  api.caustics = need('caustics', () => E.createCausticsTexture());
  if (api.caustics && W.pitFloor) {
    const m = W.pitFloor.material;
    m.emissiveMap = api.caustics;
    m.emissive = new THREE.Color(0xff4400);
    m.emissiveIntensity = 2.2;
    api.caustics.repeat.set(2, 2);
  }

  // ---- wet floor streaks (FAKE SSR: additive light strips, no reflection) ----
  api.wet = need('wet', () => E.createWetStreaks(scene));
  if (api.wet) {
    api.wet.addStreak(0, -9.2, 8, 2.5, 0xff5500);
    api.wet.addStreak(0, -18.8, 8, 2.5, 0xff5500);
    api.wet.addStreak(-5.2, -14, 2.5, 8, 0xff7722);
    api.wet.addStreak(5.2, -14, 2.5, 8, 0xff7722);
    api.wet.addStreak(0, 18.6, 12, 2, 0x19e3ff); // finish-line neon spill
  }

  // ---- neon billboards over the finish posts (emissive panel + glow) ----
  api.signs = [];
  for (const [x, color] of [[-16.2, 0x19e3ff], [16.2, 0xff2d78]]) {
    const s = need('neon', () => E.createNeonSign(scene, x, 6.0, 20, 3.2, 1.1, color));
    if (s) {
      s.group.rotation.y = Math.PI; // face the incoming car (-z)
      // shrink the factory's big glow sprite: at full size it reads as a
      // cyan/magenta smudge instead of a billboard
      s.group.traverse((o) => { if (o.isSprite) o.scale.set(3.2 * 1.3, 1.1 * 1.3, 1); });
      api.signs.push(s);
    }
  }

  // ---- lava bounce light (FAKE GI: a warm point light rising from the pit) ----
  api.lavaLight = new THREE.PointLight(0xff5500, 140, 26, 1.8);
  api.lavaLight.position.set(0, 0.8, -14);
  scene.add(api.lavaLight);

  // ---- lens flare pool (authored): bright sprites fired on explosions ----
  const flares = [];
  api.spawnFlare = (p, camera) => {
    if (!camera) return;
    const dir = new THREE.Vector3().copy(camera.position).sub(p).normalize();
    const group = new THREE.Group();
    const specs = [[0, 11, 0xfff2b0, 1], [0.35, 5, 0x9fd8ff, 0.7], [0.6, 3, 0xff9a66, 0.6], [-0.3, 4, 0xffd9a0, 0.5]];
    for (const [along, scale, color, op] of specs) {
      const s = makeGlowSprite(color, scale, op);
      s.position.copy(p).addScaledVector(dir, along * 6);
      group.add(s);
    }
    scene.add(group);
    flares.push({ group, t: 0 });
  };
  api.updateFlares = (dt) => {
    for (let i = flares.length - 1; i >= 0; i--) {
      const f = flares[i]; f.t += dt * 1.8;
      const k = Math.max(0, 1 - f.t);
      f.group.children.forEach((s, j) => { s.material.opacity = [1, 0.7, 0.6, 0.5][j] * k; s.scale.setScalar([11, 5, 3, 4][j] * (1 + f.t * 0.6)); });
      if (f.t >= 1) { scene.remove(f.group); f.group.children.forEach((s) => s.material.dispose()); flares.splice(i, 1); }
    }
  };

  // ---- glass-shard debris (visual only; physics stays cannon-es) ----
  const shardBursts = [];
  api.burstShards = (p) => {
    const s = need('shards', () => E.glassShards(scene, p.x, p.y, p.z));
    if (s) shardBursts.push({ s, age: 0 });
  };
  api.updateShards = (dt) => {
    for (let i = shardBursts.length - 1; i >= 0; i--) {
      const b = shardBursts[i]; b.age += dt; b.s.update(dt);
      if (b.age > 2.6) shardBursts.splice(i, 1);
    }
  };

  // ---- blob shadows (FAKE SSAO / contact darkening): flat dark discs that
  // follow low bodies and fade with height. Real PCFSoft shadows still do
  // the heavy lifting; these only darken contact points the shadow map
  // misses between stacked blocks. ----
  const blobTex = blobTexture();
  const BLOBS = 48;
  api.blobs = [];
  for (let i = 0; i < BLOBS; i++) {
    const mat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0, depthWrite: false, color: 0x000000 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    m.rotation.x = -Math.PI / 2; m.position.y = 0.06; m.renderOrder = 1;
    scene.add(m); api.blobs.push(m);
  }
  api.updateBlobs = (bodies, on) => {
    let used = 0;
    if (on) {
      for (const b of bodies) {
        if (used >= BLOBS) break;
        const y = b.position.y;
        if (y > 7 || y < 0.1) continue;
        const u = b.userData || {};
        const w = u.kind === 'ball' || u.kind === 'wheel' || u.kind === 'cylinder'
          ? (u.r || 0.5) * 2.4 : Math.max(u.sx || 1, u.sz || 1) * 1.25;
        const m = api.blobs[used++];
        m.position.set(b.position.x, 0.06, b.position.z);
        m.scale.set(w, w, 1);
        m.material.opacity = 0.55 * (1 - y / 7);
      }
    }
    for (let i = used; i < BLOBS; i++) api.blobs[i].material.opacity = 0;
  };

  // ---- wrap lighting (FAKE SSS): warm the emissive of part materials once,
  // so blocks look lit from within at their edges instead of flat black in
  // shadow. Materials are shared/cached in presets.js, so one pass covers
  // every part created later too. ----
  let wrapDone = false;
  api.applyWrap = () => {
    if (wrapDone) return;
    wrapDone = true;
    const warm = new THREE.Color(0xff6a2a);
    const seen = new Set();
    scene.traverse((o) => {
      if (!o.isMesh || !o.material || !o.material.isMeshStandardMaterial) return;
      const m = o.material;
      if (seen.has(m) || m.emissiveIntensity !== 0.9) return;
      seen.add(m);
      m.emissive.lerp(warm, 0.22);
    });
  };

  // ---- quality tiers ----
  api.applyQuality = (name) => {
    const t = QUALITY_TIERS[name] || QUALITY_TIERS.high;
    api.tier = name in QUALITY_TIERS ? name : 'high';
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, t.pixelRatio));
    const sun = W.sunLight;
    sun.shadow.mapSize.set(t.shadow, t.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    if (api.post) {
      api.post.enabled = t.post;
      api.post.setQuality(api.tier);
      if (typeof api.post.setDof === 'function') api.post.setDof(t.dof);
      // SSAO (depth-based, Very High only). Verdict lives in BUILD-NOTES.md
      // after the cover-shot comparison; blob shadows stay as the fallback.
      if (typeof api.post.setSsao === 'function') api.post.setSsao(api.tier === 'veryhigh');
    }
    if (api.rays) { api.rays.group.visible = t.godrays > 0; api.rays.setIntensity(t.godrays); }
    if (api.wet) api.wet.setWet(t.wet);
    if (fx && fx.particles) fx.particles.scale = t.particles;
    if (scene.fog && scene.fog.isFogExp2) scene.fog.density = t.fog;
    api.blobsOn = t.blobs;
    resizeWorldLocal();
    return t;
  };
  function resizeWorldLocal() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    W.camera.aspect = width / height;
    W.camera.updateProjectionMatrix();
    if (api.post) api.post.resize();
  }
  api.resize = resizeWorldLocal;

  // ---- per-frame update + render ----
  const focusTmp = new THREE.Vector3();
  api.update = (dt, sdt, time, bodies, camera, focusPoint) => {
    for (const f of api.flags) f.update(dt);
    if (api.rays && api.rays.group.visible) api.rays.update(dt);
    if (api.caustics) api.caustics.update(time);
    api.updateShards(sdt);
    api.updateFlares(dt);
    api.updateBlobs(bodies, !!api.blobsOn);
    if (api.lavaLight) api.lavaLight.intensity = 140 + Math.sin(time * 2.1) * 25;
  };
  api.render = (camera, focusPoint) => {
    if (api.post && api.post.enabled) {
      if (focusPoint) focusTmp.copy(focusPoint);
      else focusTmp.set(camera.position.x, camera.position.y, camera.position.z - 8.5);
      api.post.render(scene, camera, focusTmp);
    } else {
      renderer.render(scene, camera);
    }
  };
  api.tierLabel = () => {
    const t = QUALITY_TIERS[api.tier];
    return `${t.label} · bloom ${t.post ? 'ON' : 'OFF'} · DoF ${t.dof ? 'ON' : 'OFF'} · shadows ${t.shadow}`;
  };
  api.ready = true;
  return api;
}
