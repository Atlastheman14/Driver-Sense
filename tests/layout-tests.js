/* layout-tests.js — the play screen on real phone sizes, with emulated touch (WP2 §2.6-2.7).
 *
 *   node tests/layout-tests.js
 */
'use strict';
const { GAME, launch, openGame } = require('./browser');
const { loadDriver, checker } = require('./driver');
const { check, finish } = checker();

const phone = (width, height) => ({ viewport: { width, height }, hasTouch: true, isMobile: true });

/* Most of these tests are about playing: skip the first-run cards. */
const open = async (browser, size) => { const page = await openGame(browser, size);
  await page.evaluate(() => { localStorage.setItem('roadsense.coached', '1'); return document.fonts.ready; }); return page; };

async function main(){
  console.log('Testing ' + GAME);
  const browser = await launch();

  for (const [w, h] of [[360, 640], [390, 844], [412, 915]]) {
    console.log('\n' + w + ' × ' + h);
    const page = await open(browser, phone(w, h));
    await page.tap('#btnStart');
    await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
    await page.waitForTimeout(50);
    await loadDriver(page);

    const boxes = await page.evaluate(() => {
      render();
      const s = stage.getBoundingClientRect(), k = CONFIG.W / s.width, out = { ...LAYOUT };
      const dom = (name, el) => { const r = el.getBoundingClientRect();
        out[name] = [(r.left - s.left) * k, (r.top - s.top) * k, (r.right - s.left) * k, (r.bottom - s.top) * k]; };
      document.querySelectorAll('#hud .chip').forEach((el, i) => dom('chip ' + i, el));
      dom('pause button', document.getElementById('btnPause'));
      document.querySelectorAll('.ped').forEach(el => dom(el.id, el));
      document.querySelectorAll('.abtn').forEach(el => dom(el.dataset.act, el));
      return out;
    });
    const inside = { 'chip 0': 'hud', 'chip 1': 'hud', 'chip 2': 'hud', 'pause button': 'pause' };
    const hits = (a, b) => a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5;
    const clashes = [], names = Object.keys(boxes);
    names.forEach((a, i) => names.slice(i + 1).forEach(b => {
      if (inside[a] !== b && inside[b] !== a && hits(boxes[a], boxes[b])) clashes.push(a + ' / ' + b);
    }));
    check('no two boxes on the play screen overlap', clashes, []);
    check('page elements stay inside their boxes', Object.entries(inside).filter(([el, box]) =>
      boxes[el][0] < boxes[box][0] - 0.5 || boxes[el][1] < boxes[box][1] - 0.5
      || boxes[el][2] > boxes[box][2] + 0.5 || boxes[el][3] > boxes[box][3] + 0.5), []);
    check('the car and the rear-view arrow clear every box, in every lane, even mid-bend', await page.evaluate(() => {
      const bad = new Set();
      for (const side of ['curveL', 'curveR']) for (const slot of [-1, 0, 1, 2]) for (let y = -300; y < 1500; y += 50) {
        emptyRoad(); addCue(side, 0); G.player.worldY = y; setCamera();
        const x = slotCenterX(slot, y), car = [x - 24, 553, x + 24, 637], arrow = rearArrowBox(x);
        if (arrow[0] < 0 || arrow[2] > CONFIG.W) bad.add('arrow off the canvas in slot ' + slot);
        for (const [n, b] of [...Object.entries(LAYOUT), ['car', car]]) for (const [m, c] of [['car', car], ['arrow', arrow]])
          if (n !== m && c[0] < b[2] && b[0] < c[2] && c[1] < b[3] && b[1] < c[3]) bad.add(m + ' / ' + n);
      }
      return [...bad];
    }), []);
    check('every button is at least 44 × 44', await page.evaluate(() =>
      [...document.querySelectorAll('#btnPause, .ped, .abtn')].map(el => [el.id || el.dataset.act, el.getBoundingClientRect()])
        .filter(([, r]) => r.width < 43.9 || r.height < 43.9).map(([n, r]) => n + ' ' + r.width.toFixed(0) + '×' + r.height.toFixed(0))), []);

    const text = await page.evaluate(() => {
      const k = STAGE_W / CONFIG.W, small = new Set(), wide = new Set(), long = new Set();
      const real = ctx.fillText;
      ctx.fillText = function(t, x, y){
        const px = parseFloat(ctx.font.match(/([\d.]+)px/)[1]) * k;
        // the regulation small print on a speed panel is part of the sign; its number is not exempt
        if (px < 12.95 && !/^(VELOCIDAD|MÁXIMA|km\/h)$/.test(t)) small.add(t + ' ' + px.toFixed(1));
        real.call(ctx, t, x, y);
      };
      const realWrap = wrapText;
      window.wrapText = (t, m) => { const l = realWrap(t, m); window.__lines = l.length; return l; };
      for (const def of CUE_LIBRARY) for (const state of def.zone ? ['open', 'inzone'] : ['open']) for (const speed of [20, 100]) {
        emptyRoad(speed); const c = addCue(def.id, state === 'open' ? 260 : -230); c.state = state; render();
        if (state === 'inzone') {
          const zoneText = speed > c.def.zone.limit ? t('road.fast', { n: c.def.zone.limit }) : c.def.hud;
          ctx.font = font(800, 13); if (ctx.measureText(zoneText).width > LAYOUT.zone[2] - LAYOUT.zone[0] - 8) wide.add(zoneText);
        }
      }
      const tips = ['es', 'en'].flatMap(l => Object.entries(I18N[l]).filter(([k]) => /^(tip|fault|hint|off|right|crash)\./.test(k)).map(([, v]) => v));
      for (const t of tips) { emptyRoad(); flash(t, '#fff'); render(); if (window.__lines > 2) long.add(t); }
      ctx.fillText = real; window.wrapText = realWrap;
      return { small: [...small], wide: [...wide], long: [...long] };
    });
    check('no text on the road is smaller than 13 px', text.small, []);
    check('every zone message fits its banner', text.wide, []);
    check('every tip fits in two lines', text.long, []);
    check('Spanish labels fit in the chips', await page.evaluate(() => {
      const labels = document.querySelectorAll('#hud .chip small');
      if (labels[0].textContent !== 'Velocidad' || labels[2].textContent !== 'Puntaje') return 'labels are not Spanish';
      document.getElementById('hSpeed').textContent = '110'; document.getElementById('hScore').textContent = '100%';
      const hud = document.getElementById('hud').getBoundingClientRect();
      return [...document.querySelectorAll('#hud .chip')].filter(c => c.scrollWidth > c.clientWidth
        || c.scrollHeight > c.clientHeight || c.getBoundingClientRect().right > hud.right + 0.5).length;
    }), 0);
    check('no script errors', page.problems, []);
    await page.context().close();
  }

  console.log('\nSwipes and taps');
  let page = await open(browser, phone(390, 844));
  await page.tap('#btnStart'); await loadDriver(page);
  const slot = () => page.evaluate(() => G.player.slot);
  const swipe = async dx => {
    await page.evaluate(() => { G.player.slot = G.player.slotFrom = 0; G.player.slotT = 1; });
    await page.mouse.move(195, 400); await page.mouse.down(); await page.mouse.move(195 + dx, 402); await page.mouse.up();
    return slot();
  };
  await page.touchscreen.tap(60, 400); await page.touchscreen.tap(330, 400);
  check('a plain tap on either side does not change lane', await slot(), 0);
  check('a 6% swipe does nothing', await swipe(-390 * 0.06), 0);
  check('a swipe left moves left', await swipe(-390 * 0.1), 1);
  check('a swipe right moves right', await swipe(390 * 0.1), -1);
  await page.evaluate(() => { G.player.slot = G.player.slotFrom = 0; G.player.slotT = 1; });
  for (const id of ['#btnPause', '#btnResume']) await page.tap(id);
  check('Pause and Resume never change lane', [await slot(), await page.evaluate(() => G.phase)], [0, 'running']);

  console.log('\nTurning the phone');
  await page.setViewportSize({ width: 740, height: 360 }); await page.waitForTimeout(100);
  check('sideways during a run: paused, with the message showing',
    [await page.evaluate(() => G.phase), await page.isVisible('#rotatePause')], ['paused', true]);
  check('the message is the one in the change order', /Gira tu teléfono para seguir jugando/.test(await page.textContent('#rotatePause')));
  await page.evaluate(() => resume());
  check('it cannot be resumed while sideways', await page.evaluate(() => G.phase), 'paused');
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(100);
  check('upright again: still paused, message gone',
    [await page.evaluate(() => G.phase), await page.isVisible('#rotatePause')], ['paused', false]);
  await page.tap('#btnResume');
  check('then the player taps to go on', await page.evaluate(() => G.phase), 'running');
  check('upright, the stage never shrinks when a keyboard opens under a text field', await page.evaluate(async () => {
    const before = stage.style.height, el = document.createElement('input');
    document.body.appendChild(el); el.focus();
    const real = Object.getOwnPropertyDescriptor(window, 'innerHeight');
    Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => 400 });
    dispatchEvent(new Event('resize')); const typing = stage.style.height;
    el.remove(); dispatchEvent(new Event('resize')); const after = stage.style.height;
    Object.defineProperty(window, 'innerHeight', real);
    return [typing === before, after !== before];
  }), [true, true]);
  await page.context().close();
  page = await open(browser, { viewport: { width: 1280, height: 720 } });
  await page.click('#btnStart');
  check('a computer is never asked to turn', await page.evaluate(() => G.phase), 'running');
  check('no script errors', page.problems, []);

  await browser.close();
  finish();
}
main().catch(e => { console.error(e); process.exit(1); });
