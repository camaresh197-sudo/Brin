import type { Biome, Env, Galaxy, GalaxyShape, Planet, StarType, State, System } from './types';
import { STARS } from './data';
import { Rng, clamp } from './rng';
import { word } from './species';
import { G, nid } from './state';

const GREEK = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta'];
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
export const SHAPES: Record<GalaxyShape, string> = { spiral: 'Spiral', barred: 'Barred spiral', elliptical: 'Elliptical', ring: 'Ring', irregular: 'Irregular' };

export function sunlight(star: StarType, orbit: number) {
  return 258 * Math.pow(STARS[star].lum, 0.25) / Math.sqrt(orbit) - 273;
}
export function temperature(p: Planet): number {
  const star = G.systems[p.sys].star;
  return Math.round(sunlight(star, p.orbit) + p.env.air * 0.6 + p.env.tox * 0.35 + p.env.tmod + p.env.shock);
}
export function radiation(p: Planet): number {
  const s = STARS[G.systems[p.sys].star].rad / Math.max(0.5, p.orbit);
  return clamp(p.env.rad + s * (1 - p.env.air / 160));
}
export function biome(p: Planet): Biome {
  if (p.gas) return 'gas';
  const t = temperature(p), e = p.env;
  if (t > 160) return 'lava';
  if (radiation(p) > 62) return 'irradiated';
  if (e.tox > 58) return 'toxic';
  if (e.air < 10) return 'barren';
  if (t < -28) return 'ice';
  if (t < 2) return 'tundra';
  if (t > 55 || e.water < 18) return 'desert';
  if (e.water > 78) return 'ocean';
  if (e.water > 48 && t > 24) return 'jungle';
  return 'temperate';
}

export interface PlanetOpts { gas?: boolean; size?: number; orbit?: number; kind?: 'eden' | 'random' }
export function makePlanet(r: Rng, sys: System, index: number, o: PlanetOpts = {}): Planet {
  const gas = o.gas ?? (index > 1 && r.chance(0.28));
  const size = o.size ?? (gas ? r.range(1.9, 3.2) : r.weighted({ dwarf: 2, small: 3, mid: 4, large: 2 }) === 'dwarf' ? r.range(0.35, 0.55) : r.range(0.6, 1.7));
  const env: Env = {
    tmod: 0, shock: 0, water: gas ? r.range(10, 60) : r.chance(0.3) ? r.range(0, 12) : r.range(15, 92),
    air: gas ? 100 : size < 0.55 ? r.range(0, 12) : r.chance(0.2) ? r.range(0, 9) : r.range(15, 85),
    tox: r.chance(0.2) ? r.range(55, 90) : r.range(0, 25), rad: r.chance(0.12) ? r.range(55, 90) : r.range(0, 15), fert: r.range(15, 70),
  };
  if (o.kind === 'eden') Object.assign(env, { water: r.range(42, 58), air: r.range(46, 54), tox: 2, rad: 2, fert: r.range(50, 65) });
  const p: Planet = {
    id: nid(), sys: sys.id, name: `${sys.name} ${ROMAN[index] || index + 1}`, seed: r.int(1, 1e9), gas, size, orbit: o.orbit ?? 1, phase: r.range(0, 6.28),
    env, life: null, civ: null, stance: 'free', grid: new Array(100).fill(0), towns: [], scars: [],
    moons: gas ? r.int(1, 4) : r.pick([0, 0, 1, 1, 2]), rings: r.chance(gas ? 0.4 : 0.06), fx: {}, dead: false, ruins: null, pastBiome: 'barren',
  };
  G.planets[p.id] = p; sys.planets.push(p.id);
  p.pastBiome = biome(p);
  return p;
}
const STAR_W: Record<StarType, number> = { yellow: 5, orange: 5, red: 5, blue: 2, giant: 1.6, white: 1.4, pulsar: 0.8, binary: 2, blackhole: 0.5 };
export function makeSystem(r: Rng, gal: Galaxy, x: number, y: number, star?: StarType, n?: number): System {
  const s: System = { id: nid(), gal: gal.id, name: word(r, 0.3), star: star ?? r.weighted(STAR_W), x, y, planets: [], belts: [] };
  G.systems[s.id] = s; gal.systems.push(s.id);
  const count = n ?? r.int(2, 6);
  // First orbit scales with the star's warmth so each system has a chance of a mild world.
  let orbit = Math.max(0.12, Math.sqrt(STARS[s.star].lum) * r.range(0.35, 0.75));
  for (let i = 0; i < count; i++) { makePlanet(r, s, i, { orbit }); orbit *= r.range(1.4, 1.85); }
  if (r.chance(0.3)) s.belts.push(orbit);
  return s;
}
export const GAL_SIZES = { dwarf: { name: 'Dwarf', n: 5, r: 0.7 }, medium: { name: 'Medium', n: 9, r: 1 }, giant: { name: 'Giant', n: 14, r: 1.4 } } as const;
export type GalSize = keyof typeof GAL_SIZES;
export function makeGalaxy(r: Rng, size: GalSize, shape?: GalaxyShape): Galaxy {
  const i = G.galaxies.length, a = i * 2.4, d = i === 0 ? 0 : 7 + i * 3.2, spec = GAL_SIZES[size];
  const g: Galaxy = {
    id: nid(), name: `${word(r, 0.6)} ${r.pick(['Reach', 'Veil', 'Expanse', 'Cradle', 'Wheel', 'Drift', 'Choir', 'Crown'])}`,
    shape: shape ?? r.pick(['spiral', 'barred', 'elliptical', 'ring', 'irregular'] as const), radius: spec.r, seed: r.int(1, 1e9), hue: r.range(0, 360),
    x: Math.cos(a) * d, y: Math.sin(a) * d, systems: [],
  };
  G.galaxies.push(g);
  const n = spec.n + r.int(-1, 1), pts: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    let best: [number, number] = [0, 0], bd = -1;
    for (let t = 0; t < 24; t++) {
      const rr = Math.sqrt(r.range(g.shape === 'ring' ? 0.4 : 0.04, 0.95)), th = r.range(0, 6.283);
      const c: [number, number] = [Math.cos(th) * rr, Math.sin(th) * rr];
      const m = pts.length ? Math.min(...pts.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1]))) : 1;
      if (m > bd) { bd = m; best = c; }
    }
    pts.push(best);
    makeSystem(r, g, best[0], best[1]);
  }
  return g;
}

export interface NewGame { seed: number; name: string; galaxies: number; size: GalSize; shape?: GalaxyShape; star?: StarType; chaos: number; perks?: Record<string, number>; shards?: number }
export function blankState(o: NewGame): State {
  return {
    v: 1, rng: o.seed | 0, nextId: 1, tick: 0, year: 0, chaos: o.chaos, godName: o.name || 'Nameless One', essence: 120, shards: o.shards || 0, earned: 0, income: 0,
    xp: { creation: 0, dominion: 0, destruction: 0 }, perks: { ...(o.perks || {}) }, boosts: {}, galaxies: [], systems: {}, planets: {}, empires: {}, rel: {},
    omens: [], log: [], codex: [], quests: { creation: 0, dominion: 0, destruction: 0 }, stats: {}, milestones: {}, home: 0,
    settings: { sound: true, haptics: true, quality: 'high' }, savedAt: 0,
  };
}
export const greek = (i: number) => GREEK[i % GREEK.length];
