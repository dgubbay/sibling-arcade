/* Little Empires sounds: short tones made in code (clangs, whooshes, a horn, a cheer). No sound files. */
(function (LE) {
  'use strict';
  const A = (LE.audio = { on: true, speak: false });
  let ac = null; const last = {};
  A.unlock = function () { try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; } };
  function tone(f0, f1, dur, type, vol, delay) {
    const t = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  const S = {
    tap: () => tone(620, 760, 0.06, 'triangle', 0.12),
    go: () => { tone(420, 560, 0.08, 'triangle', 0.12); },
    no: () => { tone(220, 160, 0.16, 'square', 0.08); },
    place: () => { tone(180, 120, 0.12, 'square', 0.1); tone(240, 150, 0.1, 'square', 0.08, 0.1); },
    done: () => { tone(523, 523, 0.1, 'triangle', 0.14); tone(659, 659, 0.1, 'triangle', 0.14, 0.1); tone(784, 784, 0.18, 'triangle', 0.14, 0.2); },
    unit: () => { tone(440, 660, 0.12, 'triangle', 0.12); },
    clang: () => { tone(1500 + Math.random() * 500, 700, 0.08, 'square', 0.035); },
    whoosh: () => { tone(900, 300, 0.12, 'sine', 0.04); },
    crumble: () => { tone(120, 50, 0.4, 'sawtooth', 0.1); },
    horn: () => { tone(196, 196, 0.5, 'sawtooth', 0.12); tone(261, 261, 0.7, 'sawtooth', 0.12, 0.45); },
    card: () => { tone(880, 1320, 0.14, 'sine', 0.1); tone(1320, 1760, 0.16, 'sine', 0.1, 0.12); },
    win: () => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.15, i * 0.16)); },
    lose: () => { [392, 349, 294].forEach((f, i) => tone(f, f * 0.97, 0.32, 'triangle', 0.12, i * 0.3)); }
  };
  A.play = function (name, gap) {
    if (!A.on || !ac) return;
    const now = performance.now(); if (gap && now - (last[name] || 0) < gap) return; last[name] = now;
    try { S[name](); } catch (e) { /* sound is a nice-to-have */ }
  };
  A.say = function (text) {
    if (!A.speak || !window.speechSynthesis) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 0.95; speechSynthesis.speak(u); } catch (e) { /* no voice on this device */ }
  };
})(globalThis.LE = globalThis.LE || {});
