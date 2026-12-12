import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { hashPassword } from './password.ts';
import { readJsonFile, writeJsonFile, type AuthFile } from './store.ts';

const isTerminal = Boolean(process.stdin.isTTY);
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: isTerminal });

// Lines are collected as they arrive, so piped input works too.
const lines: string[] = [];
let pending: ((line: string) => void) | null = null;
let muted = false;
rl.on('line', (line) => {
  if (pending) {
    const answer = pending;
    pending = null;
    answer(line);
  } else {
    lines.push(line);
  }
});
rl.on('close', () => {
  if (pending) {
    pending('');
    pending = null;
  }
});
// Node has no public API for hidden input; this hides the echo while typing.
(rl as unknown as { _writeToOutput: (text: string) => void })._writeToOutput = (text: string) => {
  if (!muted) process.stdout.write(text);
};

/** Asks a question without echoing what is typed in a terminal. */
function ask(question: string): Promise<string> {
  return new Promise((done) => {
    const finish = (line: string) => {
      muted = false;
      process.stdout.write('\n');
      done(line);
    };
    process.stdout.write(question);
    const queued = lines.shift();
    if (queued !== undefined) {
      finish(queued);
      return;
    }
    muted = isTerminal;
    pending = finish;
  });
}

const authPath = resolve(process.env.AUTH_FILE ?? 'data/auth.json');

const first = await ask('New password: ');
const second = first.length >= 10 ? await ask('Type it again: ') : '';
rl.close();
if (first.length < 10) {
  console.error('Use at least 10 characters.');
  process.exit(1);
}
if (first !== second) {
  console.error('The two entries did not match. Nothing was saved.');
  process.exit(1);
}

const current = await readJsonFile<AuthFile>(authPath, {});
await writeJsonFile(authPath, { ...current, passwordHash: await hashPassword(first) });
console.log(`Password saved (hashed) to ${authPath}`);
