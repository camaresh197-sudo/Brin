// Sends a question to the free model chain (Groq first, then OpenRouter) and
// prints the answer. Keys come from environment variables and are never stored.
//
// Usage:
//   GROQ_API_KEY=... node --experimental-strip-types scripts/ask.ts "your question"
//   npm run ask -- "your question"
//
// Set OPENROUTER_API_KEY too to use OpenRouter as a fallback.

import { chatWithFallback, providerChain } from '../src/llm.ts';

const question = process.argv.slice(2).join(' ').trim();
if (!question) {
  console.error('Give a question, for example: npm run ask -- "What is a roguelike?"');
  process.exit(1);
}

const chain = providerChain({
  groq: process.env.GROQ_API_KEY,
  openrouter: process.env.OPENROUTER_API_KEY,
});
if (chain.length === 0) {
  console.error('Set GROQ_API_KEY and/or OPENROUTER_API_KEY first.');
  process.exit(1);
}

try {
  const result = await chatWithFallback(
    chain,
    [{ role: 'user', content: question }],
    { maxTokens: Number(process.env.MAX_TOKENS ?? 800) },
  );
  console.log(`[${result.provider}]\n${result.text}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Request failed.');
  process.exit(1);
}
