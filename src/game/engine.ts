import { CHARMS, EVENT, EVENTS, FOE, FOES, HANDS, HAND_IDS, HERO, MARK_IDS, MARKS, SUITS, TONIC, TONICS, pips, rankName, type Card, type Charm, type Foe, type HandId, type Mark, type Move, type NodeKind, type Suit } from './data';
import { Rng } from './rng';

export interface MapNode { id: number; row: number; col: number; kind: NodeKind; to: number[]; done?: boolean; foe?: string }
export interface Fight {
  foe: string; hp: number; max: number; guard: number; rage: number; bleed: number; stun: number; mi: number; turn: number; kind: Foe['kind'];
  hand: Card[]; draw: Card[]; pile: Card[]; discards: number; extra: number; myGuard: number; sealed: number[]; last: HandId | null; fury: boolean; dealt: number;
}
export interface Offer { kind: 'card' | 'charm' | 'tonic' | 'remove' | 'train'; card?: Card; id?: string; cost: number; sold?: boolean }
export interface Reward { gold: number; cards: Card[]; charms: string[]; tonic: string | null; boss: boolean }
export type Phase = 'map' | 'fight' | 'reward' | 'shop' | 'rest' | 'event' | 'chest' | 'dead' | 'won';
export interface Run {
  v: 1; seed: number; rng: number; nid: number; hero: string; stake: number; act: number; map: MapNode[]; at: number | null; phase: Phase; hp: number; max: number; gold: number;
  deck: Card[]; charms: string[]; tonics: string[]; levels: Record<string, number>; plays: Record<string, number>; coin: boolean; seen: string[];
  fight: Fight | null; reward: Reward | null; shop: Offer[] | null; event: string | null; note: string; removes: number; stats: { best: number; bestHand: string; fights: number; dmg: number; floors: number; elites: number };
}
/** What happened, in order, so the interface can act it out. */
export type Ev =
  | { t: 'play'; hand: HandId; cards: number[]; scoring: number[]; steps: Step[]; dmg: number }
  | { t: 'foeHit'; n: number; blocked: number; why?: string } | { t: 'meHit'; n: number; blocked: number } | { t: 'heal'; n: number } | { t: 'guard'; n: number } | { t: 'gold'; n: number }
  | { t: 'foe'; move: Move | null; text: string } | { t: 'foeHeal'; n: number } | { t: 'break'; card: number } | { t: 'draw'; n: number } | { t: 'saved' } | { t: 'end'; win: boolean };
export interface Step { card: number; text: string; dmg: number }

/** Difficulty per act: enemy health and enemy damage multipliers. */
export const TUNE = { hp: [1.5, 2.1, 2.8], hit: [1.25, 1.45, 1.6] };

let r = new Rng(1);
const roll = <T>(R: Run, f: (g: Rng) => T): T => { r = new Rng(R.rng); const x = f(r); R.rng = r.s; return x; };
export const has = (R: Run, id: string) => R.charms.includes(id);
export const mk = (R: Run, rank: number, s: Suit, m?: Mark): Card => ({ id: R.nid++, r: rank, s, ...(m ? { m } : {}) });
const ash = (R: Run): Card => ({ id: R.nid++, r: 0, s: 'S', ash: true });
export const cardName = (c: Card) => (c.ash ? 'Ash' : `${rankName(c.r)} of ${{ S: 'spades', H: 'hearts', C: 'clubs', D: 'diamonds' }[c.s]}`);

