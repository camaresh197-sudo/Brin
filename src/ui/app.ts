import type { Creature, Focus, GalaxyShape, Path, Planet, SimEvent, Stance, StarType, System } from '../sim/types';
import { AGES, BIOMES, BOOSTS, BUILDINGS, DISASTER, FOCUS, PATHS, PATH_XP, PERKS, POWER, POWERS, STAGES, STANCES, STARS } from '../sim/data';
import { GAL_SIZES, SHAPES, biome, radiation, temperature, type GalSize, type NewGame } from '../sim/gen';
import { G, onSim, pathLevel, perk, powerCost, yours, mainPath } from '../sim/state';
import { awayGain, newGame, rebirth, rebirthYield, restore, serialize, step } from '../sim/game';
import { blocked, boostCost, build, buyBoost, buyPerk, cast, catchComet, perkCost, setFocus, setStance, type Cast } from '../sim/powers';
import { buildCost, city, civComfort, comfort, seedLife } from '../sim/planet';
import { empireList, relation, setRel, strength, worlds } from '../sim/empire';
import { amplify, avert, inGalaxy, inSystem, spawnOmen, strike } from '../sim/disasters';
import { QUESTS, activeQuest } from '../sim/quests';
import { creatureSvg } from '../sim/species';
import { World, type Level, type View } from '../render/world';
import { ICONS } from './icons.gen';
import { applyInsets, exitApp, loadGame, saveGame, vibrate } from '../platform';
import { initAudio, pauseAudio, resumeAudio, setSound, sfx } from '../audio';

