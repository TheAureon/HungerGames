// Input, camera, interface and saved progress.
import * as THREE from 'three';
import { Game } from './game.js';
import { Ascent, RIDE } from './ascent.js';
import { ITEMS, PERKS, ICONS } from './items.js';
import { clamp, lerp } from './world.js';
import { startAudio, setVolume, setStorm, sfx } from './audio.js';

const $ = id => document.getElementById(id), show = (id, on = true) => { $(id).hidden = !on; };
const KEY = 'emberwake-v1', save = { xp: 0, perks: ['wick', 'packed'], sens: 1, vol: 0.6, q: 2, wins: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* play without saved progress */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* same */ } };
const level = () => 1 + Math.floor(Math.sqrt(save.xp / 60));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.1, 1000), lamp = new THREE.PointLight('#ffac55', 0, 16, 1.6); scene.add(lamp);
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, [0, 0.8, 1.35, 2][save.q])); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 74 : 62; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

let game, state = 'menu', watch = null, shake = 0, menuT = 0, touch = false, touchRun = false, ended = false, timers = {};
let ascent = null, ride = 0, creak = 0;
const keys = new Set(), move = { x: 0, z: 0 }; let atkHeld = false, guardHeld = false, jump = false;
const camPos = new THREE.Vector3(), look = new THREE.Vector3(), focus = new THREE.Vector3(), ray = new THREE.Vector3();

function newGame(o) { game?.dispose(); watch = null; ended = false; endRide(); keys.clear(); atkHeld = guardHeld = false; move.x = move.z = 0; game = new Game(scene, { seed: Math.random() * 1e9 | 0, ...o }, onEvent); window.__game = game; }
// The lift ride before a match. Any key or tap skips it.
function endRide() { if (!ride) return; ride = 0; $('hud').style.visibility = $('touch').style.visibility = ''; show('ride', false); $('white').style.opacity = 0; }
function beginRide() { if (calm) return; ascent ||= new Ascent(); ride = 0.0001; creak = 0; $('hud').style.visibility = $('touch').style.visibility = 'hidden'; $('rideT').textContent = touch ? 'Tap to skip' : 'Press space to skip'; show('ride'); }
// mode: 'hall' to walk the Concourse, 'launch' for the room before a match, 'match' for the match
function start(mode, carry) {
  const practice = mode !== 'match'; document.body.classList.toggle('bright', mode === 'hall');
  startAudio(); setVolume(save.vol); sfx('click'); newGame({ perks: practice ? [] : save.perks, mode, carry }); state = 'play'; ['menu', 'end', 'pause', 'watch'].forEach(i => show(i, false)); show('hud'); show('touch', touch); show('sky', !practice); show('aim'); $('feed').textContent = ''; $('count').textContent = practice ? '' : '6';
  if (!practice) beginRide();
  if (mode === 'hall') banner('The Concourse. Try the weapons, then take the pier to your launch room'); if (mode === 'launch') banner('Choose one thing to carry, then step into the riser'); lock();
}
function menu() { state = 'menu'; document.exitPointerLock?.(); newGame({ mode: 'menu' }); ['hud', 'touch', 'end', 'pause'].forEach(i => show(i, false)); show('menu'); drawMenu(); }
function lock() { if (!touch) { try { $('view').requestPointerLock()?.catch?.(() => {}); } catch { /* look still works without the lock */ } } }
function pause(on) { if (on && state === 'play') { state = 'pause'; $('p-title').textContent = 'Paused'; show('quit'); show('pause'); document.exitPointerLock?.(); atkHeld = guardHeld = false; keys.clear(); } else if (!on && state === 'pause') { state = 'play'; show('pause', false); lock(); } else if (!on) show('pause', false); }

