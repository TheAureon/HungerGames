// The riser: a six-sided launch shaft. Lights wind up the walls and a petal hatch opens onto daylight.
import * as THREE from 'three';
import { PEARL, COPPER, TEAL, SLATE } from './station.js';

export const RIDE = 9;                                      // seconds
const TOP = 60, R = 2.6;
export class Ascent {
  constructor() {
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color('#0b1416'); s.fog = new THREE.Fog('#0b1416', 6, 46);
    const M = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, ...o }), o = new THREE.Object3D(), c = new THREE.Color(), rows = 40;
    // Overlapping wall shells, six to a ring, each ring turned a little so the shaft twists
    const shell = new THREE.InstancedMesh(new THREE.BoxGeometry(2.9, 1.42, 0.16), M('#fff'), rows * 6), bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.07, 0.07), new THREE.MeshBasicMaterial(), rows * 2);
    for (let j = 0, i = 0; j < rows; j++) for (let k = 0; k < 6; k++, i++) {
      const a = k / 6 * 6.283 + j * 0.05, d = R * 0.94; o.rotation.set(0.09, a, 0, 'YXZ'); o.position.set(Math.sin(a) * d, j * 1.55 - 0.6, Math.cos(a) * d); o.updateMatrix(); shell.setMatrixAt(i, o.matrix); shell.setColorAt(i, c.set((j + k) % 7 === 0 ? COPPER : j % 2 ? PEARL : SLATE));
      if (k === j % 6 || k === (j + 3) % 6) { const n = j * 2 + (k === j % 6 ? 0 : 1); o.position.set(Math.sin(a) * (d - 0.17), j * 1.55 + 0.15, Math.cos(a) * (d - 0.17)); o.rotation.set(0, a, 0.32, 'YXZ'); o.updateMatrix(); bars.setMatrixAt(n, o.matrix); bars.setColorAt(n, c.set(n % 2 ? '#ffc79a' : TEAL)); }
    }
    s.add(shell, bars);
    const sky = new THREE.Mesh(new THREE.CircleGeometry(R + 0.6, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e9efe8', fog: false })); sky.position.y = TOP + 1; s.add(sky);
    this.hatch = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, piv = new THREE.Group(), g = new THREE.BufferGeometry(); piv.position.set(Math.sin(a) * R, TOP, Math.cos(a) * R); piv.rotation.set(0, a, 0, 'YXZ'); g.setAttribute('position', new THREE.Float32BufferAttribute([-1.6, 0, 0, 1.6, 0, 0, 0, 0, -R - 0.05], 3)); piv.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: i % 2 ? '#26353a' : '#1c292d', side: THREE.DoubleSide, fog: false }))); s.add(piv); this.hatch.push(piv); }
    this.day = new THREE.PointLight('#eaf4ee', 0, 34, 1.3); this.day.position.y = TOP - 2; s.add(this.day, new THREE.HemisphereLight('#cfe6e6', '#3a2a22', 0.35));
    // The plate you stand on, with two copper guide ribs
    const L = this.lift = new THREE.Group(); s.add(L); const copper = M(COPPER, { metalness: 0.25 }); L.add(new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 0.14, 6), copper));
    for (const a of [2.35, 3.93]) { const p = [[1.7, 0], [2, 1.4], [1.6, 3], [1.1, 4]].map(([r, y]) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)); L.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 20, 0.05, 6), copper)); }
    this.lamp = new THREE.PointLight('#bff2ec', 22, 14, 1.4); this.lamp.position.set(0, 2.4, 0.3); L.add(this.lamp);
  }
  // t runs from 0 to 1. Returns how white the screen should be.
  pose(cam, t, time) {
    const ease = (a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); }, k = Math.max(0, (t - 0.12) / 0.88), y = k * k * (TOP - 4), open = ease(0.5, 0.78), hum = Math.sin(time * 31) * 0.004 * k;
    this.lift.position.y = y; this.hatch.forEach(p => p.rotation.x = open * 1.6); this.day.intensity = open * 190; const look = ease(0.1, 0.4);
    cam.position.set(hum, y + 1.7, 0.7); cam.rotation.set(0.04 + look * 1.08, 0, look * t * 0.25, 'YXZ'); return Math.min(1, Math.max(0, (t - 0.87) / 0.12));
  }
}
