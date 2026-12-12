/* wp1-tests.js — the sign-in, publishing and hub code is gone, and what
 * depended on it still works.
 *
 *   node tests/wp1-tests.js
 *
 * Static checks on the file, then the real page in a real browser: boot, a full
 * scripted run, your own best, old v1 records, and typing in a text field.
 */
'use strict';
const fs = require('fs');
const { GAME, FILE, launch, openGame } = require('./browser');

let pass = 0, fail = 0;
function check(name, got, want = true){
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + ' — got ' + JSON.stringify(got)
         + ', want ' + JSON.stringify(want)); }
}

/* Runs in the page. A careful driver with no other traffic: obeys every limit,
   stops in the box, presses what is asked and steers round what is in its lane. */
function driveWholeRun(){
  G.nextTrafficY = G.nextOncomingY = 1e9; G.traffic = [];
  const p = G.player, dt = 1 / 60;
  for (let i = 0; i < CONFIG.timeLimit * 60 + 60 && G.phase === 'running'; i++) {
    let target = CONFIG.openRoad - 1;
    for (const c of G.cues) {
      if (c.state !== 'open' && c.state !== 'inzone') continue;
      const d = c.def;
      const limit = d.zone ? d.zone.limit : d.limit || d.slow;
      if (limit) target = Math.min(target, limit - 2);
      if (d.act && !G.controls[d.act]) press(d.act);
      if (d.kind === 'stop' && !c.stoppedInBox) {
        const room = Math.max(0, (c.boxStart + c.boxEnd) / 2 - p.worldY);
        target = Math.min(target, Math.sqrt(2 * 28 * room / CONFIG.pxPerKmh));
      }
      if (d.kind === 'hazard' && c.slot === p.slot && c.worldY - p.worldY < 500)
        changeLane(p.slot === 0 ? 1 : -1);
    }
    held.down = p.speed > target + 0.5;
    held.up = p.speed < target - 0.5;
    G.t += dt; update(dt);
  }
  held.up = held.down = false;
  return { phase: G.phase, completed: G.completed, crashed: G.crashed, pct: pct(), sid: G.sid };
}

