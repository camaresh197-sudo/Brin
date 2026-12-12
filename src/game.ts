/**
 * A tiny playable demo, the same for every idea. It shows the idea's colours
 * and captions but does not implement the mechanic. Pure logic, no DOM.
 */

export const WORLD = { width: 960, height: 540 };
const GROUND = WORLD.height - 80;
const GRAVITY = 1800;
const JUMP = -720;
const SPEED = 320;
const PLAYER = 36;

export interface Box { x: number; y: number; w: number; h: number }

export interface GameState {
  player: Box & { vy: number; onGround: boolean };
  obstacles: Box[];
  stars: { x: number; y: number; got: boolean }[];
  score: number;
  over: boolean;
}

export interface Input { left: boolean; right: boolean; jump: boolean }

export function newGame(): GameState {
  return {
    player: { x: 80, y: GROUND - PLAYER, w: PLAYER, h: PLAYER, vy: 0, onGround: true },
    obstacles: [
      { x: 600, y: GROUND - 40, w: 40, h: 40 },
      { x: 900, y: GROUND - 40, w: 40, h: 40 },
    ],
    stars: [
      { x: 300, y: GROUND - 150, got: false },
      { x: 480, y: GROUND - 200, got: false },
      { x: 720, y: GROUND - 120, got: false },
    ],
    score: 0,
    over: false,
  };
}

export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Advances the game by dt seconds. Returns a new state. */
export function stepGame(state: GameState, input: Input, dt: number): GameState {
  if (state.over) return state;
  const p = { ...state.player };

  p.x += ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * SPEED * dt;
  p.x = Math.max(0, Math.min(WORLD.width - p.w, p.x));
  if (input.jump && p.onGround) {
    p.vy = JUMP;
    p.onGround = false;
  }
  p.vy += GRAVITY * dt;
  p.y += p.vy * dt;
  if (p.y + p.h >= GROUND) {
    p.y = GROUND - p.h;
    p.vy = 0;
    p.onGround = true;
  }

  // Obstacles slide left and wrap around to the right.
  const obstacles = state.obstacles.map((o) => {
    const x = o.x - 180 * dt;
    return { ...o, x: x + o.w < 0 ? WORLD.width : x };
  });

  const stars = state.stars.map((s) => ({ ...s }));
  let score = state.score;
  for (const s of stars) {
    if (!s.got && overlaps(p, { x: s.x, y: s.y, w: 24, h: 24 })) {
      s.got = true;
      score += 1;
    }
  }

  const hit = obstacles.some((o) => overlaps(p, o));
  return { player: p, obstacles, stars, score, over: hit };
}

export function inputFromKeys(keys: Set<string>): Input {
  return {
    left: keys.has('ArrowLeft') || keys.has('a'),
    right: keys.has('ArrowRight') || keys.has('d'),
    jump: keys.has(' ') || keys.has('ArrowUp') || keys.has('w'),
  };
}
