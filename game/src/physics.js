// physics.js — cannon-es rigid-body world: parts, glue joints, explosions, vehicles.
import * as CANNON from '../vendor/cannon-es.min.js';

export const PART_LIMIT = 160;

export class Physics {
  constructor(onImpact, onBreak) {
    this.onImpact = onImpact; // (body, speed) => void
    this.onBreak = onBreak;   // (pos) => void
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -11.5, 0) });
    // NaiveBroadphase, NOT SAP: cannon-es 0.20's SAP drops the ball/deck contact
    // once the ramp-base static body is in the world (the steel ball then falls
    // through the bridge). Naive is O(n^2) pair checks, trivial at <=160 bodies.
    this.world.broadphase = new CANNON.NaiveBroadphase();
    this.world.allowSleep = true;
    this.world.solver.iterations = 14;
    this.world.defaultContactMaterial.friction = 0.45;
    this.world.defaultContactMaterial.restitution = 0.18;

    this.groundMat = new CANNON.Material('ground');
    this.partMat = new CANNON.Material('part');
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.groundMat, this.partMat, { friction: 0.5, restitution: 0.22 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.partMat, this.partMat, { friction: 0.38, restitution: 0.24 }));
    // Dominoes get their own material: LOW ground friction so a struck domino's
    // base slides forward past its tipping point instead of being held upright
    // by friction (high friction made the push's counter-torque exceed the
    // tipping torque — measured chain stuck at 3%), HIGH restitution so the
    // strike is a sharp impulse rather than a soft push friction can absorb.
    this.dominoMat = new CANNON.Material('domino');
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.groundMat, this.dominoMat, { friction: 0.3, restitution: 0.1 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.dominoMat, this.dominoMat, { friction: 0.2, restitution: 0.05 }));

    this.bodies = [];       // dynamic part bodies (in creation order)
    this.constraints = [];  // { c, health, a, b } glue joints
    this.vehicles = [];     // { chassis, wheels[], hinges[] }
    this.staticBodies = []; // ground tiles + pit floor (mass 0), for anchoring
    this.paused = false;
    this.gravityOn = true;
    this.wind = 0;

    this._buildStaticGround();
  }

  _buildStaticGround() {
    const add = (x0, x1, z0, z1) => {
      const w = x1 - x0, d = z1 - z0;
      const b = new CANNON.Body({ mass: 0, material: this.groundMat, shape: new CANNON.Box(new CANNON.Vec3(w / 2, 0.5, d / 2)) });
      b.position.set((x0 + x1) / 2, -0.5, (z0 + z1) / 2);
      this.world.addBody(b);
      this.staticBodies.push(b);
    };
    add(-70, -4, -70, 70); add(4, 70, -70, 70);
    add(-4, 4, -10, 70); add(-4, 4, -70, -18);
    // pit floor (so things that fall in rest on lava, visible)
    const pit = new CANNON.Body({ mass: 0, material: this.groundMat, shape: new CANNON.Box(new CANNON.Vec3(4, 0.2, 4)) });
    pit.position.set(0, -6.2, -14); this.world.addBody(pit);
    this.staticBodies.push(pit);
    // start ramp base (decorative platform, east side)
    const ramp = new CANNON.Body({ mass: 0, material: this.groundMat, shape: new CANNON.Box(new CANNON.Vec3(2, 0.25, 3)) });
    ramp.position.set(16, 0.25, 8); this.world.addBody(ramp);
  }

  _register(body, info) {
    body.userData = info || {};
    body.allowSleep = true; body.sleepSpeedLimit = 0.25; body.sleepTimeLimit = 0.6;
    body.addEventListener('collide', (e) => {
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (v > 1.2 && this.onImpact) this.onImpact(body, v);
      // Only hard hits wear joints down (a rolling ball must not grind a bridge
      // to dust): damage starts above 6 m/s and counts only the excess.
      if (v > 6) this._damageJoints(body, v - 5);
    });
    this.world.addBody(body);
    this.bodies.push(body);
    return body;
  }

  _damageJoints(body, impact) {
    for (let i = this.constraints.length - 1; i >= 0; i--) {
      const j = this.constraints[i];
      if (j.a !== body && j.b !== body) continue;
      j.health -= impact;
      if (j.health <= 0) {
        this.world.removeConstraint(j.c);
        this.constraints.splice(i, 1);
        if (this.onBreak) this.onBreak(j.a.position);
      }
    }
  }

  addBox(x, y, z, sx, sy, sz, opts = {}) {
    const b = new CANNON.Body({
      mass: opts.mass ?? (sx * sy * sz * 2.2), material: opts.domino ? this.dominoMat : this.partMat,
      shape: new CANNON.Box(new CANNON.Vec3(sx / 2, sy / 2, sz / 2)),
      position: new CANNON.Vec3(x, y, z), linearDamping: 0.01, angularDamping: 0.05,
    });
    if (opts.rotY) b.quaternion.setFromEuler(0, opts.rotY, 0);
    if (opts.rotZ) b.quaternion.setFromEuler(0, 0, opts.rotZ);
    if (opts.rotX) b.quaternion.setFromEuler(opts.rotX, 0, 0);
    return this._register(b, { kind: 'box', sx, sy, sz, ...opts.tag });
  }
  addBall(x, y, z, r, opts = {}) {
    const b = new CANNON.Body({
      mass: opts.mass ?? 2.4, material: this.partMat,
      shape: new CANNON.Sphere(r), position: new CANNON.Vec3(x, y, z),
      linearDamping: 0.01, angularDamping: 0.08,
    });
    return this._register(b, { kind: 'ball', r, ...opts.tag });
  }
  addCylinder(x, y, z, r, h, opts = {}) {
    const b = new CANNON.Body({
      mass: opts.mass ?? 2.6, material: this.partMat,
      shape: new CANNON.Cylinder(r, r, h, 14), position: new CANNON.Vec3(x, y, z),
      linearDamping: 0.01, angularDamping: 0.05,
    });
    if (opts.rotY) b.quaternion.setFromEuler(0, opts.rotY, 0);
    return this._register(b, { kind: 'cylinder', r, h, ...opts.tag });
  }
  addWheel(x, y, z, r, w, opts = {}) {
    // cylinder axis Y -> rotate shape so axle lies along X
    const b = new CANNON.Body({
      mass: opts.mass ?? 3, material: this.partMat,
      position: new CANNON.Vec3(x, y, z), linearDamping: 0.01, angularDamping: 0.05,
    });
    const q = new CANNON.Quaternion(); q.setFromEuler(0, 0, Math.PI / 2);
    b.addShape(new CANNON.Cylinder(r, r, w, 16), new CANNON.Vec3(0, 0, 0), q);
    return this._register(b, { kind: 'wheel', r, w, ...opts.tag });
  }
  // A ramp is a tilted box: mesh is a wedge, physics a rotated box that matches the slope.
  addRamp(x, y, z, rotY = 0) {
    const b = new CANNON.Body({
      mass: 2.5, material: this.partMat,
      shape: new CANNON.Box(new CANNON.Vec3(1.25, 0.14, 0.6)),
      position: new CANNON.Vec3(x, y, z), linearDamping: 0.01, angularDamping: 0.05,
    });
    b.quaternion.setFromEuler(0, rotY, 0);
    // tilt around local X after yaw: compose yaw * tilt
    const tilt = new CANNON.Quaternion(); tilt.setFromEuler(-0.46, 0, 0);
    b.quaternion = b.quaternion.mult(tilt);
    return this._register(b, { kind: 'ramp', rotY });
  }

  glue(a, b, pivotA, pivotB, health = 26) {
    const c = new CANNON.PointToPointConstraint(a, new CANNON.Vec3(...pivotA), b, new CANNON.Vec3(...pivotB));
    this.world.addConstraint(c);
    const j = { c, health: health * (this.glueMul || 1), a, b };
    this.constraints.push(j);
    return j;
  }
  // Rigid lock (position + rotation): makes planks behave as one beam. Tracked like
  // glue so big impacts can still shatter it.
  lock(a, b, health = 60) {
    const c = new CANNON.LockConstraint(a, b, { maxForce: 1e6 });
    this.world.addConstraint(c);
    const j = { c, health: health * (this.glueMul || 1), a, b };
    this.constraints.push(j);
    return j;
  }
  unglueAll() {
    for (const j of this.constraints) this.world.removeConstraint(j.c);
    const n = this.constraints.length; this.constraints.length = 0;
    return n;
  }

  // Bolt a body to the static ground tile under world point (x, z): a rigid lock
  // (position + rotation), so a bridge deck cannot tip, slide or roll. Big
  // impacts can still break the lock via the shared joint-damage path.
  lockToGround(body, x, z, health = 200) {
    for (const s of this.staticBodies) {
      const hx = s.shapes[0].halfExtents.x, hz = s.shapes[0].halfExtents.z;
      if (Math.abs(x - s.position.x) <= hx && Math.abs(z - s.position.z) <= hz) {
        const c = new CANNON.LockConstraint(body, s, { maxForce: 1e6 });
        this.world.addConstraint(c);
        this.constraints.push({ c, health, a: body, b: s });
        return true;
      }
    }
    return false;
  }
  addVehicle(x, y, z, rotY = 0) {
    const chassis = new CANNON.Body({
      mass: 14, material: this.partMat,
      shape: new CANNON.Box(new CANNON.Vec3(1.15, 0.42, 2.1)),
      position: new CANNON.Vec3(x, y, z), linearDamping: 0.02, angularDamping: 0.12,
    });
    chassis.quaternion.setFromEuler(0, rotY, 0);
    this._register(chassis, { kind: 'vehicle', isVehicle: true });
    const wheels = [], hinges = [];
    const spots = [[-1.05, -0.35, 1.25], [1.05, -0.35, 1.25], [-1.05, -0.35, -1.25], [1.05, -0.35, -1.25]];
    for (const [ox, oy, oz] of spots) {
      const w = this.addWheel(x + ox, y + oy, z + oz, 0.55, 0.42, { mass: 2.5 });
      w.userData.isVehicle = true;
      const hinge = new CANNON.HingeConstraint(chassis, w, {
        pivotA: new CANNON.Vec3(ox, oy, oz), axisA: new CANNON.Vec3(1, 0, 0),
        pivotB: new CANNON.Vec3(0, 0, 0), axisB: new CANNON.Vec3(1, 0, 0),
        collideConnected: false,
      });
      this.world.addConstraint(hinge);
      wheels.push(w); hinges.push(hinge);
    }
    const v = { chassis, wheels, hinges, drive: 0, steer: 0 };
    this.vehicles.push(v);
    return v;
  }

  driveVehicle(v, throttle, steer) {
    // throttle -1..1 (forward positive), steer -1..1
    v.drive = throttle; v.steer = steer;
    for (const h of v.hinges) {
      if (Math.abs(throttle) > 0.05) {
        h.enableMotor();
        h.motorEquation.maxForce = 2200;
        h.setMotorSpeed(-throttle * 16);
      } else h.disableMotor();
    }
    if (Math.abs(steer) > 0.05) {
      v.chassis.torque.set(0, -steer * 260, 0);
    }
  }

  explosion(center, radius = 7, power = 42) {
    const c = new CANNON.Vec3(center.x, center.y, center.z);
    let hit = 0;
    for (const b of this.bodies) {
      if (b.mass === 0) continue;
      const d = b.position.vsub(c);
      const dist = d.length();
      if (dist > radius) continue;
      hit++;
      const f = 1 - dist / radius;
      d.normalize();
      const imp = new CANNON.Vec3(d.x * power * f, (d.y * 0.7 + 0.9) * power * f, d.z * power * f);
      b.wakeUp();
      b.applyImpulse(imp, new CANNON.Vec3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6));
      b.angularVelocity.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
      // Cap launch speed: stacked blasts used to fling bodies at 270 m/s, out of
      // the arena and into the sky for 20+ s (and they blocked any "settled"
      // check). 26 m/s still reads as a huge explosion, but debris lands.
      const sp = b.velocity.length();
      if (sp > 26) b.velocity.scale(26 / sp, b.velocity);
      const av = b.angularVelocity.length();
      if (av > 12) b.angularVelocity.scale(12 / av, b.angularVelocity);
      this._damageJoints(b, 30 * f + 8);
    }
    return hit;
  }

  removeBody(body) {
    this.world.removeBody(body);
    const i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
    for (let k = this.constraints.length - 1; k >= 0; k--) {
      const j = this.constraints[k];
      if (j.a === body || j.b === body) { this.world.removeConstraint(j.c); this.constraints.splice(k, 1); }
    }
    for (const v of this.vehicles) {
      const wi = v.wheels.indexOf(body);
      if (wi >= 0) { this.world.removeConstraint(v.hinges[wi]); v.wheels.splice(wi, 1); v.hinges.splice(wi, 1); }
      if (v.chassis === body) v.chassis = null;
    }
  }

  clearAll() {
    for (const b of [...this.bodies]) this.removeBody(b);
    for (const j of this.constraints) this.world.removeConstraint(j.c);
    this.constraints.length = 0;
    this.vehicles.length = 0;
  }

  step(dt, timeScale) {
    if (this.paused) return;
    const g = this.gravityOn ? -11.5 : 0;
    this.world.gravity.set(0, g, 0);
    if (this.wind !== 0) {
      for (const b of this.bodies) {
        if (b.mass === 0 || b.sleepState === CANNON.Body.SLEEPING) continue;
        b.applyForce(new CANNON.Vec3(this.wind * b.mass * 0.9, 0, 0));
      }
    }
    // Fixed-timestep accumulator (own loop, not cannon-es's variable-step path):
    // each world.step(1/60) is a clean fixed step, so contacts stay stable even
    // when the renderer runs slower than 60 Hz (the game then runs in slow
    // motion rather than letting bodies tunnel).
    this._acc = (this._acc || 0) + dt * timeScale;
    let n = Math.min(3, Math.floor(this._acc / (1 / 60)));
    this._acc -= n * (1 / 60);
    if (this._acc > 1 / 60) this._acc = 1 / 60; // drop excess, never spiral
    for (let i = 0; i < n; i++) this.world.step(1 / 60);
    // keep stragglers inside the arena
    for (const b of this.bodies) {
      if (b.position.y < -8) { b.position.set(b.position.x, -5.5, b.position.z); b.velocity.set(0, 0, 0); }
    }
  }

  get count() { return this.bodies.length; }
  topHeight() {
    let top = 0;
    for (const b of this.bodies) {
      const u = b.userData || {};
      const half = u.kind === 'ball' ? (u.r || 0.5) : u.kind === 'wheel' ? (u.r || 0.55) : (u.sy || 1) / 2;
      top = Math.max(top, b.position.y + half);
    }
    return top;
  }
}
