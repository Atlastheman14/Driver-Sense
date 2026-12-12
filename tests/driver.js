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
    let target = CONFIG.openRoad - 1, want = 0;
    for (const c of G.cues) {
      const d = c.def, dist = c.worldY - p.worldY;
      if ((LANE_BLOCKERS.has(d.id) && dist < 560 && dist > -110)
          || (d.id === 'pedestrian' && dist < 300 && dist > -80)) want = 1;
      if (c.state !== 'open' && c.state !== 'inzone') continue;
      const limit = d.zone ? d.zone.limit : d.limit || d.slow;
      if (limit) target = Math.min(target, limit - 2);
      if (d.act && !G.controls[d.act]) press(d.act);
      if (d.kind === 'stop' && !c.stoppedInBox) {
        const room = Math.max(0, (c.boxStart + c.boxEnd) / 2 - p.worldY);
        target = Math.min(target, Math.sqrt(2 * 28 * room / CONFIG.pxPerKmh));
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
    G.cues = []; G.bends = []; G.traffic = []; G.cueIndex = CONFIG.totalCues; G.completed = 12;
    G.nextCueY = 1e9; G.nextTrafficY = G.nextOncomingY = 1e9; G.overtake.rollAt = 1e9;
    G.walkers = []; G.nextWalkerY = 1e9;
    G.player.speed = speed; G.player.cruise = speed; G.player.moved = true;
  };
  window.addCue = (id, dist) => {
    const def = CUE_LIBRARY.find(d => d.id === id), y = G.player.worldY + dist;
    const len = def.bend ? 1400 : def.zone ? def.zone.len : 0;
    if (def.bend) G.bends.push({ y0: y, len, amp: def.bend * CONFIG.curve.amp[1] });
    const cue = { def, n: 1, worldY: y, zoneEnd: def.zone ? y + len : null,
      boxStart: def.kind === 'stop' ? y - CONFIG.stopBoxLen : null, boxEnd: def.kind === 'stop' ? y : null,
      slot: def.kind === 'hazard' ? 0 : null, state: 'pending', tOpen: 0, tSatisfied: -1, scored: false,
      entered: false, violated: false, stoppedInBox: false, runT: 0, runX: def.running ? 1 : 0 };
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
