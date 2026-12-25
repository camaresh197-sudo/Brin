import type { Card, HandId } from '../src/game/data';
import * as E from '../src/game/engine';
import { FOE } from '../src/game/data';

const subsets = (c: Card[]) => { const o: Card[][] = []; for (let m = 1; m < 1 << c.length; m++) { const s = c.filter((_, i) => m & (1 << i)); if (s.length <= 5) o.push(s); } return o; };
/** A sensible but unimaginative player, used to test every path and to judge difficulty. */
export function fightTurn(R: E.Run) {
  const f = R.fight!, ok = f.hand.filter((c) => !c.ash && !f.sealed.includes(c.id)), m = E.nextMove(R), inc = m && m.k === 'hit' ? E.moveDamage(R, m) * (m.x || 1) : 0;
  if (R.tonics.length && (R.hp < R.max * 0.45 || f.kind !== 'foe')) { const i = R.tonics.findIndex((t) => (t === 'red' && R.hp < R.max - 18) || (t === 'iron' && inc > 14) || (t === 'smoke' && inc > 14) || t === 'acid' || t === 'fury'); if (i >= 0) { E.useTonic(R, i); return; } }
  let best: Card[] | null = null, bv = -1; for (const s of subsets(ok)) { const o = E.outcome(R, s); if (!o) continue; const kill = o.dmg >= f.hp + f.guard, v = (kill ? 1000 : 0) + o.dmg + o.bleed * 3 + Math.min(inc, o.guard) * 1.6 + Math.min(R.max - R.hp, o.heal) * 1.8 + (o.stun ? inc * 1.6 : 0) - s.length * 0.01; if (v > bv) { bv = v; best = s; } }
  if (!best) { if (f.discards) E.discard(R, f.hand.filter((c) => c.ash).slice(0, 5).map((c) => c.id)); if (R.phase === 'fight' && !f.hand.some((c) => !c.ash && !f.sealed.includes(c.id))) E.pass(R); return; }
  if (f.discards && bv < 1000) {
    const o = E.outcome(R, best)!, rank = ['high', 'pair', 'two', 'trips', 'straight', 'flush', 'full', 'quads', 'sflush', 'five'].indexOf(o.hand);
    if (rank < 4) { // chase a four-card flush, otherwise keep the groups
      const suit = (['S', 'H', 'C', 'D'] as const).map((s) => ok.filter((c) => c.s === s || c.m === 'wild')).sort((a, b) => b.length - a.length)[0], keep = suit.length >= 4 && rank < 3 ? suit : rank ? ok.filter((c) => ok.filter((d) => d.r === c.r).length > 1) : ok.slice().sort((a, b) => b.r - a.r).slice(0, 3);
      const th = f.hand.filter((c) => !keep.includes(c)).sort((a, b) => a.r - b.r).slice(0, 5); if (th.length) { E.discard(R, th.map((c) => c.id)); return; }
    }
  }
  E.play(R, best.map((c) => c.id));
}
export function step(R: E.Run) {
  const fav = (Object.entries(R.plays).sort((a, b) => b[1] - a[1])[0]?.[0] || 'pair') as HandId, junk = () => R.deck.slice().sort((a, b) => (a.ash ? -1 : a.r + (a.m ? 20 : 0)) - (b.ash ? -1 : b.r + (b.m ? 20 : 0)))[0].id;
  switch (R.phase) {
    case 'map': { const o = E.openNodes(R), v = (k: string) => ({ elite: R.hp > R.max * 0.75 ? 6 : 0, foe: 3, event: 4, shop: R.gold > 45 ? 7 : 2, rest: 5, chest: 6, boss: 9 })[k] || 0; o.sort((a, b) => v(b.kind) - v(a.kind)); E.enter(R, o[0].id); break; }
    case 'fight': fightTurn(R); break;
    case 'reward': case 'chest': if (R.reward!.charms[0]) E.takeCharm(R, R.reward!.charms[0]); E.takeTonic(R); if (R.reward!.cards.length) E.takeCard(R, 0); E.leave(R); break;
    case 'shop': R.shop!.forEach((o, i) => { if (o.kind === 'charm' || o.kind === 'card') E.buy(R, i); }); R.shop!.forEach((o, i) => { if (o.kind === 'train') E.buy(R, i, fav); if (o.kind === 'remove' && R.deck.length > 24) E.buy(R, i, junk()); }); E.leave(R); break;
    case 'rest': if (R.hp < R.max * 0.7) E.rest(R, 'sleep'); else E.rest(R, 'train', fav); break;
    case 'event': E.choose(R, R.rng & 1, junk()); E.leave(R); break;
  }
}
export function autoRun(hero: string, stake: number, seed: number) { const R = E.newRun(hero, stake, seed); let n = 0; while (R.phase !== 'dead' && R.phase !== 'won' && n++ < 4000) step(R); return { R, n }; }
export const foeOf = (R: E.Run) => (R.map.find((m) => m.id === R.at)?.kind || '') + ' act ' + R.act + (R.fight ? ' ' + FOE[R.fight.foe].name : '');
