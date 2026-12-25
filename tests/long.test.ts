import { describe, expect, it } from 'vitest';
import { awayGain, newGame, restore, serialize } from '../src/sim/game';
import { G } from '../src/sim/state';
import { setStance } from '../src/sim/powers';
import { seedLife } from '../src/sim/planet';
import { home, run, sane } from './helpers';

describe('long run', () => {
  it('survives 12000 ticks at full chaos, saves and reloads', () => {
    newGame({ seed: 11, name: '', galaxies: 3, size: 'giant', chaos: 3 }); seedLife(home(), 1); setStance(home(), 'nurture');
    const t = Date.now(); run(12000); const ms = (Date.now() - t) / 12000; sane();
    const civs = Object.values(G.planets).filter((p) => p.civ).length;
    console.log(`ms/tick ${ms.toFixed(2)} civs ${civs} empires ${Object.keys(G.empires).length} wars ${G.stats.wars} allies ${G.stats.alliances} colonies ${G.stats.colonies} income ${G.income.toFixed(1)} codex ${G.codex.length} save ${(serialize().length / 1024) | 0}KB xp ${JSON.stringify(G.xp)}`);
    expect(civs).toBeGreaterThan(0); const s = serialize(); expect(restore(s)).toBe(true); expect(restore('{bad')).toBe(false); run(5);
  }, 60000);
});

describe('time away', () => {
  it('pays once, and never for a short break', () => {
    newGame({ seed: 5, name: '', galaxies: 1, size: 'dwarf', chaos: 1 }); run(50); serialize(); const t = G.savedAt;
    expect(awayGain(t + 60_000)).toBe(0); serialize(); const u = G.savedAt;
    expect(awayGain(u + 600_000)).toBeGreaterThan(0); expect(awayGain(u + 600_000)).toBe(0);
  });
});
