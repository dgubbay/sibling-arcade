# Sibling Arcade: handoff to a new session

Paste or attach this file at the start of a new Claude Code session to carry on the work. Also attach the Little Empires spec (`Little_Empires_Age_of_Heroes — game spec.docx`); it is not in the repo.

## What this project is

A kids' arcade for tablets, built as an installable, offline web app (no app store). Four players modelled on the owner's kids (Elle, Aiden, Liv, Zoe) can play any of the mini games. The owner is not a programmer: explain things in plain language and do the technical steps for them where possible.

- Repo: `dgubbay/sibling-arcade` on GitHub, branch `main`. Private at the time of writing.
- Intended web address: https://dgubbay.github.io/sibling-arcade/
- Plain HTML, CSS and JavaScript. No build step, no dependencies. Serve the folder with any static server (`python3 -m http.server 8000`).

## First jobs for the new session

The owner has approved making the repo public with the kids' real first names and avatars in it. The previous (cloud) session could not change repository settings, so these are still open:

1. Clone `dgubbay/sibling-arcade`.
2. Make the repo public.
3. Turn on GitHub Pages: deploy from branch `main`, folder `/ (root)`.
4. Check that https://dgubbay.github.io/sibling-arcade/ loads and that Little Empires starts.
5. Check the offline install, which has never been tested: confirm the service worker (`sw.js`) registers on the live site and the app opens with the network off. Then give the owner the tablet steps (iPad: Safari, Share, Add to Home Screen. Android: Chrome, menu, Install app).

## What exists

- **Arcade shell** (`index.html`, `css/arcade.css`, `js/arcade.js`, `js/players.js`): player picker, then a game menu. Each game's files load only when it is opened. A game registers itself as `window.ArcadeGames[id] = { start(rootElement, ctx), stop() }`, where `ctx` gives `player`, `store` (safe localStorage wrapper) and `exit()`.
- **Offline support** (`sw.js`, `manifest.webmanifest`, `icons/`): the service worker caches a fixed list of files. When any file is added or changed, update the `FILES` list and bump `VERSION` in `sw.js`, or installed tablets will not get the change.
- **Little Empires: Age of Heroes** (`games/little-empires/`), first playable version:
  - `js/data.js`: every cost, stat, unit, building, upgrade and History Card. Balance changes go here only.
  - `js/map.js`: Plains of Thessaly generator and A* pathfinding.
  - `js/sim.js`: the whole simulation, with no drawing code. Game state is plain JSON, so it also runs in Node for testing.
  - `js/ai.js`: computer opponents (Recruit and Soldier).
  - `js/render.js`: isometric drawing, all art drawn in code, fog of war, minimap.
  - `js/audio.js`: synthesized sound effects and optional read-aloud.
  - `js/game.js`: screens, on-screen panels, touch and mouse input, advisor, History Book, end screen.
  - `css/game.css`: styles.

### Little Empires: look and artwork

The game follows the "bronze and obsidian" design canvas (Claude Design artifact `99c6b9ca-1a33-441c-a26c-adfe05f12bf4`, 19 boards: style sheet, rosters, buildings, landscape, screens).

- Colours, type and components come from the canvas's style sheet board and live as tokens at the top of `css/game.css`. Fonts (Cinzel, Barlow, Barlow Condensed) are bundled in `fonts/`.
- Buildings, soldiers, the worker, trees, rocks, deer, banners, resource icons and the title and victory scenes are the canvas's own SVG drawings, saved in `games/little-empires/art/`. `js/art.js` loads them; `js/render.js` draws each once into a cached canvas.
- To rebuild the artwork after the canvas changes: download the boards (`project/*.dc.html`) to a folder, then run `python3 tools/extract_art.py <folder> art.json` and `node tools/measure_art.js art.json sheet.png`. The second command also writes a contact sheet to check by eye.
- Banners follow the nation (Greeks blue circle, Romans red square, Macedon gold star). A repeated nation gets the green triangle, then spare colours. Every unit stands on a disc in its team colour.
- Not in the canvas, so still drawn in code: Blacksmith, Wooden Palisade and single Stone Wall pieces. The canvas has no Scout Rider either; scouts use their nation's cavalry drawing.
- Designed but not built yet: the Tutorial, Battle Briefing, the History Book's open-book layout with rivalries, battles and quizzes, three save slots, and the Aegean Isles and Mountain Passes maps.

### Little Empires: what works

Plains of Thessaly map; three nations (Greeks, Romans, Macedonians) with Village and City era units; five resources; houses, farms, granary, lumber and mine camps, barracks, watchtower, palisade, market, archery range, stable, blacksmith, school, healer's house, stone wall, extra government seat; upgrades; counter triangle; capture of government seats; Conquest victory; 1 to 3 computer rivals; fog of war; minimap; Idle Workers and Rally Army buttons; pause; three speeds; autosave (one slot per player); attack warnings; advisor hints; History Cards and History Book.

### Little Empires: known gaps against the spec

- The four voiced tutorial missions (phase 1 in the spec). Advisor hints stand in for them.
- Docks, ships, fishing, roads, wells, bridges, animal pen, allied computer teams, three save slots, build-helper outlines.
- Phase 2 content: Empire Era, elite and siege units, the other two maps, General and Legend difficulty, Monument and Timer victories.
- Simplifications: deer stand still; farms reseed for free; a player's own units walk through their own walls (no gates); the peace timer only holds back the computer.
- Gather rates are 30% above the spec's starting values (`tuning.gatherScale` in `data.js`).

## Games still to build

The menu has "coming soon" tiles for five more games. The owner asked for games like Flappy Bird, Angry Birds, Geometry Dash, Stick War and a sled runner. These must be original games in the same genre, not copies of the existing ones (no copied names, characters, art, music or levels). Working titles in the menu:

| Tile | Genre | Notes |
| --- | --- | --- |
| Snow Sliders | Endless sled runner | The owner wants this one next |
| Flap Flap! | Tap-to-fly through gaps | |
| Slingshot Castle | Slingshot physics, knock towers down | |
| Beat Jumper | Rhythm auto-runner, jump over spikes | |
| Stick Kingdom | Stick-figure army battles | Kid-friendly, no blood |

The player's avatar should appear as the playable character in each game where that makes sense.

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