/* ---------- reading a hand ---------- */
export interface Read { hand: HandId; scoring: Card[] }
export function readHand(cards: Card[], R?: Run): Read | null {
  const cs = cards.filter((c) => !c.ash).sort((a, b) => b.r - a.r);
  if (!cs.length) return null;
  const by = new Map<number, Card[]>(); for (const c of cs) by.set(c.r, [...(by.get(c.r) || []), c]);
  const groups = [...by.values()].sort((a, b) => b.length - a.length || b[0].r - a[0].r), g = groups[0], g2 = groups[1] || [];
  const needF = R && has(R, 'inkwell') ? 4 : 5, needS = R && has(R, 'compass') ? 4 : 5;
  let flush: Card[] = []; for (const s of SUITS) { const f = cs.filter((c) => c.s === s || c.m === 'wild'); if (f.length >= needF && f.length > flush.length) flush = f; }
  let straight: Card[] = [];
  const ranks = new Map<number, Card>(); for (const c of cs) if (!ranks.has(c.r)) ranks.set(c.r, c); const ace = ranks.get(14); if (ace) ranks.set(1, ace);
  for (let hi = 14; hi >= needS; hi--) { const run: Card[] = []; for (let k = hi; k >= 1 && ranks.has(k); k--) run.push(ranks.get(k)!); const u = [...new Set(run)].slice(0, 5); if (u.length >= needS) { straight = u; break; } }
  if (g.length >= 5) return { hand: 'five', scoring: g };
  if (flush.length && straight.length && straight.every((c) => flush.includes(c))) return { hand: 'sflush', scoring: straight };
  if (g.length === 4) return { hand: 'quads', scoring: g };
  if (g.length === 3 && g2.length >= 2) return { hand: 'full', scoring: [...g, ...g2.slice(0, 2)] };
  if (flush.length) return { hand: 'flush', scoring: flush };
  if (straight.length) return { hand: 'straight', scoring: straight };
  if (g.length === 3) return { hand: 'trips', scoring: g };
  if (g.length === 2 && g2.length === 2) return { hand: 'two', scoring: [...g, ...g2] };
  if (g.length === 2) return { hand: R && has(R, 'jester') ? 'trips' : 'pair', scoring: g };
  return { hand: 'high', scoring: [cs[0]] };
}
export const handBase = (R: Run, h: HandId) => HANDS[h].base + (R.levels[h] || 0) * HANDS[h].up;

export interface Outcome extends Read { dmg: number; heal: number; guard: number; gold: number; bleed: number; stun: boolean; extra: number; steps: Step[]; notes: string[] }
/** Works out everything a play would do, without doing it. The interface uses it for the live preview. */
export function outcome(R: Run, cards: Card[]): Outcome | null {
  const f = R.fight!, foe = FOE[f.foe], rd = readHand(cards, R);
  if (!rd) return null;
  const h = rd.hand, tr = foe.trait, x = (id: string) => has(R, id), notes: string[] = [], steps: Step[] = [], five = rd.scoring.length >= 5, dbl = h === 'flush' || h === 'sflush' ? 2 : 1;
  let dmg = handBase(R, h), heal = 0, guard = 0, gold = 0, bleed = 0;
  if (x('knuckle')) dmg += 6; if (x('twins') && (h === 'pair' || h === 'two')) dmg += 12; if (x('nail') && h === 'high') dmg += 18; if (x('spur') && !f.last) dmg += 15;
  if (x('teeth')) dmg += Math.min(25, Math.floor(R.gold / 8)); if (x('bellows')) dmg += 6 * f.discards;
  for (const c of [...rd.scoring].sort((a, b) => a.r - b.r)) {
    const face = c.r >= 11 && c.r <= 13, times = (c.m === 'echo' ? 2 : 1) * (x('saint') && c.r === 7 ? 2 : 1);
    for (let i = 0; i < times; i++) {
      let d = tr === 'faceless' && face ? 0 : pips(c.r); const tx: string[] = [];
      if (x('crown') && face) d += 7; if (x('lowlife') && c.r <= 5) d += 8; if (x('saint') && c.r === 7) d += 7; if (x('acehigh') && c.r === 14) { d += 16; guard += 4; }
      if (c.m === 'honed') d += 9; if (c.m === 'brittle') d += 24; if (c.m === 'gilded') { gold += 3; tx.push('+3 gold'); } if (c.m === 'warded') { guard += 6; tx.push('+6 guard'); } if (c.m === 'mending') { heal += 3; tx.push('+3 health'); } if (c.m === 'venom') { bleed += 3; tx.push('bleed 3'); }
      const is = (s: Suit) => c.s === s || c.m === 'wild';
      if (is('S') && tr !== 'nospade') d += (4 + (x('whetstone') ? 3 : 0)) * dbl;
      if (is('H') && tr !== 'redless') { const n = (1 + (x('rosary') ? 1 : 0)) * dbl; heal += n; tx.push(`+${n} health`); }
      if (is('C')) { const n = (3 + (x('horseshoe') ? 2 : 0)) * dbl; guard += n; tx.push(`+${n} guard`); }
      if (is('D') && tr !== 'redless') { const n = (1 + (x('purse') ? 1 : 0)) * dbl; gold += n; tx.push(`+${n} gold`); }
      dmg += d; steps.push({ card: c.id, dmg: d, text: [d ? `+${d}` : '', ...tx].filter(Boolean).join(' ') });
    }
  }
  if (h === 'two') guard += 6; if (h === 'trips') bleed += 4; if (h === 'full') heal += 6;
  if (x('leech')) bleed += 1; if (R.hero === 'digger') bleed += 2;
  let k = 1; const up = (n: number, t: string) => { k *= 1 + n; notes.push(`+${Math.round(n * 100)}% ${t}`); }, cut = (t: string) => { k *= 0.5; notes.push(`Halved: ${t}`); };
  if (x('mirror') && f.last === h) up(0.3, 'cracked mirror'); if (x('ladder') && f.last && HAND_IDS.indexOf(h) > HAND_IDS.indexOf(f.last)) up(0.3, 'ladder'); if (x('candle') && R.hp < R.max / 2) up(0.35, 'last candle'); if (x('reaper') && five) up(0.4, 'reaper’s cut'); if (f.fury) up(0.5, 'gunpowder');
  if (tr === 'pairproof' && (h === 'pair' || h === 'high')) cut('bored by small hands'); if (tr === 'fivecards' && cards.length < 5) cut('fewer than five cards'); if (tr === 'grudge' && f.last === h) cut('same hand as last turn');
  dmg = Math.round(dmg * k); if (tr === 'plated') { dmg = Math.max(1, dmg - 6); notes.push('−6 plated'); }
  if (x('vampire')) heal += Math.min(10, Math.floor(dmg / 8));
  return { ...rd, dmg, heal, guard, gold, bleed, stun: ['quads', 'sflush', 'five'].includes(h), extra: h === 'straight' ? 1 : 0, steps, notes };
}

