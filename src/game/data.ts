export type Suit = 'S' | 'H' | 'C' | 'D';
export type Mark = 'honed' | 'gilded' | 'warded' | 'mending' | 'wild' | 'brittle' | 'echo' | 'loyal' | 'venom';
export interface Card { id: number; r: number; s: Suit; m?: Mark; ash?: boolean }
export const SUITS: Suit[] = ['S', 'H', 'C', 'D'];
export const SUIT: Record<Suit, { name: string; icon: string; does: string }> = {
  S: { name: 'Spades', icon: 'spades', does: '+4 damage each' }, H: { name: 'Hearts', icon: 'hearts', does: 'heal 1 each' },
  C: { name: 'Clubs', icon: 'clubs', does: '+3 guard each' }, D: { name: 'Diamonds', icon: 'diamonds', does: '+1 gold each' },
};
export const rankName = (r: number) => (r === 14 ? 'A' : r === 13 ? 'K' : r === 12 ? 'Q' : r === 11 ? 'J' : String(r));
export const pips = (r: number) => (r === 14 ? 11 : Math.min(10, r));

export type HandId = 'high' | 'pair' | 'two' | 'trips' | 'straight' | 'flush' | 'full' | 'quads' | 'sflush' | 'five';
export const HANDS: Record<HandId, { name: string; base: number; up: number; fx: string }> = {
  high: { name: 'High card', base: 4, up: 6, fx: '' },
  pair: { name: 'Pair', base: 10, up: 8, fx: '' },
  two: { name: 'Two pair', base: 16, up: 10, fx: 'Guard 6' },
  trips: { name: 'Three of a kind', base: 24, up: 13, fx: 'Bleed 4' },
  straight: { name: 'Straight', base: 32, up: 16, fx: '+1 discard next turn' },
  flush: { name: 'Flush', base: 34, up: 17, fx: 'Suit effects doubled' },
  full: { name: 'Full house', base: 42, up: 20, fx: 'Heal 6' },
  quads: { name: 'Four of a kind', base: 62, up: 26, fx: 'Stuns' },
  sflush: { name: 'Straight flush', base: 90, up: 34, fx: 'Stuns, suit effects doubled' },
  five: { name: 'Five of a kind', base: 100, up: 38, fx: 'Stuns' },
};
export const HAND_IDS = Object.keys(HANDS) as HandId[];

export const MARKS: Record<Mark, { name: string; icon: string; note: string }> = {
  honed: { name: 'Honed', icon: 'pointy-sword', note: '+9 damage when scored.' }, gilded: { name: 'Gilded', icon: 'two-coins', note: '+3 gold when scored.' },
  warded: { name: 'Warded', icon: 'shield', note: '+6 guard when scored.' }, mending: { name: 'Mending', icon: 'heart-bottle', note: 'Heal 3 when scored.' },
  wild: { name: 'Wild', icon: 'star-swirl', note: 'Counts as every suit.' }, brittle: { name: 'Brittle', icon: 'shattered-glass', note: '+24 damage, but one time in four it breaks for good.' },
  echo: { name: 'Echo', icon: 'sound-waves', note: 'Scores twice.' }, loyal: { name: 'Loyal', icon: 'return-arrow', note: 'Returns to your hand after being played.' },
  venom: { name: 'Venom', icon: 'poison-bottle', note: 'Bleed 3 when scored.' },
};
export const MARK_IDS = Object.keys(MARKS) as Mark[];

