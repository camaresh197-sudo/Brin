import type { Biome, Body, Creature, Ideal, Species } from './types';
import { Rng, clamp } from './rng';

const A = ['ka', 'vo', 'shi', 'or', 'thra', 'mel', 'zu', 'ny', 'qua', 'el', 'dra', 'is', 'ur', 'pha', 'lo', 'gri', 'xe', 'mu', 'sa', 'bel', 'ty', 'oro', 'vesh', 'ilu', 'ghen', 'ami', 'tol', 'ree'];
const M = ['ra', 'li', 'no', 'mi', 'da', 'su', 'ke', 'tha', 'ri', 'vu', 'lo', 'na', 'be', 'zo'];
const Z = ['n', 'th', 'x', 'ra', 'lis', 'mar', 'dun', 'que', 'os', 'ea', 'ion', 'ax', 'um', 'ir', 'esh', 'ova'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const word = (r: Rng, long = 0.4) => cap(r.pick(A) + (r.chance(long) ? r.pick(M) : '') + r.pick(Z)).replace(/(.)\1\1/g, '$1$1');

const EPI: Record<Biome, string[]> = {
  temperate: ['meadow', 'dapple', 'brook', 'thistle', 'dawn', 'hazel', 'clover', 'dusk', 'bramble', 'hollow'], jungle: ['vine', 'canopy', 'fever', 'emerald', 'bright', 'orchid', 'thunder', 'strangler', 'velvet', 'rain'],
  ocean: ['reef', 'tide', 'pearl', 'deep', 'foam', 'brine', 'lantern', 'abyss', 'silver', 'drowned'], tundra: ['frost', 'lichen', 'grey', 'wool', 'drift', 'heather', 'moss', 'long-night', 'steppe', 'horn'],
  ice: ['glass', 'rime', 'pale', 'under-ice', 'hush', 'blizzard', 'aurora', 'slow', 'crevasse', 'snow'], desert: ['dune', 'sun', 'burrow', 'amber', 'salt', 'mirage', 'mesa', 'dust-devil', 'copper', 'thirst'],
  lava: ['ember', 'slag', 'cinder', 'obsidian', 'forge', 'magma', 'ash', 'furnace', 'basalt', 'kiln'], toxic: ['acid', 'spore', 'bile', 'murk', 'sour', 'venom', 'ochre', 'miasma', 'blister', 'swamp'],
  irradiated: ['glow', 'ghost', 'twin', 'flicker', 'mirror', 'neon', 'fission', 'half-life', 'static', 'phantom'], barren: ['dust', 'stone', 'hollow', 'silent'], gas: ['cloud', 'gale', 'halo', 'storm', 'drift', 'cyclone', 'zephyr', 'updraft', 'jetstream', 'sky'],
};
const NOUN: Record<Body, string[]> = {
  quad: ['strider', 'grazer', 'hound', 'ox', 'stalker', 'elk'], serpent: ['wyrm', 'coil', 'eel', 'adder'],
  insect: ['skitter', 'mantis', 'beetle', 'weaver'], bird: ['wing', 'heron', 'screamer', 'kite'],
  fish: ['fin', 'ray', 'singer', 'lurker'], jelly: ['bell', 'veil', 'lantern'], crystal: ['shard', 'golem', 'prism'],
  fungus: ['cap', 'walker', 'puff'], floater: ['drifter', 'balloon', 'whale'], sentient: ['folk'],
};
const FLORA: Record<Biome, string[]> = {
  temperate: ['round', 'conifer', 'bulb'], jungle: ['palm', 'round', 'mushroom'], ocean: ['kelp', 'coral', 'palm'],
  tundra: ['conifer', 'bulb'], ice: ['crystal', 'conifer'], desert: ['cactus', 'palm', 'spire'], lava: ['crystal', 'spire'],
  toxic: ['mushroom', 'bulb', 'spire'], irradiated: ['crystal', 'mushroom', 'coral'], barren: ['spire'], gas: ['bulb', 'kelp'],
};
const FNOUN: Record<string, string> = { round: 'oak', conifer: 'pine', bulb: 'pod', palm: 'frond', mushroom: 'cap', kelp: 'kelp', coral: 'coral', crystal: 'bloom', cactus: 'thorn', spire: 'spire' };
const BODIES: Record<Biome, Body[]> = {
  temperate: ['quad', 'bird', 'quad', 'insect', 'serpent', 'fish'], jungle: ['serpent', 'insect', 'bird', 'quad', 'quad', 'fungus'],
  ocean: ['fish', 'jelly', 'serpent', 'fish', 'bird'], tundra: ['quad', 'quad', 'bird', 'fish'], ice: ['fish', 'quad', 'crystal', 'jelly'],
  desert: ['insect', 'serpent', 'quad', 'bird'], lava: ['crystal', 'crystal', 'insect', 'serpent'], toxic: ['fungus', 'insect', 'jelly', 'fungus'],
  irradiated: ['crystal', 'quad', 'insect', 'jelly', 'fungus'], barren: ['crystal', 'insect'], gas: ['floater', 'jelly', 'floater', 'bird'],
};
const HUES: Record<Biome, [number, number][]> = {
  temperate: [[28, 45], [95, 30], [205, 30]], jungle: [[150, 60], [18, 70], [285, 45]], ocean: [[200, 60], [175, 50], [345, 50]],
  tundra: [[30, 18], [210, 15], [20, 35]], ice: [[200, 35], [220, 30], [180, 30]], desert: [[35, 60], [18, 55], [45, 40]],
  lava: [[12, 65], [0, 15], [30, 70]], toxic: [[68, 55], [95, 45], [300, 30]], irradiated: [[165, 65], [125, 60], [305, 50]],
  barren: [[30, 10], [210, 8]], gas: [[25, 50], [340, 40], [255, 35]],
};

let uid = 0;
const mkId = (r: Rng) => `${(++uid).toString(36)}${Math.floor(r.next() * 1e9).toString(36)}`;

export function makeFlora(r: Rng, biome: Biome): Creature {
  const body = r.pick(FLORA[biome]);
  return {
    id: mkId(r), kind: 'flora', body, biome, seed: r.int(1, 1e9), size: r.range(0.7, 1.4),
    name: cap(`${r.pick(EPI[biome])} ${FNOUN[body]}`),
    note: r.pick(['Flowers once a century.', 'Its roots are a single vast organism.', 'Hums when the wind drops.', 'Edible, regrettably.', 'Turns to follow the brightest star.', 'Closes at the sound of footsteps.', 'Grows only where something has died.']),
  };
}
export function makeFauna(r: Rng, biome: Biome, gravity = 1): Creature {
  const body = r.pick(BODIES[biome]);
  const size = clamp(r.range(0.4, 1.8) / Math.sqrt(gravity), 0.35, 2.4);
  const diet = r.pick(biome === 'lava' || biome === 'barren' ? ['mineral eater', 'heat drinker'] : biome === 'irradiated' ? ['radiation feeder', 'scavenger'] : ['grazer', 'predator', 'scavenger', 'filter feeder', 'omnivore']);
  return {
    id: mkId(r), kind: 'fauna', body, biome, seed: r.int(1, 1e9), size, diet,
    name: cap(`${r.pick(EPI[biome])} ${r.pick(NOUN[body])}`),
    note: `${size > 1.4 ? 'Colossal' : size > 0.9 ? 'Large' : size > 0.6 ? 'Hound-sized' : 'Tiny'} ${diet}. ${r.pick(['Travels in herds.', 'Mates for life.', 'Solitary and patient.', 'Sleeps for years at a time.', 'Surprisingly affectionate.', 'Hunted by almost everything.', 'Navigates by magnetism.', 'Mimics other voices.'])}`,
  };
}
export function makeSpecies(r: Rng, biome: Biome, ideal: Ideal): Species {
  const harsh = ['lava', 'toxic', 'irradiated', 'desert', 'ice'].includes(biome) ? 12 : 0;
  const t = () => clamp(Math.round((r.range(5, 95) + r.range(5, 95)) / 2));
  const s: Species = {
    id: mkId(r), kind: 'sentient', body: 'sentient', biome, seed: r.int(1, 1e9), size: 1, name: word(r), note: '',
    ideal: { ...ideal }, aggression: clamp(t() + harsh), ingenuity: t(), piety: t(), sociability: clamp(t() - harsh / 2),
  };
  s.note = describe(s);
  return s;
}
export function describe(s: Species) {
  const a = s.aggression > 65 ? 'Warlike' : s.aggression < 35 ? 'Gentle' : 'Proud';
  const b = s.ingenuity > 62 ? 'brilliant' : s.ingenuity < 38 ? 'stubborn' : 'curious';
  const c = s.piety > 62 ? 'deeply devout' : s.piety < 38 ? 'sceptical of gods' : 'quietly faithful';
  return `${a}, ${b} and ${c}. ${s.sociability > 60 ? 'Quick to befriend strangers.' : s.sociability < 38 ? 'Trusts no outsiders.' : 'Wary of strangers, loyal to friends.'}`;
}

/* ---------- drawing ---------- */
const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${((h % 360) + 360) % 360},${s}%,${l}%,${a})`;
const f = (n: number) => n.toFixed(1);
const ell = (x: number, y: number, rx: number, ry: number, fill: string, rot = 0) =>
  `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${rot ? ` transform="rotate(${f(rot)} ${f(x)} ${f(y)})"` : ''}/>`;
const path = (d: string, fill: string, stroke = 'none', w = 0) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const eye = (x: number, y: number, r: number, glow?: string) =>
  ell(x, y, r, r, glow || '#fdf6e3') + (glow ? ell(x, y, r * 0.45, r * 0.45, '#fff') : ell(x + r * 0.2, y, r * 0.55, r * 0.6, '#17131c') + ell(x + r * 0.4, y - r * 0.3, r * 0.2, r * 0.2, '#fff'));

/** Side-on (facing right) portrait of any living thing, 200×200 viewBox. */
export function creatureSvg(c: Creature): string {
  const r = new Rng(c.seed);
  const [h0, s0] = r.pick(HUES[c.biome]);
  const h = h0 + r.range(-14, 14), s = s0;
  const L = c.biome === 'ice' || c.biome === 'tundra' ? 68 : c.biome === 'lava' ? 34 : 50;
  const main = hsl(h, s, L), dark = hsl(h - 8, s, L * 0.66), light = hsl(h + 10, s * 0.9, Math.min(88, L * 1.4));
  const acc = hsl(h + r.pick([40, 150, 180, -60]), Math.min(80, s + 25), 60);
  const glow = c.biome === 'irradiated' || c.biome === 'lava' ? hsl(c.biome === 'lava' ? 35 : 150, 95, 65) : undefined;
  let g = '';
  const spots = (x: number, y: number, rx: number, ry: number) => {
    let o = '';
    const stripe = r.chance(0.4);
    for (let i = 0; i < 6; i++) {
      const px = x - rx * 0.7 + (i / 5) * rx * 1.4;
      const lim = Math.sqrt(Math.max(0, 1 - ((px - x) / rx) ** 2)) * ry;
      o += stripe ? path(`M${f(px)} ${f(y - lim * 0.85)}q5 ${f(lim * 0.5)} 0 ${f(lim * 0.9)}`, 'none', glow || dark, 4)
        : ell(px, y + r.range(-0.6, 0.2) * lim, r.range(3, 7), r.range(3, 6), glow || (i % 2 ? dark : acc));
    }
    return o;
  };
  if (c.kind === 'flora') return wrap(flora(String(c.body), r, h, s, glow));
  switch (c.body as Body) {
    case 'quad': {
      const legs = c.biome === 'irradiated' ? 6 : r.pick([4, 4, 4, 6]), lh = r.range(28, 58), by = 160 - lh - 18, bw = r.range(40, 54), bh = r.range(20, 32);
      const furry = c.biome === 'tundra' || c.biome === 'ice' || r.chance(0.2), neck = r.range(10, 48), lw = r.range(8, 14);
      const hx = 96 + bw + r.range(2, 12), hy = by - neck, hr = r.range(14, 20);
      g += path(`M${f(96 - bw + 6)} ${f(by - 4)}q${f(-r.range(14, 34))} ${f(r.range(-34, 10))} ${f(-r.range(10, 26))} ${f(r.range(-10, 30))}`, 'none', dark, r.range(4, 10));
      for (let i = 0; i < legs; i++) {
        const x = 96 - bw * 0.75 + (i / (legs - 1)) * bw * 1.5, back = i % 2;
        g += path(`M${f(x)} ${f(by + 6)}q${f(r.range(-7, 7))} ${f(lh * 0.6)} 0 ${f(168 - by - 8)}`, 'none', back ? dark : main, lw);
      }
      if (furry) for (let i = 0; i < 9; i++) g += ell(96 - bw + 6 + (i * bw * 1.85) / 8, by + bh * 0.55, 10, 15, i % 2 ? main : dark, r.range(-15, 15));
      g += path(`M${f(96 + bw * 0.6)} ${f(by)}L${f(hx)} ${f(hy)}`, 'none', main, hr * 1.35);
      g += ell(96, by, bw, bh, main) + ell(96, by + bh * 0.45, bw * 0.75, bh * 0.45, light) + spots(96, by, bw, bh);
      if (r.chance(0.35)) for (let i = 0; i < 6; i++) { const x = 96 - bw * 0.7 + i * bw * 0.28; g += path(`M${f(x - 6)} ${f(by - bh * 0.72)}l6 -18l6 18z`, acc); }
      const horn = r.int(0, 3);
      if (horn === 1) g += path(`M${f(hx - 4)} ${f(hy - hr * 0.7)}q-4 -24 -22 -28M${f(hx + 4)} ${f(hy - hr * 0.8)}q4 -20 -8 -32`, 'none', light, 5);
      if (horn === 2) g += path(`M${f(hx + 6)} ${f(hy - hr * 0.6)}l12 -30l2 34z`, light);
      if (horn !== 2) g += ell(hx - hr * 0.7, hy - hr * 0.9, 5, r.range(9, 18), dark, -25);
      g += ell(hx, hy, hr, hr * 0.9, main) + ell(hx + hr * 0.8, hy + hr * 0.3, hr * r.range(0.6, 1), hr * 0.5, light);
      g += path(`M${f(hx + hr * 0.7)} ${f(hy + hr * 0.5)}h${f(hr * 0.7)}`, 'none', dark, 2) + eye(hx + hr * 0.25, hy - hr * 0.2, r.range(3.5, 6), glow);
      if (c.biome === 'irradiated') g += path(`M${f(96 + bw * 0.4)} ${f(by - 8)}l10 -34`, 'none', main, 14) + ell(96 + bw * 0.4 + 16, by - 46, 13, 11, main) + eye(96 + bw * 0.4 + 19, by - 48, 4, glow);
      break;
    }
    case 'serpent': {
      const w = r.range(16, 26);
      const d = `M24 150q22 -44 48 -14t46 -12q14 -40 34 -56`;
      if (r.chance(0.5)) for (let i = 0; i < 7; i++) g += path(`M${40 + i * 14} ${f(130 - (i % 2) * 10)}l5 -26l8 24z`, acc);
      g += path(d, 'none', dark, w + 5) + path(d, 'none', main, w) + `<path d="${d}" fill="none" stroke="${glow || light}" stroke-width="${f(w * 0.3)}" stroke-dasharray="2 13" stroke-linecap="round"/>`;
      if (r.chance(0.5)) g += path('M150 74q-30 -34 -22 -52q26 6 34 36z', acc);
      g += ell(160, 62, 22, 16, main, -12) + ell(170, 68, 14, 8, light, -12) + eye(162, 57, 5, glow) + path('M181 66l12 2m-4 -4l4 4l-5 4', 'none', '#e2574c', 2);
      break;
    }
    case 'insect': {
      const wing = r.chance(0.5), n = r.pick([3, 3, 4]);
      for (let i = 0; i < n; i++) { const x = 72 + i * 22, k = r.range(-6, 6); g += path(`M${x} 122q${f(-16 + k)} -26 ${f(-24 + k + i * 8)} 8l-4 36`, 'none', dark, 5) + path(`M${x + 6} 124q18 -20 ${f(18 + i * 6)} 10l4 32`, 'none', main, 5); }
      if (wing) g += ell(76, 76, 42, 15, hsl(h + 180, 50, 78, 0.55), 28) + ell(96, 72, 40, 13, hsl(h + 180, 50, 84, 0.55), 52);
      g += ell(62, 114, 38, r.range(20, 28), main, -8) + spots(62, 112, 36, 20) + ell(108, 114, 18, 16, dark) + ell(136, 108, 18, 16, main);
      g += path('M144 96q8 -26 26 -30M136 94q0 -28 14 -38', 'none', dark, 3) + ell(170, 66, 4, 4, acc) + ell(150, 56, 4, 4, acc);
      g += path('M150 114q18 0 14 14M148 118q10 6 4 16', 'none', light, 4) + eye(142, 104, 7, glow) + (r.chance(0.5) ? eye(131, 99, 4, glow) : '');
      break;
    }
    case 'bird': {
      const leg = r.range(18, 44), y = 160 - leg - 24;
      g += path(`M88 ${f(y + 14)}v${f(leg + 14)}m-8 4h18M106 ${f(y + 14)}v${f(leg + 14)}m-8 4h18`, 'none', acc, 5);
      g += path(`M66 ${f(y)}l-44 ${f(r.range(-20, 20))}l12 18l-14 10l50 -6z`, dark) + ell(96, y, 40, 27, main) + ell(106, y + 9, 26, 16, light);
      g += path(`M112 ${f(y - 8)}q-36 -${f(r.range(24, 62))} -72 -26q18 6 14 16q14 -2 14 10q14 0 20 12z`, acc);
      g += path(`M126 ${f(y - 8)}L140 ${f(y - 38)}`, 'none', main, 18) + ell(142, y - 42, 16, 14, main) + path(`M155 ${f(y - 48)}l${f(r.range(18, 38))} 10l-${f(r.range(18, 34))} 4z`, hsl(40, 85, 58));
      if (r.chance(0.6)) g += path(`M138 ${f(y - 54)}q-6 -24 -22 -24q12 8 10 26M143 ${f(y - 55)}q4 -22 -6 -32q2 16 -2 32`, acc);
      g += eye(146, y - 45, 4.5, glow);
      break;
    }
    case 'fish': {
      const bh = r.range(24, 42);
      g += path(`M50 100l-34 -${f(r.range(22, 38))}q12 34 0 ${f(r.range(54, 72))}z`, acc) + path(`M84 ${f(100 - bh * 0.8)}q10 -34 44 -30l-6 34z`, acc) + path(`M92 ${f(100 + bh * 0.8)}q-4 26 -26 28l4 -34z`, dark);
      g += path(`M42 100Q100 ${f(100 - bh * 1.7)} 172 98Q100 ${f(100 + bh * 1.7)} 42 100z`, main) + path(`M56 106Q104 ${f(100 + bh * 1.4)} 168 101Q100 118 56 106z`, light) + spots(100, 97, 44, bh * 0.7);
      g += path('M112 104q-20 14 -26 30q22 0 36 -26z', acc) + path('M168 101q-10 6 -18 3', 'none', dark, 2.5) + eye(146, 92, 6.5, glow);
      if (r.chance(0.45)) g += path('M150 80q12 -30 28 -18', 'none', dark, 3) + ell(180, 64, 6, 6, hsl(55, 95, 72));
      break;
    }
    case 'jelly': {
      for (let i = 0; i < 8; i++) g += path(`M${50 + i * 14} 96q${f(r.range(-16, 16))} 28 ${f(r.range(-6, 6))} 46t${f(r.range(-14, 14))} ${f(r.range(18, 42))}`, 'none', i % 2 ? hsl(h, s, L, 0.8) : acc, i % 3 ? 3 : 7);
      g += path('M36 100Q38 30 100 30T164 100q-10 10 -21 0q-10 10 -21 0q-10 10 -22 0q-10 10 -21 0q-10 10 -22 0q-10 9 -21 0z', hsl(h, s, L, 0.9)) + path('M54 82Q58 44 96 42Q66 54 64 86z', hsl(h, s, 90, 0.5));
      g += spots(100, 76, 44, 18) + eye(118, 76, 7, glow) + eye(140, 78, 6, glow);
      break;
    }
    case 'crystal': {
      const n = r.int(4, 6);
      g += path('M72 128l-12 40h18zM120 128l14 40h-20z', dark);
      for (let i = 0; i < n; i++) { const x = 60 + i * (80 / (n - 1)), top = r.range(30, 78), w = r.range(12, 18); g += path(`M${f(x)} ${f(top)}l${f(w)} 26l-4 ${f(110 - top)}h-${f(w * 1.5)}l-6 -${f(110 - top)}z`, i % 2 ? main : dark) + path(`M${f(x)} ${f(top)}l${f(w)} 26l-4 ${f(110 - top)}l-10 0z`, light); }
      g += ell(104, 112, 20, 14, '#1c1620') + ell(104, 112, 9, 9, glow || acc) + ell(106, 109, 3, 3, '#fff');
      break;
    }
    case 'fungus': {
      g += path('M84 146l-14 24M100 150v22M116 146l14 24', 'none', dark, 8) + path('M82 88q-10 40 -4 60q22 12 46 0q4 -26 -4 -60z', light);
      g += path(`M30 96Q40 ${f(r.range(22, 48))} 102 ${f(r.range(22, 40))}T172 96q-70 22 -142 0z`, main) + ell(72, 68, 10, 8, acc) + ell(108, 56, 13, 9, acc) + ell(142, 78, 9, 7, acc);
      g += eye(98, 118, 6, glow) + eye(116, 118, 6, glow) + path('M100 134q8 6 16 0', 'none', dark, 3);
      break;
    }
    case 'floater': {
      for (let i = 0; i < 6; i++) g += path(`M${68 + i * 12} 116q${f(r.range(-14, 14))} 26 ${f(r.range(-10, 10))} ${f(r.range(36, 66))}`, 'none', i % 2 ? dark : acc, 4);
      g += path('M44 90l-30 -22q4 24 0 44z', acc) + ell(100, 84, 62, 44, main) + ell(106, 104, 44, 20, light);
      for (let i = 0; i < 4; i++) g += path(`M${64 + i * 22} 46q${f((i - 1.5) * 8)} 38 0 76`, 'none', dark, 2);
      g += spots(92, 72, 46, 22) + eye(142, 82, 7, glow) + path('M150 98q-8 6 -16 2', 'none', dark, 3);
      break;
    }
    default: g += sentient(r, c, h, s, main, dark, light, acc, glow);
  }
  return wrap(g);
}
const wrap = (g: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">${g}</svg>`;

