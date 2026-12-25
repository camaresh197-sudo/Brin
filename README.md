# Demiurge

An Android god game. You run a universe of planets: seed them, rule them, or break them.

**Install:** download [`release/demiurge.apk`](release/demiurge.apk) on an Android 8.0+ phone, open it, and allow
installs from your browser or file manager when asked. It works offline and asks for no permissions beyond vibration.

## How it plays

- **Four scales.** Universe, galaxy, star system, planet, plus a buildable city on every inhabited world.
  Tap to go in; the back button or a pinch goes out.
- **Climate decides life.** Temperature, water, air, toxins, radiation and fertility set one of eleven biomes. Each breeds
  its own plants, animals and people, drawn procedurally. Life adapts to slow change and dies to sudden change.
- **A decree per planet.** Free will, Nurture, Dominion (you place every building and set the focus) or Doom.
- **Three paths.** 44 powers across Creation, Dominion and Destruction. Using a path ranks it up and unlocks more.
- **Empires.** From the Atomic age, peoples meet, trade, ally, colonise and go to war. You can push them either way.
- **Disasters.** Fifteen kinds, from wildfires to a universe-wide entropy wave. Most give a warning: avert it, allow it, or
  amplify it for profit.
- **Currency.** Worlds pay *essence* for life, faith, tribute or suffering. Milestones pay *relics*, which buy permanent gifts.
  Timed power-ups cost essence, and comets are worth tapping.

## Development

Needs Node 20+, JDK 17+ and the Android SDK (`ANDROID_HOME`, platform 35).

```bash
npm install
npm run dev     # play in a browser
npm test        # simulation tests
npm run apk     # builds release/demiurge.apk
```

| Path | What it holds |
| --- | --- |
| `src/sim` | The whole simulation. Plain data in, plain data out, no rendering. Balance lives in `data.ts` |
| `src/render` | three.js views: shader planets, galaxies, city diorama, effects |
| `src/ui` | HUD, sheets and input |
| `android` | A small WebView shell with file saves, haptics and full-screen handling |

The APK is signed with the public key in `android/sideload.keystore`, so builds from this repo can update each other. Anyone
can sign with that key, so use a private one before publishing to a store.

## Credits

Icons from [game-icons.net](https://game-icons.net) by Lorc, Delapouite and contributors, CC BY 3.0. Fonts: Grenze Gotisch and
Alegreya Sans, SIL OFL. Rendering: three.js, MIT.
