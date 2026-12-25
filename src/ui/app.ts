import * as E from '../game/engine';
import { ACTS, CHARM, EVENT, FOE, HANDS, HAND_IDS, HERO, HEROES, MARKS, NODES, STAKES, SUIT, SUITS, TONIC, TRAITS, rankName, type Card, type HandId } from '../game/data';
import { ICONS } from './icons.gen';
import { applyInsets, exitApp, loadGame, saveGame, vibrate } from '../platform';
import { initAudio, pauseAudio, resumeAudio, setSound, sfx } from '../audio';

const ic = (n: string, c = '') => `<svg class="ic ${c}" viewBox="0 0 512 512" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
interface Meta { v: 1; unlocked: string[]; stakes: Record<string, number>; runs: number; wins: number; best: number; sound: boolean; haptics: boolean; fast: boolean; tips: number }
const META: Meta = { v: 1, unlocked: ['drifter'], stakes: {}, runs: 0, wins: 0, best: 0, sound: true, haptics: true, fast: false, tips: 0 };
const TIPS = ['Tap up to five cards that make a poker hand. The line above your cards shows what it will do.', 'No good hand? Discard bad cards and draw new ones, twice a turn.', 'The enemy moves after every hand you play. Its next move is written above it.', 'Suits matter: spades hurt, hearts heal, clubs guard, diamonds pay.'];

export class App {
  R: E.Run | null = null; meta: Meta = { ...META }; sel: number[] = []; busy = false; sort: 'rank' | 'suit' = 'rank'; sheet = ''; hero = 'drifter'; stake = 0; arg = 0;
  /** Numbers on screen; they trail the real ones while a turn is being acted out. */
  private shown: { foe: number; hp: number; guard: number; gold: number; foeGuard: number } | null = null; private pickFor: ((id: number) => void) | null = null; private prev = ''; private fresh = new Set<number>(); private known = new Set<number>();

  constructor(private root: HTMLElement) {
    root.innerHTML = '<main id="scene"></main><div id="shade" data-a="close"></div><section id="sheet"></section><div id="toast"></div>';
    try { const d = JSON.parse(loadGame() || '{}'); if (d.meta?.v === 1) this.meta = { ...META, ...d.meta }; if (d.run?.v === 1) this.R = d.run; } catch { /* start clean */ }
    applyInsets(); setSound(this.meta.sound); addEventListener('resize', applyInsets);
    root.addEventListener('pointerdown', initAudio, true);
    root.addEventListener('click', (e) => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (t) { const [a, ...v] = t.dataset.a!.split(':'); this.act(a, v.join(':')); } });
    document.addEventListener('visibilitychange', () => (document.hidden ? (this.save(), pauseAudio()) : resumeAudio()));
    window.__pause = () => { this.save(); pauseAudio(); }; window.__resume = () => resumeAudio(); window.__back = () => this.back();
    this.screen = 'title'; this.draw();
  }
  screen: 'title' | 'pick' | 'run' = 'title';
  private save() { saveGame(JSON.stringify({ meta: this.meta, run: this.R })); }
  private back() { if (this.sheet) { this.pickFor = null; this.close(); return true; } if (this.screen !== 'title') { this.screen = 'title'; this.draw(); return true; } this.save(); exitApp(); return true; }
  private $ = (q: string) => this.root.querySelector<HTMLElement>(q)!;
  private toast(t: string) { const d = this.$('#toast'); d.textContent = t; d.className = ''; void d.offsetWidth; d.className = 'on'; }
  private buzz(n: number) { if (this.meta.haptics) vibrate(n); }
  private t(ms: number) { return wait(this.meta.fast ? ms * 0.45 : ms); }

  private act(a: string, v: string) {
    if (this.busy) return; const R = this.R, n = Number(v);
    switch (a) {
      case 'close': this.pickFor = null; this.close(); return;
      case 'continue': this.screen = 'run'; sfx('tap'); break;
      case 'new': this.screen = 'pick'; sfx('tap'); break;
      case 'title': this.close(); this.screen = 'title'; break;
      case 'hero': if (!this.meta.unlocked.includes(v)) { sfx('deny'); this.toast(HERO[v].unlock); return; } this.hero = v; this.stake = Math.min(this.stake, this.meta.stakes[v] || 0); sfx('card'); break;
      case 'stake': this.stake = Math.max(0, Math.min(this.meta.stakes[this.hero] || 0, this.stake + n)); sfx('tap'); break;
      case 'start': this.R = E.newRun(this.hero, this.stake, (Math.random() * 2 ** 31) | 0); this.meta.runs++; this.screen = 'run'; this.sel = []; this.known.clear(); sfx('deal', 8); break;
      case 'node': { if (!R) return; const ev = E.enter(R, n); if (R.fight) { this.sel = []; this.known.clear(); sfx('deal', 8); } else sfx('tap'); void ev; break; }
      case 'card': this.pick(n); return;
      case 'sort': this.sort = this.sort === 'rank' ? 'suit' : 'rank'; sfx('card'); break;
      case 'play': void this.turn(() => E.play(R!, this.sel)); return;
      case 'pass': void this.turn(() => E.pass(R!)); return;
      case 'discard': void this.toss(); return;
      case 'tonic': this.tonic(n); return;
      case 'takecard': E.takeCard(R!, n); sfx('card'); break;
      case 'takecharm': E.takeCharm(R!, v); sfx('win'); break;
      case 'taketonic': if (R!.tonics.length >= 3) { sfx('deny'); this.toast('You can carry three tonics.'); return; } E.takeTonic(R!); sfx('tap'); break;
      case 'leave': E.leave(R!); sfx('tap'); break;
      case 'buy': { const o = R!.shop![n]; if (R!.gold < o.cost) { sfx('deny'); this.toast('Not enough gold.'); return; } if (o.kind === 'remove') { this.choose('Remove which card?', (id) => this.bought(E.buy(R!, n, id))); return; } if (o.kind === 'train') { this.arg = n; this.open('train.shop'); return; } this.bought(E.buy(R!, n)); return; }
      case 'train': if (this.sheet === 'train.shop') { this.close(); this.bought(E.buy(R!, this.arg, v)); } else { this.close(); E.rest(R!, 'train', v); sfx('win'); this.draw(); } return;
      case 'rest': if (v === 'sleep') { E.rest(R!, 'sleep'); sfx('heal'); } else if (v === 'burn') { this.choose('Burn which card?', (id) => { E.rest(R!, 'burn', id); sfx('hit'); this.draw(); }); return; } else { this.open('train.rest'); return; } break;
      case 'choice': { const t = E.choose(R!, n); if (t === null) { this.choose('Choose a card', (id) => { E.choose(R!, n, id); sfx('card'); this.draw(); }); return; } if (t.startsWith('You do not have')) { sfx('deny'); this.toast(t); return; } R!.note = t; sfx('tap'); break; }
      case 'deckpick': { const f = this.pickFor; this.pickFor = null; this.close(); f?.(n); return; }
      case 'open': sfx('tap'); this.open(v); return;
      case 'opt': { const k = v as 'sound' | 'haptics' | 'fast'; this.meta[k] = !this.meta[k]; setSound(this.meta.sound); sfx('tap'); this.save(); this.open('menu'); return; }
      case 'quit': this.R = null; this.close(); this.screen = 'title'; break;
      case 'done': this.R = null; this.screen = 'title'; break;
    }
    this.draw(); this.save();
  }
  private bought(why: string | null) { if (why) { sfx('deny'); this.toast(why); } else sfx('coin'); this.draw(); this.save(); }
  private choose(title: string, f: (id: number) => void) { this.pickFor = f; this.open(`pick.${title}`); }

  /* ---------- fight ---------- */
  private pick(id: number) {
    const f = this.R?.fight; if (!f) return; if (f.sealed.includes(id)) { sfx('deny'); this.toast('That card is sealed this turn. You may still discard it.'); }
    if (this.sel.includes(id)) this.sel = this.sel.filter((x) => x !== id); else if (this.sel.length < 5) this.sel.push(id); else { sfx('deny'); this.toast('Five cards at most.'); return; }
    sfx('card'); this.drawHand();
  }
  private tonic(i: number) {
    const R = this.R!, id = R.tonics[i]; if (!id) return; const x = E.useTonic(R, i, this.sel); if (x.err) { sfx('deny'); this.toast(`${TONIC[id].name}: ${TONIC[id].note} ${x.err}`); return; }
    this.toast(`${TONIC[id].name}. ${TONIC[id].note}`); sfx(id === 'red' ? 'heal' : 'guard'); this.sel = this.sel.filter((s) => R.fight!.hand.some((c) => c.id === s)); this.draw(); this.save();
  }
  private async toss() {
    const R = this.R!, f = R.fight!; if (!this.sel.length || !f.discards) { sfx('deny'); this.toast(f.discards ? 'Select cards to discard.' : 'No discards left this turn.'); return; }
    this.snap(); this.busy = true; this.sel.forEach((id) => this.$(`[data-a="card:${id}"]`)?.classList.add('gone')); sfx('deal', this.sel.length); const ev = E.discard(R, this.sel); this.sel = []; await this.t(190); await this.show(ev); this.finish();
  }
  private snap() { const R = this.R!, f = R.fight!; this.shown = { foe: f.hp, hp: R.hp, guard: f.myGuard, gold: R.gold, foeGuard: f.guard }; }
  private async turn(f: () => E.Ev[]) {
    const R = this.R!; if (!R.fight) return; if (this.sel.some((s) => R.fight!.sealed.includes(s))) { sfx('deny'); this.toast('Sealed cards cannot be played.'); return; }
    this.snap(); this.prev = R.fight.foe; const cards = [...R.fight.hand]; const ev = f(); if (!ev.length) { sfx('deny'); this.toast(this.sel.length ? 'Ash cannot be played.' : 'Select cards to play.'); this.shown = null; return; }
    this.busy = true; if (this.meta.tips < TIPS.length) this.meta.tips++; await this.show(ev, cards); this.finish();
  }
  private finish() {
    const R = this.R!; this.busy = false; this.shown = null; this.sel = [];
    if (R.phase === 'reward' && R.stats.fights && R.reward?.boss) { this.unlock(R.act === 1 ? 'widow' : 'duelist'); }
    if (R.phase === 'won') { this.unlock('digger'); this.meta.wins++; this.meta.stakes[R.hero] = Math.min(7, Math.max(this.meta.stakes[R.hero] || 0, R.stake + 1)); }
    if (R.phase === 'won' || R.phase === 'dead') { this.meta.best = Math.max(this.meta.best, E.score(R)); sfx(R.phase === 'won' ? 'win' : 'dead'); }
    this.draw(); this.save();
  }
  private unlock(h: string) { if (!this.meta.unlocked.includes(h)) { this.meta.unlocked.push(h); setTimeout(() => this.toast(`New player: ${HERO[h].name}.`), 500); } }
  private pop(sel: string, text: string, cls: string) { const at = this.$(sel); if (!at) return; const d = document.createElement('b'); d.className = `pop ${cls}`; d.textContent = text; const a = at.getBoundingClientRect(); d.style.left = `${a.left + a.width / 2 + (cls === 'step' ? 0 : (Math.random() - 0.5) * 40)}px`; d.style.top = `${a.top + a.height * 0.35}px`; this.root.append(d); setTimeout(() => d.remove(), 1000); }
  private shake(sel: string, big = false) { const e = this.$(sel); if (!e) return; e.classList.remove('shake', 'big'); void (e as HTMLElement).offsetWidth; e.classList.add('shake'); if (big) e.classList.add('big'); }
  private async show(ev: E.Ev[], cards: Card[] = []) {
    const s = this.shown!, R = this.R!, f = () => FOE[this.prev || R.fight?.foe || 'rat'];
    for (const e of ev) switch (e.t) {
      case 'play': {
        const hand = this.$('#hand'), table = this.$('#read'); e.cards.forEach((id) => this.$(`[data-a="card:${id}"]`)?.classList.add('gone')); hand?.classList.add('off'); this.$('.tip')?.remove();
        table.innerHTML = `<div class="table">${this.sorted(cards.filter((c) => e.cards.includes(c.id))).map((c) => `<div class="slot ${e.scoring.includes(c.id) ? '' : 'dull'}" id="t${c.id}">${this.card(c, true)}</div>`).join('')}</div><p class="tot"><b>${HANDS[e.hand].name}</b><span id="tot">${E.handBase(R, e.hand)}</span></p>`; sfx('deal', e.cards.length); await this.t(360);
        let sum = E.handBase(R, e.hand), i = 0; for (const p of e.steps) { sum += p.dmg; const el = this.$(`#t${p.card}`); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); this.pop(`#t${p.card}`, (p.text || '0').replace(' ', '\n'), 'step'); this.$('#tot').textContent = String(sum); sfx('score', i++); await this.t(210); }
        this.$('#tot').textContent = String(e.dmg); this.$('#tot').classList.add('slam'); await this.t(330); break;
      }
      case 'foeHit': s.foe = Math.max(0, s.foe - e.n); s.foeGuard = Math.max(0, s.foeGuard - e.blocked); this.vitals(); this.pop('#foe', e.n ? `${e.n}${e.why ? ` ${e.why.toLowerCase()}` : ''}` : 'Guarded', e.why ? 'bleed' : 'hit'); this.shake('#foe', e.n > 60); sfx(e.n > 60 ? 'big' : 'hit'); this.buzz(e.n > 60 ? 70 : 25); await this.t(e.why ? 420 : 480); break;
      case 'meHit': s.hp = Math.max(0, s.hp - e.n); s.guard = Math.max(0, s.guard - e.blocked); this.vitals(); this.pop('#me', e.n ? `−${e.n}` : 'Guarded', e.n ? 'hurt' : 'guard'); if (e.n) { this.shake('#scene'); sfx('hurt'); this.buzz(45); } else sfx('guard'); await this.t(360); break;
      case 'heal': s.hp = Math.min(R.max, s.hp + e.n); this.vitals(); this.pop('#me', `+${e.n}`, 'heal'); sfx('heal'); await this.t(170); break;
      case 'guard': s.guard += e.n; this.vitals(); this.pop('#me', `+${e.n} guard`, 'guard'); sfx('guard'); await this.t(170); break;
      case 'gold': s.gold += e.n; this.vitals(); this.pop('#gold', e.n > 0 ? `+${e.n}` : String(e.n), 'gold'); sfx('coin'); await this.t(170); break;
      case 'foe': { const b = this.$('#intent'); if (b) { b.innerHTML = e.text; b.classList.add('now'); } if (e.move?.k === 'hit') this.$('#foe')?.classList.add('lunge'); await this.t(e.move?.k === 'hit' ? 260 : 650); break; }
      case 'foeHeal': s.foe += e.n; this.vitals(); this.pop('#foe', `+${e.n}`, 'heal'); await this.t(260); break;
      case 'break': this.toast('A brittle card shatters.'); sfx('big'); await this.t(350); break;
      case 'saved': s.hp = R.hp; this.vitals(); this.toast('The ferryman’s coin turns to dust. You are still here.'); sfx('win'); await this.t(900); break;
      case 'draw': sfx('deal', e.n); break;
      case 'end': if (e.win) { this.$('#foe')?.classList.add('fall'); { const b = this.$('#intent'); b.className = 'now'; b.textContent = `${f().name} folds.`; } sfx('win'); await this.t(800); } else { await this.t(900); } break;
    }
  }
  private vitals() {
    const s = this.shown, R = this.R!, f = R.fight, set = (q: string, v: string) => { const e = this.$(q); if (e) e.innerHTML = v; }, w = (q: string, k: number) => { const e = this.$(q); if (e) e.style.width = `${Math.max(0, Math.min(100, k * 100))}%`; };
    const hp = s?.hp ?? R.hp; set('#hpn', `${hp} / ${R.max}`); w('#hpb', hp / R.max); set('#goldn', String(s?.gold ?? R.gold)); set('#mg', (s?.guard ?? f?.myGuard ?? 0) ? `${ic('shield')}${s?.guard ?? f!.myGuard}` : '');
    const max = f?.max ?? this.foeMax; if (f) this.foeMax = f.max; if (max) { const h = Math.max(0, s?.foe ?? f?.hp ?? 0), g = s?.foeGuard ?? f?.guard ?? 0; set('#fhn', `${h} / ${max}`); w('#fhb', h / max); set('#fg', g ? `${ic('shield')}${g}` : ''); }
  }
  private foeMax = 0;

  /* ---------- pieces ---------- */
  private sorted(l: Card[]) { const v = (c: Card) => (c.ash ? -99 : this.sort === 'rank' ? c.r * 10 + SUITS.indexOf(c.s) : SUITS.indexOf(c.s) * -100 + c.r); return [...l].sort((a, b) => v(b) - v(a)); }
  card(c: Card, still = false): string {
    if (c.ash) return `<div class="card ash">${ic('burning-embers')}<span class="cap">Ash</span></div>`;
    const s = SUIT[c.s], face: Record<number, string> = { 11: 'jester-hat', 12: 'queen-crown', 13: 'crowned-skull' };
    return `<div class="card ${c.s} ${c.m ? 'marked' : ''}"><span class="cn">${rankName(c.r)}${ic(s.icon)}</span>${ic(face[c.r] || s.icon, 'mid')}${c.m ? `<span class="mk m-${c.m}" ${still ? '' : `title="${MARKS[c.m].name}"`}>${ic(MARKS[c.m].icon)}</span>` : `<span class="cn low">${rankName(c.r)}</span>`}</div>`;
  }
  private bar() {
    const R = this.R!, n = R.map.find((m) => m.id === R.at);
    return `<header id="bar"><div id="me"><div class="hp"><i id="hpb" style="width:${(R.hp / R.max) * 100}%"></i><b id="hpn">${R.hp} / ${R.max}</b></div><span id="mg" class="g"></span></div><span id="gold">${ic('two-coins')}<b id="goldn">${R.gold}</b></span><button data-a="open:deck" aria-label="Your deck">${ic('card-pickup')}<b>${R.deck.length}</b></button><button data-a="open:hands" aria-label="Hand values">${ic('poker-hand')}</button><button data-a="open:menu" aria-label="Menu">${ic('cog')}</button></header>
    <div class="charms">${R.charms.length ? R.charms.map((c) => `<button data-a="open:charm.${c}" class="ch t${CHARM[c].tier}" aria-label="${CHARM[c].name}">${ic(CHARM[c].icon)}</button>`).join('') : `<span class="floor">${ACTS[R.act - 1]}${n ? `, floor ${n.row + 1}` : ''}</span>`}</div>`;
  }
  private infoCard(c: Card, a: string, extra = '') { return `<button class="offer" data-a="${a}">${this.card(c)}<span><b>${c.m ? MARKS[c.m].name : 'Plain'}</b><em>${c.m ? MARKS[c.m].note : ''}</em></span>${extra}</button>`; }
  private infoRow(icon: string, name: string, note: string, a: string, extra = '', cls = '') { return `<button class="offer ${cls}" data-a="${a}"><i class="chip">${ic(icon)}</i><span><b>${name}</b><em>${note}</em></span>${extra}</button>`; }

  /* ---------- screens ---------- */
  draw() {
    const el = this.$('#scene'), R = this.R, key = this.screen === 'run' ? R!.phase : this.screen, top = el.dataset.key === key ? el.scrollTop : 0; el.dataset.key = key;
    if (this.screen === 'title') el.innerHTML = `<div class="title"><div class="rope">${ic('slipknot')}</div><h1>Gallows<br>Hand</h1><p>Every hand you play is a weapon.<br>Every enemy plays back.</p><div class="fan">${[[14, 'S'], [8, 'S'], [14, 'C'], [8, 'C']].map(([k, s], i) => `<div style="--r:${(i - 1.5) * 13}deg;--y:${Math.abs(i - 1.5) * 9}px">${this.card({ id: i, r: k as number, s: s as Card['s'] })}</div>`).join('')}</div><div class="btns">${R ? `<button class="go" data-a="continue">Back to the table</button><button class="ghost" data-a="new">New run</button>` : '<button class="go" data-a="new">Sit down</button>'}</div>${this.meta.runs ? `<p class="rec">${this.meta.runs} run${this.meta.runs > 1 ? 's' : ''}, ${this.meta.wins} won. Best score ${this.meta.best.toLocaleString('en')}.</p>` : ''}</div>`;
    else if (this.screen === 'pick') { const h = HERO[this.hero], lim = this.meta.stakes[this.hero] || 0;
      el.innerHTML = `<div class="page"><h2>Who is playing?</h2><div class="heroes">${HEROES.map((x) => `<button data-a="hero:${x.id}" class="${x.id === this.hero ? 'on' : ''} ${this.meta.unlocked.includes(x.id) ? '' : 'lock'}">${ic(this.meta.unlocked.includes(x.id) ? x.icon : 'padlock')}<b>${x.name}</b></button>`).join('')}</div><div class="who"><h3>${h.name}</h3><p>${h.note}</p><p>${h.perk}</p><p class="dim">${h.hp} health, ${h.gold} gold</p></div>
        ${lim ? `<div class="stake"><button data-a="stake:-1" ${this.stake ? '' : 'disabled'} aria-label="Lower stake">−</button><div><b>Stake ${this.stake + 1}</b><em>${this.stake ? STAKES.slice(1, this.stake + 1).join(' ') : STAKES[0]}</em></div><button data-a="stake:1" ${this.stake < lim ? '' : 'disabled'} aria-label="Raise stake">+</button></div>` : '<p class="dim">Win with a player to raise their stakes.</p>'}
        ${this.R ? '<p class="warn">This ends the run you have in progress.</p>' : ''}<button class="go" data-a="start">Deal me in</button><button class="ghost" data-a="title">Back</button></div>`; }
    else if (R) el.innerHTML = this[`p_${R.phase}` as 'p_map']();
    el.scrollTop = top; if (R && this.screen === 'run') { this.vitals(); if (R.phase === 'fight') this.drawHand(); if (R.phase === 'map') { const m = this.$('.map'); const cur = R.at === null ? 0 : R.map.find((n) => n.id === R.at)!.row; m.scrollTop = m.scrollHeight * (1 - (cur + 1) / 8) - m.clientHeight * 0.45; } }
  }
  p_map() {
    const R = this.R!, open = E.openNodes(R).map((n) => n.id), X = (n: E.MapNode) => (n.kind === 'boss' ? 50 : 12 + n.col * 19 + ((n.id * 37) % 7) - 3), Y = (n: E.MapNode) => 700 - n.row * 84 - (n.kind === 'boss' ? 38 : (n.id * 53) % 13), pos = new Map(R.map.map((n) => [n.id, n]));
    return `${this.bar()}<div class="where"><h2>${ACTS[R.act - 1]}</h2><p>${R.at === null ? 'Choose a way in.' : 'Choose where to go next.'}</p></div><div class="map"><div class="inner"><svg viewBox="0 0 100 760" preserveAspectRatio="none">${R.map.flatMap((n) => n.to.map((t) => { const m = pos.get(t)!, hot = n.id === R.at && open.includes(t), was = n.done && m.done; return `<path d="M${X(n)} ${Y(n)}C${X(n)} ${Y(n) - 34} ${X(m)} ${Y(m) + 34} ${X(m)} ${Y(m)}" class="${hot ? 'hot' : was ? 'was' : ''}"/>`; })).join('')}</svg>
      ${R.map.map((n) => `<button data-a="node:${n.id}" class="nd ${n.kind} ${open.includes(n.id) ? 'open' : ''} ${n.done ? 'done' : ''}" style="left:${X(n)}%;top:${Y(n)}px" ${open.includes(n.id) ? '' : 'disabled'} aria-label="${NODES[n.kind].name}">${ic(n.foe ? FOE[n.foe].icon : NODES[n.kind].icon)}<em>${n.foe ? FOE[n.foe].name : NODES[n.kind].name}</em></button>`).join('')}</div></div>`;
  }
  p_fight() {
    const R = this.R!, f = R.fight!, F = FOE[f.foe], m = E.nextMove(R), tr = F.trait && TRAITS[F.trait], hits = m?.k === 'hit', icons: Record<string, string> = { hit: 'pointy-sword', guard: 'shield', ash: 'burning-embers', steal: 'swap-bag', seal: 'padlock', heal: 'heart-plus', rage: 'fire', wait: 'hourglass' };
    return `${this.bar()}<div class="arena"><div id="intent" class="${hits ? 'hits' : ''}">${ic(m ? icons[m.k] : 'hourglass')}${m ? E.moveText(R, m) : 'Will do nothing'}</div><div id="foe" class="${F.kind}">${ic(F.icon)}</div><h2>${F.name}</h2><div class="fhp"><div class="hp foe"><i id="fhb" style="width:${(f.hp / f.max) * 100}%"></i><b id="fhn"></b></div><span id="fg" class="g"></span>${f.bleed ? `<span class="g bl">${ic('drop')}${f.bleed}</span>` : ''}</div><p class="trait">${tr ? `<b>${tr.name}.</b> ${tr.note}` : F.line}</p></div>
      ${this.meta.tips < TIPS.length ? `<p class="tip">${TIPS[this.meta.tips]}</p>` : ''}<div id="read"></div><div id="hand"></div>
      <footer><div class="belt">${[0, 1, 2].map((i) => { const t = R.tonics[i]; return t ? `<button data-a="tonic:${i}" class="tn" aria-label="${TONIC[t].name}">${ic(TONIC[t].icon)}<em>${TONIC[t].name}</em></button>` : '<span class="tn no"></span>'; }).join('')}<button data-a="sort" class="tn srt">${ic(this.sort === 'rank' ? 'spades' : 'card-ace-spades')}<em>By ${this.sort === 'rank' ? 'suit' : 'rank'}</em></button></div><div class="acts" id="acts"></div></footer>`;
  }
  private drawHand() {
    const R = this.R!, f = R.fight!, el = this.$('#hand'), l = this.sorted(f.hand), n = l.length, sel = f.hand.filter((c) => this.sel.includes(c.id)), o = sel.length ? E.outcome(R, sel) : null;
    this.fresh = new Set(l.filter((c) => !this.known.has(c.id)).map((c) => c.id)); this.known = new Set(l.map((c) => c.id));
    el.className = ''; el.style.setProperty('--n', String(n)); let k = 0;
    el.innerHTML = l.map((c, i) => `<button data-a="card:${c.id}" class="hc ${this.sel.includes(c.id) ? 'up' : ''} ${f.sealed.includes(c.id) ? 'seal' : ''} ${this.fresh.has(c.id) ? 'in' : ''} ${o && this.sel.includes(c.id) && !o.scoring.includes(c) ? 'dull' : ''}" style="--i:${i};--d:${this.fresh.has(c.id) ? k++ * 40 : 0}ms;--a:${((i - (n - 1) / 2) * 2.1).toFixed(1)}deg;--b:${((i - (n - 1) / 2) ** 2 * 1.1).toFixed(1)}px" aria-pressed="${this.sel.includes(c.id)}" aria-label="${E.cardName(c)}${c.m ? `, ${MARKS[c.m].name}` : ''}">${this.card(c)}${f.sealed.includes(c.id) ? `<span class="lk">${ic('padlock')}</span>` : ''}</button>`).join('');
    const fx = o ? [o.guard && `${ic('shield')}${o.guard}`, o.heal && `${ic('hearts')}${o.heal}`, o.gold && `${ic('two-coins')}${o.gold}`, o.bleed && `${ic('drop')}${o.bleed}`, o.stun && 'stuns', o.extra && '+1 discard'].filter(Boolean) : [], mk = sel.filter((c) => c.m);
    this.$('#read').innerHTML = o ? `<p class="tot"><b>${HANDS[o.hand].name}</b><span class="${o.dmg >= f.hp + f.guard ? 'lethal' : ''}">${o.dmg}</span></p><p class="fx">${fx.map((x) => `<i>${x}</i>`).join('')}</p><p class="nt">${o.dmg >= f.hp + f.guard ? 'This wins the fight.' : o.notes.join('. ') || (mk.length ? `${MARKS[mk[0].m!].name}: ${MARKS[mk[0].m!].note}` : '')}</p>` : `<p class="hint">${sel.length ? 'Ash scores nothing. Discard it.' : f.last ? `Last hand: ${HANDS[f.last].name.toLowerCase()}, ${f.fury ? 'gunpowder ready' : 'your move'}` : f.fury ? 'Gunpowder ready' : 'Your move'}</p>`;
    const stuck = f.discards === 0 && !f.hand.some((c) => !c.ash && !f.sealed.includes(c.id));
    this.$('#acts').innerHTML = `<button class="ghost ${this.sel.length && f.discards ? '' : 'off'}" data-a="discard">Discard<em>${f.discards} left</em></button>${stuck ? '<button class="go" data-a="pass">Pass</button>' : `<button class="go ${o ? '' : 'off'}" data-a="play">Play hand</button>`}`;
  }
  p_reward() {
    const R = this.R!, w = R.reward!; const left = w.cards.length || w.charms.length || w.tonic;
    return `${this.bar()}<div class="page"><h2>${w.boss ? 'The table is yours' : 'You take the pot'}</h2><p class="dim">You collect ${w.gold} gold.${w.boss ? ' On the way down you rest and heal half your health.' : ''}</p>${w.charms.length ? `<h3>${w.charms.length > 1 ? 'Choose a charm' : 'A charm'}</h3>${w.charms.map((c) => this.infoRow(CHARM[c].icon, CHARM[c].name, CHARM[c].note, `takecharm:${c}`, '', `t${CHARM[c].tier}`)).join('')}` : ''}${w.tonic ? `<h3>A tonic</h3>${this.infoRow(TONIC[w.tonic].icon, TONIC[w.tonic].name, TONIC[w.tonic].note, 'taketonic')}` : ''}${w.cards.length ? `<h3>Add one card to your deck</h3>${w.cards.map((c, i) => this.infoCard(c, `takecard:${i}`)).join('')}` : ''}<button class="${left ? 'ghost' : 'go'}" data-a="leave">${left ? 'Leave the rest' : 'Go on'}</button></div>`;
  }
  p_chest() { const w = this.R!.reward!, c = CHARM[w.charms[0]]; return `${this.bar()}<div class="page mid"><div class="big">${ic(c ? 'locked-chest' : 'open-chest')}</div><h2>${c ? 'Unlocked, for once' : 'Empty now'}</h2><p class="dim">${w.gold} gold lies at the bottom.</p>${c ? this.infoRow(c.icon, c.name, c.note, `takecharm:${c.id}`, '', `t${c.tier}`) : ''}<button class="${c ? 'ghost' : 'go'}" data-a="leave">${c ? 'Take only the gold' : 'Go on'}</button></div>`; }
  p_shop() {
    const R = this.R!, row = (o: E.Offer, i: number) => { const p = `<strong class="${R.gold < o.cost ? 'poor' : ''}">${ic('two-coins')}${o.cost}</strong>`, a = `buy:${i}`; if (o.sold) return '<div class="offer sold">Sold</div>'; if (o.kind === 'card') return this.infoCard(o.card!, a, p); if (o.kind === 'charm') return this.infoRow(CHARM[o.id!].icon, CHARM[o.id!].name, CHARM[o.id!].note, a, p, `t${CHARM[o.id!].tier}`); if (o.kind === 'tonic') return this.infoRow(TONIC[o.id!].icon, TONIC[o.id!].name, TONIC[o.id!].note, a, p); return o.kind === 'train' ? this.infoRow('upgrade', 'Train a hand', 'Raise the base damage of a hand of your choice.', a, p) : this.infoRow('burning-embers', 'Lose a card', 'Remove one card from your deck.', a, p); };
    return `${this.bar()}<div class="page"><h2>The back room</h2><p class="dim">“Everything here belonged to someone.”</p>${R.shop!.map(row).join('')}<button class="go" data-a="leave">Leave</button></div>`;
  }
  p_rest() { const R = this.R!; return `${this.bar()}<div class="page mid"><div class="big fire">${ic('campfire')}</div><h2>A quiet fire</h2><p class="dim">There is time for one thing.</p>${this.infoRow('night-sleep', 'Sleep', `Heal ${Math.min(R.max - R.hp, E.restHeal(R))}.`, 'rest:sleep')}${this.infoRow('upgrade', 'Practise', 'Train a hand of your choice.', 'rest:train')}${this.infoRow('burning-embers', 'Burn a card', 'Remove it from your deck.', 'rest:burn')}</div>`; }
  p_event() { const R = this.R!, e = EVENT[R.event!]; return `${this.bar()}<div class="page mid"><div class="big">${ic(e.icon)}</div><h2>${e.name}</h2><p class="story">${R.note || e.text}</p>${R.note ? '<button class="go" data-a="leave">Go on</button>' : e.choices.map((c, i) => `<button class="offer" data-a="choice:${i}"><span><b>${c.t}</b><em>${c.note}</em></span></button>`).join('')}</div>`; }
  private over(win: boolean) { const R = this.R!, s = R.stats, foe = R.fight && FOE[R.fight.foe]; return `<div class="page mid end"><div class="big">${ic(win ? 'laurel-crown' : 'hanging-sign')}</div><h2>${win ? 'You broke the house' : 'Dead man’s hand'}</h2><p class="story">${win ? 'The lights come up. The door was never locked.' : `${foe ? foe.name : 'The house'} takes your seat. You got as far as ${ACTS[R.act - 1].toLowerCase()}.`}</p><dl><dt>Score</dt><dd>${E.score(R).toLocaleString('en')}</dd><dt>Best hand</dt><dd>${s.best ? `${s.bestHand}, ${s.best}` : 'none'}</dd><dt>Fights won</dt><dd>${s.fights}</dd><dt>Total damage</dt><dd>${s.dmg.toLocaleString('en')}</dd><dt>Floors</dt><dd>${s.floors}</dd></dl><div class="charms ctr">${R.charms.map((c) => `<button data-a="open:charm.${c}" class="ch t${CHARM[c].tier}">${ic(CHARM[c].icon)}</button>`).join('')}</div><button class="go" data-a="start">Deal again</button><button class="ghost" data-a="done">Leave the table</button></div>`; }
  p_dead() { return this.over(false); } p_won() { return this.over(true); }

  /* ---------- sheets ---------- */
  open(k: string) { this.sheet = k; const [a, b] = [k.split('.')[0], k.slice(k.indexOf('.') + 1)], s = this.$('#sheet'); s.innerHTML = `<div class="sh">${this.body(a, b)}</div><button class="ghost cl" data-a="close">Close</button>`; document.body.classList.add('sheet'); s.firstElementChild!.scrollTop = 0; }
  close() { this.sheet = ''; document.body.classList.remove('sheet'); }
  private body(a: string, b: string): string {
    const R = this.R; if (a === 'charm') { const c = CHARM[b]; return `<div class="one t${c.tier}"><i class="chip">${ic(c.icon)}</i><h2>${c.name}</h2><p>${c.note}</p></div>`; }
    if (a === 'hands') return `<h2>Hands</h2><table>${[...HAND_IDS].reverse().map((h) => `<tr class="${R?.plays[h] ? '' : 'q'}"><td><b>${HANDS[h].name}</b>${R?.levels[h] ? ` <u>+${R.levels[h]}</u>` : ''}<em>${HANDS[h].fx}</em></td><td>${R ? E.handBase(R, h) : HANDS[h].base}</td></tr>`).join('')}</table><p class="dim">Damage is this number plus the value of each scoring card. Aces are worth 11, faces 10.</p><h3>Suits</h3>${SUITS.map((s) => `<p class="su ${s}">${ic(SUIT[s].icon)}<b>${SUIT[s].name}</b> ${SUIT[s].does}</p>`).join('')}`;
    if (a === 'train') return `<h2>Train which hand?</h2><table>${HAND_IDS.map((h) => `<tr data-a="train:${h}"><td><b>${HANDS[h].name}</b><em>${R!.plays[h] ? `Played ${R!.plays[h] === 1 ? 'once' : `${R!.plays[h]} times`}` : 'Not played yet'}</em></td><td>${E.handBase(R!, h)} <u>→ ${E.handBase(R!, h) + HANDS[h].up}</u></td></tr>`).join('')}</table>`;
    if (a === 'deck' || a === 'pick') { const mark = [...new Set(R!.deck.map((c) => c.m).filter(Boolean))], pick = a === 'pick'; return `<h2>${pick ? b : `Your deck, ${R!.deck.length} cards`}</h2>${[...SUITS, 'ash'].map((s) => { const l = R!.deck.filter((c) => (c.ash ? s === 'ash' : c.s === s)).sort((x, y) => y.r - x.r); return l.length ? `<div class="dk">${l.map((c) => (pick ? `<button data-a="deckpick:${c.id}" aria-label="${E.cardName(c)}">${this.card(c)}</button>` : this.card(c))).join('')}</div>` : ''; }).join('')}${mark.map((m) => `<p class="su">${ic(MARKS[m!].icon)}<b>${MARKS[m!].name}</b> ${MARKS[m!].note}</p>`).join('')}`; }
    if (a === 'quit') return '<h2>Give up this run?</h2><p>Your deck, charms and progress on the map are lost.</p><button class="ghost red" data-a="quit">Give up</button>';
    const o = (k: 'sound' | 'haptics' | 'fast', n: string) => `<button class="opt" data-a="opt:${k}"><span>${n}</span><b>${this.meta[k] ? 'On' : 'Off'}</b></button>`;
    return `<h2>Menu</h2>${o('sound', 'Sound')}${o('haptics', 'Vibration')}${o('fast', 'Fast play')}<p class="dim">Your run saves after every move.</p><button class="ghost" data-a="title">Title screen</button>${R ? '<button class="ghost red" data-a="open:quit">Give up this run</button>' : ''}<h3>Credits</h3><p class="dim">Icons from game-icons.net by Lorc, Delapouite and contributors, CC BY 3.0. Type: Rye and Zilla Slab, SIL OFL.</p>`;
  }
}
export type { HandId };
