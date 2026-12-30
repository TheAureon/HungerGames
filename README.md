# Emberwake

An original last-one-standing survival game that runs in the browser. Sixteen people are put ashore on a dark, drowned moor, each with a lantern on their belt, and the last flame lit wins. You play against 15 computer opponents. Every match makes a new moor.

Crouch in thickets to hide, follow footprints, shutter your lantern at night, and rest when nobody is near. Fog, storms, moor fires and thornbacks push people together. The ferry house is a place to try weapons and the bell trial before a match.

Each match opens with a ride up an old stone well on a wooden lift (`src/ascent.js`).

## Play

Open `dist/index.html` in a browser. It is one self-contained file.

## Change it

    npm install
    npm run build   # writes dist/index.html
    npm test        # builds, then plays the game in a headless browser (needs Playwright with Chromium)

- `src/world.js`: the moor and the ferry house, sky, weather
- `src/people.js`: characters, targets and beasts
- `src/items.js`: weapons, supplies, perks
- `src/game.js`: combat, stealth, opponents, hazards. Match timing is in `EVENTS`
- `src/main.js`, `src/index.html`: controls, camera, interface
- `src/audio.js`: synthesised sound
