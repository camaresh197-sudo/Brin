import type { Biome, Focus, Path, StarType, Stance } from './types';

export const STARS: Record<StarType, { name: string; lum: number; rad: number; color: string; size: number; note: string }> = {
  yellow: { name: 'Yellow dwarf', lum: 1, rad: 0, color: '#ffd98a', size: 1, note: 'Steady and kind. The easiest light to live under.' },
  orange: { name: 'Orange dwarf', lum: 0.6, rad: 0, color: '#ffab5e', size: 0.85, note: 'Long-lived and calm. Life evolves 15% faster.' },
  red: { name: 'Red dwarf', lum: 0.22, rad: 6, color: '#ff6a48', size: 0.6, note: 'Dim and moody. Only close orbits stay warm.' },
  blue: { name: 'Blue giant', lum: 6, rad: 16, color: '#9cc4ff', size: 1.6, note: 'Fierce heat and radiation. Doubles stellar disasters.' },
  giant: { name: 'Red giant', lum: 4, rad: 4, color: '#ff7a4a', size: 2.1, note: 'A swollen old sun, cooking its inner worlds.' },
  white: { name: 'White dwarf', lum: 0.14, rad: 8, color: '#eaf2ff', size: 0.45, note: 'A dying ember. Nearly everything around it freezes.' },
  pulsar: { name: 'Pulsar', lum: 0.3, rad: 45, color: '#a9fff2', size: 0.4, note: 'Sweeps its worlds with radiation. Strange life only.' },
  binary: { name: 'Binary pair', lum: 1.7, rad: 5, color: '#ffe3b0', size: 0.95, note: 'Two suns, warm skies, unstable seasons.' },
  blackhole: { name: 'Black hole', lum: 0.03, rad: 30, color: '#ff9a50', size: 0.9, note: 'Slowly swallows its innermost world.' },
};

/** Life potential per biome plus presentation colours. */
export const BIOMES: Record<Biome, { name: string; life: number; color: string; land: string; note: string }> = {
  temperate: { name: 'Temperate', life: 1, color: '#6fb06a', land: '#6d9a4e', note: 'Mild and generous. Balanced creatures and quick minds.' },
  jungle: { name: 'Jungle', life: 0.95, color: '#2f9a5a', land: '#2f7d45', note: 'Hot, wet and crowded. Predators and giants.' },
  ocean: { name: 'Ocean', life: 0.85, color: '#2f7fb8', land: '#c2b280', note: 'Almost no land. Swimmers, singers and deep minds.' },
  tundra: { name: 'Tundra', life: 0.65, color: '#9db7a5', land: '#8d9b80', note: 'Cold steppe. Furred herds and hardy tribes.' },
  ice: { name: 'Frozen', life: 0.4, color: '#cfe6f2', land: '#dfeaf0', note: 'Locked in ice. Life hides, slow and patient.' },
  desert: { name: 'Desert', life: 0.55, color: '#d9a45b', land: '#d2a060', note: 'Dry and bright. Armoured, burrowing, frugal.' },
  lava: { name: 'Molten', life: 0.3, color: '#e2542a', land: '#3a2622', note: 'Seas of fire. Only crystal and stone can live here.' },
  toxic: { name: 'Toxic', life: 0.42, color: '#a9b23a', land: '#7d8038', note: 'Acid skies. Fungi and many-legged things.' },
  irradiated: { name: 'Irradiated', life: 0.38, color: '#49d6b0', land: '#4d6b66', note: 'Glowing wastes. Mutants thrive, briefly.' },
  barren: { name: 'Barren', life: 0.03, color: '#8f8579', land: '#8f8579', note: 'No sky to speak of. Give it air before life.' },
  gas: { name: 'Gas giant', life: 0.3, color: '#d8a878', land: '#d8a878', note: 'No ground, only weather. Living balloons drift in it.' },
};

export const STAGES = ['Sterile', 'Microbial', 'Flora', 'Fauna', 'Sentient'];
export const EVO_STAGE = [0, 0, 20, 50, 100];
export const AGES = ['Tribal', 'Ancient', 'Medieval', 'Industrial', 'Atomic', 'Space', 'Stellar', 'Ascendant'];
export const AGE_COST = [60, 110, 180, 260, 360, 480, 640];
export const HOME_CAP = [0.5, 2.5, 9, 45, 130, 260, 520, 900];

