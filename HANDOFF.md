# Handoff

## What the app is

Brin is a game-idea brainstorming app. Five parts (genre, mechanic, setting,
twist, constraint) make an idea. Users roll, lock, reroll, save, and copy
ideas, see a playable demo, and generate a game design with a free model.
Read `CODEMAP.md` for the file layout and `AGENTS.md` for working rules.

## Current state (branch `claude/inspiring-carson-cgggvo`)

- Frontend: working. Roll, lock/reroll, copy, saved-ideas board (localStorage),
  playable demo (generic game, not based on the mechanic), and generate button.
- Server: working locally. Password login (scrypt hash, set on first start or
  by `npm run set-password`), passkey sign-in and adding, email code reset,
  model fallback Groq then OpenRouter.
- Tests: all passing (`npm test`, `npm run typecheck`, `npm run build`).

## Verified

- Password set on start, saved as a hash, no plain text in the file.
- Login, lockout, sessions, and generate route: server tests and a live run.
- Generate: one real call to Groq returned a design (Groq key via sandbox proxy).
- Passkeys: browser run with a virtual authenticator (add, log out, sign in).
- Email reset screen: the "email not set up" message is shown.

## Not verified / open

- **Email codes never sent.** No SMTP account is configured. The Gmail
  connector exists only in the chat session, not on the server. Needs an app
  password and the `SMTP_*` / `MAIL_TO` variables.
- **Real device passkeys** not tested (only the virtual authenticator).
- **Playable demo ignores the idea's mechanic.** Only colours and captions
  change. Making the game follow the idea needs either tagged rules for each
  word-list entry (no tokens) or a model to write the game per idea (tokens).
  Not decided.
- **Generated design is shown as text only.** Turning it into a playable game
  is not built.
- **Hosting.** The server has no production host yet. GitHub Pages cannot run
  it. The workflow still publishes on push to `main`, which would put a static
  copy with a non-working login online. Decide on a host and whether to keep
  the Pages workflow.
- **Sessions and rate limits are in memory.** Restarting the server signs
  everyone out and resets lockouts.
- **Passkeys are tied to `RP_ID` / `ORIGIN`.** Set both before adding passkeys
  on a real domain.

## Next steps (suggested order)

1. Decide hosting, then set `RP_ID`, `ORIGIN`, `GROQ_API_KEY`,
   `OPENROUTER_API_KEY`, and the `SMTP_*` variables there.
2. Set up the SMTP app password and confirm an email reset arrives.
3. Decide how the playable demo should follow the idea (tagged rules or
   per-idea model output) and build that.
4. Turn the generated design into something playable, if wanted.

## How to run locally

```bash
npm install
npm run serve       # asks for a password the first time, then serves on :8080
```
