/* cue-tests.js — what each new cue does, the bag, the ghost, lesson cards, signs (WP3).
 *
 *   node tests/cue-tests.js
 */
'use strict';
const { GAME, launch, openGame } = require('./browser');
const { loadDriver, checker } = require('./driver');
const { check, finish } = checker();

async function main(){
  console.log('Testing ' + GAME);
  const browser = await launch(), page = await openGame(browser);
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await loadDriver(page);
  const run = (fn, arg) => page.evaluate(fn, arg);

  console.log('\nThe cue list');
  check('420 s, 50 cues', await run(() => [CONFIG.timeLimit, CONFIG.totalCues]), [420, 50]);
  check('tunnel and traffic lights are gone', await run(() => CUE_LIBRARY.filter(d => /tunnel|signals/.test(d.id)).length), 0);
  check('every cue has a category, a warning distance, a name, a tip, and a sign or a pictogram', await run(() =>
    CUE_LIBRARY.filter(d => !(CAT_LABEL[d.cat] && d.openDist >= 720 && d.label && d.tip && d.rule && (d.face || d.pict))).map(d => d.id)), []);
  check('tips are in "tú", with no "conducir"', await run(() =>
    [...CUE_LIBRARY.map(d => d.tip), ...LESSONS, ...Object.values(FAULT_TIP)].filter(t => /conduc(e|ir|es)\b|\busted\b|\bsu (carril|velocidad)\b/i.test(t))), []);

  console.log('\nThe bag');
  const bag = await run(() => {
    emptyRoad(); G.bag = []; G.lastCueId = null;
    const n = {}; let twice = 0, draws = 45 * 1000;
    for (let i = 0; i < draws; i++) {
      const d = drawFromBag(); if (d.id === G.lastCueId) twice++; G.lastCueId = d.id; n[d.id] = (n[d.id] || 0) + 1;
    }
    const full = BAG_CUES.filter(d => !d.half).map(d => n[d.id]), half = BAG_CUES.filter(d => d.half).map(d => n[d.id]);
    const avg = a => a.reduce((x, y) => x + y) / a.length;
    return { twice, ratio: avg(half) / avg(full), uneven: Math.max(...full) / Math.min(...full), reckless: n.reckless || 0 };
  });
  check('over 1,000 bags no cue ever follows itself', bag.twice, 0);
  check('speed limits come up half as often (' + bag.ratio.toFixed(2) + ')', Math.abs(bag.ratio - 0.5) <= 0.1);
  check('the others come up equally often', bag.uneven < 1.05);
  check('the reckless driver is never in the bag', bag.reckless, 0);

  console.log('\nOne pass and one fail for each new cue, with the right reason');
  const one = (id, speed, opts = {}) => page.evaluate(([id, speed, { slot = 0, cut = false, freeze = null }]) => {
    emptyRoad(speed); const c = addCue(id, id === 'reckless' ? 1000 : 1200); c.cut = cut;
    simulate(() => { G.player.speed = speed; G.player.slot = G.player.slotFrom = slot; if (freeze !== null && c.clock > freeze) c.clock = freeze; },
      { seconds: 60, until: () => c.scored && c.endY < G.player.worldY - 60 });
    return G.crashed ? 'CHOQUE: ' + G.crashed.reason : c.won ? 'point' : G.lost[0].why;
  }, [id, speed, opts]);
  for (const [id, ok, why, crash, freeze] of [
    ['dog', 30, 'still above 30 km/h when you reached them', 'CHOQUE: Hit a dog', 0.7],
    ['chickens', 25, 'still above 25 km/h when you reached them', null, 0.8],
    ['pedLaneStep', 30, 'still above 30 km/h when you reached them', 'CHOQUE: Hit a pedestrian', 0.7],
    ['centreTurner', 35, 'still above 35 km/h when you reached them', 'CHOQUE: Hit a car turning across the road', 0.75],
    ['sideRoad', 35, 'still above 35 km/h when you reached them', 'CHOQUE: Hit a car coming out of a side road', 0.7]]) {
    check(id + ': at ' + (ok - 1) + ', point', await one(id, ok - 1), 'point');
    check(id + ': at ' + (ok + 8) + ', lost', await one(id, ok + 8), why);
    check(id + ': driving into it at 80', await one(id, 80, { freeze }), crash || 'drove into it');
    check(id + ': touching it at ' + (ok - 5), await one(id, ok - 5, { freeze }),
      /^(centreTurner|sideRoad)$/.test(id) ? crash : 'drove into it');
  }
  check('reckless, coming at you: 50 in your lane', await one('reckless', 50), 'point');
  check('reckless, coming at you: 70', await one('reckless', 70), 'did not slow to 50 km/h');
  check('reckless, coming at you: in the centre lane you meet it', await one('reckless', 50, { slot: 1 }), 'CHOQUE: Head-on collision');
  check('reckless, cutting in: 50 in your lane', await one('reckless', 50, { cut: true }), 'point');
  check('reckless, cutting in: blocking it in the centre lane loses, and it never hits you', await one('reckless', 45, { cut: true, slot: 1 }), 'left your lane');
  check('bend: 49', await one('curveL', 49), 'point');
  check('bend: 60', await one('curveR', 60), 'exceeded 50 km/h inside the zone');
  check('pothole: 29 over it', await one('pothole', 29), 'point');
  check('pothole: 45 over it', await one('pothole', 45), 'drove into it');
  for (const id of ['pothole', 'cones', 'stopped'])
    check(id + ': the pedestrian lane is never a way round', (await one(id, 29, { slot: -1 })) === 'point', false);
  check('cones: passing the first, then touching a later one, takes the point back', await run(() => {
    emptyRoad(40); const c = addCue('cones', 600); G.player.slot = G.player.slotFrom = 1; let had = 0;
    simulate(() => { hold(40); if (c.worldY - G.player.worldY < -90) G.player.slot = G.player.slotFrom = 0; },
      { seconds: 12, until: () => c.endY < G.player.worldY - 60, each: () => { had = Math.max(had, G.points); } });
    return [had, G.points, c.won, G.lost.length, G.phase];
  }), [1, 0, false, 1, 'running']);

  console.log('\nFull runs');
  const runs = await run(() => {
    const out = { reckless: [], when: [], ends: {}, overRoad: 0, cards: [], cardClash: 0, ghosts: 0, slowest: 0, most: 0, twice: 0 };
    for (let r = 0; r < 50; r++) {
      VEHICLE = r % 2 ? 'moto' : 'car'; restart();
      const seen = new Map(), cards = new Set();
      simulate(carefulDriver, { each: () => {
        out.most = Math.max(out.most, G.traffic.length);
        for (const c of G.cues) seen.set(c.n, c);
        const l = lessonShowing();
        if (l) { cards.add(l.n); if (G.traffic.length || G.cues.some(c => c.state === 'open' || c.state === 'inzone')) out.cardClash++; }
        for (const c of G.cues) if (c.def.from) for (const b of hazardBoxes(c))       // nobody else runs them over
          for (const v of G.traffic) if (v.kind !== 'reckless' && touching(b, vehicleBox(v))) out.overRoad++;
      } });
      const list = [...seen.values()].sort((a, b) => a.n - b.n), wild = list.filter(c => c.def.id === 'reckless');
      out.reckless.push(wild.length); out.when.push(...wild.map(c => c.n));
      out.twice += list.filter((c, i) => i && c.def.id === list[i - 1].def.id).length;
      out.cards.push([...cards].join());
      out.slowest = Math.max(out.slowest, G.t);
      const end = G.crashed ? G.crashed.reason : G.completed >= 50 ? 'finished' : 'ended early';
      out.ends[end] = (out.ends[end] || 0) + 1;
    }
    VEHICLE = 'car';
    return out;
  });
  check('50 careful runs all finish inside 420 s (slowest ' + runs.slowest.toFixed(0) + ')', [runs.ends, runs.slowest < 420], [{ finished: 50 }, true]);
  check('exactly one reckless driver in each', new Set(runs.reckless).size === 1 && runs.reckless[0] === 1);
  check('never before cue 12 or after cue 40 (' + Math.min(...runs.when) + '–' + Math.max(...runs.when) + ')', Math.min(...runs.when) >= 12 && Math.max(...runs.when) <= 40);
  check('no cue follows itself', runs.twice, 0);
  check('never more than one moving vehicle', runs.most, 1);
  check('traffic never drives over a person or an animal', runs.overRoad, 0);
  check('lesson cards after cues 10, 20, 30 and 40 in every run', [...new Set(runs.cards)], ['10,20,30,40']);
  check('and nothing else happens while one is up', runs.cardClash, 0);
  for (const [who, cruise, under] of [['a slower, more human driver', 68, 6], ['a timid driver, at 60 and well under every limit,', 60, 8]]) {
  const human = await run(([cruise, under]) => {
    let slowest = 0, done = 0;
    for (let r = 0; r < 30; r++) {
      restart();
      simulate(() => {
        carefulDriver(); const p = G.player;
        const l = Math.min(...G.cues.filter(c => c.state === 'open' || c.state === 'inzone').map(c => c.def.zone ? c.def.zone.limit : c.def.limit || c.def.slow || 99), 99);
        const top = Math.min(cruise, l - under);
        if (p.speed > top) { held.up = false; held.down = held.down || p.speed > top + 1.5; }
      });
      if (G.completed >= 50 && !G.crashed) done++; slowest = Math.max(slowest, G.t);
    }
    return [done, slowest];
  }, [cruise, under]);
  check(who + ' finishes too (slowest ' + human[1].toFixed(0) + ' s of 420)', human[0], 30);
  }

  console.log('\nLesson cards');
  for (const speed of [40, 80, 110]) check('at ' + speed + ' km/h: up for a moment, gone 0.3 s before the next cue, road empty', await run(speed => {
    let bad = 0, shortest = 9;
    for (let r = 0; r < 20; r++) {
      restart(); G.cues = []; G.bends = []; G.sideRoads = []; G.traffic = []; G.overtake.rollAt = 1e9; G.recklessAt = 99;
      G.cueIndex = 9; G.completed = 9; G.nextCueY = 900; G.lastCueId = null; G.player.moved = true;
      let up = 0;
      simulate(() => { G.player.speed = speed; for (const c of G.cues) c.hit = true; }, { seconds: 60, until: () => G.cues.some(c => c.n === 11 && c.state !== 'pending'), each: () => {
        if (!lessonShowing()) return;
        up += 1 / 60;
        if (G.traffic.length || G.cues.some(c => c.state === 'open' || c.state === 'inzone')) bad++;
      } });
      shortest = Math.min(shortest, up);
    }
    return [bad, shortest > 1.5 && shortest <= 3.6];
  }, speed), [0, true]);

  console.log('\nThe ghost');
  check('48 px when the cue opens, 120 at the cue, then it fades over 0.6 s', await run(() => {
    emptyRoad(60); const c = addCue('lim60', 1300), size = [];
    simulate(() => { G.player.speed = 60; }, { seconds: 20, until: () => c.scored, each: () => { if (G.ghost && G.ghost.fade === null) size.push(G.ghost.size); } });
    const from = G.t; simulate(() => { G.player.speed = 60; }, { seconds: 3, until: () => !G.ghost });
    return [Math.round(size[0]), Math.round(size[size.length - 1]), +(G.t - from).toFixed(1), size.every((s, i) => !i || s >= size[i - 1])];
  }), [48, 120, 0.6, true]);
  check('a zone\'s ghost stays at 120 until the zone ends', await run(() => {
    emptyRoad(28); const c = addCue('pedX', 300), inside = new Set();
    simulate(() => { G.player.speed = 28; }, { seconds: 30, until: () => c.scored, each: () => { if (c.state === 'inzone') inside.add(Math.round(G.ghost.size)); } });
    return [...inside];
  }), [120]);
  check('if the next cue opens during a fade, the fade is cut to 0.15 s; never two at once', await run(() => {
    emptyRoad(60); const a = addCue('lim60', 900), b = addCue('bump', 920 + CUE_LIBRARY.find(d => d.id === 'bump').openDist); let t0 = null, shown = null;
    simulate(() => { G.player.speed = 60; }, { seconds: 20, until: () => shown !== null, each: () => {
      if (b.state === 'open' && t0 === null) t0 = G.t; if (G.ghost && G.ghost.cue === b) shown = G.t; } });
    return [a.scored, shown - t0 <= 0.17];
  }), [true, true]);
  check('every sign and hazard gets one, with its name for the first second only', await run(() => {
    const missing = [], real = ctx.fillText;
    for (const d of CUE_LIBRARY) {
      emptyRoad(50); addCue(d.id, d.openDist + 5); const words = [];
      ctx.fillText = function(t, ...a){ words.push(t); real.call(ctx, t, ...a); };
      simulate(() => hold(50), { seconds: 0.5 }); render(); const early = words.join(' ').includes(d.label);
      words.length = 0; simulate(() => hold(50), { seconds: 0.9 }); render();
      if (!early || words.join(' ').includes(d.label) || !G.ghost) missing.push(d.id);
    }
    ctx.fillText = real; return missing;
  }), []);

  console.log('\nSigns and tips');
  check('speed panels, ALTO, diamonds, orange works, blue rain', await run(() => Object.fromEntries(CUE_LIBRARY.filter(d => d.face).map(d => [d.id, d.face]))),
    { stopline: 'octagon', lim80: 'speed', lim60: 'speed', lim40: 'speed', cyclists: 'diamond', animals: 'diamond', bump: 'diamond', pedX: 'diamond',
      school: 'diamond', works: 'orange', slippery: 'diamond', rain: 'blue', curveL: 'diamond', curveR: 'diamond' });
  check('colours are the course\'s: red, white, yellow, orange, blue', await run(() => ['stopline', 'lim60', 'bump', 'works', 'rain'].map(id => {
    const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'); g.translate(100, 100);
    const d = CUE_LIBRARY.find(d => d.id === id); drawSignFace(g, d, 60);
    const at = { stopline: [100, 150], lim60: [55, 100], bump: [100, 165], works: [100, 40], rain: [50, 150] }[id];
    return '#' + [...g.getImageData(...at, 1, 1).data].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');
  })), ['#c8072a', '#ffffff', '#f2c200', '#ee7203', '#1b57a8']);
  check('only cues with a sign get one at the roadside', await run(() => {
    const drawn = []; const real = drawRoadsideSign; window.drawRoadsideSign = (c, y) => { drawn.push(c.def.id); real(c, y); };
    for (const d of CUE_LIBRARY) { emptyRoad(); addCue(d.id, 200); render(); }
    window.drawRoadsideSign = real;
    return drawn.filter(id => !CUE_LIBRARY.find(d => d.id === id).face);
  }), []);
  check('losing a cue shows its tip for 3 s', await run(() => {
    emptyRoad(80); addCue('bump', 400); simulate(() => { G.player.speed = 80; }, { seconds: 1.5 });
    const tip = G.flash && G.flash.text; simulate(() => { G.player.speed = 80; }, { seconds: 2 }); const still = !!G.flash;
    simulate(() => { G.player.speed = 80; }, { seconds: 1.5 }); return [tip, still, !!G.flash];
  }), ['Baja a 35 o menos antes del túmulo.', true, false]);

  check('no script errors', page.problems, []);
  await browser.close();
  finish();
}
main().catch(e => { console.error(e); process.exit(1); });
