import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

export const CODE_MS = 10 * 60 * 1000;
export const RESEND_MS = 60 * 1000;
export const MAX_ATTEMPTS = 5;

const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

/** One pending emailed code at a time. Kept in memory, so a restart cancels it. */
export class SetupCode {
  private hash: Buffer | null = null;
  private expires = 0;
  private attempts = 0;
  private lastSent = -Infinity;
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  canSend(): boolean {
    return this.now() - this.lastSent >= RESEND_MS;
  }

  /** Creates a new 6-digit code, replacing any earlier one. */
  issue(): string {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    this.hash = digest(code);
    this.expires = this.now() + CODE_MS;
    this.attempts = 0;
    this.lastSent = this.now();
    return code;
  }

  /** Checks a typed code. A correct code is used up; a wrong one counts as an attempt. */
  check(input: string): boolean {
    if (!this.hash || this.now() > this.expires || this.attempts >= MAX_ATTEMPTS) {
      this.hash = null;
      return false;
    }
    this.attempts += 1;
    const ok = timingSafeEqual(digest(input.trim()), this.hash);
    if (ok) this.hash = null;
    return ok;
  }
}
