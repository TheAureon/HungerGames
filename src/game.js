// The match itself: castaways, combat, AI, stealth, hazards and events. Runs without rendering, so tests can step it.
import * as THREE from 'three';
import { World, clamp, lerp } from './world.js';
import { Hall, LaunchRoom } from './station.js';
import { ITEMS, WEAPONS, RANK, itemMesh } from './items.js';
import { buildPerson, buildStraw, buildBell, buildBeast, placeArm, glowTexture } from './people.js';

const NAMES = ['Tallow', 'Bracken', 'Sorrel', 'Juno', 'Perrin', 'Quill', 'Dabney', 'Inka', 'Oswin', 'Maro', 'Teasel', 'Halloran', 'Vesper', 'Cork', 'Odalys'];
const COATS = ['#4f6a5c', '#7a4434', '#8a6a35', '#54506e', '#41566b', '#6d3f52', '#5f6339', '#8c8371', '#3f3a4a', '#77553a', '#476a68', '#6b3035', '#94803f', '#3d4a5c', '#6a5060'];
export const DAY = 300;                                     // seconds per day on the moor
// [seconds into the match, what happens]
export const EVENTS = [[70, 'drop'], [115, 'fog'], [165, 'clear'], [180, 'storm'], [235, 'calm'], [265, 'beasts'], [310, 'blaze'], [385, 'drop'], [410, 'beasts'], [450, 'storm'], [505, 'calm'], [515, 'blaze'], [590, 'fog'], [600, 'beasts'], [640, 'clear'], [650, 'blaze'], [690, 'beasts'], [740, 'beasts'], [780, 'beasts'], [820, 'beasts'], [860, 'beasts'], [900, 'beasts'], [940, 'beasts']];
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, t);

export class Game {
  // on(event, data) tells the interface what happened
  constructor(scene, { seed, perks = [], mode = 'match', carry = null, name = 'You' }, on = () => {}) {
    this.scene = scene; this.on = on; const practice = mode !== 'match'; this.mode = mode; this.practice = practice; this.world = mode === 'launch' ? new LaunchRoom(scene, seed) : mode !== 'match' ? new Hall(scene, seed) : new World(scene, seed); this.rng = this.world.rng;
    this.root = new THREE.Group(); scene.add(this.root);
    this.time = 0; this.count = practice ? 0 : 6; this.actors = []; this.pickups = []; this.crates = []; this.shots = []; this.fires = []; this.traps = []; this.bits = []; this.risers = [];
    this.storm = 0; this.stormOn = false; this.flash = 0; this.hour = mode === 'hall' ? 20 : 9; this.over = false; this.fog = false; this.blaze = null; this.lit = true; this.trial = null; this.events = practice ? [] : [...EVENTS];
    this.bitGeo = new THREE.IcosahedronGeometry(0.1); this.bitMats = {};
    this.buildPrints(); this.buildFlames();
    const n = practice ? 1 : 16, off = this.rng() * 6.283;
    const names = [...NAMES].sort(() => this.rng() - 0.5);
    for (let i = 0; i < n; i++) {
      const a = off + i / n * 6.283; let r = 175; while (r > 60 && this.world.height(Math.cos(a) * r, Math.sin(a) * r) < 0.7) r -= 1;
      this.addActor(i ? names[i - 1] : name, i ? COATS[(i - 1) % 15] : '#a3452c', Math.cos(a) * r, Math.sin(a) * r, i === 0);
      if (mode === 'match') this.addHatch(Math.cos(a) * r, Math.sin(a) * r, a);
    }
    const p = this.player = this.actors[0];
    p.perks = perks; if (perks.includes('wick')) p.hp = p.max = 120;
    if (perks.includes('packed')) { p.slots[4] = { id: 'fruit', n: 2 }; p.slots[5] = { id: 'flask', n: 3 }; }
    if (mode === 'match') { this.placeCrates(); if (carry) p.slots[3] = { ...carry }; } else if (mode === 'launch') this.setupLaunch(); else { this.setupHall(); p.m.g.visible = mode === 'hall'; }
    p.yaw = Math.atan2(p.x, p.z);
    this.camYaw = p.yaw; this.camPitch = practice ? -0.05 : -0.12;
  }

  addActor(name, color, x, z, isPlayer = false, m = buildPerson(color, isPlayer ? 5 : this.actors.length * 7 + (this.rng() * 5 | 0))) {
    this.root.add(m.g);
    const a = { name, color, x, z, y: this.world.height(x, z), vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, yaw: Math.atan2(x, z), hp: 100, max: 100, stam: 100, food: 100, water: 100, m, isPlayer, slots: Array(6).fill(null), sel: 0, atk: null, guard: false, guardT: 0, stun: 0, dodge: 0, bleed: 0, wet: 0, cold: false, kills: 0, dmg: 0, alive: true, perks: [], walk: 0, hurtT: 0, sinceHit: 99, ground: true, r: 0.42, h: 2, crouch: false, tired: 0, step: 0,
      ai: { t: this.rng(), mode: 'roam', target: null, goal: null, nerve: 0.3 + this.rng() * 0.65, strafe: this.rng() < 0.5 ? 1 : -1, seen: new Set(), heals: 2, wait: 0 } };
    this.actors.push(a); return a;
  }

