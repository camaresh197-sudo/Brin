import { useEffect, useRef, useState } from 'react';
import type { Idea } from './generator';
import { planClip } from './clip';
import { WORLD, inputFromKeys, newGame, stepGame, type GameState } from './game';

/** A short playable demo styled with the idea's colours and captions. */
export default function ClipPreview({ idea }: { idea: Idea }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [running, setRunning] = useState(false);
  const [game, setGame] = useState<GameState>(newGame);
  const keys = useRef(new Set<string>());

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
      keys.current.add(e.key);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setGame((prev) => {
        const next = stepGame(prev, inputFromKeys(keys.current), dt);
        if (next.over) setRunning(false);
        return next;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const plan = planClip(idea);
    ctx.fillStyle = plan.bg;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.fillStyle = plan.fg;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(0, WORLD.height - 80, WORLD.width, 80);
    ctx.globalAlpha = 1;
    ctx.fillStyle = plan.accent;
    for (const o of game.obstacles) ctx.fillRect(o.x, o.y, o.w, o.h);
    for (const s of game.stars) {
      if (!s.got) {
        ctx.beginPath();
        ctx.arc(s.x + 12, s.y + 12, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = plan.fg;
    ctx.fillRect(game.player.x, game.player.y, game.player.w, game.player.h);

    ctx.fillStyle = plan.fg;
    ctx.font = '600 28px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Stars ${game.score}`, 24, 44);
    ctx.textAlign = 'center';
    ctx.font = '500 22px system-ui, sans-serif';
    ctx.fillText(`${idea.genre}: ${idea.twist}`, WORLD.width / 2, 44);
    if (game.over || !running) {
      ctx.font = '600 36px system-ui, sans-serif';
      ctx.fillText(game.over ? `Hit! ${game.score} stars. Press Play to retry` : 'Press Play, then arrows and space', WORLD.width / 2, WORLD.height / 2);
    }
  }, [game, idea, running]);

  // Touch buttons hold the same keys the keyboard uses.
  const hold = (key: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      keys.current.add(key);
    },
    onPointerUp: () => keys.current.delete(key),
    onPointerLeave: () => keys.current.delete(key),
    onPointerCancel: () => keys.current.delete(key),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const play = () => {
    setGame(newGame());
    setRunning(true);
  };

  return (
    <section className="clip" aria-labelledby="clip-heading">
      <div className="saved-head">
        <h2 id="clip-heading">Playable demo</h2>
        <button type="button" className="ghost" onClick={play} disabled={running}>
          {running ? 'Playing…' : 'Play'}
        </button>
      </div>
      <canvas ref={canvasRef} width={WORLD.width} height={WORLD.height} className="clip-canvas" tabIndex={0} aria-label="Playable demo" />
      <div className="touch-controls" aria-label="Touch controls">
        <button type="button" className="touch-btn" aria-label="Move left" {...hold('ArrowLeft')}>
          ◀
        </button>
        <button type="button" className="touch-btn" aria-label="Jump" {...hold(' ')}>
          Jump
        </button>
        <button type="button" className="touch-btn" aria-label="Move right" {...hold('ArrowRight')}>
          ▶
        </button>
      </div>
    </section>
  );
}
