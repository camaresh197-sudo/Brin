import { PART_KEYS } from './data';
import type { Idea } from './generator';

export interface SavedIdea {
  id: string;
  idea: Idea;
  savedAt: number;
}

export const STORAGE_KEY = 'brin.savedIdeas';

let counter = 0;
const newId = () => `${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** True when every part of the two ideas matches. */
export function sameIdea(a: Idea, b: Idea): boolean {
  return PART_KEYS.every((key) => a[key] === b[key]);
}

/**
 * Adds an idea to the top of the list. Returns the list unchanged when an
 * identical idea is already saved, so the board never holds duplicates.
 */
export function addSaved(
  list: readonly SavedIdea[],
  idea: Idea,
  now: number = Date.now(),
  makeId: () => string = newId,
): SavedIdea[] {
  if (list.some((saved) => sameIdea(saved.idea, idea))) return [...list];
  return [{ id: makeId(), idea: { ...idea }, savedAt: now }, ...list];
}

export function removeSaved(list: readonly SavedIdea[], id: string): SavedIdea[] {
  return list.filter((saved) => saved.id !== id);
}

function isIdea(value: unknown): value is Idea {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return PART_KEYS.every((key) => typeof record[key] === 'string');
}

function isSavedIdea(value: unknown): value is SavedIdea {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.savedAt === 'number' &&
    isIdea(record.idea)
  );
}

/** Parses stored JSON, dropping anything malformed. Never throws. */
export function parseSaved(raw: string | null): SavedIdea[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    return Array.isArray(data) ? data.filter(isSavedIdea) : [];
  } catch {
    return [];
  }
}

/** Reads the board from localStorage. Returns [] if storage is unavailable. */
export function loadSaved(): SavedIdea[] {
  try {
    return parseSaved(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

/** Writes the board to localStorage. Fails silently if storage is unavailable. */
export function persistSaved(list: readonly SavedIdea[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Private mode or full quota: the board still works for this session.
  }
}
