/* scoring-tests.js — what earns a point, and what does not.
 *
 *   node tests/scoring-tests.js                        tests game-v2/index.html
 *   GAME=game/index.html node tests/scoring-tests.js   tests v1
 *
 * Loads the REAL game script out of the file named in GAME (relative to the repo
 * root) into a minimal stubbed DOM, places one cue in front of the car and drives
 * at it frame by frame with a scripted driver. No traffic, no other cues: each
 * case tests one decision.
 *
 * Written 2026-11-30 for the score-at-the-cue fix. Before it, a cue counted as
 * correct if the driver complied at ANY moment after the sign appeared — so
 * slowing for a 40 sign and passing it at 95, or moving into a pothole's lane
 * after the window opened, both scored.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const GAME = process.env.GAME || 'game-v2/index.html';
const HTML = path.resolve(__dirname, '..', GAME);
if (!fs.existsSync(HTML)) { console.error('Game file not found: ' + HTML); process.exit(1); }
const block = fs.readFileSync(HTML, 'utf8').match(/<script>([\s\S]*?)<\/script>/);
if (!block) { console.error('No inline <script> block in: ' + HTML); process.exit(1); }
const SRC = block[1];
console.log('Testing ' + GAME);

/* ---------- minimal browser stubs -------------------------------------- */
function makeEl() {
  const noop = () => {};
  const ctx2d = new Proxy({}, { get: (t, k) =>
    k === 'measureText' ? () => ({ width: 10 }) :
    (k === 'createLinearGradient' || k === 'createRadialGradient') ? () => ({ addColorStop: noop }) :
    k in t ? t[k] : noop, set: (t, k, v) => { t[k] = v; return true; } });
  const el = { dataset: {}, style: { setProperty: noop }, children: [], value: '',
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    addEventListener: noop, removeEventListener: noop, appendChild: c => c,
    setAttribute: noop, getAttribute: () => null, focus: noop, closest: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 540, height: 960 }),
    getContext: () => ctx2d, textContent: '', innerHTML: '', className: '' };
  return el;
}
const els = new Map();
const document = {
  getElementById: id => { if (!els.has(id)) els.set(id, makeEl()); return els.get(id); },
  createElement: makeEl, createTextNode: makeEl,
  querySelectorAll: () => [], querySelector: () => null,
  addEventListener: () => {}, hidden: false, body: makeEl(),
};
const win = {
  document, location: { search: '', pathname: '/game/', origin: 'https://example.invalid',
                        href: 'https://example.invalid/game/', protocol: 'https:' },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  WebSocket: class { constructor(){ setTimeout(() => this.onerror && this.onerror({}), 0); }
                     send(){} close(){} },
  TextEncoder, TextDecoder, URL, URLSearchParams, crypto: require('crypto').webcrypto,
  performance: { now: () => 0 }, devicePixelRatio: 1, innerWidth: 540, innerHeight: 960,
  requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
  matchMedia: q => ({ matches: false, media: q, addEventListener(){}, removeEventListener(){} }),
  navigator: {}, addEventListener: () => {}, setTimeout, clearTimeout, setInterval, clearInterval,
  console, Date, Math, JSON, BigInt, Uint8Array, Uint32Array, Uint8ClampedArray, Number, String,
  Object, Array, Map, Set, Promise, Error, RegExp, isNaN, parseInt, parseFloat,
};
win.window = win; win.globalThis = win; win.self = win; win.top = win;
const ctx = vm.createContext(win);
vm.runInContext(SRC, ctx, { filename: GAME + '<script>' });

/* ---------- the harness, run inside the game's own scope ---------------- */
vm.runInContext(`
  /* One cue, 1200px ahead, car at 80 km/h, no traffic. drive(G, cue, dist) is
     called every frame before update(); it is the scripted driver. */
  function __trial(id, drive, hazSlot){
    restart(); G.phase = 'running';
    const def = CUE_LIBRARY.find(d => d.id === id);
    G.cues = []; G.traffic = []; G.nextTrafficY = 1e9; G.nextOncomingY = 1e9;
    const cue = { def, n: 1, worldY: G.player.worldY + 1200, zoneEnd: null,
      boxStart: null, boxEnd: null, slot: def.kind === 'hazard' ? (hazSlot || 0) : null,
      state: 'pending', tOpen: 0, tSatisfied: -1, scored: false, entered: false,
      violated: false, stoppedInBox: false, runT: 0, runX: def.running ? 1 : 0 };
    G.cues.push(cue); G.cueIndex = CONFIG.totalCues - 1;   // nothing else spawns
    G.player.moved = true; G.player.speed = 80;
    for (let i = 0; i < 1200 && !cue.scored && G.phase === 'running'; i++) {
      drive(G, cue, cue.worldY - G.player.worldY);
      G.t += 1/60; update(1/60);
    }
    if (G.phase !== 'running') return { result: 'crash', why: G.crashed && G.crashed.reason };
    if (!cue.scored) return { result: 'unscored' };
    return G.lost.length ? { result: 'lost', why: G.lost[0].why } : { result: 'point' };
  }
  const __brakeTo = (G, v) => { G.player.speed = Math.max(v, G.player.speed - CONFIG.brake / 60); };
  const __open = c => c.state !== 'pending';
`, ctx);
const trial = (id, driverSrc, hazSlot) =>
  vm.runInContext(`__trial(${JSON.stringify(id)}, ${driverSrc}, ${hazSlot || 0})`, ctx);

