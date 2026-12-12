'use strict';

const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { once } = require('node:events');
const { calculate } = require('./calculate');
const { createApi } = require('./index');

const logs = [];
const origin = 'https://calculator.example';
const server = createApi({ origins: origin, log: (entry) => logs.push(JSON.parse(entry)) });
let base;

before(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});
after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));

test('applies all operations through the shared calculator', () => {
  for (const [operation, result] of Object.entries({ add: 10, subtract: 6, multiply: 16, divide: 4 })) {
    assert.deepEqual(calculate({ operation, a: 8, b: 2 }), { operation, result });
  }
});

test('rejects invalid operations, operands, divide-by-zero and overflow', () => {
  for (const [operation, a, b, code] of [
    ['unknown', 8, 2, 'INVALID_OPERATION'],
    ['add', '8', 2, 'INVALID_OPERANDS'],
    ['add', Infinity, 2, 'INVALID_OPERANDS'],
    ['divide', 8, -0, 'DIVIDE_BY_ZERO'],
    ['multiply', Number.MAX_VALUE, 2, 'RESULT_OUT_OF_RANGE'],
  ]) {
    assert.throws(() => calculate({ operation, a, b }), { code });
  }
});

test('serves a minimal health check and the package version', async () => {
  const health = await fetch(base + '/health');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });
  const version = await fetch(base + '/api/version');
  assert.equal(version.status, 200);
  assert.deepEqual(await version.json(), { version: require('../package.json').version });
});

function post(body, headers = { 'Content-Type': 'application/json' }) {
  return fetch(base + '/api/calculate', { method: 'POST', headers, body });
}

test('calculates a result over HTTP and logs status without request content', async () => {
  const response = await fetch(base + '/api/calculate?private=discard', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ operation: 'multiply', a: 7, b: 6 }),
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.deepEqual(await response.json(), { operation: 'multiply', result: 42 });
  const entry = logs.find(({ route, status }) => route === '/api/calculate' && status === 200);
  assert.equal(entry.method, 'POST');
  assert.ok(entry.durationMs >= 0);
  assert.ok(!JSON.stringify(entry).includes('private'));
});

test('returns structured HTTP errors and enforces media type and body size', async () => {
  for (const [body, status, code] of [
    ['{', 400, 'INVALID_JSON'],
    ['{"operation":"add","a":"8","b":2}', 400, 'INVALID_OPERANDS'],
    ['{"operation":"divide","a":8,"b":0}', 422, 'DIVIDE_BY_ZERO'],
    [' '.repeat(4097), 413, 'BODY_TOO_LARGE'],
  ]) {
    const response = await post(body);
    assert.equal(response.status, status);
    assert.equal((await response.json()).error.code, code);
  }
  assert.equal((await post('{}', {})).status, 415);
  assert.ok(logs.some(({ code, status }) => code === 'DIVIDE_BY_ZERO' && status === 422));
});

test('allows configured preflights and rejects other origins', async () => {
  const options = (Origin) => fetch(base + '/api/calculate', {
    method: 'OPTIONS',
    headers: { Origin, 'Access-Control-Request-Method': 'POST' },
  });
  const accepted = await options(origin);
  assert.equal(accepted.status, 204);
  assert.equal(accepted.headers.get('access-control-allow-origin'), origin);
  assert.equal(accepted.headers.get('access-control-allow-methods'), 'POST');
  const denied = await options('https://other.example');
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
});

test('handles missing endpoints and wrong methods', async () => {
  assert.equal((await fetch(base + '/missing')).status, 404);
  const wrongMethod = await fetch(base + '/api/calculate');
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.get('allow'), 'POST');
});
