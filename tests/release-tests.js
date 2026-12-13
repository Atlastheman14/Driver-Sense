/* release-tests.js — the version, the front page and the link to v1 belong together (WP9).
 *
 * While the version ends in -dev, players stay on v1. From the release on, everything leads to v2.
 *
 *   node tests/release-tests.js
 */
'use strict';
const fs = require('fs'), path = require('path');
const { GAME, FILE, launch, openGame } = require('./browser');
const { checker } = require('./driver');
const { check, finish } = checker();
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');

async function main(){
  console.log('Testing ' + GAME);
  const html = fs.readFileSync(FILE, 'utf8'), version = html.match(/const VERSION = '([^']+)'/)[1], dev = version.endsWith('-dev');
  console.log('\n' + version + (dev ? ': not released yet' : ': released'));
  check('the version is v2.something', /^v2\.\d+(-dev)?$/.test(version));
  const front = read('index.html'), to = [front.match(/url=([^"]+)"/)[1], front.match(/canonical" href="([^"]+)"/)[1], front.match(/<a href="([^"]+)"/)[1]];
  check('the front page leads to ' + (dev ? 'v1' : 'v2') + ', in all three places', to, Array(3).fill(dev ? 'game/' : 'game-v2/'));
  check('v1 is still there', /const VERSION = 'v14'/.test(read('game/index.html')));
  const browser = await launch(), page = await openGame(browser, { query: '?lluvia&noche' });
  const seen = await page.evaluate(() => { restart(); const a = document.getElementById('oldVersion'); return [!a.classList.contains('hidden'), a.getAttribute('href'), a.target, G.rainRun, NIGHT.open]; });
  check('link to the previous version ' + (dev ? 'hidden' : 'shown') + ', test addresses ' + (dev ? 'on' : 'off'), seen, [!dev, '../game/', '_blank', dev, dev]);
  const files = [...html.matchAll(/(?:src|href)="(assets\/[^"]+)"|url\((assets\/[^)]+)\)/g)].map(m => m[1] || m[2]);
  check('every picture and font it asks for is there, in the same upper and lower case (' + new Set(files).size + ')',
    [...new Set(files)].filter(f => { const p = path.join(path.dirname(FILE), f); return !fs.existsSync(p) || !fs.readdirSync(path.dirname(p)).includes(path.basename(p)); }), []);
  check('nothing on the page comes over plain http', (html.match(/(?:src|href)="http:|fetch\('http:/g) || []), []);
  check('no secret key in the game', /sb_secret_|service_role['"]/.test(html), false);
  check('no script errors', page.problems, []);
  await browser.close();
  finish();
}
main().catch(e => { console.error(e); process.exit(1); });
