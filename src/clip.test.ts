import { describe, expect, it } from 'vitest';
import { NO_LOCKS, rollIdea, type Idea } from './generator';
import { hash, planClip } from './clip';

const sample: Idea = {
  genre: 'Roguelike',
  mechanic: 'Rolling dice to plan moves',
  setting: 'An abandoned theme park',
  twist: 'Death swaps you into another character',
  constraint: 'Mouse only',
};

describe('hash', () => {
  it('is stable and differs for different text', () => {
    expect(hash('abc')).toBe(hash('abc'));
    expect(hash('abc')).not.toBe(hash('abd'));
  });
});

describe('planClip', () => {
  it('is deterministic for the same idea', () => {
    expect(planClip(sample)).toEqual(planClip({ ...sample }));
  });

  it('builds a plan for any rolled idea', () => {
    for (let i = 0; i < 20; i++) {
      const idea = rollIdea(null, NO_LOCKS);
      expect(planClip(idea).subtitle).toBe(idea.mechanic);
    }
  });
});
