import { createInterface } from 'node:readline';
import { hashPassword } from './password.ts';
import { readJsonFile, writeJsonFile, type AuthFile } from './store.ts';

/**
 * Asks for a new password in the terminal, twice, without echoing it, and
 * saves its hash. Returns false if the entries did not match or were too short.
 */
export async function promptAndSavePassword(authPath: string): Promise<boolean> {
  const isTerminal = Boolean(process.stdin.isTTY);
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: isTerminal });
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

  const ask = (question: string) =>
    new Promise<string>((done) => {
      const finish = (line: string) => {
        muted = false;
        process.stdout.write('\n');
        done(line);
      };
      process.stdout.write(question);
      const queued = lines.shift();
      if (queued !== undefined) return finish(queued);
      muted = isTerminal;
      pending = finish;
    });

  console.log('No password is set yet. Choose one for this app.');
  const first = await ask('New password (10+ characters): ');
  const second = first.length >= 10 ? await ask('Type it again: ') : '';
  rl.close();

  if (first.length < 10) {
    console.error('Use at least 10 characters. Restart the server to try again.');
    return false;
  }
  if (first !== second) {
    console.error('The two entries did not match. Restart the server to try again.');
    return false;
  }
  const current = await readJsonFile<AuthFile>(authPath, {});
  await writeJsonFile(authPath, { ...current, passwordHash: await hashPassword(first) });
  console.log(`Password saved (hashed) to ${authPath}`);
  return true;
}
