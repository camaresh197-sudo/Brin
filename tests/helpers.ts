import { expect } from 'vitest';
import { step } from '../src/sim/game';
import { G } from '../src/sim/state';
import { worlds } from '../src/sim/empire';

export const run = (n: number) => { for (let i = 0; i < n; i++) step(); };
export const home = () => G.planets[G.home];
export const rich = () => { G.essence = 1e6; G.xp = { creation: 2000, dominion: 2000, destruction: 2000 }; };

/** Every number in the universe must stay finite. */
export function sane() {
  const walk = (o: unknown, at: string): void => {
    if (typeof o === 'number') expect(Number.isFinite(o), at).toBe(true);
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, `${at}.${k}`);
  };
  walk(G, 'G');
  for (const p of Object.values(G.planets)) if (p.civ) { expect(G.empires[p.civ.empire], p.name).toBeTruthy(); expect(p.life).toBeTruthy(); }
  for (const id of Object.keys(G.empires)) expect(worlds(+id).length).toBeGreaterThan(0);
}

