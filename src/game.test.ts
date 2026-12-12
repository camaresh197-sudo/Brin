import { describe, expect, it } from 'vitest';
import { newGame, overlaps, stepGame } from './game';

const none = { left: false, right: false, jump: false };

describe('stepGame', () => {
  it('lets the player jump and fall back to the ground', () => {
    let s = stepGame(newGame(), { ...none, jump: true }, 1 / 60);
    expect(s.player.onGround).toBe(false);
    for (let i = 0; i < 120; i++) s = stepGame(s, none, 1 / 60);
    expect(s.player.onGround).toBe(true);
  });

  it('collects a star the player touches', () => {
    const start = newGame();
    const s = { ...start, player: { ...start.player, x: 290, y: start.stars[0].y } };
    const next = stepGame(s, none, 1 / 60);
    expect(next.score).toBe(1);
    expect(next.stars[0].got).toBe(true);
  });

  it('ends the game on an obstacle hit', () => {
    const start = newGame();
    const s = { ...start, player: { ...start.player, x: start.obstacles[0].x } };
    expect(stepGame(s, none, 1 / 60).over).toBe(true);
  });

  it('keeps the player inside the screen', () => {
    let s = newGame();
    for (let i = 0; i < 600; i++) s = stepGame(s, { ...none, left: true }, 1 / 60);
    expect(s.player.x).toBeGreaterThanOrEqual(0);
  });
});

describe('overlaps', () => {
  it('detects touching and separated boxes', () => {
    const a = { x: 0, y: 0, w: 10, h: 10 };
    expect(overlaps(a, { x: 5, y: 5, w: 10, h: 10 })).toBe(true);
    expect(overlaps(a, { x: 20, y: 0, w: 10, h: 10 })).toBe(false);
  });
});
