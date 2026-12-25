import type { Creature, Ideal, Planet, Scar } from './types';
import { AGES, AGE_COST, B, BIOMES, BUILDINGS, EVO_STAGE, GRID, HOME_CAP } from './data';
import { biome, radiation, temperature } from './gen';
import { clamp, lerp, Rng } from './rng';
import { makeFauna, makeFlora, makeSpecies } from './species';
import { G, addXp, boosted, bump, emit, gain, log, milestone, perk, rng, yours } from './state';
import { dropEmpire, foundEmpire, leaveEmpire } from './empire';

export const envNow = (p: Planet): Ideal => ({ temp: temperature(p), water: p.env.water, air: p.env.air, tox: p.env.tox, rad: radiation(p) });
/** 0..1: how well a being tuned to `ideal` copes with the world as it is now. */
export function comfort(p: Planet, ideal: Ideal, tol = 1): number {
  const e = envNow(p);
  const d = ((e.temp - ideal.temp) / (26 * tol)) ** 2 + ((e.water - ideal.water) / (38 * tol)) ** 2 + ((e.air - ideal.air) / (34 * tol)) ** 2
    + (Math.max(0, e.tox - ideal.tox) / (30 * tol)) ** 2 + (Math.max(0, e.rad - ideal.rad) / (30 * tol)) ** 2;
  return Math.exp(-d * 0.7);
}
export const civComfort = (p: Planet) => (p.civ ? comfort(p, p.civ.species.ideal, 1 + p.civ.age * 0.14) : 0);
export const potential = (p: Planet) => BIOMES[biome(p)].life * (0.75 + p.env.fert / 200);

export function discover(c: Creature) {
  if (G.codex.length < 240 && !G.codex.some((x) => x.id === c.id)) G.codex.push(c);
}

/* ---------- city map ---------- */
export type Cell = 'land' | 'water' | 'rock';
const heights = new Map<number, number[]>();
function cellHeights(p: Planet) {
  let h = heights.get(p.id);
  if (h) return h;
  const r = new Rng(p.seed ^ 0x5f3759), pts = Array.from({ length: 7 }, () => [r.range(-1, 10), r.range(-1, 10), r.range(-1, 1), r.range(2, 4.5)]);
  h = Array.from({ length: 100 }, (_, i) => pts.reduce((s, q) => s + q[2] * Math.exp(-(((i % GRID) - q[0]) ** 2 + (((i / GRID) | 0) - q[1]) ** 2) / (q[3] * q[3])), 0) + r.range(-0.08, 0.08));
  const order = h.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  order.forEach(([, i], k) => (h![i] = k / 99));
  heights.set(p.id, h);
  return h;
}
export const cellHeight = (p: Planet, i: number) => cellHeights(p)[i];
export function cellKind(p: Planet, i: number): Cell {
  const h = cellHeights(p)[i];
  if (!p.gas && h < p.env.water * 0.0055 - 0.03) return 'water';
  return h > 0.94 ? 'rock' : 'land';
}
export const neighbours = (i: number) => {
  const x = i % GRID, y = (i / GRID) | 0, o: number[] = [];
  if (x > 0) o.push(i - 1); if (x < GRID - 1) o.push(i + 1); if (y > 0) o.push(i - GRID); if (y < GRID - 1) o.push(i + GRID);
  return o;
};