export const STANCES: Record<Stance, { name: string; icon: string; note: string }> = {
  free: { name: 'Free will', icon: 'all-seeing-eye', note: 'Watch and wait. The world runs itself; small steady essence.' },
  nurture: { name: 'Nurture', icon: 'sprout', note: 'Life and joy pay 50% more. Evolution runs faster. Deaths pay nothing.' },
  dominion: { name: 'Dominion', icon: 'imperial-crown', note: 'You place every building and set the focus. Pays heavy tribute, but breeds resentment.' },
  doom: { name: 'Doom', icon: 'skull-crack', note: 'Suffering and death feed you double. Nothing here will love you.' },
};

export const FOCUS: Record<Focus, { name: string; icon: string }> = {
  balanced: { name: 'Balanced', icon: 'scales' }, growth: { name: 'Growth', icon: 'wheat' },
  industry: { name: 'Industry', icon: 'factory' }, science: { name: 'Science', icon: 'microscope' },
  faith: { name: 'Faith', icon: 'prayer' }, war: { name: 'War', icon: 'crossed-swords' },
};

export interface Building { id: string; name: string; icon: string; cost: number; age: number; note: string }
/** Index in this list is the grid code; 0 means empty. */
export const BUILDINGS: Building[] = [
  { id: 'none', name: 'Clear', icon: 'hammer-drop', cost: 0, age: 0, note: 'Remove a building.' },
  { id: 'home', name: 'Homes', icon: 'huts-village', cost: 6, age: 0, note: 'Room for people. Keep away from factories.' },
  { id: 'farm', name: 'Farm', icon: 'wheat', cost: 6, age: 0, note: 'Feeds about four homes. Better beside water.' },
  { id: 'temple', name: 'Temple', icon: 'greek-temple', cost: 14, age: 0, note: 'Raises faith. Stronger beside homes.' },
  { id: 'barracks', name: 'Barracks', icon: 'crossed-swords', cost: 14, age: 0, note: 'Raises military strength.' },
  { id: 'lab', name: 'Academy', icon: 'microscope', cost: 16, age: 1, note: 'Speeds the march through the ages.' },
  { id: 'park', name: 'Garden', icon: 'fruit-tree', cost: 10, age: 1, note: 'Joy for neighbouring homes. Cleans the air.' },
  { id: 'factory', name: 'Works', icon: 'factory', cost: 16, age: 2, note: 'Tribute and faster building, at the price of smog.' },
  { id: 'power', name: 'Power', icon: 'power-generator', cost: 18, age: 3, note: 'From the Industrial age, cities stall without it.' },
  { id: 'shield', name: 'Ward', icon: 'energy-shield', cost: 40, age: 3, note: 'Each ward blunts disasters by 15%.' },
  { id: 'port', name: 'Spaceport', icon: 'rocket', cost: 45, age: 5, note: 'Colonies launch sooner. Trade pays more.' },
  { id: 'wonder', name: 'Wonder', icon: 'obelisk', cost: 120, age: 2, note: 'Joy, faith and learning together. One per world.' },
];
export const B = Object.fromEntries(BUILDINGS.map((b, i) => [b.id, i])) as Record<string, number>;
export const GRID = 10;

export type Target = 'planet' | 'point' | 'system' | 'galaxy' | 'civ';
export interface Power { id: string; name: string; icon: string; path: Path; lvl: number; cost: number; target: Target; note: string; needs?: 'life' | 'civ' | 'nolife' }
const P = (path: Path, lvl: number, id: string, name: string, icon: string, cost: number, target: Target, note: string, needs?: Power['needs']): Power =>
  ({ id, name, icon, path, lvl, cost, target, note, needs });