export interface Charm { id: string; name: string; icon: string; tier: 1 | 2 | 3; note: string }
const C = (tier: 1 | 2 | 3, id: string, name: string, icon: string, note: string): Charm => ({ id, name, icon, tier, note });
export const CHARMS: Charm[] = [
  C(1, 'knuckle', 'Brass knuckle', 'brass-knuckles', 'Every hand deals +6 damage.'),
  C(1, 'twins', 'Twin dolls', 'voodoo-doll', 'Pairs and two pairs deal +12 damage.'),
  C(1, 'boots', 'Dead man’s boots', 'boots', 'Start each fight with 10 guard.'),
  C(1, 'flask', 'Hip flask', 'square-bottle', 'Heal 5 after each fight.'),
  C(1, 'spur', 'Rusty spur', 'barbed-star', 'Your first hand each fight deals +15 damage.'),
  C(1, 'rosary', 'Rosary', 'prayer-beads', 'Each heart scored heals 1 more.'),
  C(1, 'whetstone', 'Whetstone', 'stone-block', 'Each spade scored deals 3 more damage.'),
  C(1, 'horseshoe', 'Bent horseshoe', 'horseshoe', 'Each club scored grants 2 more guard.'),
  C(1, 'purse', 'Cutpurse', 'swap-bag', 'Each diamond scored pays 1 more gold.'),
  C(1, 'leech', 'Leech jar', 'leeching-worm', 'Your first scoring card always draws blood: bleed 1 every hand.'),
  C(1, 'monocle', 'Crooked monocle', 'spectacles', 'One more discard each turn.'),
  C(1, 'nail', 'Coffin nail', 'nails', 'High cards deal +18 damage.'),
  C(1, 'ledger', 'House ledger', 'notebook', 'Shops charge a quarter less.'),
  C(1, 'crumbs', 'Bird crumbs', 'raven', 'Discarding heals 1 per discard used.'),
  C(2, 'crown', 'Paper crown', 'crown', 'Each jack, queen and king scored deals +7 damage.'),
  C(2, 'lowlife', 'Lowlife badge', 'police-badge', 'Each 2, 3, 4 and 5 scored deals +8 damage.'),
  C(2, 'noose', 'Spare noose', 'rope-coil', 'Enemies below a fifth of their health die when hit.'),
  C(2, 'compass', 'Broken compass', 'compass', 'Straights may be made of four cards.'),
  C(2, 'inkwell', 'Red inkwell', 'quill-ink', 'Flushes may be made of four cards.'),
  C(2, 'mirror', 'Cracked mirror', 'mirror-mirror', 'Repeating last turn’s hand deals 30% more.'),
  C(2, 'ladder', 'Hangman’s ladder', 'ladder', 'A better hand than last turn’s deals 30% more.'),
  C(2, 'glove', 'White glove', 'gloves', 'Draw one more card.'),
  C(2, 'candle', 'Last candle', 'candle-flame', 'Below half health, deal 35% more.'),
  C(2, 'coin', 'Ferryman’s coin', 'coinflip', 'The first time you would die, return with 25 health instead.'),
  C(2, 'teeth', 'Gold teeth', 'front-teeth', 'Deal +1 damage per 8 gold you hold, up to 25.'),
  C(2, 'thorn', 'Barbed deck', 'barbed-wire', 'When struck, deal 7 back.'),
  C(2, 'sieve', 'Ash sieve', 'matchbox', 'Ash cards vanish when discarded, and each deals 10 damage.'),
  C(2, 'spoon', 'Black spoon', 'spoon', 'Bleed ticks for 2 more.'),
  C(2, 'bellows', 'Bellows', 'cauldron', 'Unused discards each deal 6 damage when you play.'),
  C(3, 'saint', 'Saint of sevens', 'angel-wings', 'Each 7 scored twice, and deals +7 damage.'),
  C(3, 'acehigh', 'Ace of graves', 'ace', 'Each ace scored deals +16 damage and grants 4 guard.'),
  C(3, 'reaper', 'Reaper’s cut', 'reaper-scythe', 'Five-card hands deal 40% more.'),
  C(3, 'hourglass', 'Stopped watch', 'pocket-watch', 'Every fourth turn the enemy does nothing.'),
  C(3, 'heartless', 'Heartless box', 'locked-heart', 'Guard no longer fades between turns.'),
  C(3, 'jester', 'Fifth jester', 'jester-hat', 'Pairs count as three of a kind.'),
  C(3, 'vampire', 'Pale collar', 'vampire-dracula', 'Heal an eighth of the damage you deal, up to 10.'),
];
export const CHARM = Object.fromEntries(CHARMS.map((c) => [c.id, c])) as Record<string, Charm>;

export interface Tonic { id: string; name: string; icon: string; pick: number; note: string }
export const TONICS: Tonic[] = [
  { id: 'red', name: 'Red tonic', icon: 'health-potion', pick: 0, note: 'Heal 18.' },
  { id: 'iron', name: 'Iron tonic', icon: 'shield-reflect', pick: 0, note: 'Gain 22 guard.' },
  { id: 'smoke', name: 'Smoke vial', icon: 'smoke-bomb', pick: 0, note: 'The enemy loses its next action.' },
  { id: 'acid', name: 'Acid vial', icon: 'acid', pick: 0, note: 'Bleed 9.' },
  { id: 'redraw', name: 'Quick fingers', icon: 'card-exchange', pick: 0, note: 'Throw away your whole hand and draw a new one.' },
  { id: 'dye', name: 'Black dye', icon: 'ink-swirl', pick: 3, note: 'Pick up to 3 cards. They all take the suit of the first, for good.' },
  { id: 'forge', name: 'Forger’s ink', icon: 'fountain-pen', pick: 2, note: 'Pick up to 2 cards. Each rises one rank, for good.' },
  { id: 'twin', name: 'Twin mirror', icon: 'card-pick', pick: 1, note: 'Pick a card. A copy joins your hand and your deck.' },
  { id: 'fury', name: 'Gunpowder', icon: 'powder', pick: 0, note: 'Your next hand deals half again as much.' },
];
export const TONIC = Object.fromEntries(TONICS.map((t) => [t.id, t])) as Record<string, Tonic>;

