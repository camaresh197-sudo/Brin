export type Path = 'creation' | 'dominion' | 'destruction';
export type Stance = 'free' | 'nurture' | 'dominion' | 'doom';
export type Biome =
  | 'temperate' | 'jungle' | 'ocean' | 'tundra' | 'ice' | 'desert'
  | 'lava' | 'toxic' | 'irradiated' | 'barren' | 'gas';
export type StarType =
  | 'yellow' | 'orange' | 'red' | 'blue' | 'giant' | 'white' | 'pulsar' | 'binary' | 'blackhole';
export type GalaxyShape = 'spiral' | 'barred' | 'elliptical' | 'ring' | 'irregular';
export type Focus = 'balanced' | 'growth' | 'industry' | 'science' | 'faith' | 'war';
export type Body =
  | 'quad' | 'serpent' | 'insect' | 'bird' | 'fish' | 'jelly' | 'crystal' | 'fungus' | 'floater' | 'sentient';

export interface Ideal { temp: number; water: number; air: number; tox: number; rad: number }
export interface Env {
  /** Permanent divine offset to temperature, °C. */ tmod: number;
  /** Temporary temperature shock that fades. */ shock: number;
  water: number; air: number; tox: number; rad: number; fert: number;
}
export interface Creature {
  id: string; name: string; kind: 'flora' | 'fauna' | 'sentient';
  body: Body | string; biome: Biome; seed: number; size: number; diet?: string; note: string;
}
export interface Species extends Creature {
  ideal: Ideal; aggression: number; ingenuity: number; piety: number; sociability: number;
}
export interface Life { stage: number; evo: number; biomass: number; ideal: Ideal; flora: Creature[]; fauna: Creature[] }
export interface Civ {
  empire: number; species: Species; pop: number; peak: number; age: number; sci: number;
  faith: number; happy: number; mil: number; pollution: number; focus: Focus; born: number;
}
export interface Settlement { lat: number; lon: number; size: number }
export interface Scar { lat: number; lon: number; r: number; kind: 'crater' | 'burn' | 'lava' | 'raise' | 'sink'; heat: number }
export interface Planet {
  id: number; sys: number; name: string; seed: number; gas: boolean; size: number; orbit: number; phase: number;
  env: Env; life: Life | null; civ: Civ | null; stance: Stance; grid: number[];
  towns: Settlement[]; scars: Scar[]; moons: number; rings: boolean;
  fx: Record<string, number>; dead: boolean; ruins: string | null; pastBiome: Biome;
}
export interface System { id: number; gal: number; name: string; star: StarType; x: number; y: number; planets: number[]; belts: number[] }
export interface Galaxy { id: number; name: string; shape: GalaxyShape; radius: number; seed: number; hue: number; x: number; y: number; systems: number[] }
export interface Empire { id: number; name: string; color: string; home: number }
export type RelState = 'peace' | 'trade' | 'ally' | 'war';
export interface Relation { v: number; st: RelState; t: number }
export interface Omen {
  id: number; kind: string; planet: number; sys: number; gal: number; left: number; total: number; cost: number; amped: boolean;
}
export interface LogLine { year: number; text: string; tone: 'good' | 'bad' | 'dominion' | 'plain'; planet?: number }
export interface Settings { sound: boolean; haptics: boolean; quality: 'high' | 'low' }
export interface State {
  v: number; rng: number; nextId: number; tick: number; year: number; chaos: number; godName: string;
  essence: number; shards: number; earned: number; income: number;
  xp: Record<Path, number>; perks: Record<string, number>; boosts: Record<string, number>;
  galaxies: Galaxy[]; systems: Record<number, System>; planets: Record<number, Planet>;
  empires: Record<number, Empire>; rel: Record<string, Relation>;
  omens: Omen[]; log: LogLine[]; codex: Creature[]; quests: Record<Path, number>;
  stats: Record<string, number>; milestones: Record<string, 1>; home: number; settings: Settings; savedAt: number;
}
export type SimEvent =
  | { t: 'fx'; kind: string; planet?: number; sys?: number; lat?: number; lon?: number }
  | { t: 'toast'; text: string; tone: LogLine['tone']; planet?: number }
  | { t: 'gain'; essence?: number; shards?: number }
  | { t: 'omen'; omen: Omen }
  | { t: 'structure' }
  | { t: 'quest'; text: string };
