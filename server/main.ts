import { createAppServer } from './app.ts';

const password = process.env.APP_PASSWORD ?? '';
if (!password) {
  console.error('Set APP_PASSWORD before starting the server.');
  process.exit(1);
}
if (!process.env.GROQ_API_KEY && !process.env.OPENROUTER_API_KEY) {
  console.warn('No GROQ_API_KEY or OPENROUTER_API_KEY set: login works, but generation will fail.');
}

const port = Number(process.env.PORT ?? 8080);
const server = createAppServer({
  password,
  groqKey: process.env.GROQ_API_KEY,
  openrouterKey: process.env.OPENROUTER_API_KEY,
  staticDir: process.env.STATIC_DIR ?? 'dist',
});
server.listen(port, () => console.log(`Brin listening on http://localhost:${port}`));