export const POWERS: Power[] = [
  P('creation', 0, 'seed', 'Seed life', 'plant-seed', 15, 'point', 'Drop the first microbes. They adapt to whatever world you made.', 'nolife'),
  P('creation', 0, 'warm', 'Warm', 'sunbeams', 8, 'planet', 'Raise the climate by 8°C.'),
  P('creation', 0, 'chill', 'Chill', 'snowflake-2', 8, 'planet', 'Lower the climate by 8°C.'),
  P('creation', 0, 'rain', 'Rain', 'raining', 8, 'planet', 'Fill the seas. Water +8.'),
  P('creation', 0, 'dry', 'Dry', 'desert', 8, 'planet', 'Drain the seas. Water −8.'),
  P('creation', 0, 'air', 'Breathe', 'wind-slap', 10, 'planet', 'Thicken the air by 10. Also warms.'),
  P('creation', 0, 'thin', 'Thin sky', 'whirlwind', 8, 'planet', 'Strip the air by 10. Also cools.'),
  P('creation', 0, 'raise', 'Raise land', 'mountains', 6, 'point', 'Lift a continent where you touch.'),
  P('creation', 0, 'enrich', 'Enrich', 'plant-roots', 12, 'planet', 'Fertile soil: bigger harvests, denser life.'),
  P('creation', 1, 'cleanse', 'Cleanse', 'water-splash', 16, 'planet', 'Wash away toxins, radiation and smog.'),
  P('creation', 1, 'evolve', 'Evolve', 'dna1', 40, 'planet', 'Leap ahead along the tree of life.', 'life'),
  P('creation', 1, 'bless', 'Bless', 'angel-wings', 30, 'planet', 'Joy and rapid growth for 80 ticks.', 'life'),
  P('creation', 2, 'miracle', 'Miracle', 'healing', 60, 'planet', 'End plague, fire, winter and unrest at once.', 'life'),
  P('creation', 2, 'moon', 'Hang moon', 'moon-orbit', 80, 'planet', 'A new moon. Each one steadies the world against quakes.'),
  P('creation', 2, 'uplift', 'Uplift', 'gift-of-knowledge', 140, 'planet', 'Wake animals to thought, or push a civilisation one age ahead.', 'life'),
  P('creation', 3, 'forge', 'Forge world', 'planet-core', 220, 'system', 'Make a new planet in this system.'),
  P('creation', 4, 'ignite', 'Remake star', 'sun-radiations', 450, 'system', 'Swap this sun for another kind.'),
  P('creation', 5, 'bigbang', 'New galaxy', 'galaxy', 1800, 'galaxy', 'Light a whole new galaxy in the dark.'),

  P('dominion', 0, 'prophet', 'Prophet', 'pope-crown', 20, 'planet', 'A voice speaks for you. Faith +25.', 'civ'),
  P('dominion', 1, 'inspire', 'Inspire', 'brainstorm', 40, 'planet', 'A burst of invention.', 'civ'),
  P('dominion', 1, 'ally', 'Forge pact', 'shaking-hands', 45, 'civ', 'Bind this empire to another as allies.', 'civ'),
  P('dominion', 1, 'incite', 'Incite war', 'crossed-swords', 40, 'civ', 'Turn this empire on another, or on itself.', 'civ'),
  P('dominion', 2, 'obey', 'Obey', 'puppet', 80, 'planet', 'Total obedience: faith holds at 100 and nobody rebels for 100 ticks.', 'civ'),
  P('dominion', 2, 'reshape', 'Reshape kind', 'dna2', 70, 'planet', 'Rewrite the people themselves: body, temper and gifts. They also suit the current climate.', 'civ'),
  P('dominion', 3, 'exodus', 'Exodus', 'spaceship', 120, 'planet', 'Carry settlers to the best empty world in the galaxy.', 'civ'),
  P('dominion', 3, 'avatar', 'Avatar', 'throne-king', 200, 'planet', 'Walk among them for 120 ticks. Faith, strength and learning soar.', 'civ'),
  P('dominion', 3, 'orbitin', 'Pull orbit', 'orbital', 180, 'planet', 'Drag the planet closer to its sun.'),
  P('dominion', 3, 'orbitout', 'Push orbit', 'orbit', 180, 'planet', 'Send the planet outward into the cold.'),
  P('dominion', 4, 'unify', 'Unify', 'imperial-crown', 420, 'galaxy', 'Every empire in this galaxy swears alliance.'),

  P('destruction', 0, 'bolt', 'Smite', 'lightning-storm', 5, 'point', 'One bolt, one point made.'),
  P('destruction', 0, 'meteor', 'Meteor', 'burning-meteor', 15, 'point', 'Craters whatever you touch.'),
  P('destruction', 0, 'quake', 'Quake', 'earth-crack', 16, 'point', 'Topples buildings around the epicentre.'),
  P('destruction', 1, 'flood', 'Flood', 'big-wave', 26, 'planet', 'The seas rise and do not ask.'),
  P('destruction', 1, 'volcano', 'Volcano', 'volcano', 30, 'point', 'Fire now, ash winter after. Leaves rich soil.'),
  P('destruction', 1, 'plague', 'Plague', 'virus', 36, 'planet', 'Spreads for 60 ticks, worst in crowded cities.', 'life'),
  P('destruction', 2, 'madness', 'Madness', 'brain-leak', 50, 'planet', 'Joy collapses and civil war breaks out.', 'civ'),
  P('destruction', 2, 'iceage', 'Ice age', 'frostfire', 70, 'planet', 'A 45°C plunge that thaws slowly.'),
  P('destruction', 2, 'kaiju', 'Titan', 'dinosaur-rex', 85, 'planet', 'Wake a colossal beast to walk through cities for 40 ticks.', 'life'),
  P('destruction', 2, 'flare', 'Solar flare', 'sun-spear', 95, 'system', 'Scour every world around this star.'),
  P('destruction', 3, 'asteroid', 'Extinction', 'meteor-impact', 160, 'point', 'A mountain from the sky. Few survive.'),
  P('destruction', 4, 'devourer', 'Devourer', 'tentacles-skull', 330, 'planet', 'Something ancient drinks the seas and the living.'),
  P('destruction', 4, 'shatter', 'Shatter', 'exploding-planet', 420, 'planet', 'Break the planet. It becomes a ring of rubble.'),
  P('destruction', 5, 'supernova', 'Supernova', 'bright-explosion', 1100, 'system', 'Detonate the star and everything near it.'),
  P('destruction', 5, 'collapse', 'Black hole', 'vortex', 1500, 'system', 'Collapse the star. It will eat its planets one by one.'),
];
export const POWER = Object.fromEntries(POWERS.map((p) => [p.id, p])) as Record<string, Power>;
export const PATH_XP = [0, 25, 120, 320, 750, 1600];
export const PATHS: Record<Path, { name: string; icon: string; color: string; ranks: string[] }> = {
  creation: { name: 'Creation', icon: 'sprout', color: '#7cc79a', ranks: ['Gardener', 'Life-giver', 'Worldmaker', 'Star-kindler', 'Architect', 'Supreme Creator'] },
  dominion: { name: 'Dominion', icon: 'imperial-crown', color: '#e0b355', ranks: ['Whisper', 'Voice', 'Lawgiver', 'Overlord', 'Sovereign', 'Will of All Things'] },
  destruction: { name: 'Destruction', icon: 'skull-crack', color: '#ee6a4a', ranks: ['Bad Omen', 'Scourge', 'Calamity', 'World-ender', 'Star-eater', 'God of Destruction'] },
};