/* ---------- starting out ---------- */
export function newRun(hero: string, stake: number, seed: number): Run {
  const H = HERO[hero], R: Run = { v: 1, seed, rng: seed | 0, nid: 1, hero, stake, act: 1, map: [], at: null, phase: 'map', hp: H.hp, max: H.hp, gold: H.gold, deck: [], charms: [], tonics: [], levels: {}, plays: {}, coin: false, seen: [], fight: null, reward: null, shop: null, event: null, note: '', removes: 0, stats: { best: 0, bestHand: '', fights: 0, dmg: 0, floors: 0, elites: 0 } };
  for (const s of SUITS) for (let k = 2; k <= 14; k++) {
    if (hero === 'duelist' && k <= 4) continue;
    if (hero === 'widow' && s === 'C' && k <= 9) continue;
    R.deck.push(mk(R, k, s));
  }
  if (hero === 'widow') for (const [k, s] of [[13, 'H'], [12, 'H'], [14, 'S'], [13, 'S']] as [number, Suit][]) R.deck.push(mk(R, k, s));
  if (hero === 'drifter') { R.tonics.push('red'); R.charms.push('spur'); } if (hero === 'digger') R.charms.push('nail');
  if (stake >= 3) R.hp -= 12; if (stake >= 7) R.deck.push(ash(R), ash(R));
  roll(R, () => makeMap(R));
  return R;
}
const ROWS = 7, COLS = 5;
function makeMap(R: Run) {
  const grid: (MapNode | null)[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(null)); let id = 0;
  const get = (row: number, col: number) => (grid[row][col] ||= { id: id++, row, col, kind: 'foe', to: [] });
  const starts = r.sample([0, 1, 2, 3, 4], 3); starts.push(r.pick(starts));
  const edges: [number, number, number][] = [];
  for (const s of starts) {
    let c = s; get(0, c);
    for (let y = 0; y < ROWS - 1; y++) {
      let n = Math.max(0, Math.min(COLS - 1, c + r.int(-1, 1)));
      if (edges.some(([ey, a, b]) => ey === y && ((a < c && b > n) || (a > c && b < n)))) n = c;
      if (edges.some(([ey, a, b]) => ey === y && ((a < c && b > n) || (a > c && b < n)))) { const e = edges.find(([ey, a]) => ey === y && a === c); if (e) n = e[2]; }
      const A = get(y, c), B = get(y + 1, n); if (!A.to.includes(B.id)) A.to.push(B.id); edges.push([y, c, n]); c = n;
    }
  }
  const all = grid.flat().filter(Boolean) as MapNode[], by = (row: number) => all.filter((n) => n.row === row);
  for (const n of all) {
    if (n.row === 0) n.kind = 'foe'; else if (n.row === 3) n.kind = 'chest'; else if (n.row === ROWS - 1) n.kind = 'rest';
    else { const x = r.next(); n.kind = x < 0.4 ? 'foe' : x < 0.62 ? 'event' : x < 0.77 ? 'shop' : x < 0.93 && n.row >= 2 ? 'elite' : 'foe'; }
  }
  for (const row of [4]) { const l = by(row); if (!l.some((n) => n.kind === 'shop')) r.pick(l).kind = 'shop'; }
  const mid = by(5); if (!mid.some((n) => n.kind === 'elite')) r.pick(mid).kind = 'elite';
  const boss: MapNode = { id, row: ROWS, col: 2, kind: 'boss', to: [], foe: r.pick(FOES.filter((f) => f.act === R.act && f.kind === 'boss')).id };
  by(ROWS - 1).forEach((n) => n.to.push(boss.id)); all.push(boss); R.map = all; R.at = null;
}
export const openNodes = (R: Run): MapNode[] => (R.phase !== 'map' ? [] : R.at === null ? R.map.filter((n) => n.row === 0) : R.map.filter((n) => R.map.find((m) => m.id === R.at)!.to.includes(n.id)));

