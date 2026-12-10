// Thorax Throwdown's renderer: a remastered take on chunky N64-era fighters. Textured low-poly stages with soft shadows,
// glossy rim-lit bugs that step and squash, bloom and grading, and juicy hit effects. A 2.5D side-view camera zooms to
// fit everyone. It only reads the engine's world; it never changes it.
import * as THREE from 'three';
import { platformAt, MOVES } from '../../../server/throwdown/engine.js';
import { buildFighter, disposeFighter, setFighterGloss, TEAM_HEX } from './fighter3d.js';
import { TIERS, Post, sprite, studioEnv, startTier, lowerTier, qualityPref } from './gfx.js';
import { buildStage } from './stages3d.js';

const ADD = THREE.AdditiveBlending;
const hexC = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);

export class ThrowdownScene {
  constructor(canvas, world, { fighters = [], shiftX = 0, tier = null } = {}) {
    this.canvas = canvas; this.world = world; this.shiftX = shiftX;
    this.tierName = tier || startTier(); this.tier = TIERS[this.tierName];
    this.auto = !tier && qualityPref() === 'auto';
    const R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    R.outputColorSpace = THREE.SRGBColorSpace;
    R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1;
    R.shadowMap.enabled = !!this.tier.shadow; R.shadowMap.type = THREE.PCFShadowMap;
    setFighterGloss(this.tier.clearcoat);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 400);
    this.cam = { x: 0, y: 1, d: 30 };

    const st = this.stage = buildStage(world, { tier: this.tier, renderer: R });
    const T = st.theme; this.id = world.stage.id;
    this.scene.add(st.group);
    this.scene.fog = new THREE.Fog(T.fog, T.fogNear, T.fogFar);
    // lighting: sky/ground fill, a warm key with soft shadows, a cool back rim so silhouettes read against any stage
    this.scene.add(new THREE.HemisphereLight(T.hemi[0], T.hemi[1], T.hemi[2]));
    const key = this.key = new THREE.DirectionalLight(T.key[0], T.key[1]);
    key.position.set(-7, 15, 11); key.target.position.set(0, 0, 0); this.scene.add(key, key.target);
    this.setupShadow();
    const rim = new THREE.DirectionalLight(T.rim[0], T.rim[1]); rim.position.set(4, 6, -12); this.scene.add(rim);
    // stage reflections from its own sky; fighters get a soft studio environment so shells always have a highlight
    try {
      const pm = new THREE.PMREMGenerator(R); const envScene = new THREE.Scene(); envScene.add(st.sky.clone());
      this.env = pm.fromScene(envScene, 0.02, 0.1, 400).texture; pm.dispose();
      this.scene.environment = this.env; this.scene.environmentIntensity = 0.55;
    } catch { /* no env */ }
    this.studio = studioEnv(R);

