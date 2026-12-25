/** All sound is synthesised, so the game ships no audio files. */
let ctx: AudioContext | null = null, master: GainNode, noise: AudioBuffer, on = true;
export function initAudio() {
  if (ctx) { if (on) ctx.resume(); return; }
  try { ctx = new AudioContext(); } catch { return; }
  master = ctx.createGain(); master.gain.value = on ? 0.5 : 0; master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; const g = ctx.createGain(); g.gain.value = 0.03; lp.connect(g).connect(master);
  for (const [f, det] of [[55, 0], [65.4, 4], [98, -5], [110, 3]]) { const o = ctx.createOscillator(), a = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; a.gain.value = 0.5; l.frequency.value = 0.03 + Math.random() * 0.06; lg.gain.value = 0.4; l.connect(lg).connect(a.gain); o.connect(a).connect(lp); o.start(); l.start(); }
}
export function setSound(v: boolean) { on = v; if (ctx) master.gain.setTargetAtTime(v ? 0.5 : 0, ctx.currentTime, 0.05); }
export const pauseAudio = () => ctx?.suspend();
export const resumeAudio = () => { if (on) ctx?.resume(); };
function tone(f: number, to: number, t: number, type: OscillatorType, v: number, at = 0) { if (!ctx) return; const s = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + t); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(v, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, s + t); o.connect(g).connect(master); o.start(s); o.stop(s + t + 0.02); }
function hiss(f: number, to: number, t: number, v: number, at = 0) { if (!ctx) return; const s = ctx.currentTime + at, b = ctx.createBufferSource(), l = ctx.createBiquadFilter(), g = ctx.createGain(); b.buffer = noise; b.loop = true; l.type = 'lowpass'; l.frequency.setValueAtTime(f, s); l.frequency.exponentialRampToValueAtTime(to, s + t); g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(0.0001, s + t); b.connect(l).connect(g).connect(master); b.start(s); b.stop(s + t); }
export function sfx(k: string, n = 0) {
  if (!ctx || !on) return;
  switch (k) {
    case 'card': hiss(5200, 1400, 0.07, 0.22); break;
    case 'deal': for (let i = 0; i < Math.min(8, n || 1); i++) hiss(4600, 1500, 0.06, 0.16, i * 0.045); break;
    case 'score': tone(330 * Math.pow(1.122, n), 330 * Math.pow(1.122, n), 0.22, 'triangle', 0.2); break;
    case 'hit': hiss(1800, 90, 0.35, 0.75); tone(130, 42, 0.32, 'sine', 0.7); break;
    case 'big': hiss(3000, 50, 0.9, 1); tone(110, 25, 0.9, 'sine', 0.9); break;
    case 'hurt': tone(170, 60, 0.3, 'sawtooth', 0.28); hiss(900, 100, 0.25, 0.5); break;
    case 'guard': tone(740, 700, 0.18, 'square', 0.05); hiss(6000, 2500, 0.08, 0.2); break;
    case 'heal': [440, 554, 659].forEach((f, i) => tone(f, f, 0.3, 'sine', 0.12, i * 0.06)); break;
    case 'coin': tone(1175, 1175, 0.09, 'sine', 0.13); tone(1568, 1568, 0.22, 'sine', 0.11, 0.06); break;
    case 'tap': tone(420, 330, 0.05, 'sine', 0.1); break;
    case 'deny': tone(150, 110, 0.16, 'square', 0.07); break;
    case 'win': [294, 370, 440, 587].forEach((f, i) => tone(f, f, 0.6, 'triangle', 0.16, i * 0.1)); break;
    case 'dead': [220, 208, 196, 147].forEach((f, i) => tone(f, f * 0.98, 0.9, 'triangle', 0.18, i * 0.28)); break;
  }
}
