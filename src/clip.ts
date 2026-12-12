import type { Idea } from './generator';

/** Colours and captions for an idea, derived from its words. No AI involved. */

export interface ClipPlan {
  title: string;
  subtitle: string;
  bg: string;
  fg: string;
  accent: string;
}

/** FNV-1a string hash. Stable across runs and browsers. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function planClip(idea: Idea): ClipPlan {
  const hue = hash(idea.setting) % 360;
  const accentHue = (hue + 150 + (hash(idea.genre) % 60)) % 360;
  return {
    title: idea.genre,
    subtitle: idea.mechanic,
    bg: `hsl(${hue} 35% 14%)`,
    fg: `hsl(${hue} 20% 92%)`,
    accent: `hsl(${accentHue} 80% 60%)`,
  };
}
