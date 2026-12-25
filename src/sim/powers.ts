import type { Focus, GalaxyShape, Planet, Stance, StarType, System } from './types';
import { AGES, BUILDINGS, FOCUS, PERKS, BOOSTS, POWER, STANCES, STARS } from './data';
import { biome, GalSize, makeGalaxy, makePlanet, temperature } from './gen';
import { clamp } from './rng';
import { describe, makeSpecies } from './species';
import { G, addXp, bump, emit, gain, log, milestone, pathLevel, perk, powerCost, rng } from './state';
import { advance, awaken, buildCost, canBuild, discover, envNow, scar, seedLife } from './planet';
import { bestColony, colonise, relation, setRel } from './empire';
import { inGalaxy, shatter, strike } from './disasters';

export interface Cast { planet?: Planet; sys?: System; gal?: number; lat?: number; lon?: number; empire?: number; star?: StarType; gas?: boolean; size?: number; orbit?: number; gsize?: GalSize; shape?: GalaxyShape }

/** Why a power cannot be cast right now, or null when it can. */
export function blocked(id: string, c: Cast): string | null {
  const w = POWER[id], p = c.planet;
  if (pathLevel(w.path) < w.lvl) return `Unlocks at ${w.path} rank ${w.lvl + 1}.`;
  if (G.essence < powerCost(id)) return 'Not enough essence.';
  if (['planet', 'point', 'civ'].includes(w.target)) {
    if (!p || p.dead) return 'Choose a planet.';
    if (w.needs === 'life' && !p.life) return 'Nothing lives here yet.';
    if (w.needs === 'nolife' && p.life) return 'Life has already taken hold here.';
    if (w.needs === 'civ' && !p.civ) return 'No thinking people live here.';
    if (id === 'seed' && biome(p) === 'barren') return 'No air. Breathe some onto it first.';
    if (id === 'raise' && p.gas) return 'There is no ground to raise.';
    if (id === 'exodus' && !bestColony(p, false)) return 'No livable empty world in this galaxy.';
    if (id === 'uplift' && p.life && p.life.stage < 3) return 'Needs animals first.';
    if (id === 'uplift' && p.civ && p.civ.age >= 7) return 'They have nothing left to learn.';
    if (id === 'evolve' && p.civ) return 'They have evolved. Try Uplift.';
    if (id === 'orbitin' && p.orbit < 0.15) return 'Any closer and it falls in.';
    if (id === 'ally' && Object.keys(G.empires).length < 2) return 'There is no other empire yet.';
    if (id === 'moon' && p.moons >= 5) return 'The sky is full.';
  }
  if (w.target === 'system') {
    if (!c.sys) return 'Choose a star system.';
    if (id === 'forge' && c.sys.planets.filter((i) => !G.planets[i].dead).length >= 8) return 'This system is full.';
    if ((id === 'collapse' || id === 'supernova') && c.sys.star === 'blackhole') return 'Nothing left to detonate.';
  }
  if (id === 'bigbang' && G.galaxies.length >= 6) return 'The dark is full.';
  return null;
}

