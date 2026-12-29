// The island: terrain, sea, plants, sky and weather. A new seed makes a new island.
import * as THREE from 'three';

export const SIZE = 400, SEG = 160, SUMMIT = 23;
const CELL = SIZE / SEG, N = SEG + 1;

export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function makeNoise(rng) {
  const g = Array.from({ length: 4096 }, rng);
  const at = (x, y) => g[((x & 63) * 64 + (y & 63)) & 4095];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = smooth(0, 1, x - xi), v = smooth(0, 1, y - yi);
    return lerp(lerp(at(xi, yi), at(xi + 1, yi), u), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), u), v) * 2 - 1;
  };
}

// [hour, sky top, horizon, sunlight, sun strength, ambient strength]
const SKY = [
  [0, '#1b1838', '#4a3560', '#a9a4ff', 0.7, 0.75],
  [5, '#2c2350', '#8a4f72', '#c5a6ff', 0.7, 0.8],
  [7, '#6d86b8', '#ffb9a0', '#ffd0a8', 1.9, 1.2],
  [12, '#3fa3b5', '#ffe3c2', '#fff2dc', 2.9, 1.6],
  [17, '#5a86a8', '#ffbf8c', '#ffd09a', 2.3, 1.35],
  [19.5, '#5b3566', '#ff7d62', '#ff9a70', 1.4, 1.0],
  [21.5, '#231c42', '#5c3a66', '#aaa2ff', 0.7, 0.8],
  [24, '#1b1838', '#4a3560', '#a9a4ff', 0.7, 0.75],
].map(k => [k[0], new THREE.Color(k[1]), new THREE.Color(k[2]), new THREE.Color(k[3]), k[4], k[5]]);