const ic = (n: string, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 512 512" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const num = (n: number) => (n >= 1e6 ? (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(n < 1e5 ? 1 : 0) + 'k' : n >= 10 || Number.isInteger(n) ? Math.floor(n).toLocaleString('en') : n.toFixed(1));
/** Population is simulated in millions. */
const people = (m: number) => (m >= 1000 ? (m / 1000).toFixed(1) + ' billion' : m >= 1 ? m.toFixed(m < 10 ? 1 : 0) + ' million' : Math.max(1, Math.round(m * 1000)) + ' thousand');
const pic = new Map<string, string>();
const portrait = (c: Creature) => { let s = pic.get(c.id); if (!s) { s = `data:image/svg+xml,${encodeURIComponent(creatureSvg(c))}`; if (pic.size > 400) pic.clear(); pic.set(c.id, s); } return `<img src="${s}" alt="" class="art b-${c.biome}">`; };
const PATH_KEYS = ['creation', 'dominion', 'destruction'] as Path[];
const SPEEDS = [0, 2, 6, 16];
const MINERAL: Record<string, string> = { good: 'creation', bad: 'destruction', dominion: 'dominion', plain: 'plain' };

export class App {
  world: World; view: View = { level: 'universe', id: 0 }; path: Path = 'creation'; sel: string | null = null; bld: number | null = null; sheet = ''; tab = 'world'; speed = 1; playing = false;
  private $: Record<string, HTMLElement> = {}; private html = new Map<HTMLElement, string>(); private acc = 0; private last = 0; private hud = 0; private pressing = false; private saveT = 0; private comet = 45; private banners: string[] = []; private bannerOn = false; private fading = false;
  private setup: NewGame = { seed: 0, name: '', galaxies: 1, size: 'medium', shape: 'spiral', star: 'yellow', chaos: 2 }; private setupMode: 'new' | 'rebirth' = 'new'; private codexKind = 'all'; private lblEls = new Map<string, HTMLElement>();

  constructor() { this.world = new World(document.getElementById('view') as HTMLCanvasElement); }

  start() {
    (window as unknown as Record<string, unknown>).demiurge = { app: this, get G() { return G; }, step, cast, seedLife, setRel, spawnOmen, strike };
    document.getElementById('ui')!.innerHTML = `
      <div id="top"><div id="purse"><div id="ess"></div><button class="rel" data-a="open:perks" aria-label="Relics" id="rel"></button><div id="bst"></div></div><div id="time"><small id="year"></small><div id="speed"></div></div></div>
      <div id="crumb"></div><div id="quest"></div><div id="omens"></div><div id="rail"></div><div id="toasts"></div><div id="banner"></div>
      <div id="dock"><div id="dhead"></div><div id="dsay"></div><div id="dpath"></div><div id="strip" class="strip"></div></div><div id="shade" data-a="close"></div><div id="sheet"><div id="grab" data-a="close"><i></i></div><div id="shead"></div><div id="sbody"></div></div><button id="comet" data-a="comet" aria-label="Catch the comet"></button><div id="title"></div>`;
    document.querySelectorAll<HTMLElement>('#ui [id], #labels, #fade').forEach((e) => (this.$[e.id] = e));
    this.$.comet.innerHTML = '<i></i><b></b>';
    applyInsets();
    const ui = document.body;
    ui.addEventListener('pointerdown', () => { this.pressing = true; initAudio(); }, true);
    for (const e of ['pointerup', 'pointercancel']) ui.addEventListener(e, () => setTimeout(() => (this.pressing = false), 60), true);
    ui.addEventListener('click', (e) => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (t) { const [a, ...r] = t.dataset.a!.split(':'); this.act(a, r.join(':')); } });
    ui.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.id === 'gname') this.setup.name = t.value; });
    addEventListener('resize', () => { applyInsets(); this.world.resize(); this.inset(); });
    document.addEventListener('visibilitychange', () => (document.hidden ? this.pause() : this.resume()));
    window.__back = () => this.back(); window.__pause = () => this.pause(); window.__resume = () => this.resume();
    this.world.onOpen = (v) => { sfx('tap'); this.go(v); };
    this.world.onZoomOut = () => { if (this.playing) this.up(); };
    this.world.onZoomIn = () => { if (this.playing && this.view.level === 'planet' && this.planet()?.civ) this.go({ level: 'surface', id: this.view.id }); };
    this.world.onTapPoint = (lat, lon) => this.tapGlobe(lat, lon); this.world.onTapCell = (i) => this.tapCell(i);
    onSim((e) => this.onEvent(e));
    const save = loadGame(), had = !!save && restore(save);
    if (!had) newGame({ ...this.setup, seed: (Math.random() * 2 ** 31) | 0, galaxies: 2 });
    setSound(G.settings.sound); this.world.resize(); this.world.go({ level: 'galaxy', id: G.galaxies[0].id }); this.title(had);
    const loop = (t: number) => { requestAnimationFrame(loop); this.frame(t); }; requestAnimationFrame(loop);
  }

  /* ---------- loop ---------- */
  private frame(t: number) {
    const dt = Math.min(0.25, (t - this.last) / 1000 || 0); this.last = t;
    if (this.playing && !document.hidden) {
      this.acc += dt * SPEEDS[this.speed]; let n = 0;
      while (this.acc >= 1 && n < 6) { this.acc -= 1; n++; step(); }
      if (n >= 6) this.acc = 0;
      if ((this.saveT += dt) > 20) { this.saveT = 0; this.save(); }
      if (this.speed && (this.comet -= dt) < 0) { this.comet = 55 + Math.random() * 60; this.flyComet(); }
    }
    this.world.frame(t); if (this.playing) this.drawLabels();
    if ((this.hud += dt) > 0.25 && !this.pressing && this.playing) { this.hud = 0; this.refresh(); }
  }
  private save() { if (this.playing) saveGame(serialize()); }
  private pause() { this.save(); pauseAudio(); }
  private resume() { resumeAudio(); if (this.playing) this.away(); this.last = performance.now(); }
  private away() { const n = awayGain(); if (n) this.toast(`While you were gone, your worlds offered ${num(n)} essence.`, 'dominion'); }

  /* ---------- navigation ---------- */
  planet(): Planet | null { const v = this.view; return v.level === 'planet' || v.level === 'surface' ? G.planets[v.id] : null; }
  sys(): System | null { const v = this.view; return v.level === 'system' ? G.systems[v.id] : this.planet() ? G.systems[this.planet()!.sys] : null; }
  go(v: View) {
    if (this.fading) return; this.fading = true; this.sel = null; this.bld = null; this.close();
    this.$.fade.classList.add('on');
    setTimeout(() => { this.view = v; this.world.go(v); document.body.dataset.level = v.level; this.lblEls.forEach((e) => e.remove()); this.lblEls.clear(); if (this.playing) this.refresh(true); this.$.fade.classList.remove('on'); this.fading = false; }, 190);
  }
  up(): boolean {
    const v = this.view;
    if (v.level === 'surface') this.go({ level: 'planet', id: v.id }); else if (v.level === 'planet') this.go({ level: 'system', id: G.planets[v.id].sys });
    else if (v.level === 'system') this.go({ level: 'galaxy', id: G.systems[v.id].gal }); else if (v.level === 'galaxy') this.go({ level: 'universe', id: 0 }); else return false;
    return true;
  }
  back(): boolean { if (this.sheet) { this.close(); return true; } if (!this.playing) { if (this.$.title.dataset.step === 'setup') { this.title(!!loadGame()); return true; } return false; } if (this.sel || this.bld !== null) { this.sel = null; this.bld = null; this.refresh(true); return true; } if (this.up()) return true; this.save(); exitApp(); return true; }

  /* ---------- casting ---------- */
  private ctx(extra: Cast = {}): Cast { const p = this.planet() || undefined, s = this.sys() || undefined; return { planet: p, sys: s, gal: this.view.level === 'galaxy' ? this.view.id : s?.gal, ...extra }; }
  private fire(id: string, extra: Cast = {}) {
    const w = POWER[id], why = cast(id, this.ctx(extra));
    if (why) { sfx('deny'); this.toast(why, 'plain'); return false; }
    const c = w.path === 'creation' ? 'create' : w.path === 'dominion' ? 'rule' : id === 'bolt' ? 'bolt' : id === 'meteor' ? 'impact' : w.lvl >= 3 ? 'cataclysm' : 'rumble';
    sfx(c); this.buzz(w.path === 'destruction' ? 30 + w.lvl * 40 : 12);
    if (id === 'seed' || id === 'bless' || id === 'obey' || w.cost > 150) this.sel = null;
    if (['supernova', 'collapse', 'ignite', 'forge', 'bigbang'].includes(id)) { this.sel = null; const v = this.view; setTimeout(() => { if (this.view === v) this.go({ ...v }); }, id === 'supernova' ? 1900 : 900); }
    if (id === 'shatter') { this.sel = null; const p = this.planet(); setTimeout(() => { if (p && this.planet() === p) this.go({ level: 'system', id: p.sys }); }, 4200); }
    this.refresh(true); return true;
  }
  private tapGlobe(lat: number, lon: number) {
    if (!this.playing || !this.sel) return;
    if (POWER[this.sel].target === 'point') this.fire(this.sel, { lat, lon });
  }
  private tapCell(i: number) {
    const p = this.planet(); if (!p) return; this.world.surface?.select(i);
    if (this.bld === null) { const b = p.grid[i]; this.toast(b ? `${BUILDINGS[b].name}. ${BUILDINGS[b].note}` : 'Empty ground. Choose something to build.', 'plain'); return; }
    const why = build(p, i, this.bld); if (why) { sfx('deny'); this.toast(why, 'plain'); return; }
    sfx('build'); this.buzz(10); this.world.surface?.refresh(); this.refresh(true);
  }
  private useSelected() {
    const id = this.sel; if (!id) return; const w = POWER[id];
    const why = blocked(id, this.ctx()); if (why) { sfx('deny'); this.toast(why, 'plain'); return; }
    if (w.target === 'point') { this.toast('Touch the globe to aim.', 'plain'); return; }
    if (w.target === 'civ') return this.open('pick'); if (['forge', 'ignite', 'bigbang'].includes(id)) return this.open(id);
    if (['shatter', 'supernova', 'collapse'].includes(id)) return this.open('confirm');
    this.fire(id);
  }

  /* ---------- actions ---------- */
  private act(a: string, v: string) {
    const p = this.planet();
    switch (a) {
      case 'close': this.close(); return;
      case 'continue': this.enter(); this.away(); return;
      case 'setup': this.setupMode = v as 'new' | 'rebirth'; this.close(); this.playing = false; this.setupScreen(); sfx('tap'); return;
      case 'title': this.title(!!loadGame()); return;
      case 'set': { const [k, x] = v.split('='); (this.setup as unknown as Record<string, unknown>)[k] = k === 'galaxies' || k === 'chaos' ? Number(x) : x; this.setupScreen(); sfx('tap'); return; }
      case 'begin': { const s = { ...this.setup, name: this.setup.name.trim().slice(0, 24), seed: (Math.random() * 2 ** 31) | 0 }; if (this.setupMode === 'rebirth') rebirth(s); else { const keep = G.settings; newGame(s); G.settings = keep; } sfx('level'); this.enter(true); return; }
      case 'up': sfx('tap'); this.up(); return;
      case 'go': { const [l, id] = v.split('.'); sfx('tap'); this.go({ level: l as Level, id: Number(id) }); return; }
      case 'speed': this.speed = Number(v); sfx('tap'); break;
      case 'path': this.path = v as Path; this.sel = null; sfx('tap'); break;
      case 'power': if (this.sel === v) { this.useSelected(); break; } this.sel = v; sfx('tap'); break;
      case 'cast': this.useSelected(); break;
      case 'unsel': this.sel = null; this.bld = null; this.world.surface?.select(null); break;
      case 'sure': this.close(); if (this.sel) this.fire(this.sel); return;
      case 'target': { const id = this.sel!; this.close(); this.fire(id, { empire: Number(v) || undefined }); return; }
      case 'star': this.close(); this.fire('ignite', { star: v as StarType }); return;
      case 'forge': { const [k, o] = v.split('.'), s = this.sys()!, st = Math.sqrt(STARS[s.star].lum); this.close(); this.fire('forge', { gas: k === 'gas', size: { tiny: 0.45, small: 0.75, mid: 1.05, big: 1.55, gas: 2.6 }[k], orbit: Math.max(0.1, st * { hot: 0.42, mild: 0.8, cool: 1.35, cold: 2.9 }[o]!) }); return; }
      case 'galaxy': { const [z, sh] = v.split('.'); this.close(); this.fire('bigbang', { gsize: z as GalSize, shape: sh as GalaxyShape }); return; }
      case 'bld': this.bld = this.bld === Number(v) ? null : Number(v); sfx('tap'); break;
      case 'open': sfx('tap'); this.open(v); return;
      case 'tab': this.tab = v; sfx('tap'); this.drawSheet(true); this.$.sbody.scrollTop = 0; return;
      case 'stance': if (p) { setStance(p, v as Stance); sfx(v === 'doom' ? 'omen' : 'rule'); } this.drawSheet(true); break;
      case 'focus': { const why = p && setFocus(p, v as Focus); if (why) { sfx('deny'); this.toast(why, 'plain'); } else sfx('rule'); this.drawSheet(true); break; }
      case 'perk': { const why = buyPerk(v); why ? (sfx('deny'), this.toast(why, 'plain')) : sfx('level'); this.drawSheet(true); break; }
      case 'boost': { const why = buyBoost(v); why ? (sfx('deny'), this.toast(why, 'plain')) : sfx('level'); this.drawSheet(true); break; }
      case 'avert': if (avert(Number(v))) { sfx('create'); this.close(); } else { sfx('deny'); this.toast('Not enough essence.', 'plain'); } break;
      case 'amp': amplify(Number(v)); sfx('cataclysm'); this.close(); break;
      case 'kind': this.codexKind = v; this.drawSheet(true); return;
      case 'opt': { const s = G.settings; if (v === 'sound') { s.sound = !s.sound; setSound(s.sound); } if (v === 'haptics') s.haptics = !s.haptics; if (v === 'quality') { s.quality = s.quality === 'high' ? 'low' : 'high'; this.world.resize(); } sfx('tap'); this.drawSheet(true); break; }
      case 'comet': { this.$.comet.classList.remove('fly'); sfx('coin'); this.buzz(20); this.toast(`Comet caught. ${catchComet()}`, 'dominion'); break; }
    }
    this.refresh(true);
  }
  private buzz(ms: number) { if (G.settings.haptics) vibrate(ms); }
  private enter(fresh = false) { this.playing = true; this.$.title.className = ''; document.body.classList.add('playing'); this.path = mainPath(); this.speed = 1; this.go({ level: 'planet', id: G.planets[G.home].dead ? inSystem(G.systems[G.planets[G.home].sys])[0]?.id ?? G.home : G.home }); if (G.planets[G.home].dead) this.go({ level: 'galaxy', id: G.galaxies[0].id }); if (fresh) saveGame(serialize()); }

  private onEvent(e: SimEvent) {
    if (!this.playing && e.t !== 'fx') return;
    if (e.t === 'fx') { this.world.effect(e); if (e.planet === this.view.id && this.planet() && ['meteor', 'asteroid', 'quake', 'volcano', 'flood'].includes(e.kind)) this.buzz(60); }
    if (e.t === 'toast' && (e.planet === undefined || yours(e.planet) || e.planet === this.planet()?.id)) this.toast(e.text, e.tone);
    if (e.t === 'omen' && (yours(e.omen.planet) || !['Local', 'Planetary'].includes(DISASTER[e.omen.kind].scale))) { if (this.speed > 1) { this.speed = 1; this.toast(`${DISASTER[e.omen.kind].name} foreseen. Time slows.`, 'bad'); } sfx('omen'); this.buzz(40); }
    if (e.t === 'quest') {
      sfx('level');
      if (e.text.startsWith('path:')) { const p = e.text.slice(5) as Path, l = pathLevel(p), n = POWERS.filter((w) => w.path === p && w.lvl === l).map((w) => w.name); this.banner(`<div class="bn ${p}">${ic(PATHS[p].icon)}<h2>${PATHS[p].ranks[l]}</h2><p>${PATHS[p].name} rank ${l + 1}. You may now cast ${n.join(', ')}.</p></div>`); }
      else { const [t, r] = e.text.split('|'); this.banner(`<div class="bn plain small">${ic('laurel-crown')}<h2>${esc(t)}</h2><p>${r}</p></div>`); }
    }
  }
  private toast(text: string, tone: string) {
    const d = document.createElement('div'); d.className = `toast ${MINERAL[tone] || tone}`; d.textContent = text; const box = this.$.toasts;
    if ([...box.children].some((c) => c.textContent === text)) return;
    box.prepend(d); while (box.children.length > 3) box.lastChild!.remove(); setTimeout(() => d.classList.add('out'), 4200); setTimeout(() => d.remove(), 4600);
  }
  private banner(h: string) { this.banners.push(h); if (!this.bannerOn) this.nextBanner(); }
  private nextBanner() { const h = this.banners.shift(); if (!h) { this.bannerOn = false; return; } this.bannerOn = true; const b = this.$.banner; b.innerHTML = h; b.className = 'on'; setTimeout(() => (b.className = ''), 3300); setTimeout(() => this.nextBanner(), 3700); }
  private flyComet() { const c = this.$.comet; c.style.setProperty('--y', `${18 + Math.random() * 28}vh`); c.classList.remove('fly'); void c.offsetWidth; c.classList.add('fly'); setTimeout(() => c.classList.remove('fly'), 11000); }

  /* ---------- HUD ---------- */
  private put(k: string, h: string) { const e = this.$[k]; if (this.html.get(e) !== h) { this.html.set(e, h); e.innerHTML = h; } }
  refresh(force = false) {
    if (!this.playing) return; const p = this.planet();
    if (p?.dead && !this.fading && this.world.globe?.group.visible !== false) { this.go({ level: 'system', id: p.sys }); return; }
    if (this.view.level === 'surface' && p && !p.civ) { this.go({ level: 'planet', id: p.id }); return; }
    const live = Object.keys(G.boosts);
    this.put('ess', `<span class="ess" aria-label="Essence">${ic('crystal-shine')}<b>${num(G.essence)}</b><small>+${(G.income * SPEEDS[Math.max(1, this.speed)]).toFixed(1)}/s</small></span>`); this.put('rel', `${ic('rune-stone')}<b>${G.shards}</b>`);
    this.put('bst', `${live.map((b) => { const d = BOOSTS.find((x) => x.id === b)!; return `<span class="bst" title="${d.name}">${ic(d.icon)}<i style="--k:${Math.min(1, G.boosts[b] / d.ticks)}"></i></span>`; }).join('')}`);
    this.put('year', `Year ${num(G.year)}`);
    this.put('speed', [ic('pause-button'), '1×', '3×', '8×'].map((n, i) => `<button data-a="speed:${i}" class="${this.speed === i ? 'on' : ''}" aria-label="${['Pause', 'Normal speed', 'Fast', 'Fastest'][i]}">${n}</button>`).join(''));
    this.crumb(); this.quest(); this.omens();
    this.put('rail', [['quests', 'scroll-unfurled', 'Quests'], ['boosts', 'potion-ball', 'Powers'], ['codex', 'spell-book', 'Codex'], ['empires', 'imperial-crown', 'Empires'], ['log', 'scroll-quill', 'Annals'], ['menu', 'cog', 'Menu']].map(([a, i, t]) => `<button data-a="open:${a}">${ic(i)}<span>${t}</span></button>`).join(''));
    this.dock(); if (this.sheet) this.drawSheet(force); if (force) this.inset();
  }
  private inset() { const d = this.$.dock.offsetHeight, t = 96; document.documentElement.style.setProperty('--dock', `${d}px`); this.world.bottomInset = this.playing ? Math.max(0, (d - t) / innerHeight) : 0.1; }
  private crumb() {
    const v = this.view, p = this.planet(), s = this.sys(), g = v.level === 'galaxy' ? G.galaxies.find((x) => x.id === v.id) : s && G.galaxies.find((x) => x.id === s.gal);
    const trail = ['The universe', g?.name, s?.name].filter(Boolean) as string[], names: Record<Level, string> = { universe: 'The universe', galaxy: g?.name || '', system: s?.name || '', planet: p?.name || '', surface: `${p?.name} surface` };
    const up = v.level === 'surface' ? p!.name : trail[trail.length - (p ? 1 : 2)];
    this.put('crumb', `${v.level === 'universe' ? '' : `<button data-a="up" class="upb">${ic('plain-arrow')}<span>${esc(up || '')}</span></button>`}<h1>${esc(names[v.level])}</h1>`);
  }
  private quest() {
    const q = activeQuest(this.path); if (!q) return this.put('quest', '');
    const n = Math.min(q.goal, Math.floor(q.value())); this.put('quest', `<button data-a="open:quests" class="${this.path}">${ic(PATHS[this.path].icon)}<span><b>${q.text}</b>${q.goal > 1 ? `<em>${num(n)} of ${q.goal}</em>` : `<em>${q.hint}</em>`}</span></button>`);
  }
  private omens() {
    const here = this.planet()?.id;
    this.put('omens', G.omens.filter((o) => yours(o.planet) || o.planet === here || !['Local', 'Planetary'].includes(DISASTER[o.kind].scale)).map((o) => { const d = DISASTER[o.kind]; return `<button data-a="open:omen.${o.id}" class="omen ${o.amped ? 'amped' : ''}" style="--k:${(o.left / o.total).toFixed(2)}"><i>${ic(d.icon)}</i><span><b>${d.name}</b><em>${d.scale === 'Local' || d.scale === 'Planetary' ? esc(G.planets[o.planet].name) : d.scale}</em></span></button>`; }).join(''));
  }
  private dock() {
    const v = this.view, p = this.planet(), s = this.sys(); let head = '';
    if (v.level === 'surface' && p?.civ) return this.cityDock(p);
    if (p) {
      const c = p.civ, b = biome(p), st = STANCES[p.stance];
      const fx = Object.keys(p.fx).filter((k) => FXN[k]).map((k) => `<span class="fxn ${FXN[k][1]}">${FXN[k][0]}</span>`).join('');
      head = `<div class="plaque"><button class="info" data-a="open:planet"><span class="art-s">${c ? portrait(c.species) : p.life?.fauna[0] ? portrait(p.life.fauna[0]) : p.life?.flora[0] ? portrait(p.life.flora[0]) : `<i class="orb" style="background:${BIOMES[b].color}"></i>`}</span>
        <span class="tx"><b>${c ? `${c.species.name}, ${AGES[c.age]} age` : p.life ? `${STAGES[p.life.stage]} life` : p.ruins ? `Ruins of the ${esc(p.ruins)}` : 'Lifeless'}</b><em>${c ? people(c.pop) : BIOMES[b].name}  ${temperature(p)}°C  ${st.name}</em>${fx ? `<span class="fxs">${fx}</span>` : ''}</span></button>
        ${c ? `<button class="big" data-a="go:surface.${p.id}">${ic('modern-city')}<span>Surface</span></button>` : `<button class="big" data-a="open:planet">${ic(st.icon)}<span>Decree</span></button>`}</div>`;
    } else if (v.level === 'system' && s) { const st = STARS[s.star], ps = inSystem(s); head = `<div class="plaque"><div class="info"><i class="orb star" style="--c:${st.color}"></i><span class="tx"><b>${st.name}</b><em>${st.note} ${ps.length} world${ps.length === 1 ? '' : 's'}.</em></span></div></div>`; }
    else if (v.level === 'galaxy') { const g = G.galaxies.find((x) => x.id === v.id)!, ps = inGalaxy(g.id); head = `<div class="plaque"><div class="info">${ic('galaxy', 'lg')}<span class="tx"><b>${SHAPES[g.shape]} galaxy</b><em>${g.systems.length} stars, ${ps.length} worlds, ${ps.filter((q) => q.civ).length} inhabited. Tap a star to enter.</em></span></div></div>`; }
    else head = `<div class="plaque"><div class="info">${ic('all-seeing-eye', 'lg')}<span class="tx"><b>${esc(G.godName)}, ${PATHS[mainPath()].ranks[pathLevel(mainPath())]}</b><em>${Object.values(G.planets).filter((q) => q.life).length} living worlds in ${G.galaxies.length} ${G.galaxies.length === 1 ? 'galaxy' : 'galaxies'}. Tap one to enter.</em></span></div></div>`;
    const ok = POWERS.filter((w) => w.path === this.path && (p ? w.target !== 'system' && w.target !== 'galaxy' || w.id === 'unify' || w.id === 'flare' : v.level === 'system' ? w.target === 'system' : w.target === 'galaxy'));
    const w = this.sel ? POWER[this.sel] : null, ctx = this.ctx(), why = w && blocked(w.id, ctx), lv = pathLevel(this.path), nx = PATH_XP[lv + 1], pr = nx ? (G.xp[this.path] - PATH_XP[lv]) / (nx - PATH_XP[lv]) : 1;
    this.put('dhead', head); this.put('dsay', `${w ? `<div class="say ${w.path}"><p><b>${w.name}.</b> ${w.note}${why ? ` <em>${why}</em>` : ''}</p>${why ? '' : w.target === 'point' ? '<span class="aim">Touch the globe</span>' : `<button data-a="cast">Cast ${powerCost(w.id)}</button>`}<button class="x" data-a="unsel" aria-label="Cancel">${ic('cancel')}</button></div>` : ''}`);
    this.put('dpath', `<div class="paths">${PATH_KEYS.map((k) => `<button data-a="path:${k}" class="${k} ${k === this.path ? 'on' : ''}">${ic(PATHS[k].icon)}${PATHS[k].name}</button>`).join('')}</div><div class="xp ${this.path}"><i style="width:${(pr * 100).toFixed(0)}%"></i></div>`);
    this.strip(`${this.path}${v.level}`, `${ok.length ? ok.map((x) => { const lock = lv < x.lvl, bad = !lock && blocked(x.id, ctx); return `<button data-a="power:${x.id}" class="pw ${x.path} ${lock ? 'lock' : bad ? 'dim' : ''} ${this.sel === x.id ? 'on' : ''}">${ic(x.icon)}<b>${x.name}</b><em>${lock ? `rank ${x.lvl + 1}` : powerCost(x.id)}</em></button>`; }).join('') : `<p class="none">${v.level === 'system' ? 'No powers of this path act on whole stars. Open a planet.' : 'Enter a star system, then a planet, to use these powers.'}</p>`}`);
  }
  private stripKey = '';
  /** The strip keeps its scroll position unless it shows a different set of cards. */
  private strip(key: string, h: string) { this.put('strip', h); if (key !== this.stripKey) { this.stripKey = key; this.$.strip.scrollLeft = 0; } }
  private cityDock(p: Planet) {
    const c = p.civ!, s = city(p), m = (n: string, i: string, v: number, bad = false) => `<span class="mt ${v < 40 || bad ? 'low' : ''}" title="${n}">${ic(i)}<em>${n}</em><i style="--k:${Math.max(0, Math.min(1, v / 100))}"></i></span>`, w = this.bld;
    this.put('dhead', `<div class="plaque"><button class="info" data-a="open:planet"><span class="art-s">${portrait(c.species)}</span><span class="tx"><b>${c.species.name}, ${AGES[c.age]} age</b><em>${people(c.pop)}  ${p.stance === 'dominion' ? 'Only you build here' : 'They also build on their own'}</em></span></button></div>`);
    this.put('dpath', `<div class="mts">${m('Food', 'wheat', s.food * 100)}${m('Power', 'power-lightning', c.age < 3 ? 100 : s.energy * 100)}${m('Joy', 'heart-wings', c.happy)}${m('Faith', 'prayer', c.faith)}${m('Clean air', 'fluffy-cloud', 100 - c.pollution)}</div>`);
    this.put('dsay', `${w !== null ? `<div class="say dominion"><p><b>${BUILDINGS[w].name}.</b> ${BUILDINGS[w].note}</p><span class="aim">Tap a plot</span><button class="x" data-a="unsel" aria-label="Cancel">${ic('cancel')}</button></div>` : ''}`);
    this.strip('city', `${BUILDINGS.map((b, i) => { const lock = c.age < b.age, cost = i ? buildCost(i, p) : 0; return `<button data-a="bld:${i}" class="pw dominion ${lock ? 'lock' : cost > G.essence ? 'dim' : ''} ${w === i ? 'on' : ''}">${ic(b.icon)}<b>${b.name}</b><em>${lock ? AGES[b.age] : i ? `${cost}${s.n[i] ? `  (${s.n[i]})` : ''}` : 'free'}</em></button>`; }).slice(1).concat(`<button data-a="bld:0" class="pw destruction ${w === 0 ? 'on' : ''}">${ic('hammer-drop')}<b>Clear</b><em>free</em></button>`).join('')}`);
  }
  private drawLabels() {
    const seen = new Set<string>();
    for (const l of this.world.labels) {
      seen.add(l.key); let e = this.lblEls.get(l.key);
      if (!e) { e = document.createElement('button'); e.className = 'lbl'; e.innerHTML = `<b>${esc(l.text)}</b><em>${esc(l.sub)}</em>`; e.style.setProperty('--c', l.color); e.onclick = () => l.tap(); this.$.labels.append(e); this.lblEls.set(l.key, e); }
      e.style.transform = `translate(-50%,0) translate(${l.x.toFixed(1)}px,${l.y.toFixed(1)}px)`; e.style.opacity = l.show ? '1' : '0';
    }
  }

  /* ---------- sheets ---------- */
  open(k: string) { this.sheet = k; if (k === 'planet') this.tab = 'world'; if (k === 'boosts') this.tab = 'boosts'; if (k === 'perks') this.tab = 'perks'; this.drawSheet(true); this.$.sbody.scrollTop = 0; document.body.classList.add('sheet'); }
  close() { this.sheet = ''; document.body.classList.remove('sheet'); }
  private drawSheet(_force = false) {
    let [k, arg] = this.sheet.split('.'); if (k === 'perks') k = 'boosts';
    const f = (this as unknown as Record<string, (a: string) => [string, string]>)[`s_${k}`]; const r = f?.call(this, arg); if (!r) { this.close(); return; }
    this.put('shead', r[0]); this.put('sbody', r[1]);
  }
  private tabs(list: [string, string][]) { return `<nav>${list.map(([k, t]) => `<button data-a="tab:${k}" class="${this.tab === k ? 'on' : ''}">${t}</button>`).join('')}</nav>`; }
  s_planet(): [string, string] | null {
    const p = this.planet(); if (!p || p.dead) return null;
    const b = biome(p), c = p.civ, l = p.life, head = `<h2>${esc(p.name)}</h2><p>${BIOMES[b].name} ${p.gas ? '' : p.size < 0.55 ? 'dwarf ' : p.size > 1.4 ? 'giant ' : ''}world. ${BIOMES[b].note}</p>${this.tabs([['world', 'World'], ['life', 'Life'], ['people', 'People']])}`;
    if (this.tab === 'life') return [head, l ? `<div class="big3"><div><b>${STAGES[l.stage]}</b><em>stage</em></div><div><b>${Math.round(l.biomass)}%</b><em>abundance</em></div><div><b>${l.stage < 4 ? `${Math.floor(l.evo)}%` : 'awake'}</b><em>towards thought</em></div></div>${[...l.fauna, ...l.flora].map((x) => card(x)).join('') || '<p class="mute">Only microbes so far. Give them time.</p>'}` : `<p class="mute">${p.ruins ? `The ${esc(p.ruins)} lived here once. ` : ''}Nothing lives here. ${b === 'barren' ? 'Breathe some air onto it, then seed life.' : 'Cast Seed life to begin.'}</p>`];
    if (this.tab === 'people') {
      if (!c) return [head, '<p class="mute">No thinking people yet. When animals have evolved far enough, one kind will look up.</p>'];
      const e = G.empires[c.empire], s = c.species, rel = empireList().map((x) => [x, relation(c.empire, x.id)] as const).filter((x) => x[1]);
      return [head, `${card(s)}<div class="big3"><div><b>${people(c.pop).split(' ')[0]}</b><em>${people(c.pop).split(' ')[1]}</em></div><div><b>${AGES[c.age]}</b><em>age</em></div><div><b>${Math.round(civComfort(p) * 100)}%</b><em>climate comfort</em></div></div>
        ${bar('Joy', c.happy, 'creation')}${bar('Faith', c.faith, 'dominion')}${bar('Strength', c.mil, 'destruction')}${bar('Smog', c.pollution, 'plain')}
        <h3>Temper</h3>${bar('Aggression', s.aggression, 'destruction')}${bar('Ingenuity', s.ingenuity, 'creation')}${bar('Piety', s.piety, 'dominion')}${bar('Sociability', s.sociability, 'plain')}
        <h3>Focus</h3><div class="chips">${(Object.keys(FOCUS) as Focus[]).map((f) => `<button data-a="focus:${f}" class="${c.focus === f ? 'on' : ''}">${ic(FOCUS[f].icon)}${FOCUS[f].name}</button>`).join('')}</div>${p.stance !== 'dominion' ? '<p class="mute">Decree Dominion to command their focus.</p>' : ''}
        <h3 style="color:${e?.color}">${esc(e?.name || '')}</h3><p>${worlds(c.empire).length} world${worlds(c.empire).length > 1 ? 's' : ''}. ${rel.length ? '' : 'They have met nobody else.'}</p>${rel.map(([x, r]) => relRow(x.name, x.color, r!.st, r!.v)).join('')}`];
    }
    const id = l?.ideal, g = (n: string, v: number, lo: number, hi: number, unit: string, want?: number) => { const k = (x: number) => Math.max(0, Math.min(100, ((x - lo) / (hi - lo)) * 100)); return `<div class="gauge"><span>${n}</span><div><i style="left:${k(v)}%"></i>${want !== undefined ? `<u style="left:${k(want)}%"></u>` : ''}</div><b>${Math.round(v)}${unit}</b></div>`; };
    return [head, `<h3>Your decree</h3><div class="stances">${(Object.keys(STANCES) as Stance[]).map((s) => `<button data-a="stance:${s}" class="${s} ${p.stance === s ? 'on' : ''}">${ic(STANCES[s].icon)}<span><b>${STANCES[s].name}</b><em>${STANCES[s].note}</em></span></button>`).join('')}</div>
      <h3>Climate</h3>${g('Temperature', temperature(p), -120, 200, '°', id?.temp)}${g('Water', p.env.water, 0, 100, '%', id?.water)}${g('Air', p.env.air, 0, 100, '%', id?.air)}${g('Toxins', p.env.tox, 0, 100, '%', id?.tox)}${g('Radiation', radiation(p), 0, 100, '%', id?.rad)}${g('Fertility', p.env.fert, 0, 100, '%')}
      <p class="mute">${l ? `The diamond marks what life here has adapted to. Fit: ${Math.round(comfort(p, l.ideal) * 100)}%. It follows slow change, and dies to sudden change.` : 'Life will adapt to whatever climate it is seeded in, but harsh worlds hold less of it.'}</p>
      <p>${STARS[G.systems[p.sys].star].name} sun, orbit ${p.orbit.toFixed(2)}. ${p.moons} moon${p.moons === 1 ? '' : 's'}. Size ${p.size.toFixed(1)}.</p>`];
  }
  s_quests(): [string, string] {
    return ['<h2>Three paths</h2><p>Walk any of them, or all. Each has its own ending.</p>', PATH_KEYS.map((k) => { const l = pathLevel(k), nx = PATH_XP[l + 1], q = activeQuest(k); return `<section class="qp ${k}"><header>${ic(PATHS[k].icon)}<div><h3>${PATHS[k].ranks[l]}</h3><em>${PATHS[k].name} rank ${l + 1}${nx ? `, ${Math.floor(G.xp[k])} of ${nx}` : ', complete'}</em></div></header>${q ? `<div class="qq"><b>${q.text}</b><p>${q.hint}</p><div class="pb"><i style="width:${Math.min(100, (q.value() / q.goal) * 100)}%"></i></div><em>${num(Math.min(q.goal, q.value()))} of ${q.goal}. Reward: ${q.e} essence${q.s ? `, ${q.s} relics` : ''}</em></div>` : '<p>Every task on this path is done.</p>'}<small>${G.quests[k]} of ${QUESTS[k].length} complete</small></section>`; }).join('')];
  }
  s_boosts(): [string, string] {
    const head = `<h2>${this.tab === 'perks' ? 'Ascension' : 'Power-ups'}</h2><p>${this.tab === 'perks' ? `Permanent gifts, bought with relics. You hold ${G.shards}. Relics come from firsts: new minds, fallen worlds, sworn pacts.` : 'Short, strong, and priced to your income. Catching a comet sometimes grants one free.'}</p>${this.tabs([['boosts', 'Power-ups'], ['perks', 'Ascension']])}`;
    if (this.tab !== 'perks') return [head, BOOSTS.map((b) => { const c = boostCost(b.id), t = G.boosts[b.id]; return `<div class="row"><i class="rb">${ic(b.icon)}</i><div><b>${b.name}</b><p>${b.note}</p>${t ? `<em>${t} ticks left</em>` : ''}</div><button class="buy ${c > G.essence ? 'dim' : ''}" data-a="boost:${b.id}">${ic('crystal-shine')}${num(c)}</button></div>`; }).join('')];
    return [head, PATH_KEYS.map((k) => `<h3 class="${k}">${PATHS[k].name}</h3>${PERKS.filter((x) => x.path === k).map((x) => { const l = perk(x.id), c = perkCost(x.id); return `<div class="row ${k}"><i class="rb">${ic(x.icon)}</i><div><b>${x.name}</b><p>${x.note}</p><span class="pips">${Array.from({ length: x.max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span></div>${l >= x.max ? '<span class="buy done">Mastered</span>' : `<button class="buy ${c > G.shards ? 'dim' : ''}" data-a="perk:${x.id}">${ic('rune-stone')}${c}</button>`}</div>`; }).join('')}`).join('')];
  }
  s_codex(): [string, string] {
    const l = [...G.codex].reverse().filter((c) => this.codexKind === 'all' || c.kind === this.codexKind);
    return [`<h2>Codex of life</h2><p>${G.codex.length} kinds recorded. Every climate breeds its own.</p><nav>${[['all', 'All'], ['sentient', 'Peoples'], ['fauna', 'Animals'], ['flora', 'Plants']].map(([k, t]) => `<button data-a="kind:${k}" class="${this.codexKind === k ? 'on' : ''}">${t}</button>`).join('')}</nav>`, l.length ? `<div class="grid">${l.map((c) => `<figure>${portrait(c)}<figcaption><b>${esc(c.name)}</b><em>${BIOMES[c.biome].name}</em></figcaption></figure>`).join('')}</div>` : '<p class="mute">Nothing yet. Seed a world and wait.</p>'];
  }
  s_empires(): [string, string] {
    const l = empireList().map((e) => ({ e, w: worlds(e.id), s: strength(e.id) })).filter((x) => x.w.length).sort((a, b) => b.s - a.s);
    return ['<h2>Empires</h2><p>Peoples meet once one of them reaches the Atomic age or beyond. Then they trade, ally, or burn each other.</p>', l.length ? l.map(({ e, w, s }) => { const h = G.planets[e.home]?.civ ? G.planets[e.home] : w[0], rel = l.map((x) => [x.e, relation(e.id, x.e.id)] as const).filter((x) => x[1] && x[1].st !== 'peace'); return `<div class="emp" style="--c:${e.color}"><header>${portrait(h.civ!.species)}<div><b>${esc(e.name)}</b><em>${w.length} world${w.length > 1 ? 's' : ''}, ${AGES[Math.max(...w.map((p) => p.civ!.age))]} age, strength ${Math.round(s)}</em></div><button class="buy" data-a="go:planet.${h.id}">Visit</button></header>${rel.filter((x) => x[1]!.st !== 'trade').map(([x, r]) => relRow(x.name, x.color, r!.st, r!.v)).join('')}${rel.some((x) => x[1]!.st === 'trade') ? `<p class="mute">Trades with ${rel.filter((x) => x[1]!.st === 'trade').map(([x]) => esc(x.name)).slice(0, 4).join(', ')}${rel.filter((x) => x[1]!.st === 'trade').length > 4 ? ' and others' : ''}.</p>` : ''}</div>`; }).join('') : '<p class="mute">No peoples exist yet, anywhere.</p>'];
  }
  s_log(): [string, string] { return ['<h2>Annals</h2><p>What happened, and when.</p>', G.log.map((l) => `<div class="ln ${MINERAL[l.tone]}"><time>${num(l.year)}</time><p>${esc(l.text)}</p>${l.planet && G.planets[l.planet] && !G.planets[l.planet].dead ? `<button data-a="go:planet.${l.planet}" aria-label="Go there">${ic('all-seeing-eye')}</button>` : ''}</div>`).join('')]; }
  s_menu(): [string, string] {
    const s = G.settings, o = (k: string, n: string, v: string) => `<button class="opt" data-a="opt:${k}"><span>${n}</span><b>${v}</b></button>`, st = G.stats;
    return [`<h2>${esc(G.godName)}</h2><p>Year ${num(G.year)}. The game saves itself.</p>`, `<div class="big3"><div><b>${num(st.civs || 0)}</b><em>peoples woken</em></div><div><b>${num(st.shattered || 0)}</b><em>worlds destroyed</em></div><div><b>${people(st.deaths || 0).split(' ')[0]}</b><em>${people(st.deaths || 0).split(' ')[1]} dead</em></div></div><div class="big3"><div><b>${st.alliances || 0}</b><em>alliances</em></div><div><b>${st.wars || 0}</b><em>wars</em></div><div><b>${st.averted || 0}</b><em>averted</em></div></div>
      ${o('sound', 'Sound', s.sound ? 'On' : 'Off')}${o('haptics', 'Vibration', s.haptics ? 'On' : 'Off')}${o('quality', 'Graphics', s.quality === 'high' ? 'High' : 'Battery saver')}
      <h3>Begin again</h3><p>Rebirth collapses this universe and makes another. You keep your ascension gifts and codex, and gain ${rebirthYield()} relics for what you did here.</p><button class="wide" data-a="setup:rebirth">Rebirth for ${rebirthYield()} relics</button>
      <h3>Credits</h3><p class="mute">Icons from game-icons.net by Lorc, Delapouite and contributors, CC BY 3.0. Type: Grenze Gotisch and Alegreya Sans, SIL OFL. Rendered with three.js.</p>`];
  }
  s_omen(id: string): [string, string] | null {
    const o = G.omens.find((x) => x.id === Number(id)); if (!o) return null; const d = DISASTER[o.kind], p = G.planets[o.planet], s = G.systems[o.sys], g = G.galaxies.find((x) => x.id === o.gal)!;
    const at = { Local: p.name, Planetary: p.name, Stellar: `every world of ${s.name}`, Galactic: `all of ${g.name}`, Universal: 'every world there is' }[d.scale];
    return [`<div class="omh">${ic(d.icon)}</div><h2>${d.name}</h2><p>${d.note} It will strike ${esc(at)}.</p>`, `<p class="scale">${d.scale} disaster. ${o.left} ticks left.</p><button class="choice creation ${o.cost > G.essence ? 'dim' : ''}" data-a="avert:${o.id}"><b>Avert it</b><em>Costs ${num(o.cost)} essence. They will thank you.</em></button><button class="choice" data-a="close"><b>Let it come</b><em>Nature needs no permission.</em></button><button class="choice destruction ${o.amped ? 'dim' : ''}" data-a="amp:${o.id}"><b>Make it worse</b><em>Pays ${num(o.cost * 0.7 * (1 + 0.4 * perk('harbinger')))} essence, plus the dead.</em></button><button class="choice" data-a="go:planet.${p.id}"><b>Go to ${esc(p.name)}</b></button>`];
  }
  s_confirm(): [string, string] | null { const w = this.sel && POWER[this.sel]; if (!w) return null; return [`<div class="omh">${ic(w.icon)}</div><h2>${w.name}</h2><p>${w.note} This cannot be undone.</p>`, `<button class="choice destruction" data-a="sure"><b>Do it</b><em>${powerCost(w.id)} essence</em></button><button class="choice" data-a="close"><b>Stay your hand</b></button>`]; }
  s_pick(): [string, string] | null {
    const p = this.planet(), w = this.sel && POWER[this.sel]; if (!p?.civ || !w) return null; const me = p.civ.empire;
    return [`<h2>${w.name}</h2><p>${w.note}</p>`, `${w.id === 'incite' ? `<button class="choice destruction" data-a="target:0"><b>Against itself</b><em>Civil war on ${esc(p.name)}</em></button>` : ''}${empireList().filter((e) => e.id !== me && worlds(e.id).length).map((e) => { const r = relation(me, e.id); return `<button class="choice" data-a="target:${e.id}" style="border-left:4px solid ${e.color}"><b>${esc(e.name)}</b><em>${r ? REL[r.st] : 'Not yet met'}, strength ${Math.round(strength(e.id))}</em></button>`; }).join('')}`];
  }
  s_ignite(): [string, string] { return ['<h2>Remake star</h2><p>Every world here will feel the change at once.</p>', (Object.keys(STARS) as StarType[]).filter((s) => s !== 'blackhole' && s !== this.sys()?.star).map((s) => `<button class="choice sc" data-a="star:${s}"><i class="orb star" style="--c:${STARS[s].color}"></i><span><b>${STARS[s].name}</b><em>${STARS[s].note}</em></span></button>`).join('')]; }
  s_forge(): [string, string] { return ['<h2>Forge world</h2><p>Choose its size and how close it sits to the sun. Its nature is up to chance.</p>', [['tiny', 'Dwarf'], ['small', 'Small'], ['mid', 'Terran'], ['big', 'Giant'], ['gas', 'Gas giant']].map(([k, n]) => `<h3>${n}</h3><div class="chips">${[['hot', 'Scorched'], ['mild', 'Mild'], ['cool', 'Cool'], ['cold', 'Frozen']].map(([o, t]) => `<button data-a="forge:${k}.${o}">${t}</button>`).join('')}</div>`).join('')]; }
  s_bigbang(): [string, string] { return ['<h2>New galaxy</h2><p>Larger galaxies hold more suns, and more trouble.</p>', (Object.keys(GAL_SIZES) as GalSize[]).map((z) => `<h3>${GAL_SIZES[z].name}, about ${GAL_SIZES[z].n} stars</h3><div class="chips">${(Object.keys(SHAPES) as GalaxyShape[]).map((s) => `<button data-a="galaxy:${z}.${s}">${SHAPES[s]}</button>`).join('')}</div>`).join('')]; }

  /* ---------- title ---------- */
  private title(had: boolean) {
    this.playing = false; document.body.classList.remove('playing'); const t = this.$.title; t.className = 'on'; t.dataset.step = 'title'; 
    t.innerHTML = `<div class="tt"><h1>Demiurge</h1><p>Make worlds. Rule them. Break them.</p></div><div class="tb">${had ? `<button class="wide" data-a="continue">Return to ${esc(G.galaxies[0].name)}</button><button class="wide ghost" data-a="setup:new">New universe</button>` : '<button class="wide" data-a="setup:new">Begin</button>'}</div>`;
  }
  private setupScreen() {
    document.body.classList.remove('playing'); const s = this.setup, t = this.$.title, top = t.querySelector('.su')?.scrollTop || 0; t.className = 'on dark'; t.dataset.step = 'setup';
    const row = (k: string, l: [string | number, string][]) => `<div class="chips">${l.map(([v, n]) => `<button data-a="set:${k}=${v}" class="${String((s as unknown as Record<string, unknown>)[k]) === String(v) ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    t.innerHTML = `<div class="su"><h2>${this.setupMode === 'rebirth' ? 'Rebirth' : 'In the beginning'}</h2><label for="gname">Your name</label><input id="gname" maxlength="24" autocomplete="off" placeholder="Nameless One" value="${esc(s.name)}">
      <label>First sun</label>${row('star', (['yellow', 'orange', 'red', 'blue', 'binary', 'giant', 'white'] as StarType[]).map((k) => [k, `<i class="dot" style="background:${STARS[k].color}"></i>${STARS[k].name}`]))}<p class="mute">${STARS[s.star!].note}</p>
      <label>Galaxy shape</label>${row('shape', Object.entries(SHAPES) as [string, string][])}<label>Galaxy size</label>${row('size', Object.entries(GAL_SIZES).map(([k, v]) => [k, `${v.name}, ${v.n} stars`]))}<label>Galaxies</label>${row('galaxies', [[1, 'One'], [2, 'Two'], [3, 'Three']])}
      <label>Fate</label>${row('chaos', [[1, 'Gentle'], [2, 'Restless'], [3, 'Cruel']])}<p class="mute">How often disasters come uninvited.</p>${this.setupMode === 'new' && loadGame() ? '<p class="warn">Starting a new universe replaces your saved one.</p>' : ''}<button class="wide" data-a="begin">Let there be light</button><button class="wide ghost" data-a="title">Back</button></div>`;
    t.querySelector('.su')!.scrollTop = top;
  }
}
const FXN: Record<string, [string, string]> = { blessed: ['Blessed', 'creation'], plague: ['Plague', 'destruction'], war: ['Civil war', 'destruction'], obey: ['Obeying', 'dominion'], avatar: ['Avatar', 'dominion'], kaiju: ['Titan', 'destruction'], swarm: ['Swarm', 'destruction'], ash: ['Ash winter', 'destruction'], snow: ['Ice age', 'destruction'] };
const REL: Record<string, string> = { war: 'At war', ally: 'Allied', trade: 'Trading', peace: 'At peace' };
const card = (c: Creature) => `<div class="cr">${portrait(c)}<div><b>${esc(c.name)}</b><p>${esc(c.note)}</p></div></div>`;
const bar = (n: string, v: number, k: string) => `<div class="bar ${k}"><span>${n}</span><div><i style="width:${Math.max(0, Math.min(100, v)).toFixed(0)}%"></i></div><b>${Math.round(v)}</b></div>`;
const relRow = (n: string, c: string, st: string, v: number) => `<div class="rr ${st}"><i style="background:${c}"></i><span>${esc(n)}</span><b>${REL[st]}</b><em>${v > 0 ? '+' : ''}${Math.round(v)}</em></div>`;
