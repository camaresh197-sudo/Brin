import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export interface AuthFile {
  passwordHash?: string;
}

export interface StoredPasskey {
  id: string;
  publicKey: string; // base64url
  counter: number;
  transports?: string[];
}

/** Reads a JSON file, returning the fallback if it does not exist or is broken. */
export async function readJsonFile<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

/** Writes a JSON file readable only by the owner. */
export async function writeJsonFile(path: string, data: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
}
