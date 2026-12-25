import { expect, it } from 'vitest';
import { HEROES } from '../src/game/data';
import { autoRun, foeOf } from './bot';
const N = 40;
for (const h of HEROES) it(`${h.name}: ${N} automatic runs finish cleanly`, () => {
  const died: Record<string, number> = {}; let wins = 0, a2 = 0, a3 = 0, turns = 0;
  for (let s = 1; s <= N; s++) { const { R, n } = autoRun(h.id, 0, s * 7919); turns += n; expect(['dead', 'won']).toContain(R.phase); JSON.stringify(R, (_, v) => { if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true); return v; }); if (R.phase === 'won') wins++; else died[foeOf(R)] = (died[foeOf(R)] || 0) + 1; if (R.act >= 2) a2++; if (R.act >= 3) a3++; }
  console.log(h.id, 'act2', a2, 'act3', a3, 'wins', wins, 'steps', (turns / N) | 0, JSON.stringify(died)); expect(a2).toBeGreaterThan(N * 0.2); expect(wins).toBeLessThan(N * 0.9);
}, 60000);
