// The way in: a wooden lift is winched up an old stone well, out of the dark and into daylight.
import * as THREE from 'three';
import { makeRng } from './world.js';

export const RIDE = 9;                                      // seconds
const TOP = 46, R = 2.3;
export class Ascent {
  constructor() {
    const s = this.scene = new THREE.Scene(), rng = makeRng(7); s.background = new THREE.Color('#050706'); s.fog = new THREE.Fog('#050706', 4, 34);
    const M = c => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 1 }), wood = M('#6a4c33'), iron = M('#3a3b3a');
    const rows = 74, per = 15, stones = new THREE.InstancedMesh(new THREE.BoxGeometry(0.94, 0.6, 0.5), M('#fff'), rows * per), o = new THREE.Object3D(), c = new THREE.Color();
    for (let j = 0, i = 0; j < rows; j++) for (let k = 0; k < per; k++, i++) {
      const a = (k + (j % 2) / 2) / per * 6.283, r = R + 0.25 - rng() * 0.13; o.position.set(Math.cos(a) * r, j * 0.64 - 1, Math.sin(a) * r); o.rotation.set(0, -a + 1.571, (rng() - 0.5) * 0.05); o.updateMatrix(); stones.setMatrixAt(i, o.matrix);
      stones.setColorAt(i, c.set(rng() < 0.12 + j / rows * 0.4 ? '#4f6340' : rng() < 0.5 ? '#6b6d69' : '#575650').multiplyScalar(0.75 + rng() * 0.4));
    }
    s.add(stones); const back = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.4, R + 0.4, TOP + 6, 15, 1, true), new THREE.MeshBasicMaterial({ color: '#080a09', side: THREE.BackSide })); back.position.y = TOP / 2; s.add(back);
    // Roots hang in near the surface
    for (let i = 0; i < 16; i++) { const a = rng() * 6.283, l = 1 + rng() * 2.4, m = new THREE.Mesh(new THREE.ConeGeometry(0.06, l, 4).rotateX(Math.PI), M('#4a3a2a')); m.position.set(Math.cos(a) * (R - 0.2), TOP - 2 - rng() * 13, Math.sin(a) * (R - 0.2)); m.rotation.set(rng() * 0.5 - 0.25, 0, rng() * 0.5 - 0.25); s.add(m); }
    const sky = new THREE.Mesh(new THREE.CircleGeometry(R + 0.3, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#dfe6dc', fog: false })); sky.position.y = TOP; s.add(sky);
    const day = new THREE.PointLight('#dfe9e4', 160, 26, 1.4); day.position.y = TOP - 2; s.add(day, new THREE.HemisphereLight('#9fb0a8', '#2a2018', 0.25));
    // The lift: planks, a rail, and a rope running up to the light
    const L = this.lift = new THREE.Group(); s.add(L); const add = (g, m, x, y, z) => { const b = new THREE.Mesh(g, m); b.position.set(x, y, z); L.add(b); return b; };
    for (let i = -3; i <= 3; i++) add(new THREE.BoxGeometry(0.46, 0.1, 2 * Math.sqrt(3.6 - (i * 0.5) ** 2)), wood, i * 0.5, 0, 0);
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785, x = Math.cos(a) * 1.45, z = Math.sin(a) * 1.45; add(new THREE.BoxGeometry(0.12, 1.1, 0.12), wood, x, 0.55, z); const rope = add(new THREE.CylinderGeometry(0.025, 0.025, 1, 4), iron, 0, 0, 0), p = new THREE.Vector3(x, 1.1, z), q = new THREE.Vector3(0, 4.6, 0), d = q.clone().sub(p); rope.position.copy(p).addScaledVector(d, 0.5); rope.scale.y = d.length(); rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); }
    add(new THREE.BoxGeometry(2.05, 0.09, 0.09), wood, 0, 1.05, -1.03); add(new THREE.CylinderGeometry(0.035, 0.035, TOP, 5), iron, 0, 4.6 + TOP / 2, 0);
    add(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: '#ffd08a' }), 0.85, 1.35, -1.03); this.lamp = new THREE.PointLight('#ffa557', 14, 11, 1.5); this.lamp.position.set(0.8, 1.6, -0.8); L.add(this.lamp);
  }
  // t runs from 0 to 1. Returns how white the screen should be.
  pose(cam, t, time) {
    const k = Math.max(0, (t - 0.1) / 0.9), up = k * k * (3 - 2 * k) * 0.35 + k * k * 0.65, y = up * (TOP - 3.4), sway = Math.sin(time * 1.7) * 0.03 * (1 - t * 0.5);
    this.lift.position.y = y; this.lift.rotation.set(sway * 0.5, 0, sway); this.lamp.intensity = 14 + Math.sin(time * 12) * 1.5;
    const look = Math.min(1, Math.max(0, (t - 0.12) / 0.3)), tilt = 0.05 + look * look * (3 - 2 * look) * 1.02;
    cam.position.set(sway * 2, y + 1.65 + Math.sin(time * 5) * 0.008, 0.75); cam.rotation.set(tilt, 0, sway * 0.8, 'YXZ'); return Math.min(1, Math.max(0, (t - 0.86) / 0.13));
  }
}
