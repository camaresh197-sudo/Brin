import type { Empire, Planet, Relation, Species } from './types';
import { B, HOME_CAP } from './data';
import { biome } from './gen';
import { clamp } from './rng';
import { G, addXp, bump, emit, log, milestone, nid, rng, yours } from './state';
import { autoBuild, city, comfort, envNow, extinct, harm } from './planet';

const COLORS = ['#e8c15a', '#6fc3d8', '#e07a5f', '#9ad08a', '#c79be0', '#f0a8b8', '#7f9cf0', '#d6d98a', '#5fc7a5', '#e39a4a', '#b9b2a4', '#d86f9a'];
const FORMS = ['{} Hegemony', 'League of {}', '{} Commune', 'Throne of {}', '{} Concord', 'Free {}', '{} Synod', 'United {}'];
export const relKey = (a: number, b: number) => (a < b ? `${a}|${b}` : `${b}|${a}`);
export const relation = (a: number, b: number): Relation | undefined => G.rel[relKey(a, b)];
export const worlds = (e: number): Planet[] => Object.values(G.planets).filter((p) => p.civ?.empire === e);

export function foundEmpire(p: Planet, name: string): number {
  const r = rng(), id = nid();
  G.empires[id] = { id, name: r.pick(FORMS).replace('{}', name), color: COLORS[id % COLORS.length], home: p.id };
  return id;
}
export function dropEmpire(id: number) {
  delete G.empires[id];
  for (const k in G.rel) if (k.split('|').includes(String(id))) delete G.rel[k];
}
export function leaveEmpire(p: Planet, id: number) {
  const left = worlds(id).filter((q) => q !== p);
  if (!left.length) dropEmpire(id);
  else if (G.empires[id]?.home === p.id) G.empires[id].home = left[0].id;
}
const head = (e: number) => { const w = worlds(e); return w.reduce<Planet | null>((a, b) => (!a || b.civ!.age > a.civ!.age ? b : a), null); };
export const strength = (e: number) => worlds(e).reduce((s, p) => s + p.civ!.mil * (1 + p.civ!.age * 0.35) * Math.log2(2 + p.civ!.pop), 0);

export function colonise(from: Planet, to: Planet, divine = false) {
  const c = from.civ!, r = rng();
  if (!to.life) to.life = { stage: 3, evo: 60, biomass: 25, ideal: envNow(to), flora: [...(from.life?.flora || [])], fauna: [...(from.life?.fauna || []).slice(0, 2)] };
  const sp: Species = { ...c.species, ideal: { ...c.species.ideal } };
  const settlers = Math.max(0.3, c.pop * 0.05);
  c.pop -= settlers * 0.8;
  to.civ = { ...c, species: sp, pop: settlers, peak: settlers, age: Math.max(0, c.age - (divine ? 0 : 1)), sci: 0, happy: 65, mil: c.mil * 0.5, pollution: 0, born: G.year };
  // Settlers slowly become something new: halfway towards their new home on arrival.
  const e = envNow(to);
  for (const k of ['temp', 'water', 'air', 'tox', 'rad'] as const) sp.ideal[k] = (sp.ideal[k] + e[k]) / 2;
  to.life.stage = 4; to.grid.fill(0); to.ruins = null;
  to.towns = [{ lat: r.range(-0.6, 0.6), lon: r.range(-3, 3), size: 1 }];
  for (const b of [B.home, B.farm, B.home, B.temple]) for (let t = 0; t < 40; t++) { const i = r.int(22, 77); if (!to.grid[i]) { to.grid[i] = b; break; } }
  for (let i = 0; i < 4; i++) autoBuild(to);
  bump('colonies');
  log(`The ${c.species.name} plant a colony on ${to.name}.`, 'good', to.id, true);
  emit({ t: 'fx', kind: 'colony', planet: to.id }); emit({ t: 'structure' });
}
export function bestColony(from: Planet, sameSystem: boolean): Planet | null {
  const gal = G.systems[from.sys].gal, sp = from.civ!.species;
  let best: Planet | null = null, bs = 0.05;
  for (const p of Object.values(G.planets)) {
    if (p.dead || p.civ || p.gas !== from.gas || biome(p) === 'lava' || biome(p) === 'barren') continue;
    if (sameSystem ? p.sys !== from.sys : G.systems[p.sys].gal !== gal) continue;
    const s = comfort(p, sp.ideal, 1.9) + (p.sys === from.sys ? 0.15 : 0);
    if (s > bs) { bs = s; best = p; }
  }
  return best;
}

export function setRel(a: number, b: number, st: Relation['st'], why = '') {
  const k = relKey(a, b), cur = (G.rel[k] ||= { v: 0, st: 'peace', t: 0 });
  if (cur.st === st) return;
  const A = G.empires[a], Bb = G.empires[b];
  if (!A || !Bb) return;
  const was = cur.st;
  cur.st = st; cur.t = 0;
  const home = A.home;
  if (st === 'war') { cur.v = Math.min(cur.v, -60); bump('wars'); log(`WAR: ${A.name} against ${Bb.name}. ${why}`, 'bad', home, true); }
  if (st === 'ally') { cur.v = Math.max(cur.v, 75); bump('alliances'); log(`${A.name} and ${Bb.name} swear alliance. ${why}`, 'good', home, true); if (yours(home) || yours(Bb.home)) milestone(`ally${k}`, 1, 'A new alliance holds.', 'dominion'); }
  if (st === 'trade' && (yours(home) || yours(Bb.home))) log(`${A.name} opens trade with ${Bb.name}.`, 'good', home);
  if (st === 'peace' && was === 'war') { cur.v = -20; log(`${A.name} and ${Bb.name} lay down arms.`, 'good', home, true); }
}
function inContact(a: Planet, b: Planet) {
  const m = Math.max(a.civ!.age, b.civ!.age), sa = G.systems[a.sys], sb = G.systems[b.sys];
  return sa.id === sb.id ? m >= 4 : sa.gal === sb.gal ? m >= 5 : m >= 7;
}

