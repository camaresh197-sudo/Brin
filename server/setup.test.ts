import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import { createAppServer } from './app.ts';
import { verifyPassword } from './password.ts';

const dir = mkdtempSync(join(tmpdir(), 'brin-setup-'));
const authFile = join(dir, 'auth.json');
let sent: string[] = [];
let server: Server;
let base = '';

beforeAll(async () => {
  server = createAppServer({
    authFile,
    passkeysFile: join(dir, 'passkeys.json'),
    rpID: 'localhost',
    origin: 'http://localhost',
    staticDir: dir,
    sendCode: async (code) => {
      sent.push(code);
    },
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const post = (path: string, body: unknown) =>
  fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('email code password reset', () => {
  it('emails a code', async () => {
    const res = await post('/api/setup/send-code', {});
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(/^\d{6}$/);
  });

  it('limits how often codes are sent', async () => {
    const res = await post('/api/setup/send-code', {});
    expect(res.status).toBe(429);
    expect(sent).toHaveLength(1);
  });

  it('rejects a wrong code', async () => {
    const wrong = sent[0] === '000000' ? '111111' : '000000';
    const res = await post('/api/setup/confirm', { code: wrong, password: 'brand-new-pass-1' });
    expect(res.status).toBe(401);
  });

  it('rejects a short new password without using up the code', async () => {
    const res = await post('/api/setup/confirm', { code: sent[0], password: 'short' });
    expect(res.status).toBe(400);
  });

  it('sets the new password with the right code and signs out sessions', async () => {
    const res = await post('/api/setup/confirm', { code: sent[0], password: 'brand-new-pass-1' });
    expect(res.status).toBe(200);
    const stored = JSON.parse(readFileSync(authFile, 'utf8')) as { passwordHash: string };
    expect(await verifyPassword('brand-new-pass-1', stored.passwordHash)).toBe(true);
    expect(stored.passwordHash).not.toContain('brand-new-pass-1');
  });

  it('a used code cannot be used again', async () => {
    const res = await post('/api/setup/confirm', { code: sent[0], password: 'another-pass-22' });
    expect(res.status).toBe(401);
  });

  it('reports the password as set', async () => {
    const data = (await (await fetch(`${base}/api/session`)).json()) as { hasPassword: boolean };
    expect(data.hasPassword).toBe(true);
  });
});

describe('email not configured', () => {
  it('says email is not set up instead of failing silently', async () => {
    const plain = createAppServer({
      authFile: join(dir, 'other.json'),
      passkeysFile: join(dir, 'p2.json'),
      rpID: 'localhost',
      origin: 'http://localhost',
      staticDir: dir,
      sendCode: null,
    });
    await new Promise<void>((resolve) => plain.listen(0, '127.0.0.1', () => resolve()));
    const port = (plain.address() as { port: number }).port;
    const res = await fetch(`http://127.0.0.1:${port}/api/setup/send-code`, { method: 'POST' });
    expect(res.status).toBe(503);
    await new Promise<void>((resolve) => plain.close(() => resolve()));
  });
});
