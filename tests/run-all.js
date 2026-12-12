/* run-all.js — runs every tests/*-tests.js, each in its own Node process.
 *
 *   node tests/run-all.js                        tests game-v2/index.html
 *   GAME=game/index.html node tests/run-all.js   tests v1
 *
 * GAME is passed through to each test file. Every file runs even if an earlier
 * one fails. Exits non-zero if any file fails or crashes, or if none are found.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const files = fs.readdirSync(__dirname).filter(f => f.endsWith('-tests.js')).sort();
if (!files.length) { console.error('No *-tests.js files in ' + __dirname); process.exit(1); }

const results = files.map(file => {
  console.log('\n### ' + file);
  const run = spawnSync(process.execPath, [path.join(__dirname, file)], { stdio: 'inherit' });
  if (run.error) console.error(run.error.message);
  return { file, ok: run.status === 0 };   // status is null if it was killed or never started
});

const failed = results.filter(r => !r.ok).length;
console.log('\n### Summary');
for (const r of results) console.log('  ' + (r.ok ? 'ok  ' : 'FAIL') + ' ' + r.file);
console.log('  ' + (results.length - failed) + ' of ' + results.length + ' test files passed');
process.exit(failed ? 1 : 0);
