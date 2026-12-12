/** Provider keys stored on this device (used by the app build only). */

export interface ProviderKeys {
  groq: string;
  openrouter: string;
}

const KEY = 'brin.providerKeys';

export function loadKeys(): ProviderKeys {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<ProviderKeys> | null;
    return { groq: data?.groq?.trim() ?? '', openrouter: data?.openrouter?.trim() ?? '' };
  } catch {
    return { groq: '', openrouter: '' };
  }
}

export function saveKeys(keys: ProviderKeys): void {
  localStorage.setItem(KEY, JSON.stringify({ groq: keys.groq.trim(), openrouter: keys.openrouter.trim() }));
}
