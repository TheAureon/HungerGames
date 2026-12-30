// Bodies: castaways, straw targets, bells and thornbacks. Everything faces -z.
import * as THREE from 'three';

const M = (c, e = 0) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, emissive: c, emissiveIntensity: e, side: THREE.DoubleSide, roughness: 0.95 });
const adder = root => (geo, m, x, y, z, p = root) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
let glow;
export function glowTexture() {
  if (glow) return glow;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,220,150,.9)'); r.addColorStop(0.35, 'rgba(255,150,80,.35)'); r.addColorStop(1, 'rgba(255,120,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return glow = new THREE.CanvasTexture(c);
}
const SKIN = ['#f0c6a4', '#d9a47c', '#b57a52', '#8a5638', '#5f3a28', '#e8b592'], HAIR = ['#2a1d1a', '#5a3522', '#8c4a26', '#b98a4a', '#7d7a78', '#1b1b22', '#a33f24'];

// look: a number picks the face, hair and gear, so everyone is different
export function buildPerson(coat, look) {
  const g = new THREE.Group(), add = adder(g), body = new THREE.Group(); g.add(body);
  const pick = (a, k) => a[(look * k + (look >> 2)) % a.length], skin = M(pick(SKIN, 1)), hair = M(pick(HAIR, 3)), cloth = M(coat), trim = M(new THREE.Color(coat).multiplyScalar(0.55)), dark = M('#2b2622'), wool = M(pick(['#c9b58f', '#7d8b78', '#a4573a', '#5d6b80'], 1));
  const lathe = (pts, m, y = 0) => { const o = add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 8), m, 0, y, 0, body); o.scale.z = 0.68; return o; };
  lathe([[0.4, 0.62], [0.31, 0.92], [0.29, 1.02], [0.36, 1.28], [0.33, 1.42], [0.12, 1.52]], cloth); lathe([[0.32, 0.96], [0.32, 1.04]], dark);
  const scarf = add(new THREE.TorusGeometry(0.15, 0.07, 5, 8).rotateX(1.57), wool, 0, 1.5, 0, body); scarf.scale.y = 1.2;
  add(new THREE.BoxGeometry(0.09, 0.36, 0.05), wool, 0.1, 1.33, -0.25, body).rotation.z = 0.15;
  add(new THREE.CylinderGeometry(0.12, 0.12, 0.56, 7).rotateZ(1.57), trim, 0, 1.3, 0.3, body);                       // bedroll
  // Head
  const head = new THREE.Group(); head.position.y = 1.56; body.add(head);
  add(new THREE.CylinderGeometry(0.07, 0.08, 0.14, 6), skin, 0, 0, 0, head);
  add(new THREE.SphereGeometry(0.17, 8, 7).scale(0.94, 1.2, 1), skin, 0, 0.2, 0, head); add(new THREE.ConeGeometry(0.035, 0.09, 4).rotateX(-1.2), skin, 0, 0.18, -0.18, head);
  for (const s of [-1, 1]) { add(new THREE.SphereGeometry(0.022, 5, 4), dark, s * 0.065, 0.23, -0.155, head); add(new THREE.BoxGeometry(0.065, 0.016, 0.02), hair, s * 0.065, 0.275, -0.16, head).rotation.z = s * -0.12; }
  add(new THREE.BoxGeometry(0.07, 0.012, 0.02), M('#7a3b30'), 0, 0.105, -0.15, head);
  const cap = (th, r = 0.19) => add(new THREE.SphereGeometry(r, 8, 5, 0, 6.283, 0, th).scale(1, 1.15, 1.06), hair, 0, 0.22, 0.02, head), style = look % 6;
  if (style === 0) { cap(1.35).rotation.x = 0.35; add(new THREE.ConeGeometry(0.07, 0.42, 5).rotateX(3.4), hair, 0, 0.06, 0.24, head); }
  else if (style === 1) { cap(1.4).rotation.x = 0.3; add(new THREE.IcosahedronGeometry(0.09), hair, 0, 0.42, 0.1, head); }
  else if (style === 2) { cap(1.25).rotation.x = 0.25; add(new THREE.SphereGeometry(0.13, 7, 5).scale(1, 1.1, 0.8), hair, 0, 0.07, -0.08, head); }
  else if (style === 3) { const h = add(new THREE.SphereGeometry(0.25, 8, 6, 0, 6.283, 0, 2).scale(1, 1.15, 1.1), trim, 0, 0.2, 0.05, head); h.rotation.x = 0.75; }
  else if (style === 4) { add(new THREE.CylinderGeometry(0.17, 0.2, 0.15, 8), wool, 0, 0.36, 0, head); add(new THREE.CylinderGeometry(0.31, 0.31, 0.025, 9), wool, 0, 0.3, 0, head); cap(1.6, 0.178).rotation.x = 0.4; }
  else { cap(1.3, 0.2).rotation.x = 0.2; for (let i = 0; i < 6; i++) add(new THREE.IcosahedronGeometry(0.08), hair, Math.cos(i) * 0.14, 0.34 + (i % 2) * 0.04, Math.sin(i) * 0.13 + 0.03, head); }
  // Legs with knees
  const legs = [], shins = []; for (const s of [-1, 1]) { const t = new THREE.Group(); t.position.set(s * 0.14, 0.88, 0); g.add(t); add(new THREE.CylinderGeometry(0.115, 0.09, 0.46, 6), dark, 0, -0.2, 0, t); const k = new THREE.Group(); k.position.y = -0.42; t.add(k); add(new THREE.CylinderGeometry(0.085, 0.075, 0.36, 6), dark, 0, -0.16, 0, k); add(new THREE.BoxGeometry(0.15, 0.17, 0.3), trim, 0, -0.37, -0.05, k); legs.push(t); shins.push(k); }
  // Arms are two pieces that always reach from shoulder to hand
  const arm = s => { const up = add(new THREE.CylinderGeometry(0.075, 0.1, 1, 6), cloth, 0, 0, 0, body), low = add(new THREE.CylinderGeometry(0.06, 0.08, 1, 6), cloth, 0, 0, 0, body), hand = new THREE.Group(); body.add(hand); add(new THREE.IcosahedronGeometry(0.08), skin, 0, 0, 0, hand); return { s, up, low, hand, sh: new THREE.Vector3(s * 0.34, 1.4, 0) }; };
  const aR = arm(1), aL = arm(-1);
  // Belt lantern: its flame shows how much life is left
  const lan = new THREE.Group(); lan.position.set(-0.4, 0.84, -0.08); body.add(lan); const brass = M('#a9793a');
  add(new THREE.CylinderGeometry(0.09, 0.1, 0.03, 6), brass, 0, -0.12, 0, lan); add(new THREE.ConeGeometry(0.12, 0.09, 6), brass, 0, 0.13, 0, lan);
  const glass = add(new THREE.CylinderGeometry(0.075, 0.08, 0.2, 6), new THREE.MeshStandardMaterial({ color: '#ffe0a8', emissive: '#ff9b3d', emissiveIntensity: 1, transparent: true, opacity: 0.6 }), 0, 0, 0, lan); glass.castShadow = false;
  const flame = add(new THREE.IcosahedronGeometry(0.05), new THREE.MeshBasicMaterial({ color: '#ffd06a' }), 0, 0, 0, lan); flame.castShadow = false;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false })); lan.add(halo);
  return { g, body, legs, shins, head, flame, halo, glass, lan, aR, aL, R: aR.hand, L: aL.hand };
}
const UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3();
const bone = (m, p, q) => { A.subVectors(q, p); const l = A.length() || 0.01; m.position.copy(p).addScaledVector(A, 0.5); m.quaternion.setFromUnitVectors(UP, A.divideScalar(l)); m.scale.y = l; };
export function placeArm(a) {
  const h = a.hand.position, d = h.distanceTo(a.sh), max = 0.78; if (d > max) h.sub(a.sh).multiplyScalar(max / d).add(a.sh);
  const bend = Math.sqrt(Math.max(0, 0.16 - Math.min(d, max) ** 2 / 4)); B.copy(a.sh).add(h).multiplyScalar(0.5); B.x += a.s * bend * 0.55; B.y -= bend * 0.75; B.z += bend * 0.3; bone(a.up, a.sh, B); bone(a.low, B, h);
}