function sentient(r: Rng, c: Creature, h: number, s: number, main: string, dark: string, light: string, acc: string, glow?: string) {
  let g = '';
  const wide = r.range(0.8, 1.2), hx = 100, hy = 72, hw = r.range(26, 38), hh = r.range(28, 40);
  const cloth = hsl(h + r.pick([180, 130, -90, 215]), 42, 38), cloth2 = hsl(h + 45, 55, 62);
  const top = r.int(0, 4), wet = c.biome === 'ocean', furry = c.biome === 'tundra' || c.biome === 'ice';
  // arms
  const arms = r.pick([2, 2, 4]);
  for (let i = 0; i < arms / 2; i++) for (const d of [-1, 1]) g += path(`M${f(100 + d * 24 * wide)} ${126 + i * 16}q${f(d * 34)} 8 ${f(d * (34 - i * 6))} 40`, 'none', dark, 11);
  // robe
  g += path(`M${f(100 - 26 * wide)} 114Q100 100 ${f(100 + 26 * wide)} 114L${f(100 + 44 * wide)} 188Q100 200 ${f(100 - 44 * wide)} 188z`, cloth);
  g += path(`M100 108L${f(100 + 14 * wide)} 192Q100 196 ${f(100 - 14 * wide)} 192z`, cloth2) + path(`M${f(100 - 27 * wide)} 116Q100 138 ${f(100 + 27 * wide)} 116`, 'none', acc, 6);
  for (let i = 0; i < 3; i++) g += ell(100, 142 + i * 15, 3.5, 3.5, acc);
  g += path(`M100 96v18`, 'none', dark, 20);
  if (top === 0) g += path(`M${f(hx - hw * 0.6)} ${f(hy - hh * 0.6)}q-26 -14 -20 -46M${f(hx + hw * 0.6)} ${f(hy - hh * 0.6)}q26 -14 20 -46`, 'none', light, 8);
  if (top === 1) g += path(`M${f(hx - 10)} ${f(hy - hh + 4)}q-8 -20 -22 -24M${f(hx + 10)} ${f(hy - hh + 4)}q8 -20 22 -24`, 'none', dark, 4) + ell(hx - 32, hy - hh - 20, 6, 6, glow || acc) + ell(hx + 32, hy - hh - 20, 6, 6, glow || acc);
  if (top === 2) g += path(`M${f(hx - hw * 0.8)} ${f(hy - 12)}Q${hx} ${f(hy - hh - 56)} ${f(hx + hw * 0.8)} ${f(hy - 12)}z`, acc);
  if (top === 3 || furry) for (let i = -4; i <= 4; i++) g += ell(hx + i * hw * 0.24, hy - hh * 0.62 - (4 - Math.abs(i)) * 3, 8, 16, i % 2 ? dark : acc, i * 14);
  if (wet) for (const d of [-1, 1]) g += path(`M${f(hx + d * hw * 0.9)} ${hy}l${d * 24} -18l-4 20l6 10l${-d * 22} 6z`, acc);
  else for (const d of [-1, 1]) g += ell(hx + d * hw, hy - 2, 7, r.range(8, 20), dark, d * 22);
  g += ell(hx, hy, hw, hh, main) + ell(hx, hy + hh * 0.42, hw * 0.62, hh * 0.42, light);
  if (c.biome === 'lava' || c.biome === 'irradiated') g += path(`M${f(hx - hw * 0.5)} ${f(hy - hh * 0.6)}l10 14l-6 12M${f(hx + hw * 0.4)} ${f(hy - hh * 0.7)}l-4 16l8 10`, 'none', glow!, 3);
  const n = r.pick([1, 2, 2, 2, 3, 4]), er = n === 1 ? 13 : n === 2 ? 8 : 6;
  if (n === 1) g += eye(hx, hy - 4, er, glow);
  if (n >= 2) g += eye(hx - hw * 0.42, hy - 4, er, glow) + eye(hx + hw * 0.42, hy - 4, er, glow);
  if (n === 3) g += eye(hx, hy - hh * 0.5, 6, glow);
  if (n === 4) g += eye(hx - hw * 0.25, hy - hh * 0.5, 4.5, glow) + eye(hx + hw * 0.25, hy - hh * 0.5, 4.5, glow);
  const mouth = r.int(0, 3);
  if (mouth === 0) g += path(`M${hx - 9} ${f(hy + hh * 0.5)}q9 7 18 0`, 'none', dark, 3);
  if (mouth === 1) for (let i = -2; i <= 2; i++) g += path(`M${hx + i * 6} ${f(hy + hh * 0.42)}q${i * 4} 14 ${i * 2} 26`, 'none', main, 6);
  if (mouth === 2) g += path(`M${hx - 8} ${f(hy + hh * 0.3)}h16l-8 16z`, hsl(38, 80, 55));
  if (mouth === 3) g += path(`M${hx - 10} ${f(hy + hh * 0.5)}h20`, 'none', dark, 3) + path(`M${hx - 7} ${f(hy + hh * 0.5)}l3 8l3 -8zM${hx + 1} ${f(hy + hh * 0.5)}l3 8l3 -8z`, '#fff');
  return g;
}

