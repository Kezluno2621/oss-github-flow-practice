import assert from 'node:assert/strict';

const base = new URL(process.argv[2]);
const baseOrigin = base.origin;
const expectedVersion = process.argv[3];
const origin = process.env.SMOKE_CORS_ORIGIN;
const retries = Number(process.env.SMOKE_RETRIES ?? 12);

async function check() {
  const health = await fetch(baseOrigin + '/health', { signal: AbortSignal.timeout(5000) });
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });

  const version = await fetch(baseOrigin + '/api/version', { signal: AbortSignal.timeout(5000) });
  assert.equal(version.status, 200);
  const details = await version.json();
  assert.match(details.version, /^\d+\.\d+\.\d+$/);
  if (expectedVersion) assert.equal(details.version, expectedVersion);

  const headers = { 'Content-Type': 'application/json' };
  if (origin) {
    headers.Origin = origin;
    const preflight = await fetch(baseOrigin + '/api/calculate', {
      method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  }
  const calculate = (b) => fetch(baseOrigin + '/api/calculate', {
    method: 'POST',
    headers,
    body: JSON.stringify({ operation: 'divide', a: 8, b }),
    signal: AbortSignal.timeout(5000),
  });
  const result = await calculate(2);
  assert.equal(result.status, 200);
  if (origin) assert.equal(result.headers.get('access-control-allow-origin'), origin);
  assert.deepEqual(await result.json(), { operation: 'divide', result: 4 });
  const error = await calculate(0);
  assert.equal(error.status, 422);
  assert.equal((await error.json()).error.code, 'DIVIDE_BY_ZERO');
  console.log(JSON.stringify({ url: baseOrigin, health: 'ok', version: details.version, result: 4, divideByZeroStatus: 422, cors: origin ?? null }));
}

for (let step = 1; ; step += 1) {
  try {
    await check();
    break;
  } catch (error) {
    if (step >= retries) throw error;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}
