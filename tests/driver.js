/* driver.js — scripted drivers for the page tests. Loaded INTO the game's page by
 * loadDriver(), so everything here runs in the game's own scope.
 */
'use strict';

/* eslint-disable no-undef */
function inPage(){
  /* A careful driver: obeys every limit, stops in the box, presses what is asked,
     signals, goes round what is in the lane and comes back, and hangs back. */
  window.carefulDriver = () => {
    const p = G.player;
    let target = openLimit() - 1, want = 0;
    if (G.rainRun && !G.controls.wipers) press('wipers');
    if (G.nightRun && !G.controls.lights) press('lights');
    for (const c of G.cues) {
      const d = c.def, dist = c.worldY - p.worldY;
      if (d.blocks && dist < 560 && c.endY - p.worldY > -110) want = 1;
      if (c.state !== 'open' && c.state !== 'inzone') continue;
      const limit = d.zone ? d.zone.limit : d.limit || d.slow;
      if (limit) target = Math.min(target, limit - 2);
      if (d.act && !G.controls[d.act]) press(d.act);
      if (d.kind === 'stop' && !c.stoppedInBox) {
        const room = Math.max(0, (c.boxStart + c.boxEnd) / 2 - p.worldY);
        const brakes = 0.875 * (G.rainRun ? CONFIG.rainBrake : CONFIG.brake);       // not quite as hard as they can
        target = Math.min(target, Math.sqrt(2 * brakes * room / CONFIG.pxPerKmh));
      }
    }
    for (const v of G.traffic)
      if (v.kind === 'ahead' && v.worldY > p.worldY && v.worldY - p.worldY < 350) target = Math.min(target, v.speed - 5);
    steer(want);
    hold(target);
  };
  window.hold = target => {
    held.down = G.player.speed > target + 0.5;
    held.up = G.player.speed < target - 0.5;
  };
  window.steer = want => {
    const p = G.player;
    if (want === p.slot || p.slotT < 1) return;
    const dir = want > p.slot ? 1 : -1, key = dir > 0 ? 'indL' : 'indR';
    if (!G.controls[key]) press(key);
    else if (G.t - G.controls.onAt[key] >= CONFIG.signalMin) changeLane(dir);
  };
  /* Runs the game frame by frame until the run ends, `until` says so, or `seconds` pass. */
  window.simulate = (driver, { seconds = CONFIG.timeLimit + 1, each, until } = {}) => {
    const dt = 1 / 60;
    for (let i = 0; i < seconds * 60 && G.phase === 'running'; i++) {
      if (driver) driver();
      G.t += dt; update(dt);
      if (each) each();
      if (until && until()) break;
    }
    held.up = held.down = false;
  };
  /* An empty road: no cues, no traffic, unless the test adds them. */
  window.emptyRoad = (speed = 80) => {
    restart();
    G.cues = []; G.bends = []; G.traffic = []; G.cueIndex = CONFIG.totalCues; G.completed = G.judged = 12;
    G.nextCueY = 1e9; G.nextTrafficY = G.nextOncomingY = 1e9; G.overtake.rollAt = 1e9;
    G.walkers = []; G.nextWalkerY = 1e9; G.sideRoads = []; G.nextSide = { R: 1e9, L: 1e9 };
    G.lessons = []; G.ghost = null; G.recklessAt = 99;
    G.player.speed = speed; G.player.cruise = speed; G.player.moved = true;
  };
  window.addCue = (id, dist) => {
    const cue = newCue(CUE_LIBRARY.find(d => d.id === id), 1, G.player.worldY + dist);
    if (cue.def.bend) {                     // the widest bend, a fixed length
      const b = G.bends[G.bends.length - 1];
      b.amp = cue.def.bend * CONFIG.curve.amp[1]; b.len = 1000;
      cue.endY = cue.zoneEnd = cue.worldY + 1000;
    }
    G.cues.push(cue);
    return cue;
  };
  window.faults = () => G.scoredFaults.map(f => f.id).join(' ');
}

const loadDriver = page => page.evaluate(inPage);

function checker(){
  const tally = { pass: 0, fail: 0 };
  const check = (name, got, want = true) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    tally[ok ? 'pass' : 'fail']++;
    console.log(ok ? '  ok   ' + name : '  FAIL ' + name + ' — got ' + JSON.stringify(got)
      + ', want ' + JSON.stringify(want));
  };
  const finish = () => {
    console.log('\n' + '='.repeat(62) + '\n  ' + tally.pass + ' passed, ' + tally.fail + ' failed\n' + '='.repeat(62));
    process.exit(tally.fail ? 1 : 0);
  };
  return { check, finish };
}
module.exports = { loadDriver, checker };
