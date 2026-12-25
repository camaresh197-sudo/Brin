import type { Omen, Planet, System } from './types';
import { DISASTER, DISASTERS } from './data';
import { clamp } from './rng';
import { G, addXp, boosted, bump, emit, gain, log, milestone, nid, perk, rng } from './state';
import { harm, kill, scar } from './planet';

export const living = () => Object.values(G.planets).filter((p) => !p.dead && p.life);
export const inSystem = (s: System) => s.planets.map((i) => G.planets[i]).filter((p) => p && !p.dead);
export const inGalaxy = (g: number) => Object.values(G.planets).filter((p) => !p.dead && G.systems[p.sys].gal === g);

/** Applies a catastrophe. `mine` marks it as the player's own work, which pays essence. */
export function strike(kind: string, p: Planet | null, sys: System | null, o: { mine?: boolean; amp?: number; lat?: number; lon?: number } = {}) {
  const r = rng(), k = o.amp || 1, mine = !!o.mine, lat = o.lat ?? r.range(-1, 1), lon = o.lon ?? r.range(-3.1, 3.1);
  // Hitting close to a town hurts far more than hitting wilderness.
  const near = p && p.towns.length ? p.towns.reduce((m, t) => { const d = Math.hypot(t.lat - lat, Math.atan2(Math.sin(t.lon - lon), Math.cos(t.lon - lon)) * Math.cos(lat)); return Math.max(m, Math.exp(-d * d * 7) * (0.5 + t.size)); }, 0) : 0;
  const local = 0.35 + near;
  const fx = (f = kind) => emit({ t: 'fx', kind: f, planet: p?.id, sys: sys?.id ?? p?.sys, lat, lon });
  bump('disasters');
  switch (kind) {
    case 'bolt': harm(p!, { kill: 0.004 * local * k, raze: near > 0.5 ? 1 : 0, bio: 1, joy: 2, mine, cause: 'One bolt too many' }); scar(p!, 'burn', lat, lon, 0.05); if (p!.civ) p!.civ.faith = clamp(p!.civ.faith + 2); break;
    case 'meteor': harm(p!, { kill: 0.05 * local * k, raze: Math.round(3 * local), bio: 5, joy: 7, mine, cause: 'A meteor ended them' }); if (!p!.gas) scar(p!, 'crater', lat, lon, 0.13); p!.env.shock -= 1.5; break;
    case 'quake': harm(p!, { kill: 0.035 * local * k, raze: Math.round(5 * local), bio: 2, joy: 8, mine, cause: 'The ground swallowed them' }); break;
    case 'storm': harm(p!, { kill: 0.03 * k, raze: 3, bio: 3, joy: 6, mine, cause: 'The storm took everyone' }); break;
    case 'wildfire': harm(p!, { kill: 0.02 * k, raze: 2, bio: 14 * k, joy: 5, mine, cause: 'Fire took the last of them' }); for (let i = 0; i < 4; i++) scar(p!, 'burn', clamp(lat + r.range(-0.4, 0.4), -1.3, 1.3), lon + r.range(-0.5, 0.5), r.range(0.08, 0.16)); break;
    case 'flood': p!.env.water = clamp(p!.env.water + 9 * k); harm(p!, { kill: p!.civ?.species.biome === 'ocean' ? 0.01 : 0.09 * k, raze: 4, bio: 4, joy: 10, mine, cause: 'The waters closed over them' }); break;
    case 'volcano': p!.env.shock -= 13 * k; p!.env.tox = clamp(p!.env.tox + 9 * k); p!.env.fert = clamp(p!.env.fert + 9); p!.fx.ash = 60; scar(p!, 'lava', lat, lon, 0.16); harm(p!, { kill: 0.06 * local * k + 0.02, raze: 4, bio: 10, joy: 8, mine, cause: 'Ash buried them' }); break;
    case 'plague': p!.fx.plague = Math.round(60 * k); if (mine) p!.fx.plagueMine = p!.fx.plague; break;
    case 'iceage': p!.env.shock -= 45 * k; p!.fx.snow = 150; break;
    case 'machine': harm(p!, { kill: 0.16 * k, raze: 7, bio: 0, joy: 20, mine, cause: 'Their machines outlived them' }); if (p!.civ && p!.civ.age > 0) p!.civ.sci = 0; p!.fx.war = 40; break;
    case 'kaiju': p!.fx.kaiju = Math.round(40 * k); if (mine) p!.fx.kaijuMine = p!.fx.kaiju; break;
    case 'asteroid': harm(p!, { kill: 0.72 * k * (0.75 + near * 0.35), raze: 26, bio: 62 * k, joy: 40, mine, cause: 'The asteroid ended their story' }); if (!p!.gas) scar(p!, 'crater', lat, lon, 0.36); p!.env.shock -= 26; p!.fx.ash = 120; break;
    case 'devourer': p!.env.water = clamp(p!.env.water - 45); p!.env.air = clamp(p!.env.air - 20); harm(p!, { kill: 0.6 * k, raze: 22, bio: 55, joy: 50, mine, cause: 'The Devourer drank them dry' }); break;
    case 'flare': for (const q of inSystem(sys!)) { const s = k / Math.max(0.5, q.orbit); q.env.rad = clamp(q.env.rad + 22 * Math.min(2, s)); q.env.air = clamp(q.env.air - 5 * s); q.env.shock += 18 * Math.min(2, s); harm(q, { kill: 0.08 * Math.min(2, s), raze: 2, bio: 14, mine, cause: 'The flare burned the sky away' }); } break;
    case 'redgiant': if (sys!.star !== 'blackhole') { sys!.star = 'giant'; log(`The sun of ${sys!.name} swells into a red giant.`, 'bad', undefined, true); emit({ t: 'structure' }); } break;
    case 'gamma': for (const q of inGalaxy(sys!.gal)) if (r.chance(0.55)) { q.env.rad = clamp(q.env.rad + 34 * k); harm(q, { kill: 0.13 * k, raze: 1, bio: 22, mine, cause: 'The gamma burst sterilised them' }); } break;
    case 'swarm': for (const q of inGalaxy(sys!.gal)) if (q.life && r.chance(0.6)) q.fx.swarm = Math.round(45 * k); break;
    case 'entropy': for (const q of living()) { q.env.shock += r.range(-22, 22) * k; harm(q, { kill: 0.18 * k, raze: 4, bio: 20, joy: 20, mine, cause: 'Entropy unmade them' }); } break;
    case 'supernova': {
      const all = inSystem(sys!); fx(); milestone(`nova${sys!.id}`, 6, `${sys!.name} dies in a blaze.`, 'bad');
      for (const q of all) { harm(q, { kill: 1, bio: 100, raze: 100, mine, cause: 'Their sun exploded', pay: 1.6 }); if (q.orbit < 2.4 || r.chance(0.4)) kill(q, 'Their sun exploded'); else { q.env.rad = 90; q.env.air = 0; q.life = null; } }
      sys!.star = 'pulsar'; emit({ t: 'structure' }); return;
    }
  }
  fx();
}
export function shatter(p: Planet, mine = true) {
  const had = p.civ;
  emit({ t: 'fx', kind: 'shatter', planet: p.id, sys: p.sys });
  harm(p, { kill: 1, bio: 100, raze: 100, mine, cause: 'Their planet broke apart', pay: 1.5 });
  kill(p, 'Their planet broke apart');
  gain(40 + p.size * 30);
  log(`${p.name} is rubble.`, 'bad', undefined, true);
  milestone(`shat${p.id}`, had ? 4 : 2, `${p.name} destroyed.`, 'bad');
}

