// Everything outside the arena: the Concourse, a porcelain-and-copper sea terminal, and the launch room below it.
import * as THREE from 'three';
import { World, clamp } from './world.js';

const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, ...o });
const lit = c => new THREE.MeshBasicMaterial({ color: c });
export const PEARL = '#ece7df', COPPER = '#b8704a', TEAL = '#7fe3d8', SLATE = '#39474c';

class Station extends World {
  height() { return 0; }
  cover() { return 0; }
  kit() {
    this.pearl = M(PEARL); this.copper = M(COPPER, { metalness: 0.25, roughness: 0.3 }); this.slate = M(SLATE); this.teal = lit(TEAL); this.warm = lit('#ffe3bd'); this.lampMat = this.slate;
    this.glass = M('#bfe6e4', { transparent: true, opacity: 0.22, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  }
  put(geo, mat, x, y, z, ry = 0, shadow = true) { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = shadow && mat !== this.glass && !mat.isMeshBasicMaterial; o.receiveShadow = true; this.root.add(o); return o; }
  box(w, h, d, m, x, y, z, ry, s) { return this.put(new THREE.BoxGeometry(w, h, d), m, x, y, z, ry, s); }
  light(x, y, z, i, d, c = '#ffe3bd') { const l = new THREE.PointLight(c, i, d, 1.5); l.position.set(x, y, z); this.root.add(l); return l; }
  // A plinth with a lit rim, for things you can pick up
  plinth(x, z, w, d) { this.box(w, 0.62, d, this.pearl, x, 0.31, z); this.box(w + 0.08, 0.05, d + 0.08, this.teal, x, 0.6, z); this.box(w, 0.06, d, this.slate, x, 0.65, z); }
}

export class Hall extends Station {
  build() {
    this.kit(); this.tide = -2.4; this.buildSea(); this.buildSky(); this.sea.material.color.set('#4fa7a8');
    this.bounds = (x, z) => z > 17.4 ? [clamp(x, -2.6, 2.6), Math.min(z, 34)] : [clamp(x, -22, 22), Math.max(z, -16)];
    this.inside = (x, z) => z > 17 || (Math.abs(x) < 22.6 && z > -16.8);
    this.box(46, 0.3, 35, this.pearl, 0, -0.15, 0); this.box(6.4, 0.3, 18, this.pearl, 0, -0.15, 26.4);
    for (const s of [-1, 1]) { this.box(0.1, 0.02, 52, this.copper, s * 2.8, 0.01, 9); this.box(0.07, 0.06, 18, this.teal, s * 3.15, 0.03, 26.4); }
    for (const r of [6.4, 9.6]) this.put(new THREE.RingGeometry(r, r + 0.1, 60).rotateX(-Math.PI / 2), this.copper, 0, 0.015, 3);
    // Leaning ribs meet in a pointed vault, like the inside of a shell; glass between them
    const curve = s => new THREE.CatmullRomCurve3([[23, 0], [23.6, 4], [20, 9], [11, 13], [0, 15.5]].map(([x, y]) => new THREE.Vector3(x * s, y, 0)));
    for (let i = 0; i < 8; i++) { const z = -17 + i * 4.9; for (const s of [-1, 1]) { this.put(new THREE.TubeGeometry(curve(s), 26, 0.34, 6), this.pearl, 0, 0, z); this.put(new THREE.TubeGeometry(curve(s), 26, 0.06, 4), i % 2 ? this.teal : this.warm, -s * 0.36, -0.12, z); } }
    for (const s of [-1, 1]) { const p = curve(s).getPoints(14), v = []; for (let i = 0; i < 14; i++) { const a = p[i], b = p[i + 1]; v.push(a.x, a.y, -17, b.x, b.y, -17, a.x, a.y, 17.3, b.x, b.y, -17, b.x, b.y, 17.3, a.x, a.y, 17.3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); this.put(g, this.glass, 0, 0, 0); this.box(0.5, 1.2, 34.6, this.pearl, s * 22.9, 0.6, 0); this.box(0.06, 0.08, 34, this.warm, s * 22.6, 1.1, 0); }
    // Back wall: tall fins with a copper sunburst
    this.box(46, 7, 0.5, this.slate, 0, 3.5, -17.4); for (let i = 0; i < 24; i++) { const h = 5 + Math.sin(i / 23 * Math.PI) * 6; this.box(0.5, h, 0.7, this.pearl, -21.8 + i * 1.9, h / 2, -17); }
    for (let i = 0; i < 13; i++) { const a = i / 12 * Math.PI, f = this.box(0.14, 2.6, 0.12, this.copper, Math.cos(a) * 3.6, 5 + Math.sin(a) * 3.6, -16.5); f.rotation.z = a - Math.PI / 2; }
    // The ever-flame: a floating ember inside turning rings
    this.put(new THREE.CylinderGeometry(1.4, 1.9, 0.5, 6), this.pearl, 0, 0.25, 3); this.put(new THREE.CylinderGeometry(1.45, 1.45, 0.06, 6), this.teal, 0, 0.52, 3); this.obstacles.push({ x: 0, z: 3, r: 1.8, h: 0.8 });
    this.ember = this.put(new THREE.OctahedronGeometry(0.55, 1), lit('#ffb36b'), 0, 2.4, 3); this.rings = [1.1, 1.45, 1.8].map(r => this.put(new THREE.TorusGeometry(r, 0.045, 6, 40), this.copper, 0, 2.4, 3)); this.light(0, 2.6, 3, 40, 20, '#ffb36b');
    for (const a of [0.8, 2.35, 3.95, 5.5]) { const b = this.put(new THREE.CapsuleGeometry(0.34, 2.4, 4, 10).rotateZ(1.571).scale(1, 0.7, 1), this.pearl, Math.cos(a) * 4.8, 0.32, 3 + Math.sin(a) * 4.8, -a + 1.571); this.obstacles.push({ x: b.position.x, z: b.position.z, r: 0.7, h: 0.6 }); }
    this.plinth(-14.5, -15.8, 13, 0.9); this.plinth(-21.6, -8, 0.9, 11);
    // Bell trial ring
    this.put(new THREE.RingGeometry(5.1, 5.3, 6).rotateX(-Math.PI / 2), this.teal, 15, 0.03, -9); this.put(new THREE.CircleGeometry(5.1, 6).rotateX(-Math.PI / 2), this.slate, 15, 0.02, -9);
    // Gate to the launch rooms at the end of the pier
    for (const s of [-1, 1]) { const f = this.box(0.35, 5, 0.9, this.pearl, s * 2.9, 2.4, 32); f.rotation.z = s * 0.16; }
    this.put(new THREE.RingGeometry(1.7, 1.85, 6), this.copper, 0, 2.1, 33.6, Math.PI); this.put(new THREE.CircleGeometry(1.7, 6), new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: 0.45, side: THREE.DoubleSide }), 0, 2.1, 33.6);
    this.light(-15, 6, -9, 30, 24); this.light(15, 6, -9, 30, 24, TEAL); this.light(0, 3, 31, 16, 12, TEAL);
    this.spots = [{ x: 0, z: 31, r: 5, kind: 'ferry', label: 'Go to your launch room' }, { x: 15, z: -9, r: 3, kind: 'trial', label: 'Start the bell trial' }];
  }
  update(dt, time, hour, storm, focus) {
    super.update(dt, time, 12, 0, focus); this.skyU.top.value.set('#5fa9b8'); this.skyU.low.value.set('#f7dcc6'); this.scene.fog.color.set('#f7dcc6'); this.scene.fog.near = 60; this.scene.fog.far = 420;
    this.sun.intensity = 1.9; this.sun.color.set('#ffe2c4'); this.hemi.intensity = 1.15; this.hemi.color.set('#e8f4f4'); this.rings.forEach((r, i) => r.rotation.set(time * (0.3 + i * 0.12), time * (0.5 - i * 0.2), 0)); this.ember.position.y = 2.4 + Math.sin(time * 1.3) * 0.1;
  }
}

// A private six-sided room with the riser at one end. You choose one thing to carry, then step in.
export class LaunchRoom extends Station {
  build() {
    this.kit(); this.tide = -9; this.buildSea(); this.buildSky(); this.sea.visible = this.dome.visible = false; this.sun.castShadow = false;
    const R = 9; this.bounds = (x, z) => { const l = Math.hypot(x, z), m = 6.9; return l > m ? [x * m / l, z * m / l] : [x, z]; }; this.inside = (x, z) => Math.hypot(x, z) < 7.5;
    this.put(new THREE.CylinderGeometry(R, R, 0.3, 6), this.slate, 0, -0.15, 0); this.put(new THREE.CylinderGeometry(R, R, 0.3, 6), this.slate, 0, 7.4, 0, 0, false);
    for (const [r, m] of [[6.6, this.copper], [3.2, this.teal]]) this.put(new THREE.RingGeometry(r, r + 0.07, 6).rotateX(-Math.PI / 2), m, 0, 0.015, 0);
    for (let i = 0; i < 6; i++) { // walls of leaning shells
      const a = i / 6 * 6.283 + 0.5236, d = R * 0.866, sx = Math.sin(a), sz = Math.cos(a);
      for (let k = -2; k <= 2; k++) { const x = sx * d + sz * k * 1.78, z = sz * d - sx * k * 1.78, p = this.box(1.6, 7.4, 0.3, this.pearl, x, 3.6, z, a); p.rotation.order = 'YXZ'; p.rotation.x = 0.05; if (k < 2) this.box(0.06, 6, 0.06, k % 2 ? this.warm : this.teal, sx * (d - 0.12) + sz * (k + 0.5) * 1.78, 3.4, sz * (d - 0.12) - sx * (k + 0.5) * 1.78, a); }
    }
    this.put(new THREE.TorusGeometry(3.4, 0.08, 6, 6).rotateX(Math.PI / 2), this.warm, 0, 7.1, 0); this.put(new THREE.TorusGeometry(4.6, 0.14, 6, 6).rotateX(Math.PI / 2), this.copper, 0, 6.9, 0);
    // The riser: six tall petals around a hexagonal plate, the front pair folded open
    const z0 = -5.2; this.put(new THREE.CylinderGeometry(1.5, 1.75, 0.12, 6), this.copper, 0, 0.06, z0); this.put(new THREE.CylinderGeometry(1.3, 1.3, 0.05, 6), this.pearl, 0, 0.13, z0);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 6.283 + 0.5236, front = Math.cos(a) > 0.3, g = new THREE.Group(), k = front ? 0.42 : 1, s = new THREE.Shape(); g.position.set(Math.sin(a) * 1.55, 0, z0 + Math.cos(a) * 1.55); g.rotation.set(front ? 1.25 : 0.1, a, 0, 'YXZ'); this.root.add(g);
      s.moveTo(-0.72, 0); s.quadraticCurveTo(-0.95, 2.6, 0, 5.4); s.quadraticCurveTo(0.95, 2.6, 0.72, 0); const leaf = new THREE.Mesh(new THREE.ShapeGeometry(s, 10), this.glass); leaf.scale.y = k; g.add(leaf);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s.getPoints(10).map(p => new THREE.Vector3(p.x, p.y * k, 0))), 24, 0.05, 5), this.copper));
    }
    this.beam = this.put(new THREE.CylinderGeometry(1.1, 1.3, 7.2, 6, 1, true), new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }), 0, 3.6, z0, 0, false);
    this.obstacles.push({ x: -1.75, z: z0 - 0.3, r: 0.3, h: 5 }, { x: 1.75, z: z0 - 0.3, r: 0.3, h: 5 });
    this.plinth(-5.6, 0.5, 0.9, 5.2); this.obstacles.push(...[-1.6, -0.2, 1.2, 2.4].map(z => ({ x: -5.7, z, r: 0.6, h: 0.9 })));
    // A long seat and a coat rail on the other side
    this.put(new THREE.CapsuleGeometry(0.4, 3.2, 4, 10).rotateX(1.571).scale(1, 0.7, 1), this.pearl, 5.8, 0.4, 0.8); this.obstacles.push(...[-0.6, 0.8, 2.2].map(z => ({ x: 5.8, z, r: 0.6, h: 0.7 })));
    this.put(new THREE.TorusGeometry(1.1, 0.05, 6, 30, Math.PI), this.copper, 6.7, 1.6, 0.8, 1.571); for (let i = 0; i < 3; i++) this.put(new THREE.CylinderGeometry(0.13, 0.36, 1.1, 7), M(['#a3452c', '#4f6a5c', '#54506e'][i]), 6.6, 1.75, 0.2 + i * 0.6);
    this.light(0, 5.5, 1, 45, 18); this.light(0, 3, z0, 26, 11, TEAL); this.spots = [{ x: 0, z: z0, r: 2.4, kind: 'riser', label: 'Step into the riser' }];
  }
  update(dt, time, hour, storm, focus) { super.update(dt, time, 12, 0, focus); this.scene.fog.near = 60; this.scene.fog.far = 300; this.sun.intensity = 0.5; this.sun.color.set('#fff'); this.hemi.intensity = 0.8; this.hemi.color.set('#eef6f6'); this.beam.material.opacity = 0.13 + Math.sin(time * 2) * 0.04; }
}
