import { describe, expect, it } from 'vitest';
import * as E from '../src/game/engine';
import { CHARMS, EVENTS, FOES, HAND_IDS, HEROES, MARK_IDS, TONICS, type Card, type HandId, type Suit } from '../src/game/data';

let id = 1000;
const cs = (t: string): Card[] => t.split(' ').map((x) => ({ id: id++, r: { A: 14, K: 13, Q: 12, J: 11, T: 10 }[x[0]] || Number(x[0]), s: x[1] as Suit }));
const fight = (foe = 'rat', seed = 5) => { const R = E.newRun('drifter', 0, seed); R.charms = []; R.tonics = []; const n = R.map.find((m) => m.row === 0)!; n.foe = foe; E.enter(R, n.id); return R; };
const give = (R: E.Run, t: string) => { const c = cs(t); R.fight!.hand = c; return c.map((x) => x.id); };

describe('reading hands', () => {
  const T: [string, HandId, number][] = [['AS', 'high', 1], ['2S 9H', 'high', 1], ['9S 9H 4C', 'pair', 2], ['9S 9H 4C 4D KS', 'two', 4], ['9S 9H 9C 4D KS', 'trips', 3], ['5S 6H 7C 8D 9S', 'straight', 5], ['AS 2H 3C 4D 5S', 'straight', 5], ['TS JH QC KD AS', 'straight', 5], ['QS KH AC 2D 3S', 'high', 1], ['2S 5S 9S JS KS', 'flush', 5], ['9S 9H 9C 4D 4S', 'full', 5], ['9S 9H 9C 9D 4S', 'quads', 4], ['5H 6H 7H 8H 9H', 'sflush', 5], ['9S 9H 9C 9D 9S', 'five', 5], ['5S 6H 7C 8D', 'high', 1]];
  for (const [t, h, n] of T) it(`${t} is ${h}`, () => { const x = E.readHand(cs(t))!; expect([x.hand, x.scoring.length]).toEqual([h, n]); });
  it('charms bend the rules', () => { const R = fight(); R.charms = ['compass', 'inkwell', 'jester']; expect(E.readHand(cs('5S 6H 7C 8D'), R)!.hand).toBe('straight'); expect(E.readHand(cs('5S 6S 7S 9S'), R)!.hand).toBe('flush'); expect(E.readHand(cs('5S 5H'), R)!.hand).toBe('trips'); });
  it('wild counts as every suit and ash as nothing', () => { const c = cs('2S 5S 9S JS KH'); c[4].m = 'wild'; expect(E.readHand(c)!.hand).toBe('flush'); expect(E.readHand([{ id: 1, r: 0, s: 'S', ash: true }])).toBeNull(); });
});
describe('fighting', () => {
  it('scores a pair of eights exactly', () => { const R = fight(); give(R, '8S 8C'); const o = E.outcome(R, R.fight!.hand)!; expect([o.dmg, o.guard, o.heal]).toEqual([10 + 8 + 8 + 4, 3, 0]); });
  it('flush doubles its suit', () => { const R = fight(); give(R, '2H 5H 9H JH KH'); expect(E.outcome(R, R.fight!.hand)!.heal).toBe(10); });
  it('does what the preview promised', () => { const R = fight('drunk'); const ids = give(R, '8S 8C'), o = E.outcome(R, R.fight!.hand)!, hp = R.fight!.hp; E.play(R, ids); expect(R.fight!.hp).toBe(hp - o.dmg); });
  it('guard absorbs the answering blow', () => { const R = fight('drunk'); const hp = R.hp; E.play(R, give(R, '8C 8C')); expect(R.hp).toBe(hp - (Math.round(9 * E.TUNE.hit[0]) - 6)); });
  it('stuns with four of a kind', () => { const R = fight('butcher'); R.fight!.hp = R.fight!.max = 900; R.fight!.mi = 0; const hp = R.hp; E.play(R, give(R, '8C 8C 8D 8D')); expect(R.hp).toBe(hp); expect(R.fight!.myGuard).toBe(0); });
  it('refuses sealed cards, empty plays and a third discard', () => { const R = fight(); const ids = give(R, '8C 8C 3D 4D 5S 6S 7H 9H'); R.fight!.sealed = [ids[0]]; expect(E.play(R, [ids[0]])).toEqual([]); expect(E.play(R, [])).toEqual([]); E.discard(R, [ids[1]]); E.discard(R, [ids[2]]); expect(E.discard(R, [ids[3]])).toEqual([]); });
  it('traits bite', () => { const p = '9S 9H'; const base = E.outcome(fight('rat'), cs(p))!.dmg; expect(E.outcome(fight('barkeep'), cs(p))!.dmg).toBe(Math.round(base / 2)); expect(E.outcome(fight('preacher'), cs(p))!.dmg).toBe(base - 4); });
  it('the ferryman pays once', () => { const R = fight('drunk'); R.charms = ['coin']; R.hp = 1; E.play(R, give(R, '2D')); expect(R.hp).toBe(25); R.hp = 1; R.fight!.mi = 0; E.play(R, give(R, '2D')); expect(R.phase).toBe('dead'); });
  it('every tonic works', () => { for (const t of TONICS) { const R = fight('drunk'); R.tonics = [t.id]; const ids = give(R, '8C 7C 3D'); expect(E.useTonic(R, 0, t.pick ? [ids[0]] : []).err, t.id).toBeUndefined(); expect(R.tonics.length).toBe(0); } });
  it('no card is ever lost or doubled in a fight', () => { const R = fight('drunk'); R.fight!.hp = R.fight!.max = 1e6; for (let i = 0; i < 40; i++) { R.hp = 70; const f = R.fight!; E.discard(R, f.hand.slice(0, 3).map((c) => c.id)); E.play(R, R.fight!.hand.slice(0, 5).map((c) => c.id)); const all = [...f.hand, ...f.draw, ...f.pile].filter((c) => !c.ash).map((c) => c.id); expect(new Set(all).size).toBe(52); expect(all.length).toBe(52); } });
});
describe('the road', () => {
  it('maps always reach the boss and never strand you', () => { for (let s = 1; s < 200; s++) { const R = E.newRun('drifter', 0, s); for (const n of R.map) { if (n.kind !== 'boss') { expect(n.to.length).toBeGreaterThan(0); for (const t of n.to) expect(R.map.find((m) => m.id === t)!.row).toBe(n.row + 1); } if (n.row) expect(R.map.some((m) => m.to.includes(n.id))).toBe(true); } } });
  it('every stranger’s every choice resolves', () => { for (const e of EVENTS) e.choices.forEach((_, i) => { const R = E.newRun('drifter', 0, 3); R.gold = 99; R.phase = 'event'; R.event = e.id; expect(E.choose(R, i, R.deck[0].id), e.id).toBeTruthy(); }); });
  it('same seed, same run', () => { const a = E.newRun('widow', 2, 77), b = E.newRun('widow', 2, 77); expect(a).toEqual(b); });
  it('has unique ids everywhere', () => { for (const l of [CHARMS, FOES, TONICS, EVENTS, HEROES]) expect(new Set(l.map((x) => x.id)).size).toBe(l.length); expect(MARK_IDS.length + HAND_IDS.length).toBe(19); });
});
