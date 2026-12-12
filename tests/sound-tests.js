/* sound-tests.js — music and effects (WP8): when they play, when they must not, and their level.
 *
 *   node tests/sound-tests.js
 */
'use strict';
const { GAME, launch, openGame } = require('./browser');
const { loadDriver, checker } = require('./driver');
const { check, finish } = checker();
const phone = (width, height) => ({ viewport: { width, height }, hasTouch: true, isMobile: true });

async function main(){
  console.log('Testing ' + GAME);
  const browser = await launch();
  let page = await openGame(browser, phone(390, 844));
  const run = (fn, arg) => page.evaluate(fn, arg), wait = ms => page.waitForTimeout(ms);
  /* What a player would hear: is the sound running, is the tune being played, how many notes so far. */
  const listen = () => run(() => { window.HEARD = { tune: 0, effects: [] }; const real = window.note;
    window.note = (c, to, ...a) => { if (to === AUDIO.effects) HEARD.effects.push(a[1]); else HEARD.tune++; return real(c, to, ...a); }; });
  const state = () => run(() => AUDIO.ctx ? AUDIO.ctx.state : 'none');
  const tuneIn = async ms => { const a = await run(() => HEARD.tune); await wait(ms); return (await run(() => HEARD.tune)) - a; };

  console.log('\nStarting and stopping');
  await listen();
  check('nothing is created before the first run', await state(), 'none');
  await page.tap('#btnStart');
  check('the first-run cards are silent', [await state(), await tuneIn(300)], ['none', 0]);
  for (let i = 0; i < 3; i++) await page.tap('#btnCoach');
  await wait(150);
  check('"Empezar" starts the sound and the tune', [await state(), await tuneIn(1000) > 3], ['running', true]);
  check('inside the tap itself, as an iPhone needs', await run(() => { const real = window.AudioContext; let made = 0; AUDIO.ctx.close(); stopMusic(); AUDIO.ctx = null;
    window.AudioContext = function(){ made++; return new real(); }; document.getElementById('btnAgain').click(); const now = made; window.AudioContext = real; return now; }), 1);
  await wait(300); await page.tap('#btnPause'); await wait(150);
  check('pause: silent', [await state(), await tuneIn(500)], ['suspended', 0]);
  const step = await run(() => AUDIO.step); await page.tap('#btnResume'); await wait(300);
  check('"Continuar" goes on with the tune where it was', [await state(), await run(s => AUDIO.step >= s && AUDIO.step < s + 6, step)], ['running', true]);
  await run(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(150);
  check('another app on top: paused and silent', [await run(() => G.phase), await state(), await tuneIn(400)], ['paused', 'suspended', 0]);
  await run(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await wait(150);
  check('coming back: still silent until a tap', await state(), 'suspended');
  await page.tap('#btnResume'); await page.setViewportSize({ width: 844, height: 390 }); await wait(250);
  check('phone turned: silent', [await run(() => G.phase), await state()], ['paused', 'suspended']);
  await page.setViewportSize({ width: 390, height: 844 }); await wait(150); await page.tap('#btnResume'); await wait(200);
  check('then on again', await state(), 'running');
  await run(() => finish('over.time')); await wait(100);
  check('the run ends: the tune stops at once', await tuneIn(400), 0);
  await wait(1100);
  check('and then everything', await state(), 'suspended');
  await page.tap('#btnAgain'); await wait(200);
  check('"Jugar otra vez" starts the tune from the beginning', [await state(), await run(() => AUDIO.step > 0 && AUDIO.step < 6)], ['running', true]);
  await run(() => { finish('over.time'); Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }); await wait(100);
  check('leaving for WhatsApp right after a run: silent at once', await state(), 'suspended');
  await page.tap('#btnAgain'); await wait(100); await page.tap('#btnPause'); await page.tap('#btnHome'); await wait(100);
  check('home screen: silent', [await state(), await tuneIn(300)], ['suspended', 0]);
  await run(() => { restart(); finish('over.time'); restart(); }); await wait(1500);
  check('a new run straight after another is not cut off', [await state(), await tuneIn(500) > 1], ['running', true]);

  console.log('\nWhich sound');
  await run(() => { window.requestAnimationFrame = () => 0; }); await wait(50); await loadDriver(page);
  await run(() => { window.sounds = fn => { const all = [], real = window.playSounds; DUE.clear(); HEARD.effects = [];
    fn(() => { playSounds(); const got = HEARD.effects.splice(0).join(); if (got) all.push(got.split(',').length && Object.keys(EFFECTS).filter(k => got.includes(EFFECTS[k].map(x => x[1]).join())).join('+')); }); return all; }; });
  const hear = (fn, arg) => run(([src, arg]) => sounds(each => new Function('each', 'arg', '(' + src + ')(each, arg)')(each, arg)), [fn.toString(), arg]);
  check('a sign: a tick, then a point', await hear(each => { emptyRoad(30); addCue('lim40', 1200); simulate(() => { G.player.speed = 30; }, { seconds: 9, each }); }), ['tick', 'point']);
  check('a lost sign: a tick, then the low note', await hear(each => { emptyRoad(70); addCue('lim40', 1200); simulate(() => { G.player.speed = 70; }, { seconds: 5, each }); }), ['tick', 'lost']);
  check('a driving fault: the low note', await hear(each => { emptyRoad(40); simulate(null, { seconds: 1, each }); changeLane(1); each(); }), ['lost']);
  check('a crash on a hazard: the crash alone', await hear(each => { emptyRoad(60); addCue('stopped', 1100); simulate(() => { G.player.speed = 60; }, { seconds: 8, each }); each(); }), ['tick', 'crash']);
  check('the reckless driver: the double tick', (await hear(each => { emptyRoad(40); addCue('reckless', 1000); simulate(() => { G.player.speed = 40; }, { seconds: 12, each }); })), ['warn', 'point']);
  check('someone about to overtake: the double tick', await hear(each => { emptyRoad(40); startOvertake(); each(); }), ['warn']);
  check('ordinary cars: nothing', await hear(each => { emptyRoad(50); G.nextOncomingY = 0; let cars = 0; simulate(() => { G.player.speed = 50; }, { seconds: 8, each: () => { cars += G.traffic.length; each(); } }); if (!cars) throw new Error('no car came'); }), []);
  check('a replay: nothing', await hear(each => { emptyRoad(70); addCue('lim40', 900); simulate(() => { G.player.speed = 70; }, { seconds: 5 }); finish('over.time'); DUE.clear(); openReplay(); for (let i = 0; i < 200; i++) { lastFrame = 0; frame(40); each(); } closeReplay(); }), []);

  console.log('\nMute');
  await run(() => { restart(); pause(); }); await page.tap('#scPause [data-mute]'); await page.tap('#btnResume'); await wait(200);
  check('muted: no tune', [await state(), await tuneIn(400)], ['suspended', 0]);
  check('and no effects', await hear(each => { for (const n in EFFECTS) { sound(n); each(); } }), []);
  await page.tap('#btnPause'); await page.tap('#scPause [data-mute]'); await page.tap('#btnResume'); await wait(250);
  check('sound on again: the tune plays', [await state(), await tuneIn(400) > 0], ['running', true]);
  await page.tap('#btnPause'); await page.tap('#scPause [data-mute]'); await page.reload(); await listen(); await page.tap('#btnStart'); await wait(300);
  check('muted is remembered, and then no sound is even created', [await run(() => [MUTED, G.phase]), await state()], [[true, 'running'], 'none']);
  check('no script errors', page.problems, []);
  await page.context().close();

  console.log('\nWithout sound');
  for (const [what, breakIt] of [['a browser without sound', () => { delete window.AudioContext; delete window.webkitAudioContext; window.AudioContext = undefined; }],
    ['a browser that refuses it', () => { window.AudioContext = function(){ throw new Error('no'); }; }],
    ['one that never lets it start', () => { AudioContext.prototype.resume = () => Promise.reject(new Error('no')); }]]) {
    page = await openGame(browser, phone(390, 844)); await run(breakIt); await run(() => localStorage.setItem('roadsense.coached', '1')); await page.tap('#btnStart'); await wait(200);
    await run(() => { window.requestAnimationFrame = () => 0; }); await loadDriver(page);
    check(what + ': a whole run as always', [await run(() => { simulate(carefulDriver, { each: playSounds }); return [G.judged, pct()]; }), page.problems], [[50, 100], []]);
    await page.context().close();
  }

  console.log('\nThe sound itself');
  page = await openGame(browser); await run(() => { window.requestAnimationFrame = () => 0; });
  const heard = await run(async () => {
    const R = 22050, level = (d, a, z) => { let s = 0; a = a * R | 0; z = z * R | 0; for (let i = a; i < z; i++) s += d[i] * d[i]; return Math.sqrt(s / (z - a)); }, peak = d => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    const render = async (secs, fn) => { const c = new OfflineAudioContext(1, secs * R, R), m = c.createGain(), e = c.createGain(); m.gain.value = CONFIG.sound.music; e.gain.value = CONFIG.sound.effects; m.connect(c.destination); e.connect(c.destination); fn(c, m, e); return (await c.startRendering()).getChannelData(0); };
    const fx = (c, e, n, at) => { for (const [w, hz, s, l, v] of EFFECTS[n]) note(c, e, w, hz, at + s, l, v); }, loop = STEP * TUNE.length;
    const music = await render(loop * 2, (c, m) => { for (let i = 0; i < TUNE.length * 2; i++) musicStep(c, m, i, i * STEP); }), out = { loop, holes: 0, weak: [], long: [] };
    for (let t = 0; t < loop * 2 - 0.5; t += 0.05) if (level(music, t, t + 0.5) < 0.005) out.holes++;
    out.music = level(music, 0, loop);
    for (const n in EFFECTS) { const len = Math.max(...EFFECTS[n].map(x => x[2] + x[3])); if (level(await render(1.5, (c, m, e) => fx(c, e, n, 0)), 0, len) < out.music * 1.4) out.weak.push(n); if (len > 1.15) out.long.push(n); }
    out.peak = peak(await render(loop, (c, m, e) => { for (let i = 0; i < TUNE.length; i++) musicStep(c, m, i, i * STEP); for (let t = 0; t < loop - 1; t += 0.37) for (const n of ['warn', 'point', 'lost']) fx(c, e, n, t); }));
    return out; });
  check('the tune is about 30 s (' + heard.loop + '), in whole bars, with no hole, also where it repeats', [heard.loop >= 25 && heard.loop <= 35, await run(() => [TUNE.length, BARS.length * 8, TUNE.every(x => x >= 0 && x < 1100)]), heard.holes], [true, [128, 128, true], 0]);
  check('every effect stands out over it', heard.weak, []);
  check('and is over before the sound is switched off after a run', heard.long, []);
  check('nothing distorts, even with three effects at once (peak ' + heard.peak.toFixed(2) + ')', heard.peak < 1);
  check('notes do not pile up: at most 100 ms are ever waiting', await run(async () => { let live = 0, most = 0; const real = BaseAudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function(){ const o = real.call(this); live++; most = Math.max(most, live); o.addEventListener('ended', () => live--); return o; };
    MUTED = false; wakeSound(true); await new Promise(r => setTimeout(r, 4000)); const ran = AUDIO.step; stopMusic(); delete AudioContext.prototype.createOscillator; return [ran > 12, most <= 12]; }), [true, true]);
  check('after a long stall the tune goes on, without catching up all at once', await run(() => { wakeSound(true); AUDIO.at = AUDIO.ctx.currentTime - 60; const a = AUDIO.step; queueMusic(); const n = AUDIO.step - a; stopMusic(); return n; }), 1);
  check('no script errors', page.problems, []);
  await browser.close();
  finish();
}
main().catch(e => { console.error(e); process.exit(1); });
