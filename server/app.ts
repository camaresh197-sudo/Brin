import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { chatWithFallback, providerChain, type Fetcher } from '../src/llm.ts';
import { PART_KEYS } from '../src/data.ts';
import { LoginLimiter, SESSION_COOKIE, SESSION_MS, SessionStore, readCookie } from './auth.ts';
import { hashPassword, verifyPassword } from './password.ts';
import { SetupCode } from './setup-code.ts';
import type { CodeSender } from './mailer.ts';
import { readJsonFile, writeJsonFile, type AuthFile, type StoredPasskey } from './store.ts';

export interface ServerOptions {
  authFile: string;
  passkeysFile: string;
  rpID: string; // domain the passkeys belong to, e.g. "localhost"
  origin: string; // full address, e.g. "http://localhost:8080"
  groqKey?: string;
  openrouterKey?: string;
  staticDir: string;
  fetcher?: Fetcher;
  sendCode?: CodeSender | null;
}

const MAX_BODY = 64 * 1024;
const CHALLENGE_MS = 5 * 60 * 1000;
const OWNER_ID = new TextEncoder().encode('brin-owner');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

const SYSTEM_PROMPT =
  'You design small browser game prototypes. Reply with JSON only, no prose: ' +
  '{"title": string, "summary": string, "rules": string[], ' +
  '"controls": string[], "winCondition": string, "loseCondition": string}. ' +
  'Keep it to a few short items each. Use the five parts the user gives.';

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new Error('Request too large');
    chunks.push(chunk as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

function isIdea(value: unknown): value is Record<(typeof PART_KEYS)[number], string> {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return PART_KEYS.every((key) => typeof record[key] === 'string' && (record[key] as string).length < 300);
}

export function createAppServer(options: ServerOptions): Server {
  const sessions = new SessionStore();
  const setupCode = new SetupCode();
  const limiter = new LoginLimiter();
  const chain = providerChain({ groq: options.groqKey, openrouter: options.openrouterKey });
  const staticRoot = resolve(options.staticDir);
  // One pending challenge per flow. Only one owner uses the app, so one slot each is enough.
  const challenges: { register?: { value: string; until: number }; login?: { value: string; until: number } } = {};

  const isAuthed = (req: IncomingMessage) => sessions.isValid(readCookie(req.headers.cookie, SESSION_COOKIE));

  const setChallenge = (kind: 'register' | 'login', value: string) => {
    challenges[kind] = { value, until: Date.now() + CHALLENGE_MS };
  };
  const takeChallenge = (kind: 'register' | 'login'): string | undefined => {
    const entry = challenges[kind];
    delete challenges[kind];
    return entry && entry.until > Date.now() ? entry.value : undefined;
  };

  const issueSession = (res: ServerResponse, body: unknown) => {
    const token = sessions.create();
    const cookie = `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}`;
    send(res, 200, body, { 'Set-Cookie': cookie });
  };

  async function handleApi(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
    const ip = req.socket.remoteAddress ?? 'unknown';
    const authFile = await readJsonFile<AuthFile>(options.authFile, {});
    const passkeys = await readJsonFile<StoredPasskey[]>(options.passkeysFile, []);

    if (path === '/api/session' && req.method === 'GET') {
      return send(res, 200, {
        authenticated: isAuthed(req),
        passkeys: passkeys.length,
        hasPassword: Boolean(authFile.passwordHash),
        providers: chain.map((p) => p.name),
      });
    }

    if (path === '/api/setup/send-code' && req.method === 'POST') {
      if (!options.sendCode) return send(res, 503, { error: 'Email is not set up on the server yet.' });
      if (!setupCode.canSend()) return send(res, 429, { error: 'Wait a minute before asking for another code.' });
      const code = setupCode.issue();
      try {
        await options.sendCode(code);
      } catch {
        return send(res, 502, { error: 'The code could not be emailed. Check the email settings.' });
      }
      return send(res, 200, { sent: true });
    }

    if (path === '/api/setup/confirm' && req.method === 'POST') {
      if (limiter.isLocked(ip)) return send(res, 429, { error: 'Too many attempts. Wait a minute.' });
      let body: { code?: unknown; password?: unknown };
      try {
        body = (await readJson(req)) as typeof body;
      } catch {
        return send(res, 400, { error: 'Bad request.' });
      }
      const password = typeof body.password === 'string' ? body.password : '';
      if (password.length < 10) return send(res, 400, { error: 'Use at least 10 characters.' });
      const code = typeof body.code === 'string' ? body.code : '';
      if (!setupCode.check(code)) {
        limiter.recordFailure(ip);
        return send(res, 401, { error: 'Wrong or expired code.' });
      }
      limiter.reset(ip);
      await writeJsonFile(options.authFile, { ...authFile, passwordHash: await hashPassword(password) });
      // A reset signs out every existing session.
      sessions.revokeAll();
      return send(res, 200, { reset: true });
    }

    if (path === '/api/logout' && req.method === 'POST') {
      sessions.revoke(readCookie(req.headers.cookie, SESSION_COOKIE));
      return send(res, 200, { authenticated: false }, { 'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` });
    }

    if (path === '/api/login' && req.method === 'POST') {
      if (limiter.isLocked(ip)) return send(res, 429, { error: 'Too many attempts. Wait a minute.' });
      if (!authFile.passwordHash) return send(res, 503, { error: 'No password set yet. Run npm run set-password.' });
      let body: unknown;
      try {
        body = await readJson(req);
      } catch {
        return send(res, 400, { error: 'Bad request.' });
      }
      const password = (body as { password?: unknown })?.password;
      if (typeof password !== 'string' || !(await verifyPassword(password, authFile.passwordHash))) {
        limiter.recordFailure(ip);
        return send(res, 401, { error: 'Wrong password.' });
      }
      limiter.reset(ip);
      return issueSession(res, { authenticated: true });
    }

    if (path === '/api/passkey/login/options' && req.method === 'POST') {
      if (limiter.isLocked(ip)) return send(res, 429, { error: 'Too many attempts. Wait a minute.' });
      if (passkeys.length === 0) return send(res, 400, { error: 'No passkeys added yet.' });
      const challengeOptions = await generateAuthenticationOptions({
        rpID: options.rpID,
        allowCredentials: passkeys.map((k) => ({ id: k.id, transports: k.transports as never })),
        userVerification: 'required',
      });
      setChallenge('login', challengeOptions.challenge);
      return send(res, 200, challengeOptions);
    }

    if (path === '/api/passkey/login/verify' && req.method === 'POST') {
      if (limiter.isLocked(ip)) return send(res, 429, { error: 'Too many attempts. Wait a minute.' });
      const expected = takeChallenge('login');
      let body: AuthenticationResponseJSON;
      try {
        body = (await readJson(req)) as AuthenticationResponseJSON;
      } catch {
        return send(res, 400, { error: 'Bad request.' });
      }
      const stored = passkeys.find((k) => k.id === body?.id);
      if (!expected || !stored) {
        limiter.recordFailure(ip);
        return send(res, 401, { error: 'Passkey sign-in failed.' });
      }
      try {
        const result = await verifyAuthenticationResponse({
          response: body,
          expectedChallenge: expected,
          expectedOrigin: options.origin,
          expectedRPID: options.rpID,
          credential: {
            id: stored.id,
            publicKey: Buffer.from(stored.publicKey, 'base64url'),
            counter: stored.counter,
            transports: stored.transports as never,
          },
          requireUserVerification: true,
        });
        if (!result.verified) throw new Error('not verified');
        stored.counter = result.authenticationInfo.newCounter;
        await writeJsonFile(options.passkeysFile, passkeys);
      } catch {
        limiter.recordFailure(ip);
        return send(res, 401, { error: 'Passkey sign-in failed.' });
      }
      limiter.reset(ip);
      return issueSession(res, { authenticated: true });
    }

    // Adding passkeys requires an existing session.
    if (path === '/api/passkey/register/options' && req.method === 'POST') {
      if (!isAuthed(req)) return send(res, 401, { error: 'Log in first.' });
      const challengeOptions = await generateRegistrationOptions({
        rpName: 'Brin',
        rpID: options.rpID,
        userID: OWNER_ID,
        userName: 'owner',
        attestationType: 'none',
        excludeCredentials: passkeys.map((k) => ({ id: k.id, transports: k.transports as never })),
        authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      });
      setChallenge('register', challengeOptions.challenge);
      return send(res, 200, challengeOptions);
    }

    if (path === '/api/passkey/register/verify' && req.method === 'POST') {
      if (!isAuthed(req)) return send(res, 401, { error: 'Log in first.' });
      const expected = takeChallenge('register');
      let body: RegistrationResponseJSON;
      try {
        body = (await readJson(req)) as RegistrationResponseJSON;
      } catch {
        return send(res, 400, { error: 'Bad request.' });
      }
      if (!expected) return send(res, 400, { error: 'Start adding a passkey again.' });
      try {
        const result = await verifyRegistrationResponse({
          response: body,
          expectedChallenge: expected,
          expectedOrigin: options.origin,
          expectedRPID: options.rpID,
          requireUserVerification: true,
        });
        if (!result.verified) throw new Error('not verified');
        const { credential } = result.registrationInfo;
        const added: StoredPasskey = {
          id: credential.id,
          publicKey: Buffer.from(credential.publicKey).toString('base64url'),
          counter: credential.counter,
          transports: credential.transports,
        };
        await writeJsonFile(options.passkeysFile, [...passkeys.filter((k) => k.id !== added.id), added]);
      } catch {
        return send(res, 400, { error: 'Could not add that passkey.' });
      }
      return send(res, 200, { added: true });
    }

    if (path === '/api/generate' && req.method === 'POST') {
      if (!isAuthed(req)) return send(res, 401, { error: 'Log in first.' });
      let body: unknown;
      try {
        body = await readJson(req);
      } catch {
        return send(res, 400, { error: 'Bad request.' });
      }
      const idea = (body as { idea?: unknown })?.idea;
      if (!isIdea(idea)) return send(res, 400, { error: 'Send an idea with all five parts.' });
      const parts = PART_KEYS.map((key) => `${key}: ${idea[key]}`).join('\n');
      try {
        const result = await chatWithFallback(
          chain,
          [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: parts },
          ],
          { fetcher: options.fetcher, maxTokens: 800 },
        );
        return send(res, 200, result);
      } catch (error) {
        return send(res, 502, { error: error instanceof Error ? error.message : 'Generation failed.' });
      }
    }

    return send(res, 404, { error: 'Not found.' });
  }

  async function handleStatic(res: ServerResponse, urlPath: string): Promise<void> {
    const requested = urlPath === '/' ? '/index.html' : urlPath;
    const file = normalize(join(staticRoot, requested));
    if (file !== staticRoot && !file.startsWith(staticRoot + sep)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const info = await stat(file);
      if (!info.isFile()) throw new Error('not a file');
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    }
  }

  return createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    const run = path.startsWith('/api/') ? handleApi(req, res, path) : handleStatic(res, path);
    run.catch(() => {
      if (!res.headersSent) send(res, 500, { error: 'Server error.' });
    });
  });
}