export interface City { n: number[]; housing: number; food: number; energy: number; joy: number; smog: number; learn: number; faith: number; arms: number; ward: number; trade: number; built: number }
export function city(p: Planet): City {
  const n = new Array(BUILDINGS.length).fill(0), c = p.civ!;
  let joy = 0, farm = 0, temple = 0, homes = 0;
  for (let i = 0; i < 100; i++) {
    const b = p.grid[i];
    if (!b) continue;
    n[b]++;
    if (b === B.home) {
      homes++;
      for (const k of neighbours(i)) { const g = p.grid[k]; joy += g === B.park ? 7 : g === B.temple ? 2 : g === B.factory ? -6 : g === B.barracks ? -2 : g === B.power ? -3 : 0; }
    } else if (b === B.farm) farm += 1 + (neighbours(i).some((k) => cellKind(p, k) === 'water') ? 0.4 : 0);
    else if (b === B.temple) temple += 1 + neighbours(i).filter((k) => p.grid[k] === B.home).length * 0.15;
  }
  const w = n[B.wonder];
  const demand = c.age < 3 ? 0 : homes * 0.5 + n[B.factory] + n[B.lab] + n[B.port] * 2;
  return {
    n, housing: homes, food: homes ? (2 + farm * 4 * (0.5 + p.env.fert / 100)) / homes : 1,
    energy: demand ? clamp((n[B.power] * 7 + 3) / demand, 0, 1.2) : 1, joy: homes ? joy / homes + w * 10 : 0,
    smog: n[B.factory] + n[B.power] * (c.age < 5 ? 0.7 : 0.1) - n[B.park] * 1.3, learn: n[B.lab] + w * 2, faith: temple + w * 2,
    arms: n[B.barracks], ward: Math.min(0.75, n[B.shield] * 0.15), trade: n[B.port], built: n.reduce((a, b) => a + b, 0),
  };
}
export function canBuild(p: Planet, i: number, b: number): string | null {
  if (!p.civ) return 'Nobody lives here to build it.';
  if (b === 0) return p.grid[i] ? null : 'Nothing to clear.';
  if (p.grid[i]) return 'That plot is taken.';
  const k = cellKind(p, i);
  if (k === 'rock') return 'Too steep to build on.';
  if (k === 'water' && p.civ.species.biome !== 'ocean') return 'Only ocean peoples build on water.';
  if (p.civ.age < BUILDINGS[b].age) return `Needs the ${AGES[BUILDINGS[b].age]} age.`;
  if (b === B.wonder && p.grid.includes(B.wonder)) return 'One Wonder per world.';
  return null;
}
export const buildCost = (b: number, p: Planet) => Math.max(1, Math.round(BUILDINGS[b].cost * (1 - 0.2 * perk('mason')) * (p.stance === 'dominion' ? 0.7 : 1)));

/** The people build whatever they lack most, on the best plot they can find. */
export function autoBuild(p: Planet) {
  const c = p.civ!, s = city(p), r = rng(), f = c.focus;
  if (s.built >= 62) return;
  const want: [number, number][] = [
    [B.farm, (1.05 - s.food) * 4], [B.home, 0.5 + (f === 'growth' ? 0.5 : 0) + (s.food > 1.1 ? 0.6 : -0.6)], [B.power, (0.95 - s.energy) * 4],
    [B.temple, 0.7 + c.species.piety / 200 + (f === 'faith' ? 0.8 : 0) - s.n[B.temple] * 0.3], [B.barracks, 0.4 + c.species.aggression / 160 + (f === 'war' ? 1.2 : 0) - s.n[B.barracks] * 0.3],
    [B.lab, 0.6 + c.species.ingenuity / 160 + (f === 'science' ? 1 : 0) - s.n[B.lab] * 0.25], [B.factory, 0.6 + (f === 'industry' ? 1 : 0) - s.n[B.factory] * 0.25],
    [B.park, 0.4 + (c.happy < 50 ? 0.7 : 0) - s.n[B.park] * 0.22], [B.shield, 0.35 - s.n[B.shield] * 0.3], [B.port, 0.9 - s.n[B.port] * 0.8], [B.wonder, c.age >= 4 && r.chance(0.04) ? 3 : -1],
  ];
  const ok = want.filter(([b, w]) => w > 0 && c.age >= BUILDINGS[b].age && !(b === B.wonder && s.n[B.wonder])).sort((a, b) => b[1] + r.range(-0.2, 0.2) - a[1]);
  if (!ok.length) return;
  const b = ok[0][0];
  let best = -1, bs = -1e9;
  for (let t = 0; t < 22; t++) {
    const i = r.int(0, 99);
    if (canBuild(p, i, b)) continue;
    const nb = neighbours(i), near = nb.filter((k) => p.grid[k]).length;
    let sc = near * 1.2 - Math.hypot((i % GRID) - 4.5, ((i / GRID) | 0) - 4.5) * 0.35 + r.next();
    if (b === B.farm && nb.some((k) => cellKind(p, k) === 'water')) sc += 2;
    if (b === B.factory || b === B.power) sc -= nb.filter((k) => p.grid[k] === B.home).length * 2;
    if (b === B.park || b === B.temple) sc += nb.filter((k) => p.grid[k] === B.home).length * 1.5;
    if (b === B.home) sc -= nb.filter((k) => p.grid[k] === B.factory).length * 2;
    if (sc > bs) { bs = sc; best = i; }
  }
  if (best >= 0) { p.grid[best] = b; bump('built'); }
}