function flora(kind: string, r: Rng, h: number, s: number, glow?: string) {
  let g = '';
  const lh = glow ? h : r.range(85, 150), leaf = hsl(lh, glow ? 60 : 45, 40), leaf2 = hsl(lh + 12, glow ? 70 : 48, 54), bark = hsl(25, 30, 32), blo = hsl(h + 160, 65, 68);
  const trunk = (w: number, t: number) => path(`M${100 - w} 186L${100 - w * 0.6} ${t}h${w * 1.2}L${100 + w} 186z`, bark);
  if (kind === 'round') { g += trunk(9, 100); for (const [x, y, q] of [[72, 92, 30], [128, 92, 30], [100, 66, 38], [100, 98, 30]]) g += ell(x, y, q, q * 0.88, leaf); g += ell(90, 56, 22, 18, leaf2) + ell(122, 82, 15, 12, leaf2); for (let i = 0; i < 6; i++) g += ell(r.range(66, 134), r.range(48, 108), 4, 4, blo); }
  else if (kind === 'conifer') { g += trunk(8, 140); for (let i = 0; i < 4; i++) { const y = 36 + i * 30, w = 22 + i * 13; g += path(`M100 ${y - 24}L${100 + w} ${y + 28}H${100 - w}z`, i % 2 ? leaf : hsl(lh + 20, 35, 46)) + path(`M100 ${y - 24}L${100 - w * 0.2} ${y + 28}H${100 - w}z`, leaf2); } }
  else if (kind === 'palm') { g += path('M96 186q-14 -60 8 -116', 'none', bark, 11); for (let i = 0; i < 7; i++) { const a = Math.PI + (i / 6) * Math.PI, x = 104 + Math.cos(a) * 68, y = 78 + Math.sin(a) * 30 + 22; g += path(`M104 70Q${f((104 + x) / 2)} ${f(y - 48)} ${f(x)} ${f(y)}Q${f((104 + x) / 2)} ${f(y - 24)} 104 70z`, i % 2 ? leaf : leaf2); } g += ell(98, 78, 7, 7, blo) + ell(110, 80, 7, 7, blo); }
  else if (kind === 'mushroom') { g += path('M88 186q8 -50 2 -90h22q-6 40 2 90z', hsl(h, 20, 80)) + path('M34 104Q42 34 100 34T168 104q-66 20 -134 0z', hsl(h + 160, 45, 48)); for (let i = 0; i < 6; i++) g += ell(r.range(58, 144), r.range(56, 96), r.range(5, 11), r.range(4, 8), glow || blo); }
  else if (kind === 'kelp') for (let i = 0; i < 5; i++) { const x = 52 + i * 24, t = r.range(26, 80); g += path(`M${x} 188q-16 -34 0 -${f((188 - t) / 2)}t0 -${f((188 - t) / 2)}`, 'none', i % 2 ? leaf : leaf2, 11); }
  else if (kind === 'coral') { const br = (x: number, y: number, a: number, l: number, w: number) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g += path(`M${f(x)} ${f(y)}L${f(X)} ${f(Y)}`, 'none', w > 7 ? hsl(h + 150, 50, 50) : blo, w); if (w > 4) { br(X, Y, a - r.range(0.3, 0.7), l * 0.75, w * 0.72); br(X, Y, a + r.range(0.3, 0.7), l * 0.75, w * 0.72); } }; br(100, 188, -Math.PI / 2, 52, 15); }
  else if (kind === 'crystal') for (let i = 0; i < 5; i++) { const a = (i - 2) * 17, t = r.range(30, 80); g += `<g transform="rotate(${a} 100 188)">${path(`M100 ${f(t)}l13 24l-5 ${f(164 - t)}h-16l-5 -${f(164 - t)}z`, hsl(h, 55, 48)) + path(`M100 ${f(t)}l13 24l-5 ${f(164 - t)}h-8z`, glow || hsl(h, 50, 76))}</g>`; }
  else if (kind === 'cactus') g += path('M100 188V46M100 128H64V88M100 112H138V66', 'none', leaf, 24) + path('M94 180V50M58 90v28M132 70v32', 'none', leaf2, 4) + ell(100, 32, 9, 9, blo);
  else if (kind === 'spire') g += path('M66 188Q88 100 92 22q24 70 40 166z', bark) + path('M92 22q-2 90 0 166h40Q116 90 92 22z', hsl(h, 35, 46)) + ell(96, 84, 5, 9, glow || blo) + ell(102, 118, 6, 10, glow || blo) + ell(98, 150, 6, 10, glow || blo);
  else { g += path('M100 188q-12 -40 0 -80', 'none', leaf, 8) + path('M100 156q-44 -8 -52 -34q38 -4 52 34M100 146q40 -4 52 -30q-40 -6 -52 30', leaf2) + ell(100, 74, 34, 40, hsl(h + 160, 45, 52)) + ell(90, 62, 14, 22, blo); }
  return g;
}