function drawMenu() {
  const L = level(), a = 60 * (L - 1) ** 2, b = 60 * L ** 2; $('lvl').textContent = `Level ${L}` + (save.wins ? `, ${save.wins} ${save.wins === 1 ? 'win' : 'wins'}` : ''); $('xpT').textContent = `${save.xp - a} of ${b - a}`; $('xpB').style.width = (save.xp - a) / (b - a) * 100 + '%';
  $('perks').innerHTML = PERKS.map(p => `<button id="perk-${p.id}" aria-pressed="${save.perks.includes(p.id)}" ${p.level > L ? 'disabled' : ''}><b>${p.name}</b>${p.level > L ? `Reach level ${p.level}` : p.text}</button>`).join('');
  PERKS.forEach(p => $('perk-' + p.id).onclick = () => { const i = save.perks.indexOf(p.id); if (i >= 0) save.perks.splice(i, 1); else { save.perks.push(p.id); if (save.perks.length > 2) save.perks.shift(); } store(); drawMenu(); $('perk-' + p.id).focus(); });
}

function fade(id, text, ms) { const e = $(id); e.textContent = text; e.style.opacity = 1; clearTimeout(timers[id]); timers[id] = setTimeout(() => e.style.opacity = 0, ms); }
const banner = t => fade('banner', t, 4200), toast = t => fade('toast', t, 1800);
const view = () => watch || game.player, dist = o => o ? Math.hypot(o.x - view().x, o.z - view().z) : 0;

function onEvent(e, d) {
  if (state === 'menu' || !game && e !== 'sfx') return;
  if (e === 'sfx') sfx(d.name, dist(d.at)); else if (e === 'toast') toast(d); else if (e === 'banner') banner(d);
  else if (e === 'board') setTimeout(() => start('launch'));
  else if (e === 'rise') setTimeout(rise);
  else if (e === 'trial') { const best = d.won && (!save.bells || d.time < save.bells); if (d.won) { if (!save.bells) save.xp += 40; if (best) save.bells = d.time; store(); } sfx(d.won ? 'win' : 'lose'); banner(d.won ? `All 12 bells in ${d.time.toFixed(1)} seconds${best ? ', your best yet' : ''}` : `Out of time with ${d.hits} of 12 bells`); }
  else if (e === 'count') { $('count').textContent = d || ''; sfx(d ? 'tick' : 'go'); }
  else if (e === 'hitmark') { $('aim').classList.add('hit'); clearTimeout(timers.h); timers.h = setTimeout(() => $('aim').classList.remove('hit'), 110); }
  else if (e === 'hurt') { if (d.from) { sfx('hurt'); if (!calm) shake = Math.min(0.5, shake + d.dmg / 60); } $('red').style.opacity = Math.min(1, +$('red').style.opacity + d.dmg / 30); }
  else if (e === 'out') {
    const p = document.createElement('div'); const who = d.who.isPlayer ? 'you' : d.who.name; p.textContent = d.by ? `${d.by.name} put out ${who}` : d.who.isPlayer ? `You were lost to ${d.cause}` : `${who} was lost to ${d.cause}`; p.textContent = p.textContent[0].toUpperCase() + p.textContent.slice(1); if (d.by?.isPlayer || d.who.isPlayer) p.style.color = '#ffc14d'; $('feed').prepend(p); while ($('feed').children.length > 5) $('feed').lastChild.remove(); setTimeout(() => p.remove(), 9000);
    if (d.who.isPlayer) finish(false); else if (watch === d.who) cycle(1);
  } else if (e === 'end') { if (game.player.place === 1) finish(true); else { banner(d.winner ? `${d.winner.name} is the last flame lit` : 'Every flame is out'); if (d.winner) watch = d.winner; } }
}
function finish(won) {
  if (ended) return; ended = true; const p = game.player, g = game, place = won ? 1 : p.place, before = level(), xp = p.kills * 20 + Math.round((16 - place) * 5) + (won ? 60 : 0); save.xp += xp; if (won) save.wins++; store(); sfx(won ? 'win' : 'lose');
  $('e-title').textContent = won ? 'Last flame lit' : 'Your flame is out'; $('e-text').textContent = won ? 'The Great Lamp is burning again, and everyone on the moor can see whose it is.' : p.killer ? `${p.killer.name[0].toUpperCase() + p.killer.name.slice(1)} got you.` : `You were lost to ${p.cause}.`;
  $('e-place').textContent = place; $('e-kills').textContent = p.kills; const t = Math.floor(g.time); $('e-time').textContent = `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`; $('e-xp').textContent = `+${xp} experience` + (level() > before ? `. You reached level ${level()}` : '');
  show('spectate', !won); setTimeout(() => { if (game === g && state === 'play') { state = 'end'; show('end'); show('touch', false); document.exitPointerLock?.(); } }, won ? 3500 : 1800);
}
function cycle(n) { const L = game.alive(); if (!L.length) return; const i = L.indexOf(watch); game.resting = false; watch = L[(i + n + L.length) % L.length]; $('w-name').textContent = watch.name; }