async function main(){
  const html = fs.readFileSync(FILE, 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

  console.log('Testing ' + GAME + '\n\nThe old code is gone');
  const banned = /nostr|npub|nsec|schnorr|bech32|relay|olympics|gamestr/i;
  check('no banned word anywhere in the file',
    html.split(/\r?\n/).map((l, i) => banned.test(l) ? i + 1 : 0).filter(Boolean), []);
  check('no old tip wiring', /initZap|eZap|btnZap|zapAddr/.test(html), false);
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  check('every element the script looks up by name exists in the page',
    [...script.matchAll(/(?:getElementById|\$)\('([^']+)'\)/g)].map(m => m[1])
      .filter(id => !ids.has(id)), []);

  const browser = await launch();
  try {
    console.log('\nBoot, a full run, and your own best');
    let page = await openGame(browser);
    check('boots on the start screen', await page.isVisible('#scStart'));
    check('shows the version', await page.textContent('#verTag'), await page.evaluate(() => VERSION));
    check('keeps the Lightning address', await page.evaluate(() => ZAP_ADDRESS), 'welbs41@blink.sv');
    check('no best run yet', /No finished runs yet/.test(await page.textContent('#board')));

    await page.click('[data-veh="moto"]');
    check('Motorcycle can be chosen', await page.evaluate(() => VEHICLE), 'moto');
    await page.click('[data-veh="car"]');
    check('Car can be chosen', await page.evaluate(() => VEHICLE), 'car');

    await page.click('#btnStart');
    const run = await page.evaluate(driveWholeRun);
    check('the scripted run reaches all 50 cues without a crash',
      [run.phase, run.completed, run.crashed], ['over', 50, null]);
    check('the end screen appears', await page.isVisible('#scEnd'));
    check('it shows the score', await page.textContent('#eScore'), run.pct + '%');
    check('your own best shows that run, with no name',
      [await page.textContent('#eBoard .nm'), await page.textContent('#eBoard .sc')],
      ['—', run.pct + '%']);
    await page.reload();
    check('it is still there after a reload', await page.textContent('#board .sc'), run.pct + '%');
    check('no script errors', page.problems, []);
    check('nothing is requested from the internet', page.outside, []);
    await page.context().close();

    console.log('\nOld v1 records');
    page = await openGame(browser);
    const KEY = ['n', 'pub'].join('');          // the field v1 saved the account under
    const rec = (sid, pct, timeLeft, extra) => ({ sid, ts: 1, name: null, vehicle: 'car',
      cues: 50, pct, timeLeft, finished: true, passed: pct >= 90, ended: 'completed', ...extra });
    const load = async records => {
      await page.evaluate(r => localStorage.setItem('roadsense.sessions.v1', JSON.stringify(r)), records);
      await page.reload();
      return page.evaluate(() => (ownBest() || {}).sid || null);
    };
    check('a record with an account and one without both count; the higher score wins',
      await load([rec('guest', 94, 5, { [KEY]: null }), rec('signed', 88, 60, { [KEY]: KEY + '1abc' })]), 'guest');
    check('a crashed run never counts, whatever its score',
      await load([rec('crash', 100, 0, { finished: false }), rec('done', 70, 5)]), 'done');
    check('equal scores: more time left wins',
      await load([rec('slow', 90, 5), rec('fast', 90, 30)]), 'fast');
    check('only crashed runs: no best', await load([rec('crash', 100, 0, { finished: false })]), null);
    await load([rec('named', 90, 30, { name: 'Ana', [KEY]: KEY + '1abc' })]);
    check('a saved name is shown', await page.textContent('#board .nm'), 'Ana');
    check('no script errors', page.problems, []);
    await page.context().close();

    console.log('\nTyping never controls the game');
    page = await openGame(browser);
    const TEXT = 'Ana Paz 1234';
    /* lastPress records every press, so an even number of toggles cannot hide one. */
    const state = () => page.evaluate(() => JSON.stringify({ sid: G.sid, phase: G.phase,
      slot: G.player.slot, held, lastPress: G.controls.lastPress }));
    const phases = [
      ['on the start screen', async () => {}],
      ['during a run', () => page.click('#btnStart')],
      ['on the end screen', () => page.evaluate(() => finish('Test'))],
    ];
    for (const [where, go] of phases) {
      await go();
      for (const tag of ['input', 'textarea', 'div']) {
        await page.evaluate(tag => {
          const el = document.createElement(tag);
          el.id = 'probe';
          if (tag === 'div') el.setAttribute('contenteditable', '');
          el.style.cssText = 'position:fixed;top:0;left:0;width:200px;height:40px;z-index:99;'
            + 'user-select:text;-webkit-user-select:text';
          document.body.appendChild(el); el.focus();
        }, tag);
        const before = await state();
        await page.keyboard.type(TEXT);
        const typed = await page.evaluate(() => {
          const el = document.getElementById('probe');
          return el.value === undefined ? el.textContent.replace(/ /g, ' ') : el.value;
        });
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Enter');
        check((tag === 'div' ? 'editable text' : tag) + ' ' + where + ': gets every character, game unchanged',
          [typed, (await state()) === before], [TEXT, true]);
        await page.evaluate(() => document.getElementById('probe').remove());
      }
    }
    const overSid = await page.evaluate(() => G.sid);
    await page.keyboard.press('Enter');
    check('outside a text field, Enter still restarts',
      await page.evaluate(s => G.phase === 'running' && G.sid !== s, overSid));
    await page.keyboard.press('a');
    check('outside a text field, A still signals left', await page.evaluate(() => G.controls.indL));
    await page.keyboard.down('ArrowUp');
    const down = await page.evaluate(() => held.up);
    await page.keyboard.up('ArrowUp');
    check('outside a text field, the arrow is held, then released',
      [down, await page.evaluate(() => held.up)], [true, false]);
    check('no script errors', page.problems, []);
  } finally { await browser.close(); }

  console.log('\n' + '='.repeat(62) + '\n  ' + pass + ' passed, ' + fail + ' failed\n' + '='.repeat(62));
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