export type Move = { k: 'hit'; n: number; x?: number } | { k: 'guard'; n: number } | { k: 'ash'; n: number } | { k: 'steal'; n: number } | { k: 'seal'; n: number } | { k: 'heal'; n: number } | { k: 'rage'; n: number } | { k: 'wait' };
export type Trait = 'nospade' | 'pairproof' | 'thorns' | 'mend' | 'fivecards' | 'grudge' | 'faceless' | 'plated' | 'rising' | 'redless' | 'shorthand' | 'miser';
export const TRAITS: Record<Trait, { name: string; note: string }> = {
  nospade: { name: 'Bladeproof', note: 'Spades give no bonus damage.' }, pairproof: { name: 'Bored', note: 'Pairs and high cards deal half damage.' },
  thorns: { name: 'Spiked', note: 'Takes 3 health from you whenever you hit it.' }, mend: { name: 'Knitting', note: 'Heals 5 each turn.' },
  fivecards: { name: 'House rules', note: 'Hands of fewer than five cards deal half damage.' }, grudge: { name: 'Card counter', note: 'Repeating last turn’s hand deals half damage.' },
  faceless: { name: 'Faceless', note: 'Jacks, queens and kings are worth nothing.' }, plated: { name: 'Plated', note: 'Takes 6 less damage from every hand.' },
  rising: { name: 'Winning streak', note: 'Hits 1 harder every turn.' }, redless: { name: 'Colour-blind', note: 'Hearts and diamonds have no effect.' },
  shorthand: { name: 'Pickpocket', note: 'You draw one card fewer.' }, miser: { name: 'Tight table', note: 'You have one discard fewer.' },
};
export interface Foe { id: string; name: string; icon: string; act: number; kind: 'foe' | 'elite' | 'boss'; hp: number; trait?: Trait; moves: Move[]; line: string }
const hit = (n: number, x?: number): Move => ({ k: 'hit', n, x });
const F = (act: number, kind: Foe['kind'], id: string, name: string, icon: string, hp: number, trait: Trait | undefined, moves: Move[], line: string): Foe => ({ id, name, icon, act, kind, hp, trait, moves, line });
export const FOES: Foe[] = [
  F(1, 'foe', 'rat', 'Cellar rat', 'rat', 62, undefined, [hit(6), hit(3, 2), { k: 'steal', n: 4 }], 'It has your last coin in its teeth.'),
  F(1, 'foe', 'drunk', 'The regular', 'beer-stein', 78, undefined, [hit(9), { k: 'heal', n: 8 }, hit(7)], 'He has not moved from this stool since 1861.'),
  F(1, 'foe', 'crow', 'Bar crow', 'raven', 58, 'rising', [hit(4, 2), hit(6), { k: 'guard', n: 6 }], 'It counts cards. Out loud.'),
  F(1, 'foe', 'cheat', 'Sleeve cheat', 'bandit', 70, undefined, [{ k: 'seal', n: 1 }, hit(9), hit(7)], 'Too many aces, all of them warm.'),
  F(1, 'foe', 'smoker', 'Ash smoker', 'smoking-pipe', 74, undefined, [{ k: 'ash', n: 2 }, hit(8), hit(8)], 'Mind where he taps it.'),
  F(1, 'elite', 'butcher', 'The butcher', 'meat-cleaver', 135, 'thorns', [hit(10), { k: 'rage', n: 3 }, hit(5, 2)], 'He plays with bone cards. His own work.'),
  F(1, 'elite', 'twins', 'The Marrow twins', 'two-shadows', 125, 'grudge', [hit(5, 2), hit(12), { k: 'guard', n: 12 }], 'One of them remembers everything you play.'),
  F(1, 'boss', 'barkeep', 'The barkeep', 'top-hat', 235, 'pairproof', [hit(11), { k: 'ash', n: 2 }, hit(6, 2), { k: 'guard', n: 14 }, hit(18)], 'Small bets bore him. Order something bigger.'),
  F(1, 'boss', 'preacher', 'The preacher', 'holy-symbol', 220, 'nospade', [{ k: 'seal', n: 2 }, hit(12), { k: 'heal', n: 14 }, hit(17)], 'No blade shall prosper at this table.'),
  F(2, 'foe', 'dealer', 'Bone dealer', 'skeleton', 128, 'plated', [hit(11), hit(6, 2), { k: 'guard', n: 10 }], 'Shuffles with a rattle.'),
  F(2, 'foe', 'widow', 'Black widow', 'spider-face', 118, undefined, [{ k: 'seal', n: 2 }, hit(14), hit(5, 3)], 'Five husbands, all of a kind.'),
  F(2, 'foe', 'hound', 'Debt hound', 'wolf-head', 122, 'rising', [hit(10), hit(12), { k: 'rage', n: 2 }], 'It has your scent and your signature.'),
  F(2, 'foe', 'priest', 'Ember priest', 'flame', 132, undefined, [{ k: 'ash', n: 3 }, hit(13), { k: 'heal', n: 12 }], 'He burns the losing hands.'),
  F(2, 'foe', 'mask', 'The understudy', 'duality-mask', 124, 'faceless', [hit(13), { k: 'guard', n: 14 }, hit(16)], 'It will not look at a face card.'),
  F(2, 'elite', 'executioner', 'The headsman', 'executioner-hood', 235, 'rising', [{ k: 'wait' }, hit(24), hit(9, 2)], 'He waits. Then he does not.'),
  F(2, 'elite', 'clock', 'The timekeeper', 'clock-tower', 220, 'miser', [hit(12), hit(7, 2), { k: 'heal', n: 20 }], 'You are on the clock.'),
  F(2, 'boss', 'judge', 'The hanging judge', 'gavel', 400, 'fivecards', [hit(15), { k: 'seal', n: 2 }, hit(8, 2), hit(26), { k: 'guard', n: 20 }], 'The court will see five cards. No fewer.'),
  F(2, 'boss', 'madam', 'Madam Vesper', 'ample-dress', 385, 'redless', [hit(14), { k: 'steal', n: 15 }, hit(6, 3), { k: 'rage', n: 3 }], 'She has no use for hearts.'),
  F(3, 'foe', 'golem', 'Safe golem', 'strongbox', 205, 'plated', [hit(17), { k: 'guard', n: 18 }, hit(20)], 'It is full of other people’s winnings.'),
  F(3, 'foe', 'wraith', 'Gallows wraith', 'spectre', 185, 'grudge', [hit(16), { k: 'seal', n: 3 }, hit(8, 3)], 'You have played this hand before.'),
  F(3, 'foe', 'swarm', 'Moth choir', 'butterfly', 180, 'rising', [hit(5, 4), hit(6, 3), { k: 'heal', n: 15 }], 'They eat the felt first.'),
  F(3, 'foe', 'surgeon', 'The bone surgeon', 'plague-doctor-profile', 195, 'mend', [hit(18), { k: 'ash', n: 3 }, hit(10, 2)], 'He takes a finger per bluff.'),
  F(3, 'elite', 'knight', 'Knight of the pit', 'black-knight-helm', 345, 'plated', [hit(18), { k: 'rage', n: 4 }, hit(11, 2), { k: 'guard', n: 24 }], 'Sworn to protect the pot.'),
  F(3, 'elite', 'hydra', 'The five-card hydra', 'hydra', 330, 'pairproof', [hit(6, 5), hit(24), { k: 'heal', n: 25 }], 'Each head holds a hand.'),
  F(3, 'boss', 'devil', 'The house', 'devil-mask', 620, 'grudge', [hit(20), { k: 'seal', n: 3 }, hit(9, 3), { k: 'ash', n: 3 }, hit(34), { k: 'rage', n: 3 }], 'The house always wins. Prove it wrong.'),
  F(3, 'boss', 'death', 'The last player', 'grim-reaper', 590, 'shorthand', [hit(22), hit(12, 2), { k: 'wait' }, hit(42), { k: 'heal', n: 30 }], 'He has never needed to bluff.'),
];
export const FOE = Object.fromEntries(FOES.map((f) => [f.id, f])) as Record<string, Foe>;

