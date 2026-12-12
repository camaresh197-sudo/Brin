# Agent instructions

Read this before changing anything in this repo.

## File reading

- **Files over 40 KB: use grep, not a full read.** Search with `grep -n` or the
  Grep tool for the symbol or text you need, then read only the lines around
  it with an offset and limit. Do not load a large file whole.
- Check size first with `wc -c <file>` when unsure.

## Commands

- `npm install` once after cloning.
- `npm run typecheck`, `npm test`, `npm run build`: run all three before committing.
- `npm run serve`: build and start the password-protected server (port 8080).
  The first start asks for a password in the terminal if none is saved.
- `npm run dev`: Vite dev server for the frontend only (no login, no API).

## Working rules

- Keep the game-idea word lists (`src/data.ts`) generic. Nothing here should
  recreate an existing game.
- Never commit secrets: `data/`, `.env*`, API keys, or app passwords. `data/`
  is git-ignored, keep it that way.
- Provider keys belong in environment variables on the server, never in
  frontend code or in the repo.
- Node 22.6+ is required: the server runs `.ts` files directly with
  `--experimental-strip-types`. Keep server imports ending in `.ts`.
- Server modules must not use TypeScript parameter properties (for example
  `constructor(private x)`) or enums, because the type stripper cannot run them.
- The GitHub Pages workflow publishes only static files. It cannot run the
  server, so do not treat it as the production host for the login app.
- Commit and push to `claude/inspiring-carson-cgggvo` only. Do not open a pull
  request unless asked.
