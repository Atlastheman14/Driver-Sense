/* road-tests.js — the Roatán road (WP2): lanes, bends, traffic, contact, lane faults.
 *
 *   node tests/road-tests.js
 */
'use strict';
const { GAME, launch, openGame } = require('./browser');
const { loadDriver, checker } = require('./driver');
const { check, finish } = checker();

async function main(){
  console.log('Testing ' + GAME);
  const browser = await launch();
  const page = await openGame(browser);
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });   // the tests drive every frame
  await loadDriver(page);
  const run = (fn, arg) => page.evaluate(fn, arg);

  console.log('\nSettings');
  check('420 s, pass at 80, discount at 90',
    await run(() => [CONFIG.timeLimit, CONFIG.passMark, CONFIG.discountMark]), [420, 80, 90]);

  console.log('\nThe cross-section and the bends, over 50,000 px of generated road');
  const road = await run(() => {
    let widths = '', worstOff = 0, worstJump = 0, moved = 0, seen = new Map(), bends = 0;
    for (let r = 0; r < 6; r++) {
      restart(); seen = new Map();
      const p = G.player;
      for (let y = 0; y < 50000; y += 40) {
        p.worldY = y;
        G.cues = G.cues.filter(c => (c.zoneEnd || c.worldY) > y - 500);
        G.cueIndex = Math.min(G.cueIndex, 20);
        extendRoad(); while (G.cues.length < 5) spawnCue();
        setCamera();
        for (let w = y - 365; w <= y + 595; w += 40) {
          const left = roadX(0, w), right = roadX(ROAD_W, w);
          worstOff = Math.max(worstOff, -left, right - CONFIG.W);
          worstJump = Math.max(worstJump, Math.abs(curveX(w + 10) - curveX(w)));
          const x = curveX(w);                       // road already on screen must never shift
          if (seen.has(w)) moved = Math.max(moved, Math.abs(seen.get(w) - x)); else seen.set(w, x);
        }
      }
      bends += G.bends.length;
    }
    widths = [3, 2, 1, 0, -1, -2].map(s => STRIPS.get(s).w).join(' ');
    return { widths, total: ROAD_W, left: CONFIG.roadLeftX, worstOff, worstJump, moved, bends };
  });
  check('six strips, left to right', road.widths, '18 112 112 112 64 18');
  check('436 px wide, starting at 52', [road.total, road.left], [436, 52]);
  check('bends were generated (' + road.bends + ')', road.bends > 8);
  check('the road never leaves the canvas by more than 8 px (worst ' + road.worstOff.toFixed(1) + ')', road.worstOff <= 8);
  check('no sideways jump over 4 px in 10 px (worst ' + road.worstJump.toFixed(2) + ')', road.worstJump <= 4);
  check('not even in the tightest, widest bend, whatever the drift around it', await run(() => {
    let worst = 0;
    for (const side of ['curveL', 'curveR']) for (let d = 0; d < 7; d += 0.5) {
      emptyRoad(); G.driftPhase = d; addCue(side, 2000);
      Object.assign(G.bends[0], { len: CONFIG.curve.bend[0] });
      for (let y = 0; y < 5000; y += 20) {
        G.player.worldY = y; setCamera();
        for (let w = y - 365; w <= y + 595; w += 20) worst = Math.max(worst, -roadX(0, w), roadX(ROAD_W, w) - CONFIG.W);
      }
    }
    return worst > 0 && worst <= 8;
  }));
  check('road on screen never shifts when new road is added', road.moved < 0.01);
  check('side roads are never inside a bend, and never within 200 px of a cue', await run(() => {
    for (let r = 0; r < 20; r++) {
      restart();
      for (let y = 0; y < 20000; y += 40) {
        G.player.worldY = y; G.cueIndex = Math.min(G.cueIndex, 20);
        G.cues = G.cues.filter(c => (c.zoneEnd || c.worldY) > y - 500);
        extendRoad(); while (G.cues.length < 5) spawnCue();
        for (const s of G.sideRoads) {
          if (s.cue) continue;                       // the road a car hazard comes from or turns into
          if (nearCue(s.y, 199)) return 'near a cue';
          if (G.bends.some(b => s.y > b.y0 && s.y < b.y0 + b.len)) return 'in a bend';
        }
      }
    }
    return true;
  }));

  console.log('\nVehicles turn with the road');
  const turn = await run(() => {
    /* Where drawVehicle() really puts a car's nose and tail on the canvas. */
    const ends = (worldY, dir) => {
      let m; const real = ctx.rotate;
      ctx.rotate = a => { m = a; real.call(ctx, a); };
      const x = slotCenterX(dir === 1 ? 0 : 2, worldY), y = screenY(worldY);
      drawVehicle(x, y, '#fff', roadAngle(worldY) + (dir === -1 ? Math.PI : 0), false);
      ctx.rotate = real;
      return { noseX: x + 40 * Math.sin(m), tailX: x - 40 * Math.sin(m), noseY: y - 40 * Math.cos(m), tailY: y + 40 * Math.cos(m) };
    };
    const out = {};
    for (const side of ['curveR', 'curveL']) {
      emptyRoad(); addCue(side, 0); G.player.worldY = 600; setCamera();
      const w = 700, same = ends(w, 1), onc = ends(w, -1);
      const roadDeg = Math.atan2(roadX(0, w + 40) - roadX(0, w - 40), 80) * 180 / Math.PI;
      const carDeg = Math.atan2(same.noseX - same.tailX, same.tailY - same.noseY) * 180 / Math.PI;
      out[side] = { rising: curveX(w + 10) > curveX(w), sameNoseRight: same.noseX > same.tailX,
        oncNoseRight: onc.noseX > onc.tailX, oncNoseDown: onc.noseY > onc.tailY, off: Math.abs(roadDeg - carDeg) };
    }
    return out;
  });
  check('right bend: your nose points right, an oncoming car\'s nose points left and down',
    [turn.curveR.rising, turn.curveR.sameNoseRight, turn.curveR.oncNoseRight, turn.curveR.oncNoseDown], [true, true, false, true]);
  check('left bend: the mirror image',
    [turn.curveL.rising, turn.curveL.sameNoseRight, turn.curveL.oncNoseRight, turn.curveL.oncNoseDown], [false, false, true, true]);
  check('within 2° of the road', turn.curveR.off < 2 && turn.curveL.off < 2);
  check('with no steering the car stays on its lane\'s centre through a bend', await run(() => {
    emptyRoad(50); addCue('curveR', 200); let worst = 0;
    const real = drawVehicle; let drawn;
    window.drawVehicle = (x, ...a) => { if (a[4] && a[4].isPlayer) drawn = x; return real(x, ...a); };
    simulate(() => hold(50), { seconds: 6, each: () => {
      render();
      const lane = (roadX(DRIVE_X1 - CONFIG.laneW, G.player.worldY) + roadX(DRIVE_X1, G.player.worldY)) / 2;
      worst = Math.max(worst, Math.abs(drawn - lane));
    } });
    window.drawVehicle = real;
    return worst <= 2 && G.player.worldY > 1700;
  }));

  console.log('\nTraffic, over 20 full runs with a careful driver');
  const runs = await run(() => {
    const out = { most: 0, ends: {}, faults: 0, time: 0, kinds: {}, early: 0, close: 1e9, worstPct: 100, overtakes: [], signal: 1e9,
      count: 0, quiet: 0, gaps: [], firstPass: 0 };
    for (let r = 0; r < 20; r++) {
      VEHICLE = r % 2 ? 'moto' : 'car';
      restart();
      let last = null, was = 'idle', on = null, first = 0, quiet = 0;
      simulate(carefulDriver, { each: () => {
        out.most = Math.max(out.most, G.traffic.length);
        const v = G.traffic[0];
        const seen = v && screenY(v.worldY) > -40 && screenY(v.worldY) < CONFIG.H + 40;
        if ((seen || G.completed < 3) && quiet > 2) out.gaps.push(quiet);
        quiet = seen || G.completed < 3 ? 0 : quiet + 1 / 60;
        out.quiet = Math.max(out.quiet, quiet);
        if (v && v !== last) {
          out.count++;
          out.kinds[v.kind] = (out.kinds[v.kind] || 0) + 1; last = v; on = null;
          if (v.kind === 'oncoming' && G.completed < 3) out.early++;
          if (v.kind === 'overtaker') first = first || G.t;
        }
        if (v && v.kind === 'ahead') {
          if (v.ind && on === null) on = G.t;
          if (v.yaw > 0 && on !== 'done') { out.signal = Math.min(out.signal, G.t - on); on = 'done'; }
        }
        if (G.overtake.state === 'warn' && was !== 'warn') out.overtakes.push([r, G.t]);
        was = G.overtake.state;
      } });
      out.firstPass = Math.max(out.firstPass, first || 999);
      const end = G.crashed ? G.crashed.reason : G.completed >= 50 ? 'finished' : 'ended early';
      out.ends[end] = (out.ends[end] || 0) + 1;
      out.faults += G.scoredFaults.length; out.time = Math.max(out.time, G.t);
      out.worstPct = Math.min(out.worstPct, pct());
    }
    VEHICLE = 'car';
    return out;
  });
  console.log('       ' + JSON.stringify(runs.kinds) + ', slowest run ' + runs.time.toFixed(0)
    + ' s, lowest score ' + runs.worstPct + '%');
  check('never more than one moving vehicle', runs.most, 1);
  check('every kind of traffic appears', Object.keys(runs.kinds).sort(), ['ahead', 'oncoming', 'overtaker', 'reckless']);
  check('every run finishes all 50 cues, with no contact', runs.ends, { finished: 20 });
  check('in under 420 s', runs.time < 420);
  check('a careful driver gets no scored fault', runs.faults, 0);
  check('and can pass', runs.worstPct >= 80);
  check('no oncoming car in the first 3 cues', runs.early, 0);
  check('at least 55 vehicles in an average run (' + (runs.count / 20).toFixed(0) + ')', runs.count / 20 >= 55);
  runs.gaps.sort((a, b) => a - b);
  const g95 = runs.gaps[Math.floor(runs.gaps.length * 0.95)];
  check('19 of 20 quiet stretches are under 12 s (' + g95.toFixed(1) + '), none over 30 (' + runs.quiet.toFixed(1) + ')', g95 < 12 && runs.quiet < 30);
  check('every run has an overtake, the first within 60 s (latest ' + runs.firstPass.toFixed(0) + ')', runs.firstPass <= 60);
  check('cars ahead signal at least 1.5 s before turning (shortest ' + runs.signal.toFixed(2) + ')', runs.signal >= 1.5);
  check('overtakes are at least 45 s apart',
    runs.overtakes.every(([r, t], i, a) => !i || a[i - 1][0] !== r || t - a[i - 1][1] >= 45));

  console.log('\nCars ahead turn off before you reach them');
  const ahead = await run(() => {
    let close = 1e9, turned = 0, hit = 0;
    for (let r = 0; r < 20; r++) {
      restart(); G.player.speed = 80; G.player.moved = true;
      G.nextOncomingY = 1e9; G.overtake.rollAt = 1e9;
      const seen = new Set();
      simulate(() => { G.player.speed = 80; G.cues = G.cues.filter(c => c.def.kind !== 'hazard' && c.def.kind !== 'stop'); },
        { seconds: 120, each: () => { for (const v of G.traffic) {
          if (v.kind !== 'ahead') continue;
          if (v.yaw > 0) seen.add(v);
          if (laneX(v.slot) + v.off < DRIVE_X1 + 22) close = Math.min(close, v.worldY - G.player.worldY);
        } } });
      turned += seen.size; hit += G.crashed ? 1 : 0;
    }
    return { close: Math.round(close), turned, hit };
  });
  console.log('       ' + ahead.turned + ' cars turned off, closest ' + ahead.close + ' px');
  check('holding 80 for 20 drives never touches one', [ahead.hit, ahead.turned > 50], [0, true]);
  check('and never gets within 200 px while it is in your lane', ahead.close >= 200);

  console.log('\nBeing overtaken');
  const pass = await run(() => [0, 30, 80, 110].map(speed => {
    emptyRoad(speed); G.player.moved = false;
    const t0 = G.t; startOvertake();
    let appeared = null, v = null, backAt = null, inCentre = false;
    simulate(() => { G.player.speed = speed; G.player.stalled = 0; }, { seconds: 25, each: () => {
      if (G.traffic[0]) { v = G.traffic[0]; if (appeared === null) appeared = G.t - t0; }
      if (v && v.slot === 1) inCentre = true;
      if (v && v.back && backAt === null) backAt = v.worldY - G.player.worldY;
    } });
    return [speed, +appeared.toFixed(1), inCentre, backAt >= 300, v.slot, G.traffic.length, faults(), G.phase];
  }));
  for (const [speed, warned, centre, back, slot, left, f, phase] of pass)
    check('at ' + speed + ' km/h: 2.5 s of warning, passes in the centre lane, back 300 px ahead, no fault, no contact',
      [warned, centre, back, slot, left, f, phase], [2.5, true, true, 0, 0, '', 'running']);
  const near = `() => G.traffic[0] && G.traffic[0].worldY > G.player.worldY - 250`;
  check('moving into the centre lane in front of it: one F4, and it never runs into you', await run(`(() => {
    emptyRoad(80); startOvertake(); simulate(() => hold(80), { seconds: 20, until: ${near} });
    press('indL'); simulate(null, { seconds: 0.6 }); changeLane(1);
    simulate(() => hold(80), { seconds: 3.5 });
    return [faults(), G.phase, G.traffic[0].worldY < G.player.worldY - 90];
  })()`), ['F4', 'running', true]);
  check('speeding up by more than 10 while it passes: F4', await run(`(() => {
    emptyRoad(70); startOvertake(); simulate(() => hold(70), { seconds: 20, until: ${near} });
    simulate(() => hold(90), { seconds: 2.5 }); return faults();
  })()`), 'F4');
  check('slowing for a sign and returning to your speed while it passes: no fault', await run(`(() => {
    emptyRoad(80); startOvertake(); simulate(() => hold(40), { seconds: 20, until: ${near} });
    simulate(() => hold(80), { seconds: 4 }); return faults();
  })()`), '');
  check('leaving two slow sections in a row and returning to 80 while it passes: no fault', await run(`(() => {
    emptyRoad(80); addCue('works', 900); addCue('lim40', 2100);
    simulate(() => hold(38), { seconds: 20, until: () => G.player.worldY > 1200 });
    startOvertake(); simulate(() => hold(38), { seconds: 20, until: () => G.player.worldY > 2110 });
    simulate(() => hold(80), { seconds: 4 }); return [faults(), G.traffic.length];
  })()`), ['', 1]);
  check('it waits behind while something blocks your lane ahead', await run(`(() => {
    emptyRoad(60); startOvertake(); simulate(() => hold(60), { seconds: 20, until: ${near} });
    const c = addCue('stopped', 880); let alongside = false;      // unchecked, it would be level with you by now
    simulate(() => { hold(60); steer(c.worldY - G.player.worldY < 560 && c.worldY - G.player.worldY > -110 ? 1 : 0); },
      { seconds: 2.6, each: () => { if (G.traffic[0].worldY > G.player.worldY - 90) alongside = true; } });
    return [alongside, faults(), G.phase];
  })()`), [false, '', 'running']);

  console.log('\nContact is what you can see');
  check('boxes touch only when they overlap by more than 4 px, on both axes', await run(() => {
    const a = { x: 0, y: 0, w: 44, h: 80 }, at = (x, y) => touching(a, { x, y, w: 44, h: 80 });
    return [at(39, 0), at(41, 0), at(0, 75), at(0, 77), at(39, 77)];
  }), [true, false, true, false, false]);
  check('a car in the next lane is never touched', await run(() => {
    emptyRoad(80); G.traffic = [{ kind: 'oncoming', slot: 2, dir: -1, worldY: 700, bike: false, speed: 60, off: 0, yaw: 0, ind: null, hue: '#fff' }];
    press('indL'); simulate(null, { seconds: 0.6 }); changeLane(1); simulate(() => hold(80), { seconds: 2 });
    return G.phase;
  }), 'running');
  check('head-on in the oncoming lane is a crash, shown as CHOQUE', await run(() => {
    emptyRoad(80); G.player.slot = 2; G.traffic = [{ kind: 'oncoming', slot: 2, dir: -1, worldY: 700, bike: false, speed: 60, off: 0, yaw: 0, ind: null, hue: '#fff' }];
    simulate(() => hold(80), { seconds: 2 });
    return [G.crashed && G.crashed.reason, document.getElementById('eLabel').textContent];
  }), ['Head-on collision', 'CHOQUE']);

  console.log('\nPeople on the pedestrian lane');
  const walk = await run(() => {
    let met = 0, out = 0;
    for (let r = 0; r < 10; r++) {
      restart(); const seen = new Set();
      simulate(carefulDriver, { each: () => { for (const w of G.walkers) {
        if (Math.abs(w.worldY - G.player.worldY) < 100) seen.add(w);
        const x = laneX(-1) + w.x; if (x - 11 < DRIVE_X1 || x + 11 > DRIVE_X1 + CONFIG.pedLaneW) out++;
      } } });
      met += seen.size;
    }
    return [met / 10 > 15, out];
  });
  check('a driver passes more than 15 of them in a run, and they never leave their lane', walk, [true, 0]);
  const meet = (slot, speed) => page.evaluate(([slot, speed]) => {
    emptyRoad(speed); G.player.slot = slot; G.walkers = [{ worldY: 400, dir: -1, x: 0, step: 0 }];
    simulate(() => hold(speed), { seconds: 4 });
    return [G.crashed && G.crashed.reason, document.getElementById('eLabel').textContent];
  }, [slot, speed]);
  check('driving onto that lane and hitting one is an accident: CHOQUE', await meet(-1, 60), ['Hit a person on the pedestrian lane', 'CHOQUE']);
  check('even slowly', (await meet(-1, 20))[0], 'Hit a person on the pedestrian lane');
  check('passing one from your own lane is fine', (await meet(0, 80))[0], null);

  console.log('\nSpeed bumps');
  check('a bump is painted across all three lanes, at the sign', await run(() => {
    emptyRoad(); const c = addCue('bump', 200); render();
    const k = cv.width / CONFIG.W, y = screenY(c.worldY), yellow = at => [0, 1, 2].map(slot => {
      let n = 0;
      for (let x = -50; x <= 50; x += 4) {
        const [r, g, b] = ctx.getImageData((slotCenterX(slot, c.worldY) + x) * k, at * k, 1, 1).data;
        if (r > 180 && g > 120 && b < 90) n++;
      }
      return n > 8;
    });
    return [yellow(y + 8), yellow(y + 40)];
  }), [[true, true, true], [false, false, false]]);

  console.log('\nFaults cost a point');
  check('50 of 50 cues with 3 faults is 94%', await run(() => {
    emptyRoad(); G.judged = G.points = 50; const clean = pct();
    G.scoredFaults = [{ id: 'F1' }, { id: 'F1' }, { id: 'F3' }]; return [clean, pct()]; }), [100, 94]);
  check('going onto the pedestrian lane takes one off the score at once', await run(() => {
    emptyRoad(40); G.judged = G.points = 20; const before = pct(); changeLane(-1); simulate(() => hold(40), { seconds: 0.5 });
    return [before, pct()]; }), [100, 95]);
  check('the score never goes below 0', await run(() => {
    emptyRoad(); G.judged = 12; G.points = 1; G.scoredFaults = [{}, {}, {}]; return pct(); }), 0);
  check('the end screen lists each fault with its tip', await run(() => {
    emptyRoad(40); G.judged = G.points = 20; changeLane(-1); simulate(() => hold(40), { seconds: 6 }); finish('Test');
    return document.getElementById('eLost').textContent.includes('−2' + FAULT_TIP.F1); }), true);

  console.log('\nPedestrian lane (F1)');
  check('going in: one fault', await run(() => {
    emptyRoad(40); changeLane(-1); simulate(() => hold(40), { seconds: 0.8 }); return faults(); }), 'F1');
  check('staying 4.5 s: still one', await run(() => {
    emptyRoad(40); changeLane(-1); simulate(() => hold(40), { seconds: 4.5 }); return faults(); }), 'F1');
  check('staying 11 s: three, one more every 5 s', await run(() => {
    emptyRoad(40); changeLane(-1); simulate(() => hold(40), { seconds: 11 }); return faults(); }), 'F1 F1 F1');
  const weave = gap => page.evaluate(gap => {
    emptyRoad(40);
    for (let i = 0; i < 3 && G.phase === 'running'; i++) {
      changeLane(-1); simulate(() => hold(40), { seconds: 0.4 });
      if (G.phase === 'running') { changeLane(1); simulate(() => hold(40), { seconds: gap }); }
    }
    return [G.phase, G.crashed, document.getElementById('eVerdict').textContent, document.getElementById('eReason').textContent.slice(0, 33)];
  }, gap);
  check('a third entry within 5 s ends the run: NO APROBADO, not a crash', await weave(0.4),
    ['over', null, 'NO APROBADO', 'Manejaste en el carril peatonal o']);
  check('three entries spread out do not', (await weave(3))[0], 'running');
  check('steering right again from there is off the road, not further', await run(() => {
    emptyRoad(40); changeLane(-1); simulate(null, { seconds: 0.4 }); changeLane(-1); return [G.player.slot, G.player.offRoadTries]; }), [-1, 1]);

  console.log('\nCentre lane (F2)');
  const centre = (seconds, cue) => page.evaluate(([seconds, cue]) => {
    emptyRoad(40); if (cue) addCue(cue, 300); G.player.speed = cue ? 0 : 40; G.player.slot = 1;
    simulate(() => { if (cue) { G.player.speed = 0; G.player.stalled = 0; } else hold(40); }, { seconds });
    return faults();
  }, [seconds, cue]);
  check('3.9 s with no reason: nothing', await centre(3.9), '');
  check('5 s with no reason: one fault', await centre(5), 'F2');
  check('14.5 s: three, one more every 5 s', await centre(14.5), 'F2 F2 F2');
  check('5 s with a parked car 300 px ahead: nothing', await centre(5, 'stopped'), '');
  check('going back to your lane resets the 4 s', await run(() => {
    emptyRoad(40); G.player.slot = 1; simulate(() => hold(40), { seconds: 3 });
    G.player.slot = 0; simulate(() => hold(40), { seconds: 0.2 });
    G.player.slot = 1; simulate(() => hold(40), { seconds: 3 }); return faults(); }), '');

  console.log('\nIndicators (F3)');
  const change = (from, dir, key, wait) => page.evaluate(([from, dir, key, wait]) => {
    emptyRoad(40); G.player.slot = from; G.player.slotFrom = from;
    if (key) press(key);
    simulate(() => hold(40), { seconds: wait }); changeLane(dir);
    return faults();
  }, [from, dir, key, wait]);
  check('into the centre lane with no signal', await change(0, 1, null, 0.6), 'F3');
  check('with Sig L for 0.3 s', await change(0, 1, 'indL', 0.3), 'F3');
  check('with Sig L for 0.6 s: fine', await change(0, 1, 'indL', 0.6), '');
  check('with the wrong signal', await change(0, 1, 'indR', 0.6), 'F3');
  check('back to your lane with no signal', await change(1, -1, null, 0.6), 'F3');
  check('back with Sig R for 0.6 s: fine', await change(1, -1, 'indR', 0.6), '');
  check('it cancels itself 1 s after the change ends', await run(() => {
    emptyRoad(40); press('indL'); simulate(() => hold(40), { seconds: 0.6 }); changeLane(1);
    simulate(() => hold(40), { seconds: 1.1 }); const before = G.controls.indL;
    simulate(() => hold(40), { seconds: 0.2 }); return [before, G.controls.indL]; }), [true, false]);
  check('a signal you switched on afterwards is left alone', await run(() => {
    emptyRoad(40); press('indL'); simulate(() => hold(40), { seconds: 0.6 }); changeLane(1);
    simulate(() => hold(40), { seconds: 0.8 }); press('indR');
    simulate(() => hold(40), { seconds: 0.6 }); return G.controls.indR; }), true);

  console.log('\nEndings with no contact are NO APROBADO, never CHOQUE');
  const ending = fn => page.evaluate(fn).then(() => page.evaluate(() =>
    [G.crashed, document.getElementById('eVerdict').textContent, document.getElementById('eLabel').textContent !== 'CHOQUE']));
  const want = [null, 'NO APROBADO', true];
  check('never moved off', await ending(() => { emptyRoad(0); G.player.moved = false; simulate(null, { seconds: 30 }); }), want);
  check('stopped in the road', await ending(() => { emptyRoad(0); simulate(null, { seconds: 20 }); }), want);
  check('wrong way', await ending(() => { emptyRoad(60); G.player.slot = 2; simulate(() => hold(60), { seconds: 5 }); }), want);
  check('off the road', await ending(() => { emptyRoad(40); G.player.slot = 2; for (let i = 0; i < 3; i++) changeLane(1); }), want);
  check('out of time', await ending(() => { emptyRoad(60); G.t = CONFIG.timeLimit - 1; simulate(() => hold(60), { seconds: 3 }); }), want);

  check('no script errors', page.problems, []);
  await browser.close();
  finish();
}
main().catch(e => { console.error(e); process.exit(1); });
