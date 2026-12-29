// The match itself: castaways, combat, AI, tide and island events. Runs without rendering, so tests can step it.
import * as THREE from 'three';
import { World, clamp, lerp } from './world.js';
import { ITEMS, WEAPONS, RANK, itemMesh } from './items.js';

const NAMES = ['Tallow', 'Bracken', 'Sorrel', 'Juno', 'Perrin', 'Quill', 'Dabney', 'Inka', 'Oswin', 'Maro', 'Teasel', 'Halloran', 'Vesper', 'Cork', 'Odalys'];
const CLOAKS = ['#2f9c95', '#e8574c', '#f0a63c', '#8b5fbf', '#3d6fb6', '#d9447a', '#7c9a3d', '#f1d9c0', '#5a3b6b', '#c7693d', '#4fb3a0', '#b23a48', '#e6c84f', '#46618c', '#9c5a7d'];
export const DAY = 210;                                     // seconds per island day
// [time the rise starts, level it reaches]
export const TIDES = [[75, 3.5], [150, 7.5], [225, 11.5], [300, 15.5], [370, 19], [435, 22], [500, 27]];
const RISE = 28;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, t);

let glow;
function glowTexture() {
  if (glow) return glow;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,220,150,.9)'); r.addColorStop(0.35, 'rgba(255,150,80,.35)'); r.addColorStop(1, 'rgba(255,120,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return glow = new THREE.CanvasTexture(c);
}

// A castaway: a cloak on two stubby legs, floating mitts, and a lantern where a head would be.
function buildBody(color) {
  const g = new THREE.Group(), M = (c, e = 0) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, emissive: c, emissiveIntensity: e, side: THREE.DoubleSide });
  const add = (geo, m, x, y, z, p = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  const cloak = M(color), dark = M('#3b2338'), brass = M('#d9a441'), body = new THREE.Group(); g.add(body);
  add(new THREE.LatheGeometry([[0.16, 1.5], [0.4, 1.36], [0.5, 0.95], [0.72, 0.42]].map(p => new THREE.Vector2(...p)), 9), cloak, 0, 0, 0, body);
  add(new THREE.TorusGeometry(0.3, 0.12, 5, 9).rotateX(1.57), M('#f1d9c0'), 0, 1.44, 0, body);
  const legs = [-0.24, 0.24].map(x => add(new THREE.CapsuleGeometry(0.13, 0.32, 2, 6).translate(0, -0.26, 0), dark, x, 0.58, 0));
  const head = new THREE.Group(); head.position.y = 1.56; body.add(head);
  add(new THREE.CylinderGeometry(0.34, 0.28, 0.12, 8), brass, 0, 0.06, 0, head); add(new THREE.ConeGeometry(0.46, 0.34, 8), brass, 0, 0.86, 0, head);
  add(new THREE.TorusGeometry(0.12, 0.035, 4, 8), brass, 0, 1.1, 0, head);
  for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.028, 0.028, 0.6, 4), brass, Math.cos(i * 1.571 + 0.785) * 0.33, 0.4, Math.sin(i * 1.571 + 0.785) * 0.33, head);
  const glass = add(new THREE.CylinderGeometry(0.29, 0.27, 0.58, 8), new THREE.MeshStandardMaterial({ color: '#ffe7b8', emissive: '#ff9b3d', emissiveIntensity: 0.5, transparent: true, opacity: 0.42 }), 0, 0.4, 0, head); glass.castShadow = false;
  const flame = add(new THREE.IcosahedronGeometry(0.17, 0), new THREE.MeshBasicMaterial({ color: '#ffb43f' }), 0, 0.36, 0, head); flame.castShadow = false;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false })); halo.position.y = 0.4; halo.scale.setScalar(2.2); head.add(halo);
  const mitt = x => { const h = new THREE.Group(); h.position.set(x, 1, -0.3); body.add(h); add(new THREE.IcosahedronGeometry(0.17, 0), dark, 0, 0, 0, h); return h; };
  return { g, body, legs, head, flame, halo, glass, R: mitt(0.62), L: mitt(-0.62) };
}

function buildCrab() {
  const g = new THREE.Group(), shell = new THREE.MeshStandardMaterial({ color: '#8fe3dc', flatShading: true, transparent: true, opacity: 0.85, emissive: '#1f8f8a', emissiveIntensity: 0.4 }), claw = new THREE.MeshStandardMaterial({ color: '#ff8f7a', flatShading: true });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  add(new THREE.SphereGeometry(0.95, 8, 5).scale(1.2, 0.6, 0.95), shell, 0, 0.85, 0); add(new THREE.IcosahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: '#ffd0f0' }), 0, 0.85, 0);
  const legs = []; for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, l = add(new THREE.ConeGeometry(0.11, 1.3, 4), claw, s * 1.2, 0.45, ((i >> 1) - 1) * 0.55); l.rotation.z = s * 2.5; legs.push(l); }
  const claws = [-1, 1].map(s => add(new THREE.TorusGeometry(0.34, 0.15, 4, 7, 4.6), claw, s * 0.85, 0.75, -1.15)); claws.forEach(c => c.rotation.x = 1.57);
  for (const s of [-0.3, 0.3]) add(new THREE.SphereGeometry(0.1, 5, 4), new THREE.MeshBasicMaterial({ color: '#3b2338' }), s, 1.45, -0.6);
  return { g, legs, claws };
}

