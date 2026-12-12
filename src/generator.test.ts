import { describe, expect, it } from 'vitest';
import { PART_KEYS, PARTS } from './data';
import { NO_LOCKS, formatIdea, pick, rerollPart, rollIdea, type Idea } from './generator';

const seq = (values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe('rollIdea', () => {
  it('fills every part with a valid option', () => {
    const idea = rollIdea(null, NO_LOCKS);
    for (const key of PART_KEYS) {
      expect(PARTS[key].options).toContain(idea[key]);
    }
  });

  it('keeps locked parts from the previous idea', () => {
    const previous = rollIdea(null, NO_LOCKS, seq([0.1]));
    const next = rollIdea(previous, { ...NO_LOCKS, genre: true, twist: true }, seq([0.99]));
    expect(next.genre).toBe(previous.genre);
    expect(next.twist).toBe(previous.twist);
    expect(next.setting).not.toBe(previous.setting);
  });
});

describe('rerollPart', () => {
  it('changes only the requested part and avoids the current value', () => {
    const idea: Idea = rollIdea(null, NO_LOCKS, seq([0]));
    const rerolled = rerollPart(idea, 'mechanic', seq([0]));
    expect(rerolled.mechanic).not.toBe(idea.mechanic);
    expect(rerolled.genre).toBe(idea.genre);
    expect(rerolled.setting).toBe(idea.setting);
  });
});

describe('pick', () => {
  it('returns the item at the random index', () => {
    expect(pick(['a', 'b', 'c'], () => 0.5)).toBe('b');
  });
});

describe('formatIdea', () => {
  it('lists each part with its label', () => {
    const idea = rollIdea(null, NO_LOCKS, seq([0]));
    const lines = formatIdea(idea).split('\n');
    expect(lines).toHaveLength(PART_KEYS.length);
    expect(lines[0]).toMatch(/^Genre: /);
  });
});
