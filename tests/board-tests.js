/* board-tests.js — the public score board (WP6), against a fake server. Nothing here
 * touches the real board.
 *
 *   node tests/board-tests.js
 */
'use strict';
const { GAME, launch, openGame } = require('./browser');
const { loadDriver, checker } = require('./driver');
const { check, finish } = checker();

async function main(){
  console.log('Testing ' + GAME);
  const browser = await launch();
  const page = await openGame(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; return document.fonts.ready; });
  await loadDriver(page);
  /* The fake server: `reply` decides what each request gets; every request is kept. */
  await page.evaluate(() => {
    window.sent = []; window.reply = () => ({ status: 200, body: [] });
    window.fetch = (url, o = {}) => { sent.push({ url, method: o.method || 'GET', headers: { ...o.headers }, body: o.body ? JSON.parse(o.body) : null });
      const r = reply(sent[sent.length - 1]);
      if (r === 'offline') return Promise.reject(new TypeError('Failed to fetch'));
      if (r === 'silent') return new Promise((_, no) => o.signal.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
      return Promise.resolve({ ok: r.status < 300, status: r.status, json: async () => r.body }); };
    window.wait = ms => new Promise(r => setTimeout(r, ms));
    window.fresh = () => { BOARD.month.state = BOARD.all.state = 'none'; BOARD_TAB = 'month'; sent.length = 0; };
    window.ended = (points = 47, o = {}) => { emptyRoad(); G.points = points; G.judged = G.completed = o.judged || 50; G.t = o.t || 200; Object.assign(G, o.set || {});
      if (o.crash) { crash(o.crash); show('scEnd'); } else finish(o.reason || null); sent.length = 0; };
    window.post = async name => { document.getElementById('eNick').value = name; document.getElementById('btnPost').click(); await wait(30);
      return document.getElementById('ePostNote').textContent; };
  });
  const run = (fn, arg) => page.evaluate(fn, arg);
  const ROWS = [['Ana Paz', 98, 'car'], ['Beto', 96, 'moto'], ['ana paz', 94, 'car'], ['<img src=x onerror=alert(1)>', 92, 'car']].map(([nickname, score, vehicle]) => ({ nickname, score, vehicle, created_at: '2026-12-11T10:00:00Z' }));

  console.log('\nReading');
  const read = await run(async () => { fresh(); document.getElementById('btnBoard').click(); await wait(30); const month = sent[0];
    document.querySelector('[data-tab="all"]').click(); await wait(30); return { month, all: sent[1], start: honduranDate().slice(0, 7), key: SUPABASE_KEY }; });
  const BASE = 'https://lepjthicxnyncdnyckeg.supabase.co/rest/v1/scores?select=nickname,score,vehicle,night,rain,created_at&order=score.desc,created_at.asc&limit=100';
  check('this month: the exact address, from midnight on the 1st in Honduras', [read.month.method, read.month.url], ['GET', BASE + '&created_at=gte.' + read.start + '-01T06:00:00Z']);
  check('all time', read.all.url, BASE);
  check('a publishable key travels in apikey only', read.month.headers, { apikey: read.key });
  check('it is not a secret key', /^sb_publishable_/.test(read.key));
  check('an older key is also sent as a bearer', await run(async () => {
    // SUPABASE_KEY is fixed, so run the same function with an older kind of key in its place
    const ask = new Function('SUPABASE_KEY', 'SUPABASE_URL', 'BOARD_WAIT', 'return ' + askBoard.toString())('eyJabc', 'https://x.test', 5000);
    sent.length = 0; await ask('?a=1'); return [sent[0].url, sent[0].headers]; }), ['https://x.test/rest/v1/scores?a=1', { apikey: 'eyJabc', Authorization: 'Bearer eyJabc' }]);
  check('at 23:00 on 30 November in Honduras the month is still November', await run(() => {
    const real = honduranDate; window.honduranDate = () => real(new Date('2026-12-01T05:00:00Z')); const q = boardQuery('month'); window.honduranDate = real; return q.split('gte.')[1]; }), '2026-11-01T06:00:00Z');
  const shown = await run(async rows => { fresh(); reply = () => ({ status: 200, body: rows }); openBoard(); await wait(30);
    return { text: [...document.querySelectorAll('.rank')].map(r => [...r.children].map(c => c.textContent)), injected: document.querySelectorAll('#boardList img').length }; }, ROWS);
  check('place, nickname, vehicle and score, each nickname once with its best', shown.text, [['1.', 'Ana Paz', 'Carro', '98%'], ['2.', 'Beto', 'Moto', '96%'], ['3.', '<img src=x onerror=alert(1)>', 'Carro', '92%']]);
  check('a nickname is never read as code', shown.injected, 0);
  check('a moon or a raindrop next to night and rain scores, and nothing next to the rest', await run(async () => { fresh();
    reply = () => ({ status: 200, body: [['A1', true, false], ['B1', false, true], ['C1', false, false]].map(([nickname, night, rain], i) => ({ nickname, score: 99 - i, vehicle: 'car', night, rain })) });
    openBoard(); await wait(30); return [...document.querySelectorAll('.rank .veh2')].map(v => { const i = v.querySelector('i'); return i && [i.getAttribute('aria-label'), i.querySelector('use').getAttribute('href')]; }); }),
    [['de noche', '#i-moon'], ['con lluvia', '#i-drop'], null]);
  check('twenty at most', await run(async () => { fresh(); reply = () => ({ status: 200, body: Array.from({ length: 60 }, (_, i) => ({ nickname: 'P' + i, score: 100 - i, vehicle: 'car' })) }); openBoard(); await wait(30); return document.querySelectorAll('.rank').length; }), 20);
  check('reopening within 30 s asks nothing again', await run(async () => { sent.length = 0; closeSheets(); openBoard(); await wait(20); return sent.length; }), 0);
  const message = () => run(async () => { openBoard(); await wait(30); return document.getElementById('boardList').textContent; });
  await run(() => { fresh(); reply = () => ({ status: 200, body: [] }); });
  check('nobody yet', await message(), 'Todavía no hay puntajes. ¡Sé el primero!');
  for (const [what, r] of [['refused', { status: 401, body: {} }], ['server trouble', { status: 503, body: {} }], ['offline', 'offline'], ['a reply that is not a list', { status: 200, body: { x: 1 } }]]) {
    await run(r => { fresh(); reply = () => r; }, r);
    check(what + ': Tabla no disponible', await message(), 'Tabla no disponible');
  }
  check('no answer: "Cargando…", and it gives up after 5 s', await run(async () => { fresh(); reply = () => 'silent'; const t0 = Date.now(); openBoard(); await wait(50); const a = document.getElementById('boardList').textContent;
    while (BOARD.month.state === 'loading' && Date.now() - t0 < 9000) await wait(50); return [a, document.getElementById('boardList').textContent, Math.round((Date.now() - t0) / 1000)]; }), ['Cargando…', 'Tabla no disponible', 5]);

  console.log('\nPosting');
  const posted = await run(async () => { fresh(); closeSheets(); reply = () => ({ status: 201, body: null }); ended(47, { t: 200.4 }); const note = await post('  Ana   Paz '); return { note, n: sent.length, req: sent[0],
    button: document.getElementById('btnPost').classList.contains('hidden'), see: document.getElementById('btnSeeBoard').classList.contains('hidden') }; });
  check('one POST with exactly this, and "Publicado"', [posted.note, posted.n, posted.req.method, posted.req.url, posted.req.headers, posted.req.body],
    ['Publicado', 1, 'POST', 'https://lepjthicxnyncdnyckeg.supabase.co/rest/v1/scores', { apikey: read.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      { nickname: 'Ana Paz', score: 94, vehicle: 'car', duration_s: 200, night: false, rain: false }]);
  check('then the button makes way for "Ver la tabla"', [posted.button, posted.see], [true, false]);
  check('a run is never posted twice', await run(async () => { await postScore(); await post('Otro'); return sent.length; }), 1);
  check('two quick taps send one', await run(async () => { ended(); document.getElementById('eNick').value = 'Ana'; document.getElementById('btnPost').click(); document.getElementById('btnPost').click(); await wait(40); return sent.length; }), 1);
  check('your own row stands out', await run(async rows => { reply = () => ({ status: 200, body: rows }); ended(49); reply = () => ({ status: 201 }); await post('Ana Paz'); reply = () => ({ status: 200, body: rows });
    document.getElementById('btnSeeBoard').click(); await wait(40); const me = [...document.querySelectorAll('.rank.me')].map(r => r.children[1].textContent); closeSheets(); return me; }, ROWS), ['Ana Paz']);
  check('motorcycle, rain and night are sent', await run(async () => { VEHICLE = 'moto'; reply = () => ({ status: 201 }); ended(47, { set: { rainRun: true, nightRun: true } }); await post('Ana'); VEHICLE = 'car'; const b = sent[0].body; return [b.vehicle, b.rain, b.night]; }), ['moto', true, true]);
  check('the time is always one the board accepts', await run(async () => { const out = []; for (const t of [12, 419.8, 500]) { ended(47, { t }); await post('Ana'); out.push(sent[0].body.duration_s); } return out; }), [60, 420, 420]);

  console.log('\nWho can post');
  const button = o => run(o => { ended(47, o); return !document.getElementById('btnPost').classList.contains('hidden'); }, o);
  check('a finished run, even below 80%', [await button({}), await run(() => { ended(30); return !document.getElementById('btnPost').classList.contains('hidden'); })], [true, true]);
  check('never a crash or an early ending', [await button({ crash: 'crash.dog' }), await button({ reason: 'over.time', judged: 40 }), await button({ reason: 'over.pedLane', judged: 20 })], [false, false, false]);
  check('not even by force', await run(async () => { ended(47, { crash: 'crash.dog' }); await post('Ana'); await postScore(); return sent.length; }), 0);

  console.log('\nNicknames');
  const rude = ['puta', 'PUTA', 'p.u.t.a', 'p u t a', 'puuuta', 'Put4', 'hijueputa', 'pendejo', 'Cabrón', 'coño', 'Mierda 1', 'culero', 'verga', 'la verga', 'marica', 'fuck', 'fuuuck you', 'sh1t', 'b1tch', 'asshole', 'n1gg', 'Hitler', 'nazi', 'dick', 'sexo', 'El Violador', 'kkk', 'di puta', 'Puto 99'];
  check('rude ones are caught, dressed up or not', await run(list => list.filter(n => !rudeName(n)), rude), []);
  const fine = ['Ana Paz', 'Vergara', 'Maricela', 'Maricruz', 'José', 'Niño 504', 'Cono', 'El Conde', 'Analía', 'Dickson', 'Isis', 'Cipote', 'Roatán 1', 'Computadora', 'Diputado', 'La Disputa', 'Essex', 'Therapist', 'Peña', 'Marisol', 'Concha', 'Negro', 'Cocky', 'Perla', 'Zorrilla', 'Cucumber'];
  check('ordinary names are not', await run(list => list.filter(n => rudeName(n)), fine), []);
  check('the list has at least 40 entries', await run(() => RUDE_STEMS.length + RUDE_WORDS.length >= 40));
  check('a rude, empty or one-letter nickname is never sent: "Elige otro nombre"', await run(async () => { ended(); const notes = []; for (const n of ['puta', '', ' ', 'x', '🚗🚗']) notes.push(await post(n)); return [sent.length, [...new Set(notes)]]; }), [0, ['Elige otro nombre']]);
  check('then a good one can still be posted', await run(async () => { reply = () => ({ status: 201 }); const n = await post('Ana'); return [n, sent.length]; }), ['Publicado', 1]);
  check('only what the database accepts is ever sent', await run(async () => { const bad = []; for (const n of ["Ana'; drop table", '  <b>Ana</b>  ', 'A'.repeat(40), 'Ñandú_1.-', 'José  María   López Z']) { ended(); await post(n);
    if (!sent[0] || !/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 ._-]{2,16}$/.test(sent[0].body.nickname)) bad.push(n); } return bad; }), []);

  console.log('\nWhen it fails');
  check('refused by the board: "No se pudo publicar", and it can be tried again', await run(async () => { ended(); reply = () => ({ status: 400, body: { message: 'rate limit' } }); const a = await post('Ana'); reply = () => ({ status: 201 }); const b = await post('Ana'); return [a, b, sent.length]; }), ['No se pudo publicar', 'Publicado', 2]);
  check('no connection: "Tabla no disponible"', await run(async () => { ended(); reply = () => 'offline'; return [await post('Ana'), G.phase, document.getElementById('btnPost').disabled]; }), ['Tabla no disponible', 'over', false]);
  check('trying again first asks whether it had arrived; if so, it is not sent twice', await run(async () => { sent.length = 0; reply = q => q.method === 'GET' ? { status: 200, body: [{ score: 94 }] } : { status: 201 }; const n = await post('Ana'); return [n, sent.map(q => q.method), /nickname=eq\.Ana&score=eq\.94&vehicle=eq\.car&created_at=gte\./.test(sent[0].url)]; }), ['Publicado', ['GET'], true]);
  check('if it had not, it is sent', await run(async () => { ended(); reply = () => 'offline'; await post('Ana'); sent.length = 0; reply = q => q.method === 'GET' ? { status: 200, body: [] } : { status: 201 }; return [await post('Ana'), sent.map(q => q.method)]; }), ['Publicado', ['GET', 'POST']]);
  check('a slow answer never writes on the next run\'s screen', await run(async () => { ended(); let go; const real = fetch; window.fetch = () => new Promise(r => { go = () => r({ ok: true, status: 201 }); });
    document.getElementById('eNick').value = 'Ana'; document.getElementById('btnPost').click(); await wait(10); restart(); ended(40); go(); await wait(30); window.fetch = real;
    return [document.getElementById('ePostNote').textContent, document.getElementById('btnPost').classList.contains('hidden')]; }), ['', false]);

  check('playing and finishing a run asks the internet for nothing', await run(async () => { sent.length = 0; restart(); simulate(carefulDriver, { seconds: 60 }); finish(null); applyLanguage(); goHome(); await wait(30); return sent.length; }), 0);
  check('no script errors', [page.problems, page.outside], [[], []]);
  await browser.close();
  finish();
}
main().catch(e => { console.error(e); process.exit(1); });
