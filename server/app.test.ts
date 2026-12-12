import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import { createAppServer } from './app.ts';

const dir = mkdtempSync(join(tmpdir(), 'brin-'));
writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Brin</title>');
writeFileSync(join(dir, 'secret.txt'), 'nope');

const idea = { genre: 'Puzzle', mechanic: 'Sliding', setting: 'Space station', twist: 'Gravity flips', constraint: 'One move' };

let server: Server;
let base = '';
let calls: string[] = [];

beforeAll(async () => {
  const fetcher = (async (url: string) => {
    calls.push(url);
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"title":"x"}' } }] }), { status: 200 });
  }) as typeof fetch;
  server = createAppServer({ password: 'pw-123', groqKey: 'gk', staticDir: dir, fetcher });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  base = `http://127.0.0.1:${(address as { port: number }).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

async function login(password: string) {
  return fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
}

describe('login', () => {
  it('rejects a wrong password', async () => {
    expect((await login('nope')).status).toBe(401);
  });

  it('issues an HttpOnly session cookie on the right password', async () => {
    const res = await login('pw-123');
    expect(res.status).toBe(200);
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('brin_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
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
    const loginRes = await login('pw-123');
    const cookie = (loginRes.headers.get('set-cookie') ?? '').split(';')[0];
    const before = calls.length;
    const res = await fetch(`${base}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ idea }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ provider: 'Groq', text: '{"title":"x"}' });
    expect(calls.length).toBe(before + 1);
  });

  it('rejects an incomplete idea', async () => {
    const loginRes = await login('pw-123');
    const cookie = (loginRes.headers.get('set-cookie') ?? '').split(';')[0];
    const res = await fetch(`${base}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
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
