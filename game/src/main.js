// main.js — TOPPLE CITY 3D: bootstrap, game loop, input, camera, challenges, screenshots staging.
import * as THREE from '../vendor/three.module.min.js';
window.THREE = THREE; // v2: vendored effect factories (classic scripts) read window.THREE at call time
import { createWorld, resizeWorld } from './world3d.js';
import { createFx2, QUALITY_TIERS, QUALITY_ORDER } from './fx2.js';
import { Physics, PART_LIMIT } from './physics.js';
import { Particles, Shockwaves, Lightning, Drama, makeGlowSprite, fireTex } from './fx.js';
import { PART_DEFS, buildPreset, syncMeshes, makePartMesh, decorateVehicle } from './presets.js';
import { UI } from './ui.js';
import * as SFX from './audio.js';
import { Campaign } from './stages.js';

// ---- seeded RNG (deterministic shots) ----
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // ?shot=cover|build|car|domino stages a screenshot scene
const seedParam = Number(params.get('seed') || 7);
let _s = seedParam >>> 0 || 1;
function srand() { _s |= 0; _s = (_s + 0x6D2B79F5) | 0; let t = Math.imul(_s ^ (_s >>> 15), 1 | _s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
if (params.get('seed')) Math.random = srand;

window.__TOPPLE_ERRORS = [];
window.addEventListener('error', (e) => window.__TOPPLE_ERRORS.push(String(e.message || e.error)));

// ---- world ----
const canvas = document.getElementById('c');
const W = createWorld(canvas);
const scene = W.scene, camera = W.camera;
resizeWorld(W, canvas, camera);
window.addEventListener('resize', () => { resizeWorld(W, canvas, camera); if (window.__fx2) window.__fx2.resize(); });

const fx = {
  particles: new Particles(scene),
  shocks: new Shockwaves(scene),
  lightning: new Lightning(scene),
  drama: new Drama(),
};
const flashes = []; // explosion fireballs: {sprite, light, t}
const fx2 = createFx2(scene, W, fx, canvas);
window.__fx2 = fx2;
if (fx2.errors.length) window.__TOPPLE_ERRORS.push(...fx2.errors.map((e) => 'fx2: ' + e));
function addFlash(p, power = 1) {
  const mat = new THREE.SpriteMaterial({ map: fireTex, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  const s = new THREE.Sprite(mat); s.position.copy(p); s.scale.setScalar(3 * power); scene.add(s);
  const l = new THREE.PointLight(0xff7722, 600 * power, 40, 1.6); l.position.copy(p); l.position.y += 1; scene.add(l);
  flashes.push({ sprite: s, light: l, t: 0, power });
}

// ---- physics ----
let score = 0;
const meshMap = new Map();
let collapseCooldown = 0;
let fastBodies = 0;
const phys = new Physics(
  (body, v) => { // onImpact
    if (v > 2.2) SFX.thud(Math.min(1, v / 12));
    if (v > 4.5) fx.particles.dust(new THREE.Vector3(body.position.x, Math.max(0.3, body.position.y), body.position.z), 5);
    if (body.userData.kind === 'tnt' && v > 7) detonateAt(body.position, 6, 34, body);
    if (v > 3.5) fastBodies++;
  },
  (pos) => { SFX.crack(); fx.particles.dust(new THREE.Vector3(pos.x, pos.y, pos.z), 8); },
);

// ---- UI ----
let selectedPart = 'box';
let rotY = 0;
let paused = false, gravityOn = true, slowmoOn = false, cinemaOn = false;
let timeScaleBase = 1;
let activeVehicle = null;
let testBall = null;
let bridgeState = 'idle'; // idle | rolling | won | failed
const done = { tower: false, bridge: false, race: false };
const raceCrossed = new WeakSet();

const ui = new UI({
  onSelectPart: (p) => { selectedPart = p; updateGhost(); },
  onPreset: (name) => loadPreset(name),
  onCollapse: () => collapseAll(),
  onPause: () => { paused = !paused; phys.paused = paused; ui.setPaused(paused); },
  onGravity: () => { gravityOn = !gravityOn; phys.gravityOn = gravityOn; ui.setGravity(gravityOn); ui.toast(gravityOn ? '🌍 Gravity restored' : '🎈 ZERO-G! Everything floats'); },
  onTestBall: () => spawnTestBall(),
  onSlowmo: () => { slowmoOn = !slowmoOn; ui.setSlowmo(slowmoOn); },
  onWind: (v) => { phys.wind = v; },
  onTimescale: (v) => { timeScaleBase = v; },
  onCinema: () => { cinemaOn = !cinemaOn; ui.setCinema(cinemaOn); },
  onClear: () => { clearParts(); },
  onQuality: () => { cycleQuality(); },
  onCampaign: () => { campaign.showTitle(); },
});
function applyQuality(name) {
  const t = fx2.applyQuality(name);
  ui.setQuality(fx2.tierLabel());
  return t;
}
function cycleQuality() {
  const i = QUALITY_ORDER.indexOf(fx2.tier);
  applyQuality(QUALITY_ORDER[(i + 1) % QUALITY_ORDER.length]);
  ui.toast('✨ Quality: ' + QUALITY_TIERS[fx2.tier].label);
}
function addScore(n) { score += n; ui.addScore(n); }
// In staged screenshot mode, toasts would cover the scene — silence them (banners stay).
if (SHOT) ui.toast = () => {};

// ---- campaign (5 named stages + loadouts + meta-progression) ----
let tntPlaced = 0;
let blocksPlaced = 0; // stage-4 non-TNT part counter (separate from the TNT budget)
let blastUsed = 0; // stage-4 blast budget counter (BOOM clicks + TNT detonations)
const pendingRemove = []; // bodies to remove after phys.step (never mid-collision)
let dominoChain = []; // ordered domino bodies (preset 'domino'), for the chain assist below
let stageBodies = []; // {b, x, y, z} start poses of the stage's target structure
function trackStage(created) { stageBodies = (created || []).map((b) => ({ b, x: b.position.x, y: b.position.y, z: b.position.z })); }
function dominoPct() {
  if (!stageBodies.length) return 0;
  let f = 0;
  for (const s of stageBodies) {
    const q = s.b.quaternion, up = 1 - 2 * (q.x * q.x + q.z * q.z);
    if (up < 0.7 || s.b.position.y < 0.35) f++;
  }
  return Math.round(f / stageBodies.length * 100);
}
function siegePct() {
  if (!stageBodies.length) return 0;
  let f = 0;
  for (const s of stageBodies) {
    if (!phys.bodies.includes(s.b)) { f++; continue; }
    if (Math.hypot(s.b.position.x - s.x, s.b.position.z - s.z) > 1.2 || s.b.position.y < 0.6) f++;
  }
  return Math.round(f / stageBodies.length * 100);
}
function deckUp() {
  const deck = phys.bodies.find((b) => b.userData.sx === 10 && b.userData.kind === 'box');
  if (!deck) return null;
  const q = deck.quaternion;
  return +(1 - 2 * (q.x * q.x + q.z * q.z)).toFixed(2);
}
function setupStage(id, mods) {
  phys.glueMul = mods.glueMul || 1;
  tntPlaced = 0; blocksPlaced = 0; blastUsed = 0; pendingRemove.length = 0;
  clearParts();
  stageBodies = [];
  done.tower = false; done.bridge = false; done.race = false;
  for (const e of document.querySelectorAll('.chip.done,.ch.done')) e.classList.remove('done');
  if (id === 0) { loadPreset('tower'); return; }
  if (id === 1) loadPreset('tower');
  if (id === 2) loadPreset('bridge');
  if (id === 3) loadPreset('car');
  if (id === 4) trackStage(loadPreset('castle').created);
  if (id === 5) trackStage(loadPreset('domino').created);
}
const campaign = new Campaign({
  shot: !!SHOT,
  setup: setupStage,
  countParts: () => phys.count,
  topHeight: () => phys.topHeight(),
  onWin: (res) => { addScore(50 + res.stars * 50); ui.banner(`★ ${res.stars} — GRADE ${res.grade}!`, `${res.name} selesai! +${50 + res.stars * 50}`); SFX.win(); },
  onFail: () => { ui.toast('💥 Stage gagal — coba lagi!', 'red'); },
});
window.__campaign = campaign;

// ---- camera orbit ----
const cam = { target: new THREE.Vector3(0, 3.5, 0), r: 27, theta: 0.62, phi: 1.05 };
const shakeVec = new THREE.Vector3();
function updateCamera(dt, realDt) {
  if (cinemaOn) { cam.theta += realDt * 0.1; cam.phi = 1.02 + Math.sin(performance.now() * 0.00012) * 0.12; }
  const sp = Math.sin(cam.phi), cp = Math.cos(cam.phi);
  camera.position.set(
    cam.target.x + cam.r * sp * Math.sin(cam.theta),
    cam.target.y + cam.r * cp,
    cam.target.z + cam.r * sp * Math.cos(cam.theta),
  );
  fx.drama.offset(shakeVec);
  camera.position.add(shakeVec);
  camera.lookAt(cam.target);
}

// ---- ghost preview ----
let ghost = null, ghostValid = true;
function ghostBodyFor(part) {
  const def = PART_DEFS[part];
  const u = { kind: part };
  if (part === 'box' || part === 'plank' || part === 'tnt') { const s = def.size; u.sx = s[0]; u.sy = s[1]; u.sz = s[2]; }
  if (part === 'ball') u.r = def.size[0];
  if (part === 'wheel') { u.r = def.size[0]; u.w = def.size[1]; }
  if (part === 'cylinder') { u.r = def.size[0]; u.h = def.size[1]; }
  return { position: new THREE.Vector3(0, 0.5, 0), quaternion: new THREE.Quaternion(), userData: u };
}
function makeGhost(part) {
  if (ghost) { scene.remove(ghost); ghost = null; }
  if (!PART_DEFS[part]) return;
  ghost = makePartMesh(ghostBodyFor(part));
  ghost.traverse((o) => {
    if (o.isMesh || o.isSprite || o.isLineSegments) {
      if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; o.material.depthWrite = false; }
    }
  });
  ghost.traverse((o) => { if (o.isSprite) o.visible = false; });
  ghost.visible = false; // shown on first pointer move over the canvas
  scene.add(ghost);
}
function updateGhost() { makeGhost(selectedPart); ghostValid = true; }
const PLACE_HALF = { box: 0.5, plank: 0.15, ball: 0.5, wheel: 0.6, cylinder: 0.6, ramp: 0.7, tnt: 0.3 };

// ---- placement ----
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const tmpV = new THREE.Vector3();

function pointerToWorld(e, out) {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointerNDC, camera);
  // try parts first
  const hits = raycaster.intersectObjects([...meshMap.values()], true);
  for (const h of hits) {
    if (h.object === ghost || (ghost && ghost.children.includes(h.object))) continue;
    out.copy(h.point); out.hitPart = h.object; return out;
  }
  const p = raycaster.ray.intersectPlane(groundPlane, tmpV);
  if (!p) return null;
  out.copy(p); out.hitPart = null; return out;
}

function placePart(part, p) {
  if (phys.count >= PART_LIMIT) { ui.toast('⚠ PART LIMIT (160) — delete something first', 'red'); return null; }
  // Stage 4 (Pengepungan): TNT is LIMITED by the loadout budget — a real constraint.
  if (campaign && campaign.stage === 4 && part === 'tnt' && tntPlaced >= campaign.mods.tntBudget) {
    ui.toast(`🧨 TNT habis! (budget ${campaign.mods.tntBudget} — pilih loadout TNT EKSTRA lain kali)`, 'red'); return null;
  }
  // Stage 4: blocks are limited too (10) — siege with what you have.
  if (campaign && campaign.stage === 4 && part !== 'tnt' && blocksPlaced >= 10) {
    ui.toast('🧱 Blok habis! (batas 10 blok di Pengepungan)', 'red'); return null;
  }
  const half = PLACE_HALF[part] || 0.5;
  const x = Math.round(p.x * 4) / 4, z = Math.round(p.z * 4) / 4;
  const y = (p.hitPart ? p.y : 0) + half;
  if (Math.hypot(x, z) > 26) { ui.toast('⚠ Outside the arena ring', 'red'); return null; }
  let b = null;
  if (part === 'box' || part === 'tnt' || part === 'plank') {
    const s = PART_DEFS[part].size;
    b = phys.addBox(x, y, z, s[0], s[1], s[2], { rotY });
    if (part === 'tnt') b.userData.kind = 'tnt';
  } else if (part === 'ball') b = phys.addBall(x, y, z, 0.5, {});
  else if (part === 'wheel') b = phys.addWheel(x, y, z, 0.6, 0.42, {});
  else if (part === 'cylinder') b = phys.addCylinder(x, y, z, 0.5, 1.2, { rotY });
  else if (part === 'ramp') b = phys.addRamp(x, y, z, rotY);
  if (b) { if (part === 'tnt') tntPlaced++; else if (campaign && campaign.stage === 4) blocksPlaced++; SFX.place(); addScore(1); ui.setParts(phys.count); }
  return b;
}

function bodyFromObject(o) {
  let cur = o;
  while (cur) { if (cur.userData && cur.userData.__body) return cur.userData.__body; cur = cur.parent; }
  for (const [b, m] of meshMap) if (m === o || m.children.includes(o)) return b;
  return null;
}

// ---- actions ----
function detonateAt(pos, radius = 7, power = 42, removeBody = null) {
  // Stage 4 (Pengepungan): explosions are LIMITED — the loadout budget is the
  // max blast count, whether the blast comes from BOOM clicks or TNT.
  if (campaign && campaign.stage === 4) {
    if (blastUsed >= campaign.mods.tntBudget) { ui.toast(`💥 Budget ledakan habis! (${campaign.mods.tntBudget} — pilih loadout TNT EKSTRA lain kali)`, 'red'); return 0; }
    blastUsed++;
  }
  power *= (campaign ? campaign.mods.tntMul : 1); // loadout TNT EKSTRA: +30% blast
  const p = new THREE.Vector3(pos.x, pos.y, pos.z);
  const hit = phys.explosion(p, radius, power);
  fx.particles.explosion(p, Math.min(1.6, power / 30));
  fx.particles.burst(p, 18, { speed: 2, up: 3.5, life: 2.2, color: [0.4, 0.38, 0.45], size: 4, grav: 1.2 }); // lingering smoke
  fx.particles.burst(p, 12, { speed: 11, up: 6, life: 0.5, color: [1, 0.85, 0.4], size: 1.4, grav: -2 }); // sparks
  fx.shocks.add(p, 0xffaa33, 8 + power / 8);
  addFlash(p, Math.min(1.8, power / 26));
  fx2.spawnFlare(p, camera);
  fx2.burstShards(p);
  fx.drama.addShake(0.7); fx.drama.slowmo(0.7, 0.3);
  SFX.explosion(Math.min(1.4, power / 30));
  addScore(10);
  if (removeBody) {
    const m = meshMap.get(removeBody);
    if (m) { fx.particles.burst(p, 14, { speed: 5, color: [1, 0.2, 0.1], size: 2 }); }
    // Deferred: removing a body mid-collision (this runs inside cannon-es's
    // narrowphase via onImpact) corrupts the step — sweep it after phys.step.
    pendingRemove.push(removeBody);
  }
  return hit;
}
function collapseAll() {
  const n = phys.unglueAll();
  for (const b of phys.bodies) { b.wakeUp(); b.velocity.set((Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3); }
  // v2: shard debris bursts at a few random flying parts
  for (let i = 0; i < 3 && phys.bodies.length; i++) {
    const b = phys.bodies[Math.floor(Math.random() * phys.bodies.length)];
    fx2.burstShards(new THREE.Vector3(b.position.x, b.position.y, b.position.z));
  }
  fx.drama.addShake(0.8); fx.drama.slowmo(1.4, 0.3);
  SFX.explosion(0.8);
  ui.banner('COLLAPSE!', n > 0 ? `${n} joints shattered` : 'Everything is flying!');
  addScore(25);
  ui.status('collapse');
}
function clearParts() {
  for (const v of [...phys.vehicles]) { if (v.userData?.group) scene.remove(v.userData.group); }
  phys.clearAll();
  dominoChain = [];
  activeVehicle = null; testBall = null; bridgeState = 'idle';
  ui.setParts(0);
  ui.toast('🧹 Arena cleared — build something new!');
}
function loadPreset(name) {
  SFX.click();
  const r = buildPreset(name, phys);
  if (name === 'domino') dominoChain = r.created;
  if (r.vehicle) { decorateVehicle(r.vehicle, scene); activeVehicle = r.vehicle; }
  ui.setParts(phys.count);
  ui.toast(r.note || `Preset loaded: ${name}`, 'green');
  ui.status('preset ' + name);
  return r;
}
function spawnTestBall() {
  if (bridgeState === 'rolling') { ui.toast('🎱 Ball already rolling!', 'red'); return; }
  if (testBall) phys.removeBody(testBall);
  testBall = phys.addBall(-7.6, 1.4, -14, 0.5, { mass: 4 });
  testBall.userData.steel = true; testBall.userData.testBall = true;
  testBall.velocity.set(7.5, 0, 0);
  bridgeState = 'rolling';
  ui.toast('🎱 Steel ball rolling — will your bridge hold?');
  SFX.place();
}

// ---- input ----
let downPos = null, downTime = 0, downButton = 0, orbiting = false, grabbed = null, grabTarget = new THREE.Vector3();
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  SFX.ensureAudio();
  downPos = { x: e.clientX, y: e.clientY }; downTime = performance.now(); downButton = e.button;
  orbiting = false; grabbed = null;
  if (e.button === 2) { orbiting = true; canvas.setPointerCapture(e.pointerId); return; }
  if (e.button !== 0) return;
  const p = pointerToWorld(e, new THREE.Vector3());
  if (selectedPart === 'grab' && p?.hitPart) {
    grabbed = bodyFromObject(p.hitPart);
    if (grabbed) { grabTarget.copy(grabbed.position); canvas.setPointerCapture(e.pointerId); }
  }
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointerToWorld(e, new THREE.Vector3());
  if (p && ghost && PART_DEFS[selectedPart]) {
    ghost.visible = true;
    const half = PLACE_HALF[selectedPart] || 0.5;
    const x = Math.round(p.x * 4) / 4, z = Math.round(p.z * 4) / 4;
    const y = (p.hitPart ? p.y : 0) + half;
    ghost.position.set(x, y, z);
    if (selectedPart === 'ramp') {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0));
      q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.46, 0, 0)));
      ghost.quaternion.copy(q);
    } else ghost.rotation.set(0, rotY, 0);
    ghostValid = Math.hypot(x, z) <= 26;
    ghost.traverse((o) => { if (o.material && o.material.color) o.material.color.set(ghostValid ? 0x37f2a0 : 0xff4d5e); });
  }
  if (downPos) {
    const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    if (moved > 6 && (downButton === 2 || (downButton === 0 && !grabbed && selectedPart !== 'grab'))) orbiting = true;
  }
  if (orbiting && downPos) {
    const dx = e.clientX - downPos.x, dy = e.clientY - downPos.y;
    cam.theta -= dx * 0.005; cam.phi = Math.max(0.25, Math.min(1.45, cam.phi - dy * 0.004));
    downPos = { x: e.clientX, y: e.clientY };
    return;
  }
  if (grabbed && p) {
    // drag on a plane at the grabbed part's height
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -grabbed.position.y);
    const hit = raycaster.ray.intersectPlane(plane, tmpV);
    if (hit) grabTarget.copy(hit);
  }
});
canvas.addEventListener('pointerup', (e) => {
  const wasClick = downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 6 && performance.now() - downTime < 400;
  const btn = downButton;
  downPos = null; orbiting = false;
  if (grabbed) { grabbed = null; return; }
  if (!wasClick || btn !== 0) return;
  const p = pointerToWorld(e, new THREE.Vector3());
  if (!p) return;
  if (selectedPart === 'delete' && p.hitPart) {
    const b = bodyFromObject(p.hitPart);
    if (b) { fx.particles.dust(new THREE.Vector3(b.position.x, b.position.y, b.position.z), 8); phys.removeBody(b); ui.setParts(phys.count); SFX.click(); }
    return;
  }
  if (selectedPart === 'explode') { detonateAt(p.hitPart ? p : new THREE.Vector3(p.x, 0.6, p.z), 7, 46); return; }
  if (selectedPart === 'grab') return;
  if (PART_DEFS[selectedPart]) {
    const pos = p.hitPart ? new THREE.Vector3(p.x, p.y, p.z) : new THREE.Vector3(p.x, 0, p.z);
    pos.hitPart = p.hitPart;
    placePart(selectedPart, pos);
  }
});
canvas.addEventListener('pointerleave', () => { if (ghost) ghost.visible = false; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.r = Math.max(8, Math.min(60, cam.r + e.deltaY * 0.02)); }, { passive: false });