const rise = () => { if (game.mode === 'launch') start('match', game.player.slots.find(s => s)); };
$('play').onclick = $('again').onclick = () => start('launch'); $('practice').onclick = () => start('hall'); $('home').onclick = $('w-leave').onclick = $('quit').onclick = menu; $('resume').onclick = () => pause(false);
$('open-set').onclick = () => { $('p-title').textContent = 'Settings'; show('quit', false); show('pause'); };
$('spectate').onclick = () => { state = 'watch'; show('end', false); show('watch'); show('aim', false); cycle(1); }; $('w-prev').onclick = () => cycle(-1); $('w-next').onclick = () => cycle(1);
for (const [id, k] of [['s-sens', 'sens'], ['s-vol', 'vol'], ['s-q', 'q']]) { $(id).value = save[k]; $(id).oninput = e => { save[k] = +e.target.value; store(); if (k === 'q') resize(); if (k === 'vol') setVolume(save.vol); }; }

$('bag').innerHTML = Array.from({ length: 6 }, (_, i) => `<button id="slot-${i}" aria-label="Slot ${i + 1}"></button>`).join('');
const slot = i => { const p = game.player; if (p.alive && !p.atk) { p.sel = (i + 6) % 6; sfx('click'); } };
for (let i = 0; i < 6; i++) $('slot-' + i).onclick = e => { slot(i); e.currentTarget.blur(); };

// Where the crosshair points, for the sling.
function aimPoint() { cam.getWorldDirection(ray); const p = cam.position.clone(); for (let i = 0; i < 70; i++) { p.addScaledVector(ray, 1); if (i > 5 && p.y < game.world.height(p.x, p.z)) break; if (i > 5 && game.actors.some(a => a.alive && !a.isPlayer && Math.hypot(a.x - p.x, a.z - p.z) < 0.9 && p.y > a.y && p.y < a.y + a.h)) break; } return p; }
const turnCam = (dx, dy) => { game.camYaw -= dx * 0.0023 * save.sens; game.camPitch = clamp(game.camPitch - dy * 0.0021 * save.sens, -1.15, 0.6); };
const locked = () => document.pointerLockElement === $('view');
const wish = () => { let x = move.x, z = move.z; if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1; if (keys.has('KeyA')) x -= 1; if (keys.has('KeyD')) x += 1; const c = Math.cos(game.camYaw), s = Math.sin(game.camYaw); return { x: x * c + z * s, z: z * c - x * s }; };
const dodge = () => { const w = wish(); game.dodge(game.player, w.x, w.z); };

addEventListener('keydown', e => {
  if (e.code === 'Escape') { if (state === 'pause') pause(false); else pause(true); return; }
  if (ride && state === 'play') { if (e.code === 'Space') { e.preventDefault(); endRide(); } return; }
  if (state !== 'play') return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.repeat) return;
  keys.add(e.code); if (e.code === 'Space') jump = true; else if (e.code === 'KeyE') game.interact(); else if (e.code === 'KeyQ') dodge(); else if (e.code === 'KeyG') game.dropHeld(); else if (e.code === 'KeyC') game.crouch(); else if (e.code === 'KeyR') game.rest(); else if (e.code === 'KeyF') { game.lit = !game.lit; sfx('click'); } else if (/^Digit[1-6]$/.test(e.code)) slot(+e.code[5] - 1);
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); atkHeld = guardHeld = false; });
document.addEventListener('pointerlockchange', () => { if (!locked() && state === 'play' && hadLock) pause(true); hadLock = locked(); }); let hadLock = false;
$('view').addEventListener('mousedown', e => { if (state !== 'play' || touch) return; if (!locked()) lock(); if (e.button === 0) atkHeld = true; if (e.button === 2) guardHeld = true; });
addEventListener('mouseup', e => { if (e.button === 0) atkHeld = false; if (e.button === 2) guardHeld = false; });
addEventListener('mousemove', e => { if (state === 'play' && !touch && !ride) turnCam(clamp(e.movementX, -200, 200), clamp(e.movementY, -200, 200)); });
addEventListener('contextmenu', e => e.preventDefault()); addEventListener('wheel', e => { if (state === 'play' && Math.abs(e.deltaY) > 4 && performance.now() - (timers.w || 0) > 90) { timers.w = performance.now(); slot(game.player.sel + Math.sign(e.deltaY)); } }, { passive: true });

