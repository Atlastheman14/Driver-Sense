/* browser.js — opens the game in a real, headless browser for the page tests.
 *
 * Uses the Edge or Chrome already installed on this PC, so there is no browser
 * download. Needs `npm install` once (playwright-core, dev only).
 */
'use strict';
const path = require('path');
const { pathToFileURL } = require('url');

let chromium;
try { ({ chromium } = require('playwright-core')); }
catch (e) { console.error('playwright-core is missing. Run: npm install'); process.exit(1); }

const GAME = process.env.GAME || 'game-v2/index.html';
const FILE = path.resolve(__dirname, '..', GAME);
const URL_ = pathToFileURL(FILE).href;

async function launch(){
  const errors = [];
  for (const channel of ['msedge', 'chrome']) {
    try { return await chromium.launch({ channel, headless: true }); }
    catch (e) { errors.push(channel + ': ' + e.message.split('\n')[0]); }
  }
  throw new Error('No installed Edge or Chrome could be started.\n' + errors.join('\n'));
}

/* A fresh page with its own empty storage, and no rainy runs: rain comes by chance, and
   tests must not. extras-tests.js turns it back on. page.problems collects every script
   error; page.outside collects every request that leaves the game's own files. */
async function openGame(browser, options = {}){
  const { query, ...rest } = options;
  const context = await browser.newContext({ viewport: { width: 540, height: 960 }, ...rest });
  const page = await context.newPage();
  page.problems = []; page.outside = [];
  page.on('pageerror', e => page.problems.push(e.message));
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) page.outside.push(r.url()); });
  page.on('websocket', w => page.outside.push(w.url()));
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { CONFIG.rainChance = 0; }));
  await page.goto(URL_ + (query || ''));
  return page;
}

module.exports = { GAME, FILE, launch, openGame };