  // Where the riser surfaces: a hexagonal plate with its hatch petals folded back onto the heather.
  addHatch(x, z, a) {
    const g = new THREE.Group(), copper = this.hatchA ||= new THREE.MeshStandardMaterial({ color: '#b8704a', metalness: 0.25, roughness: 0.35 }), pearl = this.hatchB ||= new THREE.MeshStandardMaterial({ color: '#cfcac2', roughness: 0.5, side: THREE.DoubleSide }), glow = this.hatchC ||= new THREE.MeshBasicMaterial({ color: '#7fe3d8' });
    const add = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.receiveShadow = true; g.add(o); return o; }; add(new THREE.CylinderGeometry(1.45, 1.55, 0.3, 6), copper, -0.12); add(new THREE.RingGeometry(1.2, 1.27, 6).rotateX(-Math.PI / 2), glow, 0.045);
    for (let i = 0; i < 6; i++) { const q = i / 6 * 6.283 + 0.5236, p = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.35, 3).scale(1, 1, 0.12), pearl); p.rotation.set(1.28, q, 0, 'YXZ'); p.position.set(Math.sin(q) * 1.95, 0.14, Math.cos(q) * 1.95); p.castShadow = true; g.add(p); }
    g.position.set(x, this.world.height(x, z), z); g.rotation.y = -a; this.root.add(g);
  }

  setupLaunch() {
    const p = this.player; p.x = 0; p.z = 4.6; p.y = 0; ['fruit', 'flask', 'oil', 'kindling', 'urchin'].forEach((id, i) => this.drop({ id, n: id === 'flask' ? 3 : 1 }, -5.6, -1.7 + i * 1.1, true, 0.7));
    const g = this.addActor('Attendant', '#e6ded2', 3.4, -3.2); g.guest = true; g.home = [3.4, -3.2]; g.yaw = Math.PI * 0.8;
  }

  setupHall() {
    const p = this.player; p.x = 0; p.z = 12; p.y = 0; p.slots.fill(null);
    [...WEAPONS, 'shot', 'urchin'].forEach((id, i) => this.drop({ id, n: id === 'shot' ? 40 : id === 'sling' ? 20 : id === 'urchin' ? 3 : 1 }, -20 + i * 2.2, -15.6, true, 0.7));
    ['fruit', 'flask', 'oil', 'kindling'].forEach((id, i) => this.drop({ id, n: id === 'flask' ? 3 : 1 }, -21.5, -11.5 + i * 2.4, true, 0.7));
    const straw = (x, z, slide = 0) => { const d = this.addActor('Training frame', '', x, z, false, buildStraw()); d.dummy = true; d.max = d.hp = 80; d.yaw = Math.PI; d.home = [x, z]; d.slide = slide; };
    straw(-17, -7); straw(-14, -8.5); straw(-11.5, -6.5); straw(-15.5, -4.5); straw(-19, -1, 1); straw(-14, 2, 2); straw(-18, 5, 3);
    [[4.6, 6.2], [-3.2, 6.2], [-3.4, -0.4], [12, 9], [14, 10], [18, 3], [11, -15], [-9, 14], [-11, 13.5]].forEach(([x, z], i) => { const g = this.addActor(NAMES[i], COATS[i], x, z); g.guest = true; g.home = [x, z]; g.yaw = i < 3 ? Math.atan2(x, z - 3) : this.rng() * 6.283; });
  }

  // Bell trial: put out 12 bells before time runs out.
  startTrial() {
    if (this.trial) return; this.trial = { t: 40, hits: 0, wait: 1.5, bells: [] }; this.on('banner', 'Ring 12 bells in 40 seconds');
  }
  runTrial(dt) {
    const T = this.trial; if (!T) return; T.t -= dt; T.wait -= dt;
    if (T.wait <= 0 && T.t > 0 && T.hits < 12 && T.bells.length < 3) { T.wait = 0.35; const a = this.rng() * 6.283, r = 1.5 + this.rng() * 3, b = this.addActor('bell', '', 15 + Math.cos(a) * r, -9 + Math.sin(a) * r, false, buildBell()); Object.assign(b, { bell: true, dummy: true, y: 0.5 + this.rng() * 1.3, hp: 1, max: 1, h: 1, r: 0.45 }); T.bells.push(b); }
    for (const b of [...T.bells]) if (!b.alive) { T.hits++; T.bells.splice(T.bells.indexOf(b), 1); this.root.remove(b.m.g); this.actors.splice(this.actors.indexOf(b), 1); this.on('sfx', { name: 'parry', at: b }); this.puff(b.x, b.y + 0.4, b.z, '#c08a3e', 10); }
    if (T.hits >= 12 || T.t <= 0) { T.bells.forEach(b => { this.root.remove(b.m.g); this.actors.splice(this.actors.indexOf(b), 1); }); this.trial = null; this.on('trial', { won: T.hits >= 12, hits: T.hits, time: 40 - T.t }); }
  }

  // Footprints linger for a while, so you can follow people.
  buildPrints() { const n = 1800, m = this.prints = new THREE.InstancedMesh(new THREE.CircleGeometry(0.085, 6).rotateX(-Math.PI / 2).scale(0.75, 1, 1.5), new THREE.MeshBasicMaterial({ color: '#0d0b09', transparent: true, opacity: 0.4, depthWrite: false }), n); m.count = 0; m.frustumCulled = false; this.printI = 0; this.root.add(m); this._o = new THREE.Object3D(); }
  print(a) {
    const s = a.step++ % 2 ? 0.14 : -0.14, x = a.x + Math.cos(a.yaw) * s, z = a.z - Math.sin(a.yaw) * s, W = this.world, o = this._o, h = W.height(x, z); if (h < W.tide + 0.1) return;
    o.position.set(x, h + 0.05, z); o.rotation.set(Math.atan2(W.height(x, z + 0.4) - h, 0.4) * -1, 0, Math.atan2(W.height(x + 0.4, z) - h, 0.4)); o.rotateY(a.yaw); o.updateMatrix(); const m = this.prints, i = this.printI++ % 1800; m.setMatrixAt(i, o.matrix); m.count = Math.min(1800, this.printI); m.instanceMatrix.needsUpdate = true;
  }
  buildFlames() { const n = 150, m = this.flames = new THREE.InstancedMesh(new THREE.ConeGeometry(0.7, 2.6, 5).translate(0, 1.2, 0), new THREE.MeshBasicMaterial({ color: '#fff' }), n), c = new THREE.Color(); this.flameAt = Array.from({ length: n }, () => [this.rng() * 2 - 1, this.rng(), this.rng() * 6]); for (let i = 0; i < n; i++) m.setColorAt(i, c.set(['#ff7a35', '#ffb347', '#d9421f'][i % 3])); m.visible = false; m.frustumCulled = false; this.root.add(m); this.blazeLight = new THREE.PointLight('#ff7a35', 0, 60, 1.2); this.root.add(this.blazeLight); }
  // How far a point is inside the burning side of the moor (negative is safe).
  heat(x, z) { const b = this.blaze; return b ? x * b.x + z * b.z - b.front : -999; }
  runBlaze(dt) {
    const b = this.blaze; if (!b) return; b.t += dt; b.front = Math.max(b.end, b.front - dt * 1.7); if (b.front === b.end && (b.hold -= dt) <= 0) { this.blaze = null; this.flames.visible = false; this.blazeLight.intensity = 0; this.on('banner', 'The moor fire has burned out'); return; }
    this.flames.visible = true; const o = this._o, p = this.focus || this.player, side = clamp(-p.x * b.z + p.z * b.x, -110, 110);
    this.flameAt.forEach(([u, v, w], i) => { const L = side + u * 75, D = b.front + v * v * 26, x = b.x * D - b.z * L, z = b.z * D + b.x * L, h = this.world.height(x, z), k = h < this.world.tide || Math.hypot(x, z) > 175 ? 0.001 : 0.7 + Math.sin(b.t * 9 + w) * 0.3 + (i % 5) * 0.12; o.position.set(x, h - 0.2, z); o.rotation.set(0, w + b.t, 0); o.scale.set(Math.min(1, k * 1.3), k, Math.min(1, k * 1.3)); o.updateMatrix(); this.flames.setMatrixAt(i, o.matrix); }); this.flames.instanceMatrix.needsUpdate = true;
    this.blazeLight.position.set(b.x * b.front - b.z * side, 8, b.z * b.front + b.x * side); this.blazeLight.intensity = 260 + Math.sin(b.t * 12) * 40;
  }

  placeCrates() {
    const put = (x, z, rich) => this.addCrate(x, z, rich);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + 0.2; put(Math.cos(a) * 9, Math.sin(a) * 9, true); }
    this.world.scatter(58, 0.7, 13, 1.4, (x, h, z) => put(x, z, false));
    for (let i = 0; i < 60; i++) { const a = this.rng() * 6.283, r = 25 + this.rng() * 110, x = Math.cos(a) * r, z = Math.sin(a) * r; if (this.world.height(x, z) > 1) this.drop({ id: this.rng() < 0.75 ? 'fruit' : 'kindling', n: 1 }, x, z); }
  }

  addCrate(x, z, rich, fromSky = false) {
    const g = new THREE.Group(), M = c => new THREE.MeshStandardMaterial({ color: c, flatShading: true });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.1, 8, 1), M(rich ? '#7d2f2a' : '#6b4c36')); barrel.position.y = 0.55; barrel.castShadow = true; g.add(barrel);
    for (const y of [0.22, 0.88]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.1, 8), M(rich ? '#c08a3e' : '#2f2620')); b.position.y = y; g.add(b); }
    const c = { x, z, y: this.world.height(x, z), rich, g, open: false, fall: 0 };
    if (fromSky) { c.fall = 38; const kite = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.6, 6, 1, true), new THREE.MeshStandardMaterial({ color: '#b5482c', flatShading: true, side: THREE.DoubleSide })); kite.position.y = 4.4; g.add(kite); c.kite = kite; const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 60, 6, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.35, depthWrite: false })); beam.position.y = 30; g.add(beam); c.beam = beam; }
    g.position.set(x, c.y + c.fall, z); this.root.add(g); this.crates.push(c); return c;
  }

  loot(rich) {
    const r = this.rng(), w = () => { const id = rich ? ['boathook', 'maul', 'sling', 'hook'][this.rng() * 3.4 | 0] : ['hook', 'hook', 'boathook', 'sling', 'maul'][this.rng() * 4.6 | 0]; return { id, n: id === 'sling' ? 12 : 1 }; };
    const c = () => { const id = ['fruit', 'fruit', 'flask', 'oil', 'kindling', 'urchin', 'shot'][this.rng() * 7 | 0]; return { id, n: id === 'flask' ? 3 : id === 'shot' ? 8 : 1 }; };
    return rich ? [w(), { id: 'oil', n: 2 }, c()] : r < 0.5 ? [w(), c()] : [c(), c()];
  }

  openCrate(c, who) {
    if (c.open || c.fall > 0) return; c.open = true; c.g.children[0].material.color.set('#2f2620'); c.g.scale.y = 0.45; if (c.beam) { c.beam.visible = c.kite.visible = false; }
    this.on('sfx', { name: 'open', at: c });
    const items = this.loot(c.rich);
    if (who.isPlayer) items.forEach((it, i) => { const a = who.yaw + 2.2 + i * 0.9; this.drop(it, c.x + Math.sin(a) * 1.3, c.z + Math.cos(a) * 1.3, false, c.y + 1); });
    else items.forEach(it => this.botTake(who, it));
  }

  botTake(a, it) {
    const k = ITEMS[it.id].kind, cur = a.slots[0];
    if (k === 'melee' || k === 'ranged') { if (RANK[it.id] > RANK[cur?.id || 'fists']) { if (cur) this.drop(cur, a.x, a.z); a.slots[0] = { ...it }; } }
    else if (it.id === 'oil') a.ai.heals += it.n; else if (it.id === 'shot' && cur?.id === 'sling') cur.n += it.n;
  }

  drop(it, x, z, keep = false, y) {
    const g = itemMesh(it.id), gy = this.world.height(x, z), ring = new THREE.Mesh(this.ringGeo ||= new THREE.RingGeometry(0.42, 0.52, 16).rotateX(-Math.PI / 2), this.ringMat ||= new THREE.MeshBasicMaterial({ color: '#d8c79c', transparent: true, opacity: 0.35 }));
    const w = new THREE.Group(); g.position.y = 0.45; if (['boathook', 'maul', 'hook', 'sling'].includes(it.id)) g.rotation.z = 0.5; ring.position.y = 0.08; w.add(g, ring); w.position.set(x, y ?? gy, z); this.root.add(w);
    this.pickups.push({ it: { ...it }, x, z, y: keep ? y : gy, w, g, keep });
  }

  // Returns true when at least part of the stack fitted.
  give(a, it) {
    const d = ITEMS[it.id];
    if (it.id === 'shot') { const s = a.slots.find(s => s?.id === 'sling'); if (s) { s.n += it.n; return true; } }
    if (it.id === 'sling') { const s = a.slots.find(s => s?.id === 'sling'); if (s) { s.n += it.n; return true; } }
    if (d.stack || it.id === 'shot') { const s = a.slots.find(s => s?.id === it.id && s.n < (d.stack || 99)); if (s) { s.n = Math.min(s.n + it.n, d.stack || 99); return true; } }
    const i = a.slots.indexOf(null); if (i < 0) return false;
    a.slots[i] = { ...it }; if (it.id === 'sling') { const k = a.slots.findIndex(s => s?.id === 'shot'); if (k >= 0) { a.slots[i].n += a.slots[k].n; a.slots[k] = null; } }
    return true;
  }

  // What the E key would do now.
  nearest() {
    const p = this.player; let best = null, bd = 2.7; if (!p.alive) return null;
    for (const c of this.crates) if (!c.open && c.fall <= 0) { const d = flat(c, p); if (d < bd) { bd = d; best = { kind: 'crate', o: c, label: 'Open barrel' }; } }
    for (const k of this.pickups) { const d = flat(k, p) - 0.3; if (d < bd && Math.abs(k.y - p.y) < 2.5) { bd = d; best = { kind: 'item', o: k, label: 'Take ' + ITEMS[k.it.id].name.toLowerCase() + (k.it.n > 1 && k.it.id !== 'flask' ? ` (${k.it.n})` : '') }; } }
    if (!best) for (const s of this.world.springs) if (flat(s, p) < 3.4 && s.y > this.world.tide - 0.2) best = { kind: 'spring', o: s, label: 'Drink and refill flasks' };
    if (!best) for (const s of this.world.spots) if (flat(s, p) < s.r && !(s.kind === 'trial' && this.trial)) best = { kind: s.kind, o: s, label: s.label };
    return best;
  }
  interact() {
    const t = this.nearest(), p = this.player; if (!t || this.count > 0) return;
    if (t.kind === 'crate') this.openCrate(t.o, p);
    else if (t.kind === 'ferry') this.on('board'); else if (t.kind === 'riser') this.on('rise'); else if (t.kind === 'trial') this.startTrial();
    else if (t.kind === 'spring') { p.water = 100; p.slots.forEach(s => { if (s?.id === 'flask') s.n = 3; }); this.on('sfx', { name: 'eat' }); this.on('toast', 'Flasks full'); }
    else if ((this.mode === 'launch' && p.slots.fill(null), this.give(p, t.o.it))) { if (this.mode === 'launch') this.on('toast', `You will carry the ${ITEMS[t.o.it.id].name.toLowerCase()}`); if (WEAPONS.includes(t.o.it.id) && !WEAPONS.includes(p.slots[p.sel]?.id)) p.sel = p.slots.findIndex(s => s?.id === t.o.it.id); this.on('sfx', { name: 'pick' }); if (!t.o.keep) this.removePickup(t.o); }
    else this.on('toast', 'Satchel full. Press G to drop something');
  }
  removePickup(k) { this.root.remove(k.w); this.pickups.splice(this.pickups.indexOf(k), 1); }
  dropHeld() { const p = this.player, s = p.slots[p.sel]; if (!s || !p.alive) return; p.slots[p.sel] = null; this.drop(s, p.x - Math.sin(p.yaw) * 1.4, p.z - Math.cos(p.yaw) * 1.4); }

  weapon(a) { const s = a.slots[a.sel], d = s && ITEMS[s.id]; return d && (d.kind === 'melee' || (d.kind === 'ranged' && s.n > 0)) ? d : ITEMS.fists; }

  // Attack, or use whatever is held.
  act(a, aim) {
    if (!a.alive || a.atk || a.stun > 0 || a.dodge > 0 || this.count > 0) return false;
    const s = a.slots[a.sel], d = s && ITEMS[s.id];
    if (d?.kind === 'use') return this.use(a, s);
    if (a.isPlayer && s?.id === 'sling' && s.n < 1) this.on('toast', 'No shot left, so you swing with your hands');
    const w = this.weapon(a); if (a.stam < w.stam * 0.6) { if (a.isPlayer) this.on('toast', 'Out of wind'); return false; }
    a.stam -= w.stam; a.atk = { t: 0, w, hit: false, aim }; a.guard = false; a.crouch = false; this.wake(a); if (w.kind !== 'ranged') this.on('sfx', { name: 'swing', at: a }); return true;
  }

  use(a, s) {
    const d = ITEMS[s.id], left = () => { if (--s.n <= 0) a.slots[a.slots.indexOf(s)] = null; };
    if (d.food) { a.food = Math.min(100, a.food + d.food); a.water = Math.min(100, a.water + d.water); left(); this.on('sfx', { name: 'eat' }); }
    else if (d.sips) { if (s.n < 1) { this.on('toast', 'Flask empty. Look for a spring'); return false; } a.water = Math.min(100, a.water + d.water); s.n--; this.on('sfx', { name: 'eat' }); }
    else if (d.heal) { a.hp = Math.min(a.max, a.hp + d.heal); a.bleed = 0; left(); this.on('sfx', { name: 'heal' }); this.puff(a.x, a.y + 2, a.z, '#ffc14d', 10); }
    else if (d.fire) { if (a.y < this.world.tide + 0.4) { this.on('toast', 'Too wet to burn here'); return false; } left(); this.addFire(a.x - Math.sin(a.yaw) * 1.6, a.z - Math.cos(a.yaw) * 1.6); this.on('sfx', { name: 'heal' }); }
    else if (d.trap) { left(); const x = a.x - Math.sin(a.yaw) * 1.6, z = a.z - Math.cos(a.yaw) * 1.6, g = itemMesh('urchin'); g.position.set(x, this.world.height(x, z) + 0.05, z); g.scale.setScalar(0.8); this.root.add(g); this.traps.push({ x, z, g, owner: a, arm: 1 }); this.on('sfx', { name: 'pick' }); }
    a.atk = { t: 0, w: { wind: 9, cd: 0.4, kind: 'use' }, hit: true }; return true;
  }
  addFire(x, z) { const g = itemMesh('kindling'), f = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 5), new THREE.MeshBasicMaterial({ color: '#ff9b3d' })); f.position.y = 0.6; g.add(f); const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false })); h.scale.setScalar(7); h.position.y = 0.8; g.add(h); const y = this.world.height(x, z); g.position.set(x, y, z); this.root.add(g); this.fires.push({ x, z, y, g, f, t: 45 }); }

  // Resting passes time quickly and heals, but you see nothing coming.
  rest() {
    const p = this.player; if (this.resting) return this.wake(p); if (!p.alive || this.count > 0 || this.practice) return;
    if (p.sinceHit < 5 || p.depth > 0.3 || this.heat(p.x, p.z) > -25 || this.actors.some(a => a !== p && a.alive && flat(a, p) < 14)) return this.on('toast', 'Not safe to rest here'); this.resting = true; p.crouch = true;
  }
  wake(a) { if (a.isPlayer && this.resting) { this.resting = false; this.on('toast', 'You wake up'); } }
  crouch() { const p = this.player; if (p.alive) p.crouch = !p.crouch; }
  hidden(a) { return a.crouch && this.world.cover(a.x, a.z) > 0; }
  // How far away something seems: crouching and thickets help, a lit lantern at night gives you away.
  seems(b, d) { const night = this.hour < 6 || this.hour > 20; return d * (b.crouch ? (this.hidden(b) ? 3.2 : 1.45) : 1) * (b.isPlayer && night ? (this.lit ? 0.7 : 1.5) : 1); }

  dodge(a, dx, dz) {
    const c = a.perks.includes('light') ? 15 : 22; if (a.dodge > 0 || a.stam < c || a.stun > 0 || !a.alive || this.count > 0) return;
    if (!dx && !dz) { dx = Math.sin(a.yaw); dz = Math.cos(a.yaw); } const l = Math.hypot(dx, dz); a.stam -= c; a.dodge = 0.34; a.kx = dx / l * 15; a.kz = dz / l * 15; a.atk = null; this.on('sfx', { name: 'swing', at: a });
  }

  resolve(a, w) {
    if (w.kind === 'ranged') { const s = a.slots[a.sel]; if (!s || s.n < 1) return; s.n--; this.shoot(a, w); return; }
    const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw);
    for (const b of this.actors) {
      if (b === a || !b.alive || Math.abs(b.y - a.y) > 2.4) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d < w.reach + b.r && (dx * fx + dz * fz) / (d || 1) > w.arc) this.hurt(b, w.dmg * (a.perks.includes('heavy') ? 1.15 : 1) * (a.isPlayer ? 1 : b.isPlayer ? (a.beast ? 1 : 0.8) : a.beast ? 0.45 : lerp(0.22, 0.5, clamp(this.time / 600, 0, 1))), a, w);
    }
  }
  shoot(a, w) {
    const o = new THREE.Vector3(a.x - Math.sin(a.yaw) * 0.8, a.y + 1.4, a.z - Math.cos(a.yaw) * 0.8), aim = a.atk.aim;
    const t = typeof aim === 'function' ? aim() : aim || new THREE.Vector3(a.x - Math.sin(a.yaw) * 20, a.y + 1, a.z - Math.cos(a.yaw) * 20), dist = o.distanceTo(t), v = t.clone().sub(o).normalize().multiplyScalar(46); v.y += Math.min(dist, 60) / 46 * 4;
    const m = new THREE.Mesh(this.bitGeo, new THREE.MeshBasicMaterial({ color: '#ff7a59' })); m.scale.setScalar(2); m.position.copy(o); this.root.add(m); this.shots.push({ m, v, a, w, t: 2.2 }); this.on('sfx', { name: 'shoot', at: a });
  }

  hurt(b, dmg, from, w = {}) {
    if (!b.alive || b.guest || this.count > 0 || (b.dodge > 0.08 && from)) return; if (from) this.wake(b);
    if (from && b.guard) {
      const dx = from.x - b.x, dz = from.z - b.z, d = Math.hypot(dx, dz) || 1;
      if ((dx * -Math.sin(b.yaw) + dz * -Math.cos(b.yaw)) / d > 0.2) {
        if (b.guardT < 0.22 && w.kind !== 'ranged') { from.stun = 1.1; from.atk = null; this.on('sfx', { name: 'parry', at: b }); this.puff(b.x, b.y + 1.3, b.z, '#fff1dc', 14); if (b.isPlayer) this.on('toast', 'Parried'); return; }
        dmg *= 0.3; b.stam -= dmg * 2.4; if (b.stam < 0) { b.stam = 0; b.stun = 0.8; b.guard = false; } this.on('sfx', { name: 'block', at: b });
      }
    }
    b.hp -= dmg; b.hurtT = 0.22; b.sinceHit = 0; if (from) { from.dmg = (from.dmg || 0) + dmg; b.lastBy = from; b.lastT = this.time; }
    if (from) { const d = flat(b, from) || 1, k = (w.knock || 0) * (b.beast ? 0.5 : 1); b.kx += (b.x - from.x) / d * k; b.kz += (b.z - from.z) / d * k; if (w.bleed && this.rng() < w.bleed) b.bleed = 6; if (w.knock > 10) { b.atk = null; b.stun = Math.max(b.stun, 0.35); } this.puff(b.x, b.y + 1.2, b.z, b.beast ? '#9ff0c8' : '#ffb43f', 7); this.on('sfx', { name: 'hit', at: b }); }
    if (from && !b.isPlayer && !b.dummy && !b.beast && b.ai.target !== from && this.rng() < 0.7) { b.ai.target = from; b.ai.mode = 'fight'; }
    if (from?.isPlayer) this.on('hitmark', { dmg, kill: b.hp <= 0 }); if (b.isPlayer) this.on('hurt', { dmg, from });
    if (b.hp <= 0) this.fall(b, from || (this.time - (b.lastT ?? -99) < 8 ? b.lastBy : null), w);
  }

  fall(b, by, w) {
    b.alive = false; b.hp = 0; b.fallT = 0; if (by && by !== b) by.kills++;
    if (b.dummy) { b.respawn = 3; return; }
    if (b.beast) return;
    this.on('sfx', { name: 'out' }); b.place = this.alive().length + 1; b.killer = by; b.cause = by ? by.name : w?.cause || 'the moor';
    if (b.isPlayer) b.slots.forEach((s, i) => { if (s) this.drop(s, b.x + Math.cos(i) * 1.2, b.z + Math.sin(i) * 1.2); });
    else { if (b.slots[0]) this.drop(b.slots[0], b.x + 0.8, b.z); if (this.rng() < 0.7) this.drop({ id: 'oil', n: 1 }, b.x - 0.8, b.z); if (this.rng() < 0.5) this.drop({ id: 'fruit', n: 1 }, b.x, b.z + 0.8); }
    const g = new THREE.Group(), l = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.5, 1.3, 6), new THREE.MeshBasicMaterial({ color: b.color, fog: false })), h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); h.scale.setScalar(6); g.add(l, h); g.position.set(b.x, b.y + 2, b.z); this.root.add(g); this.risers.push({ g, top: 60 + this.rng() * 25, x: b.x, z: b.z });
    this.on('out', { who: b, by, cause: b.cause, left: this.alive().length }); this.checkEnd();
  }
  alive() { return this.actors.filter(a => a.alive && !a.beast && !a.dummy && !a.guest); }
  checkEnd() {
    if (this.over || this.practice) return; const L = this.alive();
    if (L.length <= 1) { this.over = true; this.winner = L[0] || null; if (L[0]) L[0].place = 1; this.world.lampMat.emissiveIntensity = 3; this.on('end', { winner: this.winner }); }
  }

  puff(x, y, z, c, n) { if (this.headless) return; const m = this.bitMats[c] ||= new THREE.MeshBasicMaterial({ color: c }); for (let i = 0; i < n && this.bits.length < 120; i++) { const b = new THREE.Mesh(this.bitGeo, m); b.position.set(x, y, z); this.root.add(b); this.bits.push({ b, t: 0.5 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 7, vy: Math.random() * 5, vz: (Math.random() - 0.5) * 7 }); } }

  fire(kind) {
    if (kind === 'storm') { this.stormOn = true; this.on('banner', 'Thunder over the moor. Lightning seeks open ground'); }
    if (kind === 'calm') { this.stormOn = false; this.on('banner', 'The storm has passed'); }
    if (kind === 'fog') { this.fog = true; this.on('banner', 'Marsh fog is rolling in'); }
    if (kind === 'clear') { this.fog = false; this.on('banner', 'The fog is lifting'); }
    if (kind === 'blaze') { const a = this.rng() * 6.283; this.blaze = { x: Math.cos(a), z: Math.sin(a), front: 165, end: this.time > 600 ? 18 : 45, hold: 25, t: 0 }; this.on('banner', `The moor is burning from the ${this.compass(a)}. Move`); }
    if (kind === 'drop') { for (let i = 0; i < 40; i++) { const a = this.rng() * 6.283, r = 24 + this.rng() * 60, x = Math.cos(a) * r, z = Math.sin(a) * r; if (this.world.height(x, z) > 1) { this.drops = [this.addCrate(x, z, true, true)]; this.on('banner', 'A kite barrel is coming down. Marked on your compass'); break; } } }
    if (kind === 'beasts') {
      this.on('banner', 'Thornbacks are hunting on the moor'); const L = this.alive();
      for (let i = 0; i < Math.min(this.time > 650 ? 5 : 3, L.length); i++) { const t = L[this.rng() * L.length | 0], a = Math.atan2(t.z, t.x) + (this.rng() - 0.5); const x = t.x + Math.cos(a) * 42, z = t.z + Math.sin(a) * 42, k = Math.min(1, 140 / Math.hypot(x, z)); this.addBeast(x * k, z * k); }
    }
  }
  compass(a) { return ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][Math.round(a / 0.7854) % 8]; }
  addBeast(x, z) { const m = buildBeast(); this.root.add(m.g); this.actors.push({ name: 'a thornback', beast: true, x, z, y: this.world.height(x, z), vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, yaw: 0, hp: 55, max: 55, stam: 100, m, atk: null, stun: 0, dodge: 0, bleed: 0, alive: true, perks: [], slots: [null], sel: 0, walk: 0, hurtT: 0, sinceHit: 9, r: 0.8, h: 1.8, kills: 0, ground: true, ai: { t: 0, target: null } }); }

  // input: {x, z, sprint, guard, jump} in world space, for the player
  step(dt, input = {}) {
    if (this.count > 0) { const c = Math.ceil(this.count); this.count -= dt; if (Math.ceil(this.count) !== c) this.on('count', Math.max(0, Math.ceil(this.count))); if (this.count > 0) { this.actors.forEach(a => this.pose(a, dt, 0)); return; } }
    this.time += dt; if (!this.practice) this.hour = (9 + this.time / DAY * 24) % 24;
    while (this.events.length && this.time >= this.events[0][0]) { const e = this.events.shift(); if (!this.over) this.fire(e[1]); }
    this.storm = clamp(this.storm + (this.stormOn ? dt : -dt) / 6, 0, 1); this.flash = Math.max(0, this.flash - dt * 3); this.world.mist = clamp(this.world.mist + (this.fog ? dt : -dt) / 9, 0, 1); if (this.storm > 0.8 && this.rng() < dt * 0.13) this.strike(); this.runBlaze(dt); this.runTrial(dt);
    for (const a of [...this.actors]) {
      if (!a.alive) { this.lie(a, dt); continue; }
      let mv = { x: 0, z: 0 };
      if (a.isPlayer) mv = input; else if (a.beast) mv = this.thinkBeast(a, dt); else if (a.guest) mv = this.idle(a, dt); else if (!a.dummy) mv = this.think(a, dt);
      if (a.slide) { a.x = a.home[0] + Math.sin(this.time * (0.5 + a.slide * 0.25)) * 3; } if (a.bell || a.dummy) { a.hurtT = Math.max(0, a.hurtT - dt); this.pose(a, dt, 0); continue; }
      this.body(a, dt, mv); if (a.alive) this.needs(a, dt, mv);
    }
    this.actors = this.actors.filter(a => a.alive || !a.beast || a.fallT < 4 || (this.root.remove(a.m.g), false));
    this.things(dt);
  }

  idle(a, dt) { const I = a.ai; I.t -= dt; if (I.t <= 0) { I.t = 3 + this.rng() * 7; I.goal = this.rng() < 0.4 ? { x: a.home[0] + this.rng() * 3 - 1.5, z: a.home[1] + this.rng() * 3 - 1.5 } : null; I.look = flat(a, this.player) < 5; } if (I.goal && flat(I.goal, a) > 0.5) return { x: (I.goal.x - a.x) * 0.3, z: (I.goal.z - a.z) * 0.3 }; return I.look ? { face: Math.atan2(a.x - this.player.x, a.z - this.player.z) } : {}; }
  // Lightning lands near someone standing in the open.
  strike() {
    this.flash = 1; this.on('sfx', { name: 'thunder' }); const L = this.alive().filter(a => !this.world.cover(a.x, a.z)); if (!L.length || this.rng() < 0.45) return; const t = L[this.rng() * L.length | 0], x = t.x + (this.rng() - 0.5) * 9, z = t.z + (this.rng() - 0.5) * 9, y = this.world.height(x, z);
    const v = []; let px = x, pz = z; for (let i = 0; i < 9; i++) { const nx = x + (this.rng() - 0.5) * i * 1.4, nz = z + (this.rng() - 0.5) * i * 1.4; v.push(px, y + i * 7, pz, nx, y + i * 7 + 7, nz, px + 0.12, y + i * 7, pz, nx + 0.12, y + i * 7 + 7, nz); px = nx; pz = nz; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#eaf6ff', fog: false })); this.root.add(l); this.bolt = { l, t: 0.25 }; this.puff(x, y + 0.5, z, '#eaf6ff', 16);
    for (const b of this.actors) if (b.alive && Math.hypot(b.x - x, b.z - z) < 2.6) this.hurt(b, 30, null, { cause: 'lightning' });
  }

  body(a, dt, mv) {
    const W = this.world, depth = W.tide - a.y, wade = clamp(depth / 1.4, 0, 1); a.depth = depth;
    a.stun = Math.max(0, a.stun - dt); a.dodge = Math.max(0, a.dodge - dt); a.hurtT = Math.max(0, a.hurtT - dt); a.sinceHit += dt;
    a.guard = !!mv.guard && !a.atk && a.stun <= 0 && a.stam > 0; a.guardT = a.guard ? a.guardT + dt : 0;
    if (mv.sprint && a.crouch && Math.hypot(mv.x || 0, mv.z || 0) > 0.1) a.crouch = false; let sp = a.beast ? 6.3 : 4.4, l = Math.hypot(mv.x || 0, mv.z || 0); const run = mv.sprint && l > 0.1 && a.stam > 1 && !a.guard; if (run) { sp = a.isPlayer ? 7.4 : 7; a.stam -= dt * (a.perks.includes('light') ? 9 : 13.5); }
    else if (!a.guard) a.stam = Math.min(100 - Math.max(0, a.tired - 50), a.stam + dt * (a.atk ? 6 : 19) * (a.isPlayer && (a.food <= 0 || a.water <= 0) ? 0.5 : 1));
    sp *= (a.guard ? 0.5 : 1) * (a.crouch ? 0.5 : 1) * (a.atk ? 0.6 : 1) * (a.beast ? 1 : 1 - wade * 0.5) * (a.stun > 0 ? 0 : 1) * (a.dodge > 0 ? 0.2 : 1);
    const k = Math.min(1, dt * 11), nx = l > 1 ? mv.x / l : mv.x || 0, nz = l > 1 ? mv.z / l : mv.z || 0; a.vx += (nx * sp - a.vx) * k; a.vz += (nz * sp - a.vz) * k;
    const f = Math.exp(-dt * (a.dodge > 0 ? 2 : 8)); a.x += (a.vx + a.kx) * dt; a.z += (a.vz + a.kz) * dt; a.kx *= f; a.kz *= f;
    for (const o of W.obstacles) { const dx = a.x - o.x, dz = a.z - o.z, R = o.r + a.r; if (dx > R || dx < -R || dz > R || dz < -R) continue; const d = Math.hypot(dx, dz); if (d < R && a.y < W.height(o.x, o.z) + o.h) { const q = (R - d) / (d || 1); a.x += dx * q; a.z += dz * q; a.bump = 0.4; } }
    for (const b of this.actors) if (b !== a && b.alive) { const dx = a.x - b.x, dz = a.z - b.z, R = a.r + b.r, d = Math.hypot(dx, dz); if (d < R && d > 0.001) { const q = (R - d) / d * 0.5; a.x += dx * q; a.z += dz * q; } }
    if (W.bounds) [a.x, a.z] = W.bounds(a.x, a.z);
    const lim = 185, rr = Math.hypot(a.x, a.z); if (rr > lim) { a.x *= lim / rr; a.z *= lim / rr; }
    const gy = Math.max(W.height(a.x, a.z), a.beast ? -99 : W.tide - 1.35);          // castaways float with the lantern above water
    if (mv.jump && a.ground && a.stam > 8 && a.stun <= 0) { a.vy = 7.6; a.ground = false; a.stam -= 8; }
    a.vy -= 21 * dt; a.y += a.vy * dt; if (a.y <= gy || (a.ground && a.y - gy < 0.45)) { a.y = gy; a.vy = 0; a.ground = true; } else a.ground = false;
    if (a.atk) { a.atk.t += dt; if (!a.atk.hit && a.atk.t >= a.atk.w.wind) { a.atk.hit = true; this.resolve(a, a.atk.w); } if (a.atk && a.atk.t >= a.atk.w.cd) a.atk = null; }
    if (mv.face !== undefined) a.yaw = turn(a.yaw, mv.face, dt * 14); else if (l > 0.1) a.yaw = turn(a.yaw, Math.atan2(-nx, -nz), dt * 11);
    const v = Math.hypot(a.vx, a.vz); if (!a.isPlayer && !W.bounds && v > 0.5) { a.stride = (a.stride || 0) + v * dt; if (a.stride > 0.95) { a.stride = 0; if (flat(a, this.player) < 90) this.print(a); } }
    this.pose(a, dt, v);
  }

  needs(a, dt) {
    const legs = a.perks.includes('sealegs');
    if (a.bleed > 0) { a.bleed -= dt; this.hurt(a, dt * 1.6, null, { cause: 'blood loss' }); if (!a.alive) return; }
    if (a.beast || a.dummy) return;
    if (a.depth > 1.1 && !this.practice) { this.hurt(a, dt * 5 * (legs ? 0.4 : 1), null, { cause: 'the black water' }); if (!a.alive) return; }
    if (this.heat(a.x, a.z) > 0 && a.depth < 0.3) { this.hurt(a, dt * 8, null, { cause: 'the moor fire' }); if (!a.alive) return; }
    if (!a.isPlayer) return;
    if (this.practice) { a.hp = Math.min(a.max, a.hp + dt * 4); return; }
    const night = this.hour < 6 || this.hour > 20.5; a.food = Math.max(0, a.food - dt * 0.2); a.water = Math.max(0, a.water - dt * 0.29);
    const R = this.resting; a.tired = clamp(a.tired + (R ? -dt * 1.6 : dt * 0.2), 0, 100); if (R) { a.hp = Math.min(a.max, a.hp + dt * 0.9); if (this.actors.some(b => b !== a && b.alive && flat(a, b) < 9) || this.heat(a.x, a.z) > -18) this.wake(a); else if (a.tired <= 0 && a.hp >= a.max) this.wake(a); }
    a.wet = clamp(a.wet + (a.depth > 0.5 ? dt * 0.5 : this.storm > 0.5 ? dt * 0.05 : -dt * 0.03), 0, 1);
    a.warm = this.fires.some(f => flat(f, a) < 5); if (a.warm) { a.wet = Math.max(0, a.wet - dt * 0.2); a.hp = Math.min(a.max, a.hp + dt * 2.5); }
    a.cold = !legs && !a.warm && a.wet > 0.4 && (night || this.storm > 0.5);
    if (a.food <= 0) this.hurt(a, dt * 1.1, null, { cause: 'hunger' }); if (a.alive && a.water <= 0) this.hurt(a, dt * 1.5, null, { cause: 'thirst' }); if (a.alive && a.cold) this.hurt(a, dt * 0.7, null, { cause: 'the cold' });
    if (a.alive && a.sinceHit > 8 && a.food > 35 && a.water > 35) a.hp = Math.min(a.max, a.hp + dt * 1.2);
  }

  // Bots: get off low ground, heal, gear up, then fight.
  think(a, dt) {
    const I = a.ai, W = this.world; I.t -= dt; I.wait -= dt; a.bump = Math.max(0, (a.bump || 0) - dt);
    const armed = !!a.slots[0], dark = this.hour < 6 || this.hour > 20, hot = this.heat(a.x, a.z) > -16;
    if (I.t <= 0) {
      I.t = 0.25 + this.rng() * 0.25; if (I.target && (!I.target.alive || flat(I.target, a) > 34)) I.target = null;
      const late = this.time > 560; let bd = (dark || this.storm > 0.5 || this.fog ? 10 : 16) + clamp((this.time - 240) / 11, 0, 34), near = null, nd = 1e9; const lone = this.alive().length <= 3;
      for (const b of this.actors) if (b !== a && b.alive) { const d = this.seems(b, flat(a, b)) * (b === I.target ? 0.7 : 1); if (d < (lone && late ? 120 : bd) && d < nd) { near = b; nd = d; } }
      const early = this.time < 40 && near && flat(a, near) > 5;
      if (a.hp < 38 && I.heals > 0 && a.sinceHit > 2.5) { I.heals--; a.hp = Math.min(a.max, a.hp + 45); this.puff(a.x, a.y + 2, a.z, '#ffc14d', 8); }
      if (near && a.hp < 45 && near.hp > a.hp && I.nerve < 0.85 && !late) { I.mode = 'flee'; I.target = near; }
      else if (near && !early && (armed || flat(a, near) < 6 || late) && (I.nerve > 0.85 - this.time / 900 || flat(a, near) < 5 || late || near.beast)) { I.mode = 'fight'; I.target = near; I.camp = 0; }
      else {
        I.mode = 'roam'; I.target = null; let best = null, sc = 1e9;
        for (const c of this.crates) if (!c.open && c.fall < 3 && this.heat(c.x, c.z) < -20) { const s = flat(c, a) * (c.rich ? 0.6 : 1); if (s < sc) { sc = s; best = c; } }
        if (best && sc < (armed ? 30 : 80)) { I.goal = best; if (flat(best, a) < 1.9) { this.openCrate(best, a); I.goal = null; } }
        else if (!I.goal || I.goal.g || flat(I.goal, a) < 3 || this.heat(I.goal.x, I.goal.z) > -22) {
          // Between walks, wait a while; at night, sometimes light a fire.
          if (I.goal && !I.goal.g && !late && this.rng() < 0.6) { I.camp = 5 + this.rng() * 14; if (dark && this.rng() < 0.5 && a.y > 0.6) this.addFire(a.x - Math.sin(a.yaw) * 1.5, a.z - Math.cos(a.yaw) * 1.5); }
          const q = this.rng() * 6.283, r = lerp(115, 20, clamp((this.time - 200) / 420, 0, 1)) * Math.sqrt(this.rng()) + 8; I.goal = { x: Math.cos(q) * r, z: Math.sin(q) * r };
        }
      }
    }
    if (I.camp > 0) { I.camp -= dt; a.crouch = true; a.hp = Math.min(a.max, a.hp + dt * 0.5); if (!hot && a.depth < 0.5) return {}; I.camp = 0; } a.crouch = false;
    let x = 0, z = 0, face, guard = false, sprint = false;
    if (hot) { x = -this.blaze.x * 30 - a.x * 0.1; z = -this.blaze.z * 30 - a.z * 0.1; sprint = a.stam > 12; }
    else if (a.depth > 0.4 && I.mode !== 'fight') { x = -a.x; z = -a.z; }
    else if (I.mode === 'flee' && I.target) { x = a.x - I.target.x - a.x * 0.25; z = a.z - I.target.z - a.z * 0.25; sprint = true; }
    else if (I.mode === 'fight' && I.target?.alive) {
      const b = I.target, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, w = this.weapon(a), want = w.kind === 'ranged' ? 13 : w.reach * 0.8 + b.r * 0.6; face = Math.atan2(-dx, -dz);
      const s = I.strafe * (d < want + 3 ? 0.6 : 0.1); if (this.rng() < dt * 0.5) I.strafe *= -1; const go = d > want ? 1 : d < want * 0.6 ? -0.7 : 0; x = dx / d * go - dz / d * s; z = dz / d * go + dx / d * s; sprint = d > 8 && a.stam > 45;
      if (b.atk && !b.atk.hit && d < 4.5 && I.wait > 0) guard = I.nerve * 0.9 > (a.guardRoll ??= this.rng()); else a.guardRoll = undefined;
      if (I.wait <= 0 && a.stam > 25 && (w.kind === 'ranged' ? d < 30 : d < w.reach + b.r * 0.7)) { const err = 0.05 * d; if (this.act(a, new THREE.Vector3(b.x + b.vx * d / 46 + (this.rng() - 0.5) * err, b.y + 1.1, b.z + b.vz * d / 46 + (this.rng() - 0.5) * err))) I.wait = w.cd + 0.25 + this.rng() * (b.isPlayer ? 1.0 : 0.7); }
    } else if (I.goal) { x = I.goal.x - a.x; z = I.goal.z - a.z; sprint = this.time < 25 && a.stam > 30; if (a.y < 0.5 && W.height(a.x + x / 20, a.z + z / 20) < -0.3) I.goal = null; }
    const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
    if (a.bump > 0 && l > 0.1) { const s = I.strafe * 0.9; [x, z] = [x - z * s, z + x * s]; }
    return { x, z, face, guard, sprint };
  }

  thinkBeast(a, dt) {
    const I = a.ai; I.t -= dt; I.wait = (I.wait || 0) - dt; if (I.t <= 0) { I.t = 0.5; I.target = null; let bd = 55; for (const b of this.actors) if (b.alive && !b.beast) { const d = this.seems(b, flat(a, b)); if (d < bd) { bd = d; I.target = b; } } }
    const b = I.target; if (!b?.alive) return { x: -a.x / 200, z: -a.z / 200 }; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
    if (d < 2.5 && I.wait <= 0 && a.stun <= 0) { a.atk = { t: 0, hit: false, w: { kind: 'melee', dmg: 13, reach: 2.4, arc: 0.3, wind: 0.42, cd: 0.8, knock: 5, bleed: 0.2 } }; I.wait = 1.5; }
    return { x: d > 1.9 ? dx / d : 0, z: d > 1.9 ? dz / d : 0, face: Math.atan2(-dx, -dz) };
  }

  things(dt) {
    for (const s of [...this.shots]) {
      s.t -= dt; s.v.y -= 8 * dt; const p = s.m.position; let done = s.t <= 0;
      for (let i = 0; i < 2 && !done; i++) {
        p.addScaledVector(s.v, dt / 2); if (p.y < this.world.height(p.x, p.z) || p.y < this.world.tide) done = true;
        for (const b of this.actors) if (!done && b.alive && b !== s.a && Math.hypot(b.x - p.x, b.z - p.z) < b.r + 0.3 && p.y > b.y && p.y < b.y + b.h) { const head = !b.beast && p.y > b.y + 1.5; this.hurt(b, s.w.dmg * (head ? 1.35 : 1) * (s.a.isPlayer ? 1 : b.isPlayer ? 0.6 : 0.25), s.a, s.w); done = true; }
        for (const o of this.world.obstacles) if (!done && Math.abs(o.x - p.x) < 5 && Math.hypot(o.x - p.x, o.z - p.z) < o.r && p.y < this.world.height(o.x, o.z) + o.h) done = true;
      }
      if (done) { this.puff(p.x, p.y, p.z, '#ff7a59', 5); this.root.remove(s.m); s.m.material.dispose(); this.shots.splice(this.shots.indexOf(s), 1); }
    }
    for (const c of this.crates) if (c.fall > 0) { c.fall = Math.max(0, c.fall - dt * 3.4); c.g.position.y = c.y + c.fall; c.g.rotation.y += dt * 0.4; if (!c.fall) c.kite.visible = false; }
    for (const k of this.pickups) { k.g.rotation.y += dt * 1.4; k.w.position.y += (Math.max(k.y, k.keep ? -9 : this.world.tide - 0.1) - k.w.position.y) * Math.min(1, dt * 7); }
    for (const f of [...this.fires]) { f.t -= dt; f.f.scale.set(1, 0.8 + Math.sin(this.time * 13) * 0.2, 1); if (f.t <= 0 || f.y < this.world.tide) { this.root.remove(f.g); this.fires.splice(this.fires.indexOf(f), 1); } }
    for (const t of [...this.traps]) { t.arm -= dt; if (t.arm > 0) continue; const b = this.actors.find(b => b.alive && b !== t.owner && !b.dummy && flat(b, t) < 1.1); if (b) { this.hurt(b, 28, t.owner, { bleed: 1, knock: 1, kind: 'ranged' }); b.stun = 1.4; this.root.remove(t.g); this.traps.splice(this.traps.indexOf(t), 1); } }
    for (const b of [...this.bits]) { b.t -= dt; b.vy -= 14 * dt; b.b.position.x += b.vx * dt; b.b.position.y += b.vy * dt; b.b.position.z += b.vz * dt; b.b.scale.setScalar(Math.max(0.01, b.t * 1.6)); if (b.t <= 0) { this.root.remove(b.b); this.bits.splice(this.bits.indexOf(b), 1); } }
    if (this.bolt && (this.bolt.t -= dt) <= 0) { this.root.remove(this.bolt.l); this.bolt.l.geometry.dispose(); this.bolt = null; }
    for (const r of this.risers) { if (r.g.position.y < r.top) r.g.position.y += dt * 5; r.g.position.x = r.x + Math.sin(this.time * 0.3 + r.z) * 2; r.g.rotation.y += dt * 0.3; }
  }

  lie(a, dt) {
    a.fallT = (a.fallT || 0) + dt; const t = Math.min(1, a.fallT * 2.4); a.m.g.rotation.x = -t * 1.5; a.m.g.position.y = Math.max(this.world.height(a.x, a.z), a.beast ? -99 : this.world.tide - 1) + t * 0.25;
    if (a.m.flame) { a.m.flame.visible = a.m.halo.visible = false; a.m.glass.material.emissiveIntensity = 0; }
    if (a.dummy && (a.respawn -= dt) <= 0) { a.alive = true; a.hp = a.max; a.fallT = 0; a.m.g.rotation.x = 0; if (a.m.flame) a.m.flame.visible = a.m.halo.visible = true; }
  }

  pose(a, dt, speed) {
    const m = a.m, g = m.g; g.position.set(a.x, a.y, a.z); g.rotation.y = a.yaw; a.walk += speed * dt * 1.7; const s = Math.sin(a.walk), amp = Math.min(1, speed / 5), q = a.atk && a.atk.w.kind !== 'use' ? a.atk : null;
    if (m.simple) { g.rotation.z = a.bell ? Math.sin(this.time * 3 + a.x) * 0.08 : Math.sin(a.hurtT * 40) * a.hurtT * 1.2; g.rotation.x = 0; return; }
    if (a.beast) { m.legs.forEach((l, i) => l.rotation.x = Math.sin(a.walk * 1.3 + (i === 0 || i === 3 ? 0 : 3.14)) * 0.7 * amp); const c = q ? (q.t < q.w.wind ? -q.t / q.w.wind : Math.max(0, 1 - (q.t - q.w.wind) * 3)) : 0; g.translateZ(-Math.max(0, c) * 0.7); g.rotation.x = c * -0.16; g.scale.setScalar(a.hurtT > 0 ? 1.08 : 1); return; }
    const run = clamp((speed - 4.6) / 2.5, 0, 1); a.low = lerp(a.low || 0, a.crouch ? 1 : 0, Math.min(1, dt * 10)); const C = a.low, swing = 0.62 + run * 0.35;
    m.legs[0].rotation.x = s * swing * amp + C * 1.0; m.legs[1].rotation.x = -s * swing * amp + C * 1.0; m.shins[0].rotation.x = -Math.max(0, -Math.cos(a.walk)) * (0.7 + run * 0.7) * amp - C * 1.7; m.shins[1].rotation.x = -Math.max(0, Math.cos(a.walk)) * (0.7 + run * 0.7) * amp - C * 1.7;
    m.legs[0].position.y = m.legs[1].position.y = 0.88 - C * 0.36; m.body.position.y = Math.abs(Math.cos(a.walk)) * 0.05 * amp - C * 0.36; m.body.rotation.x = -amp * (0.05 + run * 0.14) - (a.dodge > 0 ? 0.45 : 0) + (a.stun > 0 ? 0.25 : 0) - C * 0.25; m.body.rotation.y = s * 0.09 * amp; m.head.rotation.x = -m.body.rotation.x * 0.7; m.head.rotation.z = a.stun > 0 ? Math.sin(this.time * 14) * 0.2 : 0;
    const f = clamp(a.hp / a.max, 0, 1), on = !a.isPlayer || this.lit ? 1 : 0, fl = (0.5 + f * 0.7) * (1 + Math.sin(this.time * 11 + a.walk) * 0.1); m.flame.scale.set(fl, fl * 1.4, fl); m.flame.visible = m.halo.visible = !!on; m.halo.scale.setScalar((0.35 + f * 0.8) * (this.hour < 6 || this.hour > 19.5 ? 1.5 : 0.8)); m.glass.material.emissiveIntensity = on * (a.hurtT > 0 ? 3 : 0.2 + f * 0.9); m.lan.rotation.x = s * 0.25 * amp;
    const held = a.slots[a.sel]?.id || null; if (a.heldId !== held) { a.heldId = held; if (a.held) m.R.remove(a.held); a.held = held ? itemMesh(held) : null; if (a.held) { a.held.scale.setScalar(0.85); m.R.add(a.held); } }
    // Weapon hand: rest, wind up, strike.
    let rx = -0.6, hx = 0.4, hy = 0.78, hz = -0.14, rz = 0;
    if (q) { const w = q.w, up = clamp(q.t / w.wind, 0, 1), dn = clamp((q.t - w.wind) / 0.12, 0, 1), back = clamp((q.t - w.wind - 0.15) / (w.cd - w.wind - 0.15 || 1), 0, 1), thrust = w === ITEMS.boathook || w === ITEMS.fists, k = dn * (1 - back); m.body.rotation.y = lerp(up * 0.5 * (1 - dn), -0.45, k);
      if (thrust) { rx = -1.5; hz = lerp(lerp(-0.2, 0.25, up), -0.78, dn); hz = lerp(hz, -0.2, back); hx = lerp(0.44, 0.15, k); hy = lerp(0.92, 1.3, Math.max(up * (1 - back), k)); }
      else if (w.kind === 'ranged') { rx = -0.5; hz = -0.65; hy = 1.4; hx = 0.18; }
      else { rx = lerp(lerp(-0.6, 0.8, up), -2.0, dn); rx = lerp(rx, -0.6, back); hy = lerp(lerp(0.92, 1.85, up), 0.95, dn); hz = lerp(lerp(-0.2, 0.1, up), -0.7, dn); hz = lerp(hz, -0.2, back); hx = lerp(0.44, 0.05, k); } }
    else if (a.guard) { rx = -0.3; hx = 0.18; hy = 1.25; hz = -0.5; rz = 0.9; } else if (a.atk) { hy = 1.5; hx = 0.08; hz = -0.35; } else hz += s * 0.28 * amp;
    m.R.position.set(hx, hy, hz); m.R.rotation.set(rx, 0, rz); const both = a.guard || (q && (held === 'maul' || held === 'boathook' || held === 'sling'));
    if (both) m.L.position.set(hx - 0.25, hy - 0.12, hz + 0.05); else m.L.position.set(-0.42, 0.78, -0.12 - s * 0.28 * amp); placeArm(m.aR); placeArm(m.aL);
  }

  dispose() {
    this.world.dispose(); this.scene.remove(this.root); const seen = new Set();
    this.root.traverse(o => { if (o.isSprite) { o.material.dispose(); return; } for (const r of [o.geometry, o.material]) if (r && !seen.has(r)) { seen.add(r); r.dispose(); } });
  }
}
