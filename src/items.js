// Everything that can sit in the satchel, plus perks.
import * as THREE from 'three';

export const ITEMS = {
  fists: { name: 'Bare hands', kind: 'melee', dmg: 8, reach: 2.2, arc: 0.4, wind: 0.14, cd: 0.42, stam: 5, knock: 3 },
  hook: { name: 'Gutting hook', kind: 'melee', dmg: 15, reach: 2.5, arc: 0.3, wind: 0.13, cd: 0.4, stam: 7, knock: 3, bleed: 0.3, tip: 'Fast, can cause bleeding' },
  boathook: { name: 'Boathook', kind: 'melee', dmg: 21, reach: 4.1, arc: 0.72, wind: 0.26, cd: 0.72, stam: 11, knock: 5, tip: 'Long reach, narrow thrust' },
  maul: { name: 'Anchor maul', kind: 'melee', dmg: 36, reach: 3.1, arc: 0.1, wind: 0.5, cd: 1.15, stam: 20, knock: 13, tip: 'Slow, hits hard' },
  sling: { name: 'Flare sling', kind: 'ranged', dmg: 24, reach: 42, wind: 0.3, cd: 0.85, stam: 8, knock: 4, ammo: 12, tip: 'Needs shot' },
  shot: { name: 'Sling shot', kind: 'ammo', tip: 'Loads into the sling' },
  fruit: { name: 'Saltfruit', kind: 'use', food: 38, water: 8, stack: 5, tip: 'Fills hunger' },
  flask: { name: 'Water flask', kind: 'use', sips: 3, water: 42, tip: 'Refill at a spring' },
  oil: { name: 'Lamp oil', kind: 'use', heal: 45, stack: 4, tip: 'Restores your flame, stops bleeding' },
  kindling: { name: 'Kindling', kind: 'use', fire: true, stack: 3, tip: 'Build a fire for warmth and healing' },
  urchin: { name: 'Urchin trap', kind: 'use', trap: true, stack: 3, tip: 'Hidden spikes for whoever steps on it' },
};
export const WEAPONS = ['hook', 'boathook', 'maul', 'sling'];
export const RANK = { fists: 0, hook: 1, sling: 2, boathook: 3, maul: 3 };

export const PERKS = [
  { id: 'wick', level: 1, name: 'Long wick', text: 'Start with 20 more flame.' },
  { id: 'packed', level: 1, name: 'Packed lunch', text: 'Wash ashore with two saltfruit and a full flask.' },
  { id: 'light', level: 1, name: 'Light feet', text: 'Sprinting and dodging use a third less wind.' },
  { id: 'sealegs', level: 2, name: 'Sea legs', text: 'The sea hurts half as much and you never get cold.' },
  { id: 'heavy', level: 3, name: 'Heavy hand', text: 'Melee hits do 15% more damage.' },
  { id: 'ear', level: 4, name: 'Keen ear', text: 'Nearby castaways show on your compass.' },
];

const S = (d, f = '#fff1dc') => `<svg viewBox="0 0 32 32" aria-hidden="true"><g fill="${f}" stroke="${f}" stroke-linecap="round" stroke-linejoin="round" stroke-width="0">${d}</g></svg>`;
const L = 'fill="none" stroke-width="3.4"';
export const ICONS = {
  hook: S(`<path ${L} d="M8 26 17 15c5-6 9-1 6 3-2 3-5 1-5 1"/>`),
  boathook: S(`<path ${L} d="M5 27 23 9M19 5c5-1 9 3 8 8"/><path d="m22 10 6-6-2 8z"/>`),
  maul: S(`<path ${L} d="M16 28V8M7 9c2 8 16 8 18 0"/><circle cx="16" cy="6" r="3.4"/>`),
  sling: S(`<path ${L} d="M16 28V17M16 17C9 15 8 9 8 5M16 17c7-2 8-8 8-12"/><circle cx="16" cy="8" r="3.2" fill="#ff7a59"/>`),
  shot: S('<circle cx="11" cy="20" r="5"/><circle cx="21" cy="20" r="5"/><circle cx="16" cy="11" r="5"/>', '#ff9a78'),
  fruit: S('<path d="M16 9c8-3 11 4 9 10s-6 9-9 9-7-3-9-9 1-13 9-10z"/><path d="M16 9c0-4 3-6 7-6 0 4-3 6-7 6z" fill="#7fd6a8"/>', '#ff7a70'),
  flask: S('<path d="M12 4h8v5c5 2 7 6 7 10 0 6-5 9-11 9S5 25 5 19c0-4 2-8 7-10z"/>', '#7fe0dc'),
  oil: S('<path d="M16 3c6 7 9 11 9 16a9 9 0 0 1-18 0c0-5 3-9 9-16z"/>', '#ffc14d'),
  kindling: S('<path d="M16 3c1 6 7 7 7 14a7 7 0 0 1-14 0c0-4 3-5 3-8 2 1 3 2 3 4 2-3 2-6 1-10z"/><path stroke-width="3.4" d="m6 28 20-4M6 24l20 4"/>', '#ffab5e'),
  urchin: S(`<path ${L} d="M16 3v26M3 16h26M7 7l18 18M25 7 7 25"/><circle cx="16" cy="16" r="7"/>`, '#d99bf0'),
};

