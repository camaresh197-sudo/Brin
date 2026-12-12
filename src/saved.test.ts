import { describe, expect, it } from 'vitest';
import { PART_KEYS } from './data';
import { NO_LOCKS, rollIdea, type Idea } from './generator';
import { addSaved, parseSaved, removeSaved, sameIdea, STORAGE_KEY, type SavedIdea } from './saved';

const seq = (values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

const idea = (v: number): Idea => rollIdea(null, NO_LOCKS, seq([v]));

let n = 0;
const makeId = () => `id-${n++}`;

describe('sameIdea', () => {
  it('matches only when every part is equal', () => {
    const a = idea(0.1);
    expect(sameIdea(a, { ...a })).toBe(true);
    expect(sameIdea(a, { ...a, twist: a.twist === 'x' ? 'y' : 'x' })).toBe(false);
  });
});

describe('addSaved', () => {
  it('puts the newest idea first and copies it', () => {
    const first = addSaved([], idea(0), 1, makeId);
    const second = addSaved(first, idea(0.99), 2, makeId);
    expect(second.map((s) => s.savedAt)).toEqual([2, 1]);
    expect(sameIdea(second[0].idea, idea(0.99))).toBe(true);
  });

  it('ignores a duplicate of an idea already saved', () => {
    const list = addSaved([], idea(0.3), 1, makeId);
    const again = addSaved(list, { ...idea(0.3) }, 2, makeId);
    expect(again).toHaveLength(1);
    expect(again[0].savedAt).toBe(1);
  });

  it('keeps the stored idea independent of the caller object', () => {
    const source = idea(0.5);
    const [saved] = addSaved([], source, 1, makeId);
    source.genre = 'changed';
    expect(saved.idea.genre).not.toBe('changed');
  });

  it('does not mutate the previous list', () => {
    const list: SavedIdea[] = [];
    addSaved(list, idea(0.2), 1, makeId);
    expect(list).toHaveLength(0);
  });
});

describe('removeSaved', () => {
  it('removes only the matching entry', () => {
    const a = addSaved([], idea(0), 1, makeId);
    const b = addSaved(a, idea(0.99), 2, makeId);
    const left = removeSaved(b, b[0].id);
    expect(left).toEqual([b[1]]);
  });
});

describe('parseSaved', () => {
  const valid: SavedIdea = { id: 'a', savedAt: 5, idea: idea(0) };

  it('round-trips a valid board', () => {
    expect(parseSaved(JSON.stringify([valid]))).toEqual([valid]);
  });

  it('returns an empty list for missing, broken or non-array data', () => {
    expect(parseSaved(null)).toEqual([]);
    expect(parseSaved('not json')).toEqual([]);
    expect(parseSaved('{"a":1}')).toEqual([]);
  });

  it('drops entries that are missing fields', () => {
    const broken = { id: 'b', savedAt: 1, idea: { genre: 'Puzzle' } };
    expect(parseSaved(JSON.stringify([broken, valid]))).toEqual([valid]);
  });

  it('keeps all five parts of a stored idea', () => {
    const [entry] = parseSaved(JSON.stringify([valid]));
    expect(Object.keys(entry.idea).sort()).toEqual([...PART_KEYS].sort());
  });
});

describe('storage key', () => {
  it('is namespaced to this app', () => {
    expect(STORAGE_KEY).toBe('brin.savedIdeas');
  });
});
