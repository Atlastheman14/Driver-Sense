/* fairness-tests.js — every cue can be answered in time, and every hazard can be beaten (WP3).
 *
 *   node tests/fairness-tests.js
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

  console.log('\nAt least one full second to react, for every cue');
  const slow = await page.evaluate(() => {
    const out = [], K = CONFIG.pxPerKmh;
    for (const d of CUE_LIBRARY) for (const [v, brakes] of [['car', 1], ['moto', 1.1]])
      for (const [when, from] of [['dry', 80], ['rain', 60], ['night', 60]]) {
        const target = d.kind === 'stop' ? 0 : d.zone ? d.zone.limit : d.limit || d.slow || (d.id === 'pothole' ? 30 : from);
        const brake = (when === 'rain' ? CONFIG.rainBrake : CONFIG.brake) * brakes;
        const need = Math.max(0, from * from - target * target) * K / (2 * brake);
        const spare = (d.openDist - need) / (from * K);
        if (spare < 1) out.push([d.id, v, when, +spare.toFixed(2)]);
      }
    return out;
  });
  check('car and motorcycle, dry at 80, rain and night at 60', slow, []);

  /* 200 approaches each. The good driver does nothing for a whole second after the
     warning, then brakes to the target and stays in lane. The other just holds 80. */
  const approach = (id, how, when = 'dry') => page.evaluate(([id, how, when]) => {
    const out = { points: 0, touched: 0, crashed: 0, wrongSpeed: 0, n: 200 }, cruise = when === 'dry' ? 80 : CONFIG.wetNightLimit;
    for (let i = 0; i < 200; i++) {
      VEHICLE = i % 2 ? 'moto' : 'car';
      emptyRoad(cruise); G.driftPhase = i; G.rainRun = when === 'rain'; G.nightRun = when === 'night'; G.startChecked = true;
      const c = addCue(id, 1300 + (i % 40) * 3);
      let opened = null;
      simulate(() => {
        if (c.state !== 'pending' && opened === null) opened = G.t;
        const late = opened !== null && G.t - opened >= 1;
        if (how === 'brake' && late) { held.down = G.player.speed > (c.def.slow || 30); return; }   // down to the limit, no lower
        if (how === 'round' && late) steer(c.endY - G.player.worldY > -110 ? 1 : 0);
        G.player.speed = cruise;
      }, { seconds: 16, until: () => c.scored && G.player.worldY > c.endY + 140 });
      if (c.won) out.points++;
      if (c.hit) out.touched++;
      if (G.crashed) out.crashed++;
    }
    VEHICLE = 'car';
    return out;
  }, [id, how, when]);

  console.log('\nHazards that move: 200 approaches each');
  for (const id of ['dog', 'chickens', 'pedLaneStep', 'centreTurner', 'sideRoad', 'pedestrian', 'child']) {
    const good = await approach(id, 'brake'), bad = await approach(id, 'hold');
    check(id + ': braking after a full second, staying in lane, always wins and never touches it',
      [good.points, good.touched], [200, 0]);
    check(id + ': holding 80 always loses it (' + bad.crashed + ' of 200 also hit it)', bad.points, 0);
  }
  console.log('\nHazards in your lane: 200 approaches each');
  for (const id of ['cones', 'stopped', 'pothole']) {
    const round = await approach(id, 'round'), bad = await approach(id, 'hold');
    check(id + ': waiting a second, signalling and going round always wins and never touches it',
      [round.points, round.touched], [200, 0]);
    check(id + ': holding 80 in the lane always loses it', bad.points, 0);
  }
  check('pothole: rolling over it at 30 also wins', (await approach('pothole', 'brake')).points, 200);

  for (const when of ['rain', 'night']) {
    console.log('\n' + (when === 'rain' ? 'On a wet road' : 'At night') + ', at 60: 200 approaches each');
    for (const id of ['dog', 'chickens', 'pedLaneStep', 'centreTurner', 'sideRoad', 'pedestrian', 'child', 'pothole', 'cones', 'stopped']) {
      const good = await approach(id, id === 'cones' || id === 'stopped' ? 'round' : 'brake', when), bad = await approach(id, 'hold', when);
      check(id + ': a full second to react is enough; not reacting loses it', [good.points, good.touched, bad.points], [200, 0, 0]);
    }
    check('stop line: braking after a full second stops inside the box', await page.evaluate(when => { let won = 0;
      for (let i = 0; i < 100; i++) { VEHICLE = i % 2 ? 'moto' : 'car'; emptyRoad(60); G.rainRun = when === 'rain'; G.nightRun = when === 'night'; G.startChecked = true;
        const c = addCue('stopline', 1300 + i); let opened = null;
        simulate(() => { const p = G.player; if (c.state !== 'pending' && opened === null) opened = G.t; if (opened === null || G.t - opened < 1) { p.speed = 60; return; }
          if (c.stoppedInBox) { held.down = false; p.speed = 20; return; }
          const brake = (when === 'rain' ? CONFIG.rainBrake : CONFIG.brake) * (VEHICLE === 'moto' ? 1.1 : 1), room = (c.boxStart + c.boxEnd) / 2 - p.worldY;
          held.down = p.speed * p.speed * CONFIG.pxPerKmh / (2 * brake) >= room - 12; }, { seconds: 20, until: () => c.scored }); if (c.won) won++; }
      VEHICLE = 'car'; return won; }, when), 100);
  }

  console.log('\nThe car turning across you');
  check('it has left your lane at least 0.8 s before a car doing 35 would arrive', await page.evaluate(() => {
    emptyRoad(35); const c = addCue('centreTurner', 900); let cleared = null, arrived = null;
    simulate(() => { G.player.speed = 35; }, { seconds: 10, each: () => {
      const [b] = hazardBoxes(c), me = playerBox();
      if (cleared === null && c.clock > 0.2 && b.x - b.w / 2 > me.x + me.w / 2 - CONTACT_SLACK) cleared = G.t;
      if (arrived === null && c.worldY - G.player.worldY < (me.h + b.h) / 2) arrived = G.t;
    } });
    return arrived - cleared >= 0.8;
  }));

  console.log('\nThe reckless driver');
  const wild = await page.evaluate(() => {
    const out = { safeTouched: 0, safeWon: 0, fastWon: 0, n: 0, inLane: 0 };
    for (let i = 0; i < 200; i++) for (const speed of [20, 35, 50, 80]) {
      VEHICLE = i % 2 ? 'moto' : 'car';
      emptyRoad(speed); const c = addCue('reckless', 1000); c.cut = i % 4 < 2;
      simulate(() => { G.player.speed = speed; }, { seconds: 20, until: () => c.scored && !G.traffic.length });
      if (speed <= 50) { out.n++; if (G.crashed) out.safeTouched++; if (c.won) out.safeWon++; }
      else if (c.won) out.fastWon++;
    }
    VEHICLE = 'car';
    return out;
  });
  check('a player in their lane at 50 or less is never touched and always wins (600 times)', [wild.safeTouched, wild.safeWon], [0, 600]);
  check('at 80 the cue is lost', wild.fastWon, 0);
  check('braking from 80 after a full second is in time', await page.evaluate(() => {
    let won = 0;
    for (let i = 0; i < 100; i++) {
      emptyRoad(80); const c = addCue('reckless', 1000); c.cut = i % 2 === 0; let opened = null;
      simulate(() => { if (c.state !== 'pending' && opened === null) opened = G.t; hold(opened !== null && G.t - opened >= 1 ? 49 : 80); },
        { seconds: 20, until: () => c.scored });
      if (c.won) won++;
    }
    return won;
  }), 100);

  check('no script errors', page.problems, []);
  await browser.close();
  finish();
}
main().catch(e => { console.error(e); process.exit(1); });
