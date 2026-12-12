import { resolve } from 'node:path';
import { createAppServer } from './app.ts';
import { createCodeSender } from './mailer.ts';
import { promptAndSavePassword } from './prompt-password.ts';
import { readJsonFile, type AuthFile } from './store.ts';

const port = Number(process.env.PORT ?? 8080);
const authFile = resolve(process.env.AUTH_FILE ?? 'data/auth.json');

const rpID = process.env.RP_ID ?? 'localhost';
const origin = process.env.ORIGIN ?? `http://localhost:${port}`;

const existing = await readJsonFile<AuthFile>(authFile, {});
if (!existing.passwordHash && !(await promptAndSavePassword(authFile))) {
  process.exit(1);
}

if (!process.env.GROQ_API_KEY && !process.env.OPENROUTER_API_KEY) {
  console.warn('No GROQ_API_KEY or OPENROUTER_API_KEY set: login works, but generation will fail.');
}

const server = createAppServer({
  authFile,
  passkeysFile: resolve(process.env.PASSKEYS_FILE ?? 'data/passkeys.json'),
  rpID,
  origin,
  groqKey: process.env.GROQ_API_KEY,
  openrouterKey: process.env.OPENROUTER_API_KEY,
  staticDir: process.env.STATIC_DIR ?? 'dist',
  sendCode: createCodeSender(process.env),
});
server.listen(port, () => console.log(`Brin listening on ${origin}`));
