import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'brin_session';
export const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

/** Compares passwords by hash so the comparison takes the same time either way. */
export function passwordMatches(given: string, expected: string): boolean {
  if (!expected) return false;
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

/** In-memory login sessions. Restarting the server signs everyone out. */
export class SessionStore {
  private readonly sessions = new Map<string, number>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  create(): string {
    const token = randomBytes(32).toString('hex');
    this.sessions.set(token, this.now() + SESSION_MS);
    return token;
  }

  isValid(token: string | undefined): boolean {
    if (!token) return false;
    const expires = this.sessions.get(token);
    if (expires === undefined) return false;
    if (expires <= this.now()) {
      this.sessions.delete(token);
      return false;
    }
    return true;
  }

  revokeAll(): void {
    this.sessions.clear();
  }

  revoke(token: string | undefined): void {
    if (token) this.sessions.delete(token);
  }
}

/** Blocks an IP for a while after too many failed passwords. */
export class LoginLimiter {
  private readonly failures = new Map<string, { count: number; lockedUntil: number }>();
  private readonly now: () => number;
  private readonly maxFailures: number;
  private readonly lockMs: number;

  constructor(options: { now?: () => number; maxFailures?: number; lockMs?: number } = {}) {
    this.now = options.now ?? Date.now;
    this.maxFailures = options.maxFailures ?? 5;
    this.lockMs = options.lockMs ?? 60_000;
  }

  isLocked(ip: string): boolean {
    const entry = this.failures.get(ip);
    return entry !== undefined && entry.lockedUntil > this.now();
  }

  recordFailure(ip: string): void {
    const entry = this.failures.get(ip) ?? { count: 0, lockedUntil: 0 };
    entry.count += 1;
    if (entry.count >= this.maxFailures) {
      entry.lockedUntil = this.now() + this.lockMs;
      entry.count = 0;
    }
    this.failures.set(ip, entry);
  }

  reset(ip: string): void {
    this.failures.delete(ip);
  }
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return undefined;
}
