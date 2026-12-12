/**
 * On-device password for the app. Uses PBKDF2 from the browser's crypto API,
 * and stores only the salt and hash in localStorage.
 */

const KEY = 'brin.devicePassword';
const ITERATIONS = 310_000;

interface Stored {
  salt: string;
  hash: string;
  iterations: number;
}

const toB64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const fromB64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    material,
    256,
  );
  return new Uint8Array(bits);
}

export function hasDevicePassword(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export async function setDevicePassword(password: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, ITERATIONS);
  const stored: Stored = { salt: toB64(salt), hash: toB64(hash), iterations: ITERATIONS };
  localStorage.setItem(KEY, JSON.stringify(stored));
}

export async function checkDevicePassword(password: string): Promise<boolean> {
  let stored: Stored;
  try {
    stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Stored;
  } catch {
    return false;
  }
  if (!stored) return false;
  const expected = fromB64(stored.hash);
  const actual = await derive(password, fromB64(stored.salt), stored.iterations);
  // Compare every byte so the check takes the same time whatever the input.
  let diff = expected.length ^ actual.length;
  for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ (actual[i] ?? 0);
  return diff === 0;
}
