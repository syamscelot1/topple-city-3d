// presets.js — part definitions, mesh factory, one-click scene presets.
import * as THREE from '../vendor/three.module.min.js';
import { makeGlowSprite } from './fx.js';
import { makeTntTexture } from './world3d.js';

export const PART_DEFS = {
  box:      { label: 'BOX',      size: [1, 1, 1],       color: 0xff7b2f, emissive: 0x301400, mass: 2.2 },
  plank:    { label: 'PLANK',    size: [3, 0.3, 0.6],   color: 0xb07a3e, emissive: 0x120a00, mass: 1.6 },
  ball:     { label: 'BALL',     size: [0.5],           color: 0xff3d5e, emissive: 0x2a0008, mass: 2.4 },
  wheel:    { label: 'WHEEL',    size: [0.6, 0.42],     color: 0x1c1c26, emissive: 0x000000, mass: 3 },
  cylinder: { label: 'CYLINDER', size: [0.5, 1.2],     color: 0x2ee6ff, emissive: 0x0a3a44, mass: 2.6 },
  ramp:     { label: 'RAMP',     size: [2.5, 0.28, 1.2], color: 0xffc93d, emissive: 0x2a1e00, mass: 2.5 },
  tnt:      { label: 'TNT',      size: [0.6, 0.6, 0.6], color: 0xc81e1e, emissive: 0x330000, mass: 1.2 },
};

