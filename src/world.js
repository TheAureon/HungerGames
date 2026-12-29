// The moor: terrain, water, trees, sky and weather. A new seed makes a new moor. Hall, below, is the ferry house.
import * as THREE from 'three';

export const SIZE = 400, SEG = 160, SUMMIT = 13;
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
  [0, '#05080d', '#101a20', '#8fb4c9', 0.5, 0.34],
  [5, '#0a1219', '#1f2c33', '#8fb4c9', 0.45, 0.4],
  [7, '#53636b', '#a3988a', '#ffd9b0', 1.7, 1.4],
  [12, '#6f8388', '#a9b3ab', '#fff0d8', 2.6, 1.9],
  [17, '#5d6c74', '#a59a86', '#ffdcae', 2.1, 1.6],
  [19.5, '#2e3440', '#7d4c38', '#ff9a62', 0.9, 0.7],
  [21, '#0a1017', '#1b272e', '#8fb4c9', 0.5, 0.38],
  [24, '#05080d', '#101a20', '#8fb4c9', 0.5, 0.34],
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
    this.thickets = [];
    this.spots = [];
    this.mist = 0;
    this.timeU = { value: 0 };
    this.build();
    this.buildRain();
  }
  build() {
    this.buildTerrain();
    this.buildSea();
    this.buildSky();
    this.buildTower();
    this.buildPlants();
  }

  buildTerrain() {
    const noise = makeNoise(this.rng), H = this.heights = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2, r = Math.hypot(x, z);
      const shore = 158 + 18 * noise(x / 60 + 9, z / 60 + 4), q = r / shore;
      let h = lerp(-9, 5, smooth(1.16, 0.84, q)) + (noise(x / 40, z / 40) * 5.5 + noise(x / 15, z / 15) * 1.5 + noise(x / 6, z / 6) * 0.3) * smooth(1.12, 0.8, q);
      H[j * N + i] = lerp(SUMMIT, h, smooth(15, 46, r));
    }
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2);
    const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    const sand = new THREE.Color('#3d372e'), moss = new THREE.Color('#4a5238'), rock = new THREE.Color('#585a5c'), crown = new THREE.Color('#5c4658'), mix = new THREE.Color();
    for (let k = 0; k < p.count; k++) {
      const h = H[k], x = p.getX(k), z = p.getZ(k);
      p.setY(k, h);
      const n = noise(x / 14 + 30, z / 14) * 0.5 + 0.5, slope = Math.abs(this.height(x + 2, z) - h) + Math.abs(this.height(x, z + 2) - h);
      c.copy(sand).lerp(moss, smooth(0.4, 2.2, h)).lerp(mix.copy(crown), smooth(0.5, 0.8, n) * 0.8).lerp(rock, smooth(1.3, 2.6, slope) * 0.85);
      c.multiplyScalar(0.88 + n * 0.2);
      c.toArray(col, k * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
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
    this.sea = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#15252a', flatShading: true, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.92 }));
    this.root.add(this.sea);
  }

  buildSky() {
    this.skyU = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, disc: { value: 1 } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(480, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 top,low,sun;uniform float disc;
        void main(){vec3 n=normalize(d);vec3 c=mix(low,top,smoothstep(-.02,.55,n.y));float s=dot(n,sun);
        c+=disc*(vec3(.9,.8,.65)*pow(max(s,0.),30.)*.22+vec3(.9,.9,.85)*smoothstep(.9985,.9992,s)*.6);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        }`,
    }));
    this.root.add(this.dome);
    this.hemi = new THREE.HemisphereLight('#fff', '#3a3a30', 1);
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
    const g = this.tower = new THREE.Group(), stone = new THREE.MeshStandardMaterial({ color: '#8b8c86', flatShading: true }), dark = new THREE.MeshStandardMaterial({ color: '#4d5250', flatShading: true });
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
      const a = this.rng() * 6.283, r = 20 + Math.sqrt(this.rng()) * 138, x = Math.cos(a) * r, z = Math.sin(a) * r, h = this.height(x, z);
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
    const R = this.rng, bark = [], scars = [], crowns = [], stones = [], heath = [], ferns = [], shells = [], caps = [];
    this.scatter(9, 1.2, 9, 0, (x, h, z) => { if (!this.springs.some(s => Math.hypot(s.x - x, s.z - z) < 38)) this.springs.push({ x, y: h, z }); });
    this.springs.push({ x: -11, y: SUMMIT, z: 9 });
    const pool = new THREE.MeshStandardMaterial({ color: '#8fc7c4', emissive: '#2c6f73', emissiveIntensity: 0.6, roughness: 0.2 });
    for (const s of this.springs) {
      this.obstacles.push({ x: s.x, z: s.z, r: 0, h: 0, keep: 1 });
      const p = new THREE.Mesh(new THREE.CircleGeometry(1.8, 12).rotateX(-Math.PI / 2), pool); p.position.set(s.x, s.y + 0.25, s.z); this.root.add(p);
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, x = s.x + Math.cos(a) * 2, z = s.z + Math.sin(a) * 2; shells.push({ x, y: this.height(x, z) + 0.05, z, sx: 0.4 + R() * 0.3, sy: 0.4 + R() * 0.25, ry: a }); }
    }
    // Weeping palebarks: tall, pale, leaning trunks with dark hanging crowns.
    this.scatter(330, 0.7, 14, 3, (x, h, z) => {
      const s = 0.8 + R() * 0.75, ry = R() * 6.283, H = 15 * s, tilt = (R() - 0.5) * 0.12;
      bark.push({ x, y: h - 0.4, z, sx: s, sy: s, ry, rx: tilt, rz: tilt });
      for (let i = 0; i < 4; i++) scars.push({ x, y: h + (1.2 + i * 2.1 + R()) * s, z, sx: s * (0.56 - i * 0.05), sy: 0.16 + R() * 0.2, ry });
      const n = 3 + (R() * 2 | 0);
      for (let i = 0; i < n; i++) { const a = ry + i * 2.3, q = i ? 1.9 * s : 0; crowns.push({ x: x + Math.cos(a) * q, y: h + H - i * 1.7 * s, z: z + Math.sin(a) * q, sx: s * (2.9 - i * 0.2), sy: s * (4.4 + R() * 2), ry: a, c: ['#26352f', '#2f3f33', '#3a3a2c', '#243038'][(R() * 4) | 0] }); }
      this.obstacles.push({ x, z, r: 0.5 * s, h: H });
    });
    // Standing stones and boulders, for cover.
    this.scatter(48, 0.8, 13, 4, (x, h, z) => { for (let i = 0, n = 1 + (R() * 4 | 0); i < n; i++) { const px = x + (R() - 0.5) * 5, pz = z + (R() - 0.5) * 5, r = 0.6 + R() * 0.7, H = 1.2 + R() * 2.8, y = this.height(px, pz); stones.push({ x: px, y: y + H / 2 - 0.4, z: pz, sx: r, sy: H, sz: r * 0.75, ry: R() * 6, rx: (R() - 0.5) * 0.3, rz: (R() - 0.5) * 0.3 }); this.obstacles.push({ x: px, z: pz, r: r * 0.85, h: H - 0.4 }); } });
    // Thickets hide anyone crouching inside.
    const frond = (x, z, k) => ferns.push({ x, y: this.height(x, z) - 0.05, z, sx: k, sy: k * (0.8 + R() * 0.4), ry: R() * 6.283, c: ['#4d5a36', '#6b5130', '#3e4c34', '#7a4a2c'][(R() * 4) | 0] });
    this.scatter(95, 0.8, 13, 2, (x, h, z) => { const r = 2.4 + R() * 1.8; this.thickets.push({ x, z, r }); for (let i = 0; i < r * r * 2.6; i++) { const a = R() * 6.283, q = Math.sqrt(R()) * r; frond(x + Math.cos(a) * q, z + Math.sin(a) * q, 1.1 + R() * 0.6); } });
    this.scatter(1300, 0.6, 13.5, 0, (x, h, z) => frond(x, z, 0.5 + R() * 0.6));
    this.scatter(9000, 0.4, 13.5, 0, (x, h, z) => heath.push({ x, y: h - 0.03, z, sx: 0.7 + R() * 0.7, sy: 0.5 + R() * 0.8, ry: R() * 6, c: R() < 0.3 ? '#75506e' : R() < 0.5 ? '#6a6440' : '#46502f' }));
    this.scatter(260, 0.6, 13, 0, (x, h, z) => caps.push({ x, y: h + 0.1, z, sx: 0.08 + R() * 0.12, sy: 0.08 + R() * 0.1, c: '#8fd9c0' }));
    this.obstacles = this.obstacles.filter(o => !o.keep);
    // A tuft is a few crossed blades; a fern is a ring of arching fronds.
    const fan = (n, w, l, droop) => { const v = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283, c = Math.cos(a), t = Math.sin(a), m = l * 0.55, e = l; const P = (r, y, k) => [c * r - t * k, y, t * r + c * k]; const A = P(0, 0, 0), B = P(m, m * droop[0], w), C = P(m, m * droop[0], -w), D = P(e, e * droop[1], 0); v.push(...A, ...B, ...C, ...B, ...D, ...C); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => [0, 1, 0][i % 3]), 3)); return g; };
    this.instanced(new THREE.CylinderGeometry(0.2, 0.56, 15, 7, 4).translate(0, 7.5, 0), '#a9a698', bark); this.instanced(new THREE.CylinderGeometry(1, 1, 1, 7, 1, true), '#33302c', scars, false);
    this.instanced(new THREE.LatheGeometry([[0, 0.42], [0.55, 0.3], [0.95, -0.1], [1, -0.55], [0.8, -0.8]].map(p => new THREE.Vector2(...p)), 9), '#26352f', crowns);
    this.instanced(new THREE.CylinderGeometry(0.72, 1, 1, 5), '#5b5e5e', stones); this.instanced(new THREE.DodecahedronGeometry(1), '#6d706c', shells);
    this.instanced(fan(7, 0.13, 1.05, [1, 0.62]), '#4d5a36', ferns, false); this.instanced(fan(4, 0.05, 0.42, [2.1, 1.7]), '#46502f', heath, false);
    for (const m of this.root.children.slice(-2)) { m.material.flatShading = false; m.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); }; }
    const glowing = this.instanced(new THREE.SphereGeometry(1, 6, 4), '#8fd9c0', caps, false); glowing.material.emissive.set('#4fae98'); glowing.material.emissiveIntensity = 0.7;
  }

  // 0 in the open, 1 inside a thicket
  cover(x, z) { return this.thickets.some(t => Math.hypot(t.x - x, t.z - z) < t.r) ? 1 : 0; }

  buildRain() {
    const n = 700, a = new Float32Array(n * 6); this.drops = Array.from({ length: n }, () => [Math.random() * 44 - 22, Math.random() * 22, Math.random() * 44 - 22]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#d5e8ff', transparent: true, opacity: 0.45 }));
    this.rain.frustumCulled = false; this.rain.visible = false; this.root.add(this.rain);
  }

  // hour 0-24, storm 0-1, focus = where the camera looks
  update(dt, time, hour, storm, focus, flash = 0) {
    this.timeU.value = time; this.sea.position.y = this.tide;
    const p = this.seaGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 0.07 + time) * 0.14 + Math.cos(p.getZ(i) * 0.09 + time * 0.8) * 0.14);
    p.needsUpdate = true;
    const day0 = hour > 6 && hour < 20.5; let k = 0; while (SKY[k + 1][0] < hour) k++;
    const A = SKY[k], B = SKY[k + 1], t = (hour - A[0]) / (B[0] - A[0]), grey = this._g ||= new THREE.Color('#1c2429');
    this.skyU.top.value.copy(A[1]).lerp(B[1], t).lerp(grey, storm * 0.7);
    this.skyU.low.value.copy(A[2]).lerp(B[2], t).lerp(grey, storm * 0.6);
    this.scene.fog.color.copy(this.skyU.low.value);
    this.scene.fog.near = lerp(lerp(10, 5, storm), 1, this.mist); this.scene.fog.far = lerp(lerp(day0 ? 150 : 95, 80, storm), 26, this.mist);
    const day = hour > 6 && hour < 20.5, a = day ? (hour - 6) / 14.5 * Math.PI : ((hour + 24 - 20.5) % 24) / 9.5 * Math.PI;
    const s = this.skyU.sun.value.set(Math.cos(a), Math.max(0.28, Math.sin(a)), 0.45).normalize();
    this.skyU.disc.value = 1 - storm;
    this.sun.color.copy(A[3]).lerp(B[3], t); this.sun.intensity = lerp(A[4], B[4], t) * (1 - storm * 0.55) + flash * 6;
    this.hemi.intensity = lerp(A[5], B[5], t) * (1 - storm * 0.15) + flash * 2.5; this.hemi.color.copy(this.skyU.low.value).lerp(this._w ||= new THREE.Color('#fff'), 0.5);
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

// The ferry house: a timber hall on stilts where castaways wait and practise. It opens onto a jetty.
export class Hall extends World {
  height() { return 0; }
  cover() { return 0; }
  build() {
    this.tide = -1.4; this.buildSea(); this.buildSky(); this.bounds = (x, z) => z > 17.4 ? [clamp(x, -2.6, 2.6), Math.min(z, 34)] : [clamp(x, -22.4, 22.4), Math.max(z, -16.4)];
    const M = (c, e = 0) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, emissive: c, emissiveIntensity: e }), oak = M('#5a4433'), pale = M('#7a6047'), dark = M('#33291f'), stone = M('#66686a');
    const box = (w, h, d, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; this.root.add(o); return o; };
    for (let i = 0; i < 23; i++) box(1.94, 0.2, 35, i % 3 ? oak : pale, -22 + i * 2, -0.1, 0);
    for (let i = 0; i < 14; i++) box(6.4, 0.18, 1.1, i % 2 ? oak : pale, 0, -0.1, 18.6 + i * 1.2);
    for (const s of [-1, 1]) { for (let y = 0; y < 6; y++) box(0.35, 0.94, 35, y % 2 ? oak : dark, s * 23, 0.5 + y * 0.97, 0); for (let i = 0; i < 6; i++) box(17.5, 0.94, 0.35, i % 2 ? dark : oak, s * 14.3, 0.5 + i * 0.97, 17.6); }
    for (let y = 0; y < 6; y++) box(46, 0.94, 0.35, y % 2 ? oak : dark, 0, 0.5 + y * 0.97, -17.3);
    for (let i = 0; i < 5; i++) { const z = -14 + i * 7; for (const s of [-1, 1]) { box(0.55, 9, 0.55, dark, s * 9, 4.5, z); this.obstacles.push({ x: s * 9, z, r: 0.42, h: 9 }); const b = box(15.5, 0.4, 0.45, dark, s * 15.6, 7.6, z); b.rotation.z = -s * 0.24; const c = box(9.6, 0.4, 0.45, dark, s * 4.6, 10.6, z); c.rotation.z = -s * 0.3; } box(18.5, 0.4, 0.4, oak, 0, 8.8, z); }
    // Hearth in the middle, with benches
    const h = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 0.6, 9), stone); h.position.set(0, 0.3, 3); this.root.add(h); this.obstacles.push({ x: 0, z: 3, r: 1.8, h: 0.8 });
    this.hearth = []; for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.5, 5), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ffb347' : '#ff7a35' })); f.position.set(Math.cos(i * 1.3) * 0.5, 1.2, 3 + Math.sin(i * 1.3) * 0.5); this.root.add(f); this.hearth.push(f); }
    for (const a of [0.8, 2.35, 3.95, 5.5]) box(3, 0.45, 0.7, pale, Math.cos(a) * 4.6, 0.25, 3 + Math.sin(a) * 4.6, -a + 1.57);
    const light = (x, y, z, i, d) => { const l = new THREE.PointLight('#ffa557', i, d, 1.5); l.position.set(x, y, z); this.root.add(l); return l; }; this.fireLight = light(0, 3, 3, 70, 30); light(-15, 5, -9, 45, 24); light(15, 5, -9, 45, 24); light(0, 3.5, 27, 22, 16);
    for (const [x, y, z] of [[-15, 5, -9], [15, 5, -9], [2.7, 3.5, 27]]) { const l = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: '#ffd08a' })); l.position.set(x, y, z); this.root.add(l); if (z > 20) box(0.18, 3.6, 0.18, dark, x + 0.35, 1.7, z); }
    // Weapon benches, trial ring, boat
    box(13, 0.7, 0.9, dark, -14.5, 0.35, -15.8); box(0.9, 0.7, 11, dark, -21.6, 0.35, -8);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; box(2.7, 0.14, 0.18, pale, 15 + Math.cos(a) * 5.2, 0.07, -9 + Math.sin(a) * 5.2, -a + 1.57); }
    const boat = this.boat = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 5, 0, 6.283, 1.57, 1.57).scale(2.2, 1.4, 5.5), new THREE.MeshStandardMaterial({ color: '#4a3a2c', flatShading: true, side: THREE.DoubleSide })); boat.position.set(5.2, -0.3, 29); this.root.add(boat);
    this.spots = [{ x: 0, z: 31, r: 5, kind: 'ferry', label: 'Board the ferry' }, { x: 15, z: -9, r: 3, kind: 'trial', label: 'Start the bell trial' }];
    this.lampMat = stone;
  }
  update(dt, time, ...rest) { super.update(dt, time, ...rest); this.hearth.forEach((f, i) => f.scale.y = 0.8 + Math.sin(time * 9 + i * 2) * 0.25); this.fireLight.intensity = 70 + Math.sin(time * 11) * 7; this.boat.position.y = -0.3 + Math.sin(time) * 0.1; }
}
