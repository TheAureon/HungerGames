# Emberwake

A last-one-standing survival game that runs in the browser. Sixteen lantern-headed castaways land on a volcanic island, the tide keeps rising, and the last flame lit wins. You play against 15 computer opponents. Every match makes a new island.

## Play

Open `dist/index.html` in a browser. It is one self-contained file.

## Change it

    npm install
    npm run build   # writes dist/index.html
    npm test        # builds, then plays the game in a headless browser (needs Playwright with Chromium)

- `src/world.js`: island, sea, sky, weather
- `src/items.js`: weapons, supplies, perks
- `src/game.js`: combat, opponents, tide, events. Match timing is in `TIDES` and `events`
- `src/main.js`, `src/index.html`: controls, camera, interface
- `src/audio.js`: synthesised sound