/* ---------- harm ---------- */
export interface Harm { kill: number; bio?: number; raze?: number; joy?: number; mine?: boolean; cause: string; pay?: number }
export function harm(p: Planet, h: Harm) {
  if (p.dead) return 0;
  const r = rng(), c = p.civ, force = h.mine ? (1 + 0.2 * perk('cataclysm')) * (boosted('wrath') ? 2 : 1) : 1;
  const ward = c ? 1 - city(p).ward : 1;
  let dead = 0;
  if (p.life) {
    const lost = Math.min(p.life.biomass, (h.bio ?? h.kill * 60) * force * ward);
    p.life.biomass -= lost;
    if (h.mine || p.stance === 'doom') gain(lost * 0.12 * (p.stance === 'doom' ? 2 : 1), true);
  }
  if (c) {
    const frac = clamp(h.kill * force * ward, 0, 1);
    dead = c.pop * frac;
    c.pop -= dead;
    c.happy = clamp(c.happy - (h.joy ?? frac * 60) * ward);
    let n = Math.round((h.raze ?? h.kill * 14) * force * ward);
    for (let t = 0; n > 0 && t < 200; t++) { const i = r.int(0, 99); if (p.grid[i]) { p.grid[i] = 0; n--; } }
    bump('deaths', dead);
    if ((h.mine || p.stance === 'doom' || G.xp.destruction > 120) && p.stance !== 'nurture') {
      const pay = Math.pow(dead, 0.55) * 1.5 * (h.pay ?? 1) * (p.stance === 'doom' ? 2 : 1) * (1 + 0.25 * perk('cruel')) * (h.mine ? (boosted('wrath') ? 2 : 1) : 0.4);
      gain(pay, pay < 3);
    }
    if (c.pop < 0.02) extinct(p, h.cause);
  }
  return dead;
}
export function extinct(p: Planet, cause: string) {
  const c = p.civ;
  if (!c) return;
  log(`The ${c.species.name} of ${p.name} are gone. ${cause}.`, 'bad', p.id, true);
  p.ruins = c.species.name;
  bump('extinctions');
  p.civ = null; p.grid.fill(0); p.towns = [];
  for (const k of ['obey', 'war', 'avatar', 'plague']) delete p.fx[k];
  if (p.life) { p.life.stage = Math.min(p.life.stage, 3); p.life.evo = Math.min(p.life.evo, 55); }
  leaveEmpire(p, c.empire);
  emit({ t: 'structure' });
}
export function scar(p: Planet, kind: Scar['kind'], lat: number, lon: number, r: number) {
  p.scars.push({ kind, lat, lon, r, heat: 1 });
  if (p.scars.length > 26) p.scars.shift();
}
export function kill(p: Planet, why: string) {
  if (p.dead) return;
  if (p.civ) extinct(p, why);
  p.dead = true; p.life = null; p.fx = {}; p.stance = 'free';
  const s = G.systems[p.sys];
  s.belts.push(p.orbit);
  G.omens = G.omens.filter((o) => o.planet !== p.id);
  bump('shattered');
  emit({ t: 'structure' });
}