export interface Hero { id: string; name: string; icon: string; hp: number; gold: number; note: string; perk: string; unlock: string }
export const HEROES: Hero[] = [
  { id: 'drifter', name: 'The Drifter', icon: 'cowboy-holster', hp: 70, gold: 30, note: 'A plain deck and a steady hand.', perk: 'Starts with a Red tonic and a Rusty spur.', unlock: '' },
  { id: 'widow', name: 'The Widow', icon: 'rose', hp: 58, gold: 30, note: 'Hearts are her business.', perk: 'Fifteen hearts and spades, few clubs. Healing past full health becomes guard.', unlock: 'Beat the first boss.' },
  { id: 'duelist', name: 'The Duelist', icon: 'revolver', hp: 52, gold: 20, note: 'Thin deck, sharp edges.', perk: 'No 2, 3 or 4 in the deck. One more discard each turn.', unlock: 'Beat the second boss.' },
  { id: 'digger', name: 'The Gravedigger', icon: 'spade', hp: 64, gold: 20, note: 'Nothing stays buried.', perk: 'Every hand also makes the enemy bleed 2. Starts with a Coffin nail.', unlock: 'Win a run.' },
];
export const HERO = Object.fromEntries(HEROES.map((h) => [h.id, h])) as Record<string, Hero>;

