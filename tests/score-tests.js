/* score-tests.js — the score, passing, the discount code and its checking page (WP4).
 *
 *   node tests/score-tests.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { GAME, FILE, launch, openGame } = require('./browser');
const { loadDriver, checker } = require('./driver');
const { check, finish } = checker();
const VERIFY = path.join(path.dirname(FILE), 'verificar.html');

async function main(){
  console.log('Testing ' + GAME);
  const browser = await launch(), page = await openGame(browser);
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await loadDriver(page);
  const run = (fn, arg) => page.evaluate(fn, arg);
  const end = (points, opts = {}) => page.evaluate(async ([points, { faults = 0, judged = 50, reason = null, crash: hit = null }]) => {
    emptyRoad(); G.points = points; G.judged = G.completed = judged;
    G.scoredFaults = Array.from({ length: faults }, (_, i) => ({ id: 'F' + (i % 4 + 1), t: i, n: 1 }));
    if (hit) crash(hit); else finish(reason);
    await new Promise(r => setTimeout(r, 30));
    const $ = id => document.getElementById(id);
    return { score: $('eScore').textContent, verdict: $('eVerdict').textContent, label: $('eLabel').textContent,
             code: $('eCode').classList.contains('hidden') ? null : $('eCodeText').textContent };
  }, [points, opts]);

  console.log('\nPassing and the discount');
  const r80 = await end(40), r79 = await end(39.5), r90 = await end(45), r89 = await end(44.5);
  check('80% passes, with no code', [r80.score, r80.verdict, r80.code], ['80%', 'APROBADO', null]);
  check('79% does not', [r79.score, r79.verdict], ['79%', 'NO APROBADO']);
  check('90% earns a code', [r90.score, r90.verdict, /^KC-[0-9A-HJKMNP-TV-Z]{4}$/.test(r90.code)], ['90%', 'APROBADO', true]);
  check('89% does not', [r89.score, r89.code], ['89%', null]);
  const r94 = await end(50, { faults: 3 });
  check('50 of 50 with 3 faults is 94%', [r94.score, r94.code !== null], ['94%', true]);
  check('faults can cost the discount', (await end(46, { faults: 2 })).code, null);
  const crashed = await end(48, { crash: 'Head-on collision' });
  check('a crash at 96%, even on the last cue, is CHOQUE: not passed, no code', crashed, { score: '96%', verdict: '', label: 'CHOQUE', code: null });
  const late = await end(48, { judged: 49, reason: 'Ran out of time' });
  check('49 cues at 98% when time runs out: NO APROBADO, no code', [late.verdict, late.label !== 'CHOQUE', late.code], ['NO APROBADO', true, null]);

  console.log('\nWhat counts');
  check('the score does not dip while a cue is only announced', await run(() => {
    emptyRoad(50); G.points = G.judged = 12; const c = addCue('lim60', 1000), seen = new Set();
    simulate(() => hold(50), { seconds: 15, until: () => c.scored, each: () => seen.add(pct()) }); return [...seen]; }), [100]);
  check('the hazard you crash into counts as a lost cue', await run(() => {
    emptyRoad(80); G.points = G.judged = 12; addCue('stopped', 700); simulate(() => hold(80), { seconds: 5 });
    return [G.crashed.reason, G.judged, pct(), G.lost.map(l => l.id)]; }), ['Hit a stopped vehicle', 13, 92, ['stopped']]);
  check('the same fault twice within 5 s counts once, again after 5 s', await run(() => {
    emptyRoad(40); scoredFault('F3'); G.t += 4.9; scoredFault('F3'); const n = G.scoredFaults.length; G.t += 0.2; scoredFault('F3'); return [n, G.scoredFaults.length]; }), [1, 2]);
  check('different faults at once all count', await run(() => { emptyRoad(); scoredFault('F1'); scoredFault('F3'); return faults(); }), 'F1 F3');

  console.log('\nRain and night runs (chosen in WP7)');
  const mode = (o, speed, seconds, keys = []) => page.evaluate(([o, speed, seconds, keys]) => {
    emptyRoad(speed); Object.assign(G, o); G.t = 0; for (const k of keys) press(k);
    simulate(() => hold(speed), { seconds }); return faults(); }, [o, speed, seconds, keys]);
  check('rain, wipers off after 5 s: F5, once only', await mode({ rainRun: true }, 50, 14), 'F5');
  check('rain, wipers on: nothing', await mode({ rainRun: true }, 50, 6, ['wipers']), '');
  check('night, headlights off after 5 s: F6, once only', await mode({ nightRun: true }, 50, 14), 'F6');
  check('night, headlights on: nothing', await mode({ nightRun: true }, 50, 6, ['lights']), '');
  check('rain at 70 for 4 s: F7', await mode({ rainRun: true }, 70, 4, ['wipers']), 'F7');
  check('rain at 70 for 1.5 s: nothing', await mode({ rainRun: true }, 70, 1.5, ['wipers']), '');
  check('an ordinary run at 80: nothing', await mode({}, 80, 12), '');

  console.log('\nTus 3 lecciones');
  const top = (lost, faultIds) => page.evaluate(([lost, faultIds]) => {
    emptyRoad(); G.judged = G.completed = 50; G.points = 50 - lost.length;
    G.lost = lost.map(([id, t]) => ({ n: 1, id, label: CUE_LIBRARY.find(d => d.id === id).label, why: 'x', t }));
    G.scoredFaults = faultIds.map(([id, t]) => ({ id, t, n: 1 }));
    finish(null); return document.getElementById('eTop').innerText.split('\n').filter(Boolean); }, [lost, faultIds]);
  const three = await top([['bump', 10], ['dog', 20], ['bump', 30], ['school', 5], ['stopline', 40]], [['F3', 50], ['F3', 60], ['F3', 70]]);
  check('the three that cost most, with their tips: most frequent first, then earliest', three, ['Tus 3 lecciones',
    'Pon la direccional antes de cambiar de carril.', '3 veces', 'Baja a 35 o menos antes del túmulo.', 'Túmulo · 2 veces',
    'Zona escolar: velocidad mínima y atención total.', 'Zona escolar · 1 vez']);
  check('cues with the same tip are one lesson', await top([['curveL', 1], ['curveR', 2]], []),
    ['Tu lección', 'Antes de la curva, baja a 50 y mantenla hasta salir.', 'Curva a la izquierda · Curva a la derecha · 2 veces']);
  check('nothing lost', await top([], []), ['¡Manejo impecable! Sigue así.']);
  check('no praise after a crash', await run(() => { emptyRoad(); crash('Head-on collision'); return document.getElementById('eTop').innerText; }), '');

  console.log('\nThe code');
  const code = (...a) => page.evaluate(a => refCode(...a), a);
  const real = await code(94, '2026-12-11', '7K2M');
  check('the same result always gives the same code', await code(94, '2026-12-11', '7K2M'), real);
  const others = await Promise.all([code(96, '2026-12-11', '7K2M'), code(94, '2026-12-12', '7K2M'), code(94, '2026-12-11', '7K2N')]);
  check('changing the score, the date or the run changes it', others.includes(real), false);
  check('every run gets its own 4 characters, without I, L, O or U', await run(() => {
    const ids = new Set(Array.from({ length: 2000 }, newRunId)); return [ids.size > 1990, [...ids].every(i => /^[0-9A-HJKMNP-TV-Z]{4}$/.test(i))]; }), [true, true]);
  check('at 23:30 in Honduras it is still that day; at 00:30 the next', await run(() =>
    [honduranDate(new Date('2026-12-12T05:30:00Z')), honduranDate(new Date('2026-12-12T06:30:00Z'))]), ['2026-12-11', '2026-12-12']);
  const shown = await page.evaluate(async () => { emptyRoad(); G.points = 47; G.judged = G.completed = 50; finish(null); await new Promise(r => setTimeout(r, 30));
    return { code: document.getElementById('eCodeText').textContent, info: document.getElementById('eCodeInfo').textContent, note: document.getElementById('eCodeNote').textContent, run: G.run }; });
  check('the end screen shows score, date, run and what to do', [shown.info.includes('94%'), /\d{4}-\d{2}-\d{2}/.test(shown.info), shown.info.includes(shown.run), shown.note],
    [true, true, true, 'Envía una captura de esta pantalla junto con tu código.']);
  check('where codes cannot be made, it says so instead of failing', await page.evaluate(async () => {
    const real = refCode; window.refCode = async () => { throw new Error('insecure'); };
    emptyRoad(); G.points = 50; G.judged = G.completed = 50; finish(null); await new Promise(r => setTimeout(r, 30)); window.refCode = real;
    return [G.phase, document.getElementById('eCodeNote').textContent.startsWith('No se pudo crear tu código')]; }), ['over', true]);

  console.log('\nverificar.html');
  const block = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n').match(/\/\* ref-code:start \*\/[\s\S]*?\/\* ref-code:end \*\//)[0];
  check('it makes codes exactly as the game does', block(VERIFY) === block(FILE));
  check('the game never links to it', fs.readFileSync(FILE, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').includes('verificar'), false);
  const v = await page.context().newPage(), problems = [];
  v.on('pageerror', e => problems.push(e.message));
  v.on('request', r => { if (!r.url().startsWith('file:')) page.outside.push(r.url()); });
  await v.goto(pathToFileURL(VERIFY).href);
  const info = shown.info.match(/Puntaje (\d+)% · Fecha (\S+) · Partida (\S+)/).slice(1);
  const ask = async (score, date, runId, typed) => {
    await v.fill('#score', score); await v.fill('#date', date); await v.fill('#run', runId); await v.fill('#code', typed);
    await v.click('button'); await v.waitForTimeout(30); return v.textContent('#word');
  };
  check('a real code, typed from the end screen', await ask(...info, shown.code), 'Válido');
  check('in lower case, without the KC-, with spaces', await ask(info[0] + '%', info[1], info[2].toLowerCase(), ' ' + shown.code.slice(3).toLowerCase() + ' '), 'Válido');
  check('a date typed with slashes', await ask(info[0], info[1].replace(/-/g, '/'), info[2], shown.code), 'Válido');
  check('day first is refused, not misread', await ask(info[0], info[1].split('-').reverse().join('-'), info[2], shown.code), 'No válido');
  const last = shown.code.slice(-1), altered = shown.code.slice(0, -1) + (last === '7' ? '8' : '7');
  check('one altered character', await ask(...info, altered), 'No válido');
  check('a better score than the real one', await ask('100', info[1], info[2], shown.code), 'No válido');
  const old = async (days, score = 94) => v.evaluate(async ([days, score]) => {
    const d = new Date(Date.parse('2026-12-11') - days * 864e5).toISOString().slice(0, 10);
    return (await verify(score, d, '7K2M', await refCode(score, d, '7K2M'), '2026-12-11'))[0]; }, [days, score]);
  check('30 days old is valid, 31 has expired', [await old(30), await old(31)], ['valid', 'expired']);
  check('a date in the future, or a score below 90, is never valid', [await old(-1), await old(1, 88)], ['invalid', 'invalid']);
  check('no script errors', [page.problems, problems], [[], []]);
  check('neither page asks the internet for anything', page.outside, []);

  await browser.close();
  finish();
}
main().catch(e => { console.error(e); process.exit(1); });