export function cast(id: string, c: Cast): string | null {
  const why = blocked(id, c);
  if (why) return why;
  const w = POWER[id], p = c.planet!, r = rng(), cost = powerCost(id), sys = c.sys ?? (p && G.systems[p.sys]);
  G.essence -= cost;
  addXp(w.path, Math.max(1, w.cost * 0.12));
  bump('cast'); bump(`cast_${id}`); bump(`path_${w.path}`);
  const e = p?.env, mine = { mine: true, lat: c.lat, lon: c.lon };
  const done = (kind = id) => emit({ t: 'fx', kind, planet: p?.id, sys: sys?.id, lat: c.lat, lon: c.lon });
  switch (id) {
    case 'seed': seedLife(p); log(`You breathe life into ${p.name}.`, 'good', p.id, true); done(); break;
    case 'warm': e.tmod += 8; done(); break;
    case 'chill': e.tmod -= 8; done(); break;
    case 'rain': e.water = clamp(e.water + 8); done(); break;
    case 'dry': e.water = clamp(e.water - 8); done(); break;
    case 'air': e.air = clamp(e.air + 10); done(); break;
    case 'thin': e.air = clamp(e.air - 10); done(); break;
    case 'raise': scar(p, 'raise', c.lat ?? 0, c.lon ?? 0, 0.3); done(); break;
    case 'enrich': e.fert = clamp(e.fert + 12); done(); break;
    case 'cleanse': e.tox = clamp(e.tox - 18); e.rad = clamp(e.rad - 22); if (p.civ) p.civ.pollution = clamp(p.civ.pollution - 30); done(); break;
    case 'evolve': p.life!.evo = Math.min(100, p.life!.evo + 16); done(); break;
    case 'bless': p.fx.blessed = 80; if (p.civ) p.civ.faith = clamp(p.civ.faith + 6); done(); break;
    case 'miracle': for (const k of ['plague', 'war', 'ash', 'snow', 'kaiju', 'swarm']) delete p.fx[k]; e.shock *= 0.1; if (p.civ) { p.civ.happy = clamp(p.civ.happy + 25); p.civ.faith = clamp(p.civ.faith + 20); } done(); break;
    case 'moon': p.moons++; done(); emit({ t: 'structure' }); break;
    case 'uplift': if (p.civ) advance(p); else awaken(p); done(); break;
    case 'forge': {
      const n = makePlanet(r, sys!, sys!.planets.length, { gas: c.gas, size: c.size, orbit: c.orbit ?? 1 });
      log(`You forge ${n.name}.`, 'good', n.id, true); milestone(`forge${n.id}`, 1, 'A world of your own making.', 'good', n.id);
      bump('forged'); emit({ t: 'structure' }); emit({ t: 'fx', kind: 'forge', planet: n.id, sys: sys!.id }); break;
    }
    case 'ignite': sys!.star = c.star || 'yellow'; log(`${sys!.name} burns anew as a ${STARS[sys!.star].name.toLowerCase()}.`, 'good', undefined, true); emit({ t: 'structure' }); done(); break;
    case 'bigbang': { const g = makeGalaxy(r, c.gsize || 'medium', c.shape); populate(g.id); log(`${g.name} bursts into being.`, 'good', undefined, true); milestone(`gal${g.id}`, 8, 'A new galaxy.', 'good'); emit({ t: 'structure' }); done(); break; }

    case 'prophet': p.civ!.faith = clamp(p.civ!.faith + 25); done(); break;
    case 'inspire': p.civ!.sci += 40 + p.civ!.age * 14; done(); break;
    case 'ally': case 'incite': {
      const a = p.civ!.empire, b = c.empire;
      if (b && G.empires[b]) setRel(a, b, id === 'ally' ? 'ally' : 'war', id === 'ally' ? 'You willed it.' : 'You whispered, and they listened.');
      else if (id === 'incite') { p.fx.war = 60; p.fx.warMine = 60; log(`You whisper, and ${p.name} turns on itself.`, 'bad', p.id, true); }
      else { G.essence += cost; return 'No other empire to bind them to.'; }
      done(); break;
    }
    case 'obey': p.fx.obey = 100; p.civ!.faith = 100; done(); break;
    case 'reshape': {
      const old = p.civ!.species, s = makeSpecies(r, biome(p), envNow(p));
      s.name = old.name; s.note = describe(s); p.civ!.species = s; discover(s);
      log(`The ${s.name} wake up different. ${s.note}`, 'dominion', p.id, true); done(); break;
    }
    case 'exodus': colonise(p, bestColony(p, false)!, true); done(); break;
    case 'avatar': p.fx.avatar = 120; done(); break;
    case 'orbitin': p.orbit *= 0.84; done(); emit({ t: 'structure' }); break;
    case 'orbitout': p.orbit *= 1.19; done(); emit({ t: 'structure' }); break;
    case 'unify': {
      const ids = [...new Set(inGalaxy(c.gal ?? sys!.gal).filter((q) => q.civ).map((q) => q.civ!.empire))];
      for (const a of ids) for (const b of ids) if (a < b && relation(a, b)?.st !== 'ally') setRel(a, b, 'ally', 'By your decree.');
      if (ids.length >= 3) milestone(`unify${c.gal ?? sys!.gal}`, 6, 'One galaxy, one will.', 'dominion'); done(); break;
    }
    case 'madness': p.civ!.happy = clamp(p.civ!.happy - 45); p.fx.war = 70; p.fx.warMine = 70; done(); break;
    case 'shatter': shatter(p); break;
    case 'collapse': sys!.star = 'blackhole'; log(`${sys!.name} collapses. The hole is hungry.`, 'bad', undefined, true); milestone(`hole${sys!.id}`, 5, 'A star undone.', 'bad'); emit({ t: 'structure' }); done(); break;
    default: strike(id, p ?? null, sys ?? null, mine);
  }
  return null;
}

