import type { LogLine, Path, SimEvent, State } from './types';
import { PATH_XP, POWER } from './data';
import { Rng } from './rng';

/** The one live universe. Everything in it is plain JSON so it can be saved as is. */
export let G: State;
export const setState = (s: State) => { G = s; };

type Listener = (e: SimEvent) => void;
const listeners = new Set<Listener>();
export const onSim = (l: Listener) => { listeners.add(l); return () => listeners.delete(l); };
export const emit = (e: SimEvent) => listeners.forEach((l) => l(e));

const shared = new Rng(0);
/** Run with the universe's own generator, keeping its state inside the save. */
export function rng(): Rng { return shared; }
export const loadRng = () => { shared.s = G.rng; };
export const storeRng = () => { G.rng = shared.s; };

export const nid = () => G.nextId++;
export const perk = (id: string) => G.perks[id] || 0;
export const boosted = (id: string) => (G.boosts[id] || 0) > 0;
export const pathLevel = (p: Path) => { let l = 0; while (l < 5 && G.xp[p] >= PATH_XP[l + 1]) l++; return l; };
export const mainPath = (): Path => (Object.keys(G.xp) as Path[]).reduce((a, b) => (G.xp[b] > G.xp[a] ? b : a));
export const bump = (k: string, n = 1) => { G.stats[k] = (G.stats[k] || 0) + n; };

export function log(text: string, tone: LogLine['tone'] = 'plain', planet?: number, toast = false) {
  G.log.unshift({ year: G.year, text, tone, planet });
  if (G.log.length > 150) G.log.length = 150;
  if (toast) emit({ t: 'toast', text, tone, planet });
}
export function gain(essence: number, quiet = false) {
  G.essence += essence; G.earned += essence;
  if (!quiet && essence >= 1) emit({ t: 'gain', essence });
}
export function gainShards(n: number) { G.shards += n; emit({ t: 'gain', shards: n }); }
/** Worlds that count as the player's own: the home system, plus any world under a decree. */
export const yours = (id: number) => { const p = G.planets[id]; return !!p && (p.stance !== 'free' || p.sys === G.planets[G.home]?.sys); };
/** One-off reward, keyed so it can never pay twice. */
export function milestone(key: string, shards: number, text: string, tone: LogLine['tone'], planet?: number) {
  if (G.milestones[key] || (planet !== undefined && !yours(planet))) return;
  G.milestones[key] = 1;
  gainShards(shards);
  log(`${text} +${shards} relic${shards > 1 ? 's' : ''}`, tone, planet, true);
}
export function addXp(path: Path, n: number) {
  const before = pathLevel(path);
  G.xp[path] += n;
  if (pathLevel(path) > before) {
    gainShards(2);
    emit({ t: 'quest', text: `path:${path}` });
  }
}
const PERK_CUT: Record<Path, string> = { creation: 'gentle', dominion: 'ironwill', destruction: 'swift' };
export function powerCost(id: string) {
  const p = POWER[id];
  return Math.max(1, Math.round(p.cost * (1 - 0.1 * perk(PERK_CUT[p.path])) * (boosted('favour') ? 0.5 : 1)));
}