// Touch
addEventListener('touchstart', () => { if (!touch) { touch = true; document.body.classList.add('touch'); if (state === 'play') show('touch'); } }, { passive: true });
let lookId = null, lx, ly; $('view').addEventListener('touchstart', e => { const t = e.changedTouches[0]; if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; } }, { passive: true });
$('view').addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === lookId && state === 'play') { turnCam((t.clientX - lx) * 2.4, (t.clientY - ly) * 2.4); lx = t.clientX; ly = t.clientY; } }, { passive: true });
for (const n of ['touchend', 'touchcancel']) $('view').addEventListener(n, e => { for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null; });
const stick = $('stick'), nub = stick.firstChild; const setStick = e => { const r = stick.getBoundingClientRect(); let x = (e.clientX - r.left - 60) / 50, y = (e.clientY - r.top - 60) / 50; const l = Math.hypot(x, y); touchRun = l > 1.25; if (l > 1) { x /= l; y /= l; } move.x = x; move.z = y; nub.style.transform = `translate(${x * 36}px,${y * 36}px)`; };
stick.onpointerdown = e => { stick.setPointerCapture(e.pointerId); setStick(e); }; stick.onpointermove = e => { if (stick.hasPointerCapture(e.pointerId)) setStick(e); }; stick.onpointerup = stick.onpointercancel = () => { move.x = move.z = 0; touchRun = false; nub.style.transform = ''; };
const hold = (id, f) => { $(id).onpointerdown = () => f(true); $(id).onpointerup = $(id).onpointercancel = $(id).onpointerleave = () => f(false); }; hold('t-atk', v => atkHeld = v); hold('t-guard', v => guardHeld = v);
$('t-use').onclick = () => game.interact(); $('t-dodge').onclick = dodge; $('t-jump').onclick = () => jump = true; $('t-crouch').onclick = () => game.crouch(); $('t-rest').onclick = () => game.rest(); $('t-lamp').onclick = () => game.lit = !game.lit; $('t-pause').onclick = () => pause(true);

