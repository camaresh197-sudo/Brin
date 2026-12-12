import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { chatWithFallback, providerChain, type Fetcher } from '../src/llm.ts';
import { PART_KEYS } from '../src/data.ts';
import { LoginLimiter, SESSION_COOKIE, SESSION_MS, SessionStore, passwordMatches, readCookie } from './auth.ts';

export interface ServerOptions {
  password: string;
  groqKey?: string;
  openrouterKey?: string;
  staticDir: string;
  fetcher?: Fetcher;
}

const MAX_BODY = 16 * 1024;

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
  const limiter = new LoginLimiter();
  const chain = providerChain({ groq: options.groqKey, openrouter: options.openrouterKey });
  const staticRoot = resolve(options.staticDir);

  const isAuthed = (req: IncomingMessage) => sessions.isValid(readCookie(req.headers.cookie, SESSION_COOKIE));

  async function handleApi(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
    const ip = req.socket.remoteAddress ?? 'unknown';

    if (path === '/api/session' && req.method === 'GET') {
      return send(res, 200, { authenticated: isAuthed(req), providers: chain.map((p) => p.name) });
    }

    if (path === '/api/login' && req.method === 'POST') {
      if (limiter.isLocked(ip)) return send(res, 429, { error: 'Too many attempts. Wait a minute.' });
      let body: unknown;
      try {
        body = await readJson(req);
      } catch {
        return send(res, 400, { error: 'Bad request.' });
      }
      const password = typeof (body as { password?: unknown })?.password === 'string' ? (body as { password: string }).password : '';
      if (!passwordMatches(password, options.password)) {
        limiter.recordFailure(ip);
        return send(res, 401, { error: 'Wrong password.' });
      }
      limiter.reset(ip);
      const token = sessions.create();
      const cookie = `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}`;
      return send(res, 200, { authenticated: true }, { 'Set-Cookie': cookie });
    }

    if (path === '/api/logout' && req.method === 'POST') {
      sessions.revoke(readCookie(req.headers.cookie, SESSION_COOKIE));
      return send(res, 200, { authenticated: false }, { 'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` });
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