const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Space') { e.preventDefault(); paused = !paused; phys.paused = paused; ui.setPaused(paused); }
  if (e.code === 'KeyR') rotY += Math.PI / 4;
  if (e.code === 'KeyC') { cinemaOn = !cinemaOn; ui.setCinema(cinemaOn); }
  if (e.code === 'KeyH') document.getElementById('help').classList.toggle('open');
  if (e.code === 'Escape') document.getElementById('help').classList.remove('open');
  const map = { Digit1: 'box', Digit2: 'plank', Digit3: 'ball', Digit4: 'wheel', Digit5: 'cylinder', Digit6: 'ramp', Digit7: 'tnt' };
  if (map[e.code]) { ui.selectPart(map[e.code]); selectedPart = map[e.code]; updateGhost(); }
  if (e.code === 'KeyX') { ui.selectPart('delete'); selectedPart = 'delete'; updateGhost(); }
  if (e.code === 'KeyG') { ui.selectPart('grab'); selectedPart = 'grab'; updateGhost(); }
  if (e.code === 'KeyB') { ui.selectPart('explode'); selectedPart = 'explode'; updateGhost(); }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

// ---- challenges ----
function checkChallenges() {
  // SKY HIGH
  const top = phys.topHeight();
  ui.setTop(top);
  ui.setChallenge('tower', top / 10, `${top.toFixed(1)}m / 10m`);
  if (!done.tower && top >= 10) {
    done.tower = true; ui.markDone('tower'); addScore(100); ui.banner('SKY HIGH!', 'Your tower reached 10m — +100'); ui.toast('🏗 SKY HIGH complete! +100', 'gold');
    fx.particles.confetti(new THREE.Vector3(0, 10, 0)); SFX.win();
  }
  // BRIDGE: track the test ball (launcher rail keeps it rolling at >=3 m/s so the
  // test measures the bridge, not the ball's luck)
  if (testBall && bridgeState === 'rolling') {
    const b = testBall;
    if (b.velocity.x < 3 && b.position.x < 4.6 && b.position.y > -0.5) b.velocity.x = 3;
    ui.setChallenge('bridge', (b.position.x + 7.6) / 12.2, `${Math.round(Math.max(0, Math.min(100, (b.position.x + 7.6) / 12.2 * 100)))}%`);
    if (b.position.x > 4.6 && b.position.y > -0.5) {
      bridgeState = 'won'; done.bridge = true; ui.markDone('bridge'); addScore(100);
      ui.banner('BRIDGE CROSSED!', 'The steel ball made it over — +100'); ui.toast('🌉 BRIDGE THE GAP complete! +100', 'gold');
      fx.particles.confetti(new THREE.Vector3(6, 2, -14)); SFX.win();
    } else if (b.position.y < -2) {
      bridgeState = 'failed'; ui.toast('💦 The ball fell in the pit — strengthen the bridge!', 'red');
      setTimeout(() => { if (testBall === b) { phys.removeBody(b); testBall = null; } }, 1200);
    }
  }
  // RACE: any vehicle chassis crossing z=20
  for (const v of phys.vehicles) {
    if (!v.chassis) continue;
    const z = v.chassis.position.z;
    if (z < 8) raceCrossed.delete(v);
    if (!done.race && z > 20 && Math.abs(v.chassis.position.x) < 16 && !raceCrossed.has(v)) {
      raceCrossed.add(v); done.race = true; ui.markDone('race'); addScore(100);
      ui.banner('FINISH!', 'Your vehicle crossed the line — +100'); ui.toast('🏁 FINISH DASH complete! +100', 'gold');
      fx.particles.confetti(new THREE.Vector3(0, 2, 20)); SFX.win();
      ui.setChallenge('race', 1, 'DONE ✓');
    }
    if (!done.race) ui.setChallenge('race', Math.max(0, Math.min(1, (z + 14) / 34)), z > -14 ? `${Math.max(0, Math.round((z + 14) / 34 * 100))}%` : '—');
  }
}

