import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const address = 'http://127.0.0.1:8000';
const files = new Set([
  '/index.html', '/sw.js', '/src/style.css', '/src/risk-core.js',
  '/src/supabase-config.js', '/src/assessments.js', '/src/app.js',
]);
const mimeTypes = { html: 'text/html', js: 'text/javascript', css: 'text/css' };

createServer(async (req, res) => {
  const pathname = new URL(req.url, address).pathname;
  const file = pathname === '/' ? '/index.html' : pathname;
  if (!files.has(file)) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const content = await readFile(new URL('..' + file, import.meta.url));
    res.setHeader('Content-Type', mimeTypes[file.split('.').pop()] + '; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(content);
  } catch {
    res.writeHead(500).end('Could not read site file');
  }
}).listen(8000, '127.0.0.1', () => console.log('Open ' + address + '/'));
