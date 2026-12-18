# Sibling Arcade: handoff to a new session

Paste or attach this file at the start of a new Claude Code session to carry on the work. Also attach the Little Empires spec (`Little_Empires_Age_of_Heroes — game spec.docx`); it is not in the repo.

## What this project is

A kids' arcade for tablets, built as an installable, offline web app (no app store). Four players modelled on the owner's kids (Elle, Aiden, Liv, Zoe) can play any of the mini games. The owner is not a programmer: explain things in plain language and do the technical steps for them where possible.

- Repo: `dgubbay/sibling-arcade` on GitHub, branch `main`. Public since 17 December 2026, with GitHub Pages on.
- Web address: https://dgubbay.github.io/sibling-arcade/
- Plain HTML, CSS and JavaScript. No build step, no dependencies. Serve the folder with any static server (`python3 -m http.server 8000`).

## First jobs for the new session

The owner has approved making the repo public with the kids' real first names and avatars in it. Jobs 1 to 4 are done (17 December 2026). Job 5 is still open:

1. Clone `dgubbay/sibling-arcade`.
2. Make the repo public.
3. Turn on GitHub Pages: deploy from branch `main`, folder `/ (root)`.
4. Check that https://dgubbay.github.io/sibling-arcade/ loads and that Little Empires starts.
5. Check the offline install, which has never been tested: confirm the service worker (`sw.js`) registers on the live site and the app opens with the network off. Then give the owner the tablet steps (iPad: Safari, Share, Add to Home Screen. Android: Chrome, menu, Install app).

## What exists

- **Arcade home page design:** `index.html` follows the "Sibling Arcade" design canvas (Claude Design artifact `96afe8da-7d6a-42e8-a750-b6bedd4abac3`, boards "Arcade home" and "Who is playing"). Its layout and colours are inline in the markup, as on the canvas; `css/arcade.css` holds fonts and hover states; `js/arcade.js` fills in the players from `js/players.js`. Game tiles are static markup: to make a new game playable, add `data-game="<id>"` and a Play button to its tile and list its files in `GAMES` in `js/arcade.js`.
- **Arcade shell** (`index.html`, `css/arcade.css`, `js/arcade.js`, `js/players.js`): player picker, then a game menu. Each game's files load only when it is opened. A game registers itself as `window.ArcadeGames[id] = { start(rootElement, ctx), stop() }`, where `ctx` gives `player`, `store` (safe localStorage wrapper) and `exit()`.
- **Offline support** (`sw.js`, `manifest.webmanifest`, `icons/`): the service worker caches a fixed list of files. When any file is added or changed, update the `FILES` list and bump `VERSION` in `sw.js`, or installed tablets will not get the change.
- **Little Empires: Age of Heroes** (`games/little-empires/`), first playable version:
  - `js/data.js`: every cost, stat, unit, building, upgrade and History Card. Balance changes go here only.
  - `js/map.js`: Plains of Thessaly generator and A* pathfinding.
  - `js/sim.js`: the whole simulation, with no drawing code. Game state is plain JSON, so it also runs in Node for testing.
  - `js/ai.js`: computer opponents (Recruit and Soldier).
  - `js/render.js`: isometric drawing, fog of war, minimap. Walls are drawn in code; everything else is stamped from the art files.
  - `js/art-units.js`, `js/art-buildings.js`, `js/art-world.js`, `art/`: soldiers, buildings, scenery and screen pictures taken from the owner's "Little Empires: Age of Heroes" design canvas (bronze and obsidian look). The canvas also shows things the game does not have yet (ships, siege, Empire Era, monuments, two more maps, tutorial, battle briefings).
  - `js/audio.js`: synthesized sound effects and optional read-aloud.
  - `js/game.js`: screens, on-screen panels, touch and mouse input, advisor, History Book, end screen.
  - `css/game.css`: styles. Cinzel for titles, Barlow Condensed for labels and numbers, Barlow for reading.
  - Team banners follow the design: Greeks blue circle, Romans red square, Macedon gold star, green triangle for a repeated nation (`D.palette` in `data.js`). The Scout Rider borrows a light cavalry drawing, the Blacksmith borrows the Siege Workshop drawing, and buildings look the same in both eras.