function drawHud(dt) {
  if (game.mode === 'launch' && game.time > 45) { rise(); return; }
  const p = game.player, v = view(), G = (id, t) => { const e = $(id); if (e._t !== t) { e._t = t; e.innerHTML = t; } };
  G('alive', game.practice ? (game.trial ? `${game.trial.hits} of 12 bells, ${Math.max(0, Math.ceil(game.trial.t))}s` : game.mode === 'launch' ? `Launch in ${Math.max(0, Math.ceil(45 - game.time))}` : 'Concourse') : `${game.alive().length} still lit`);
  for (const k of ['hp', 'stam', 'food', 'water']) $('v-' + k).style.width = clamp(k === 'hp' ? p.hp / p.max * 100 : p[k], 0, 100) + '%';
  $('red').style.opacity = Math.max(p.alive && p.hp < 28 && !game.practice ? 0.4 : 0, $('red').style.opacity - dt * 1.6); show('vitals', p.alive); $('sleep').style.opacity = game.resting ? 0.86 : 0; for (const k of ['v-food', 'v-water']) $(k).closest('div').hidden = game.practice; show('bag', p.alive); show('held', p.alive);
  G('mood', [game.hidden(p) ? 'Hidden' : p.crouch && 'Crouching', !game.lit && 'Lantern shuttered', p.tired > 60 && 'Tired', p.bleed > 0 && 'Bleeding', p.depth > 1.1 && 'Drowning', p.cold ? 'Cold' : p.wet > 0.4 && 'Wet', p.warm && 'Warm', p.food < 25 && 'Hungry', p.water < 25 && 'Thirsty'].filter(Boolean).join(', '));
  p.slots.forEach((s, i) => { const b = $('slot-' + i); G('slot-' + i, `<em>${i + 1}</em>` + (s ? ICONS[s.id] + (ITEMS[s.id].kind !== 'melee' ? `<small>${s.n}</small>` : '') : '')); b.setAttribute('aria-pressed', p.sel === i); });
  const h = p.slots[p.sel], d = h ? ITEMS[h.id] : ITEMS.fists; G('held', d.name + (d.tip ? `<span>${d.tip}</span>` : ''));
  const n = state === 'play' && game.count <= 0 ? game.nearest() : null; show('prompt', !!n); if (n) G('prompt', (touch ? '' : '<kbd>E</kbd>') + n.label);
  if (!game.practice) {
    const H = game.hour | 0, day = game.hour >= 6 && game.hour < 20, A = (day ? (game.hour - 6) / 14 : ((game.hour + 4) % 24) / 10) * Math.PI, o = $('orb'); o.setAttribute('cx', 46 - Math.cos(A) * 36); o.setAttribute('cy', 46 - Math.sin(A) * 36); o.setAttribute('fill', day ? '#e0a04a' : '#b9cdd6');
    G('skyT', game.blaze ? 'Moor fire' : game.stormOn ? 'Storm' : game.fog ? 'Fog' : day ? 'Day' : 'Night'); G('clock', `${H % 12 || 12}:${String((game.hour % 1) * 60 / 10 | 0)}0 ${H < 12 ? 'am' : 'pm'}`);
  }
  const marks = [['N', Math.PI * 0, 1], ['E', -Math.PI / 2, 1], ['S', Math.PI, 1], ['W', Math.PI / 2, 1]], to = (o, s, c) => marks.push([s, Math.atan2(v.x - o.x, v.z - o.z), 0, c]);
  if (game.practice) game.world.spots.forEach(s => to(s, { ferry: 'Launch rooms', trial: 'Bell trial', riser: 'Riser' }[s.kind], '#ffc79a')); else if (Math.hypot(v.x, v.z) > 20) to({ x: 0, z: 0 }, 'Lamp', '#ffc14d'); game.drops?.forEach(c => { if (!c.open) to(c, 'Barrel', '#ff9a78'); });
  if (p.alive && p.perks.includes('ear')) game.actors.forEach(a => { if (a !== p && a.alive && !a.dummy && dist(a) < 38) to(a, '●', a.crab ? '#7fe0dc' : '#ff6b4a'); });
  for (const m of marks) if (m[2] && marks.some(o => !o[2] && Math.abs(Math.atan2(Math.sin(o[1] - m[1]), Math.cos(o[1] - m[1]))) < 0.32)) m[1] = NaN; // a place name hides the compass letter under it
  const W = $('compass').clientWidth; G('compass', marks.map(([s, a, , c]) => { let q = game.camYaw - a; q = Math.atan2(Math.sin(q), Math.cos(q)); return Math.abs(q) < 1.3 ? `<span style="left:${(W / 2 + q * W / 2.2).toFixed(0)}px;color:${c || 'inherit'}">${s}</span>` : ''; }).join(''));
}