/* ---------- results ---------------------------------------------------- */
let pass = 0, fail = 0;
function expect(name, got, result, why) {
  const ok = got.result === result && (why === undefined || got.why === why);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + ' — got ' + JSON.stringify(got)
         + ', want ' + JSON.stringify({ result, why })); }
}

console.log('\nSpeed signs are judged at the sign');
expect('slows to 35 for a 40 sign and holds it',
  trial('lim40', '(G,c,d) => { if (__open(c)) __brakeTo(G, 35); }'), 'point');
expect('slows to 35, then passes the 40 sign at 95',
  trial('lim40', '(G,c,d) => { if (__open(c)) { if (d > 250) __brakeTo(G, 35); else G.player.speed = 95; } }'),
  'lost', 'still above 40 km/h at the sign');
expect('ignores the 40 sign at 80',
  trial('lim40', '(G,c,d) => {}'), 'lost', 'still above 40 km/h at the sign');

console.log('\nVehicle controls');
expect('switches the lights on for the tunnel',
  trial('tunnel', '(G,c,d) => { if (c.state === "open" && !G.controls.lights) press("lights"); }'), 'point');
expect('presses nothing for the tunnel',
  trial('tunnel', '(G,c,d) => {}'), 'lost', 'the right control was not used in time');

console.log('\nLane hazards: where you are when you reach them');
expect('pothole in your lane, steers round it',
  trial('pothole', '(G,c,d) => { if (d < 400 && G.player.slot === 0) changeLane(1); }', 0), 'point');
expect('pothole in your lane, drives into it',
  trial('pothole', '(G,c,d) => {}', 0), 'lost', 'drove into it');
expect('pothole in the other lane, then moves into it',
  trial('pothole', '(G,c,d) => { if (d < 200 && G.player.slot === 0) changeLane(1); }', 1),
  'lost', 'drove into it');
expect('cones in your lane, moves over',
  trial('cones', '(G,c,d) => { if (d < 400 && G.player.slot === 0) changeLane(1); }', 0), 'point');
expect('stopped car in your lane, moves over',
  trial('stopped', '(G,c,d) => { if (d < 400 && G.player.slot === 0) changeLane(1); }', 0), 'point');
expect('stopped car in the other lane, swerves into it at 80',
  trial('stopped', '(G,c,d) => { if (d < 150 && G.player.slot === 0) changeLane(1); }', 1),
  'crash', 'Hit a stopped vehicle');

console.log('\nPeople: slow to 30 and do not touch them');
expect('person: brakes to 28 and moves over',
  trial('pedestrian', '(G,c,d) => { if (__open(c)) __brakeTo(G, 28); if (d < 300 && G.player.slot === 0) changeLane(1); }', 0),
  'point');
expect('person: brakes to 28 but rolls into them',
  trial('pedestrian', '(G,c,d) => { if (__open(c)) __brakeTo(G, 28); }', 0), 'lost', 'drove into it');
expect('person: swerves round at 80',
  trial('pedestrian', '(G,c,d) => { if (d < 400 && G.player.slot === 0) changeLane(1); }', 0),
  'lost', 'still above 30 km/h when you reached them');
expect('person: drives into them at 80',
  trial('pedestrian', '(G,c,d) => {}', 0), 'crash', 'Hit a pedestrian');
expect('child: brakes to 28',
  trial('child', '(G,c,d) => { if (__open(c)) __brakeTo(G, 28); }'), 'point');
expect('child: keeps 80',
  trial('child', '(G,c,d) => {}'), 'lost', 'still above 30 km/h when you reached them');

console.log('\n' + '='.repeat(62) + '\n  ' + pass + ' passed, ' + fail + ' failed\n' + '='.repeat(62));
process.exit(fail ? 1 : 0);
