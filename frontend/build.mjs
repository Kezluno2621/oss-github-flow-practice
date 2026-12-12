import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('./', import.meta.url);
const output = new URL('dist/', root);
const configured = process.env.WEEK10_API_BASE_URL?.trim();
let apiBase = '';
if (configured) {
  const url = new URL(configured);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
      || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('WEEK10_API_BASE_URL must be an HTTPS origin or a local HTTP origin.');
  }
  apiBase = url.origin;
}

await mkdir(output, { recursive: true });
for (const asset of ['index.html', 'styles.css', 'app.mjs', 'week11-ui.mjs', 'week13-ui.mjs']) {
  await copyFile(new URL('src/' + asset, root), new URL(asset, output));
}

const sharedSource = await readFile(new URL('../js/calculator.js', root), 'utf8');
// The shared CommonJS module has no dependencies. Give it a module object in the browser.
await writeFile(new URL('calculator.mjs', output), 'const module = { exports: {} };\n'
  + sharedSource + '\nexport default module.exports;\n');
await writeFile(new URL('config.mjs', output), 'export const apiBase = ' + JSON.stringify(apiBase) + ';\n');

for (const file of ['week11.mjs', 'week13.mjs', 'week12-number.mjs', 'week12-history.mjs']) {
  await copyFile(new URL('../shared/' + file, root), new URL(file, output));
}