function camera(dt) {
  const G = game, W = G.world;
  if (state === 'menu') { menuT += dt * (calm ? 0 : 0.03); const a = Math.sin(menuT * 2) * 0.35; focus.set(0, 0, 0); cam.position.set(6 + a * 8, 3.6, 16); cam.lookAt(-5.5 + a * 3, 4.6, -6); lamp.intensity = 0; return; }
  const v = view(); if (watch && !calm) G.camYaw += dt * 0.12; if (watch) G.camPitch = lerp(G.camPitch, -0.25, dt);
  focus.set(v.x, v.y, v.z); const y = G.camYaw, pt = G.camPitch, s = watch ? 0 : 0.7, D = watch ? 7 : 4.3; G.focus = v; look.set(v.x + Math.cos(y) * s, v.y + 1.85 - (v.low || 0) * 0.5, v.z - Math.sin(y) * s);
  const fx = -Math.sin(y) * Math.cos(pt), fy = Math.sin(pt), fz = -Math.cos(y) * Math.cos(pt); let d = D;
  for (let i = 1; i <= 12; i++) { const q = i / 12 * D, x = look.x - fx * q, z = look.z - fz * q, Y = look.y - fy * q; if ((W.inside && !W.inside(x, z)) || Y < Math.max(W.height(x, z), W.tide) + 0.35 || W.obstacles.some(o => Math.abs(o.x - x) < 5 && o.r > 0.6 && Math.hypot(o.x - x, o.z - z) < o.r + 0.2 && Y < W.height(o.x, o.z) + o.h)) { d = Math.max(0.9, q - D / 12); break; } }
  G.camD = lerp(G.camD ?? D, d, Math.min(1, dt * (d < (G.camD ?? D) ? 25 : 5))); d = G.camD; camPos.set(look.x - fx * d, look.y - fy * d, look.z - fz * d); shake = Math.max(0, shake - dt * 1.6); if (shake) camPos.add(ray.set(Math.random() - 0.5, Math.random() - 0.5, 0).multiplyScalar(shake * 0.5));
  cam.position.copy(camPos); cam.lookAt(camPos.x + fx * 10, camPos.y + fy * 10, camPos.z + fz * 10);
  lamp.position.set(v.x - Math.cos(y) * 0.6, v.y + 1.5, v.z + Math.sin(y) * 0.6); lamp.intensity = v.alive && (watch || G.lit) ? (G.hour > 19 || G.hour < 7 ? 15 : 4) * (0.4 + 0.6 * v.hp / v.max) : 0;
}

let last = performance.now(), stormSet = -1;
function frame(now) {
  requestAnimationFrame(frame); const real = Math.min(0.1, (now - last) / 1000); last = now; if (document.hidden) return;
  if (ride && state !== 'menu') {
    if (state === 'play') { ride += real; if (ride > creak) { creak = ride + 0.4; sfx('hum'); } }
    $('white').style.opacity = ascent.pose(cam, Math.min(1, ride / RIDE), now / 1000); renderer.render(ascent.scene, cam); if (ride >= RIDE) endRide(); return;
  }
  if (state === 'play' || state === 'watch' || state === 'end') {
    const p = game.player; if (keys.has('ArrowLeft')) game.camYaw += real * 2.2; if (keys.has('ArrowRight')) game.camYaw -= real * 2.2;
    const span = real * (game.resting ? 5 : 1), n = Math.max(1, Math.ceil(span / 0.034)), dt = span / n;
    for (let i = 0; i < n; i++) { const w = state === 'play' ? wish() : { x: 0, z: 0 }; Object.assign(w, { sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') || touchRun, guard: guardHeld && state === 'play', jump }); jump = false; if (w.x || w.z || atkHeld) game.wake(p); if (p.atk || w.guard || atkHeld) w.face = game.camYaw; if (atkHeld && state === 'play' && p.alive && !p.atk) { if (p.slots[p.sel] && ITEMS[p.slots[p.sel].id].kind === 'use') atkHeld = false; game.act(p, aimPoint); } game.step(dt, w); }
    drawHud(real); if (Math.abs(stormSet - game.storm) > 0.1) { stormSet = game.storm; setStorm(stormSet); }
  }
  if (state !== 'pause') { camera(real); game.world.update(real, now / 1000, game.hour, game.storm, focus, calm ? 0 : game.flash); }
  renderer.render(scene, cam);
}
$('ride').onclick = () => { if (state === 'play') { lock(); endRide(); } };
window.__ew = { start, menu, skip: endRide, ride: t => t ? ride = t : ride, state: () => state, Game, scene, THREE }; menu(); requestAnimationFrame(frame);