const mat = (c, e = 0) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, emissive: c, emissiveIntensity: e });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o; };

// Held weapons point along +y from the hand.
export function itemMesh(id) {
  const g = new THREE.Group(), wood = mat('#8a5340'), iron = mat('#cfd6da');
  const stick = l => mesh(new THREE.CylinderGeometry(0.05, 0.06, l, 5), wood, 0, l / 2 - 0.3, 0);
  if (id === 'hook') { g.add(stick(0.7)); const h = mesh(new THREE.TorusGeometry(0.26, 0.06, 4, 9, 4), iron, 0.1, 0.62, 0); h.rotation.z = -0.7; g.add(h); }
  else if (id === 'boathook') { g.add(stick(2.7), mesh(new THREE.ConeGeometry(0.1, 0.6, 4), iron, 0, 2.6, 0)); const h = mesh(new THREE.TorusGeometry(0.2, 0.045, 4, 8, 3.4), iron, 0.16, 2.25, 0); h.rotation.z = 2.8; g.add(h); }
  else if (id === 'maul') { g.add(stick(1.7)); const a = mesh(new THREE.TorusGeometry(0.55, 0.12, 5, 9, 3.14), iron, 0, 1.2, 0); g.add(a, mesh(new THREE.BoxGeometry(0.28, 0.5, 0.28), iron, 0, 1.45, 0)); }
  else if (id === 'sling') { g.add(stick(0.7)); const f = mesh(new THREE.TorusGeometry(0.28, 0.06, 4, 8, 3.14), wood, 0, 0.68, 0); f.rotation.z = 3.14; g.add(f, mesh(new THREE.IcosahedronGeometry(0.13), mat('#ff7a59', 0.8), 0, 0.72, 0)); }
  else if (id === 'fruit') g.add(mesh(new THREE.IcosahedronGeometry(0.26, 0), mat('#ff6f66', 0.15), 0, 0.1, 0));
  else if (id === 'flask') g.add(mesh(new THREE.SphereGeometry(0.24, 7, 5), mat('#66d6d0', 0.15), 0, 0.1, 0), mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.2, 6), wood, 0, 0.38, 0));
  else if (id === 'oil') g.add(mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.4, 7), mat('#ffc14d', 0.4), 0, 0.12, 0));
  else if (id === 'kindling') for (let i = 0; i < 3; i++) { const s = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 5), wood, 0, 0.1 + i * 0.05, 0); s.rotation.set(1.57, 0, i * 1.05); g.add(s); }
  else if (id === 'urchin') { const m = mat('#a55fc4', 0.1); g.add(mesh(new THREE.IcosahedronGeometry(0.18), m)); for (let i = 0; i < 9; i++) { const c = mesh(new THREE.ConeGeometry(0.04, 0.45, 4), m); c.rotation.set(i * 0.7, 0, i * 1.9); g.add(c); } }
  else if (id === 'shot') for (let i = 0; i < 3; i++) g.add(mesh(new THREE.IcosahedronGeometry(0.13), mat('#ff7a59', 0.6), (i - 1) * 0.2, 0.05, i % 2 * 0.15));
  return g;
}
