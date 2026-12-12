import { describe, expect, it } from 'vitest';
import { CODE_MS, MAX_ATTEMPTS, RESEND_MS, SetupCode } from './setup-code.ts';

describe('SetupCode', () => {
  it('accepts the issued code once', () => {
    const c = new SetupCode();
    const code = c.issue();
    expect(code).toMatch(/^\d{6}$/);
    expect(c.check(code)).toBe(true);
    expect(c.check(code)).toBe(false);
  });

  it('rejects a wrong code and stops after too many tries', () => {
    const c = new SetupCode();
    const code = c.issue();
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < MAX_ATTEMPTS; i++) expect(c.check(wrong)).toBe(false);
    expect(c.check(code)).toBe(false);
  });

  it('expires', () => {
    let now = 0;
    const c = new SetupCode(() => now);
    const code = c.issue();
    now = CODE_MS + 1;
    expect(c.check(code)).toBe(false);
  });

  it('limits how often a code can be sent', () => {
    let now = 0;
    const c = new SetupCode(() => now);
    c.issue();
    expect(c.canSend()).toBe(false);
    now = RESEND_MS;
    expect(c.canSend()).toBe(true);
  });

  it('a new code replaces the old one', () => {
    let now = 0;
    const c = new SetupCode(() => now);
    const first = c.issue();
    now = RESEND_MS;
    const second = c.issue();
    if (first !== second) expect(c.check(first)).toBe(false);
    expect(c.check(second)).toBe(true);
  });
});