export function tickDiplomacy() {
  const r = rng(), ids = Object.keys(G.empires).map(Number);
  for (const id of ids) {
    const h = head(id);
    if (!h) { dropEmpire(id); continue; }
    // expansion
    for (const p of worlds(id)) {
      const c = p.civ!;
      if (c.age >= 5 && worlds(id).length < 2 + c.age * 1.5 && c.pop > HOME_CAP[c.age] && r.chance(0.006 + city(p).trade * 0.006)) {
        const to = bestColony(p, c.age === 5);
        if (to) colonise(p, to);
      }
    }
  }
  const live = Object.keys(G.empires).map(Number), heads = new Map(live.map((i) => [i, head(i)!]));
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j], pa = heads.get(a), pb = heads.get(b);
    if (!pa?.civ || !pb?.civ || !G.empires[a] || !G.empires[b]) continue;
    const k = relKey(a, b);
    let q = G.rel[k];
    if (!q) {
      if (!inContact(pa, pb)) continue;
      q = G.rel[k] = { v: r.range(-15, 20), st: 'peace', t: 0 };
      if (yours(pa.id) || yours(pb.id)) log(`First contact: ${G.empires[a].name} meets ${G.empires[b].name}.`, 'plain', pa.id, true);
      emit({ t: 'fx', kind: 'contact', planet: pa.id });
    }
    q.t++;
    const sa = pa.civ.species, sb = pb.civ.species;
    const lean = 2 + (sa.sociability + sb.sociability) * 0.8 - (sa.aggression + sb.aggression) * 0.78 + (pa.civ.focus === 'war' || pb.civ.focus === 'war' ? -40 : 0) + (q.st === 'ally' ? 45 : q.st === 'trade' ? 20 : 0);
    if (q.st !== 'war') {
      q.v = clamp(q.v + (clamp(lean, -90, 90) - q.v) * 0.02 + r.range(-4, 4), -100, 100);
      const foe = live.find((c) => c !== a && c !== b && ((relation(a, c)?.st === 'war' && relation(b, c)?.st === 'ally') || (relation(b, c)?.st === 'war' && relation(a, c)?.st === 'ally')));
      if (foe !== undefined) q.v -= 1.5;
      if (q.st === 'ally' && q.v < 25) { setRel(a, b, 'peace'); log(`The pact between ${G.empires[a].name} and ${G.empires[b].name} collapses.`, 'bad', pa.id, true); }
      else if (q.v < -52 && q.st !== 'ally' && r.chance(0.04 + (sa.aggression + sb.aggression) / 4000)) setRel(a, b, 'war', r.pick(['A border star is the excuse.', 'An ambassador was eaten.', 'Neither side remembers why.', 'Both claim your blessing.']));
      else if (q.v > 66 && q.st === 'trade' && r.chance(0.06)) setRel(a, b, 'ally');
      else if (q.v > 28 && q.st === 'peace' && r.chance(0.1)) setRel(a, b, 'trade');
      else if (q.v < 5 && q.st === 'trade') setRel(a, b, 'peace');
    } else battle(a, b, q);
  }
}
function battle(a: number, b: number, q: Relation) {
  const r = rng(), wa = worlds(a), wb = worlds(b);
  if (!wa.length || !wb.length) return;
  const sa = strength(a) + 1, sb = strength(b) + 1, aWins = r.chance(sa / (sa + sb));
  const from = r.pick(aWins ? wa : wb), at = r.pick(aWins ? wb : wa), edge = aWins ? sa / (sa + sb) : sb / (sa + sb);
  const victor = aWins ? a : b, loser = aWins ? b : a;
  emit({ t: 'fx', kind: 'fleet', planet: at.id, sys: from.sys });
  const name = at.civ!.species.name;
  harm(at, { kill: 0.02 + edge * 0.05, raze: r.chance(0.6) ? 1 : 0, bio: 0.5, joy: 3, cause: `${G.empires[victor].name} burned their world`, mine: false, pay: 1.5 });
  if (at.civ) at.civ.mil = Math.max(0, at.civ.mil - 1.5 - edge * 3);
  if (from.civ) from.civ.mil = Math.max(0, from.civ.mil - 1);
  if (at.civ && at.civ.mil < 3 && r.chance(0.14 * edge)) {
    const pop = at.civ.pop;
    if (G.empires[loser] && from.civ!.species.aggression > 82 && r.chance(0.3)) { harm(at, { kill: 0.9, cause: `${G.empires[victor].name} gave no quarter`, raze: 30 }); if (at.civ && at.civ.pop < 0.3) extinct(at, 'No quarter was given'); }
    else {
      at.civ.empire = victor; at.civ.happy = clamp(at.civ.happy - 25);
      log(`${at.name} falls. ${pop > 1 ? 'The' : 'The few remaining'} ${name} now serve ${G.empires[victor].name}.`, 'bad', at.id, true);
      leaveEmpire(at, loser); bump('conquests');
      if (!G.empires[loser] && yours(from.id)) { milestone(`conq${loser}`, 2, `${G.empires[victor].name} has won its war outright.`, 'dominion', from.id); addXp('dominion', 8); }
      emit({ t: 'structure' });
    }
  } else if (G.empires[a] && G.empires[b] && q.t > 24 && r.chance(0.03 + q.t / 4000)) setRel(a, b, 'peace');
}
export const empireList = (): Empire[] => Object.values(G.empires);