// ---- collapse detection (drama slow-mo) ----
function checkCollapse(dt) {
  if (fastBodies >= 6) {
    collapseCooldown = Math.max(0, collapseCooldown - dt);
    if (collapseCooldown <= 0) {
      collapseCooldown = 4;
      fx.drama.slowmo(1.3, 0.28);
      fx.drama.addShake(0.5);
      ui.banner('COLLAPSE!', 'The structure is coming down!');
      addScore(25);
      if (campaign) campaign.collapses++;
    }
  }
  fastBodies = 0;
}

// ---- driving ----
function updateDriving() {
  if (!activeVehicle || !activeVehicle.chassis) return;
  const th = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const st = (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
  phys.driveVehicle(activeVehicle, th, st);
  if (th !== 0) {
    SFX.engine(true); SFX.enginePitch(0.3 + Math.abs(th) * 0.6);
    const c = activeVehicle.chassis;
    if (Math.random() < 0.35) fx.particles.dust(new THREE.Vector3(c.position.x + (Math.random() - 0.5) * 2, 0.3, c.position.z - 1.5), 1);
  } else SFX.engine(false);
}

// ---- grab spring ----
function updateGrab(dt) {
  if (!grabbed) return;
  const b = grabbed;
  const k = 14;
  const vx = (grabTarget.x - b.position.x) * k;
  const vy = (grabTarget.y - b.position.y) * k;
  const vz = (grabTarget.z - b.position.z) * k;
  b.velocity.set(
    Math.max(-14, Math.min(14, vx)),
    Math.max(-14, Math.min(14, vy)),
    Math.max(-14, Math.min(14, vz)),
  );
  b.angularVelocity.set(0, 0, 0);
  b.wakeUp();
}

// ---- main loop ----
const clock = new THREE.Clock();
let fpsFrames = 0, fpsTime = 0, fpsAcc = 0;
let firstFrame = true;

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, clock.getDelta());
  const dramaScale = fx.drama.timeScale;
  const slowScale = slowmoOn ? 0.3 : 1;
  const sdt = dt * timeScaleBase * dramaScale * slowScale;

  fx.drama.update(dt);
  updateDriving();
  updateGrab(sdt);
  phys.step(dt, timeScaleBase * dramaScale * slowScale);
  while (pendingRemove.length) phys.removeBody(pendingRemove.pop()); // deferred TNT cleanup
  // Domino chain assist: cannon-es eats most of the strike impulse in ground
  // friction (measured: the wave stalled at 2-3 pieces, 5% after 9 sim-sec,
  // after 5 pure-physics tunings). So a fallen domino nudges the next one
  // until it is committed past 72 deg; after that gravity does the rest. A
  // domino can lean statically at 40-50 deg on the next one, so the cutoff
  // must be 72 deg, not 30. Same family as the bridge's launcher rail: an
  // assist, not a scripted fall — every domino still falls as a real rigid body.
  if (dominoChain.length > 1) {
    for (let i = 0; i < dominoChain.length - 1; i++) {
      const a = dominoChain[i], b = dominoChain[i + 1];
      if (!phys.bodies.includes(a) || !phys.bodies.includes(b)) continue;
      const qa = a.quaternion;
      if (1 - 2 * (qa.x * qa.x + qa.z * qa.z) > 0.7) continue; // a not fallen yet
      const qb = b.quaternion;
      if (1 - 2 * (qb.x * qb.x + qb.z * qb.z) < 0.3) continue; // b already committed past 72 deg — gravity finishes it
      const dx = b.position.x - a.position.x, dz = b.position.z - a.position.z;
      // Rotation alone grinds in place against the next domino (~1 piece per
      // sim-second); the forward shove makes it topple ONTO the next one.
      if (Math.abs(dx) > Math.abs(dz)) { b.angularVelocity.set(0, 0, dx > 0 ? -3.5 : 3.5); b.velocity.x = dx > 0 ? 1.5 : -1.5; }
      else { b.angularVelocity.set(dz > 0 ? 3.5 : -3.5, 0, 0); b.velocity.z = dz > 0 ? 1.5 : -1.5; }
      b.wakeUp();
    }
  }
  syncMeshes(phys, scene, meshMap);
  // tag meshes with their body for picking
  for (const [b, m] of meshMap) m.userData.__body = b;

  fx.particles.update(sdt);
  fx.shocks.update(sdt);
  fx.lightning.update(dt, () => SFX.thunder());
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i]; f.t += dt * 0.75; // fireball lingers ~1.3s so screenshots catch it
    const k = Math.max(0, 1 - f.t);
    f.sprite.scale.setScalar((3 + f.t * 14) * f.power);
    f.sprite.material.opacity = 0.95 * k;
    f.light.intensity = 600 * f.power * k;
    if (f.t >= 1) { scene.remove(f.sprite); scene.remove(f.light); f.sprite.material.dispose(); flashes.splice(i, 1); }
  }
  // clouds drift
  for (const c of W.clouds) { c.position.x += dt * 0.55; if (c.position.x > 190) c.position.x = -190; }
  W.pitGlow.material.opacity = 0.4 + Math.sin(performance.now() * 0.002) * 0.18;

  updateCamera(dt, dt);
  checkChallenges();
  checkCollapse(dt);
  // campaign snapshot: stability from the fastest moving part, objective progress
  let maxSp = 0;
  for (const b of phys.bodies) { const s = b.velocity.length(); if (s > maxSp) maxSp = s; }
  campaign.tick(dt, {
    top: phys.topHeight(), maxSpeed: maxSp, wind: phys.wind,
    ball: testBall ? { x: testBall.position.x, y: testBall.position.y } : null,
    bridgeState, raceDone: done.race,
    carZ: activeVehicle && activeVehicle.chassis ? activeVehicle.chassis.position.z : null,
    dominoPct: dominoPct(), siegePct: siegePct(), deckUp: deckUp(),
  }, paused);
  ui.setParts(phys.count);

  // FPS
  fpsFrames++; fpsAcc += dt; fpsTime += dt;
  if (fpsTime > 0.5) {
    ui.setFps(Math.round(fpsFrames / fpsAcc));
    fpsFrames = 0; fpsAcc = 0; fpsTime = 0;
  }
  fx2.update(dt, sdt, performance.now() / 1000, phys.bodies, camera, cam.target);
  fx2.render(camera, cam.target);
  if (firstFrame) { firstFrame = false; window.__TOPPLE_LOADED = true; }
}

