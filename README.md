# Brin

A small browser app for brainstorming game ideas. Each idea combines five
parts: **genre, core mechanic, setting, twist and constraint**. Roll them all
at once, or reroll and lock individual parts to steer the idea.

Everything runs in the browser. There is no backend and no account.

All of the building blocks are original, generic phrases. Nothing here is
meant to recreate an existing game.

## Features

- Roll a full idea from five word lists.
- Reroll any single part, or lock parts you like and roll the rest.
- Copy the current idea as plain text.
- Save ideas to a board below the roll. Saved ideas stay in this browser
  (localStorage), can be loaded back into the roll, copied, removed, or cleared.

## Getting started

Requires Node.js 22.6 or newer (the server runs TypeScript directly).

```bash
npm install
npm run dev        # local dev server
npm test           # unit tests
npm run build      # type check and production build into dist/
```

## Running the password-protected app

The app runs behind a small Node server. The server holds your provider keys,
so they never reach the browser. Only the password you set can unlock it.

```bash
export APP_PASSWORD='choose-a-long-password'
export GROQ_API_KEY='your-groq-key'            # optional
export OPENROUTER_API_KEY='your-openrouter-key' # optional fallback
npm run serve      # builds dist/ and starts the server on port 8080
```

Groq is tried first; OpenRouter is used if Groq fails. Failed logins are
blocked for a minute after five tries. Sessions last seven days and are lost
when the server restarts. The server is plain HTTP, so put it behind HTTPS
before using it outside your own machine.

## Editing the ideas

Open `src/data.ts`. Each part is a list of strings under `options`. Add or
remove entries freely; the generator picks from whatever is there.

## Deployment

Pushes to `main` build the site and publish it to GitHub Pages through
`.github/workflows/deploy.yml`. GitHub Pages cannot run the server, so the
password-protected app needs its own host. In the repository settings, set
**Pages → Build and deployment → Source** to **GitHub Actions**.

The Vite base path is set from the repository name during the build, so the
site works at `https://<user>.github.io/<repo>/`.

## Project layout

```
src/
  data.ts         word lists for each part
  generator.ts    rolling, rerolling and locking logic (pure, tested)
  saved.ts        saved ideas board: add, remove, load and save to storage
  App.tsx         UI
  styles.css      styles, with light and dark themes
```