export class Game {
  // on(event, data) tells the interface what happened
  constructor(scene, { seed, perks = [], practice = false, name = 'You' }, on = () => {}) {
    this.scene = scene; this.on = on; this.practice = practice; this.world = new World(scene, seed); this.rng = this.world.rng;
    this.root = new THREE.Group(); scene.add(this.root);
    this.time = 0; this.count = practice ? 0 : 6; this.actors = []; this.pickups = []; this.crates = []; this.shots = []; this.fires = []; this.traps = []; this.bits = []; this.risers = [];
    this.storm = 0; this.stormOn = false; this.flash = 0; this.hour = 10; this.tidePhase = 0; this.over = false; this.events = practice ? [] : [
      [55, 'drop'], [105, 'storm'], [175, 'calm'], [185, 'crabs'], [215, 'drop'], [285, 'crabs'], [320, 'storm'], [345, 'drop'], [390, 'calm'], [410, 'crabs']];
    this.bitGeo = new THREE.IcosahedronGeometry(0.1); this.bitMats = {};
    const n = practice ? 1 : 16, off = this.rng() * 6.283;
    const names = [...NAMES].sort(() => this.rng() - 0.5);
    for (let i = 0; i < n; i++) {
      const a = off + i / n * 6.283; let r = 175; while (r > 60 && this.world.height(Math.cos(a) * r, Math.sin(a) * r) < 0.7) r -= 1;
      this.addActor(i ? names[i - 1] : name, i ? CLOAKS[(i - 1) % 15] : '#ff6b4a', Math.cos(a) * r, Math.sin(a) * r, i === 0);
      this.addCanoe(Math.cos(a) * (r + 3), Math.sin(a) * (r + 3), a);
    }
    const p = this.player = this.actors[0];
    p.perks = perks; if (perks.includes('wick')) p.hp = p.max = 120;
    if (perks.includes('packed')) { p.slots[4] = { id: 'fruit', n: 2 }; p.slots[5] = { id: 'flask', n: 3 }; }
    if (practice) this.setupPractice(); else this.placeCrates();
    p.yaw = Math.atan2(p.x, p.z);
    this.camYaw = p.yaw; this.camPitch = -0.12;
  }

  addActor(name, color, x, z, isPlayer = false) {
    const m = buildBody(color); this.root.add(m.g);
    const a = { name, color, x, z, y: this.world.height(x, z), vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, yaw: Math.atan2(x, z), hp: 100, max: 100, stam: 100, food: 100, water: 100, m, isPlayer, slots: Array(6).fill(null), sel: 0, atk: null, guard: false, guardT: 0, stun: 0, dodge: 0, bleed: 0, wet: 0, cold: false, kills: 0, dmg: 0, alive: true, perks: [], walk: 0, hurtT: 0, sinceHit: 99, ground: true, r: 0.5, h: 2.6,
      ai: { t: this.rng(), mode: 'roam', target: null, goal: null, nerve: 0.3 + this.rng() * 0.65, strafe: this.rng() < 0.5 ? 1 : -1, seen: new Set(), heals: 2, wait: 0 } };
    this.actors.push(a); return a;
  }

