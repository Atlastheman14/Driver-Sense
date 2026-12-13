/* screen-tests.js — home, coaching, pause, end, sharing and both languages (WP5).
 *
 *   node tests/screen-tests.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const jsQR = require('jsqr');
const { GAME, FILE, launch, openGame } = require('./browser');
const { loadDriver, checker } = require('./driver');
const { check, finish } = checker();

const phone = (width, height) => ({ viewport: { width, height }, hasTouch: true, isMobile: true });
const freeze = page => page.evaluate(() => { window.requestAnimationFrame = () => 0; return document.fonts.ready; });
/* A finished run on the end screen: 47 of 50 and one fault is 92%, which earns the code. */
const endRun = (page, points = 47, opts = {}) => page.evaluate(async ([points, { crash: hit }]) => {
  emptyRoad(); G.points = points; G.judged = G.completed = 50; G.run = '7K2M';
  G.lost = [{ n: 12, id: 'bump', why: 'why.sign', limit: 35, t: 1 }]; G.scoredFaults = [{ id: 'F3', t: 2, n: 5 }];
  if (hit) { crash(hit); show('scEnd'); } else finish(null);
  for (let i = 0; i < 100 && !SHARE; i++) await new Promise(r => setTimeout(r, 20));
}, [points, opts]);

