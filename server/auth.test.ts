import { describe, expect, it } from 'vitest';
import { LoginLimiter, SESSION_MS, SessionStore, passwordMatches, readCookie } from './auth.ts';

describe('passwordMatches', () => {
  it('accepts only the exact password', () => {
    expect(passwordMatches('secret', 'secret')).toBe(true);
    expect(passwordMatches('secret ', 'secret')).toBe(false);
    expect(passwordMatches('', 'secret')).toBe(false);
  });

  it('refuses everything when no password is configured', () => {
    expect(passwordMatches('', '')).toBe(false);
    expect(passwordMatches('anything', '')).toBe(false);
  });
});

describe('SessionStore', () => {
  it('issues a valid token that expires', () => {
    let now = 1000;
    const store = new SessionStore(() => now);
    const token = store.create();
    expect(store.isValid(token)).toBe(true);
    now += SESSION_MS;
    expect(store.isValid(token)).toBe(false);
  });

  it('rejects unknown and missing tokens and can revoke', () => {
    const store = new SessionStore();
    expect(store.isValid(undefined)).toBe(false);
    expect(store.isValid('made-up')).toBe(false);
    const token = store.create();
    store.revoke(token);
    expect(store.isValid(token)).toBe(false);
  });
});

describe('LoginLimiter', () => {
  it('locks an IP after repeated failures, then unlocks', () => {
    let now = 0;
    const limiter = new LoginLimiter({ now: () => now, maxFailures: 3, lockMs: 1000 });
    for (let i = 0; i < 3; i++) limiter.recordFailure('1.2.3.4');
    expect(limiter.isLocked('1.2.3.4')).toBe(true);
    expect(limiter.isLocked('5.6.7.8')).toBe(false);
    now = 1000;
    expect(limiter.isLocked('1.2.3.4')).toBe(false);
  });

  it('clears failures after a successful login', () => {
    const limiter = new LoginLimiter({ maxFailures: 2 });
    limiter.recordFailure('ip');
    limiter.reset('ip');
    limiter.recordFailure('ip');
    expect(limiter.isLocked('ip')).toBe(false);
  });
});

describe('readCookie', () => {
  it('finds a named cookie among several', () => {
    expect(readCookie('a=1; brin_session=abc; b=2', 'brin_session')).toBe('abc');
    expect(readCookie('a=1', 'brin_session')).toBeUndefined();
    expect(readCookie(undefined, 'brin_session')).toBeUndefined();
  });
});
