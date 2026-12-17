# Sibling Arcade

A family arcade of mini games for tablets. It runs in the browser, installs to the home screen, and works without internet once installed.

## Games

| Game | Status |
| --- | --- |
| Little Empires: Age of Heroes | First playable version |
| Snow Sliders (sled runner) | Up next |
| Flap Flap! (tap-to-fly) | Planned |
| Slingshot Castle | Planned |
| Beat Jumper | Planned |
| Stick Kingdom | Planned |

## Install on a tablet

Open the site's web address once while online, then:

- **iPad:** in Safari, tap Share, then **Add to Home Screen**.
- **Android:** in Chrome, tap the menu, then **Install app**.

After that it opens full-screen from its icon and works offline.

## Change things

- **Players:** `js/players.js` holds the four names and avatar pictures.
- **Little Empires balance:** every cost, speed, unit and History Card is in `games/little-empires/js/data.js`.
- **After any change:** bump `VERSION` in `sw.js` so installed tablets pick up the new files.

## Run it on a computer

No build step. Serve the folder with any static web server, for example:

```bash
python3 -m http.server 8000
```

## Layout

- `index.html`, `css/`, `js/`: the arcade menu and player picker
- `games/little-empires/`: the strategy game (`data`, `map`, `sim`, `ai`, `render`, `audio`, `game`)
- `sw.js`, `manifest.webmanifest`, `icons/`: install and offline support
- `fonts/`: Fredoka and Caesar Dressing (SIL Open Font License)
