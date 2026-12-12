/* serve.js — play the v2 build on a phone, over your own Wi-Fi. Dev only.
 *
 *   node tests/serve.js        then open the address it prints. Ctrl+C stops it.
 *
 * Serves the game-v2 folder and nothing else, only while it is running.
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.resolve(__dirname, '..', 'game-v2');
let port = 8080;
const TYPES = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
                '.css': 'text/css', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  let name;
  try { name = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { name = '/..'; }
  const file = path.join(ROOT, name.endsWith('/') ? name + 'index.html' : name);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); return res.end('Not found');
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
// already running in another window? Use the next port.
server.on('error', e => {
  if (e.code !== 'EADDRINUSE' || port >= 8089) throw e;
  server.listen(++port);
});
server.on('listening', () => {
  console.log('On this PC:    http://localhost:' + port);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list)
    if (a.family === 'IPv4' && !a.internal) console.log('On your phone: http://' + a.address + ':' + port);
  console.log('The phone must be on the same Wi-Fi. Ctrl+C to stop.');
});
server.listen(port);