export interface Perk { id: string; path: Path; name: string; icon: string; max: number; note: string }
export const PERKS: Perk[] = [
  { id: 'fertile', path: 'creation', name: 'Fertile touch', icon: 'tree-growth', max: 4, note: 'Life evolves 25% faster per level.' },
  { id: 'verdant', path: 'creation', name: 'Living wealth', icon: 'fruit-tree', max: 4, note: 'Living worlds pay 20% more essence.' },
  { id: 'gentle', path: 'creation', name: 'Gentle hand', icon: 'glowing-hands', max: 3, note: 'Creation powers cost 10% less.' },
  { id: 'hardy', path: 'creation', name: 'Hardy stock', icon: 'turtle-shell', max: 3, note: 'Life adapts to climate change 35% faster.' },
  { id: 'tithe', path: 'dominion', name: 'Tithe', icon: 'coins', max: 4, note: 'Faith and tribute pay 20% more.' },
  { id: 'ironwill', path: 'dominion', name: 'Iron will', icon: 'gauntlet', max: 3, note: 'Dominion powers cost 10% less.' },
  { id: 'mason', path: 'dominion', name: 'Master mason', icon: 'anvil', max: 3, note: 'Buildings cost 20% less.' },
  { id: 'foresight', path: 'dominion', name: 'Foresight', icon: 'third-eye', max: 3, note: 'Omens arrive earlier and cost 15% less to avert.' },
  { id: 'cruel', path: 'destruction', name: 'Cruel harvest', icon: 'reaper-scythe', max: 4, note: 'Deaths pay 25% more essence.' },
  { id: 'cataclysm', path: 'destruction', name: 'Cataclysm', icon: 'spiky-explosion', max: 4, note: 'Your disasters hit 20% harder.' },
  { id: 'swift', path: 'destruction', name: 'Swift wrath', icon: 'lightning-trio', max: 3, note: 'Destruction powers cost 10% less.' },
  { id: 'harbinger', path: 'destruction', name: 'Harbinger', icon: 'burning-skull', max: 3, note: 'Amplified omens pay 40% more.' },
];