export function enter(R: Run, id: number): Ev[] {
  const n = openNodes(R).find((x) => x.id === id); if (!n) return [];
  R.at = id; n.done = true; R.stats.floors++; R.note = '';
  return roll(R, () => {
    switch (n.kind) {
      case 'foe': case 'elite': case 'boss': return startFight(R, n);
      case 'shop': R.shop = stock(R); R.phase = 'shop'; break;
      case 'rest': R.phase = 'rest'; break;
      case 'chest': R.reward = { gold: r.int(8, 16), cards: [], charms: [charmFor(R)], tonic: null, boss: false }; R.phase = 'chest'; break;
      case 'event': { const pool = EVENTS.filter((e) => !R.seen.includes(e.id)); const e = r.pick(pool.length ? pool : EVENTS); R.seen.push(e.id); R.event = e.id; R.phase = 'event'; }
    }
    return [];
  });
}
function startFight(R: Run, n: MapNode): Ev[] {
  const pool = FOES.filter((f) => f.act === R.act && f.kind === n.kind), fresh = pool.filter((f) => !R.seen.includes(f.id)), foe = n.foe ? FOE[n.foe] : r.pick(fresh.length ? fresh : pool); R.seen.push(foe.id);
  const max = Math.round(foe.hp * (0.86 + n.row * 0.025) * TUNE.hp[R.act - 1] * (R.stake >= 1 ? 1.12 : 1) * (R.stake >= 4 && foe.kind === 'boss' ? 1.2 : 1));
  R.fight = { foe: foe.id, hp: max, max, guard: 0, rage: R.stake >= 2 ? (R.stake >= 6 && foe.kind === 'elite' ? 4 : 1) : 0, bleed: 0, stun: 0, mi: 0, turn: 1, kind: foe.kind, hand: [], draw: r.shuffle(R.deck.map((c) => ({ ...c }))), pile: [], discards: 0, extra: 0, myGuard: has(R, 'boots') ? 10 : 0, sealed: [], last: null, fury: false, dealt: 0 };
  R.phase = 'fight'; R.fight.discards = maxDiscards(R); return deal(R);
}
export const handSize = (R: Run) => 8 + (has(R, 'glove') ? 1 : 0) - (FOE[R.fight!.foe].trait === 'shorthand' ? 1 : 0);
export const maxDiscards = (R: Run) => 2 + (has(R, 'monocle') ? 1 : 0) + (R.hero === 'duelist' ? 1 : 0) - (FOE[R.fight!.foe].trait === 'miser' ? 1 : 0);
function deal(R: Run, n = Math.max(0, handSize(R) - R.fight!.hand.length)): Ev[] {
  const f = R.fight!; let got = 0;
  for (let i = 0; i < n; i++) { if (!f.draw.length) { f.draw = r.shuffle(f.pile); f.pile = []; } const c = f.draw.pop(); if (!c) break; f.hand.push(c); got++; }
  return [{ t: 'draw', n: got }];
}
export const nextMove = (R: Run): Move | null => { const f = R.fight!; if (f.stun || (has(R, 'hourglass') && f.turn % 4 === 0)) return null; const m = FOE[f.foe].moves; return m[f.mi % m.length]; };
export const moveDamage = (R: Run, m: Move) => (m.k === 'hit' ? Math.round(m.n * TUNE.hit[R.act - 1]) + R.fight!.rage : 0);

