// All sound is synthesised here; there are no audio files.
let ctx, out, sea, wind, vol = 0.6;
export function startAudio() {
  if (ctx) { ctx.resume?.(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    out = ctx.createGain(); out.gain.value = vol; out.connect(ctx.destination);
    sea = noiseLoop(260, 0.05); wind = noiseLoop(900, 0.02);
    const lfo = ctx.createOscillator(), g = ctx.createGain(); lfo.frequency.value = 0.12; g.gain.value = 0.06; lfo.connect(g).connect(sea.gain); lfo.start();
    setInterval(phrase, 7000);
  } catch { ctx = null; }
}
export function setVolume(v) { vol = v; if (out) out.gain.value = v; }
export function setStorm(v) { if (wind) wind.gain.setTargetAtTime(0.02 + v * 0.16, ctx.currentTime, 1); }
let buf;
function noise() {
  if (!buf) { buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ctx.createBufferSource(); s.buffer = buf; return s;
}
function noiseLoop(freq, gain) {
  const s = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.loop = true; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = gain; s.connect(f).connect(g).connect(out); s.start(); return g;
}
function tone(f0, f1, dur, type, gain, when = 0) {
  const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.02, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
function burst(freq, dur, gain) {
  const s = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime; f.type = 'bandpass'; f.frequency.value = freq; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur);
}
// Sparse plucked notes, chosen at random from one scale.
const SCALE = [146.8, 174.6, 196, 233.1, 261.6, 293.7, 349.2];
function phrase() { if (ctx.state !== 'running') return; for (let i = 0, t = 0; i < 4; i++, t += 0.45 + Math.random() * 0.9) { const f = SCALE[Math.random() * 7 | 0]; tone(f, f * 0.998, 2.4, 'triangle', 0.045, t); } }
const FX = {
  hum: () => { const f = 90 + Math.random() * 14; tone(f, f * 1.5, 0.7, 'sine', 0.16); tone(f * 4, f * 6, 0.5, 'triangle', 0.025); },
  swing: () => burst(1500, 0.14, 0.22), hit: () => { burst(500, 0.12, 0.6); tone(160, 60, 0.14, 'square', 0.16); }, block: () => { tone(900, 500, 0.12, 'triangle', 0.3); burst(3000, 0.08, 0.3); },
  parry: () => { tone(1300, 1900, 0.3, 'triangle', 0.3); tone(650, 950, 0.3, 'sine', 0.2); }, hurt: () => { tone(220, 90, 0.2, 'sawtooth', 0.18); burst(300, 0.15, 0.5); }, shoot: () => tone(700, 200, 0.15, 'triangle', 0.25),
  pick: () => { tone(520, 780, 0.09, 'triangle', 0.2); }, open: () => { burst(700, 0.18, 0.4); tone(300, 450, 0.15, 'triangle', 0.15); }, eat: () => burst(900, 0.12, 0.35), heal: () => { tone(400, 600, 0.3, 'sine', 0.2); tone(600, 900, 0.35, 'sine', 0.14, 0.1); },
  out: () => { tone(392, 390, 2.5, 'sine', 0.2); tone(784, 780, 1.8, 'sine', 0.07); }, tide: () => { tone(82, 78, 3, 'sawtooth', 0.12); tone(123, 118, 3, 'triangle', 0.18); }, tick: () => tone(440, 440, 0.12, 'triangle', 0.25), go: () => tone(660, 880, 0.5, 'triangle', 0.3),
  thunder: () => { burst(90, 2, 1.6); burst(180, 1.2, 0.6); }, win: () => [294, 370, 440, 587].forEach((f, i) => tone(f, f, 1.6, 'triangle', 0.2, i * 0.18)), lose: () => [294, 233, 175].forEach((f, i) => tone(f, f * 0.98, 1.6, 'triangle', 0.2, i * 0.3)), click: () => tone(500, 420, 0.06, 'triangle', 0.15),
};
export function sfx(name, dist = 0) { if (ctx && ctx.state === 'running' && dist < 40 && (dist === 0 || Math.random() < 1 - dist / 45)) { try { FX[name]?.(); } catch { /* sound is optional */ } } }
