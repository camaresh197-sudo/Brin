// Prints sample game ideas using the app's own generator. No AI model is
// called, so it costs no tokens.
//
// Usage: node scripts/sample-ideas.mjs [count] > ideas.md
import { createServer } from 'vite';

const count = Math.max(1, Number.parseInt(process.argv[2] ?? '10', 10) || 10);

const server = await createServer({
  configFile: false,
  logLevel: 'silent',
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
});

try {
  const { rollIdea, NO_LOCKS } = await server.ssrLoadModule('/src/generator.ts');
  const { PART_KEYS, PARTS } = await server.ssrLoadModule('/src/data.ts');

  console.log(`# Sample game ideas (${count})\n`);
  for (let i = 1; i <= count; i++) {
    const idea = rollIdea(null, NO_LOCKS);
    console.log(`## ${i}. ${idea.genre} with ${idea.mechanic.toLowerCase()}\n`);
    for (const key of PART_KEYS) {
      console.log(`- **${PARTS[key].label}:** ${idea[key]}`);
    }
    console.log('');
  }
} finally {
  await server.close();
}