export function setStance(p: Planet, s: Stance) {
  if (p.stance === s) return;
  p.stance = s; bump(`stance_${s}`);
  if (s !== 'free') addXp(s === 'nurture' ? 'creation' : s === 'dominion' ? 'dominion' : 'destruction', G.milestones[`st${p.id}${s}`] ? 0 : 4);
  G.milestones[`st${p.id}${s}`] = 1;
  log(`Your decree for ${p.name}: ${STANCES[s].name}.`, s === 'doom' ? 'bad' : s === 'dominion' ? 'dominion' : 'good', p.id);
}
export function setFocus(p: Planet, f: Focus): string | null {
  if (!p.civ) return 'Nobody to command.';
  if (p.stance !== 'dominion' && !p.fx.obey) return 'Only a world under Dominion takes orders.';
  p.civ.focus = f; bump('focus'); log(`${p.name} turns to ${FOCUS[f].name.toLowerCase()}.`, 'dominion', p.id);
  return null;
}
export function build(p: Planet, i: number, b: number): string | null {
  const why = canBuild(p, i, b);
  if (why) return why;
  const cost = b ? buildCost(b, p) : 0;
  if (G.essence < cost) return 'Not enough essence.';
  G.essence -= cost; p.grid[i] = b;
  if (b) { addXp('dominion', BUILDINGS[b].cost * 0.12); bump('placed'); bump(`placed_${BUILDINGS[b].id}`); }
  return null;
}
export const perkCost = (id: string) => 2 + perk(id) * 2;
export function buyPerk(id: string): string | null {
  const k = PERKS.find((x) => x.id === id)!;
  if (perk(id) >= k.max) return 'Already mastered.';
  if (G.shards < perkCost(id)) return 'Not enough relics.';
  G.shards -= perkCost(id); G.perks[id] = perk(id) + 1; bump('perks');
  return null;
}
export const boostCost = (id: string) => Math.round(BOOSTS.find((b) => b.id === id)!.base + G.income * 25);
export function buyBoost(id: string, free = false): string | null {
  const b = BOOSTS.find((x) => x.id === id)!, cost = boostCost(id);
  if (!free) { if (G.essence < cost) return 'Not enough essence.'; G.essence -= cost; }
  G.boosts[id] = (G.boosts[id] || 0) + b.ticks; bump('boosts');
  return null;
}
/** A relic comet the player caught by tapping it. */
export function catchComet(): string {
  const r = rng(); bump('comets');
  if (r.chance(0.35)) { const b = r.pick(BOOSTS); buyBoost(b.id, true); return `${b.name}: ${b.note}`; }
  if (r.chance(0.12)) { G.shards += 1; emit({ t: 'gain', shards: 1 }); return 'A relic, still warm.'; }
  const n = Math.round(20 + G.income * 25); gain(n); return `${n} essence`;
}

/** Scatter some pre-existing life so a galaxy never starts empty. */
export function populate(gal: number, skip = 0) {
  const r = rng(), all = inGalaxy(gal).filter((p) => p.id !== skip && biome(p) !== 'barren');
  for (const p of all) {
    if (!r.chance(biome(p) === 'gas' ? 0.15 : 0.34)) continue;
    const stage = Number(r.weighted({ '1': 3, '2': 4, '3': 4, '4': 1.6 }));
    seedLife(p, stage);
    if (p.civ) { p.civ.age = r.int(0, 2); p.civ.pop = 0.5 + p.civ.age * 2; }
  }
}
export const summary = (p: Planet) => (p.civ ? `${AGES[p.civ.age]} age` : `${temperature(p)}°C`);
