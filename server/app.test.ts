import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import { createAppServer } from './app.ts';
import { hashPassword } from './password.ts';

const dir = mkdtempSync(join(tmpdir(), 'brin-'));
writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Brin</title>');
writeFileSync(join(dir, 'secret.txt'), 'nope');
const authFile = join(dir, 'auth.json');
writeFileSync(authFile, JSON.stringify({ passwordHash: await hashPassword('pw-123-long') }));
const passkeysFile = join(dir, 'passkeys.json');

const idea = { genre: 'Puzzle', mechanic: 'Sliding', setting: 'Space station', twist: 'Gravity flips', constraint: 'One move' };

let server: Server;
let base = '';
const calls: string[] = [];

beforeAll(async () => {
  const fetcher = (async (url: string) => {
    calls.push(url);
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"title":"x"}' } }] }), { status: 200 });
  }) as typeof fetch;
  server = createAppServer({
    authFile,
    passkeysFile,
    rpID: 'localhost',
    origin: 'http://localhost',
    groqKey: 'gk',
    staticDir: dir,
    fetcher,
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

async function login(password: string) {
  return fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
}

async function sessionCookie(): Promise<string> {
  const res = await login('pw-123-long');
  return (res.headers.get('set-cookie') ?? '').split(';')[0];
}

describe('password login', () => {
  it('rejects a wrong password', async () => {
    expect((await login('nope')).status).toBe(401);
  });

  it('issues an HttpOnly session cookie on the right password', async () => {
    const res = await login('pw-123-long');
    expect(res.status).toBe(200);
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('brin_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
  });

  it('refuses login when no password has been set', async () => {
    const empty = createAppServer({
      authFile: join(dir, 'missing.json'),
      passkeysFile,
      rpID: 'localhost',
      origin: 'http://localhost',
      staticDir: dir,
    });
    await new Promise<void>((resolve) => empty.listen(0, '127.0.0.1', () => resolve()));
    const port = (empty.address() as { port: number }).port;
    const res = await fetch(`http://127.0.0.1:${port}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'anything' }),
    });
    expect(res.status).toBe(503);
    await new Promise<void>((resolve) => empty.close(() => resolve()));
  });
});

describe('passkeys', () => {
  it('refuses passkey sign-in when none are added', async () => {
    const res = await fetch(`${base}/api/passkey/login/options`, { method: 'POST' });
    expect(res.status).toBe(400);
  });

  it('refuses to add a passkey without a session', async () => {
    const res = await fetch(`${base}/api/passkey/register/options`, { method: 'POST' });
    expect(res.status).toBe(401);
  });

  it('gives a registration challenge to a logged-in session', async () => {
    const res = await fetch(`${base}/api/passkey/register/options`, {
      method: 'POST',
      headers: { Cookie: await sessionCookie() },
    });
    expect(res.status).toBe(200);
    const options = (await res.json()) as { challenge: string; rp: { id: string } };
    expect(options.challenge.length).toBeGreaterThan(10);
    expect(options.rp.id).toBe('localhost');
  });

  it('rejects a passkey response with no pending challenge', async () => {
    const res = await fetch(`${base}/api/passkey/login/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'x' }),
    });
    expect(res.status).toBe(401);
  });
});

describe('generate', () => {
  it('refuses requests without a session', async () => {
    const res = await fetch(`${base}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idea }),
    });
    expect(res.status).toBe(401);
  });

  it('calls the provider for a logged-in session', async () => {
    const before = calls.length;
    const res = await fetch(`${base}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: await sessionCookie() },
      body: JSON.stringify({ idea }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ provider: 'Groq', text: '{"title":"x"}' });
    expect(calls.length).toBe(before + 1);
  });

  it('rejects an incomplete idea', async () => {
    const res = await fetch(`${base}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: await sessionCookie() },
      body: JSON.stringify({ idea: { genre: 'Puzzle' } }),
    });
    expect(res.status).toBe(400);
  });
});

describe('static files', () => {
  it('serves the app shell at the root', async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('Brin');
  });

  it('does not serve files outside the static folder', async () => {
    const res = await fetch(`${base}/..%2Fsecret.txt`);
    expect(res.status).not.toBe(200);
  });
});