/* ---------- the fight ---------- */
function heal(R: Run, n: number, ev: Ev[]) {
  const got = Math.min(n, R.max - R.hp); R.hp += got; if (got) ev.push({ t: 'heal', n: got });
  if (R.hero === 'widow' && R.fight && n > got) { R.fight.myGuard += n - got; ev.push({ t: 'guard', n: n - got }); }
}
function hurtFoe(R: Run, n: number, ev: Ev[], pierce = false, why?: string) {
  const f = R.fight!, b = pierce ? 0 : Math.min(f.guard, n); f.guard -= b; f.hp -= n - b; f.dealt += n - b; R.stats.dmg += n - b; ev.push({ t: 'foeHit', n: n - b, blocked: b, why });
}
function hurtMe(R: Run, n: number, ev: Ev[]): boolean {
  const f = R.fight!, b = Math.min(f.myGuard, n); f.myGuard -= b; R.hp -= n - b; ev.push({ t: 'meHit', n: n - b, blocked: b });
  if (R.hp <= 0) { if (has(R, 'coin') && !R.coin) { R.coin = true; R.hp = Math.min(25, R.max); ev.push({ t: 'saved' }); return false; } R.hp = 0; R.phase = 'dead'; ev.push({ t: 'end', win: false }); return true; }
  return false;
}
function won(R: Run, ev: Ev[]): boolean {
  const f = R.fight!; if (f.hp > 0) return false;
  const foe = FOE[f.foe], k = foe.kind; f.hp = 0; ev.push({ t: 'end', win: true }); R.stats.fights++; if (k === 'elite') R.stats.elites++;
  if (has(R, 'flask')) R.hp = Math.min(R.max, R.hp + 5);
  const gold = Math.round((k === 'boss' ? r.int(45, 60) : k === 'elite' ? r.int(24, 32) : r.int(11, 18)) * (1 + R.act * 0.1)); R.gold += gold;
  if (k === 'boss' && R.act === 3) { R.phase = 'won'; R.fight = null; return true; }
  const charms = k === 'boss' ? r.sample(freeCharms(R).filter((c) => c.tier >= 2), 3).map((c) => c.id) : k === 'elite' ? [charmFor(R)] : [];
  R.reward = { gold, cards: [0, 1, 2].map(() => offerCard(R)), charms: charms.filter(Boolean), tonic: r.chance(0.35) && R.tonics.length < 3 ? r.pick(TONICS).id : null, boss: k === 'boss' }; R.phase = 'reward'; R.fight = null; return true;
}
export function discard(R: Run, ids: number[]): Ev[] {
  const f = R.fight!; if (R.phase !== 'fight' || !f.discards || !ids.length || ids.length > 5) return [];
  return roll(R, () => {
    const ev: Ev[] = [], out = f.hand.filter((c) => ids.includes(c.id)); f.discards--; f.hand = f.hand.filter((c) => !ids.includes(c.id)); f.sealed = f.sealed.filter((i) => !ids.includes(i));
    for (const c of out) { if (c.ash && has(R, 'sieve')) hurtFoe(R, 10, ev, true, 'Ash sieve'); else f.pile.push(c); }
    if (has(R, 'crumbs')) heal(R, 1, ev);
    if (won(R, ev)) return ev; ev.push(...deal(R)); return ev;
  });
}
export function play(R: Run, ids: number[]): Ev[] {
  const f = R.fight!; if (R.phase !== 'fight' || !ids.length || ids.length > 5 || ids.some((i) => f.sealed.includes(i))) return [];
  const cards = f.hand.filter((c) => ids.includes(c.id)), o = outcome(R, cards); if (!o) return [];
  return roll(R, () => {
    const ev: Ev[] = [{ t: 'play', hand: o.hand, cards: cards.map((c) => c.id), scoring: o.scoring.map((c) => c.id), steps: o.steps, dmg: o.dmg }];
    R.plays[o.hand] = (R.plays[o.hand] || 0) + 1; if (o.dmg > R.stats.best) { R.stats.best = o.dmg; R.stats.bestHand = HANDS[o.hand].name; }
    f.fury = false; hurtFoe(R, o.dmg, ev);
    if (o.heal) heal(R, o.heal, ev); if (o.guard) { f.myGuard += o.guard; ev.push({ t: 'guard', n: o.guard }); } if (o.gold) { R.gold += o.gold; ev.push({ t: 'gold', n: o.gold }); }
    f.bleed += o.bleed; if (o.stun) f.stun = 1; f.extra = o.extra; f.last = o.hand; f.hand = f.hand.filter((c) => !ids.includes(c.id));
    for (const c of cards) {
      const scored = o.scoring.includes(c);
      if (c.m === 'brittle' && scored && r.chance(0.25)) { R.deck = R.deck.filter((d) => d.id !== c.id); ev.push({ t: 'break', card: c.id }); }
      else if (c.m === 'loyal') f.hand.push(c); else f.pile.push(c);
    }
    if (has(R, 'noose') && f.hp > 0 && f.hp < f.max * 0.2) hurtFoe(R, f.hp, ev, true, 'Spare noose');
    if (won(R, ev)) return ev;
    if (FOE[f.foe].trait === 'thorns' && hurtMe(R, 3, ev)) return ev;
    foeTurn(R, ev); return ev;
  });
}
/** Give up the turn when nothing in hand can be played. */
export function pass(R: Run): Ev[] { if (R.phase !== 'fight') return []; return roll(R, () => { const ev: Ev[] = []; R.fight!.last = null; foeTurn(R, ev); return ev; }); }
function foeTurn(R: Run, ev: Ev[]) {
  const f = R.fight!, foe = FOE[f.foe], m = nextMove(R); f.guard = 0; f.sealed = [];
  if (f.bleed) { hurtFoe(R, f.bleed + (has(R, 'spoon') ? 2 : 0), ev, true, 'Bleed'); f.bleed = Math.max(0, f.bleed - 1); if (won(R, ev)) return; }
  if (foe.trait === 'mend' && f.hp < f.max) { const n = Math.min(5, f.max - f.hp); f.hp += n; ev.push({ t: 'foeHeal', n }); }
  let seal = 0;
  if (!m) { ev.push({ t: 'foe', move: null, text: f.stun ? 'Stunned' : 'The watch has stopped' }); f.stun = 0; }
  else {
    f.mi++; ev.push({ t: 'foe', move: m, text: moveText(R, m) });
    if (m.k === 'hit') for (let i = 0; i < (m.x || 1); i++) { if (hurtMe(R, moveDamage(R, m), ev)) return; if (has(R, 'thorn')) { hurtFoe(R, 7, ev, true, 'Barbed deck'); if (won(R, ev)) return; } }
    if (m.k === 'guard') f.guard = m.n; if (m.k === 'heal') { const n = Math.min(m.n, f.max - f.hp); f.hp += n; ev.push({ t: 'foeHeal', n }); } if (m.k === 'rage') f.rage += m.n;
    if (m.k === 'steal') { const n = Math.min(R.gold, m.n); R.gold -= n; ev.push({ t: 'gold', n: -n }); } if (m.k === 'ash') for (let i = 0; i < m.n; i++) f.draw.splice(r.int(Math.max(0, f.draw.length - 8), f.draw.length), 0, ash(R)); if (m.k === 'seal') seal = m.n;
  }
  if (foe.trait === 'rising') f.rage += 1;
  f.turn++; if (!has(R, 'heartless')) f.myGuard = 0; f.discards = maxDiscards(R) + f.extra; f.extra = 0;
  ev.push(...deal(R)); if (seal) f.sealed = r.sample(f.hand.filter((c) => !c.ash), seal).map((c) => c.id);
}
export function moveText(R: Run, m: Move): string {
  switch (m.k) {
    case 'hit': return m.x ? `Hits ${m.x} times for ${moveDamage(R, m)}` : `Hits for ${moveDamage(R, m)}`; case 'guard': return `Guards ${m.n}`; case 'ash': return `Slips ${m.n} Ash into your deck`;
    case 'steal': return `Steals ${m.n} gold`; case 'seal': return `Seals ${m.n} of your cards`; case 'heal': return `Heals ${m.n}`; case 'rage': return `Hits ${m.n} harder from now on`; case 'wait': return 'Waits';
  }
}
export function useTonic(R: Run, slot: number, ids: number[] = []): { ev: Ev[]; err?: string } {
  const f = R.fight, id = R.tonics[slot], T = TONIC[id]; if (!f || R.phase !== 'fight' || !T) return { ev: [], err: 'Tonics are for fights.' };
  const cards = ids.map((i) => f.hand.find((c) => c.id === i)!).filter((c) => c && !c.ash); if (T.pick && !cards.length) return { ev: [], err: 'Select cards first.' }; if (T.pick && cards.length > T.pick) return { ev: [], err: `Select no more than ${T.pick}.` };
  return roll(R, () => {
    const ev: Ev[] = [], perm = (c: Card, ch: Partial<Card>) => { Object.assign(c, ch); const d = R.deck.find((x) => x.id === c.id); if (d) Object.assign(d, ch); };
    R.tonics.splice(slot, 1);
    if (id === 'red') heal(R, 18, ev); if (id === 'iron') { f.myGuard += 22; ev.push({ t: 'guard', n: 22 }); } if (id === 'smoke') f.stun = 1; if (id === 'acid') f.bleed += 9; if (id === 'fury') f.fury = true;
    if (id === 'redraw') { f.pile.push(...f.hand); f.hand = []; f.sealed = []; ev.push(...deal(R)); }
    if (id === 'dye') cards.forEach((c) => perm(c, { s: cards[0].s })); if (id === 'forge') cards.forEach((c) => perm(c, { r: Math.min(14, c.r + 1) }));
    if (id === 'twin') { const c = { ...cards[0], id: R.nid++ }; f.hand.push(c); R.deck.push({ ...c }); }
    return { ev };
  });
}