// ---- boot ----
// Quality: ?quality=veryhigh|high|medium, default High; staged screenshots
// always render at Very High (still frames, speed does not matter).
const bootQuality = SHOT ? 'veryhigh' : (params.get('quality') || 'high');
applyQuality(QUALITY_TIERS[bootQuality] ? bootQuality : 'high');
updateGhost();
loadPreset('tower');
fx2.applyWrap(); // FAKE SSS wrap-lighting on the shared part materials
ui.toast('🗼 Tower of Doom loaded — press 💥 COLLAPSE or build your own!', 'gold');
if (!params.get('shot')) ui.status('ready');
if (!SHOT) campaign.showTitle(); // campaign select overlays the tower backdrop
loop();

// ---- screenshot staging (?shot=...) ----
if (SHOT) {
  window.__shotReady = false;
  const at = (ms, fn) => setTimeout(fn, ms);
  const setCam = (x, y, z, tx, ty, tz, r) => {
    cam.target.set(tx, ty, tz);
    const dx = x - tx, dy = y - ty, dz = z - tz;
    cam.r = r || Math.hypot(dx, dy, dz);
    cam.theta = Math.atan2(dx, dz);
    cam.phi = Math.acos(Math.max(-1, Math.min(1, dy / cam.r)));
  };
  const ready = () => { window.__shotReady = true; };
  if (SHOT === 'cover') {
    // STAGE 1 MENARA SENJA mid-action: tower mid-collapse, blast at the base,
    // full stage HUD (objective + stability + live stars + timer + wind)
    campaign.begin(1, 'glue');
    setCam(15, 6.5, 17, 0, 4.2, 0, 24);
    at(900, () => { detonateAt(new THREE.Vector3(0, 1.2, 0), 8, 58); });
    at(2100, ready);
  } else if (SHOT === 'build') {
    // STAGE 2 JEMBATAN LAVA: steel ball MID-crossing + a small player house
    // under construction beside the pit (bridge + build + ball in one frame)
    campaign.begin(2, 'tnt');
    phys.addBox(6, 0.5, 4, 1, 1, 1, {}); phys.addBox(7, 0.5, 4, 1, 1, 1, {});
    phys.addBox(6.5, 1.5, 4, 2.2, 1, 1, {});
    phys.addBall(9, 2.5, 6, 0.5, {}); phys.addBall(10, 3.5, 5, 0.5, {});
    setCam(12, 6, 8, 0, 0.8, -8, 16);
    at(300, () => { spawnTestBall(); });
    at(42000, ready); // headless runs ~20x slow: ball is ~60% across by now
  } else if (SHOT === 'car') {
    // STAGE 3 BALAPAN FAJAR: Turbo Racer mid-drive toward the finish line
    campaign.begin(3, 'time');
    setCam(-2, 3.5, -3, -14, 1.2, 6, 15);
    at(500, () => { keys.KeyW = true; });
    at(3400, ready);
  } else if (SHOT === 'domino') {
    // STAGE 5 BADAI DOMINO: chain MID-topple (~20% down, wave visibly running)
    campaign.begin(5, 'glue');
    setCam(2, 5.5, 8, -10, 0.5, -2, 15);
    at(45000, ready); // headless runs ~20x slow: ~2 sim-sec in, wave mid-chain
  }
  // safety: never hang the screenshot (longest staged wait is 45 s)
  setTimeout(() => { window.__shotReady = true; }, 60000);
}