let tntTex = null;
const matCache = new Map();
function stdMat(color, emissive, rough = 0.55, metal = 0.15) {
  const key = `${color}|${emissive}|${rough}|${metal}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.9, roughness: rough, metalness: metal, flatShading: true }));
  }
  return matCache.get(key);
}
function edgeLines(geo, color = 0x0d0618) {
  const e = new THREE.EdgesGeometry(geo, 28);
  return new THREE.LineSegments(e, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 }));
}

export function makePartMesh(body) {
  const u = body.userData || {};
  const def = PART_DEFS[u.kind] || PART_DEFS.box;
  let mesh;
  if (u.kind === 'ball') {
    const steel = u.steel;
    mesh = new THREE.Mesh(new THREE.SphereGeometry(u.r, 26, 18),
      steel ? stdMat(0xc8ccd8, 0x111111, 0.22, 0.95) : stdMat(def.color, def.emissive, 0.25, 0.1));
  } else if (u.kind === 'wheel') {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(u.r, u.r, u.w, 22), stdMat(0x181820, 0x000000, 0.85, 0.05));
    tire.rotation.z = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(u.r * 0.55, u.r * 0.55, u.w + 0.06, 18), stdMat(0xffc93d, 0x2a1e00, 0.35, 0.6));
    hub.rotation.z = Math.PI / 2;
    const glow = makeGlowSprite(0xffc93d, u.r * 1.7, 0.35);
    g.add(tire, hub, glow); mesh = g;
  } else if (u.kind === 'cylinder') {
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(u.r, u.r, u.h, 20), stdMat(def.color, def.emissive, 0.3, 0.2));
    const glow = makeGlowSprite(0x2ee6ff, u.r * 3.2, 0.4); mesh.add(glow);
  } else if (u.kind === 'tnt') {
    if (!tntTex) tntTex = makeTntTexture();
    mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6),
      new THREE.MeshStandardMaterial({ map: tntTex, roughness: 0.5, metalness: 0.1, emissive: 0x330000, emissiveIntensity: 1 }));
    const glow = makeGlowSprite(0xff2200, 2.2, 0.55); glow.userData.pulse = true; mesh.add(glow);
    mesh.userData.pulseGlow = glow;
  } else if (u.kind === 'ramp') {
    const geo = new THREE.BoxGeometry(2.5, 0.28, 1.2);
    mesh = new THREE.Mesh(geo, stdMat(def.color, def.emissive, 0.5, 0.2));
    mesh.add(edgeLines(geo));
    // chevron stripes on the slope face
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.5),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    stripe.rotation.x = -Math.PI / 2; stripe.position.y = 0.15; mesh.add(stripe);
  } else {
    const [sx, sy, sz] = u.kind === 'plank' ? [3, 0.3, 0.6] : [u.sx || 1, u.sy || 1, u.sz || 1];
    const geo = new THREE.BoxGeometry(sx, sy, sz);
    // slight per-part hue variation so towers read as many distinct blocks
    const col = new THREE.Color(def.color);
    col.offsetHSL((Math.random() - 0.5) * 0.05, 0, (Math.random() - 0.5) * 0.08);
    mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, emissive: def.emissive, emissiveIntensity: 0.9, roughness: 0.55, metalness: 0.15, flatShading: true }));
    mesh.add(edgeLines(geo));
  }
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.position.set(body.position.x, body.position.y, body.position.z);
  mesh.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
  return mesh;
}

// Decorate a vehicle: cabin, spoiler, headlights, underglow. Wheels keep their own meshes.
export function decorateVehicle(v, scene) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xff2e88, emissive: 0x33001a, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.45, flatShading: true });
  const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 4.2), bodyMat);
  bodyMesh.position.y = 0.12; bodyMesh.castShadow = true; g.add(bodyMesh);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 2.0),
    new THREE.MeshStandardMaterial({ color: 0x0e2a3d, emissive: 0x0a2a33, emissiveIntensity: 1, roughness: 0.12, metalness: 0.85 }));
  cabin.position.set(0, 0.62, -0.3); cabin.castShadow = true; g.add(cabin);
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.5), bodyMat);
  spoiler.position.set(0, 0.72, -2.0); g.add(spoiler);
  for (const z of [2.12]) for (const x of [-0.75, 0.75]) {
    const hl = makeGlowSprite(0xfff2b0, 1.6, 0.95); hl.position.set(x, 0.1, z); g.add(hl);
  }
  const under = makeGlowSprite(0xff2e88, 3.4, 0.32); under.position.set(0, -0.35, 0); g.add(under);
  v.userData = v.userData || {}; v.userData.group = g;
  scene.add(g);
  return g;
}

export function syncVehicleGroup(v) {
  if (!v.chassis || !v.userData.group) return;
  const g = v.userData.group;
  g.position.set(v.chassis.position.x, v.chassis.position.y, v.chassis.position.z);
  g.quaternion.set(v.chassis.quaternion.x, v.chassis.quaternion.y, v.chassis.quaternion.z, v.chassis.quaternion.w);
}

// Sync meshes to bodies; create meshes for new bodies, drop meshes of removed ones.
export function syncMeshes(phys, scene, meshMap) {
  const seen = new Set();
  for (const b of phys.bodies) {
    seen.add(b);
    let m = meshMap.get(b);
    if (!m) {
      m = makePartMesh(b);
      // vehicle chassis gets the decorated group instead of a plain box
      if (b.userData.isVehicle && b.userData.kind === 'vehicle') { m.visible = false; }
      meshMap.set(b, m); scene.add(m);
    }
    m.position.set(b.position.x, b.position.y, b.position.z);
    m.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    if (m.userData.pulseGlow) {
      const s = 2.0 + Math.sin(performance.now() * 0.008) * 0.7;
      m.userData.pulseGlow.scale.setScalar(s);
    }
  }
  for (const [b, m] of [...meshMap]) {
    if (!seen.has(b)) { scene.remove(m); meshMap.delete(b); }
  }
  for (const v of phys.vehicles) syncVehicleGroup(v);
}

// Glue each body to the nearest body directly beneath it (for stacked structures).
export function glueStack(phys, bodies) {
  let n = 0;
  for (const b of bodies) {
    let best = null, bestD = 1.4;
    for (const o of bodies) {
      if (o === b) continue;
      const dy = b.position.y - o.position.y;
      if (dy <= 0.05 || dy > 1.5) continue;
      const dx = b.position.x - o.position.x, dz = b.position.z - o.position.z;
      const d = Math.hypot(dx, dz);
      if (d < bestD) { bestD = d; best = o; }
    }
    if (best) {
      const mx = (b.position.x + best.position.x) / 2;
      const my = (b.position.y + best.position.y) / 2;
      const mz = (b.position.z + best.position.z) / 2;
      phys.glue(b, best,
        [mx - b.position.x, my - b.position.y, mz - b.position.z],
        [mx - best.position.x, my - best.position.y, mz - best.position.z], 30);
      n++;
    }
  }
  return n;
}

// ---------------- presets ----------------
export function buildPreset(name, phys) {
  const created = [];
  const add = (b) => { created.push(b); return b; };
  if (name === 'tower') {
    // Jenga-style tower, 8 levels, alternating orientation, TNT at the base.
    // Top reaches ~8.8m: the player must add ~1.2m to win SKY HIGH (10m).
    for (let lvl = 0; lvl < 8; lvl++) {
      const y = 0.55 + lvl * 1.02;
      const horiz = lvl % 2 === 0;
      for (const off of [-1.05, 0, 1.05]) {
        if (horiz) add(phys.addBox(off, y, 0, 1, 1, 3.1, { rotY: 0 }));
        else add(phys.addBox(0, y, off, 3.1, 1, 1, { rotY: 0 }));
      }
    }
    add(phys.addBox(0, 8.5, 0, 0.6, 0.6, 0.6, { mass: 0.8 })); // crown block
    const t1 = phys.addBox(1.9, 0.3, 1.4, 0.6, 0.6, 0.6, {}); t1.userData.kind = 'tnt'; created.push(t1);
    const t2 = phys.addBox(-1.9, 0.3, -1.4, 0.6, 0.6, 0.6, {}); t2.userData.kind = 'tnt'; created.push(t2);
    glueStack(phys, created.filter(b => b.userData.kind !== 'tnt'));
    return { created, note: 'Tower of Doom: 24 blocks, TNT at the base. Press BOOM!' };
  }
  if (name === 'bridge') {
    // One rigid 10 m deck plank spanning the pit (x -4..4) at z=-14, its ends
    // resting on solid ground — a single body, so no joints to sag and no lips
    // for the steel ball to trip on. Bolted to the ground so it cannot tip or
    // roll; side rails are glued on for looks.
    const deck = add(phys.addBox(0, 0.15, -14, 10, 0.3, 2.2, { mass: 6 }));
    // The deck must never sleep: a sleeping locked body stops generating contacts
    // in cannon-es, and the steel ball would sink straight through it.
    deck.allowSleep = false;
    phys.lockToGround(deck, -4.5, -14, 200);
    const r1 = add(phys.addBox(0, 0.55, -15.02, 10, 0.5, 0.16, { mass: 0.8 }));
    const r2 = add(phys.addBox(0, 0.55, -12.98, 10, 0.5, 0.16, { mass: 0.8 }));
    r1.allowSleep = false; r2.allowSleep = false;
    phys.glue(r1, deck, [0, -0.25, 0], [0, 0.15, -1.02], 40);
    phys.glue(r2, deck, [0, -0.25, 0], [0, 0.15, 1.02], 40);
    return { created, note: 'Bridge Kit ready — press TEST BALL to roll the steel ball across!' };
  }
  if (name === 'car') {
    const v = phys.addVehicle(-14, 1.4, 2, 0);
    created.push(v.chassis, ...v.wheels);
    return { created, vehicle: v, note: 'Turbo Racer ready — hold W to drive, A/D to steer!' };
  }
  if (name === 'domino') {
    // snaking line of 40 dominoes
    // v3 fix: the old -0.5 rad lean stalled — the first domino tipped so slowly
    // it fell asleep mid-lean against #2 and the chain never ran (measured:
    // 3% after 8 sim-seconds). Probes showed two traps: a +X launch velocity
    // slides the base instead of pivoting it, and a big initial tilt makes
    // the top corner start IN CONTACT with #2 (a static lean, never a
    // strike). So: taller dominoes (1.2 m), small initial tilt (23 deg, still
    // past the tipping point), tight gap (0.55) so the strike lands early —
    // near the top of #2, while the top corner still moves mostly forward —
    // and dominoes never sleep.
    let x = -14, z = -6, dir = 0; // 0:+x, 1:+z, 2:-x
    const first = add(phys.addBox(x, 0.6, z, 0.12, 1.2, 0.55, { mass: 1.5, domino: true }));
    first.quaternion.setFromEuler(0, 0, -0.3); // 17 deg: free swing, strikes #2 at ~24 deg near its top
    first.angularVelocity.set(0, 0, -7);
    first.allowSleep = false;
    let prev = first;
    for (let i = 1; i < 40; i++) {
      if (i === 13 || i === 26) dir = (dir + 1) % 3;
      if (dir === 0) x += 0.55; else if (dir === 1) z += 0.55; else x -= 0.55;
      const rotY = dir === 1 ? Math.PI / 2 : 0;
      const d = add(phys.addBox(x, 0.6, z, 0.12, 1.2, 0.55, { mass: 1.5, rotY, domino: true }));
      d.allowSleep = false;
      prev = d;
    }
    return { created, note: 'Domino Storm: 40 pieces — the first one is already falling!' };
  }
  if (name === 'pyramid') {
    const rows = [5, 4, 3, 2, 1];
    rows.forEach((n, lvl) => {
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 1.06;
        add(phys.addBox(x, 0.55 + lvl * 1.02, 6, 1, 1, 1, {}));
      }
    });
    for (const [x, y] of [[-2.4, 0.5], [2.4, 0.5], [0, 5.7]]) add(phys.addBall(x, y, 6, 0.5, {}));
    const t = phys.addBox(0, 0.3, 8.6, 0.6, 0.6, 0.6, {}); t.userData.kind = 'tnt'; created.push(t);
    glueStack(phys, created.filter(b => b.userData.kind !== 'tnt' && b.userData.kind !== 'ball'));
    return { created, note: 'Pyramid Siege — knock it down with balls or TNT!' };
  }
  if (name === 'castle') {
    // square fort at (10, -4): walls + corner towers + gate, TNT inside
    const cx = 12, cz = -2;
    const wall = (x, z, sx, sz) => add(phys.addBox(x, 1.05, z, sx, 2.1, sz, {}));
    wall(cx, cz - 4.4, 9, 0.7); wall(cx, cz + 4.4, 9, 0.7);
    wall(cx - 4.4, cz, 0.7, 8.2); wall(cx + 4.4, cz, 0.7, 8.2);
    for (const [x, z] of [[cx - 4.4, cz - 4.4], [cx + 4.4, cz - 4.4], [cx - 4.4, cz + 4.4], [cx + 4.4, cz + 4.4]]) {
      add(phys.addCylinder(x, 1.3, z, 0.85, 2.6, {}));
    }
    const t = phys.addBox(cx, 0.3, cz, 0.6, 0.6, 0.6, {}); t.userData.kind = 'tnt'; created.push(t);
    add(phys.addBall(cx - 8, 1.2, cz, 0.7, { mass: 5 })); // cannon ball, roll it in!
    glueStack(phys, created.filter(b => b.userData.kind !== 'tnt' && b.userData.kind !== 'ball'));
    return { created, note: 'Castle Walls — storm the fort, or blow the TNT inside!' };
  }
  return { created, note: '' };
}
