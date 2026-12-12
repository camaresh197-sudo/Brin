# Code map

Brin is a game-idea brainstorming app. Each idea has five parts: genre,
mechanic, setting, twist, constraint. The frontend is React + Vite. A small
Node server adds a password-protected login and an AI generation endpoint.

## Top level

| Path | What it is |
| --- | --- |
| `index.html` | Vite entry page |
| `package.json` | Scripts: `dev`, `build`, `test`, `typecheck`, `start`, `serve` |
| `vite.config.ts` | Vite config; `BASE_PATH` is set for GitHub Pages |
| `tsconfig.json` | Type-checks `src/` and `vite.config.ts` only |
| `.github/workflows/deploy.yml` | Builds and publishes `dist/` to GitHub Pages on push to `main` |
| `scripts/sample-ideas.mjs` | Prints random ideas with no AI (uses the generator) |
| `data/` | Runtime files: `auth.json` (password hash), `passkeys.json`. Git-ignored |

## Frontend (`src/`)

| File | Role |
| --- | --- |
| `main.tsx` | Mounts `<Gate><App/></Gate>` |
| `App.tsx` | Main screen: five part cards (lock/reroll), roll, copy, save, saved board, generate design, playable demo |
| `Gate.tsx` | Login screen (password, passkey, email code reset), passkey adding, log out |
| `generator.ts` | Pure rolling, rerolling, locking, formatting (tested) |
| `data.ts` | Word lists for each part, with labels and hints |
| `saved.ts` | Saved-ideas board logic and localStorage storage (tested) |
| `clip.ts` | Colours and caption plan for an idea, from a hash of its words (tested) |
| `ClipPreview.tsx` | "Playable demo" canvas component |
| `game.ts` | Pure logic for the playable demo: player, obstacles, stars (tested) |
| `llm.ts` | `providerChain` and `chatWithFallback`: Groq first, then OpenRouter (tested) |
| `styles.css` | Styles, light and dark themes |

## Server (`server/`)

| File | Role |
| --- | --- |
| `main.ts` | Entry point. Reads env vars, asks for a password on first start, starts the HTTP server |
| `app.ts` | HTTP routes (below) and static file serving from `dist/` |
| `auth.ts` | Session store (7-day cookies), login rate limiter, cookie parsing (tested) |
| `password.ts` | scrypt password hashing and checking (tested) |
| `prompt-password.ts` | Terminal prompt for a new password on start (hidden input) |
| `set-password.ts` | `npm run set-password` command |
| `setup-code.ts` | Email code: 6 digits, 10-minute expiry, 5 tries, 1 send per minute (tested) |
| `mailer.ts` | Sends the code through SMTP (env vars `SMTP_*`, `MAIL_TO`) |
| `store.ts` | JSON file read and write helpers |
| `*.test.ts` | Vitest tests for the server |

## Server routes (`server/app.ts`)

| Method and path | Auth | Purpose |
| --- | --- | --- |
| GET `/api/session` | none | Returns `authenticated`, `hasPassword`, passkey count, providers |
| POST `/api/login` | none | Password login, sets session cookie |
| POST `/api/logout` | none | Ends the session |
| POST `/api/passkey/login/options` | none | WebAuthn sign-in challenge |
| POST `/api/passkey/login/verify` | none | Checks the passkey signature |
| POST `/api/passkey/register/options` | session | Challenge to add a passkey |
| POST `/api/passkey/register/verify` | session | Saves a new passkey |
| POST `/api/setup/send-code` | none | Emails a reset code (needs SMTP settings) |
| POST `/api/setup/confirm` | none | Checks the code and sets a new password; signs out all sessions |
| POST `/api/generate` | session | Sends an idea to the model fallback chain, returns a game design |

Login and reset are rate limited: 5 failures lock an IP for a minute.

## Environment variables (server)

| Name | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | Server port |
| `AUTH_FILE` | `data/auth.json` | Password hash file |
| `PASSKEYS_FILE` | `data/passkeys.json` | Passkey public keys |
| `RP_ID` | `localhost` | Domain passkeys belong to |
| `ORIGIN` | `http://localhost:PORT` | Full site address, used for passkeys |
| `STATIC_DIR` | `dist` | Folder of built frontend files |
| `GROQ_API_KEY` | none | Groq key (tried first) |
| `OPENROUTER_API_KEY` | none | OpenRouter key (fallback) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_TO` | none | Email for reset codes |

## Tests

`npm test` runs about 67 tests across `src/` and `server/`. Browser checks
were run by hand with Playwright (not part of the repo).