export interface Boost { id: string; name: string; icon: string; ticks: number; base: number; note: string }
export const BOOSTS: Boost[] = [
  { id: 'surge', name: 'Essence surge', icon: 'crystal-shine', ticks: 120, base: 60, note: 'All income doubled.' },
  { id: 'catalyst', name: 'Catalyst', icon: 'dna1', ticks: 120, base: 50, note: 'Evolution and invention run three times faster.' },
  { id: 'wrath', name: 'Wrath', icon: 'fire-dash', ticks: 100, base: 50, note: 'Your disasters do double damage and pay double.' },
  { id: 'favour', name: 'Divine favour', icon: 'spiked-halo', ticks: 80, base: 90, note: 'Every power costs half.' },
  { id: 'aegis', name: 'Aegis', icon: 'energy-shield', ticks: 200, base: 45, note: 'No random disasters anywhere.' },
];

export type Scale = 'Local' | 'Planetary' | 'Stellar' | 'Galactic' | 'Universal';
export interface Disaster { id: string; name: string; icon: string; scale: Scale; w: number; min: number; needs?: 'life' | 'civ'; note: string }
export const DISASTERS: Disaster[] = [
  { id: 'wildfire', name: 'Wildfires', icon: 'wildfires', scale: 'Local', w: 10, min: 0, needs: 'life', note: 'Dry forests are ready to burn.' },
  { id: 'quake', name: 'Great quake', icon: 'earth-crack', scale: 'Local', w: 10, min: 0, needs: 'life', note: 'The crust is groaning.' },
  { id: 'storm', name: 'Superstorm', icon: 'whirlwind', scale: 'Local', w: 10, min: 0, needs: 'life', note: 'A storm the size of a continent.' },
  { id: 'meteor', name: 'Meteor strike', icon: 'burning-meteor', scale: 'Local', w: 8, min: 0, needs: 'life', note: 'A rock is on its way.' },
  { id: 'plague', name: 'Pandemic', icon: 'virus', scale: 'Planetary', w: 6, min: 150, needs: 'civ', note: 'The first villages have gone quiet.' },
  { id: 'volcano', name: 'Supervolcano', icon: 'volcano', scale: 'Planetary', w: 5, min: 150, needs: 'life', note: 'Ash enough to hide the sun.' },
  { id: 'iceage', name: 'Ice age', icon: 'frostfire', scale: 'Planetary', w: 4, min: 200, needs: 'life', note: 'The glaciers are moving.' },
  { id: 'machine', name: 'Machine revolt', icon: 'robot-golem', scale: 'Planetary', w: 5, min: 300, needs: 'civ', note: 'Their inventions have opinions.' },
  { id: 'kaiju', name: 'Titan wakes', icon: 'dinosaur-rex', scale: 'Planetary', w: 4, min: 250, needs: 'life', note: 'Something under the mountains is stretching.' },
  { id: 'asteroid', name: 'Extinction asteroid', icon: 'meteor-impact', scale: 'Planetary', w: 2, min: 500, needs: 'life', note: 'Ten kilometres wide and on target.' },
  { id: 'flare', name: 'Solar flare', icon: 'sun-spear', scale: 'Stellar', w: 4, min: 300, note: 'The sun is about to lash out at every world it holds.' },
  { id: 'redgiant', name: 'Dying sun', icon: 'striped-sun', scale: 'Stellar', w: 1.5, min: 900, note: 'The star is swelling into a red giant.' },
  { id: 'gamma', name: 'Gamma-ray burst', icon: 'laser-blast', scale: 'Galactic', w: 1.6, min: 900, note: 'A beam across the galaxy, sterilising as it goes.' },
  { id: 'swarm', name: 'Void swarm', icon: 'alien-bug', scale: 'Galactic', w: 1.6, min: 1200, note: 'Hungry things are crossing between the stars.' },
  { id: 'entropy', name: 'Entropy wave', icon: 'vortex', scale: 'Universal', w: 0.7, min: 2000, note: 'Reality itself is fraying. Every world will feel it.' },
];
export const DISASTER = Object.fromEntries(DISASTERS.map((d) => [d.id, d])) as Record<string, Disaster>;