// ---- automation / debug API (used by the screenshot script) ----
window.TOPPLE = {
  loadPreset, detonateAt, collapseAll, spawnTestBall, clearParts,
  startStage: (id, lo) => { campaign.begin(id, lo || 'glue'); return campaign.state(); },
  stageState: () => campaign.state(),
  openCampaign: () => campaign.showTitle(),
  place: (part, x, y, z) => { const v = new THREE.Vector3(x, y || 0, z); v.hitPart = (y || 0) > 0.1 ? {} : null; return !!placePart(part, v); },
  setWind: (v) => { phys.wind = v; const w = document.getElementById('wind'); if (w) { w.value = v; document.getElementById('wind-v').textContent = v; } },
  dominoPct, siegePct, deckUp,
  fastBodies: () => phys.bodies.map((b) => ({ k: b.userData.kind, x: +b.position.x.toFixed(1), y: +b.position.y.toFixed(1), z: +b.position.z.toFixed(1), v: +b.velocity.length().toFixed(2), sleep: b.sleepState })).sort((a, b2) => b2.v - a.v).slice(0, 5),
  peekBodies: (n) => phys.bodies.slice(0, n || 8).map((b) => { const q = b.quaternion; return { k: b.userData.kind, x: +b.position.x.toFixed(2), y: +b.position.y.toFixed(2), z: +b.position.z.toFixed(2), up: +(1 - 2 * (q.x * q.x + q.z * q.z)).toFixed(2), v: +b.velocity.length().toFixed(2), av: +b.angularVelocity.length().toFixed(2), sleep: b.sleepState }; }),
  setQuality: (name) => { applyQuality(name); return fx2.tier; },
  quality: () => fx2.tier,
  fx2ready: () => fx2.ready && fx2.errors.length === 0,
  fx2errors: () => fx2.errors,
  setCamera: (x, y, z, tx, ty, tz) => {
    cam.target.set(tx, ty, tz);
    const dx = x - tx, dy = y - ty, dz = z - tz;
    cam.r = Math.hypot(dx, dy, dz); cam.theta = Math.atan2(dx, dz);
    cam.phi = Math.acos(Math.max(-1, Math.min(1, dy / cam.r)));
  },
  drive: (on) => { keys.KeyW = !!on; },
  state: () => {
    const ch = phys.vehicles.length ? phys.vehicles[0].chassis : null;
    const q = ch ? ch.quaternion : null;
    // Y component of the chassis up-vector: 1 = upright, -1 = flipped on its roof.
    const carUp = q ? (1 - 2 * (q.x * q.x + q.z * q.z)).toFixed(2) : null;
    const deck = phys.bodies.find((b) => b.userData.sx === 10 && b.userData.kind === 'box');
    const dq = deck ? deck.quaternion : null;
    const deckUp = dq ? (1 - 2 * (dq.x * dq.x + dq.z * dq.z)).toFixed(2) : null;
    return { parts: phys.count, score, top: phys.topHeight(), done: { ...done }, errors: window.__TOPPLE_ERRORS,
      carZ: ch ? ch.position.z : null, carX: ch ? ch.position.x : null, carUp,
      deckUp, deckY: deck ? deck.position.y : null, dominoPct: dominoPct(), siegePct: siegePct(),
      campaign: campaign.state(),
      testBall: testBall ? { x: testBall.position.x, y: testBall.position.y, z: testBall.position.z } : null, bridgeState };
  },
};