/* ---------- life ---------- */
export function seedLife(p: Planet, stage = 1) {
  const r = rng(), b = biome(p);
  p.life = { stage: 1, evo: EVO_STAGE[stage], biomass: 8 + stage * 12, ideal: envNow(p), flora: [], fauna: [] };
  p.pastBiome = b;
  for (let s = 2; s <= Math.min(stage, 3); s++) reach(p, s, true);
  if (stage >= 4) { p.life.stage = 4; awaken(p, true); for (let i = 0; i < r.int(4, 10); i++) autoBuild(p); }
}
/** A new animal whose name is not already taken on this world. */
function freshFauna(p: Planet): Creature {
  let f = makeFauna(rng(), biome(p), p.size);
  for (let i = 0; i < 6 && p.life!.fauna.some((x) => x.name === f.name); i++) f = makeFauna(rng(), biome(p), p.size);
  return f;
}
function reach(p: Planet, stage: number, quiet = false) {
  const l = p.life!, r = rng(), b = biome(p);
  l.stage = stage;
  if (stage === 2) { l.flora = [makeFlora(r, b), makeFlora(r, b)]; l.flora.forEach(discover); }
  if (stage === 3) { l.fauna = []; for (let i = 0; i < 3; i++) l.fauna.push(freshFauna(p)); l.fauna.forEach(discover); }
  if (quiet) return;
  if (stage === 2) { log(`Green things spread across ${p.name}: ${l.flora[0].name.toLowerCase()} and ${l.flora[1].name.toLowerCase()}.`, 'good', p.id, true); if (yours(p.id)) addXp('creation', 6); }
  if (stage === 3) { log(`Animals walk ${p.name}. The ${l.fauna[0].name.toLowerCase()} came first.`, 'good', p.id, true); if (yours(p.id)) addXp('creation', 10); milestone(`fauna${p.id}`, 1, `${p.name} teems with life.`, 'good', p.id); }
}
export function awaken(p: Planet, quiet = false) {
  const r = rng(), sp = makeSpecies(r, biome(p), envNow(p));
  p.life!.stage = 4; p.life!.evo = 100;
  discover(sp);
  p.civ = { empire: 0, species: sp, pop: 0.3, peak: 0.3, age: 0, sci: 0, faith: 20 + sp.piety * 0.4, happy: 60, mil: 5, pollution: 0, focus: 'balanced', born: G.year };
  p.civ.empire = foundEmpire(p, sp.name);
  p.grid.fill(0);
  const cells = [44, 45, 54, 55, 34, 65, 43, 56, 33, 66, 35, 64, 24, 75, 23, 76, 46, 53].concat(Array.from({ length: 100 }, (_, i) => i));
  for (const b of [B.home, B.farm, B.home]) { const i = cells.find((k) => !canBuild(p, k, b)); if (i !== undefined) p.grid[i] = b; }
  p.towns = [{ lat: r.range(-0.7, 0.7), lon: r.range(-3, 3), size: 1 }];
  bump('civs');
  if (!quiet) {
    log(`The ${sp.name} of ${p.name} look up at the sky and give it your name.`, 'good', p.id, true);
    if (yours(p.id)) addXp('creation', 20);
    milestone(`sent${p.id}`, 2, `Thinking life on ${p.name}.`, 'good', p.id);
    emit({ t: 'fx', kind: 'awaken', planet: p.id });
  }
  emit({ t: 'structure' });
}

