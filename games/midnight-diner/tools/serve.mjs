// Tiny preview server for the game.
//   node tools/serve.mjs [port]
// Serves midnight-diner.html for every path, never caches, and allows framing
// so the sandbox preview iframe can always show the current build.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const port = Number(process.argv[2] || 8099);

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' });
    return res.end('ok');
  }
  // direct file grabs: /midnight-diner.zip and /index.html.txt always download
  const extra = {
    '/midnight-diner.zip': ['midnight-diner.zip', 'application/zip'],
    '/index.html.txt': ['index.html.txt', 'text/plain; charset=utf-8'],
    '/game.txt': ['index.html.txt', 'text/plain; charset=utf-8'],
  }[url];
  if (extra) {
    const body = fs.readFileSync(path.join(root, extra[0]));
    res.writeHead(200, {
      'content-type': extra[1],
      'content-length': body.length,
      'content-disposition': `attachment; filename="${path.basename(extra[0])}"`,
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
    });
    return res.end(req.method === 'HEAD' ? undefined : body);
  }
  const file = fs.readFileSync(path.join(root, 'midnight-diner.html'));
  // /index.html?download=1 saves the file instead of playing it
  const wantsFile = /download/i.test(url) || /[?&]download=1/.test(req.url || '');
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'content-length': file.length,
    'cache-control': 'no-store, no-cache, must-revalidate, max-age=0',
    pragma: 'no-cache',
    expires: '0',
    'access-control-allow-origin': '*',
    'x-content-type-options': 'nosniff',
    ...(wantsFile ? { 'content-disposition': 'attachment; filename="index.html"' } : {}),
  });
  if (req.method === 'HEAD') return res.end();
  res.end(file);
});

server.listen(port, '0.0.0.0', () => {
  console.log(`midnight-diner serving on http://0.0.0.0:${port}/`);
});
