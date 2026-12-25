import { beforeEach, describe, expect, it } from 'vitest';
import { newGame } from '../src/sim/game';
import { G, powerCost } from '../src/sim/state';
import { blocked, build, buyPerk, cast, setFocus, setStance } from '../src/sim/powers';
import { biome, temperature } from '../src/sim/gen';
import { POWERS, B, BIOMES, DISASTERS } from '../src/sim/data';
import { canBuild, seedLife } from '../src/sim/planet';
import { relation, setRel } from '../src/sim/empire';
import { amplify, avert, spawnOmen, strike } from '../src/sim/disasters';
import { creatureSvg, makeFauna, makeFlora } from '../src/sim/species';
import { Rng } from '../src/sim/rng';
import type { StarType } from '../src/sim/types';

import { home, rich, run, sane } from './helpers';

beforeEach(() => { newGame({ seed: 42, name: 'Test', galaxies: 1, size: 'medium', chaos: 2 }); });

describe('new universe', () => {
  it('gives a mild, lifeless home under every star', () => {
    for (const star of ['yellow', 'orange', 'red', 'blue', 'white', 'binary', 'giant'] as StarType[]) for (let seed = 1; seed < 8; seed++) {
      newGame({ seed, name: '', galaxies: 1, size: 'dwarf', chaos: 1, star });
      expect(home().life).toBeNull();
      expect(['temperate', 'jungle']).toContain(biome(home()));
    }
  });
  it('is deterministic for a seed', () => {
    run(300); const a = JSON.stringify(G);
    newGame({ seed: 42, name: 'Test', galaxies: 1, size: 'medium', chaos: 2 }); run(300);
    const strip = (s: string) => s.replace(/"id":"[^"]+"/g, '');
    expect(strip(JSON.stringify(G))).toBe(strip(a));
  });
});
describe('life', () => {
  it('grows from microbes to a civilisation that climbs the ages', () => {
    G.chaos = 0; expect(cast('seed', { planet: home(), lat: 0, lon: 0 })).toBeNull();
    setStance(home(), 'nurture'); run(700);
    expect(home().civ, `stage ${home().life?.stage} evo ${home().life?.evo}`).toBeTruthy();
    run(1500); expect(home().civ!.age).toBeGreaterThanOrEqual(3); expect(home().civ!.pop).toBeGreaterThan(10);
  });
  it('dies when the climate is wrecked, and survives a slow change', () => {
    rich(); cast('seed', { planet: home() }); run(150);
    for (let i = 0; i < 12; i++) cast('warm', { planet: home() });
    run(400); expect(home().life).toBeNull();
    newGame({ seed: 42, name: '', galaxies: 1, size: 'dwarf', chaos: 0 }); rich(); cast('seed', { planet: home() });
    for (let i = 0; i < 12; i++) { run(130); cast('chill', { planet: home() }); }
    expect(home().life).toBeTruthy(); expect(home().life!.biomass).toBeGreaterThan(3);
  });
  it('fauna match their biome', () => {
    seedLife(home(), 3); expect(home().life!.fauna.every((f) => f.biome === biome(home()))).toBe(true);
  });
  it('draws every creature without NaN', () => {
    const r = new Rng(5);
    for (const b of Object.keys(BIOMES) as (keyof typeof BIOMES)[]) for (let i = 0; i < 30; i++) for (const c of [makeFauna(r, b), makeFlora(r, b)]) expect(creatureSvg(c)).not.toMatch(/NaN|undefined/);
  });
});
describe('powers', () => {
  it('every power works or explains itself, and none breaks the universe', () => {
    for (const w of POWERS) {
      newGame({ seed: 7, name: '', galaxies: 1, size: 'medium', chaos: 1 }); rich();
      const p = home(); if (w.id !== 'seed') { seedLife(p, w.id === 'evolve' ? 2 : 4); run(20); }
      if (w.target === 'civ') seedLife(Object.values(G.planets).find((q) => q !== p && !q.life && !q.gas)!, 4);
      const other = Object.values(G.empires).find((e) => e.id !== p.civ?.empire);
      const before = G.essence;
      expect(cast(w.id, { planet: p, sys: G.systems[p.sys], gal: G.galaxies[0].id, lat: 0.1, lon: 0.2, empire: other?.id }), w.id).toBeNull();
      expect(G.essence).not.toBe(before);
      run(60); sane();
    }
  });
  it('locks high ranks and refuses when poor', () => {
    expect(blocked('shatter', { planet: home() })).toMatch(/rank/);
    G.essence = 0; expect(blocked('warm', { planet: home() })).toMatch(/essence/);
  });
  it('perks lower cost', () => { G.shards = 10; const c = powerCost('evolve'); buyPerk('gentle'); expect(powerCost('evolve')).toBeLessThan(c); });
  it('warming raises temperature', () => { const t = temperature(home()); cast('warm', { planet: home() }); expect(temperature(home())).toBe(t + 8); });
});
describe('cities', () => {
  it('only takes orders under dominion, and lets you build', () => {
    rich(); const p = home(); seedLife(p, 4);
    expect(setFocus(p, 'war')).toMatch(/Dominion/); setStance(p, 'dominion'); expect(setFocus(p, 'war')).toBeNull();
    const i = p.grid.findIndex((g, k) => !g && !canBuild(p, k, B.temple)); expect(build(p, i, B.temple)).toBeNull(); expect(p.grid[i]).toBe(B.temple);
    expect(build(p, i, B.home)).toMatch(/taken/);
  });
});
describe('empires', () => {
  it('war is fought until it ends', () => {
    const ps = Object.values(G.planets).filter((p) => !p.life && biome(p) !== 'barren' && !p.gas).slice(0, 2);
    ps.forEach((p) => { seedLife(p, 4); Object.assign(p.civ!, { age: 5, pop: 100, mil: 40 }); });
    const [a, b] = ps.map((p) => p.civ!.empire); setRel(a, b, 'war'); run(2500);
    expect(relation(a, b)?.st === 'war' && relation(a, b)!.t > 490).toBe(false); sane();
  });
});
describe('disasters', () => {
  it('every kind strikes safely at every amplitude', () => {
    for (const d of DISASTERS) for (const amp of [1, 1.7]) { newGame({ seed: 3, name: '', galaxies: 1, size: 'dwarf', chaos: 1 }); seedLife(home(), 4); strike(d.id, home(), G.systems[home().sys], { amp, mine: amp > 1 }); run(80); sane(); }
  });
  it('omens can be averted or amplified', () => {
    seedLife(home(), 4); G.tick = 400; for (let i = 0; i < 80 && !G.omens.length; i++) spawnOmen();
    G.essence = 1e5; const n = G.omens.length; expect(n).toBeGreaterThan(0); expect(avert(G.omens[0].id)).toBe(true); expect(G.omens.length).toBe(n - 1);
    for (let i = 0; i < 80 && !G.omens.length; i++) spawnOmen(); amplify(G.omens[0].id); run(6); expect(G.stats.amplified).toBe(1);
  });
});
