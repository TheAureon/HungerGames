// Opens the built page, checks the interface and controls, then fast-forwards whole matches with nobody at the keys.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = 'file://' + fileURLToPath(new URL('../dist/index.html', import.meta.url)), shots = process.env.SHOTS;
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const open = async (o = {}) => { const p = await b.newPage({ viewport: { width: 1000, height: 640 }, ...o }); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && p.errs.push(m.text())); await p.route(/googleapis/, r => r.abort()); await p.goto(url); return p; };
const snap = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });

async function controls() {
  const p = await open(); await p.waitForTimeout(1500); await snap(p, 'menu');
  await p.click('#practice'); await p.waitForTimeout(1200);
  const r = await p.evaluate(() => { // step the real game by hand: move, strike, take, guard
    const g = window.__game, P = g.player, d = g.actors.find(a => a.dummy), out = {}; const run = (s, i) => { for (let t = 0; t < s; t += 1 / 60) g.step(1 / 60, i); };
    const z = P.z; run(0.5, { x: 0, z: 1 }); out.moved = P.z - z;
    const k = g.pickups.find(k => k.it.id === 'boathook'); P.x = k.x; P.z = k.z; P.y = k.y; g.interact(); out.took = P.slots.some(s => s?.id === 'boathook'); P.sel = P.slots.findIndex(s => s?.id === 'boathook');
    P.x = d.x; P.z = d.z + 2.5; P.y = d.y; P.yaw = 0; g.act(P); run(0.8, { face: 0 }); out.hit = d.max - d.hp;
    P.slots[5] = { id: 'sling', n: 3 }; P.sel = 5; P.z = d.z + 5; P.x = d.x; const h = d.hp; g.act(P, new window.__ew.THREE.Vector3(d.x, d.y + 1.2, d.z)); run(1.2, { face: 0 }); out.shot = h - d.hp; out.ammo = P.slots[5].n;
    g.practice = false; P.hp = 100; P.food = P.water = 100; P.x = d.x; P.z = d.z + 2; P.yaw = 0; g.over = true; run(0.5, { guard: true, face: 0 }); g.hurt(P, 20, d, { kind: 'melee' }); out.guarded = 100 - P.hp; g.practice = true; g.startTrial(); for (let i = 0; i < 900 && g.trial; i++) { g.step(1 / 60, {}); g.actors.filter(a => a.bell).forEach(b => g.hurt(b, 5, P, {})); } out.trial = !g.trial;
    P.food = 20; P.slots[4] = { id: 'fruit', n: 2 }; P.sel = 4; run(1, {}); g.act(P); out.food = P.food; P.x = 0; P.z = 31; out.ferry = g.nearest()?.kind; P.z = 12; g.camYaw = P.yaw = 0; return out; });
  console.log('controls', JSON.stringify(r)); assert(r.moved > 1.5); assert(r.took); assert(r.hit > 15); assert(r.shot > 15); assert.equal(r.ammo, 2); assert(r.guarded > 0 && r.guarded < 10); assert(r.food > 50); assert(r.trial); assert.equal(r.ferry, 'ferry');
  await p.waitForTimeout(400); await snap(p, 'practice'); assert.deepEqual(p.errs, []); await p.close();
}
async function match(i) {
  const p = await open({ viewport: { width: 500, height: 320 } });
  const r = await p.evaluate(seed => { const E = window.__ew; E.menu(); let end = null; const outs = []; const g = new E.Game(E.scene, { seed }, (e, d) => { if (e === 'end') end = d.winner?.name || 'nobody'; if (e === 'out') outs.push([Math.round(g.time), d.by ? (d.by.beast ? 'beast' : 'fight') : d.cause, d.who.isPlayer ? 'P' : '']); }); g.headless = true; g.player.crouch = true;
    let bad = 0; for (let t = 0; t < 1100 && !g.over; t += 1 / 30) { g.step(1 / 30, {}); for (const a of g.actors) if (!Number.isFinite(a.x + a.y + a.z + a.hp)) bad++; } const r = { end, time: Math.round(g.time), bad, out90: 16 - outs.filter(o => o[0] < 90).length, outs: outs.map(o => o.join(' ')).join(', ') }; g.dispose(); return r; }, 1000 + i * 77);
  console.log('match', i, JSON.stringify(r)); assert(r.end, 'match must end'); assert(r.time > 400 && r.out90 >= 10, 'matches should not burn out early'); assert.equal(r.bad, 0); assert.deepEqual(p.errs, []); await p.close();
}
async function live() { // the real page, played with real keys, and pictures along the way
  const p = await open(); await p.click('#play'); await p.waitForTimeout(1200); await snap(p, 'launch'); assert.equal(await p.evaluate(() => window.__game.mode), 'launch');
  await p.evaluate(() => { const P = window.__game.player; P.x = -4.6; P.z = -0.6; }); await p.waitForTimeout(150); await p.keyboard.press('KeyE'); const got = await p.evaluate(() => window.__game.player.slots.find(s => s)?.id); assert(got, 'an item can be chosen');
  await p.evaluate(() => { const P = window.__game.player; P.x = 0; P.z = -4; }); await p.waitForTimeout(150); await p.keyboard.press('KeyE'); await p.waitForFunction(() => window.__game.mode === 'match'); assert.equal(await p.evaluate(() => window.__game.player.slots[3]?.id), got, 'the item comes along');
  for (const [t, n] of [[0.6, 'ride1'], [4.5, 'ride2'], [7.2, 'ride3']]) { await p.evaluate(t => window.__ew.ride(t), t); await p.waitForTimeout(250); await snap(p, n); assert(await p.evaluate(() => window.__game.time === 0 && window.__game.count === 6), 'the match waits for the ride'); }
  await p.evaluate(() => window.__ew.ride(8.95)); await p.waitForFunction(() => !window.__ew.ride()); assert(!await p.isVisible('#ride')); await p.waitForTimeout(1000); await snap(p, 'start');
  await p.evaluate(() => { const g = window.__game; g.count = 0.01; g.player.max = g.player.hp = 1e5; g.player.slots[0] = { id: 'maul', n: 1 }; }); await p.waitForTimeout(500);
  const z = await p.evaluate(() => [window.__game.player.x, window.__game.player.z]); await p.keyboard.down('KeyW'); await p.waitForTimeout(1800); await p.keyboard.up('KeyW');
  const y = await p.evaluate(() => [window.__game.player.x, window.__game.player.z]); assert(Math.hypot(z[0] - y[0], z[1] - y[1]) > 1.5, 'W moves the player');
  const jumpTo = (t, n) => p.evaluate(t => { const g = window.__game; while (g.time < t && !g.over) g.step(1 / 30, {}); const P = g.player, q = g.alive().filter(a => a !== P)[0]; if (q) { P.x = q.x + 3; P.z = q.z + 4; P.y = q.y; g.camYaw = P.yaw = Math.atan2(P.x - q.x, P.z - q.z); } }, t).then(() => p.waitForTimeout(700)).then(() => snap(p, n));
  await jumpTo(30, 'day'); await jumpTo(150, 'fog'); await jumpTo(200, 'storm'); await jumpTo(272, 'beasts');
  await p.evaluate(() => { const g = window.__game; g.actors = g.actors.filter(a => a.isPlayer); }); await p.keyboard.press('KeyF'); await p.keyboard.press('KeyC');
  const s = await p.evaluate(() => { const g = window.__game, P = g.player, t = g.world.thickets[0]; P.x = t.x; P.z = t.z; const o = { crouch: P.crouch, lit: g.lit, hidden: g.hidden(P) }; g.blaze = null; P.sinceHit = 99; P.tired = 50; P.y = g.world.height(P.x, P.z); P.depth = 0; g.rest(); o.rest = g.resting; g.wake(P); g.actors = [P]; return o; }); assert.deepEqual(s, { crouch: true, lit: false, hidden: true, rest: true });
  await p.evaluate(() => { const g = window.__game, P = g.player; g.lit = true; P.crouch = false; g.fire('blaze'); g.blaze.front = 60; P.x = g.blaze.x * 40; P.z = g.blaze.z * 40; P.y = g.world.height(P.x, P.z); g.camYaw = P.yaw = Math.atan2(-g.blaze.x, -g.blaze.z); }); await p.waitForTimeout(700); await snap(p, 'blaze');
  await p.evaluate(() => { const g = window.__game; g.player.hp = 1; g.hurt(g.player, 999, null, { cause: 'the tide' }); }); await p.waitForSelector('#end:not([hidden])'); await snap(p, 'end'); await p.click('#home'); assert.deepEqual(p.errs, []); await p.close();
}
async function phone() {
  const p = await open({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }); await p.waitForTimeout(500); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await snap(p, 'phone-menu');
  await p.tap('#play'); await p.waitForTimeout(700); await snap(p, 'phone-launch'); await p.evaluate(() => window.__game.on('rise')); await p.waitForFunction(() => window.__ew.ride()); await p.tap('#ride'); await p.waitForTimeout(1200); assert(await p.isVisible('#stick')); await snap(p, 'phone'); assert.deepEqual(p.errs, []); await p.close();
}
const res = await Promise.allSettled([controls(), live(), phone(), match(1), match(2), match(3)]); await b.close();
const bad = res.filter(r => r.status === 'rejected'); bad.forEach(r => console.error(r.reason)); console.log(bad.length ? `${bad.length} failed` : 'All checks passed'); process.exit(bad.length ? 1 : 0);
