/* make-texts.js — writes every text in the game, in both languages, to one file for review.
 *
 *   node tests/make-texts.js        creates ..\ROAD-SENSE-TEXTS.md, next to the change order
 *
 * The game is the source: corrections go into TEXT in game-v2/index.html, then run this again.
 */
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.resolve(__dirname, '..', 'game-v2', 'index.html'), 'utf8');
const TEXT = new Function(html.match(/const TEXT = \{[\s\S]*?\n\};/)[0] + ' return TEXT;')();
const PARTS = [['Home screen', /^(home|board|ui)\./], ['How to play, and the guide', /^(coach|guide)\./], ['Playing: buttons and pause', /^(hud\.(speed|score|pause)|ctl|pause|rotate)/],
  ['Signs and hazards: name', /^cue\./], ['Signs and hazards: plate on the road', /^hud\./], ['Signs and hazards: tip', /^tip\./], ['Cards and road messages', /^(lesson|run|road|hint|off)\./],
  ['Driving faults', /^fault\./], ['Why a point was lost', /^why\./], ['Why a run ended', /^(crash|over)\./], ['End screen', /^end\./], ['Replay', /^(replay|right)\./], ['WhatsApp and sharing', /^(wa|share)\./]];
const left = new Set(Object.keys(TEXT)), cell = s => s.replace(/\|/g, '\\|');
let out = '# Road Sense v2: every text\n\nTo correct something, change it in this file and tell Claude, or just write down its code and the new wording.\n\n'
  + '- Words in {braces} are filled in by the game. Please keep them.\n- *Stars* mark the words shown in green italics.\n- Texts painted on road signs (ALTO, VELOCIDAD MÁXIMA) are not listed: they never change.\n';
for (const [title, test] of PARTS) {
  const keys = [...left].filter(k => test.test(k)); keys.forEach(k => left.delete(k));
  out += '\n## ' + title + '\n\n| Code | Español | English |\n|---|---|---|\n' + keys.map(k => '| `' + k + '` | ' + cell(TEXT[k][0]) + ' | ' + cell(TEXT[k][1]) + ' |').join('\n') + '\n';
}
if (left.size) throw new Error('texts in no section: ' + [...left]);
const file = path.resolve(__dirname, '..', '..', 'ROAD-SENSE-TEXTS.md');
fs.writeFileSync(file, out);
console.log(Object.keys(TEXT).length + ' texts written to ' + file);