  addCanoe(x, z, a) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 4, 0, 6.283, 1.57, 1.57).scale(0.9, 0.7, 2.4), new THREE.MeshStandardMaterial({ color: '#8a5340', flatShading: true, side: THREE.DoubleSide }));
    m.position.set(x, Math.max(0.35, this.world.height(x, z) + 0.6), z); m.rotation.y = -a + 1.57; m.castShadow = true; this.root.add(m);
  }

  setupPractice() {
    const p = this.player; p.x = 0; p.z = 24; p.y = this.world.height(0, 24);
    [...WEAPONS, 'shot', 'fruit', 'flask', 'oil', 'kindling', 'urchin'].forEach((id, i) => { const a = 1.57 + (i - 4.5) * 0.2; this.drop({ id, n: id === 'shot' ? 40 : id === 'sling' ? 20 : ITEMS[id].kind === 'melee' ? 1 : 3 }, Math.cos(a) * 16, Math.sin(a) * 16, true); });
    for (let i = 0; i < 6; i++) { const a = 1.57 + (i - 2.5) * 0.42, d = this.addActor('Straw sparring partner', '#e6c07a', Math.cos(a) * (i % 2 ? 10 : 12.5), Math.sin(a) * (i % 2 ? 10 : 12.5)); d.dummy = true; d.max = d.hp = 80; d.yaw = Math.PI + Math.atan2(d.x, d.z); d.home = [d.x, d.z]; }
  }

  placeCrates() {
    const put = (x, z, rich) => this.addCrate(x, z, rich);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + 0.2; put(Math.cos(a) * 11, Math.sin(a) * 11, true); }
    this.world.scatter(62, 0.9, 21, 1.4, (x, h, z) => put(x, z, false));
    for (let i = 0; i < 60; i++) { const a = this.rng() * 6.283, r = 25 + this.rng() * 110, x = Math.cos(a) * r, z = Math.sin(a) * r; if (this.world.height(x, z) > 1) this.drop({ id: this.rng() < 0.75 ? 'fruit' : 'kindling', n: 1 }, x, z); }
  }

  addCrate(x, z, rich, fromSky = false) {
    const g = new THREE.Group(), M = c => new THREE.MeshStandardMaterial({ color: c, flatShading: true });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.1, 8, 1), M(rich ? '#d9447a' : '#a8674a')); barrel.position.y = 0.55; barrel.castShadow = true; g.add(barrel);
    for (const y of [0.22, 0.88]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.1, 8), M(rich ? '#ffc14d' : '#4c2c3f')); b.position.y = y; g.add(b); }
    const c = { x, z, y: this.world.height(x, z), rich, g, open: false, fall: 0 };
    if (fromSky) { c.fall = 38; const kite = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.6, 6, 1, true), new THREE.MeshStandardMaterial({ color: '#ff6b4a', flatShading: true, side: THREE.DoubleSide })); kite.position.y = 4.4; g.add(kite); c.kite = kite; const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 60, 6, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.35, depthWrite: false })); beam.position.y = 30; g.add(beam); c.beam = beam; }
    g.position.set(x, c.y + c.fall, z); this.root.add(g); this.crates.push(c); return c;
  }

  loot(rich) {
    const r = this.rng(), w = () => { const id = rich ? ['boathook', 'maul', 'sling', 'hook'][this.rng() * 3.4 | 0] : ['hook', 'hook', 'boathook', 'sling', 'maul'][this.rng() * 4.6 | 0]; return { id, n: id === 'sling' ? 12 : 1 }; };
    const c = () => { const id = ['fruit', 'fruit', 'flask', 'oil', 'kindling', 'urchin', 'shot'][this.rng() * 7 | 0]; return { id, n: id === 'flask' ? 3 : id === 'shot' ? 8 : 1 }; };
    return rich ? [w(), { id: 'oil', n: 2 }, c()] : r < 0.5 ? [w(), c()] : [c(), c()];
  }

  openCrate(c, who) {
    if (c.open || c.fall > 0) return; c.open = true; c.g.children[0].material.color.set('#4c2c3f'); c.g.scale.y = 0.45; if (c.beam) { c.beam.visible = c.kite.visible = false; }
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
    const g = itemMesh(it.id), gy = this.world.height(x, z), ring = new THREE.Mesh(this.ringGeo ||= new THREE.RingGeometry(0.42, 0.52, 16).rotateX(-Math.PI / 2), this.ringMat ||= new THREE.MeshBasicMaterial({ color: '#ffe2a8', transparent: true, opacity: 0.8 }));
    const w = new THREE.Group(); g.position.y = 0.45; if (['boathook', 'maul', 'hook', 'sling'].includes(it.id)) g.rotation.z = 0.5; ring.position.y = 0.08; w.add(g, ring); w.position.set(x, y ?? gy, z); this.root.add(w);
    this.pickups.push({ it: { ...it }, x, z, y: gy, w, g, keep });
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
    return best;
  }
  interact() {
    const t = this.nearest(), p = this.player; if (!t || this.count > 0) return;
    if (t.kind === 'crate') this.openCrate(t.o, p);
    else if (t.kind === 'spring') { p.water = 100; p.slots.forEach(s => { if (s?.id === 'flask') s.n = 3; }); this.on('sfx', { name: 'eat' }); this.on('toast', 'Flasks full'); }
    else if (this.give(p, t.o.it)) { if (WEAPONS.includes(t.o.it.id) && !WEAPONS.includes(p.slots[p.sel]?.id)) p.sel = p.slots.findIndex(s => s?.id === t.o.it.id); this.on('sfx', { name: 'pick' }); if (!t.o.keep) this.removePickup(t.o); }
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
    a.stam -= w.stam; a.atk = { t: 0, w, hit: false, aim }; a.guard = false; if (w.kind !== 'ranged') this.on('sfx', { name: 'swing', at: a }); return true;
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

  dodge(a, dx, dz) {
    const c = a.perks.includes('light') ? 15 : 22; if (a.dodge > 0 || a.stam < c || a.stun > 0 || !a.alive || this.count > 0) return;
    if (!dx && !dz) { dx = Math.sin(a.yaw); dz = Math.cos(a.yaw); } const l = Math.hypot(dx, dz); a.stam -= c; a.dodge = 0.34; a.kx = dx / l * 15; a.kz = dz / l * 15; a.atk = null; this.on('sfx', { name: 'swing', at: a });
  }

  resolve(a, w) {
    if (w.kind === 'ranged') { const s = a.slots[a.sel]; if (!s || s.n < 1) return; s.n--; this.shoot(a, w); return; }
    const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw);
    for (const b of this.actors) {
      if (b === a || !b.alive || Math.abs(b.y - a.y) > 2.4) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d < w.reach + b.r && (dx * fx + dz * fz) / (d || 1) > w.arc) this.hurt(b, w.dmg * (a.perks.includes('heavy') ? 1.15 : 1) * (a.isPlayer ? 1 : b.isPlayer ? (a.crab ? 1 : 0.8) : a.crab ? 0.45 : lerp(0.28, 0.5, clamp(this.time / 300, 0, 1))), a, w);
    }
  }
  shoot(a, w) {
    const o = new THREE.Vector3(a.x - Math.sin(a.yaw) * 0.8, a.y + 1.5, a.z - Math.cos(a.yaw) * 0.8), aim = a.atk.aim;
    const t = typeof aim === 'function' ? aim() : aim || new THREE.Vector3(a.x - Math.sin(a.yaw) * 20, a.y + 1, a.z - Math.cos(a.yaw) * 20), dist = o.distanceTo(t), v = t.clone().sub(o).normalize().multiplyScalar(46); v.y += Math.min(dist, 60) / 46 * 4;
    const m = new THREE.Mesh(this.bitGeo, new THREE.MeshBasicMaterial({ color: '#ff7a59' })); m.scale.setScalar(2); m.position.copy(o); this.root.add(m); this.shots.push({ m, v, a, w, t: 2.2 }); this.on('sfx', { name: 'shoot', at: a });
  }

  hurt(b, dmg, from, w = {}) {
    if (!b.alive || this.count > 0 || (b.dodge > 0.08 && from)) return;
    if (from && b.guard) {
      const dx = from.x - b.x, dz = from.z - b.z, d = Math.hypot(dx, dz) || 1;
      if ((dx * -Math.sin(b.yaw) + dz * -Math.cos(b.yaw)) / d > 0.2) {
        if (b.guardT < 0.22 && w.kind !== 'ranged') { from.stun = 1.1; from.atk = null; this.on('sfx', { name: 'parry', at: b }); this.puff(b.x, b.y + 1.3, b.z, '#fff1dc', 14); if (b.isPlayer) this.on('toast', 'Parried'); return; }
        dmg *= 0.3; b.stam -= dmg * 2.4; if (b.stam < 0) { b.stam = 0; b.stun = 0.8; b.guard = false; } this.on('sfx', { name: 'block', at: b });
      }
    }
    b.hp -= dmg; b.hurtT = 0.22; b.sinceHit = 0; if (from) { from.dmg = (from.dmg || 0) + dmg; b.lastBy = from; b.lastT = this.time; }
    if (from) { const d = flat(b, from) || 1, k = (w.knock || 0) * (b.crab ? 0.5 : 1); b.kx += (b.x - from.x) / d * k; b.kz += (b.z - from.z) / d * k; if (w.bleed && this.rng() < w.bleed) b.bleed = 6; if (w.knock > 10) { b.atk = null; b.stun = Math.max(b.stun, 0.35); } this.puff(b.x, b.y + 1.5, b.z, b.crab ? '#8fe3dc' : '#ffb43f', 7); this.on('sfx', { name: 'hit', at: b }); }
    if (from && !b.isPlayer && !b.dummy && !b.crab && b.ai.target !== from && this.rng() < 0.7) { b.ai.target = from; b.ai.mode = 'fight'; }
    if (from?.isPlayer) this.on('hitmark', { dmg, kill: b.hp <= 0 }); if (b.isPlayer) this.on('hurt', { dmg, from });
    if (b.hp <= 0) this.fall(b, from || (this.time - (b.lastT ?? -99) < 8 ? b.lastBy : null), w);
  }

  fall(b, by, w) {
    b.alive = false; b.hp = 0; b.fallT = 0; if (by && by !== b) by.kills++;
    if (b.dummy) { b.respawn = 3; return; }
    if (b.crab) return;
    this.on('sfx', { name: 'out' }); b.place = this.alive().length + 1; b.killer = by; b.cause = by ? by.name : w?.cause || 'the island';
    if (b.isPlayer) b.slots.forEach((s, i) => { if (s) this.drop(s, b.x + Math.cos(i) * 1.2, b.z + Math.sin(i) * 1.2); });
    else { if (b.slots[0]) this.drop(b.slots[0], b.x + 0.8, b.z); if (this.rng() < 0.7) this.drop({ id: 'oil', n: 1 }, b.x - 0.8, b.z); if (this.rng() < 0.5) this.drop({ id: 'fruit', n: 1 }, b.x, b.z + 0.8); }
    const g = new THREE.Group(), l = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.5, 1.3, 6), new THREE.MeshBasicMaterial({ color: b.color, fog: false })), h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); h.scale.setScalar(6); g.add(l, h); g.position.set(b.x, b.y + 2, b.z); this.root.add(g); this.risers.push({ g, top: 60 + this.rng() * 25, x: b.x, z: b.z });
    this.on('out', { who: b, by, cause: b.cause, left: this.alive().length }); this.checkEnd();
  }
  alive() { return this.actors.filter(a => a.alive && !a.crab && !a.dummy); }
  checkEnd() {
    if (this.over || this.practice) return; const L = this.alive();
    if (L.length <= 1) { this.over = true; this.winner = L[0] || null; if (L[0]) L[0].place = 1; this.world.lampMat.emissiveIntensity = 3; this.on('end', { winner: this.winner }); }
  }

  puff(x, y, z, c, n) { if (this.headless) return; const m = this.bitMats[c] ||= new THREE.MeshBasicMaterial({ color: c }); for (let i = 0; i < n && this.bits.length < 120; i++) { const b = new THREE.Mesh(this.bitGeo, m); b.position.set(x, y, z); this.root.add(b); this.bits.push({ b, t: 0.5 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 7, vy: Math.random() * 5, vz: (Math.random() - 0.5) * 7 }); } }

  nextTide() { const T = TIDES[this.tidePhase]; return T && !this.practice ? { in: Math.max(0, T[0] - this.time), level: T[1], rising: this.time >= T[0] } : null; }

  fire(kind) {
    if (kind === 'storm') { this.stormOn = true; this.on('banner', 'A squall is rolling in. Stay near a fire or get cold'); }
    if (kind === 'calm') { this.stormOn = false; this.on('banner', 'The squall has blown over'); }
    if (kind === 'drop') { for (let i = 0; i < 40; i++) { const a = this.rng() * 6.283, r = 26 + this.rng() * 70, x = Math.cos(a) * r, z = Math.sin(a) * r; if (this.world.height(x, z) > (this.nextTide()?.level ?? 0) + 0.5) { this.drops = [this.addCrate(x, z, true, true)]; this.on('banner', 'A kite barrel is coming down. Marked on your compass'); break; } } }
    if (kind === 'crabs') {
      this.on('banner', 'Glass crabs are climbing out of the surf'); const L = this.alive();
      for (let i = 0; i < Math.min(4, L.length); i++) { const t = L[this.rng() * L.length | 0], a = Math.atan2(t.z, t.x) + (this.rng() - 0.5); let r = 170; while (r > 12 && this.world.height(Math.cos(a) * r, Math.sin(a) * r) < this.world.tide) r--; this.addCrab(Math.cos(a) * r, Math.sin(a) * r); }
    }
  }
  addCrab(x, z) { const m = buildCrab(); this.root.add(m.g); this.actors.push({ name: 'a glass crab', crab: true, x, z, y: this.world.height(x, z), vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, yaw: 0, hp: 55, max: 55, stam: 100, m, atk: null, stun: 0, dodge: 0, bleed: 0, alive: true, perks: [], slots: [null], sel: 0, walk: 0, hurtT: 0, sinceHit: 9, r: 1.1, h: 1.6, kills: 0, ground: true, ai: { t: 0, target: null } }); }

  // input: {x, z, sprint, guard, jump} in world space, for the player
  step(dt, input = {}) {
    if (this.count > 0) { const c = Math.ceil(this.count); this.count -= dt; if (Math.ceil(this.count) !== c) this.on('count', Math.max(0, Math.ceil(this.count))); if (this.count > 0) { this.actors.forEach(a => this.pose(a, dt, 0)); return; } }
    this.time += dt; if (!this.practice) this.hour = (10 + this.time / DAY * 24) % 24;
    while (this.events.length && this.time >= this.events[0][0]) { const e = this.events.shift(); if (!this.over) this.fire(e[1]); }
    this.storm = clamp(this.storm + (this.stormOn ? dt : -dt) / 6, 0, 1); this.flash = Math.max(0, this.flash - dt * 3); if (this.storm > 0.8 && this.rng() < dt * 0.09) { this.flash = 1; this.on('sfx', { name: 'thunder' }); }
    const T = TIDES[this.tidePhase];
    if (T && !this.practice && !this.over && this.time >= T[0]) { const from = this.tidePhase ? TIDES[this.tidePhase - 1][1] : 0; if (!T.told || T.told !== this) { T.told = this; this.on('tide', T[1]); } this.world.tide = lerp(from, T[1], clamp((this.time - T[0]) / RISE, 0, 1)); if (this.time >= T[0] + RISE) this.tidePhase++; }
    for (const a of [...this.actors]) {
      if (!a.alive) { this.lie(a, dt); continue; }
      let mv = { x: 0, z: 0 };
      if (a.isPlayer) mv = input; else if (a.crab) mv = this.thinkCrab(a, dt); else if (!a.dummy) mv = this.think(a, dt);
      this.body(a, dt, mv); if (a.alive) this.needs(a, dt, mv);
    }
    this.actors = this.actors.filter(a => a.alive || !a.crab || a.fallT < 4 || (this.root.remove(a.m.g), false));
    this.things(dt);
  }

  body(a, dt, mv) {
    const W = this.world, depth = W.tide - a.y, wade = clamp(depth / 1.4, 0, 1); a.depth = depth;
    a.stun = Math.max(0, a.stun - dt); a.dodge = Math.max(0, a.dodge - dt); a.hurtT = Math.max(0, a.hurtT - dt); a.sinceHit += dt;
    a.guard = !!mv.guard && !a.atk && a.stun <= 0 && a.stam > 0; a.guardT = a.guard ? a.guardT + dt : 0;
    let sp = a.crab ? 5.6 : 5.2, l = Math.hypot(mv.x || 0, mv.z || 0); const run = mv.sprint && l > 0.1 && a.stam > 1 && !a.guard; if (run) { sp = a.isPlayer ? 8.2 : 7.8; a.stam -= dt * (a.perks.includes('light') ? 9 : 13.5); }
    else if (!a.guard) a.stam = Math.min(100, a.stam + dt * (a.atk ? 6 : 19) * (a.isPlayer && (a.food <= 0 || a.water <= 0) ? 0.5 : 1));
    sp *= (a.guard ? 0.5 : 1) * (a.atk ? 0.6 : 1) * (a.crab ? 1 : 1 - wade * 0.5) * (a.stun > 0 ? 0 : 1) * (a.dodge > 0 ? 0.2 : 1);
    const k = Math.min(1, dt * 11), nx = l > 1 ? mv.x / l : mv.x || 0, nz = l > 1 ? mv.z / l : mv.z || 0; a.vx += (nx * sp - a.vx) * k; a.vz += (nz * sp - a.vz) * k;
    const f = Math.exp(-dt * (a.dodge > 0 ? 2 : 8)); a.x += (a.vx + a.kx) * dt; a.z += (a.vz + a.kz) * dt; a.kx *= f; a.kz *= f;
    for (const o of W.obstacles) { const dx = a.x - o.x, dz = a.z - o.z, R = o.r + a.r; if (dx > R || dx < -R || dz > R || dz < -R) continue; const d = Math.hypot(dx, dz); if (d < R && a.y < W.height(o.x, o.z) + o.h) { const q = (R - d) / (d || 1); a.x += dx * q; a.z += dz * q; a.bump = 0.4; } }
    for (const b of this.actors) if (b !== a && b.alive) { const dx = a.x - b.x, dz = a.z - b.z, R = a.r + b.r, d = Math.hypot(dx, dz); if (d < R && d > 0.001) { const q = (R - d) / d * 0.5; a.x += dx * q; a.z += dz * q; } }
    if (a.dummy) { a.x = a.home[0]; a.z = a.home[1]; }
    const lim = 185, rr = Math.hypot(a.x, a.z); if (rr > lim) { a.x *= lim / rr; a.z *= lim / rr; }
    const gy = Math.max(W.height(a.x, a.z), a.crab ? -99 : W.tide - 1.75);          // castaways float with the lantern above water
    if (mv.jump && a.ground && a.stam > 8 && a.stun <= 0) { a.vy = 7.6; a.ground = false; a.stam -= 8; }
    a.vy -= 21 * dt; a.y += a.vy * dt; if (a.y <= gy || (a.ground && a.y - gy < 0.45)) { a.y = gy; a.vy = 0; a.ground = true; } else a.ground = false;
    if (a.atk) { a.atk.t += dt; if (!a.atk.hit && a.atk.t >= a.atk.w.wind) { a.atk.hit = true; this.resolve(a, a.atk.w); } if (a.atk && a.atk.t >= a.atk.w.cd) a.atk = null; }
    if (mv.face !== undefined) a.yaw = turn(a.yaw, mv.face, dt * 14); else if (l > 0.1) a.yaw = turn(a.yaw, Math.atan2(-nx, -nz), dt * 11);
    this.pose(a, dt, Math.hypot(a.vx, a.vz));
  }

  needs(a, dt) {
    const legs = a.perks.includes('sealegs');
    if (a.bleed > 0) { a.bleed -= dt; this.hurt(a, dt * 1.6, null, { cause: 'blood loss' }); if (!a.alive) return; }
    if (a.crab || a.dummy) return;
    if (a.depth > 1.1) { this.hurt(a, dt * (this.tidePhase > 5 ? 11 : 6) * (legs ? 0.5 : 1), null, { cause: 'the tide' }); if (!a.alive) return; }
    if (!a.isPlayer) return;
    if (this.practice) { a.hp = Math.min(a.max, a.hp + dt * 4); return; }
    const night = this.hour < 6 || this.hour > 20.5; a.food = Math.max(0, a.food - dt * 0.36); a.water = Math.max(0, a.water - dt * 0.5);
    a.wet = clamp(a.wet + (a.depth > 0.5 ? dt * 0.5 : this.storm > 0.5 ? dt * 0.05 : -dt * 0.03), 0, 1);
    a.warm = this.fires.some(f => flat(f, a) < 5); if (a.warm) { a.wet = Math.max(0, a.wet - dt * 0.2); a.hp = Math.min(a.max, a.hp + dt * 2.5); }
    a.cold = !legs && !a.warm && a.wet > 0.4 && (night || this.storm > 0.5);
    if (a.food <= 0) this.hurt(a, dt * 1.1, null, { cause: 'hunger' }); if (a.alive && a.water <= 0) this.hurt(a, dt * 1.5, null, { cause: 'thirst' }); if (a.alive && a.cold) this.hurt(a, dt * 0.7, null, { cause: 'the cold' });
    if (a.alive && a.sinceHit > 8 && a.food > 35 && a.water > 35) a.hp = Math.min(a.max, a.hp + dt * 1.2);
  }

  // Bots: get off low ground, heal, gear up, then fight.
  think(a, dt) {
    const I = a.ai, W = this.world; I.t -= dt; I.wait -= dt; a.bump = Math.max(0, (a.bump || 0) - dt);
    const nt = this.nextTide(), safe = nt && (nt.rising || nt.in < 22) ? nt.level + 0.8 : W.tide + 1, armed = !!a.slots[0], dark = this.hour < 6 || this.hour > 20.5;
    if (I.t <= 0) {
      I.t = 0.25 + this.rng() * 0.25; if (I.target && (!I.target.alive || flat(I.target, a) > 34)) I.target = null;
      const late = this.time > 330; let bd = (dark || this.storm > 0.5 ? 9 : 13) + clamp((this.time - 90) / 9, 0, 30), near = null; const lone = this.alive().length <= 3;
      for (const b of this.actors) if (b !== a && b.alive) { const d = flat(a, b) * (b === I.target ? 0.7 : 1); if (d < (lone ? 90 : bd) && (!near || d < flat(a, near))) near = b; }
      const early = this.time < 22 && near && flat(a, near) > 5;
      if (a.hp < 38 && I.heals > 0 && a.sinceHit > 2.5) { I.heals--; a.hp = Math.min(a.max, a.hp + 45); this.puff(a.x, a.y + 2, a.z, '#ffc14d', 8); }
      if (near && a.hp < 45 && near.hp > a.hp && I.nerve < 0.85 && !late) { I.mode = 'flee'; I.target = near; }
      else if (near && !early && (armed || flat(a, near) < 6 || late) && (I.nerve > 0.8 - this.time / 500 || flat(a, near) < 5 || late || near.crab)) { I.mode = 'fight'; I.target = near; }
      else {
        I.mode = 'roam'; I.target = null; let best = null, sc = 1e9;
        for (const c of this.crates) if (!c.open && c.fall < 3 && c.y > safe - 0.6) { const s = flat(c, a) * (c.rich ? 0.6 : 1); if (s < sc) { sc = s; best = c; } }
        if (best && sc < (armed ? 34 : 80)) { I.goal = best; if (flat(best, a) < 1.9) { this.openCrate(best, a); I.goal = null; } }
        else if (!I.goal || I.goal.g || flat(I.goal, a) < 3 || W.height(I.goal.x, I.goal.z) < safe) { const q = this.rng() * 6.283, r = lerp(110, 8, clamp(safe / 21, 0, 1)) * Math.sqrt(this.rng()) + 6; I.goal = { x: Math.cos(q) * r, z: Math.sin(q) * r }; }
      }
      if (W.height(a.x, a.z) < safe && !(I.mode === 'fight' && flat(I.target, a) < 4 && a.depth < 0.4)) I.climb = true; else if (W.height(a.x, a.z) > safe + 0.6) I.climb = false;
    }
    let x = 0, z = 0, face, guard = false, sprint = false;
    if (I.climb) { x = -a.x; z = -a.z; sprint = a.stam > 20; }
    else if (I.mode === 'flee' && I.target) { x = a.x - I.target.x - a.x * 0.25; z = a.z - I.target.z - a.z * 0.25; sprint = true; }
    else if (I.mode === 'fight' && I.target?.alive) {
      const b = I.target, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, w = this.weapon(a), want = w.kind === 'ranged' ? 13 : w.reach * 0.8 + b.r * 0.6; face = Math.atan2(-dx, -dz);
      const s = I.strafe * (d < want + 3 ? 0.6 : 0.1); if (this.rng() < dt * 0.5) I.strafe *= -1; const go = d > want ? 1 : d < want * 0.6 ? -0.7 : 0; x = dx / d * go - dz / d * s; z = dz / d * go + dx / d * s; sprint = d > 8 && a.stam > 45;
      if (b.atk && !b.atk.hit && d < 4.5 && I.wait > 0) guard = I.nerve * 0.9 > (a.guardRoll ??= this.rng()); else a.guardRoll = undefined;
      if (I.wait <= 0 && a.stam > 25 && (w.kind === 'ranged' ? d < 30 : d < w.reach + b.r * 0.7)) { const err = 0.05 * d; if (this.act(a, new THREE.Vector3(b.x + b.vx * d / 46 + (this.rng() - 0.5) * err, b.y + 1.2, b.z + b.vz * d / 46 + (this.rng() - 0.5) * err))) I.wait = w.cd + 0.25 + this.rng() * (b.isPlayer ? 1.0 : 0.7); }
    } else if (I.goal) { x = I.goal.x - a.x; z = I.goal.z - a.z; sprint = this.time < 25 && a.stam > 30; }
    const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
    if (a.bump > 0 && l > 0.1) { const s = I.strafe * 0.9; [x, z] = [x - z * s, z + x * s]; }
    return { x, z, face, guard, sprint };
  }

  thinkCrab(a, dt) {
    const I = a.ai; I.t -= dt; I.wait = (I.wait || 0) - dt; if (I.t <= 0) { I.t = 0.5; I.target = null; let bd = 45; for (const b of this.actors) if (b.alive && !b.crab) { const d = flat(a, b); if (d < bd) { bd = d; I.target = b; } } }
    const b = I.target; if (!b?.alive) return { x: -a.x / 200, z: -a.z / 200 }; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
    if (d < 2.4 && I.wait <= 0 && a.stun <= 0) { a.atk = { t: 0, hit: false, w: { kind: 'melee', dmg: 13, reach: 2.4, arc: 0.3, wind: 0.42, cd: 0.8, knock: 5, bleed: 0.2 } }; I.wait = 1.5; }
    return { x: d > 1.9 ? dx / d : 0, z: d > 1.9 ? dz / d : 0, face: Math.atan2(-dx, -dz) };
  }

  things(dt) {
    for (const s of [...this.shots]) {
      s.t -= dt; s.v.y -= 8 * dt; const p = s.m.position; let done = s.t <= 0;
      for (let i = 0; i < 2 && !done; i++) {
        p.addScaledVector(s.v, dt / 2); if (p.y < this.world.height(p.x, p.z) || p.y < this.world.tide) done = true;
        for (const b of this.actors) if (!done && b.alive && b !== s.a && Math.hypot(b.x - p.x, b.z - p.z) < b.r + 0.3 && p.y > b.y && p.y < b.y + b.h) { const head = !b.crab && p.y > b.y + 1.6; this.hurt(b, s.w.dmg * (head ? 1.35 : 1) * (s.a.isPlayer ? 1 : b.isPlayer ? 0.6 : 0.25), s.a, s.w); done = true; }
        for (const o of this.world.obstacles) if (!done && Math.abs(o.x - p.x) < 5 && Math.hypot(o.x - p.x, o.z - p.z) < o.r && p.y < this.world.height(o.x, o.z) + o.h) done = true;
      }
      if (done) { this.puff(p.x, p.y, p.z, '#ff7a59', 5); this.root.remove(s.m); s.m.material.dispose(); this.shots.splice(this.shots.indexOf(s), 1); }
    }
    for (const c of this.crates) if (c.fall > 0) { c.fall = Math.max(0, c.fall - dt * 3.4); c.g.position.y = c.y + c.fall; c.g.rotation.y += dt * 0.4; if (!c.fall) c.kite.visible = false; }
    for (const k of this.pickups) { k.g.rotation.y += dt * 1.4; k.w.position.y += (Math.max(k.y, k.keep ? -9 : this.world.tide - 0.1) - k.w.position.y) * Math.min(1, dt * 7); }
    for (const f of [...this.fires]) { f.t -= dt; f.f.scale.set(1, 0.8 + Math.sin(this.time * 13) * 0.2, 1); if (f.t <= 0 || f.y < this.world.tide) { this.root.remove(f.g); this.fires.splice(this.fires.indexOf(f), 1); } }
    for (const t of [...this.traps]) { t.arm -= dt; if (t.arm > 0) continue; const b = this.actors.find(b => b.alive && b !== t.owner && !b.dummy && flat(b, t) < 1.1); if (b) { this.hurt(b, 28, t.owner, { bleed: 1, knock: 1, kind: 'ranged' }); b.stun = 1.4; this.root.remove(t.g); this.traps.splice(this.traps.indexOf(t), 1); } }
    for (const b of [...this.bits]) { b.t -= dt; b.vy -= 14 * dt; b.b.position.x += b.vx * dt; b.b.position.y += b.vy * dt; b.b.position.z += b.vz * dt; b.b.scale.setScalar(Math.max(0.01, b.t * 1.6)); if (b.t <= 0) { this.root.remove(b.b); this.bits.splice(this.bits.indexOf(b), 1); } }
    for (const r of this.risers) { if (r.g.position.y < r.top) r.g.position.y += dt * 5; r.g.position.x = r.x + Math.sin(this.time * 0.3 + r.z) * 2; r.g.rotation.y += dt * 0.3; }
  }

  lie(a, dt) {
    a.fallT = (a.fallT || 0) + dt; const t = Math.min(1, a.fallT * 2.4); a.m.g.rotation.x = -t * 1.5; a.m.g.position.y = Math.max(this.world.height(a.x, a.z), a.crab ? -99 : this.world.tide - 1) + t * 0.25;
    if (a.m.flame) { a.m.flame.visible = a.m.halo.visible = false; a.m.glass.material.emissiveIntensity = 0; }
    if (a.dummy && (a.respawn -= dt) <= 0) { a.alive = true; a.hp = a.max; a.fallT = 0; a.m.g.rotation.x = 0; a.m.flame.visible = a.m.halo.visible = true; }
  }

  pose(a, dt, speed) {
    const m = a.m, g = m.g; g.position.set(a.x, a.y, a.z); g.rotation.y = a.yaw; a.walk += speed * dt * 1.7; const s = Math.sin(a.walk), amp = Math.min(1, speed / 5), q = a.atk && a.atk.w.kind !== 'use' ? a.atk : null;
    if (a.crab) { m.legs.forEach((l, i) => l.rotation.x = Math.sin(a.walk * 2 + i * 1.3) * 0.5 * amp); const c = q ? (q.t < q.w.wind ? -q.t / q.w.wind : 1 - (q.t - q.w.wind) * 3) : 0; m.claws.forEach(k => { k.position.z = -1.15 - Math.max(0, c) * 0.8; k.position.y = 0.75 - Math.min(0, c) * 0.9; }); g.scale.setScalar(a.hurtT > 0 ? 1.1 : 1); return; }
    m.legs[0].rotation.x = s * 0.9 * amp; m.legs[1].rotation.x = -s * 0.9 * amp; m.body.position.y = Math.abs(s) * 0.09 * amp; m.body.rotation.x = -amp * 0.1 - (a.dodge > 0 ? 0.5 : 0) + (a.stun > 0 ? 0.3 : 0); m.head.rotation.z = Math.sin(a.walk * 0.5) * 0.08 * amp + (a.stun > 0 ? Math.sin(this.time * 14) * 0.25 : 0);
    const f = clamp(a.hp / a.max, 0, 1), fl = (0.45 + f * 0.75) * (1 + Math.sin(this.time * 11 + a.walk) * 0.08); m.flame.scale.set(fl, fl * 1.35, fl); m.halo.scale.setScalar(1 + f * 1.8); m.glass.material.emissiveIntensity = a.hurtT > 0 ? 2.5 : 0.15 + f * 0.6;
    const held = a.slots[a.sel]?.id || null; if (a.heldId !== held) { a.heldId = held; if (a.held) m.R.remove(a.held); a.held = held ? itemMesh(held) : null; if (a.held) m.R.add(a.held); }
    // Weapon hand: rest, wind up, strike.
    let rx = -0.5, hz = -0.35, hy = 1, hx = 0.62, ry = 0;
    if (q) { const w = q.w, up = clamp(q.t / w.wind, 0, 1), dn = clamp((q.t - w.wind) / 0.13, 0, 1), back = clamp((q.t - w.wind - 0.15) / (w.cd - w.wind - 0.15 || 1), 0, 1), thrust = w === ITEMS.boathook || w === ITEMS.fists;
      if (thrust) { rx = lerp(-1.5, -1.6, up); hz = lerp(lerp(-0.35, 0.45, up), -1.35, dn); hz = lerp(hz, -0.35, back); hx = lerp(0.62, 0.2, dn * (1 - back)); hy = 1.1; }
      else if (w.kind === 'ranged') { rx = -0.7; hz = -0.8; hy = 1.35; hx = 0.3; }
      else { rx = lerp(lerp(-0.5, 0.9, up), -2.1, dn); rx = lerp(rx, -0.5, back); hy = lerp(lerp(1, 1.7, up), 0.8, dn); hy = lerp(hy, 1, back); hz = lerp(-0.2, -0.95, dn * (1 - back)); hx = lerp(0.62, 0.15, dn * (1 - back)); } }
    else if (a.guard) { rx = -0.3; ry = 0; hx = 0.25; hy = 1.25; hz = -0.75; } else if (a.atk) { hy = 1.5; hx = 0.2; hz = -0.5; } else hz += s * 0.22 * amp;
    m.R.position.set(hx, hy, hz); m.R.rotation.set(rx, ry, a.guard ? 0.9 : 0); m.L.position.set(a.guard ? -0.25 : -0.62, a.guard ? 1.25 : 1, a.guard ? -0.75 : -0.35 - s * 0.22 * amp);
  }

  dispose() {
    this.world.dispose(); this.scene.remove(this.root); const seen = new Set();
    this.root.traverse(o => { if (o.isSprite) { o.material.dispose(); return; } for (const r of [o.geometry, o.material]) if (r && !seen.has(r)) { seen.add(r); r.dispose(); } });
  }
}
