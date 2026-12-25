import { describe, expect, it } from 'vitest';
import { newGame, step } from '../src/sim/game';
import { G } from '../src/sim/state';
import { cast, setStance } from '../src/sim/powers';
import { home } from './helpers';

describe('pacing', () => {
  it('reports the home world timeline', () => {
    for (const seed of [1, 2, 3, 4]) {
      newGame({ seed, name: '', galaxies: 1, size: 'medium', chaos: 2 }); cast('seed', { planet: home() }); setStance(home(), 'nurture');
      const marks: string[] = []; let k = '';
      for (let i = 0; i < 3000; i++) { step(); const p = home(), s = p.civ ? `A${p.civ.age}` : `L${p.life?.stage}`; if (s !== k) { k = s; marks.push(`${s}@${i}(+${G.income.toFixed(1)},pop${p.civ ? p.civ.pop.toFixed(1) : 0},hap${p.civ ? p.civ.happy | 0 : 0},b${p.grid.filter(Boolean).length})`); } }
      console.log(marks.join(' '), 'essence', G.essence | 0);
      expect(marks.some((m) => m.startsWith('A0'))).toBe(true);
    }
  }, 30000);
});
