/* extras-tests.js — rain runs, the night drive and the replay of the worst moment (WP7).
 *
 *   node tests/extras-tests.js
 */
'use strict';
const fs = require('fs');
const { GAME, FILE, launch, openGame } = require('./browser');
const { loadDriver, checker } = require('./driver');
const { check, finish } = checker();

const phone = (width, height) => ({ viewport: { width, height }, hasTouch: true, isMobile: true });
const freeze = page => page.evaluate(() => { window.requestAnimationFrame = () => 0; return document.fonts.ready; });

async function main(){
  console.log('Testing ' + GAME);
  const html = fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');
  const browser = await launch();
  let page = await openGame(browser, phone(390, 844)); await freeze(page); await loadDriver(page);
  const run = (fn, arg) => page.evaluate(fn, arg);
  /* A road of its own kind: 'rain', 'night' or 'dry', already under way. */
  await run(() => { window.road = (kind, speed = 50) => { emptyRoad(speed); G.rainRun = kind === 'rain'; G.nightRun = kind === 'night'; G.env.rain = G.rainRun ? 1 : 0; }; });

  console.log('\nChoosing the run');
  check('rain in 25% of runs is the setting', /rainChance: 0\.25,/.test(html));
  const chance = await run(() => {
    const count = n => { let rain = 0, night = 0; for (let i = 0; i < n; i++) { restart(); rain += G.rainRun; night += G.nightRun; } return [rain, night]; };
    const kept = SESSIONS; CONFIG.rainChance = 0.25; SESSIONS = [];
    const first = count(300); SESSIONS = [{}]; const later = count(1000); NIGHT.on = true; const dark = count(300);
    NIGHT.on = false; CONFIG.rainChance = 0; SESSIONS = kept; return { first, later, dark };
  });
  check('about one run in four is rainy (' + chance.later[0] + ' of 1000), and none is a night run by itself', [chance.later[0] >= 200 && chance.later[0] <= 300, chance.later[1]], [true, 0]);
  check("a phone's first run is always dry", chance.first, [0, 0]);
  check('it never rains on a night run', chance.dark, [0, 300]);
  check('cues left out: rain, slippery road and the 80 sign in rain; only the 80 sign at night', await run(() => ['dry', 'rain', 'night'].map(kind => {
    road(kind); const bag = new Set(freshBag().map(d => d.id)); return BAG_CUES.map(d => d.id).filter(id => !bag.has(id)).sort().join(' '); })), ['', 'lim80 rain slippery', 'lim80']);
  check('the same in real runs, from the first cue on', await run(() => {
    const bad = []; CONFIG.rainChance = 1; SESSIONS.push({});
    for (let i = 0; i < 40; i++) { restart(); const ids = G.cues.map(c => c.def.id); if (!G.rainRun || ids.some(id => ['rain', 'slippery', 'lim80'].includes(id))) bad.push(ids.join()); }
    CONFIG.rainChance = 0; SESSIONS.pop(); return bad; }), []);

  console.log('\nControls and brakes');
  const on = (kind, what) => run(([kind, what]) => { road(kind); G.t = 1; press(what); let off = null;
    simulate(() => { G.player.speed = 50; }, { seconds: 300, each: () => { if (off === null && !G.controls[what]) off = Math.round(G.t - 1); } }); return off; }, [kind, what]);
  check('rain: the wipers are still on after 300 s', await on('rain', 'wipers'), null);
  check('rain: so are the lights, if you switch them on', await on('rain', 'lights'), null);
  check('night: the lights are still on after 300 s', await on('night', 'lights'), null);
  check('everything else still switches off after 10 s', [await on('dry', 'wipers'), await on('dry', 'lights'), await on('night', 'wipers'), await on('rain', 'indL')], [10, 10, 10, 10]);
  check('it rains for the whole of a rain run', await run(() => { road('rain'); let least = 1; simulate(() => { G.player.speed = 50; }, { seconds: 60, each: () => { least = Math.min(least, G.env.rain); } }); return least; }), 1);
  const stops = await run(() => ['dry', 'night', 'rain'].flatMap(kind => ['car', 'moto'].map(v => { VEHICLE = v; road(kind, 60); const y = G.player.worldY;
    simulate(() => { held.down = true; }, { seconds: 6, until: () => G.player.speed === 0 }); const d = G.player.worldY - y; VEHICLE = 'car'; return Math.round(d); })));
  check('stopping from 60: ' + stops.join(', ') + ' px. Rain needs 32/22 as much road, night the same as dry',
    [stops[2] === stops[0], stops[3] === stops[1], Math.abs(stops[4] / stops[0] - 32 / 22) < 0.03, Math.abs(stops[5] / stops[1] - 32 / 22) < 0.03], [true, true, true, true]);

  console.log('\nWhat costs a point');
  const cost = (kind, speed, seconds, at = null, what = null) => run(([kind, speed, seconds, at, what]) => { road(kind, speed); G.controls.onAt = {};
    simulate(() => { G.player.speed = speed; if (what && !G.controls[what] && G.t >= at) press(what); }, { seconds }); return faults(); }, [kind, speed, seconds, at, what]);
  check('rain without wipers: F5, once and never again', await cost('rain', 50, 40), 'F5');
  check('wipers on at 4.5 s: nothing', await cost('rain', 50, 40, 4.5, 'wipers'), '');
  check('lights do not stand in for wipers', await cost('rain', 50, 12, 0, 'lights'), 'F5');
  check('night without lights: F6, once and never again', await cost('night', 50, 40), 'F6');
  check('lights on at 4.5 s: nothing', await cost('night', 50, 40, 4.5, 'lights'), '');
  check('a dry run asks for neither, and 80 is fine', await cost('dry', 80, 40), '');
  for (const [kind, what] of [['rain', 'wipers'], ['night', 'lights']]) {
    check(kind + ': 60 is fine for as long as you like', await cost(kind, 60, 30, 0, what), '');
    check(kind + ': over 60 for 1.9 s costs nothing', await cost(kind, 64, 1.9, 0, what), '');
    check(kind + ': for 2.1 s costs one point; for 13 s, three', [await cost(kind, 64, 2.1, 0, what), await cost(kind, 64, 13, 0, what)], ['F7', 'F7 F7 F7']);
  }
  check('inside a zone its own limit counts, not F7', await run(() => { road('night', 50); press('lights'); addCue('works', 100); simulate(() => { G.player.speed = G.cues.some(c => c.state === 'inzone') ? 70 : 50; }, { seconds: 6 }); return [faults(), G.lost.map(l => l.id)]; }), ['', ['works']]);
  /* what is written on the canvas */
  await run(() => { window.written = fn => { const said = [], real = ctx.fillText; ctx.fillText = function(s, x, y){ said.push([String(s), x, y, ctx.font]); real.call(ctx, s, x, y); }; try { fn(); } finally { ctx.fillText = real; } return said; }; });
  check('the red strip appears at once, 2 s before the point is lost, and never in a dry run', await run(() => ['night', 'rain', 'dry'].map(kind => { road(kind, 64); G.controls.wipers = G.controls.lights = true;
    simulate(() => { G.player.speed = 64; }, { seconds: 0.1 }); return [written(render).some(w => w[0] === 'MUY RÁPIDO — MÁX 60'), faults()]; })), [[true, ''], [true, ''], [false, '']]);
  check('the start card: 5 s without the control, 3 s with it, none in a dry run', await run(() => [['rain', 'wipers'], ['night', 'lights'], ['dry', 'wipers']].map(([kind, what]) => [false, true].map(ready => {
    road(kind, 0); G.controls[what] = ready; let last = 0; for (G.t = 0; G.t < 8; G.t += 0.1) if (written(render).some(w => w[0] === (kind === 'rain' ? 'LLUVIA' : 'NOCHE'))) last = G.t; return Math.round(last); }))), [[5, 3], [5, 3], [0, 0]]);

  console.log('\nWhole runs');
  for (const [kind, label] of [['rain', 'rain'], ['night', 'night']]) {
    const whole = await run(kind => { const out = []; SESSIONS.push({});
      for (let i = 0; i < 12; i++) { CONFIG.rainChance = kind === 'rain' ? 1 : 0; NIGHT.on = kind === 'night'; restart(); simulate(carefulDriver); out.push([G.rainRun, G.nightRun, G.judged, pct(), faults(), !!G.crashed]); }
      CONFIG.rainChance = 0; NIGHT.on = false; SESSIONS.pop(); return out; }, kind);
    check(label + ': a careful driver finishes all 50 at 100%, without a fault, 12 times of 12',
      whole.filter(r => JSON.stringify(r) === JSON.stringify([kind === 'rain', kind === 'night', 50, 100, '', false])).length, 12);
    const timid = await run(kind => { let done = 0, slowest = 0; SESSIONS.push({});
      for (let i = 0; i < 20; i++) { CONFIG.rainChance = kind === 'rain' ? 1 : 0; NIGHT.on = kind === 'night'; restart();
        simulate(() => { carefulDriver(); const p = G.player, l = Math.min(...G.cues.filter(c => c.state === 'open' || c.state === 'inzone').map(c => c.def.zone ? c.def.zone.limit : c.def.limit || c.def.slow || 99), 99), top = Math.min(46, l - 8);
          if (p.speed > top) { held.up = false; held.down = held.down || p.speed > top + 1; } });
        if (G.judged === 50 && !G.crashed) done++; slowest = Math.max(slowest, G.t); }
      CONFIG.rainChance = 0; NIGHT.on = false; SESSIONS.pop(); return [done, slowest]; }, kind);
    check(label + ': a timid driver, at 46 and 8 under every limit, finishes too (slowest ' + timid[1].toFixed(0) + ' s of 420)', timid[0], 20);
  }

  console.log('\nSeeing at night');
  const seen = await run(() => {
    /* the colour in the middle of something, in light of three kinds */
    const px = (x, y) => [...ctx.getImageData(Math.round(x * cv.width / CONFIG.W), Math.round(y * cv.height / CONFIG.H), 1, 1).data].slice(0, 3);
    const out = { wrong: [], dim: [], n: 0 };
    for (const d of CUE_LIBRARY.filter(d => d.kind === 'hazard' || d.face)) {
      const look = (kind, lights) => { road(kind, 40); G.player.worldY = 4800; G.t = 30; G.driftPhase = 1; G.controls.lights = lights; const c = addCue(d.id, 330);
        c.hue = '#4f8f6a'; c.tuk = false; if (c.flock) c.flock = [{ x: 0, d: 0 }]; c.state = 'open'; c.clock = d.from ? 0.9 : null; G.player.offRoad = 0; render();
        if (d.kind === 'hazard') { const b = hazardBoxes(c)[0] || { x: laneX(0) + curveX(c.worldY), y: c.worldY }; return px(b.x + CONFIG.roadLeftX - CAM_X + (d.pict === 'cones' ? -11 : 0), screenY(b.y)); }
        return px(clamp(roadX(ROAD_W + 34, c.worldY), 43.6, CONFIG.W - 43.6) + 14, screenY(c.worldY) - 22); };
      const day = look('dry', false), lit = look('night', true), dark = look('night', false), sum = a => a[0] + a[1] + a[2];
      out.n++; if (String(day) !== String(lit)) out.wrong.push([d.id, day, lit]); if (sum(day) > 60 && sum(dark) > sum(day) * 0.6) out.dim.push([d.id, day, dark]);
    }
    road('night', 40); G.player.worldY = 4800; G.t = 30; G.driftPhase = 1; render(); const spot = () => px(slotCenterX(0, G.player.worldY + 300) + 20, screenY(G.player.worldY + 300)); const off = spot();
    G.controls.lights = true; render(); out.beam = spot()[0] - off[0]; out.side = px(slotCenterX(2, G.player.worldY + 60), screenY(G.player.worldY + 60))[0]; out.off = off[0];
    return out;
  });
  check('with the lights on, all ' + seen.n + ' hazards and signs have their daytime colour', seen.wrong, []);
  check('with the lights off they are dark', seen.dim, []);
  check('the beam lights your lane ahead, and not the oncoming lane beside you', [seen.beam > 20, seen.side <= seen.off + 6], [true, true]);

  const lampsOn = await run(() => { const at = y => { road('night', 60); G.player.worldY = y; G.t = 30; G.driftPhase = 1; render();      // the oncoming lane, well away from the beam
      const d = ctx.getImageData(Math.round(slotCenterX(2, y + 60) * cv.width / CONFIG.W), Math.round(screenY(y + 60) * cv.height / CONFIG.H), 1, 1).data; return d[0] + d[1] + d[2]; };
    const all = []; for (let y = 6400; y < 12800; y += 40) all.push(at(y)); const top = Math.max(...all), low = Math.min(...all), mid = (top + low) / 2;
    G.nightRun = true; const lit = []; for (let y = 6400; y < 12800; y += 40) lit.push(litAt(y)); let jump = 0; for (let i = 1; i < lit.length; i++) jump = Math.max(jump, Math.abs(lit[i] - lit[i - 1]));
    return { ratio: top / low, share: lit.filter(x => x > 0.5).length / lit.length, sections: lit.filter((x, i) => i && x > 0.5 && lit[i - 1] <= 0.5).length, jump }; });
  check('street lamps light the road in sections: at least twice as bright, over 35 to 55% of it, one section every 17 s at 60', [lampsOn.ratio >= 2, lampsOn.share >= 0.35 && lampsOn.share <= 0.55, lampsOn.sections], [true, true, 1]);
  check('the light comes and goes gently, over about 2 s at 60', lampsOn.jump < 0.07);

  console.log('\nUnlocking the night drive');
  const tile = () => run(() => !document.getElementById('btnNight').classList.contains('hidden'));
  const end = (points, hit) => run(([points, hit]) => { emptyRoad(); G.judged = G.completed = 50; G.points = points; if (hit) { crash(hit); show('scEnd'); } else finish(null);
    return [document.querySelector('#eNew').classList.contains('hidden'), localStorage.getItem('roadsense.nightUnlocked')]; }, [points, hit]);
  await run(() => { NIGHT.open = false; showNight(); SESSIONS = []; localStorage.clear(); });
  check('hidden at first', await tile(), false);
  check('79% and a crash at 100% do not open it', [await end(39), await end(50, 'crash.dog'), await tile()], [[true, null], [true, null], false]);
  check('a pass opens it, says so and remembers', [await end(45), await tile()], [[false, '1'], true]);
  check('the next pass says nothing', await end(50), [true, '1']);
  check('"Inicio" goes from the end screen to the home screen', await run(() => { document.getElementById('btnEndHome').click(); return [G.phase, document.getElementById('scStart').classList.contains('hidden'), document.getElementById('scEnd').classList.contains('hidden')]; }), ['start', false, true]);
  await run(() => localStorage.setItem('roadsense.coached', '1'));
  await page.tap('[data-veh="moto"]'); await page.tap('#btnNight');
  check('the tile is a switch: it keeps the motorcycle chosen', await run(() => [VEHICLE, [...document.querySelectorAll('.veh')].map(b => b.getAttribute('aria-pressed'))]), ['moto', ['false', 'true', 'true']]);
  await page.tap('#btnStart');
  check('Jugar then starts a night run, and so does "Jugar otra vez"', await run(() => { const first = G.nightRun; finish('over.time'); document.getElementById('btnAgain').click(); return [first, G.nightRun, G.rainRun]; }), [true, true, false]);
  check('the end screen and the saved run say so', await run(() => { G.judged = G.completed = 20; G.points = 18; finish('over.time'); const s = SESSIONS[SESSIONS.length - 1]; return [/ · Moto de noche · /.test(document.getElementById('eSub').textContent), s.night, s.rain]; }), [true, true, false]);
  check('in the rain too', await run(() => { goHome(); road('rain'); VEHICLE = 'car'; finish('over.time'); return / · Carro con lluvia · /.test(' · ' + document.getElementById('eSub').textContent); }));
  await run(() => goHome()); await page.tap('#btnNight');
  check('a second tap switches it off', await run(() => { restart(); return G.nightRun; }), false);
  await page.reload(); check('still unlocked, and off, after closing the game', [await tile(), await run(() => NIGHT.on)], [true, false]);
  await run(() => { localStorage.clear(); localStorage.setItem('roadsense.sessions.v1', JSON.stringify([{ pct: 60, passed: false, finished: true }])); }); await page.reload();
  check('a saved run that failed does not open it', await tile(), false);
  await run(() => localStorage.setItem('roadsense.sessions.v1', JSON.stringify([{ pct: 92, passed: true, finished: true }]))); await page.reload();
  check('a saved run that passed does', await tile(), true);
  const asks = async query => { const p = await openGame(browser, { query }); const r = await p.evaluate(() => { restart(); return [NIGHT.open, G.rainRun]; }); await p.context().close(); return r; };
  check('test addresses: ?noche opens it, ?lluvia makes it rain, even on a first run', [await asks(''), await asks('?noche'), await asks('?lluvia')], [[false, false], [true, false], [false, true]]);
  const gate = html.match(/if \(VERSION\.endsWith\('-dev'\)\) \{[\s\S]*?\n\}/)[0];
  check('they do nothing once the version no longer ends in -dev', ['v2.0-dev', 'v2.0'].map(v => { const NIGHT = { open: false }, TEST = { rain: false };
    new Function('VERSION', 'location', 'NIGHT', 'TEST', gate)(v, { search: '?noche&lluvia' }, NIGHT, TEST); return [NIGHT.open, TEST.rain]; }), [[true, true], [false, false]]);
  await page.context().close();

  console.log('\nThe replay: which moment');
  page = await openGame(browser, phone(390, 844)); await freeze(page); await loadDriver(page);
  await run(() => { window.road = (kind, speed = 50) => { emptyRoad(speed); G.rainRun = kind === 'rain'; G.nightRun = kind === 'night'; G.env.rain = G.rainRun ? 1 : 0; };
    window.drive = (speed, seconds, until) => simulate(() => { G.player.speed = typeof speed === 'function' ? speed() : speed; }, { seconds, until });
    window.ended = reason => { if (G.phase === 'running') finish(reason || 'over.time'); const w = worstMoment(), c = w && G.clips[w.kind];
      return w && { kind: w.kind, why: w.why, tip: w.tip, at: c.at, from: w.frames[0].t, to: w.frames[w.frames.length - 1].t, n: w.frames.length, end: G.t, button: !document.getElementById('btnReplay').classList.contains('hidden') }; }; });
  const near = (a, b, by = 0.06) => Math.abs(a - b) <= by;

  const hit = await run(() => { road('dry', 80); addCue('lim40', 900); addCue('chickens', 2400); addCue('stopped', 5200); const c = G.cues[2]; drive(70, 30); const me = playerBox(); return { ...ended(), gap: c.worldY - G.tape[G.tape.length - 1].player.worldY, boxes: (me.h + CONFIG.carH) / 2 }; });
  check('a crash comes first, though a sign and the chickens were lost before it', [hit.kind, hit.why, hit.button], ['crash', 'Chocaste con un carro estacionado', true]);
  check('its right move is that hazard\'s tip', hit.tip, await run(() => t('tip.stopped')));
  check('it covers 2.7 s and stops 0.3 s before contact', [near(hit.to, hit.end - 0.3), near(hit.from, hit.end - 3)], [true, true]);
  const hazard = await run(() => { road('dry', 80); addCue('lim40', 900); addCue('chickens', 2400); addCue('dog', 6400); drive(() => G.player.worldY < 3000 ? 70 : 29, 40, () => G.t > 22); return { ...ended(), lostAt: G.lost.find(l => l.id === 'chickens').t }; });
  check('then the first hazard lost, though a sign was lost before it', [hazard.kind, hazard.why], ['hazard', 'Gallinas. Ibas a más de 25 al llegar'].map((x, i) => i ? hazard.why.startsWith(x.split('.')[0]) ? hazard.why : x : x));
  check('from 3 s before to 3 s after', [near(hazard.at, hazard.lostAt), near(hazard.from, hazard.at - 3), near(hazard.to, hazard.at + 3)], [true, true, true]);
  const sign = await run(() => { road('dry', 80); G.player.slot = G.player.slotFrom = -1; drive(70, 1); G.player.slot = G.player.slotFrom = 0; addCue('lim40', 900); drive(70, 8); return { ...ended(), faults: faults() }; });
  check('then the first sign, though a driving fault came before it', [sign.kind, sign.why, sign.faults], ['cue', 'Velocidad máxima 40. Ibas a más de 40 en la señal', 'F1']);
  const zone = await run(() => { road('dry', 28); const c = addCue('school', 100); let broke = null, left = null;
    drive(() => { const past = (G.player.worldY - c.worldY) / (c.zoneEnd - c.worldY); if (past > 0.5 && broke === null) broke = G.t; if (past > 1 && left === null) left = G.t; return past > 0.5 && past < 0.6 ? 45 : 28; }, 14); return { ...ended(), broke, left }; });
  check('in a zone it is when you broke the limit, not when the zone ended', [zone.kind, near(zone.at, zone.broke), zone.left - zone.at > 1], ['cue', true, true]);
  const fault = await run(() => { road('dry', 50); drive(50, 4); changeLane(1); drive(50, 0.3); drive(50, 2); return ended(); });
  check('then the first driving fault, with its tip', [fault.kind, fault.tip], ['fault', await run(() => t('fault.F3'))]);
  check('nothing lost: no button', await run(() => { road('dry', 50); addCue('lim60', 800); drive(50, 10); finish('over.time'); return [worstMoment(), document.getElementById('btnReplay').classList.contains('hidden')]; }), [null, true]);
  check('a zone you broke but never left was not judged, so it is not shown', await run(() => { road('dry', 60); addCue('school', 100); drive(60, 1.6); finish('over.offRoad'); return [!!G.clips.cue, G.lost.length, worstMoment()]; }), [true, 0, null]);
  check('every crash knows the right move', await run(() => {
    const out = {}, car = (kind, dir, extra) => { road('dry', 60); G.t = 10; drive(60, 4); G.traffic.push({ kind, dir, slot: 0, worldY: G.player.worldY + 60, bike: false, speed: 0, off: 0, yaw: 0, ind: null, hue: '#fff', turnY: 1e9, base: 0, ...extra }); checkCollisions(); const w = worstMoment(); return [t(G.crashed.reason), w.tip]; };
    out.oncoming = car('oncoming', -1); out.ahead = car('ahead', 1); out.overtaker = car('overtaker', 1); out.reckless = car('reckless', -1); out.cut = car('reckless', 1, { cut: true });
    road('dry', 60); drive(60, 4); G.player.slot = G.player.slotFrom = -1; G.walkers.push({ worldY: G.player.worldY, dir: 1, x: 0, step: 0 }); checkCollisions(); out.walker = [t(G.crashed.reason), worstMoment().tip];
    const tips = { oncoming: 'right.headOn', ahead: 'right.rear', overtaker: 'fault.F4', reckless: 'tip.reckless', cut: 'tip.reckless', walker: 'fault.F1' };
    return Object.keys(tips).filter(k => out[k][1] !== t(tips[k])).map(k => [k, out[k]]); }), []);

  console.log('\nThe replay: what is kept');
  const kept = await run(() => { SESSIONS.push({}); const out = { most: 0, runs: 0, odd: 0, shots: 0 };
    for (let i = 0; i < 6; i++) { CONFIG.rainChance = i % 3 === 1 ? 1 : 0; NIGHT.on = i % 3 === 2; restart(); out.runs++;
      // careless, and never harmed: holds 70 and drives through everything
      const bump = window.checkCollisions; window.checkCollisions = () => {};
      simulate(() => { G.player.speed = 70; }, { each: () => { const all = new Set([...G.tape, ...Object.values(G.clips).flatMap(c => c.frames)]); out.most = Math.max(out.most, all.size); } });
      window.checkCollisions = bump;
      for (const f of new Set([...G.tape, ...Object.values(G.clips).flatMap(c => c.frames)])) { out.shots++; structuredClone(f);
        const flat = v => v === null || ['number', 'string', 'boolean', 'undefined'].includes(typeof v) || (typeof v === 'object' && [Object.prototype, Array.prototype].includes(Object.getPrototypeOf(v)) && Object.values(v).every(flat)); if (!flat(f)) out.odd++; } }
    CONFIG.rainChance = 0; NIGHT.on = false; SESSIONS.pop(); return out; });
  check('never more than 700 pictures in a whole run of mistakes (most: ' + kept.most + ')', kept.most > 300 && kept.most <= 700);
  check('only plain numbers and words in all ' + kept.shots + ' of them', kept.odd, 0);
  check('starting again forgets them', await run(() => { restart(); return [G.tape.length, Object.keys(G.clips).length]; }), [0, 0]);

  console.log('\nThe replay: what is drawn');
  const same = await run(() => {
    const out = { differ: [], changed: [], restored: true, n: 0 };
    for (const kind of ['dry', 'rain', 'night']) for (const id of ['dog', 'chickens', 'centreTurner', 'sideRoad', 'cones', 'stopped', 'school', 'stopline', 'curveR', 'bump']) {
      road(kind, 25); G.t = 20; G.startChecked = true; G.controls.wipers = kind === 'rain'; G.controls.lights = kind === 'night'; G.controls.onAt = {};
      addCue(id, 420); G.walkers.push({ worldY: G.player.worldY + 500, dir: 1, x: 3, step: 2 });
      G.traffic.push({ kind: 'oncoming', slot: 2, dir: -1, worldY: G.player.worldY + 900, bike: id === 'dog', speed: 60, off: 0, yaw: 0, ind: 'L', hue: '#c2c7d6' });
      let live = null, shot = null;
      simulate(() => { G.player.speed = 25; }, { seconds: 3, until: () => { if (G.t < 22 || G.tape[G.tape.length - 1].t !== G.t) return false; G.flash = null; G.float = []; G.lessons = []; drawScene(); drawOverlays(); live = cv.toDataURL(); shot = G.tape[G.tape.length - 1]; return true; } });
      const run = G, t0 = G.t, count = G.cues.length; out.n++;
      drawReplay(shot, null); if (cv.toDataURL() !== live) out.differ.push(kind + ' ' + id);
      out.restored = out.restored && G === run && G.t === t0 && G.cues.length === count && typeof G.cues[0].def === 'object';
      // the live run goes on, or is replaced: the picture stays the same
      simulate(() => { G.player.speed = 60; }, { seconds: 2 }); G.controls.lights = !G.controls.lights; G.rainRun = !G.rainRun; G.player.slot = 1; G.traffic = []; G.bends.push({ y0: 0, len: 900, amp: 80 });
      drawReplay(shot, null); if (cv.toDataURL() !== live) out.changed.push(kind + ' ' + id);
    }
    return out;
  });
  check('a recorded moment is drawn exactly as the game drew it (' + same.n + ' scenes)', same.differ, []);
  check('and stays the same whatever happens to the live run', same.changed, []);
  check('which it never touches', same.restored);

  console.log('\nThe replay: watching it');
  await run(() => { road('dry', 80); addCue('lim40', 900); drive(70, 10); G.judged = 12; finish('over.time'); show('scEnd'); });
  await page.locator('#btnReplay').scrollIntoViewIfNeeded(); const scrolled = await run(() => document.getElementById('scEnd').scrollTop); await page.tap('#btnReplay');
  const bar = () => run(() => written2(() => render()));
  await run(() => { window.written2 = fn => { const said = [], real = ctx.fillText; ctx.fillText = function(s, ...a){ said.push(String(s)); real.call(ctx, s, ...a); }; try { fn(); } finally { ctx.fillText = real; } return said.join(' '); }; });
  check('it shows the road, the speed and two buttons, nothing else to press', await run(() => [getComputedStyle(document.getElementById('scEnd')).display,
    ...['#pedals', '#actions', '#btnPause', '#cTime'].map(s => document.querySelector(s).offsetParent === null), [...document.querySelectorAll('#replayBar button')].map(b => b.textContent)]), ['none', true, true, true, true, ['Verlo otra vez', 'Volver']]);
  check('while it plays: what went wrong', /Velocidad máxima 40\. Ibas a más de 40/.test(await bar()));
  check('at three quarters of the speed', await run(() => { const a = PLAY.t; frame(lastFrame + 40); return +(PLAY.t - a).toFixed(4); }), 0.03);
  check('your speed at that moment shows', await run(() => document.getElementById('hSpeed').textContent), '70');
  check('at the end it stops, with the right move', await run(() => { PLAY.t += 60; const said = written2(() => render()); return [PLAY.at === PLAY.frames.length - 1, said.includes('Baja a 40')]; }), [true, true]);
  await page.tap('#btnReplayAgain'); check('"Verlo otra vez" starts it over', await run(() => [PLAY.at, PLAY.t === PLAY.frames[0].t]), [0, true]);
  await run(() => document.activeElement.blur());
  check('Space, Enter and the arrows do nothing to the run', await run(() => { const run = G; for (const key of [' ', 'Enter', 'ArrowUp', 'w']) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); const r = [G === run, G.phase, held.up, !!PLAY]; return r; }), [true, 'over', false, true]);
  await page.tap('#btnReplayBack');
  check('"Volver" goes back to the same place on the end screen', await run(() => [PLAY, document.getElementById('scEnd').classList.contains('hidden'), Math.round(document.getElementById('scEnd').scrollTop), stage.classList.contains('replay')]), [null, false, Math.round(scrolled), false]);
  await page.tap('#btnReplay'); await page.keyboard.press('Escape'); check('and so does Esc', await run(() => [PLAY, G.phase]), [null, 'over']);
  check('then "Jugar otra vez" starts a run as always', await run(() => { document.getElementById('btnAgain').click(); return [G.phase, document.querySelector('#pedals').offsetParent !== null]; }), ['running', true]);
  check('no script errors', page.problems, []);
  await page.context().close();

  console.log('\nOn real phone sizes');
  for (const [w, h] of [[320, 568], [360, 640], [390, 844], [412, 915]]) {
    page = await openGame(browser, phone(w, h)); await freeze(page); await loadDriver(page);
    const fit = await run(() => {
      const bad = [], k = STAGE_W / CONFIG.W, real = ctx.fillText, [x0, y0, x1, y1] = LAYOUT.lesson; let box = null;
      ctx.fillText = function(s, x, y){ const px = parseFloat(ctx.font.match(/([\d.]+)px/)[1]), half = ctx.measureText(s).width / 2; if (box && (px * k < 12.95 || x - half < box[0] + 4 || x + half > box[2] - 4 || y - px / 2 < box[1] || y + px / 2 > box[3])) bad.push(LANG + ' ' + s); real.call(ctx, s, x, y); };
      for (const l of ['es', 'en']) { LANG = l;
        for (const kind of ['rainRun', 'nightRun']) { emptyRoad(0); G[kind] = true; G.t = 1; box = LAYOUT.lesson; drawLesson(); }
        for (let n = 1; n <= 4; n++) { emptyRoad(); G.lessons = [{ n: n * 10, shownAt: 0, over: false }]; drawLesson(); }
        box = LAYOUT.tip;                                           // every text the replay can show
        const whys = ['why.sign', 'why.stop', 'why.zone', 'why.wipers', 'why.leftLane', 'why.notSlow', 'why.hit', 'why.hole', 'why.lane', 'why.reached'].map(y => t(y, { n: 40 })).sort((a, b) => b.length - a.length);
        const lines = text => { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; let most = 0; const wrap = wrapText; window.wrapText = (a, b) => { const l = wrap(a, b); most = l.length; return l; }; drawTip({ text, color: '#fff' }); window.wrapText = wrap; if (most > 2) bad.push(LANG + ' 3 lines: ' + text); };
        for (const d of CUE_LIBRARY) { const own = d.kind === 'stop' ? ['why.stop'] : d.zone ? ['why.zone', 'why.wipers'] : d.kind === 'reckless' ? ['why.leftLane', 'why.notSlow'] : d.id === 'pothole' ? ['why.hole'] : d.blocks ? ['why.lane', 'why.hit'] : d.kind === 'hazard' ? ['why.reached', 'why.hit'] : ['why.sign'];
          for (const y of own) lines(t('cue.' + d.id) + '. ' + t(y, { n: 40 })); lines(t('tip.' + d.id)); }
        for (const key of Object.keys(TEXT).filter(k => /^(crash|right|fault)\./.test(k))) lines(t(key));
        box = null; }
      LANG = 'es'; ctx.fillText = real; return bad;
    });
    check(w + ' × ' + h + ': the cards and every replay text fit, at 13 px or more, in both languages', fit, []);
    check(w + ' × ' + h + ': the replay buttons are at least 44 px and clear of the tip', await run(() => {
      emptyRoad(80); addCue('lim40', 900); simulate(() => { G.player.speed = 70; }, { seconds: 9 }); finish('over.time'); openReplay(); render();
      const s = stage.getBoundingClientRect(), k = CONFIG.W / s.width, bs = [...document.querySelectorAll('#replayBar button')].map(b => b.getBoundingClientRect());
      return [bs.every(b => b.width >= 44 && b.height >= 44), bs.every(b => (b.top - s.top) * k >= LAYOUT.tip[3] && b.bottom <= s.bottom && b.left >= s.left && b.right <= s.right), bs[0].right <= bs[1].left]; }), [true, true, true]);
    await page.context().close();
  }

  await browser.close();
  finish();
}
main().catch(e => { console.error(e); process.exit(1); });