export function tickPlanet(p: Planet): number {
  if (p.dead) return 0;
  const r = rng(), e = p.env, doom = p.stance === 'doom', nurture = p.stance === 'nurture', dominion = p.stance === 'dominion';
  e.shock *= 0.985;
  if (Math.abs(e.shock) < 0.2) e.shock = 0;
  const t = temperature(p);
  if (t > 95 && e.water > 0) e.water = Math.max(0, e.water - 0.25);
  if (e.air < 5 && t > -10 && e.water > 4) e.water -= 0.1;
  if (e.rad > 5) e.rad -= 0.02;
  for (const s of p.scars) s.heat *= 0.985;
  for (const k in p.fx) if (--p.fx[k] <= 0) delete p.fx[k];
  if (p.fx.plague) harm(p, { kill: 0.006 + (p.civ ? p.civ.pop / (p.civ.pop + 400) : 0) * 0.012, raze: 0, bio: 0.3, cause: 'Plague took the last of them', mine: p.fx.plagueMine > 0 });
  if (p.fx.kaiju) { harm(p, { kill: 0.008, raze: r.chance(0.3) ? 1 : 0, bio: 0.4, cause: 'The Titan left nothing standing', mine: p.fx.kaijuMine > 0 }); }
  if (p.fx.war) harm(p, { kill: 0.004, raze: r.chance(0.12) ? 1 : 0, bio: 0, joy: 0.3, cause: 'They finished each other off', mine: p.fx.warMine > 0 });
  if (p.fx.swarm) harm(p, { kill: 0.007, raze: r.chance(0.2) ? 1 : 0, bio: 0.8, cause: 'The swarm stripped the world bare' });

  let inc = 0;
  const l = p.life;
  if (l) {
    const b = biome(p), cf = comfort(p, l.ideal), cap = 100 * cf * Math.min(1, potential(p) + 0.15);
    l.biomass += (cap - l.biomass) * (cap > l.biomass ? 0.02 : 0.05);
    const adapt = (0.006 / l.stage + 0.002) * (1 + 0.35 * perk('hardy')) * (0.15 + 0.85 * cf), now = envNow(p);
    for (const k of ['temp', 'water', 'air', 'tox', 'rad'] as const) l.ideal[k] = lerp(l.ideal[k], now[k], adapt);
    if (l.biomass < 1.2 && cf < 0.15) {
      if (p.civ) extinct(p, 'Their world stopped feeding them');
      p.life = null; log(`${p.name} falls silent. Nothing lives there now.`, 'bad', p.id, true); emit({ t: 'structure' });
      return 0;
    }
    if (l.stage >= 2 && b !== p.pastBiome && l.biomass > 12 && r.chance(0.02)) {
      p.pastBiome = b;
      const gone = l.fauna.splice(0, 2);
      l.flora[0] = makeFlora(r, b); discover(l.flora[0]);
      if (l.stage >= 3) for (let i = 0; i < 2; i++) { const f = freshFauna(p); l.fauna.push(f); discover(f); }
      log(`${p.name} has become ${BIOMES[b].name.toLowerCase()}. ${gone.length ? `The ${gone[0].name.toLowerCase()} is extinct; the ${l.fauna[l.fauna.length - 1].name.toLowerCase()} takes its place.` : 'New plants take hold.'}`, 'plain', p.id, true);
    }
    if (l.stage >= 3 && l.fauna.length < 6 && r.chance(0.0025)) { const f = freshFauna(p); l.fauna.push(f); discover(f); log(`A new animal on ${p.name}: the ${f.name.toLowerCase()}.`, 'good', p.id); }
    if (l.stage < 4) {
      const star = G.systems[p.sys].star === 'orange' ? 1.15 : 1;
      l.evo += (l.biomass / 100) * potential(p) * 0.34 * star * (1 + 0.25 * perk('fertile')) * (nurture ? 1.35 : 1) * (p.fx.blessed ? 1.6 : 1) * (boosted('catalyst') ? 3 : 1);
      if (l.stage < 3 && l.evo >= EVO_STAGE[l.stage + 1]) reach(p, l.stage + 1);
      else if (l.stage === 3 && l.evo >= 100) { if (biome(p) === 'barren') l.evo = 99; else awaken(p); }
    }
    inc += (l.biomass / 100) * l.stage * 0.13 * (nurture ? 1.5 : 1) * (1 + 0.2 * perk('verdant'));
  }

  const c = p.civ;
  if (c) {
    const s = city(p), cf = civComfort(p), sp = c.species, fast = boosted('catalyst') ? 3 : 1;
    if (!p.gas) for (let i = 0; i < 100; i++) if (p.grid[i] && cellKind(p, i) === 'water' && sp.biome !== 'ocean' && r.chance(0.08)) p.grid[i] = 0;
    const cap = Math.max(0.05, s.housing * HOME_CAP[c.age] * (0.6 + p.size * 0.4) * Math.min(1.15, s.food) * (0.12 + 0.88 * cf));
    c.pop += c.pop < cap ? c.pop * 0.022 * (1 - c.pop / cap) * (p.fx.blessed ? 2 : 1) * (c.focus === 'growth' ? 1.4 : 1) + 0.002 : (cap - c.pop) * 0.02;
    c.peak = Math.max(c.peak, c.pop);
    if (c.pop < 0.03 && cf < 0.2) { extinct(p, 'The climate defeated them'); return inc; }
    c.pollution = clamp(c.pollution + s.smog * 0.034 - 0.02);
    e.tox = clamp(e.tox + (c.pollution > 40 ? (c.pollution - 40) * 0.0006 : -0.004));
    if (c.pollution > 60) e.tmod += 0.004;
    const joy = clamp(52 + s.joy + (s.food - 1) * 40 + (cf - 0.7) * 40 - c.pollution * 0.3 - (1 - Math.min(1, s.energy)) * 25 + (nurture ? 10 : 0) - (dominion ? 14 : 0) - (doom ? 12 : 0) - (c.focus === 'war' ? 6 : 0) + (p.fx.blessed ? 20 : 0));
    c.happy = clamp(p.fx.obey ? Math.max(60, c.happy) : c.happy + (joy - c.happy) * 0.03);
    const devout = clamp(sp.piety * 0.5 + s.faith * 6 + (c.focus === 'faith' ? 18 : 0) + (p.fx.avatar ? 40 : 0) - c.age * 3.5 + (dominion ? 8 : 0));
    c.faith = p.fx.obey ? 100 : clamp(c.faith + (devout - c.faith) * 0.012);
    const arms = clamp(sp.aggression * 0.25 + s.arms * 9 + (c.focus === 'war' ? 20 : 0) + (p.fx.avatar ? 25 : 0));
    c.mil = clamp(c.mil + (arms - c.mil) * 0.02);
    if (c.age < 7) {
      c.sci += (0.16 + s.learn * 0.11 + sp.ingenuity / 420) * Math.min(1, s.energy) * (c.focus === 'science' ? 1.4 : 1) * (0.6 + c.happy / 150) * (nurture ? 1.1 : 1) * (p.fx.avatar ? 2 : 1) * fast;
      if (c.sci >= AGE_COST[c.age]) advance(p);
    }
    if (!dominion && r.chance(0.035 + s.n[B.factory] * 0.004 + (c.focus === 'industry' ? 0.02 : 0))) autoBuild(p);
    const towns = Math.min(24, 1 + Math.floor(Math.log2(1 + c.pop) * 2.2));
    if (p.towns.length < towns && r.chance(0.08)) { const a = r.pick(p.towns); p.towns.push({ lat: clamp(a.lat + r.range(-0.5, 0.5), -1.2, 1.2), lon: a.lon + r.range(-0.8, 0.8), size: r.range(0.3, 0.8) }); }
    if (p.towns.length > towns + 2) p.towns.pop();
    if (!p.fx.obey && !p.fx.war && c.happy < 26 && r.chance(0.006)) {
      if (dominion && r.chance(0.5)) { p.stance = 'free'; c.faith *= 0.5; log(`Rebellion! ${p.name} throws off your dominion.`, 'bad', p.id, true); }
      else { p.fx.war = 50; log(`Civil war on ${p.name}.`, 'bad', p.id, true); }
    }
    const size = Math.log2(1 + c.pop), tithe = 1 + 0.2 * perk('tithe');
    inc += (c.faith / 100) * size * 0.26 * tithe * (nurture && c.happy > 55 ? 1.5 : 1);
    if (dominion) inc += (size * 0.16 + s.n[B.factory] * 0.07) * tithe;
    if (doom) inc += ((100 - c.happy) / 100) * size * 0.4 * (1 + 0.25 * perk('cruel'));
    inc += s.trade * 0.12;
  }
  return inc;
}
export function advance(p: Planet) {
  const c = p.civ!;
  c.sci = 0; c.age++;
  log(`${p.name} enters the ${AGES[c.age]} age.`, 'good', p.id, true);
  if (yours(p.id)) addXp(p.stance === 'dominion' ? 'dominion' : 'creation', 6 + c.age * 3);
  emit({ t: 'fx', kind: 'age', planet: p.id });
  if (c.age === 5) milestone(`space${p.id}`, 3, `The ${c.species.name} reach space.`, 'good', p.id);
  if (c.age === 7) milestone(`asc${p.id}`, 6, `The ${c.species.name} have ascended.`, 'good', p.id);
}
export { dropEmpire };
