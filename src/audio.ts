/** All sound is synthesised, so the game ships no audio files. */
let ctx: AudioContext | null = null, master: GainNode, noise: AudioBuffer, on = true;
export function initAudio() {
  if (ctx) { if (on) ctx.resume(); return; }
  try { ctx = new AudioContext(); } catch { return; }
  master = ctx.createGain(); master.gain.value = on ? 0.5 : 0; master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; const g = ctx.createGain(); g.gain.value = 0.05; lp.connect(g).connect(master);
  for (const [f, det] of [[55, 0], [82.4, 4], [110, -5], [164.8, 3]]) { const o = ctx.createOscillator(), a = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; a.gain.value = 0.5; l.frequency.value = 0.03 + Math.random() * 0.06; lg.gain.value = 0.4; l.connect(lg).connect(a.gain); o.connect(a).connect(lp); o.start(); l.start(); }
}
export function setSound(v: boolean) { on = v; if (ctx) master.gain.setTargetAtTime(v ? 0.5 : 0, ctx.currentTime, 0.05); }
export const pauseAudio = () => ctx?.suspend();
export const resumeAudio = () => { if (on) ctx?.resume(); };
function tone(f: number, to: number, t: number, type: OscillatorType, v: number, at = 0) { if (!ctx) return; const s = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + t); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(v, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, s + t); o.connect(g).connect(master); o.start(s); o.stop(s + t + 0.02); }
function hiss(f: number, to: number, t: number, v: number, at = 0) { if (!ctx) return; const s = ctx.currentTime + at, b = ctx.createBufferSource(), l = ctx.createBiquadFilter(), g = ctx.createGain(); b.buffer = noise; b.loop = true; l.type = 'lowpass'; l.frequency.setValueAtTime(f, s); l.frequency.exponentialRampToValueAtTime(to, s + t); g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(0.0001, s + t); b.connect(l).connect(g).connect(master); b.start(s); b.stop(s + t); }
export function sfx(k: string) {
  if (!ctx || !on) return;
  switch (k) {
    case 'tap': tone(520, 420, 0.06, 'sine', 0.12); break;
    case 'deny': tone(150, 110, 0.16, 'square', 0.07); break;
    case 'create': [392, 494, 587, 784].forEach((f, i) => tone(f, f, 0.5, 'sine', 0.13, i * 0.06)); break;
    case 'rule': [196, 247, 294].forEach((f) => tone(f, f * 1.003, 0.8, 'triangle', 0.14)); break;
    case 'bolt': hiss(9000, 300, 0.4, 0.5); break;
    case 'impact': hiss(1400, 60, 1.1, 0.9, 0.55); tone(90, 28, 1, 'sine', 0.8, 0.55); break;
    case 'rumble': hiss(420, 60, 1.4, 0.8); tone(60, 30, 1.2, 'triangle', 0.5); break;
    case 'cataclysm': hiss(5000, 40, 3, 1); tone(120, 22, 2.8, 'sawtooth', 0.4); tone(48, 20, 3, 'sine', 0.9); break;
    case 'omen': tone(233, 233, 0.5, 'triangle', 0.16); tone(220, 208, 0.9, 'triangle', 0.16, 0.2); break;
    case 'level': [262, 330, 392, 523, 659].forEach((f, i) => tone(f, f, 0.8, 'triangle', 0.15, i * 0.09)); break;
    case 'coin': tone(880, 1320, 0.14, 'sine', 0.12); tone(1320, 1320, 0.25, 'sine', 0.1, 0.07); break;
    case 'build': tone(180, 120, 0.08, 'square', 0.09); hiss(2500, 400, 0.09, 0.2); break;
  }
}