### Little Empires: what works

Plains of Thessaly map; three nations (Greeks, Romans, Macedonians) with Village and City era units; five resources; houses, farms, granary, lumber and mine camps, barracks, watchtower, palisade, market, archery range, stable, blacksmith, school, healer's house, stone wall, extra government seat; upgrades; counter triangle; capture of government seats; Conquest victory; 1 to 3 computer rivals; fog of war; minimap; Idle Workers and Rally Army buttons; pause; three speeds; autosave (one slot per player); attack warnings; advisor hints; History Cards and History Book.

### Little Empires: known gaps against the spec

- The four voiced tutorial missions (phase 1 in the spec). Advisor hints stand in for them.
- Docks, ships, fishing, roads, wells, bridges, animal pen, allied computer teams, three save slots, build-helper outlines.
- Phase 2 content: Empire Era, elite and siege units, the other two maps, General and Legend difficulty, Monument and Timer victories.
- Simplifications: deer stand still; farms reseed for free; a player's own units walk through their own walls (no gates); the peace timer only holds back the computer.
- Gather rates are 30% above the spec's starting values (`tuning.gatherScale` in `data.js`).

## The five small games

All five have a starting version, built on `games/kit/kit.js` (ArcadeKit: canvas, frame loop, touch and keyboard input, sounds, the player's face, score bar, start and game-over cards, best score per player). Each game is one file, `games/<id>/game.js`, and registers `window.ArcadeGames[<id>]`. They are original games in their genres, not copies of existing ones; keep it that way.

| Game | File | How it plays |
| --- | --- | --- |
| Snow Sliders | `games/snow-sliders/game.js` | Three lanes; tap sides to steer, swipe up to hop logs; speeds up |
| Flap Flap! | `games/flap-flap/game.js` | Tap to flap between crystal spires; gaps narrow slowly |
| Slingshot Castle | `games/slingshot-castle/game.js` | Drag the sling; bring the flag block under the gold line in four shots; castles grow each level. Uses the bundled `matter.min.js` |
| Beat Jumper | `games/beat-jumper/game.js` | Auto-runner; obstacles sit on drum beats; hold to keep jumping |
| Stick Kingdom | `games/stick-kingdom/game.js` | Buy Bonkers, Slingers, Shields and Miners; knock down the red castle; tougher each kingdom |

To add a game: write `games/<id>/game.js`, list it in `GAMES` in `js/arcade.js` (the tile in `index.html` is matched by its title through `TITLES`), and add its files to `sw.js`.

Ideas not built yet: more obstacle types and scenery in each, difficulty choices for the youngest player, music in the games other than Beat Jumper, and picking any of the four kids as extra characters inside a game.

## Things the owner still needs to confirm

- **Avatar names are a guess.** The uploaded pictures were only numbered. Current mapping: the boy is Aiden, the girl with the bow is Elle, the girl in the pink shirt is Liv, the toddler is Zoe. Fix in `js/players.js` and by swapping files in `avatars/` if wrong.
- **Names.** "Sibling Arcade" and the five game titles are working titles.

## How it was tested

- Headless matches in Node (computer against computer) to check the simulation, save and load.
- Playwright at tablet size (1180 x 820, touch): pick a player, start a match, gather, place a house, train workers, fast-forward a match. No errors.
- Not tested: a real iPad or Android tablet, the offline install, portrait and phone-sized layouts.

## Design rules to keep

- Ages 8 to 12, reading level around grade 3 to 4. Touch targets at least 48 px.
- No ads, purchases, accounts, chat or data collection. No blood, gore or religion in Little Empires.
- Everything must work offline: no CDN links, fonts are bundled in `fonts/`.
- Commit messages and pushes only when the owner asks.