/* ---------- omens: warnings the player can answer ---------- */
export function spawnOmen() {
  const r = rng(), pool = DISASTERS.filter((d) => G.tick >= d.min), lives = living();
  if (!lives.length) return;
  const d = DISASTER[r.weighted(Object.fromEntries(pool.map((x) => [x.id, x.w * (x.scale === 'Stellar' || x.scale === 'Galactic' ? G.chaos : 1)])))];
  const cand = lives.filter((p) => (d.needs !== 'civ' || p.civ) && (d.id !== 'machine' || p.civ!.age >= 4) && !(p.gas && ['quake', 'volcano', 'wildfire', 'kaiju', 'meteor'].includes(d.id)));
  if (!cand.length) return;
  // Worlds the player has touched draw more fate; moons ward off quakes and impacts.
  const p = r.pick(cand.filter((x) => x.stance !== 'free').concat(cand));
  if (p.moons && ['quake', 'asteroid', 'meteor'].includes(d.id) && r.chance(Math.min(0.6, p.moons * 0.2))) return;
  if (G.omens.some((o) => o.planet === p.id) || G.omens.length >= 4) return;
  const mult = { Local: 1, Planetary: 2.6, Stellar: 5, Galactic: 10, Universal: 20 }[d.scale];
  const total = Math.round((d.id === 'redgiant' || d.scale === 'Galactic' || d.scale === 'Universal' ? 100 : 44) * (1 + 0.3 * perk('foresight')));
  const o: Omen = { id: nid(), kind: d.id, planet: p.id, sys: p.sys, gal: G.systems[p.sys].gal, left: total, total, cost: Math.round((14 + G.income * 6) * mult * (1 - 0.15 * perk('foresight'))), amped: false };
  G.omens.push(o);
  emit({ t: 'omen', omen: o });
}
export function avert(id: number): boolean {
  const o = G.omens.find((x) => x.id === id);
  if (!o || G.essence < o.cost) return false;
  G.essence -= o.cost; G.omens = G.omens.filter((x) => x !== o);
  const p = G.planets[o.planet];
  if (p?.civ) { p.civ.faith = clamp(p.civ.faith + 14); p.civ.happy = clamp(p.civ.happy + 6); }
  addXp('creation', 4 + Math.min(40, o.cost * 0.12)); bump('averted');
  log(`You turn aside the ${DISASTER[o.kind].name.toLowerCase()}. ${p?.civ ? 'They will build temples about this.' : ''}`, 'good', p?.id, true);
  return true;
}
export function amplify(id: number) {
  const o = G.omens.find((x) => x.id === id);
  if (!o || o.amped) return;
  o.amped = true; o.left = Math.min(o.left, 4);
  addXp('destruction', 6 + Math.min(40, o.cost * 0.12)); bump('amplified');
}
export function tickOmens() {
  const r = rng();
  const rate = [0, 0.006, 0.0105, 0.02][G.chaos] ?? 0.0105;
  if (G.tick > 160 && !boosted('aegis') && r.chance(rate * Math.min(1, 0.4 + G.tick / 1500))) spawnOmen();
  for (const o of [...G.omens]) {
    if (--o.left > 0) continue;
    G.omens = G.omens.filter((x) => x !== o);
    const p = G.planets[o.planet], s = G.systems[o.sys], d = DISASTER[o.kind];
    if (!p || p.dead) continue;
    if (o.amped) gain(o.cost * 0.7 * (1 + 0.4 * perk('harbinger')));
    log(`${d.name} ${d.scale === 'Local' || d.scale === 'Planetary' ? `on ${p.name}` : d.scale === 'Stellar' ? `at ${s.name}` : d.scale === 'Galactic' ? 'across the galaxy' : 'across the universe'}.`, 'bad', p.id, true);
    strike(o.kind, p, s, { amp: o.amped ? 1.7 : 1, mine: o.amped });
    if (d.scale === 'Galactic' || d.scale === 'Universal') milestone(`surv${d.id}`, 2, `Creation outlived a ${d.name.toLowerCase()}.`, 'plain');
  }
}
