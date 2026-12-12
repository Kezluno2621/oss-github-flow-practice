import assert from 'node:assert/strict';
import { appendFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const base = new URL(process.argv[2]).origin;
const expectedCommit = process.env.EXPECTED_COMMIT;
const maxAttempts = Number(process.env.SMOKE_ATTEMPTS ?? 5);
const retryMs = Number(process.env.SMOKE_RETRY_MS ?? 10000);

async function request(path, init) {
  const started = performance.now();
  const response = await fetch(base + path, {
    ...init,
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  const elapsed = Math.round(performance.now() - started);
  const requestId = response.headers.get('x-request-id');
  console.log(JSON.stringify({ path, status: response.status, elapsedMs: elapsed, requestId }));
  return response;
}

async function check() {
  const page = await request('/');
  assert.equal(page.status, 200, 'Frontend HTTP status');
  assert.match(await page.text(), /id="calculation-mode"/, 'Expected the deployed calculator');

  const health = await request('/api/health');
  assert.equal(health.status, 200, 'Health HTTP status');
  assert.deepEqual(await health.json(), { status: 'ok' });
  assert.ok(health.headers.has('x-request-id'), 'Missing function request ID');

  const version = await request('/api/version');
  assert.equal(version.status, 200, 'Version HTTP status');
  const deployed = await version.json();
  assert.match(deployed.version, /^\d+\.\d+\.\d+$/);
  if (expectedCommit) assert.equal(deployed.commit, expectedCommit, 'Production still serves a different commit');

  async function calculate(operation, a, b) {
    const response = await request('/api/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operation, a, b }),
    });
    return { status: response.status, payload: await response.json() };
  }

  for (const [operation, result] of Object.entries({ add: 10, subtract: 6, multiply: 16, divide: 4 })) {
    assert.deepEqual(await calculate(operation, 8, 2), { status: 200, payload: { operation, result } });
  }
  for (const [operation, a, b, status, code] of [
    ['add', 'not-a-number', 2, 400, 'INVALID_OPERANDS'],
    ['divide', 8, 0, 422, 'DIVIDE_BY_ZERO'],
  ]) {
    const result = await calculate(operation, a, b);
    assert.equal(result.status, status);
    assert.equal(result.payload.error.code, code);
  }
  return deployed;
}

async function summary(message) {
  console.log(message);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, message + '\n');
  }
}

for (let attempt = 1; ; attempt += 1) {
  try {
    const deployed = await check();
    await summary(
      'Vercel Production check passed for ' + base + ' (attempt ' + attempt + ').\n\n'
      + '- Frontend and health: HTTP 200\n'
      + '- Version: `' + deployed.version + '`; commit: `' + (deployed.commit ?? 'unavailable') + '`\n'
      + '- Four operations: HTTP 200\n'
      + '- Invalid operands: HTTP 400; division by zero: HTTP 422',
    );
    break;
  } catch (error) {
    console.error('Attempt ' + attempt + '/' + maxAttempts + ': ' + error.message);
    if (attempt >= maxAttempts) {
      await summary('Vercel Production check failed for ' + base + ' after ' + attempt
        + ' attempts.\n\n' + error.message);
      process.exitCode = 1;
      break;
    }
    await delay(retryMs);
  }
}
