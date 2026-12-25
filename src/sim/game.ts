import type { State } from './types';
import { STARS } from './data';
import { blankState, biome, greek, makeGalaxy, makePlanet, NewGame, sunlight } from './gen';
import { G, boosted, gain, loadRng, log, milestone, rng, setState, storeRng, yours } from './state';
import { harm, kill, tickPlanet } from './planet';
import { tickDiplomacy } from './empire';
import { inSystem, tickOmens } from './disasters';
import { populate } from './powers';
import { rank, tickQuests } from './quests';

export const YEARS_PER_TICK = 10;

export function newGame(o: NewGame): State {
  setState(blankState(o)); loadRng();
  const r = rng();
  for (let i = 0; i < o.galaxies; i++) makeGalaxy(r, o.size, i === 0 ? o.shape : undefined);
  // The home system gets the chosen sun and one gentle, lifeless world in its mild zone.
  const gal = G.galaxies[0], sys = G.systems[gal.systems[0]];
  for (const id of sys.planets) delete G.planets[id];
  sys.planets = []; sys.belts = []; sys.star = o.star || 'yellow';
  const mild = (258 * Math.pow(STARS[sys.star].lum, 0.25) / (273 - 15)) ** 2;
  makePlanet(r, sys, 0, { orbit: mild * 0.42, gas: false, size: 0.6 });
  const home = makePlanet(r, sys, 1, { orbit: mild, gas: false, size: 1.05, kind: 'eden' });
  home.name = `${sys.name} ${greek(0)}`; home.moons = 1; home.rings = false; home.env.tmod = Math.round((258 - 273 - sunlight(sys.star, mild)));
  home.env.rad = 0; home.pastBiome = biome(home);
  makePlanet(r, sys, 2, { orbit: mild * 1.75, gas: false, size: 0.8 });
  makePlanet(r, sys, 3, { orbit: mild * 3.4, gas: true });
  G.home = home.id;
  for (const g of G.galaxies) populate(g.id, home.id);
  for (const id of sys.planets) { const p = G.planets[id]; if (p.civ) { delete G.empires[p.civ.empire]; p.civ = null; p.grid.fill(0); p.towns = []; p.life!.stage = 3; p.life!.evo = 50; } }
  G.log = []; G.stats = {}; G.milestones = {}; G.shards = o.shards || 0; G.xp = { creation: 0, dominion: 0, destruction: 0 }; G.essence = 120; G.earned = 0;
  log(`${G.godName} opens their eyes. There is ${gal.name}, and in it, ${home.name}.`, 'plain', home.id);
  storeRng();
  return G;
}

export function step() {
  loadRng();
  G.tick++; G.year += YEARS_PER_TICK;
  let inc = 0.35;
  // Distant worlds you never touched only send a quarter of their worship.
  for (const id in G.planets) inc += tickPlanet(G.planets[id]) * (yours(+id) ? 1 : 0.25);
  if (boosted('surge')) inc *= 2;
  G.income += (inc - G.income) * 0.2;
  gain(inc, true);
  if (G.tick % 5 === 0) { tickDiplomacy(); blackHoles(); tickQuests(); }
  tickOmens();
  for (const k in G.boosts) if (--G.boosts[k] <= 0) delete G.boosts[k];
  storeRng();
}
function blackHoles() {
  if (G.tick % 40) return;
  for (const s of Object.values(G.systems)) {
    if (s.star !== 'blackhole') continue;
    const inner = inSystem(s).sort((a, b) => a.orbit - b.orbit)[0];
    if (!inner) continue;
    inner.orbit *= 0.93;
    if (inner.orbit < 0.12) { harm(inner, { kill: 1, cause: 'The black hole took them' }); kill(inner, 'The black hole took them'); s.belts.pop(); log(`${inner.name} slips past the event horizon.`, 'bad', undefined, true); milestone(`eat${inner.id}`, 1, 'The dark is fed.', 'bad'); }
  }
}

/** Relics carried into the next universe on rebirth. */
export const rebirthYield = () => Math.floor(Math.sqrt(G.earned) / 6) + rank();
export function rebirth(o: NewGame) {
  const perks = G.perks, shards = G.shards + rebirthYield(), codex = G.codex, settings = G.settings;
  newGame({ ...o, perks, shards });
  G.codex = codex.slice(-180); G.settings = settings;
}

export const serialize = () => { G.savedAt = Date.now(); return JSON.stringify(G); };
export function restore(json: string): boolean {
  try {
    const s = JSON.parse(json) as State;
    if (s.v !== 1 || !s.planets || !s.galaxies?.length) return false;
    setState(s); loadRng();
    return true;
  } catch { return false; }
}
/** The universe keeps turning while you are away: up to an hour's worth of income, at half rate. */
export function awayGain(now = Date.now()): number {
  if (!G.savedAt) return 0;
  const sec = Math.min(3600, (now - G.savedAt) / 1000);
  // Counted once: resuming can be reported by both Android and the page.
  G.savedAt = now;
  if (sec < 120) return 0;
  const n = Math.round(sec * G.income * 0.5);
  gain(n, true);
  return n;
}
