import { PART_KEYS, PARTS, type PartKey } from './data';

export type Idea = Record<PartKey, string>;
export type Locks = Record<PartKey, boolean>;

export const NO_LOCKS: Locks = {
  genre: false,
  mechanic: false,
  setting: false,
  twist: false,
  constraint: false,
};

/** Picks a random entry from a list. `rand` is injectable for tests. */
export function pick<T>(items: readonly T[], rand: () => number = Math.random): T {
  return items[Math.floor(rand() * items.length) % items.length];
}

/**
 * Builds a full idea. Locked parts keep their value from `previous`;
 * every other part is rolled fresh.
 */
export function rollIdea(
  previous: Idea | null,
  locks: Locks,
  rand: () => number = Math.random,
): Idea {
  const idea = {} as Idea;
  for (const key of PART_KEYS) {
    idea[key] = previous && locks[key] ? previous[key] : pick(PARTS[key].options, rand);
  }
  return idea;
}

/** Rerolls one part, leaving the others untouched. */
export function rerollPart(
  idea: Idea,
  key: PartKey,
  rand: () => number = Math.random,
): Idea {
  const options = PARTS[key].options;
  const alternatives = options.filter((o) => o !== idea[key]);
  return { ...idea, [key]: pick(alternatives.length ? alternatives : options, rand) };
}

/** Plain-text version of an idea, handy for copying. */
export function formatIdea(idea: Idea): string {
  return PART_KEYS.map((key) => `${PARTS[key].label}: ${idea[key]}`).join('\n');
}