    // respawn platform: a glowing disc + halo
    this.halo = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.5, 0.12, 24), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.6, metalness: 0.3, roughness: 0.3 }));
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: sprite('soft'), transparent: true, depthWrite: false, blending: ADD }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = -0.05;
    this.halo.add(disc, glow); this.halo.userData = { disc, glow }; this.halo.visible = false; this.scene.add(this.halo);

    // fighters
    this.F = world.fighters.map((f, i) => {
      const g = buildFighter(f.spec.sp, { team: f.team, variety: fighters[i]?.variety || null });
      g.userData.mat.envMap = this.studio; g.userData.mat.envMapIntensity = 0.85;
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: sprite('soft'), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }));
      blob.rotation.x = -Math.PI / 2; blob.renderOrder = 1; this.scene.add(blob);
      const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 3), shieldMaterial(TEAM_HEX[f.team % 4]));
      shield.visible = false; this.scene.add(shield);
      const trail = new Trail(TEAM_HEX[f.team % 4]); this.scene.add(trail.mesh);
      this.scene.add(g);
      return { g, blob, shield, trail, yaw: f.face * (Math.PI / 2), flip: f.face, spin: 0, flash: 0, sq: 0, sqv: 0, sz: 0, smokeT: 0, gait: 0, stride: 0, tuck: 0, stop: 0, team: f.team };
    });
    this.projM = new Map();
    this.fx = new FX(this.scene, this.tier.density);
    this.shake = 0; this.punch = 0; this.impact = 0; this.aberr = 0; this.flash = 0;
    this.v = new THREE.Vector3(); this.tmp = new THREE.Vector3();
    this.post = new Post(R, this.scene, this.camera, this.tierName);
    this.perf = { last: 0, n: 0, sum: 0, warm: 0 };
  }

  setupShadow() {
    const k = this.key, T = this.tier;
    k.castShadow = !!T.shadow;
    if (!T.shadow) return;
    k.shadow.mapSize.set(T.shadow, T.shadow);
    const c = k.shadow.camera; c.left = -15; c.right = 15; c.top = 12; c.bottom = -8; c.near = 2; c.far = 60; c.updateProjectionMatrix();
    k.shadow.bias = -0.0006; k.shadow.normalBias = 0.03; k.shadow.radius = 3;
    k.shadow.map?.dispose(); k.shadow.map = null;
  }

  /** Change the quality tier on the fly (the auto-detect steps down when a device can't hold the frame rate). */
  setTier(name) {
    if (!TIERS[name] || name === this.tierName) return;
    this.tierName = name; this.tier = TIERS[name];
    this.renderer.shadowMap.enabled = !!this.tier.shadow; this.setupShadow();
    this.scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); });
    this.post.build(name);
    if (this.w) this.setSize(this.w, this.h);
  }

  setSize(w, h) {
    const T = this.tier, dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const pr = Math.max(0.5, Math.min(T.lines / Math.max(1, h), T.dpr, Math.max(1, dpr)));
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.post.setSize(w, h, pr);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.stage.setPointScale(h * pr / (2 * Math.tan((this.camera.fov * Math.PI) / 360)));
    this.w = w; this.h = h; this.pr = pr;
  }

  /** Kept for callers that spawn effects directly. */
  spawnFx(kind, x, y, color = 0xffffff, n = 6, big = 1) {
    if (kind === 'ring') this.fx.ring(x, y, color, 0.8 * big, 14);
    else if (kind === 'puff') this.fx.smoke(x, y, n, { color, size: 0.5 * big });
    else if (kind === 'star') this.fx.burst(x, y, 0xfff6c8, 1.3 * big);
    else this.fx.sparks(x, y, color, n, 0.14 * big);
  }

  /** React to what the engine said happened this frame. */
  onEvents(events) {
    const W = this.world;
    for (const e of events) {
      const f = W.fighters[e.i], V = this.F[e.i];
      if (e.k === 'hit') {
        const atk = W.fighters[e.by], ang = atk ? Math.atan2(f.kvy || 0.01, f.kvx || (f.x > atk.x ? 1 : -1)) : 0;
        const col = atk ? TEAM_HEX[atk.team % 4] : '#ffffff';
        if (e.launch) {
          this.fx.flare(e.x, e.y, 0xffffff, 2.0, 6, 1.3);
          this.fx.flare(e.x, e.y, col, 3.4, 14, 0.9);
          this.fx.sparks(e.x, e.y, 0xffe9a0, 18, 0.32, { dir: ang, spread: 1.1, len: 1.6 });
          this.fx.sparks(e.x, e.y, col, 10, 0.24, { len: 1.1 });
          this.fx.ring(e.x, e.y, 0xffffff, 0.9, 14, 0.2);
          this.fx.ring(e.x, e.y, col, 0.6, 20, 0.13);
          this.fx.burst(e.x, e.y, 0xfff3c0, 1.5);
          this.impact = 2.2; this.aberr = 1; this.post.u.uImpactTint.value.set(col);
          this.punch = 1;
          if (V) { V.stop = Math.max(6, f.hitlag || 0); V.sq = -0.4; }
        } else {
          this.fx.flare(e.x, e.y, 0xffffff, 1.1 + e.dmg * 0.05, 7, 1.2);
          this.fx.sparks(e.x, e.y, 0xfff4d0, 6 + Math.round(e.dmg * 0.4), 0.18, { dir: ang, spread: 1.6, len: 0.7 });
          this.fx.ring(e.x, e.y, 0xffffff, 0.45, 10, 0.12);
          this.fx.burst(e.x, e.y, 0xffffff, 0.9 + e.dmg * 0.05);
          if (V) V.sq = -0.25;
        }
        if (V) V.flash = 6;
        this.shake = Math.max(this.shake, Math.min(0.55, 0.06 + e.kb * 0.45));
      } else if (e.k === 'shieldhit') { this.fx.ring(e.x, e.y, 0x9ad7ff, 0.6, 12, 0.3); this.fx.sparks(e.x, e.y, 0xbfe8ff, 6, 0.14); }
      else if (e.k === 'shieldbreak') { this.fx.sparks(f.x, f.y + 0.5, 0x9ad7ff, 22, 0.26, { len: 0.9 }); this.fx.flare(f.x, f.y + 0.5, 0x9ad7ff, 4, 14); this.shake = 0.4; }
      else if (e.k === 'ko') this.koBlast(e, f);
      else if (e.k === 'jump' && V) {
        V.sq = -0.3;
        if (e.double) { this.fx.ring(f.x, f.y + 0.1, 0xffffff, 0.5, 14, 0.24, true); this.fx.smoke(f.x, f.y, 3, { color: 0xffffff, size: 0.35, life: 18 }); }
        else this.fx.dust(f.x, f.y, 4, 0.8);
      } else if (e.k === 'land' && V) { V.sq = 0.35; this.fx.dust(f.x, f.y, e.hard ? 8 : 4, e.hard ? 1.3 : 0.8); }
      else if (e.k === 'quake') { this.fx.dust(f.x, f.y, 12, 1.8); this.fx.ring(f.x, f.y + 0.1, 0xf5efe0, 1.4, 16, 0.5, true); this.shake = 0.25; }
      else if (e.k === 'respawn' && V) { V.flash = 0; this.fx.flare(f.x, f.y + 0.5, TEAM_HEX[f.team % 4], 5, 20); }
      else if (e.k === 'charge' && V) { V.charging = true; }
      else if (e.k === 'grab' && V) { const v = W.fighters[e.v]; if (v) { this.fx.ring(v.x, v.y + 0.45, 0xffffff, 0.35, 10, 0.18); this.fx.sparks(v.x, v.y + 0.45, 0xfff4d0, 5, 0.1); } V.sq = 0.2; }
      else if (e.k === 'tech' && V) { this.fx.flare(f.x, f.y + 0.4, 0xffffff, 1.4, 8, 1); this.fx.smoke(f.x, f.y + 0.2, 4, { color: 0xffffff, size: 0.5, life: 16 }); }
      else if (e.k === 'dodge' && V) { this.fx.smoke(f.x, f.y + 0.4, 3, { color: 0xffffff, size: 0.4, life: 14 }); }
    }
  }

  koBlast(e, f) {
    const B = this.world.stage.blast;
    // pin the blast to the edge of what the camera sees, where the bug left the screen
    const vh = Math.tan((this.camera.fov * Math.PI) / 360) * this.cam.d, vw = vh * this.camera.aspect;
    const x = Math.max(this.cam.x - vw + 0.9, Math.min(this.cam.x + vw - 0.9, e.x)), y = Math.max(this.cam.y - vh + 0.9, Math.min(this.cam.y + vh - 0.9, e.y));
    const col = TEAM_HEX[f.team % 4];
    const cx = (B.left + B.right) / 2, cy = (B.top + B.bottom) / 2, toward = Math.atan2(cy - y, cx - x);
    this.fx.flare(x, y, 0xffffff, 9, 24, 1.8);
    this.fx.flare(x, y, col, 16, 34, 1.2);
    this.fx.ring(x, y, 0xffffff, 2.5, 24, 0.6);
    this.fx.ring(x, y, col, 1.6, 32, 0.42);
    this.fx.sparks(x, y, 0xffffff, 26, 0.6, { dir: toward, spread: 1.4, len: 3.2, life: 26 });
    this.fx.sparks(x, y, col, 30, 0.45, { len: 2.2, life: 30 });
    this.fx.beam(x, y, toward, col);
    this.shake = 1; this.impact = 3; this.aberr = 1.1; this.flash = 0.3; this.post.u.uImpactTint.value.set(col);
  }

  /** Where a world point lands on screen, in CSS pixels (for name tags, off-screen bubbles). */
  toScreen(x, y) {
    this.v.set(x, y, 0).project(this.camera);
    return { x: (this.v.x * 0.5 + 0.5) * this.w, y: (-this.v.y * 0.5 + 0.5) * this.h, behind: this.v.z > 1 };
  }

  watchPerf() {
    const now = performance.now(), P = this.perf;
    if (P.last) { const d = now - P.last; if (d < 250) { P.warm++; if (P.warm > 90) { P.sum += d; P.n++; } } }
    P.last = now;
    if (P.n >= 120) {
      const avg = P.sum / P.n; P.n = 0; P.sum = 0;
      const lower = lowerTier(this.tierName);
      if (avg > 21 && lower) { this.setTier(lower); P.warm = 0; }
    }
  }

  frame(dt = 1) {
    if (this.auto && dt > 0) this.watchPerf();
    const W = this.world, S = W.stage;
    // camera: fit everyone still in, a little looser while someone's flying
    const live = W.fighters.filter((f) => !f.out && f.state !== 'dead');
    let x0 = S.solids[0].x1, x1 = S.solids[0].x2, y0 = 0, y1 = 2.5;
    if (live.length) { x0 = Math.min(...live.map((f) => f.x)); x1 = Math.max(...live.map((f) => f.x)); y0 = Math.min(...live.map((f) => f.y)); y1 = Math.max(...live.map((f) => f.y + 1)); }
    const B = S.blast;
    x0 = Math.max(B.left + 1.5, x0 - 3.2); x1 = Math.min(B.right - 1.5, x1 + 3.2); y0 = Math.max(B.bottom + 1.5, Math.min(y0 - 1.4, -2.2)); y1 = Math.min(B.top - 1, Math.max(y1 + 2, 4.2));
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const halfW = Math.max(7.4, (x1 - x0) / 2), halfH = Math.max(3.6, (y1 - y0) / 2);
    const d = Math.min(52, Math.max(halfW / (tan * this.camera.aspect), halfH / tan) * 1.04);
    const k = 0.075 * dt;
    this.cam.x += ((x0 + x1) / 2 - halfW * this.shiftX - this.cam.x) * k;
    this.cam.y += ((y0 + y1) / 2 - this.cam.y) * k;
    this.cam.d += (d * (1 - this.punch * 0.07) - this.cam.d) * k;
    this.punch = Math.max(0, this.punch - 0.06 * dt);
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    this.shake = Math.max(0, this.shake * Math.pow(0.86, dt) - 0.004 * dt);
    this.camera.position.set(this.cam.x + sx, this.cam.y + this.cam.d * 0.2 + sy, this.cam.d);
    this.camera.lookAt(this.cam.x + sx * 0.5, this.cam.y, 0);
    this.key.position.set(this.cam.x - 7, 15, 11); this.key.target.position.set(this.cam.x, 0, 0);

    // moving platforms
    for (const pl of this.stage.plats) { if (pl.p.swing) { const q = platformAt(pl.p, W.frame); pl.m.position.x = (q.x1 + q.x2) / 2; pl.m.rotation.z = Math.sin(W.frame / 40) * 0.05; pl.m.rotation.x = Math.sin(W.frame / 53) * 0.03; } }
    this.stage.tick(W.frame);
    // respawn halo under whoever is waiting
    const waiting = W.fighters.find((f) => f.state === 'respawn');
    this.halo.visible = !!waiting;
    if (waiting) {
      const c = new THREE.Color(TEAM_HEX[waiting.team % 4]);
      this.halo.position.set(waiting.x, waiting.y - 0.07, 0); this.halo.userData.disc.material.emissive.copy(c); this.halo.userData.glow.material.color.copy(c).multiplyScalar(1.5); this.halo.rotation.y += 0.04 * dt;
    }

    // hit-stop: while a launch is frozen in hitlag, effects crawl and the victim shudders
    const stopped = this.F.some((V) => V.stop > 0);
    W.fighters.forEach((f, i) => this.pose(f, this.F[i], dt));
    this.projectiles(dt);
    this.fx.step(stopped ? dt * 0.25 : dt);
    // grading + impact frames
    const U = this.post.u;
    U.uImpact.value = this.impact > 0 ? Math.min(1, this.impact) * 0.85 : 0; this.impact = Math.max(0, this.impact - dt);
    U.uAberr.value = this.aberr; this.aberr = Math.max(0, this.aberr - 0.08 * dt);
    U.uFlash.value = this.flash; this.flash = Math.max(0, this.flash - 0.05 * dt);
    this.post.render(dt);
  }

  pose(f, V, dt) {
    const { g, blob, shield, trail } = V, P = g.userData.pivot, M = g.userData.mat, A = g.userData.anim;
    const hide = f.out || f.state === 'dead';
    g.visible = !hide; blob.visible = !hide; shield.visible = false;
    A.uTime.value += dt;
    if (hide) { trail.update(null, dt); return; }
    let jx = 0;
    if (V.stop > 0) { V.stop -= dt; jx = (Math.random() - 0.5) * 0.12; }
    g.position.set(f.x + jx, f.y, 0);
    const targetYaw = f.face * (Math.PI / 2) - f.face * 0.32;
    V.yaw += (targetYaw - V.yaw) * Math.min(1, 0.35 * dt);
    let rx = 0, rz = 0, ox = 0, oy = 0, sx = 1, sy = 1, sz = 1, yawAdd = 0;
    let stride = 0, lift = 0, tuck = 0, gaitSpeed = 0;
    const t = f.t, mv = f.move, m = mv && (f.spec.kit || MOVES)[mv.id];
    const prog = m ? Math.min(1, Math.max(0, (mv.t - m.st) / Math.max(1, m.act))) : 0;
    const activeish = m ? (mv.t >= m.st - 1 && mv.t < m.st + m.act + 4) : false;
    const windup = m ? Math.min(1, Math.max(0, mv.t / Math.max(1, m.st))) : 0;
    switch (f.state) {
      case 'idle': sy = 1 + Math.sin(f.t * 0.1) * 0.022; sx = 1 - Math.sin(f.t * 0.1) * 0.01; rz = Math.sin(f.t * 0.05) * 0.02; stride = 0.015; lift = 0.01; gaitSpeed = 0.05; break;
      case 'run': case 'walk': case 'dash': { const sp = Math.min(1.4, Math.abs(f.vx) * 7 + 0.4); gaitSpeed = 0.34 * sp; stride = 0.12; lift = 0.08; oy = Math.abs(Math.sin(V.gait)) * 0.07; rz = -0.14 - sp * 0.04; sz = 1.04; break; }
      case 'air': { rz = Math.max(-0.5, Math.min(0.5, f.vy * 2.2)); tuck = 0.8; const st = Math.min(0.18, Math.abs(f.vy) * 0.6); sy = 1 + st; sx = sz = 1 - st * 0.5; gaitSpeed = 0.08; stride = 0.04; break; }
      case 'jumpsquat': sy = 0.74; sx = sz = 1.16; break;
      case 'land': sy = 0.84; sx = sz = 1.1; break;
      case 'shield': case 'shieldstun':
        shield.visible = true; shield.position.set(f.x, f.y + (g.userData.sprite ? 0.62 : 0.42), 0); shield.scale.setScalar((g.userData.sprite ? 1.3 : 1) * (0.35 + 0.75 * (f.shield / 50))); shield.material.uniforms.uT.value += dt; sy = 0.9; tuck = 0.3; break;
      case 'roll': yawAdd = (t / 22) * Math.PI * 2; oy = 0.05; sy = 0.85; tuck = 1; break;
      case 'spotdodge': ox = Math.sin(t * 0.6) * 0.04; sy = 0.8; sx = sz = 1.1; break;
      case 'airdodge': yawAdd = Math.sin((t / 26) * Math.PI) * 0.6; tuck = 1; break;
      case 'hitstun': {
        const speed = Math.hypot(f.kvx, f.kvy); V.spin += speed * 1.4 * dt; rz = speed > 0.25 ? V.spin : -0.35;
        gaitSpeed = 0.7; stride = 0.1; lift = 0.06; // flailing legs
        if (speed > 0.25) { const s = Math.min(0.3, speed * 0.35); sy = 1 - s * 0.4; sz = 1 + s; }
        break;
      }
      case 'helpless': rz = Math.sin(f.t * 0.3) * 0.3; gaitSpeed = 0.5; stride = 0.06; break;
      case 'shieldbreak': rz = Math.sin(f.t * 0.5) * 0.4; oy = Math.abs(Math.sin(f.t * 0.2)) * 0.1; gaitSpeed = 0.3; stride = 0.05; break;
      case 'ledge': rz = 1.2; oy = -0.1; gaitSpeed = 0.12; stride = 0.06; break;
      case 'respawn': oy = Math.sin(f.t * 0.1) * 0.04; break;
      case 'hold': sz = 1.06; ox = 0.1; sy = 0.95; gaitSpeed = 0.06; stride = 0.02; break;
      case 'held': rz = 0.25 + Math.sin(f.t * 0.45) * 0.08; ox = Math.sin(f.t * 0.9) * 0.025; gaitSpeed = 0.55; stride = 0.08; lift = 0.05; break;
      case 'attack': {
        const id = mv.id;
        // anticipation: pull back and squash through the startup, then snap and stretch into the hit
        if (mv.t < m.st) { ox = -0.14 * windup; sz = 1 - 0.12 * windup; sy = 1 - 0.06 * windup; sx = 1 + 0.06 * windup; }
        else if (activeish) { sz = 1.18 - prog * 0.12; sy = 0.93; sx = 0.95; }
        if (m.smash && mv.t === m.st - 1 && mv.charge > 0) { ox = -0.16 + Math.sin(mv.charge * 2) * 0.03; V.flash = Math.max(V.flash, mv.charge % 8 < 4 ? 3 : 0); if (mv.charge % 4 === 0) this.fx.chargeGlint(f.x, f.y + 0.5, TEAM_HEX[f.team % 4]); }
        if (['jab', 'ftilt', 'dash', 'fsmash', 'sspec', 'getup', 'nspec'].includes(id) && activeish) { ox = 0.34 * Math.sin(Math.min(1, prog + 0.3) * Math.PI); rz = id === 'fsmash' ? -0.38 : rz; }
        if (id === 'dtilt') { rz = -0.4; ox = activeish ? 0.25 : 0; }
        if (['utilt', 'usmash', 'uair', 'uspec'].includes(id)) { rz = activeish ? 1.15 : 0.4; if (activeish) { sy = 1.15; sz = 0.95; } }
        if (id === 'uspec') { V.spin += 0.5 * dt; yawAdd = V.spin; tuck = 1; }
        if (id === 'nair') { rx = activeish ? prog * Math.PI * 2 : 0; tuck = 1; }
        if (id === 'fair') rz = activeish ? -prog * Math.PI * 2 : 0;
        if (id === 'bair') { ox = activeish ? -0.3 : 0; rz = activeish ? 0.5 : 0; }
        if (id === 'dair' || id === 'dspec') { rz = activeish || id === 'dspec' ? -1.25 : -0.4; sz = 1.15; }
        if (id === 'dsmash' || id === 'quake') yawAdd = activeish ? prog * Math.PI * 2 : 0;
        if (id === 'grab') { ox = activeish ? 0.3 : mv.t < m.st ? -0.06 * windup : 0.12; sz = activeish ? 1.14 : 1; }
        if (m.throw) {
          const k = Math.min(1, mv.t / Math.max(1, m.st));
          if (id === 'fthrow') { ox = mv.t < m.st ? -0.1 * k : 0.3; rz = mv.t < m.st ? 0.2 * k : -0.25; }
          if (id === 'bthrow') { yawAdd = k * Math.PI; rz = 0.3 * k; }
          if (id === 'uthrow') { rz = 0.4 + 0.7 * k; sy = 1 + 0.12 * k; }
          if (id === 'dthrow') { rz = -0.55 * k; sy = 1 - 0.15 * k; sx = sz = 1 + 0.08 * k; }
        }
        if (m.air) tuck = Math.max(tuck, 0.6);
        break;
      }
      default: break;
    }
    // springy squash (jelly overshoot instead of a dead ease)
    { const n = Math.ceil(Math.max(0, dt)), h = n ? dt / n : 0; for (let k = 0; k < n; k++) { V.sqv += (-0.32 * V.sq - 0.22 * V.sqv) * h; V.sq += V.sqv * h; } }
    V.sq = Math.max(-0.5, Math.min(0.5, V.sq));
    if (Math.abs(V.sq) < 0.001 && Math.abs(V.sqv) < 0.001) { V.sq = 0; V.sqv = 0; }
    // legs: gait phase, stride and tuck ease toward the state's targets
    V.gait += gaitSpeed * dt; V.stride += (stride - V.stride) * Math.min(1, 0.3 * dt); V.tuck += (tuck - V.tuck) * Math.min(1, 0.25 * dt);
    A.uGait.value = V.gait; A.uStride.value = V.stride; A.uLift.value = lift > 0 ? Math.max(lift, V.stride * 0.6) : V.stride * 0.6; A.uTuck.value = V.tuck;
    g.userData.collar.visible = f.grounded && f.state !== 'respawn';
    g.userData.collar.material.opacity = 0.75 + Math.sin(A.uTime.value * 0.08) * 0.15;
    const q = V.sq, SP = g.userData.sprite;
    if (SP) {
      // a person drawn as a billboard: no yaw, pose by state, mirrored by facing (hurt: by the way he is flying)
      const speed = Math.hypot(f.kvx, f.kvy);
      let name = 'idle', face = f.face, zr = 0;
      if (f.state === 'attack' || f.state === 'hold') name = 'punch';
      else if (f.state === 'hitstun' || f.state === 'shieldbreak' || f.state === 'held') {
        name = 'hurt';
        if (f.state === 'hitstun' && speed > 0.08) { face = f.kvx > 0 ? -1 : 1; if (speed > 0.3) zr = -(f.kvx > 0 ? 1 : -1) * V.spin * 0.3; else zr = -(f.kvx > 0 ? 1 : -1) * 0.2; }
      } else if (!f.grounded && f.state !== 'ledge' && f.state !== 'respawn') name = 'jump';
      else if (f.state === 'ledge') name = 'jump';
      V.flip += (face - V.flip) * Math.min(1, 0.45 * dt);
      SP.set(name, V.flip);
      if (f.state === 'roll') zr = -f.rollDir * (t / 22) * Math.PI * 2;
      else if (f.state === 'run' || f.state === 'dash') { zr = -V.flip * 0.1; sy *= 1 + Math.sin(V.gait * 2) * 0.03; }
      else if (f.state === 'air') zr = -V.flip * Math.max(-0.18, Math.min(0.18, f.vx * 1.6));
      zr -= (V.flip < 0 ? -1 : 1) * SP.lean(name); // a one-image sprite leans into a punch, back when hurt
      g.rotation.set(0, 0, 0);
      P.rotation.set(0, 0, zr);
      P.position.set(ox * V.flip * 0.8, (g.userData.h / 2) + oy, 0);
      g.scale.set(sx * (1 + q * 0.45), sy * (1 - q), 1);
    } else {
    g.rotation.set(0, V.yaw + yawAdd, 0);
    P.rotation.set(-rz, 0, rx);
    P.position.x = 0; P.position.z = ox;
    P.position.y = (g.userData.h / 2) + oy;
    g.scale.set(sx * (1 + q * 0.45), sy * (1 - q), sz * (1 + q * 0.45));
    }
    // flashes: hit (white), invulnerable (blink), charge; helpless goes grey
    V.flash = Math.max(0, V.flash - dt);
    const inv = f.invuln > 0 && f.state !== 'ledge' && (f.t % 8) < 4;
    M.emissive.setHex(V.flash > 0 ? 0xffffff : inv ? 0x666666 : 0x000000);
    M.emissiveIntensity = V.flash > 0 ? 1.2 : 0.6;
    if (f.state === 'helpless') M.color.setHex(0x8a8a8a); else M.color.setHex(0xffffff);
    // contact shadow on whatever is below
    const gy = this.groundBelow(f);
    blob.visible = gy != null;
    if (gy != null) { const hgt = f.y - gy; blob.position.set(f.x, gy + 0.025, 0); const s = Math.max(0.3, 1 - hgt * 0.14); blob.scale.setScalar(s * (0.75 + g.userData.len * 0.25)); blob.material.opacity = 0.62 * s; }
    // smash / aerial trail from the head end
    const trailOn = f.state === 'attack' && activeish && (m.smash || m.air || ['sspec', 'uspec', 'dash', 'fsmash', 'quake'].includes(mv.id));
    if (trailOn) { g.updateMatrixWorld(true); (SP ? this.tmp.set(0.7 * V.flip, 0.25, 0.05) : this.tmp.set(0, 0, g.userData.len * 0.48)).applyMatrix4(P.matrixWorld); trail.update(this.tmp, dt, m.smash ? 1 : 0.7); } else trail.update(null, dt);
    // launch trail: smoke, and sparks when it's a hot one
    const speed = Math.hypot(f.kvx, f.kvy);
    if (f.state === 'hitstun' && speed > 0.2 && V.stop <= 0) {
      V.smokeT -= dt;
      if (V.smokeT <= 0) {
        V.smokeT = 1.4;
        this.fx.smoke(f.x, f.y + 0.45, 1, { color: speed > 0.5 ? 0xfff0d8 : 0xe9e4f0, size: 0.45 + speed * 0.9, life: 34, drift: 0.004 });
        if (speed > 0.45) this.fx.sparks(f.x, f.y + 0.45, 0xffb347, 1, 0.05, { len: 0.5, life: 12 });
      }
    }
  }

  groundBelow(f) {
    let best = null;
    for (const so of this.world.stage.solids) if (f.x > so.x1 && f.x < so.x2 && so.y <= f.y + 0.01) best = Math.max(best ?? -1e9, so.y);
    for (const p of this.world.stage.platforms) { const q = platformAt(p, this.world.frame); if (f.x > q.x1 && f.x < q.x2 && q.y <= f.y + 0.01) best = Math.max(best ?? -1e9, q.y); }
    return best;
  }

  projectiles(dt) {
    const seen = new Set();
    const COL = { acid: 0x9dff4a, boil: 0xffa23a, fog: 0xdff3ff, spark: 0x5af0ff, glow: 0xd8f060, dust: 0xf2e3c0, shriek: 0xfde047, bubble: 0x8fe3ff, spit: 0xb8f060, parcel: 0xc8955a, card: 0xf4f1ea, feather: 0x6b5a48, eink: 0xf4f3ee };
    for (const p of this.world.projectiles) {
      seen.add(p.id);
      const c = COL[p.kind] || 0xb8f060;
      let m = this.projM.get(p.id);
      if (!m) {
        m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshBasicMaterial({ color: hexC(c, 2.2) }));
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite('flare'), color: hexC(c, 1.6), transparent: true, depthWrite: false, blending: ADD })); s.scale.setScalar(1.4); m.add(s);
        this.scene.add(m); this.projM.set(p.id, m);
      }
      m.position.set(p.x, p.y, 0.2); m.rotation.x += 0.3 * dt; m.rotation.y += 0.2 * dt;
      if (this.world.frame % 2 === 0) this.fx.glow(p.x, p.y, c, 0.5, 14);
    }
    for (const [id, m] of this.projM) if (!seen.has(id)) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.children[0].material.dispose(); this.projM.delete(id); this.fx.sparks(m.position.x, m.position.y, m.material.color.getHex(), 6, 0.12); }
  }

  dispose() {
    this.fx.dispose();
    for (const V of this.F) { disposeFighter(V.g); V.trail.dispose(); }
    this.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) { if (!o.geometry?.userData?.shared && !o.isSprite) o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m?.dispose()); } });
    this.env?.dispose();
    this.post.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}

