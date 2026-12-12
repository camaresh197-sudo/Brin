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
so they never reach the browser.

1. Set your password on first start. If no password is saved yet, the server
   asks for one in the terminal: type it twice, nothing is echoed, and only a
   scrypt hash is saved to `data/auth.json`. You can also run
   `npm run set-password` at any time.

2. Start the server:

   ```bash
   export GROQ_API_KEY='your-groq-key'             # optional
   export OPENROUTER_API_KEY='your-openrouter-key' # optional fallback
   npm run serve      # builds dist/ and starts the server on port 8080
   ```

3. Set up email for password codes. The server emails a 6-digit code to you
   when you choose **Set or reset password by email** on the login screen.
   Set these environment variables before starting the server:

   ```bash
   export SMTP_HOST='smtp.gmail.com'
   export SMTP_PORT='465'
   export SMTP_USER='your.address@gmail.com'
   export SMTP_PASS='your-app-password'   # a Gmail app password, not your normal one
   export MAIL_TO='your.address@gmail.com'
   ```

   For Gmail, create the app password at myaccount.google.com under Security,
   which requires 2-Step Verification to be on. Codes expire after 10 minutes,
   allow five tries, and can be requested once a minute.

4. Optional: add a passkey so you can sign in with Face ID, a fingerprint, or
   your device PIN. Log in with your password, press **Add passkey**, and
   follow the device prompt. Passkeys are stored in `data/passkeys.json` as
   public keys only.

Passkeys are tied to the site address. For a real host, set `RP_ID` to the
domain (for example `brin.example.com`) and `ORIGIN` to the full HTTPS address
(for example `https://brin.example.com`) before adding passkeys. Passkeys
registered on `localhost` will not work on another address.

Groq is tried first; OpenRouter is used if Groq fails. Failed logins are
blocked for a minute after five tries. Sessions last seven days and are lost
when the server restarts. The server speaks plain HTTP, so put it behind HTTPS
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