/* ---------- rewards, shops, strangers ---------- */
const freeCharms = (R: Run) => CHARMS.filter((c) => !has(R, c.id));
function charmFor(R: Run, min = 1): string { const x = r.next(), t = x < 0.55 ? 1 : x < 0.9 ? 2 : 3, free = freeCharms(R).filter((c) => c.tier >= min), l = free.filter((c) => c.tier === t); return (r.pick(l.length ? l : free) as Charm | undefined)?.id || ''; }
function offerCard(R: Run): Card { return mk(R, r.chance(0.3) ? r.int(11, 14) : r.int(2, 14), r.pick(SUITS), r.pick(MARK_IDS)); }
export function gainCharm(R: Run, id: string) { if (id && !has(R, id)) R.charms.push(id); }
export function takeCard(R: Run, i: number) { const c = R.reward?.cards[i]; if (c) { R.deck.push(c); R.reward!.cards = []; } }
export function takeCharm(R: Run, id: string) { if (R.reward?.charms.includes(id)) { gainCharm(R, id); R.reward.charms = []; } }
export function takeTonic(R: Run) { const t = R.reward?.tonic; if (t && R.tonics.length < 3) { R.tonics.push(t); R.reward!.tonic = null; } }
export function leave(R: Run) {
  if (R.phase === 'chest' && R.reward) R.gold += R.reward.gold;
  const boss = R.phase === 'reward' && R.reward?.boss; R.reward = null; R.shop = null; R.event = null; R.note = ''; R.phase = 'map';
  if (boss) { R.act++; R.hp = Math.min(R.max, R.hp + Math.round(R.max * 0.5)); roll(R, () => makeMap(R)); }
}
function stock(R: Run): Offer[] {
  const k = has(R, 'ledger') ? 0.75 : 1, p = (n: number) => Math.round(n * k), charms = r.sample(freeCharms(R), 3);
  return [...charms.map((c): Offer => ({ kind: 'charm', id: c.id, cost: p([0, 42, 62, 88][c.tier] + r.int(-4, 4)) })), ...[0, 1, 2].map((): Offer => ({ kind: 'card', card: offerCard(R), cost: p(r.int(14, 22)) })), ...r.sample(TONICS, 2).map((t): Offer => ({ kind: 'tonic', id: t.id, cost: p(r.int(12, 18)) })), { kind: 'train', cost: p(34) }, { kind: 'remove', cost: p(18 + R.removes * 8) }];
}
export function buy(R: Run, i: number, target?: string | number): string | null {
  const o = R.shop?.[i]; if (!o || o.sold) return 'Sold.'; if (R.gold < o.cost) return 'Not enough gold.'; if (o.kind === 'tonic' && R.tonics.length >= 3) return 'You can carry three tonics.';
  if (o.kind === 'remove') { if (R.deck.length <= 20) return 'Your deck is as thin as the house allows.'; R.deck = R.deck.filter((c) => c.id !== target); R.removes++; }
  if (o.kind === 'train') train(R, target as HandId); if (o.kind === 'card') R.deck.push(o.card!); if (o.kind === 'charm') gainCharm(R, o.id!); if (o.kind === 'tonic') R.tonics.push(o.id!);
  R.gold -= o.cost; o.sold = true; return null;
}
export const train = (R: Run, h: HandId, n = 1) => { R.levels[h] = (R.levels[h] || 0) + n; };
export const restHeal = (R: Run) => Math.round(R.max * (R.stake >= 5 ? 0.25 : 0.35));
export function rest(R: Run, what: 'sleep' | 'train' | 'burn', target?: string | number) {
  if (R.phase !== 'rest') return; if (what === 'sleep') R.hp = Math.min(R.max, R.hp + restHeal(R)); if (what === 'train') train(R, target as HandId); if (what === 'burn') R.deck = R.deck.filter((c) => c.id !== target); leave(R);
}
/** Returns text for what happened, or null when the choice still needs a card. */
export function choose(R: Run, i: number, target?: number): string | null {
  const c = EVENT[R.event!]?.choices[i]; if (!c) return '';
  if ((c.do === 'remove' || c.do === 'smith') && target === undefined) return null;
  return roll(R, () => {
    const lose = (n: number) => { R.hp = Math.max(1, R.hp - n); }, charm = (min = 1) => { const id = charmFor(R, min); gainCharm(R, id); return id ? CHARMS.find((x) => x.id === id)!.name : 'nothing'; }, name = (h: HandId) => HANDS[h].name.toLowerCase();
    let t = 'You walk on.';
    switch (c.do) {
      case 'pay20charm': if (R.gold < 20) return 'You do not have 20 gold.'; R.gold -= 20; t = `The rope comes up with a charm on it: ${charm()}.`; break;
      case 'drink': R.hp = Math.min(R.max, R.hp + 20); R.deck.push(ash(R), ash(R)); t = 'Cold, sweet, and gritty at the end.'; break;
      case 'mirror': { const m = R.deck.filter((x) => x.m), k = m.length ? { ...r.pick(m), id: R.nid++ } : mk(R, r.int(8, 14), r.pick(SUITS), 'echo'); R.deck.push(k); t = `You gain ${MARKS[k.m!].name.toLowerCase()} ${cardName(k)}.`; break; }
      case 'break': { lose(8); const h = r.sample(HAND_IDS.slice(0, 7), 2); h.forEach((x) => train(R, x)); t = `Seven years’ worth of practice: ${h.map(name).join(' and ')}.`; break; }
      case 'dig': lose(10); t = `Six feet down, in your own pocket: ${charm()}.`; break;
      case 'remove': R.deck = R.deck.filter((x) => x.id !== target); t = 'The ground closes over it.'; break;
      case 'heal10': R.hp = Math.min(R.max, R.hp + 10); t = 'You feel lighter.'; break;
      case 'trainbest': { const h = (Object.entries(R.plays).sort((a, b) => b[1] - a[1])[0]?.[0] || 'pair') as HandId; train(R, h); t = `Your fingers remember the ${name(h)}.`; break; }
      case 'maxhp': R.max += 6; R.hp += 6; t = 'You leave with a slower pulse.'; break;
      case 'bet': if (R.gold < 25) return 'You do not have 25 gold.'; if (r.chance(0.5)) { R.gold += 60; t = 'Heads. He counts out 60 gold and does not smile.'; } else { R.gold -= 25; t = 'Tails. It was always going to be tails.'; } break;
      case 'gold8': R.gold += 8; t = 'He tips you for your honesty.'; break;
      case 'smith': { if (R.gold < 15) return 'You do not have 15 gold.'; R.gold -= 15; const d = R.deck.find((x) => x.id === target); if (d) { d.m = r.pick(MARK_IDS.filter((m) => m !== d.m)); t = `${cardName(d)[0].toUpperCase() + cardName(d).slice(1)} is now ${MARKS[d.m].name.toLowerCase()}.`; } break; }
      case 'bellows': lose(6); R.gold += 25; t = 'Honest work. It hurts.'; break;
      case 'tonics': for (let k = 0; k < 2 && R.tonics.length < 3; k++) R.tonics.push(r.pick(TONICS).id); t = 'They clink nicely.'; break;
      case 'surgery': R.max = Math.max(20, R.max - 12); R.hp = Math.min(R.hp, R.max); t = `He leaves something inside you: ${charm(2)}.`; break;
    }
    R.note = t; return t;
  });
}
/** Sorting helpers and the score shown at the end of a run. */
export const score = (R: Run) => Math.round((R.stats.floors * 25 + R.stats.elites * 60 + (R.act - 1) * 200 + (R.phase === 'won' ? 1000 : 0) + R.stats.best) * (1 + R.stake * 0.15));