export interface Choice { t: string; note: string; do: string }
export interface Event { id: string; name: string; icon: string; text: string; choices: Choice[] }
export const EVENTS: Event[] = [
  { id: 'well', name: 'The wishing well', icon: 'well', text: 'Something down there is counting along with you.', choices: [{ t: 'Throw in 20 gold', note: 'Gain a charm.', do: 'pay20charm' }, { t: 'Drink', note: 'Heal 20. Two Ash cards join your deck.', do: 'drink' }, { t: 'Walk on', note: '', do: 'leave' }] },
  { id: 'mirror', name: 'A second you', icon: 'mirror-mirror', text: 'Your reflection slides a card across the glass.', choices: [{ t: 'Take it', note: 'Copy a random marked card, or gain an Echo card.', do: 'mirror' }, { t: 'Break the glass', note: 'Lose 8 health. Train two random hands.', do: 'break' }] },
  { id: 'grave', name: 'An open grave', icon: 'tombstone', text: 'The headstone has your name on it. The date is smudged.', choices: [{ t: 'Dig', note: 'Lose 10 health. Gain a charm.', do: 'dig' }, { t: 'Bury a card', note: 'Remove a card from your deck.', do: 'remove' }, { t: 'Leave flowers', note: 'Heal 10.', do: 'heal10' }] },
  { id: 'fiddler', name: 'The fiddler', icon: 'violin', text: 'He plays one tune for the living and one for the rest.', choices: [{ t: 'The quick one', note: 'Train your most played hand.', do: 'trainbest' }, { t: 'The slow one', note: 'Raise your health limit by 6.', do: 'maxhp' }] },
  { id: 'bet', name: 'A friendly bet', icon: 'rolling-dices', text: '“Coin toss. Everything you have, or everything I have.”', choices: [{ t: 'Bet 25 gold', note: 'Even odds: lose it, or win 60.', do: 'bet' }, { t: 'Decline', note: 'He looks disappointed. Gain 8 gold.', do: 'gold8' }] },
  { id: 'smith', name: 'The card smith', icon: 'anvil', text: 'Sparks fly off a queen of clubs.', choices: [{ t: 'Pay 15 gold', note: 'Mark a card of your choice at random.', do: 'smith' }, { t: 'Work the bellows', note: 'Lose 6 health. Gain 25 gold.', do: 'bellows' }, { t: 'Leave', note: '', do: 'leave' }] },
  { id: 'doctor', name: 'Doctor Fallow', icon: 'bandaged', text: 'His cures are real. So are his prices.', choices: [{ t: 'Take the samples', note: 'Gain two random tonics.', do: 'tonics' }, { t: 'Surgery', note: 'Lose 12 health limit. Gain a rare charm.', do: 'surgery' }] },
];
export const EVENT = Object.fromEntries(EVENTS.map((e) => [e.id, e])) as Record<string, Event>;

export type NodeKind = 'foe' | 'elite' | 'shop' | 'rest' | 'event' | 'chest' | 'boss';
export const NODES: Record<NodeKind, { name: string; icon: string }> = {
  foe: { name: 'Fight', icon: 'crossed-swords' }, elite: { name: 'Hard fight', icon: 'horned-skull' }, shop: { name: 'Shop', icon: 'swap-bag' }, rest: { name: 'Campfire', icon: 'campfire' },
  event: { name: 'Stranger', icon: 'uncertainty' }, chest: { name: 'Chest', icon: 'locked-chest' }, boss: { name: 'Boss', icon: 'devil-mask' },
};
export const ACTS = ['The cellar bar', 'The velvet floor', 'The pit'];
export const STAKES = ['No twist.', 'Enemies have 12% more health.', 'Enemies hit 1 harder.', 'You start 12 health down.', 'Bosses have 20% more health.', 'Campfires heal less.', 'Hard fights hit 3 harder.', 'You start with two Ash cards.'];
