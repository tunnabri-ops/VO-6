'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const tts = require('./tts');

const PUBLIC = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json' };

function createServer() {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'POST' && url.pathname === '/api/analyze') {
      let body = '';
      req.on('data', c => { body += c; if (body.length > 1e6) req.destroy(); });
      req.on('end', () => {
        try {
          const { text = '', profile = 'narrator', lang } = JSON.parse(body || '{}');
          const payload = {
            stats: tts.scriptStats(text, profile),
            warnings: tts.validateScript(text),
            queue: tts.buildQueue(text, { profile, lang }),
            ssml: tts.toSSML(text, { profile, lang }),
            srt: tts.toSRT(text, { profile }),
          };
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(payload));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: err.message }));
        }
      });
      return;
    }
    if (url.pathname === '/api/profiles') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(tts.PROFILES));
      return;
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const full = path.normalize(path.join(PUBLIC, file));
    if (!full.startsWith(PUBLIC) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
}

function start(port = 4173) {
  const server = createServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`VO-6 studio: http://127.0.0.1:${port}`);
  });
  return server;
}

module.exports = { createServer, start };
