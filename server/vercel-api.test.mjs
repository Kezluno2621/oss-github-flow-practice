import assert from 'node:assert/strict';
import { test } from 'node:test';
import health from '../api/health.mjs';
import version from '../api/version.mjs';
import calculator from '../api/calculate.mjs';

const base = 'https://test.example';
const calculateUrl = base + '/api/calculate';

function post(body, contentType = 'application/json') {
  return calculator.fetch(new Request(calculateUrl, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body,
  }));
}

test('serves minimal health and the npm package version without caching', async () => {
  const response = await health.fetch(new Request(base + '/api/health'));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { status: 'ok' });
  const versionResponse = await version.fetch(new Request(base + '/api/version'));
  assert.equal(versionResponse.status, 200);
  assert.equal((await versionResponse.json()).version, '1.0.1');
});

test('reuses the shared arithmetic for all four operations', async () => {
  for (const [operation, result] of Object.entries({ add: 10, subtract: 6, multiply: 16, divide: 4 })) {
    const response = await post(JSON.stringify({ operation, a: 8, b: 2 }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { operation, result });
  }
});

test('rejects invalid operation, invalid operands and division by zero', async () => {
  for (const [operation, a, b, status, code] of [
    ['unknown', 8, 2, 400, 'INVALID_OPERATION'],
    ['add', 'private-value', 2, 400, 'INVALID_OPERANDS'],
    ['divide', 8, 0, 422, 'DIVIDE_BY_ZERO'],
  ]) {
    const response = await post(JSON.stringify({ operation, a, b }));
    assert.equal(response.status, status);
    assert.equal((await response.json()).error.code, code);
  }
});

test('enforces methods and JSON body limits', async () => {
  const method = await calculator.fetch(new Request(calculateUrl));
  assert.equal(method.status, 405);
  assert.equal(method.headers.get('allow'), 'POST');
  assert.equal((await post('{}', 'text/plain')).status, 415);
  assert.equal((await post('{')).status, 400);
  assert.equal((await post(' '.repeat(4097))).status, 413);
});

test('logs a request correlation ID, status and code without input or query strings', async (context) => {
  const log = context.mock.method(console, 'log', () => {});
  const response = await calculator.fetch(new Request(calculateUrl + '?private=query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"operation":"add","a":"private-value","b":2}',
  }));
  const message = log.mock.calls[0].arguments[0];
  const entry = JSON.parse(message);
  assert.equal(entry.requestId, response.headers.get('x-request-id'));
  assert.equal(entry.route, '/api/calculate');
  assert.equal(entry.status, 400);
  assert.equal(entry.errorCode, 'INVALID_OPERANDS');
  assert.ok(entry.durationMs >= 0);
  assert.ok(!message.includes('private'));
});
