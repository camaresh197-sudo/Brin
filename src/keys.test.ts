import { describe, expect, it } from 'vitest';
import { EMPTY_KEYS, parseKeys } from './keys';

describe('parseKeys', () => {
  it('reads saved keys and trims whitespace', () => {
    expect(parseKeys(JSON.stringify({ groq: ' g ', openrouter: 'o' }))).toEqual({ groq: 'g', openrouter: 'o' });
  });

  it('returns empty keys for missing or broken data', () => {
    expect(parseKeys(null)).toEqual(EMPTY_KEYS);
    expect(parseKeys('nope')).toEqual(EMPTY_KEYS);
    expect(parseKeys('5')).toEqual(EMPTY_KEYS);
  });

  it('ignores fields of the wrong type', () => {
    expect(parseKeys(JSON.stringify({ groq: 3, openrouter: 'o' }))).toEqual({ groq: '', openrouter: 'o' });
  });
});