// A training frame: a porcelain torso floating over a copper foot
export function buildStraw() {
  const g = new THREE.Group(), add = adder(g), S = (c, e) => { const m = M(c, e); m.flatShading = false; m.roughness = 0.4; return m; }, pearl = S('#ece7df'), copper = S('#b8704a');
  add(new THREE.CylinderGeometry(0.3, 0.42, 0.12, 6), copper, 0, 0.06, 0); add(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 6), copper, 0, 0.45, 0);
  add(new THREE.LatheGeometry([[0.02, 0.72], [0.2, 0.85], [0.33, 1.25], [0.2, 1.52], [0.02, 1.58]].map(p => new THREE.Vector2(...p)), 14), pearl, 0, 0, 0); add(new THREE.SphereGeometry(0.17, 12, 9).scale(0.9, 1.15, 0.9), pearl, 0, 1.84, 0); for (const [y, r] of [[1.02, 0.3], [1.36, 0.33]]) add(new THREE.TorusGeometry(r, 0.02, 5, 20).rotateX(1.57), S('#7fe3d8', 1), 0, y, 0);
  return { g, simple: true };
}
export function buildBell() {
  const g = new THREE.Group(), add = adder(g), b = M('#c08a3e', 0.25);
  add(new THREE.LatheGeometry([[0.05, 0.75], [0.2, 0.7], [0.24, 0.4], [0.38, 0.12]].map(p => new THREE.Vector2(...p)), 9), b, 0, 0, 0); add(new THREE.SphereGeometry(0.08, 6, 5), M('#2b2622'), 0, 0.12, 0); add(new THREE.CylinderGeometry(0.02, 0.02, 6, 4), M('#2b2622'), 0, 3.7, 0);
  return { g, simple: true };
}
// A thornback: a hunched, spiny moor beast with a glowing mossy hide.
export function buildBeast() {
  const g = new THREE.Group(), add = adder(g), hide = M('#3a3436'), thorn = M('#b9a98a'), moss = M('#5f8f7a', 0.35);
  add(new THREE.SphereGeometry(0.62, 8, 6).scale(0.85, 0.85, 1.25), hide, 0, 0.95, 0.1); add(new THREE.SphereGeometry(0.52, 7, 5), hide, 0, 1.15, -0.45); add(new THREE.ConeGeometry(0.34, 0.95, 6).rotateX(-1.75), hide, 0, 0.85, -1.15);
  for (let i = 0; i < 15; i++) { const s = i % 3 - 1, c = add(new THREE.ConeGeometry(0.06, 0.6 - Math.abs(s) * 0.15, 4), i % 4 ? thorn : moss, s * 0.28, 1.6 - Math.abs(s) * 0.17 - (i / 3 | 0) * 0.05, -0.65 + (i / 3 | 0) * 0.32); c.rotation.set(0.5, 0, -s * 0.5); }
  for (const s of [-1, 1]) { add(new THREE.ConeGeometry(0.05, 0.4, 4), thorn, s * 0.2, 0.85, -1.4).rotation.set(-0.7, 0, -s * 0.4); add(new THREE.SphereGeometry(0.05, 5, 4), new THREE.MeshBasicMaterial({ color: '#9ff0c8' }), s * 0.17, 1.05, -1.2); }
  const legs = []; for (let i = 0; i < 4; i++) legs.push(add(new THREE.CylinderGeometry(0.13, 0.07, 0.8, 5).translate(0, -0.35, 0), hide, i % 2 ? 0.33 : -0.33, 0.75, i < 2 ? -0.45 : 0.55));
  return { g, legs };
}
