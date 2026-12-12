/** Provider keys kept in this browser only. Nothing is sent anywhere by this module. */

export interface ProviderKeys {
  groq: string;
  openrouter: string;
}

export const KEYS_STORAGE = 'brin.providerKeys';
export const EMPTY_KEYS: ProviderKeys = { groq: '', openrouter: '' };

/** Reads keys, ignoring anything malformed. Never throws. */
export function parseKeys(raw: string | null): ProviderKeys {
  if (!raw) return { ...EMPTY_KEYS };
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return { ...EMPTY_KEYS };
    const record = data as Record<string, unknown>;
    return {
      groq: typeof record.groq === 'string' ? record.groq.trim() : '',
      openrouter: typeof record.openrouter === 'string' ? record.openrouter.trim() : '',
    };
  } catch {
    return { ...EMPTY_KEYS };
  }
}

export function loadKeys(): ProviderKeys {
  try {
    return parseKeys(window.localStorage.getItem(KEYS_STORAGE));
  } catch {
    return { ...EMPTY_KEYS };
  }
}

export function saveKeys(keys: ProviderKeys): void {
  try {
    window.localStorage.setItem(KEYS_STORAGE, JSON.stringify(keys));
  } catch {
    // Storage unavailable: keys last only for this page visit.
  }
}

export function clearKeys(): void {
  try {
    window.localStorage.removeItem(KEYS_STORAGE);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}
