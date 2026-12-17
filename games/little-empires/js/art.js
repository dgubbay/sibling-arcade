/* Loads the illustrated artwork (the .svg files in ../art) before a match starts. */
(function (LE) {
  'use strict';
  const A = (LE.art = { img: {}, ready: false, base: 'games/little-empires/art/' });
  let pending = null;
  A.load = function (onProgress) {
    if (pending) return pending;
    const names = Object.keys(LE.artManifest); let done = 0;
    pending = Promise.all(names.map(name => new Promise(resolve => {
      const im = new Image();
      im.onload = im.onerror = () => { done++; if (onProgress) onProgress(done / names.length); resolve(); };
      im.src = A.base + name + '.svg'; A.img[name] = im;
    }))).then(() => { A.ready = true; });
    return pending;
  };
  A.has = function (name) { const im = A.img[name]; return !!(im && im.complete && im.naturalWidth); };
  A.url = function (name) { return A.base + name + '.svg'; };
})(globalThis.LE = globalThis.LE || {});
