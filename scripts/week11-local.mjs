import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import health from '../api/health.mjs';
import flags from '../api/flags.mjs';
import events from '../api/events.mjs';
import calculate from '../api/calculate.mjs';
import lean from '../api/lean.mjs';

const api = new Map([['/api/lean', lean], ['/api/health', health], ['/api/flags', flags], ['/api/events', events], ['/api/calculate', calculate]]);
const assets = new Map([
  ['/','index.html'], ['/index.html','index.html'], ['/styles.css','styles.css'], ['/app.mjs','app.mjs'],
  ['/config.mjs','config.mjs'], ['/calculator.mjs','calculator.mjs'],
  ['/week13-ui.mjs','week13-ui.mjs'], ['/week13.mjs','week13.mjs'],
  ['/week11-ui.mjs','week11-ui.mjs'], ['/week11.mjs','week11.mjs'],
  ['/week12-number.mjs','week12-number.mjs'], ['/week12-history.mjs','week12-history.mjs'],
]);
const types = { html: 'text/html', css: 'text/css', mjs: 'text/javascript' };

export async function startLocal(overrides = new Map()) {
  const server = createServer(async (incoming, outgoing) => {
    try {
      const path = new URL(incoming.url, 'http://localhost').pathname;
      const handler = overrides.get(path) ?? api.get(path)?.fetch;
      if (handler) {
        const method = incoming.method;
        const request = new Request('http://' + incoming.headers.host + incoming.url, {
          method, headers: incoming.headers,
          ...(method === 'POST' ? { body: Readable.toWeb(incoming), duplex: 'half' } : {}),
        });
        const response = await handler(request);
        outgoing.writeHead(response.status, Object.fromEntries(response.headers));
        outgoing.end(Buffer.from(await response.arrayBuffer()));
      } else if (assets.has(path)) {
        const file = assets.get(path);
        const content = await readFile(new URL('../frontend/dist/' + file, import.meta.url));
        outgoing.writeHead(200, { 'Content-Type': types[file.split('.').at(-1)] + '; charset=utf-8' });
        outgoing.end(content);
      } else {
        outgoing.writeHead(404).end();
      }
    } catch {
      outgoing.writeHead(500).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { url: 'http://127.0.0.1:' + server.address().port, close: () => server.close() };
}
