import { describe, expect, it } from 'vitest';
import { chatWithFallback, providerChain, type Fetcher } from './llm';

const msgs = [{ role: 'user' as const, content: 'hi' }];

function fakeFetch(responses: Record<string, () => Response | Promise<Response>>): Fetcher {
  return (async (url: string) => {
    const make = responses[url];
    if (!make) throw new Error(`unexpected url ${url}`);
    return make();
  }) as Fetcher;
}

const ok = (text: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
const status = (code: number) => new Response('{}', { status: code });

const groq = 'https://api.groq.com/openai/v1/chat/completions';
const router = 'https://openrouter.ai/api/v1/chat/completions';

describe('providerChain', () => {
  it('orders Groq before OpenRouter and skips missing keys', () => {
    expect(providerChain({ groq: 'g', openrouter: 'o' }).map((p) => p.name)).toEqual(['Groq', 'OpenRouter']);
    expect(providerChain({ openrouter: 'o' }).map((p) => p.name)).toEqual(['OpenRouter']);
    expect(providerChain({})).toEqual([]);
  });
});

describe('chatWithFallback', () => {
  const chain = providerChain({ groq: 'g', openrouter: 'o' });

  it('uses the first provider when it works', async () => {
    const result = await chatWithFallback(chain, msgs, {
      fetcher: fakeFetch({ [groq]: () => ok('from groq') }),
    });
    expect(result).toEqual({ provider: 'Groq', text: 'from groq' });
  });

  it('falls back when Groq is rate limited', async () => {
    const result = await chatWithFallback(chain, msgs, {
      fetcher: fakeFetch({ [groq]: () => status(429), [router]: () => ok('from router') }),
    });
    expect(result).toEqual({ provider: 'OpenRouter', text: 'from router' });
  });

  it('falls back on a network error', async () => {
    const result = await chatWithFallback(chain, msgs, {
      fetcher: fakeFetch({
        [groq]: () => Promise.reject(new TypeError('offline')),
        [router]: () => ok('recovered'),
      }),
    });
    expect(result.provider).toBe('OpenRouter');
  });

  it('does not fall back on a request error such as a bad body', async () => {
    await expect(
      chatWithFallback(chain, msgs, { fetcher: fakeFetch({ [groq]: () => status(400) }) }),
    ).rejects.toThrow('Groq failed with HTTP 400');
  });

  it('reports every failure when all providers fail', async () => {
    await expect(
      chatWithFallback(chain, msgs, {
        fetcher: fakeFetch({ [groq]: () => status(503), [router]: () => status(429) }),
      }),
    ).rejects.toThrow('All providers failed (Groq: HTTP 503; OpenRouter: HTTP 429)');
  });

  it('errors clearly when no keys are set', async () => {
    await expect(chatWithFallback([], msgs)).rejects.toThrow('No provider keys are set.');
  });
});