async function main(){
  console.log('Testing ' + GAME);
  const html = fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1], css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const browser = await launch();

  console.log('\nHome');
  for (const [w, h] of [[320, 568], [360, 640], [390, 844], [412, 915]]) for (const lang of ['es', 'en']) {
    const page = await openGame(browser, phone(w, h));
    await page.evaluate(l => localStorage.setItem('roadsense.lang', l), lang); await page.reload(); await freeze(page); await loadDriver(page);
    const at = w + ' × ' + h + ', ' + lang;
    check(at + ': Jugar is fully visible without scrolling', await page.evaluate(() => {
      const r = document.getElementById('btnStart').getBoundingClientRect(); return r.top > 0 && r.bottom <= innerHeight && r.height >= 56; }));
    const small = {}, wide = [];
    const measure = async where => {
      const r = await page.evaluate(() => {
        const open = [...document.querySelectorAll('.sheet, .screen')].filter(e => !e.classList.contains('hidden')).pop();
        return { small: [...open.querySelectorAll('button, a, input')].filter(e => e.offsetParent).map(e => [e.id || e.textContent.trim().slice(0, 20), e.getBoundingClientRect()])
            .filter(([, b]) => b.width < 43.9 || b.height < 43.9).map(([n, b]) => n + ' ' + b.width.toFixed(0) + '×' + b.height.toFixed(0)), wide: open.scrollWidth > open.clientWidth };
      });
      if (r.small.length) small[where] = r.small; if (r.wide) wide.push(where);
    };
    await measure('home');
    await page.tap('#btnHow'); await measure('coaching'); await page.evaluate(() => openSheet('shGuide')); await measure('guide');
    await page.evaluate(() => { closeSheets(); openSheet('shBoard'); }); await measure('board');
    await page.evaluate(() => { closeSheets(); emptyRoad(); pause(); }); await measure('pause');
    await endRun(page); await page.evaluate(() => document.getElementById('btnReplay').classList.remove('hidden')); await measure('end');
    await page.tap('#btnEndHome'); await page.evaluate(() => document.getElementById('oldVersion').classList.remove('hidden'));      // as released
    await measure('home with the night tile');                                      // that run was a pass
    check(at + ': with three tiles Jugar is still in sight and no tile is too narrow for its words', await page.evaluate(() => [document.getElementById('btnStart').getBoundingClientRect().bottom <= innerHeight,
      [...document.querySelectorAll('.veh')].filter(v => v.offsetParent).map(v => [...v.querySelectorAll('span')].every(e => e.getBoundingClientRect().width <= v.clientWidth - 4))]), [true, [true, true, true]]);
    check(at + ': every button on every screen is at least 44 × 44', small, {});
    check(at + ': nothing is wider than the screen', wide, []);
    await page.context().close();
  }
  let page = await openGame(browser, phone(390, 844));
  await freeze(page); await loadDriver(page);
  check('no v1 setup options, no night tile yet', await page.evaluate(() =>
    [document.querySelectorAll('#scStart details, #scStart .opt').length, [...document.querySelectorAll('.veh')].filter(b => b.offsetParent).map(b => b.dataset.veh)]), [0, ['car', 'moto']]);
  check('Spanish unless English was chosen', await page.evaluate(() => [document.documentElement.lang, document.getElementById('btnStart').textContent.trim()]), ['es', 'Jugar']);
  check('the subtitle is exactly as locked, "jugando." in italic', await page.evaluate(() => document.querySelector('.sub').innerHTML), 'Aprende a conducir, <em>jugando.</em>');
  await page.tap('[data-lang="en"]');
  check('English at a tap', await page.evaluate(() => [document.documentElement.lang, document.getElementById('btnStart').textContent.trim(), document.querySelector('.sub').innerHTML]), ['en', 'Play', 'Learn to drive, <em>by playing.</em>']);
  await page.reload();
  check('and it is remembered', await page.evaluate(() => document.documentElement.lang), 'en');
  await page.tap('[data-lang="es"]'); await page.tap('.hero [data-mute]'); await page.reload();
  check('so is mute', await page.evaluate(() => [MUTED, document.querySelector('.hero [data-mute]').getAttribute('aria-label')]), [true, 'Activar sonido']);
  await page.context().close();

  console.log('\nFirst-run coaching');
  page = await openGame(browser, phone(390, 844)); await loadDriver(page);
  await page.tap('#btnStart');
  check('the first Jugar shows three cards, and the clock has not started', await page.evaluate(() => [G.phase, G.t, document.getElementById('cStep').textContent]), ['start', 0, '1 de 3']);
  const cards = [];
  for (let i = 0; i < 3; i++) { cards.push(await page.evaluate(() => document.getElementById('btnCoach').textContent)); await page.tap('#btnCoach'); }
  check('Siguiente, Siguiente, Empezar — and the run begins', [cards, await page.evaluate(() => G.phase)], [['Siguiente', 'Siguiente', 'Empezar'], 'running']);
  await page.evaluate(() => goHome()); await page.tap('#btnStart');
  check('the next Jugar goes straight to the road', await page.evaluate(() => G.phase), 'running');
  await page.evaluate(() => goHome()); await page.tap('#btnHow');
  for (let i = 0; i < 3; i++) await page.tap('#btnCoach');
  check('"¿Cómo se juega?" shows them again without starting a run', [await page.evaluate(() => G.phase), await page.isVisible('#shCoach')], ['start', false]);
  await page.context().close();
  const blocked = await browser.newContext(phone(390, 844));
  await blocked.addInitScript(() => Object.defineProperty(window, 'localStorage', { get(){ throw new Error('blocked'); } }));
  page = await blocked.newPage(); const trouble = []; page.on('pageerror', e => trouble.push(e.message));
  await page.goto(require('url').pathToFileURL(FILE).href); await loadDriver(page);
  await page.tap('#btnStart'); for (let i = 0; i < 3; i++) await page.tap('#btnCoach');
  await endRun(page); await page.tap('#btnAgain');
  check('with storage blocked the game still plays, and coaches once per visit', [trouble, await page.evaluate(() => G.phase)], [[], 'running']);
  await blocked.close();

  console.log('\nLanguages');
  page = await openGame(browser, phone(390, 844)); await freeze(page); await loadDriver(page);
  const used = [...script.matchAll(/\bt\('([\w.]+)'/g)].map(m => m[1]).concat([...html.matchAll(/data-t(?:-label|-alt)?="([\w.]+)"/g)].map(m => m[1]));
  // some keys are put together in the code, as in t('cue.' + id): those end in a dot here
  const whole = used.filter(k => !k.endsWith('.')), starts = used.filter(k => k.endsWith('.'));
  const quoted = [...script.matchAll(/'((?:why|crash|right|over|hint|end|coach|ui|road|hud|ctl|board|home)\.\w+)'(?!:)/g)].map(m => m[1]);
  check('every text the code asks for exists', await page.evaluate(k => [...new Set(k)].filter(k => !TEXT[k]), whole.concat(quoted)), []);
  check('and no text is left over', await page.evaluate(([keys, starts]) => Object.keys(TEXT).filter(k => !keys.includes(k) && !starts.some(s => k.startsWith(s))), [whole.concat(quoted), starts]), []);
  check('every text has both languages, and they differ where they should', await page.evaluate(() =>
    Object.entries(TEXT).filter(([k, v]) => v.length !== 2 || !v[0] || !v[1] || (v[0] === v[1] && !['ctl.gas'].includes(k))).map(([k]) => k)), []);
  check('both languages ask for the same values', await page.evaluate(() => Object.entries(TEXT).filter(([, v]) => {
    const n = s => (s.match(/\{\w+\}/g) || []).sort().join(); return n(v[0]) !== n(v[1]); }).map(([k]) => k)), []);
  /* Replace every text by a marker, walk through the whole game, and look for words without one. */
  const loose = await page.evaluate(async () => {
    for (const l of ['es', 'en']) for (const k in I18N[l]) I18N[l][k] = '§' + (I18N[l][k].match(/\{\w+\}/g) || []).join('');
    applyLanguage();
    const ok = /^(Road Sense|Km Cero|kmcero\.lat|ES|EN|v[\d.]+\S*|welbs41@blink\.sv|KC-\S*|[\d\s%:/·\-–−+—›✓…]*)$/, found = new Set();
    const look = () => { const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) { const n = walk.currentNode, s = n.textContent.trim();
        if (s && !s.includes('§') && !/^(SCRIPT|STYLE)$/.test(n.parentNode.tagName) && !ok.test(s)) found.add(s); }
      for (const e of document.querySelectorAll('[aria-label]')) if (!/§|Lightning/.test(e.getAttribute('aria-label'))) found.add('label ' + e.getAttribute('aria-label')); };
    let sign = false; const draw = CanvasRenderingContext2D.prototype.fillText, face = drawSignFace;
    window.drawSignFace = (...a) => { sign = true; face(...a); sign = false; };
    CanvasRenderingContext2D.prototype.fillText = function(s, ...a){ s = String(s); if (!sign && /[A-Za-zÁÉÍÓÚÑ]{2}/.test(s) && !s.includes('§')) found.add('canvas ' + s); draw.call(this, s, ...a); };
    look(); showCoach(0); look();
    for (const d of CUE_LIBRARY) for (const state of d.zone ? ['open', 'inzone'] : ['open']) for (const speed of [10, 100]) {
      emptyRoad(speed); const c = addCue(d.id, state === 'open' ? 250 : -200); c.state = state; G.ghost = { cue: c, t0: G.t, fade: null, alpha: 1, size: 80 }; render(); }
    emptyRoad(); G.lessons = [{ n: 10, start: 0, end: 9e9, shownAt: 0, over: false }]; render(); pause(); look();
    emptyRoad(); G.judged = G.completed = 50; G.points = 47; G.lost = [{ n: 3, id: 'dog', why: 'why.hit', t: 1 }]; G.scoredFaults = [{ id: 'F1', t: 1, n: 1 }]; finish(null);
    await new Promise(r => setTimeout(r, 400)); look();
    emptyRoad(); crash('crash.dog'); render();
    for (const run of ['rainRun', 'nightRun']) { emptyRoad(70); G[run] = true; G.t = 1; G.player.over60 = 1; render(); }
    emptyRoad(80); addCue('lim40', 900); simulate(() => { G.player.speed = 80; }, { seconds: 4 }); finish('over.time');
    openReplay(); render(); look(); PLAY.t += 60; render(); closeReplay();
    CanvasRenderingContext2D.prototype.fillText = draw; window.drawSignFace = face;
    return [...found];
  });
  check('nothing on any screen or on the road bypasses the text table', loose, ['canvas ALTO', 'canvas Km Cero', 'canvas Road Sense']);
  check('no script errors', page.problems, []);
  await page.context().close();

  console.log('\nBehind the screens');
  page = await openGame(browser, phone(390, 844)); await loadDriver(page);
  const drawn = () => page.evaluate(async () => { let n = 0; const real = window.render; window.render = () => { n++; real(); }; await new Promise(r => setTimeout(r, 300)); window.render = real; return n > 3; });
  const covered = [await drawn()];
  for (const go of [() => restart(), () => pause(), () => resume(), () => { emptyRoad(70); addCue('lim40', 900); simulate(() => { G.player.speed = 70; }, { seconds: 5 }); finish('over.time'); }, () => openReplay(), () => closeReplay(), () => goHome(), () => restart(), () => crash('crash.dog', 'tip.dog')]) { await page.evaluate(go); covered.push(await drawn()); }
  check('the road is drawn while you can see it, and only then (home, run, pause, run, end, replay, end, home, run, crash)', covered, [false, true, false, true, false, true, false, false, true, true]);
  await page.context().close();

  console.log('\nThe end screen');
  page = await openGame(browser, phone(390, 844)); await freeze(page); await loadDriver(page);
  await endRun(page);
  check('in the order\'s order', await page.evaluate(() => document.getElementById('btnReplay').classList.remove('hidden') || [...document.querySelector('#scEnd .page').children].filter(e => e.offsetParent).map(e => e.id || e.className || e.textContent)),
    ['result', 'eCode', 'eNew', 'eTop', 'eLost', 'btnReplay', 'eShare', 'second', 'card zap', 'stick']);
  const wa = await page.evaluate(() => [document.getElementById('eWa').href, document.getElementById('eCodeText').textContent, honduranDate()]);
  check('the WhatsApp link, exactly', wa[0], 'https://wa.me/50433751548?text=' + encodeURIComponent('¡Hola Km Cero! Completé Road Sense con 92% el ' + wa[2]
    + '. Mi código es ' + wa[1] + ' (partida 7K2M). Quiero mi 10% de descuento en el curso en línea.'));
  check('"Jugar otra vez" is in view without scrolling, and stays there', await page.evaluate(async () => {
    const s = document.getElementById('scEnd'), seen = () => { const r = document.getElementById('btnAgain').getBoundingClientRect(); return r.top > 0 && r.bottom <= innerHeight; };
    const a = seen(); s.scrollTop = s.scrollHeight / 2; const b = seen(); s.scrollTop = s.scrollHeight; return [a, b, seen()]; }), [true, true, true]);
  check('links: courses, Lightning, Blink', await page.evaluate(() => [...document.querySelectorAll('#scEnd a')].filter(a => a.id !== 'eWa').map(a => [a.href, a.target])),
    [['https://kmcero.lat/', '_blank'], ['lightning:welbs41@blink.sv', ''], ['https://pay.blink.sv/welbs41', '_blank']]);
  const px = await page.evaluate(async () => {
    const svg = document.querySelector('.qr').cloneNode(true); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', 330); svg.setAttribute('height', 330);
    const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.outerHTML); await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 330; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 330, 330); return [...g.getImageData(0, 0, 330, 330).data]; });
  const read = jsQR(Uint8ClampedArray.from(px), 330, 330);
  check('the QR reads as the Lightning address', [read && read.data, await page.evaluate(() => 'lightning:' + ZAP_ADDRESS)], ['lightning:welbs41@blink.sv', 'lightning:welbs41@blink.sv']);
  await endRun(page, 44);
  check('below 90% there is no code and no WhatsApp button', await page.isVisible('#eCode'), false);
  await endRun(page, 47, { crash: 'crash.dog' });
  check('nor after a crash', [await page.isVisible('#eCode'), await page.textContent('#eVerdict')], [false, 'CHOQUE']);
  await page.evaluate(() => { emptyRoad(); G.judged = G.completed = 3; G.points = 3; crash('crash.dog'); show('scEnd'); });
  check('a run too short for a score has nothing to share', [await page.textContent('#eScore'), await page.isVisible('#eShare')], ['—', false]);
  check('Enter on a button presses the button, and does not restart the run', await page.evaluate(() => {
    emptyRoad(); finish(null); const sid = G.sid; let pressed = 0;
    const b = document.getElementById('btnCopy'); b.addEventListener('click', () => pressed++, { once: true }); b.focus();
    const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }); b.dispatchEvent(e);
    return [G.sid === sid, e.defaultPrevented]; }), [true, false]);

  console.log('\nThe moment of a crash');
  const hit = await page.evaluate(() => {
    emptyRoad(80); const c = addCue('stopped', 700); let gap = null, drawn = 0;
    const real = render; const seen = () => { real(); if (!G.crashed) { drawn++; const a = playerBox(), [b] = hazardBoxes(c); gap = (Math.abs(a.y - b.y)) - (a.h + b.h) / 2; } };
    simulate(() => hold(80), { seconds: 5, each: seen }); real();
    return { crashed: !!G.crashed, overlap: -gap, hidden: document.getElementById('scEnd').classList.contains('hidden'), frozen: G.frozen === true };
  });
  check('the last picture is from before contact (' + (-hit.overlap).toFixed(0) + ' px apart)', [hit.crashed, hit.overlap <= 4, hit.frozen], [true, true, true]);
  await page.waitForTimeout(1700);
  check('it holds for a moment, then the end screen comes', [hit.hidden, await page.isVisible('#scEnd')], [true, true]);

  console.log('\nSharing');
  const share = (mode, nick = '') => page.evaluate(async ([mode, nick]) => {
    const log = { calls: 0, saved: 0, sync: false, data: null };
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: mode === 'none' ? undefined : () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: mode === 'none' ? undefined : d => { log.calls++; log.data = d;
      return mode === 'ok' ? Promise.resolve() : Promise.reject(Object.assign(new Error(mode), { name: mode })); } });
    const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function(){ if (this.download) log.saved++; else click.call(this); };
    document.getElementById('eShareNote').textContent = '';
    if (nick) { const box = document.getElementById('eNick'); box.value = nick; box.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 900)); }
    document.getElementById('btnShare').click(); log.sync = log.calls === 1;          // called before any wait
    await new Promise(r => setTimeout(r, 120)); HTMLAnchorElement.prototype.click = click;
    return { calls: log.calls, sync: log.sync, saved: log.saved, note: document.getElementById('eShareNote').textContent !== '',
      data: log.data && { text: log.data.text, url: log.data.url, type: log.data.files[0].type, name: log.data.files[0].name, big: log.data.files[0].size > 20000 } };
  }, [mode, nick]);
  await endRun(page);
  const sent = await share('ok');
  check('Share opens the phone\'s menu at once, with the picture, a text and the address', sent, { calls: 1, sync: true, saved: 0, note: false,
    data: { text: 'Saqué 92% en Road Sense, el juego de manejo de Km Cero. ¿Me ganas?', url: 'https://kmcero.lat/juego', type: 'image/png', name: 'road-sense-92.png', big: true } });
  const cancel = await share('AbortError');
  check('closing that menu does nothing more', [cancel.saved, cancel.note], [0, false]);
  const refused = await share('NotAllowedError');
  check('if sharing is refused, the picture is saved and a note says so', [refused.saved, refused.note], [1, true]);
  const none = await share('none');
  check('the same where there is no sharing at all', [none.calls, none.saved, none.note], [0, 1, true]);
  const words = await page.evaluate(async () => {
    const said = [], real = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(s, ...a){ said.push(String(s) + ' | ' + this.font); real.call(this, s, ...a); };
    const c = await drawShareCard({ score: 92, passed: true, discount: true }, cleanNick('  Ana   <b>Paz</b>!!  ')); CanvasRenderingContext2D.prototype.fillText = real;
    const plain = []; CanvasRenderingContext2D.prototype.fillText = function(s, ...a){ plain.push(String(s)); real.call(this, s, ...a); };
    await drawShareCard({ score: 60, passed: false, discount: false }, ''); CanvasRenderingContext2D.prototype.fillText = real;
    return { size: [c.width, c.height], said, plain, code: document.getElementById('eCodeText').textContent };
  });
  check('the picture is 1080 × 1350, with the nickname, score, badges, vehicle, date and address', [words.size, words.said.map(s => s.split(' | ')[0]).map(s => s.replace(/\d{4}-\d\d-\d\d/, 'DATE'))],
    [[1080, 1350], ['Km Cero', 'Road Sense', 'Ana bPazb', '92%', 'APROBADO', 'Descuento 10%', 'Carro · DATE', 'Juega en kmcero.lat/juego']]);
  check('in the brand fonts', words.said.every(s => /Zilla Slab|Archivo/.test(s.split(' | ')[1])));
  check('never the code or the run', words.said.concat(words.plain).some(s => /KC-|7K2M/.test(s)), false);
  check('a failed run gets no badge', words.plain.some(s => /APROBADO|Descuento/.test(s)), false);
  check('the copy button copies the address, or says how to', await page.evaluate(async () => {
    const note = () => document.getElementById('eCopyNote').textContent; let got = null;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async s => { got = s; } } });
    document.getElementById('btnCopy').click(); await new Promise(r => setTimeout(r, 60)); const a = note();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); const real = document.execCommand; document.execCommand = () => false;
    document.getElementById('btnCopy').click(); await new Promise(r => setTimeout(r, 60)); const b = note(); document.execCommand = real; return [got, a, b]; }),
    ['welbs41@blink.sv', 'Copiado', 'Mantén presionada la dirección para copiarla']);

  console.log('\nBrand');
  check('all six fonts load', await page.evaluate(async () => { await Promise.all([...document.fonts].map(f => f.load())); return [...document.fonts].filter(f => f.status === 'loaded').length; }), 6);
  const outsideSigns = script.replace(/const SIGN = \{[^}]*\}/, ''), page_ = html.replace(/<script>[\s\S]*<\/script>/, '').replace(/<svg class="qr"[\s\S]*?<\/svg>/, '');
  check('no pure white or black outside road signs and the QR', [outsideSigns, page_].flatMap(s => s.match(/#fff(?:fff)?\b|#000(?:000)?\b|(?<=[:'"])(?:white|black)(?=[;'"])/gi) || []), []);
  check('no gradients in the interface', /gradient\(/.test(css), false);
  const brand = fs.readFileSync(path.join(path.dirname(FILE), 'assets/brand/km-cero-placa-verde.svg'), 'utf8');
  check('the plate on the picture is the brand file\'s, shape for shape', await page.evaluate(() => [PLATE[0], PLATE[1], PLATE[3]]).then(p => p.every(d => brand.includes('d="' + d + '"'))));
  check('every hazard stands out 3:1 against the road', await page.evaluate(() => {
    const lum = (r, g, b) => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
    const road = lum(0x3E, 0x39, 0x31), weak = [], k = cv.width / CONFIG.W;
    for (const d of CUE_LIBRARY.filter(d => d.kind === 'hazard')) {
      emptyRoad(); const c = addCue(d.id, 200); c.state = 'open'; if (d.from) c.clock = { dog: .75, chickens: .7, pedLaneStep: .8, centreTurner: .85, sideRoad: .9, pedestrian: .7, child: .5 }[d.id];
      const hud = d.hud; void hud; const plate0 = plate; window.plate = () => 0; render(); window.plate = plate0;
      const boxes = d.id === 'pothole' ? [{ x: laneX(0) + curveX(c.worldY), y: c.worldY, w: 70, h: 44 }] : hazardBoxes(c).slice(0, 3); let strong = 0, all = 0;
      for (const b of boxes) { const x = CONFIG.roadLeftX + b.x - CAM_X, y = screenY(b.y), img = ctx.getImageData((x - b.w / 2) * k, (y - b.h / 2) * k, b.w * k, b.h * k).data;
        for (let i = 0; i < img.length; i += 16) { all++; const l = lum(img[i], img[i + 1], img[i + 2]); if ((Math.max(l, road) + .05) / (Math.min(l, road) + .05) >= 2.95) strong++; } }
      if (strong / all < .12) weak.push(d.id + ' ' + (strong / all).toFixed(2)); }
    return weak; }), []);
  check('no script errors, nothing asked from the internet', [page.problems, page.outside], [[], []]);
  await page.context().close();

  console.log('\nInside a frame, as on kmcero.lat/juego');
  const site = await browser.newContext(phone(390, 844));
  await site.route('**/*', route => { const u = new URL(route.request().url());
    if (u.host === 'site.test') return route.fulfill({ contentType: 'text/html', body: '<body style="margin:0"><iframe style="border:0;width:390px;height:760px" allow="fullscreen; autoplay" src="https://game.test/index.html"></iframe>' });
    const f = path.join(path.dirname(FILE), decodeURIComponent(u.pathname)), type = { '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }[path.extname(f)];
    return fs.existsSync(f) ? route.fulfill({ contentType: type, body: fs.readFileSync(f) }) : route.fulfill({ status: 404 }); });
  page = await site.newPage(); const frameErrors = []; page.on('pageerror', e => frameErrors.push(e.message));
  await page.goto('https://site.test/'); const frame = page.frame({ url: /game\.test/ });
  await frame.evaluate(() => document.fonts.ready); await loadDriver(frame);
  await frame.locator('#btnStart').tap(); for (let i = 0; i < 3; i++) await frame.locator('#btnCoach').tap();
  const started = await frame.evaluate(() => G.phase);
  await endRun(frame);
  const code = await frame.textContent('#eCodeText');
  await frame.locator('#btnShare').tap(); await page.waitForTimeout(400);
  check('it plays, gives a code, and falls back to saving the picture', [started, /^KC-\w{4}$/.test(code), (await frame.textContent('#eShareNote')) !== '', frameErrors], ['running', true, true, []]);
  await site.close();

  await browser.close();
  finish();
}
main().catch(e => { console.error(e); process.exit(1); });