export class World {
  constructor(scene, seed) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.rng = makeRng(seed);
    this.tide = 0;
    this.obstacles = [];
    this.springs = [];
    this.tideU = { value: 0 };
    this.timeU = { value: 0 };
    this.buildTerrain();
    this.buildSea();
    this.buildSky();
    this.buildTower();
    this.buildPlants();
    this.buildRain();
  }

  buildTerrain() {
    const noise = makeNoise(this.rng), H = this.heights = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2, r = Math.hypot(x, z);
      const shore = 150 + 17 * noise(x / 60 + 9, z / 60 + 4), q = r / shore;
      let h = q < 1 ? 25 * Math.pow(1 - q, 0.88) : -(q - 1) * 34;
      h += (noise(x / 26, z / 26) * 2.4 + noise(x / 9, z / 9) * 0.5) * smooth(1.1, 0.75, q);
      const step = Math.floor(h / 4.5) * 4.5;               // soft terraces
      h = lerp(h, step + 4.5 * smooth(0.45, 1, (h - step) / 4.5), 0.65 * smooth(0, 3, h));
      H[j * N + i] = lerp(SUMMIT, Math.min(h, SUMMIT + 1), smooth(17, 34, r));
    }
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2);
    const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    const sand = new THREE.Color('#e8b89a'), moss = new THREE.Color('#c9694f'), rock = new THREE.Color('#7a3f56'), crown = new THREE.Color('#e9a45c'), mix = new THREE.Color();
    for (let k = 0; k < p.count; k++) {
      const h = H[k], x = p.getX(k), z = p.getZ(k);
      p.setY(k, h);
      const n = noise(x / 14 + 30, z / 14) * 0.5 + 0.5, slope = Math.abs(this.height(x + 2, z) - h) + Math.abs(this.height(x, z + 2) - h);
      c.copy(sand).lerp(moss, smooth(1.2, 4, h)).lerp(mix.copy(crown), smooth(13, 21, h) * 0.75 + n * 0.15).lerp(rock, smooth(1.1, 2.6, slope) * 0.85);
      c.multiplyScalar(0.88 + n * 0.2);
      c.toArray(col, k * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
    mat.onBeforeCompile = s => {                             // wet sand and foam follow the tide
      s.uniforms.uTide = this.tideU; s.uniforms.uTime = this.timeU;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform float uTide,uTime;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float d=vW.y-uTide-.16*sin(uTime*.9+vW.x*.12+vW.z*.1);
          diffuseColor.rgb*=mix(.62,1.,smoothstep(.1,1.3,d));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.97,.9),smoothstep(.2,.1,abs(d-.12)));`);
    };
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    this.root.add(m);
  }

  // Height on the same triangles that are drawn, so feet touch the ground.
  height(x, z) {
    const fx = clamp((x + SIZE / 2) / CELL, 0, SEG - 0.001), fz = clamp((z + SIZE / 2) / CELL, 0, SEG - 0.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, H = this.heights, k = j * N + i;
    const a = H[k], b = H[k + N], c = H[k + N + 1], d = H[k + 1];
    return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
  }

  buildSea() {
    const g = this.seaGeo = new THREE.PlaneGeometry(900, 900, 56, 56).rotateX(-Math.PI / 2);
    this.sea = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#1f8f8a', flatShading: true, roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.86 }));
    this.root.add(this.sea);
  }

  buildSky() {
    this.skyU = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, disc: { value: 1 } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(480, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 top,low,sun;uniform float disc;
        void main(){vec3 n=normalize(d);vec3 c=mix(low,top,smoothstep(-.02,.55,n.y));float s=dot(n,sun);
        c+=disc*(vec3(1.,.8,.55)*pow(max(s,0.),24.)*.35+vec3(1.,.95,.85)*smoothstep(.9965,.9975,s));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        }`,
    }));
    this.root.add(this.dome);
    this.hemi = new THREE.HemisphereLight('#fff', '#a0566a', 1);
    this.sun = new THREE.DirectionalLight('#fff', 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1536, 1536);
    Object.assign(this.sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 220 });
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05;
    this.root.add(this.hemi, this.sun, this.sun.target);
    this.scene.fog = new THREE.Fog('#fff', 60, 330);
  }

  // The Great Lamp: a leaning tower that lights up when someone wins.
  buildTower() {
    const g = this.tower = new THREE.Group(), stone = new THREE.MeshStandardMaterial({ color: '#f1d9c0', flatShading: true }), dark = new THREE.MeshStandardMaterial({ color: '#5a2f48', flatShading: true });
    let y = 0;
    for (let i = 0; i < 7; i++) {
      const r = 4 - i * 0.33, m = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.3, r, 3.4, 9), i % 2 ? dark : stone);
      m.position.set(i * i * 0.05, y + 1.7, 0); m.rotation.z = -i * 0.018; m.rotation.y = i * 0.3; y += 3.3;
      m.castShadow = m.receiveShadow = true; g.add(m);
    }
    this.lampMat = new THREE.MeshStandardMaterial({ color: '#6f8f92', emissive: '#ffb347', emissiveIntensity: 0, flatShading: true });
    const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3, 1), this.lampMat); lamp.position.set(2.6, y + 1.6, 0);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.6, 9), dark); cap.position.set(2.7, y + 4.6, 0); cap.castShadow = true;
    g.add(lamp, cap); g.position.y = SUMMIT; this.root.add(g);
    this.obstacles.push({ x: 0, z: 0, r: 4.1, h: 26 });
  }

  scatter(count, minH, maxH, gap, fn) {
    for (let n = 0, tries = 0; n < count && tries < count * 14; tries++) {
      const a = this.rng() * 6.283, r = 27 + Math.sqrt(this.rng()) * 128, x = Math.cos(a) * r, z = Math.sin(a) * r, h = this.height(x, z);
      if (h < minH || h > maxH || (gap && this.obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + gap))) continue;
      fn(x, h, z, n++);
    }
  }

  instanced(geo, color, items, shadow = true) {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#fff', flatShading: true, side: THREE.DoubleSide }), items.length);
    const o = new THREE.Object3D(), c = new THREE.Color(), base = new THREE.Color(color);
    items.forEach((it, i) => {
      o.position.set(it.x, it.y, it.z); o.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0); o.scale.set(it.sx, it.sy, it.sz ?? it.sx); o.updateMatrix();
      m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(it.c || base).multiplyScalar(0.85 + this.rng() * 0.3));
    });
    m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false;
    this.root.add(m);
    return m;
  }

  buildPlants() {
    const R = this.rng, trunks = [], discs = [], cols = [], reeds = [], shells = [];
    // Freshwater springs first, so nothing grows in them.
    this.scatter(7, 3, 20, 8, (x, h, z) => {
      if (this.springs.some(s => Math.hypot(s.x - x, s.z - z) < 30)) return;
      this.springs.push({ x, y: h, z }); this.obstacles.push({ x, z, r: 0, h: 0, keep: 4 });
    });
    this.springs.push({ x: -13, y: SUMMIT, z: 11 });
    const poolMat = new THREE.MeshStandardMaterial({ color: '#8ff0e6', emissive: '#2aa79c', emissiveIntensity: 0.5, roughness: 0.2 });
    for (const s of this.springs) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(2.1, 12).rotateX(-Math.PI / 2), poolMat); p.position.set(s.x, s.y + 0.22, s.z); this.root.add(p);
      for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283; shells.push({ x: s.x + Math.cos(a) * 2.3, y: s.y + 0.05, z: s.z + Math.sin(a) * 2.3, sx: 0.5 + R() * 0.3, sy: 0.4 + R() * 0.3, ry: a, c: '#f3dcc8' }); }
    }
    // Parasol trees: a leaning trunk under stacked discs.
    const leaf = ['#f0a63c', '#e8574c', '#d9447a', '#f6c65b'];
    this.scatter(190, 1.6, 22, 3.4, (x, h, z) => {
      const s = 0.75 + R() * 0.8, H = 6.5 * s, ry = R() * 6.283, c = leaf[(R() * 4) | 0];
      trunks.push({ x, y: h - 0.3, z, sx: s, sy: s, ry });
      const n = 2 + (R() * 2 | 0);
      for (let i = 0; i < n; i++) discs.push({ x: x + Math.cos(i * 2.4 + ry) * s * 0.9 * i, y: h + H - i * 1.25 * s, z: z + Math.sin(i * 2.4 + ry) * s * 0.9 * i, sx: s * (3 - i * 0.55), sy: s * 1.1, rx: (R() - 0.5) * 0.25, rz: (R() - 0.5) * 0.25, ry, c });
      this.obstacles.push({ x, z, r: 0.42 * s, h: H });
    });
    // Basalt columns in clumps, for cover.
    this.scatter(42, 1.5, 21, 5, (x, h, z) => {
      for (let i = 0, n = 3 + (R() * 5 | 0); i < n; i++) {
        const px = x + (R() - 0.5) * 4, pz = z + (R() - 0.5) * 4, r = 0.7 + R() * 0.6, H = 1.4 + R() * 3.6, y = this.height(px, pz);
        cols.push({ x: px, y: y + H / 2 - 0.4, z: pz, sx: r, sy: H, ry: R() }); this.obstacles.push({ x: px, z: pz, r: r * 0.95, h: H - 0.4 });
      }
    });
    this.scatter(2400, 1.2, 22.8, 0, (x, h, z) => reeds.push({ x, y: h + 0.35, z, sx: 0.5 + R() * 0.7, sy: 0.6 + R() * 1.1, ry: R() * 6, rx: (R() - 0.5) * 0.4, rz: (R() - 0.5) * 0.4, c: R() < 0.12 ? '#ffd7e0' : R() < 0.5 ? '#e08a4a' : '#b94a55' }));
    this.obstacles = this.obstacles.filter(o => !o.keep);
    const trunk = new THREE.CylinderGeometry(0.2, 0.48, 6.6, 6, 3).translate(0, 3.3, 0);
    const disc = new THREE.ConeGeometry(1, 0.75, 9, 1).translate(0, 0.2, 0);
    this.instanced(trunk, '#6b3a4e', trunks); this.instanced(disc, '#f0a63c', discs);
    this.instanced(new THREE.CylinderGeometry(1, 1.06, 1, 6), '#5d4560', cols);
    this.instanced(new THREE.ConeGeometry(0.16, 1, 3), '#c96', reeds, false);
    this.instanced(new THREE.DodecahedronGeometry(1), '#f3dcc8', shells);
  }

  buildRain() {
    const n = 700, a = new Float32Array(n * 6); this.drops = Array.from({ length: n }, () => [Math.random() * 44 - 22, Math.random() * 22, Math.random() * 44 - 22]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#d5e8ff', transparent: true, opacity: 0.45 }));
    this.rain.frustumCulled = false; this.rain.visible = false; this.root.add(this.rain);
  }

  // hour 0-24, storm 0-1, focus = where the camera looks
  update(dt, time, hour, storm, focus, flash = 0) {
    this.timeU.value = time; this.tideU.value = this.tide; this.sea.position.y = this.tide;
    const p = this.seaGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 0.07 + time) * 0.14 + Math.cos(p.getZ(i) * 0.09 + time * 0.8) * 0.14);
    p.needsUpdate = true;
    let k = 0; while (SKY[k + 1][0] < hour) k++;
    const A = SKY[k], B = SKY[k + 1], t = (hour - A[0]) / (B[0] - A[0]), grey = this._g ||= new THREE.Color('#4b4a63');
    this.skyU.top.value.copy(A[1]).lerp(B[1], t).lerp(grey, storm * 0.7);
    this.skyU.low.value.copy(A[2]).lerp(B[2], t).lerp(grey, storm * 0.6);
    this.scene.fog.color.copy(this.skyU.low.value);
    this.scene.fog.near = lerp(60, 14, storm); this.scene.fog.far = lerp(330, 130, storm);
    const day = hour > 6 && hour < 20.5, a = day ? (hour - 6) / 14.5 * Math.PI : ((hour + 24 - 20.5) % 24) / 9.5 * Math.PI;
    const s = this.skyU.sun.value.set(Math.cos(a), Math.max(0.28, Math.sin(a)), 0.45).normalize();
    this.skyU.disc.value = 1 - storm;
    this.sun.color.copy(A[3]).lerp(B[3], t); this.sun.intensity = lerp(A[4], B[4], t) * (1 - storm * 0.55) + flash * 5;
    this.hemi.intensity = lerp(A[5], B[5], t) * (1 - storm * 0.15) + flash * 2; this.hemi.color.copy(this.skyU.low.value).lerp(this._w ||= new THREE.Color('#fff'), 0.5);
    this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(s, 100);
    this.dome.position.copy(focus);
    this.rain.visible = storm > 0.1;
    if (this.rain.visible) {
      const r = this.rain.geometry.attributes.position; this.rain.position.set(focus.x, focus.y - 6, focus.z); this.rain.material.opacity = 0.45 * storm;
      this.drops.forEach((d, i) => { d[1] -= dt * 30; if (d[1] < 0) d[1] += 22; r.setXYZ(i * 2, d[0], d[1], d[2]); r.setXYZ(i * 2 + 1, d[0] + 0.12, d[1] + 0.9, d[2]); });
      r.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); if (o.isInstancedMesh) o.dispose(); });
    this.sun.shadow.map?.dispose();
  }
}
