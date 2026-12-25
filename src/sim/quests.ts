import type { Path } from './types';
import { G, bump, emit, gain, gainShards, log, pathLevel } from './state';

export interface Quest { text: string; hint: string; goal: number; value: () => number; e: number; s?: number }
const st = (k: string) => () => G.stats[k] || 0;
const maxOf = (f: (p: (typeof G.planets)[number]) => number) => () => Object.values(G.planets).reduce((m, p) => Math.max(m, p.dead ? 0 : f(p)), 0);
const count = (f: (p: (typeof G.planets)[number]) => unknown) => () => Object.values(G.planets).filter((p) => !p.dead && f(p)).length;
const q = (text: string, hint: string, goal: number, value: () => number, e: number, s?: number): Quest => ({ text, hint, goal, value, e, s });

export const QUESTS: Record<Path, Quest[]> = {
  creation: [
    q('Seed life on your home world', 'Open Creation, choose Seed life, touch the globe.', 1, st('cast_seed'), 25),
    q('Decree Nurture on a living world', 'Tap the planet card, then choose a decree.', 1, st('stance_nurture'), 25),
    q('Grow plants', 'Life spreads fastest when the climate holds still.', 1, count((p) => p.life && p.life.stage >= 2), 30),
    q('Raise animals', 'Rain and Enrich help. So does patience.', 1, count((p) => p.stance !== 'free' && p.life && p.life.stage >= 3), 50, 1),
    q('Wake a thinking species', 'Evolve hurries things along.', 1, count((p) => p.stance !== 'free' && p.civ), 80, 2),
    q('Avert 3 disasters', 'Omens appear beside the globe. Answer them in time.', 3, st('averted'), 120, 1),
    q('Record 30 kinds of life', 'Every new climate breeds new creatures.', 30, () => G.codex.length, 150, 2),
    q('Forge a world', 'Needs Creation rank 4. Cast it from a star system.', 1, st('forged'), 250, 3),
    q('Guide a people to the Space age', 'Academies, joy and power.', 1, count((p) => p.civ && p.civ.age >= 5), 300, 4),
    q('Keep 12 worlds alive at once', 'Seed other systems. Every sun is different.', 12, count((p) => p.life), 500, 5),
    q('Light a new galaxy', 'The final act of creation.', 1, st('cast_bigbang'), 1500, 10),
  ],
  dominion: [
    q('Send a prophet', 'Find a world with people. Look for named empires.', 1, st('cast_prophet'), 25),
    q('Place 6 buildings yourself', 'Open the Surface of a world with people.', 6, st('placed'), 60, 1),
    q('Rule a world by Dominion', 'It pays tribute, but they will resent it.', 1, st('stance_dominion'), 40),
    q('Command a focus', 'In the People tab of a world under Dominion.', 1, st('focus'), 40),
    q('Reach 90 faith on one world', 'Temples beside homes work best.', 90, maxOf((p) => p.civ?.faith || 0), 90, 1),
    q('See 2 alliances sworn', 'Wait for the Space age, or force a pact.', 2, st('alliances'), 160, 2),
    q('Start 3 wars', 'Incite war. Watch from a safe distance.', 3, st('wars'), 200, 2),
    q('Hold 5 worlds under Dominion', 'Exodus spreads your people for you.', 5, count((p) => p.stance === 'dominion'), 350, 4),
    q('Raise 3 Wonders', 'From the Medieval age onward.', 3, count((p) => p.grid.includes(11)), 400, 4),
    q('Unify a galaxy', 'One decree, every throne.', 1, st('cast_unify'), 1200, 9),
  ],
  destruction: [
    q('Smite something', 'Lightning is nearly free.', 1, st('cast_bolt'), 15),
    q('Drop 3 meteors', 'Aim near the city lights.', 3, st('cast_meteor'), 40),
    q('Decree Doom on a world', 'Suffering there now feeds you.', 1, st('stance_doom'), 40),
    q('Amplify an omen', 'When disaster comes, make it worse.', 1, st('amplified'), 60, 1),
    q('Cause an extinction', 'A whole people. Or wait for one.', 1, st('extinctions'), 120, 2),
    q('Unleash a Titan', 'Needs Destruction rank 3.', 1, st('cast_kaiju'), 120, 1),
    q('Claim 500 million lives', 'Let them multiply first.', 500, st('deaths'), 300, 3),
    q('Shatter a planet', 'Needs Destruction rank 5.', 1, st('shattered'), 400, 5),
    q('Detonate a star', 'Everything it warmed goes with it.', 1, st('cast_supernova'), 900, 7),
    q('Leave 10 worlds in rubble', 'You know what you are.', 10, st('shattered'), 1500, 10),
  ],
};
export const activeQuest = (p: Path): Quest | null => QUESTS[p][G.quests[p]] || null;
export function tickQuests() {
  for (const p of Object.keys(QUESTS) as Path[]) {
    const a = activeQuest(p);
    if (!a || a.value() < a.goal) continue;
    G.quests[p]++;
    gain(a.e, true); if (a.s) gainShards(a.s); bump('quests');
    log(`Done: ${a.text}. +${a.e} essence${a.s ? `, +${a.s} relics` : ''}`, 'good');
    emit({ t: 'quest', text: `${a.text}|+${a.e} essence${a.s ? `  +${a.s} relics` : ''}` });
  }
}
export const rank = () => pathLevel('creation') + pathLevel('dominion') + pathLevel('destruction');
