/* Second half of the art pipeline: measure each sprite from tools/extract_art.py, crop it to its
   drawing, and save it as an .svg file plus a manifest the game reads.
   Usage: node tools/measure_art.js <art.json> [contact-sheet.png] */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = path.join(__dirname, '..', 'games', 'little-empires', 'art');
(async () => {
  const sprites = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 1700 } });
  await p.setContent('<body style="margin:0;background:#6E8B3D"></body>');
  const manifest = {}; let sheet = '';
  for (const [name, s] of Object.entries(sprites)) {
    const inner = '<defs>' + s.defs.join('') + '</defs><g id="c">' + s.els.join('') + '</g>';
    let box;
    if (s.kind === 'scene' || s.kind === 'icon') { const v = s.vb.split(/\s+/).map(Number); box = { x: v[0], y: v[1], width: v[2], height: v[3] }; }
    else box = await p.evaluate(inner => { document.body.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="2000" viewBox="-600 -600 2000 2000">' + inner + '</svg>'; const r = document.getElementById('c').getBBox(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, inner);
    const pad = s.kind === 'scene' || s.kind === 'icon' ? 0 : 3, r2 = v => Math.round(v * 100) / 100;
    const x = r2(box.x - pad), y = r2(box.y - pad), w = r2(box.width + pad * 2), h = r2(box.height + pad * 2);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="' + x + ' ' + y + ' ' + w + ' ' + h + '"' + (s.kind === 'scene' ? ' preserveAspectRatio="xMidYMid slice"' : '') + '>' + inner + '</svg>';
    fs.writeFileSync(path.join(OUT, name + '.svg'), svg);
    const m = { x, y, w, h };
    if (s.slab) { const xs = s.slab.map(q => q[0]), ys = s.slab.map(q => q[1]); m.slab = { cx: r2((Math.min(...xs) + Math.max(...xs)) / 2), cy: r2((Math.min(...ys) + Math.max(...ys)) / 2), w: r2(Math.max(...xs) - Math.min(...xs)) }; }
    if (s.feet) m.feet = s.feet;
    if (s.shadows) { // trees and bushes stand where their trunk meets the ground, not where their shadow falls
      const r = await p.evaluate(inner => { document.body.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="2000" viewBox="-600 -600 2000 2000">' + inner + '</svg>'; const q = document.getElementById('c').getBBox(); return { x: q.x, y: q.y, width: q.width, height: q.height }; }, '<defs>' + s.defs.join('') + '</defs><g id="c">' + s.els.slice(s.shadows).join('') + '</g>');
      m.feet = [r2(r.x + r.width / 2), r2(r.y + r.height - 1)];
    }
    manifest[name] = m;
    if (s.kind !== 'scene') sheet += '<div style="display:inline-block;margin:4px;text-align:center;font:11px sans-serif;color:#fff"><img src="file://' + path.join(OUT, name + '.svg') + '" style="height:' + (s.kind === 'icon' ? 60 : s.kind === 'node' ? 90 : 150) + 'px;background:rgba(0,0,0,.15)"><br>' + name + '</div>';
  }
  fs.writeFileSync(path.join(OUT, 'manifest.js'), '/* Made by tools/measure_art.js. Where each sprite sits inside its .svg file. */\n(function (LE) { LE.artManifest = ' + JSON.stringify(manifest) + '; })(globalThis.LE = globalThis.LE || {});\n');
  if (process.argv[3]) { const f = path.join(require('os').tmpdir(), 'le-art-sheet.html'); fs.writeFileSync(f, '<body style="margin:0;background:#6E8B3D">' + sheet + '</body>'); await p.goto('file://' + f); await p.waitForTimeout(800); await p.screenshot({ path: process.argv[3], fullPage: true }); }
  await b.close();
  console.log(Object.keys(manifest).length, 'sprites,', fs.readdirSync(OUT).reduce((a, f) => a + fs.statSync(path.join(OUT, f)).size, 0), 'bytes');
})();