// ---------------------------------------------------------------- shield bubble: a fresnel glass sphere with a moving hex shimmer
function shieldMaterial(hex) {
  return new THREE.ShaderMaterial({
    uniforms: { uC: { value: hexC(hex, 1.4) }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: ADD,
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uT; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ float fr = pow(1.0 - abs(dot(vN, vV)), 2.2); float hex = smoothstep(0.85, 1.0, sin(vP.x * 18.0 + uT * 0.1) * sin(vP.y * 18.0) * sin(vP.z * 18.0 - uT * 0.08) * 2.0);
        gl_FragColor = vec4(uC * (0.12 + fr * 1.1 + hex * 0.25), 1.0); }`,
  });
}

// ---------------------------------------------------------------- ribbon trail
class Trail {
  constructor(hex) {
    this.N = 16; this.pts = []; this.alpha = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.N * 2 * 3); this.a = new Float32Array(this.N * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('alpha', new THREE.BufferAttribute(this.a, 1));
    const idx = []; for (let i = 0; i < this.N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uC: { value: hexC(hex, 1).lerp(new THREE.Color(1, 1, 1), 0.45).multiplyScalar(1.8) } }, transparent: true, depthWrite: false, blending: ADD, side: THREE.DoubleSide,
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC * vA, 1.0); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 4;
  }

  update(p, dt, w = 1) {
    if (p) { this.pts.unshift(p.clone()); this.alpha = 1; this.w = w; } else if (this.pts.length) { this.pts.unshift(this.pts[0].clone()); this.alpha = Math.max(0, this.alpha - 0.12 * dt); }
    if (this.pts.length > this.N) this.pts.length = this.N;
    if (this.alpha <= 0 || this.pts.length < 2) { this.mesh.visible = false; if (this.alpha <= 0) this.pts.length = 0; return; }
    this.mesh.visible = true;
    const n = this.pts.length;
    for (let i = 0; i < this.N; i++) {
      const a = this.pts[Math.min(i, n - 1)], b = this.pts[Math.min(i + 1, n - 1)];
      let dx = a.x - b.x, dy = a.y - b.y; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const k = 1 - i / (this.N - 1), wid = 0.32 * this.w * k;
      this.pos.set([a.x - dy * wid, a.y + dx * wid, a.z], i * 6); this.pos.set([a.x + dy * wid, a.y - dx * wid, a.z], i * 6 + 3);
      const al = i < n ? k * this.alpha * 0.9 : 0; this.a[i * 2] = al; this.a[i * 2 + 1] = al;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.alpha.needsUpdate = true;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// ---------------------------------------------------------------- particles (pooled sprites)
class FX {
  constructor(scene, density = 1) { this.scene = scene; this.list = []; this.pool = []; this.density = density; this.cap = Math.round(420 * Math.max(0.5, density)); }

  take(map, color, blending, { size = 1, life = 20, x = 0, y = 0, z = 0.6 } = {}) {
    if (this.list.length >= this.cap) return null;
    let s = this.pool.pop();
    if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); }
    const M = s.material; M.map = sprite(map); M.color.copy(color instanceof THREE.Color ? color : new THREE.Color(color)); M.blending = blending; M.opacity = 1; M.rotation = 0; M.depthTest = true; M.needsUpdate = true;
    s.position.set(x, y, z); s.scale.set(size, size, 1); s.renderOrder = blending === ADD ? 6 : 3;
    this.scene.add(s);
    const p = { s, life, max: life, vx: 0, vy: 0, drag: 0.92, grow: 0, g: 0, size, sx: 1, sy: 1, spin: 0, fade: 1, stretch: 0 };
    this.list.push(p);
    return p;
  }

  flare(x, y, color, size, life, k = 1.6) { const p = this.take('flare', hexC(color, k), ADD, { size, life, x, y, z: 0.9 }); if (p) { p.grow = -size * 0.02; p.s.material.depthTest = false; } }
  glow(x, y, color, size, life) { const p = this.take('soft', hexC(color, 1.4), ADD, { size, life, x, y }); if (p) p.grow = -size * 0.03; }
  burst(x, y, color, size) { const p = this.take('burst', hexC(color, 2.2), ADD, { size, life: 8, x, y, z: 0.95 }); if (p) { p.s.material.rotation = Math.random() * 6; p.grow = size * 0.05; p.s.material.depthTest = false; } }
  ring(x, y, color, size, life, grow = 0.3, flat = false) { const p = this.take('ring', hexC(color, 1.8), ADD, { size, life, x, y, z: 0.8 }); if (p) { p.grow = grow; if (flat) p.sy = 0.35; } }
  chargeGlint(x, y, color) { const a = Math.random() * 6.28, p = this.take('star4', hexC(color, 2.4), ADD, { size: 0.45, life: 12, x: x + Math.cos(a) * 0.9, y: y + Math.sin(a) * 0.9 }); if (p) { p.vx = -Math.cos(a) * 0.07; p.vy = -Math.sin(a) * 0.07; p.drag = 1; p.spin = 0.2; } }
  sparks(x, y, color, n, speed, { dir = null, spread = Math.PI, len = 0.8, life = 16 } = {}) {
    n = Math.max(1, Math.round(n * this.density));
    for (let i = 0; i < n; i++) {
      const a = dir == null ? Math.random() * Math.PI * 2 : dir + (Math.random() - 0.5) * spread, s = speed * (0.4 + Math.random() * 0.9);
      const p = this.take('spark', hexC(color, 2.2), ADD, { size: 1, life: life * (0.6 + Math.random() * 0.6), x, y, z: 0.7 });
      if (!p) return;
      p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s; p.drag = 0.88; p.g = 0.004; p.stretch = len * (0.6 + Math.random() * 0.7); p.sy = 0.14;
    }
  }
  smoke(x, y, n, { color = 0xffffff, size = 0.5, life = 26, drift = 0.01 } = {}) {
    for (let i = 0; i < n; i++) {
      const p = this.take('smoke', color, THREE.NormalBlending, { size: size * (0.8 + Math.random() * 0.4), life: life * (0.8 + Math.random() * 0.4), x: x + (Math.random() - 0.5) * 0.2, y: y + (Math.random() - 0.5) * 0.2, z: 0.3 });
      if (!p) return;
      const a = Math.random() * Math.PI * 2; p.vx = Math.cos(a) * drift; p.vy = Math.abs(Math.sin(a)) * drift + 0.004; p.grow = size * 0.035; p.spin = (Math.random() - 0.5) * 0.05; p.s.material.rotation = Math.random() * 6; p.fade = 0.75; p.drag = 0.96;
    }
  }
  dust(x, y, n, big = 1) {
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, p = this.take('smoke', 0xf3e9d6, THREE.NormalBlending, { size: 0.4 * big, life: 22 + Math.random() * 10, x: x + side * 0.25, y: y + 0.08, z: 0.4 });
      if (!p) return;
      p.vx = side * (0.03 + Math.random() * 0.04) * big; p.vy = 0.006 + Math.random() * 0.01; p.grow = 0.02 * big; p.drag = 0.9; p.fade = 0.65; p.s.material.rotation = Math.random() * 6;
    }
  }
  beam(x, y, toward, color) {
    const len = 26;
    for (const [w, c, life] of [[4.5, hexC(color, 1.8), 40], [1.6, new THREE.Color(2.4, 2.4, 2.4), 30]]) {
      const p = this.take('spark', c, ADD, { size: 1, life, x: x + Math.cos(toward) * len * 0.45, y: y + Math.sin(toward) * len * 0.45, z: 0.5 });
      if (!p) return;
      p.s.material.rotation = toward + Math.PI; p.sx = len; p.sy = w; p.widen = true; p.drag = 1;
    }
  }

  step(dt) {
    for (const p of this.list) {
      p.life -= dt;
      const a = Math.max(0, p.life / p.max), M = p.s.material;
      p.vx *= Math.pow(p.drag, dt); p.vy = p.vy * Math.pow(p.drag, dt) - p.g * dt;
      p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt;
      p.size = Math.max(0.01, p.size + p.grow * dt);
      M.rotation += p.spin * dt;
      if (p.stretch) { const sp = Math.hypot(p.vx, p.vy); M.rotation = Math.atan2(p.vy, p.vx); p.s.scale.set(Math.max(0.1, p.stretch * (0.4 + sp * 6) * a), p.sy * (0.5 + a), 1); }
      else if (p.widen) p.s.scale.set(p.sx, p.sy * (0.3 + a), 1);
      else p.s.scale.set(p.size * p.sx, p.size * p.sy, 1);
      M.opacity = (M.blending === ADD ? a : a * a) * p.fade;
    }
    if (this.list.some((p) => p.life <= 0)) {
      const keep = [];
      for (const p of this.list) { if (p.life > 0) keep.push(p); else { this.scene.remove(p.s); this.pool.push(p.s); } }
      this.list = keep;
    }
  }

  dispose() { for (const p of this.list) { this.scene.remove(p.s); p.s.material.dispose(); } for (const s of this.pool) s.material.dispose(); this.list = []; this.pool = []; }
}
