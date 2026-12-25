# Gallows Hand

A roguelike poker game for Android. Every poker hand you play is an attack, and every enemy plays back.

## Install

1. Download [`release/gallows-hand.apk`](release/gallows-hand.apk) to your phone.
2. Open it. Android will ask you to allow installs from your browser or file app.
3. Play. It works offline and asks for no permissions except vibration.

Needs Android 8.0 or newer.

## How to play

- Tap up to five cards, then **Play hand**. The line above your cards shows exactly what the hand will do.
- Bad cards? **Discard** them and draw new ones, twice a turn.
- The enemy acts after every hand you play. Its next move is always shown above it.
- Damage is the value of the hand plus the value of each scoring card.
- Suits matter: ♠ adds 4 damage, ♥ heals 1, ♣ gives 3 guard, ♦ pays 1 gold.
- Enemies have house rules, such as halving the damage of small hands or sealing your cards. Read them.

Between fights you pick a route through three acts, each ending in a boss. On the way you collect charms, tonics and marked cards, and train the hands you like. Death ends the run. Bosses unlock three more players, and winning unlocks higher stakes.

## Develop

```
npm install
npm run dev      # play in a browser
npm test         # rules and balance
npm run apk      # build release/gallows-hand.apk (needs JDK 17+ and the Android SDK)
```

- `src/game/`: the rules and all content, with no dependence on the screen
- `src/ui/`: the interface
- `android/`: a small native shell that hosts the game
- `tests/bot.ts`: an automatic player used to check balance

`android/sideload.keystore` is a public key, kept here so new builds can update an installed copy. Use your own private key for a store release.

## Credits

Icons from [game-icons.net](https://game-icons.net) by Lorc, Delapouite and contributors, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Fonts: Rye and Zilla Slab, SIL Open Font License.
