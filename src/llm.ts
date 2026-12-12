/**
 * Free-model fallback: tries each provider in order and moves on when one
 * is rate limited, unavailable, or rejects its key. Keys are passed in by the
 * caller and never stored here.
 */

export interface Provider {
  name: string;
  url: string;
  model: string;
  key: string;
}

export interface ChatResult {
  provider: string;
  text: string;
}

export type Fetcher = typeof fetch;

/** Builds the provider chain from whichever keys the visitor has entered. */
export function providerChain(keys: { groq?: string; openrouter?: string }): Provider[] {
  const chain: Provider[] = [];
  if (keys.groq) {
    chain.push({
      name: 'Groq',
      url: 'https://api.groq.com/openai/v1/chat/completions',
      model: 'openai/gpt-oss-120b',
      key: keys.groq,
    });
  }
  if (keys.openrouter) {
    chain.push({
      name: 'OpenRouter',
      url: 'https://openrouter.ai/api/v1/chat/completions',
      model: 'google/gemma-4-26b-a4b-it:free',
      key: keys.openrouter,
    });
  }
  return chain;
}

/** Statuses worth trying the next provider for. */
function shouldFallBack(status: number): boolean {
  return status === 401 || status === 403 || status === 429 || status >= 500;
}

export async function chatWithFallback(
  chain: Provider[],
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  { fetcher = fetch, maxTokens = 800 }: { fetcher?: Fetcher; maxTokens?: number } = {},
): Promise<ChatResult> {
  if (chain.length === 0) throw new Error('No provider keys are set.');
  const failures: string[] = [];

  for (const provider of chain) {
    let response: Response;
    try {
      response = await fetcher(provider.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${provider.key}`,
        },
        body: JSON.stringify({ model: provider.model, messages, max_tokens: maxTokens }),
      });
    } catch {
      failures.push(`${provider.name}: network error`);
      continue;
    }

    if (!response.ok) {
      if (shouldFallBack(response.status)) {
        failures.push(`${provider.name}: HTTP ${response.status}`);
        continue;
      }
      throw new Error(`${provider.name} failed with HTTP ${response.status}.`);
    }

    const data = (await response.json()) as {
      choices?: { message?: { content?: string | null } }[];
    };
    const text = data.choices?.[0]?.message?.content;
    if (!text) {
      failures.push(`${provider.name}: empty reply`);
      continue;
    }
    return { provider: provider.name, text };
  }

  throw new Error(`All providers failed (${failures.join('; ')}).`);
}

const DESIGN_PROMPT =
  'You design small browser game prototypes. Reply with JSON only, no prose: ' +
  '{"title": string, "summary": string, "rules": string[], ' +
  '"controls": string[], "winCondition": string, "loseCondition": string}. ' +
  'Keep it to a few short items each. Use the five parts the user gives.';

/** Messages asking the model for a game design from the five parts of an idea. */
export function designMessages(
  idea: Record<string, string>,
  partKeys: readonly string[],
): { role: 'system' | 'user'; content: string }[] {
  return [
    { role: 'system', content: DESIGN_PROMPT },
    { role: 'user', content: partKeys.map((key) => `${key}: ${idea[key]}`).join('\n') },
  ];
}
