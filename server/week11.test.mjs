import assert from 'node:assert/strict';
import { test } from 'node:test';
import { event, request, syntheticUser } from '../scripts/week11-fixtures.mjs';
import { evaluate } from './week11-flags.mjs';
import { acceptEvent } from './week11-events.mjs';
import { calculateForUser } from './week11-api.mjs';
import { experimentVariant, inRollout } from '../shared/week11.mjs';

const id = syntheticUser(1);
const advanced = 'FF_ADVANCED_OPERATIONS';

test('supports environments, explicit on/off and safe invalid values', () => {
  for (const env of ['preview', 'development']) assert.equal(evaluate(id, { VERCEL_ENV: env }).flags[advanced], true);
  assert.equal(evaluate(id, { VERCEL_ENV: 'preview', [advanced]: 'false' }).flags[advanced], false);
  assert.equal(evaluate(id, { FF_ENV: 'invalid' }).flags[advanced], false);
  assert.equal(evaluate(id, { FF_ENV: 'preview', [advanced + '_PERCENT']: '101' }).flags[advanced], false);
  assert.equal(evaluate(id, { FF_ENV: 'preview', [advanced]: 'garbage' }).flags[advanced], false);
  assert.equal(evaluate(null, { FF_ENV: 'preview' }).flags[advanced], false);
  assert.equal(evaluate(id, { VERCEL_ENV: 'production' }).flags[advanced], inRollout(advanced, id, 10));
});

test('matches user IDs and configured groups without enabling untargeted users', () => {
  const env = { FF_ENV: 'production', [advanced + '_PERCENT']: '0', [advanced + '_TARGETS']: id + ',group:beta',
    FF_GROUPS: JSON.stringify({ beta: [syntheticUser(2)] }) };
  assert.equal(evaluate(id, env).flags[advanced], true);
  assert.equal(evaluate(syntheticUser(2), env).flags[advanced], true);
  assert.equal(evaluate(syntheticUser(3), env).flags[advanced], false);
  assert.equal(evaluate(id, { ...env, [advanced]: 'false' }).flags[advanced], false);
});

test('evaluates the UI gate before stable approximately 50:50 assignment', () => {
  const counts = {A: 0, B: 0};
  for (let i = 0; i < 10000; i++) {
    const user = syntheticUser(i);
    const assignment = evaluate(user, { FF_ENV: 'preview' });
    assert.equal(assignment.variant, experimentVariant(user));
    assert.equal(assignment.variant, evaluate(user, { FF_ENV: 'preview' }).variant);
    counts[assignment.variant]++;
  }
  assert.ok(counts.A > 4750 && counts.A < 5250);
  const none = evaluate(id, { FF_ENV: 'preview', FF_NEW_CALCULATOR_UI: 'false' });
  assert.deepEqual([none.enrolled, none.variant], [false, 'A']);
});

test('rollout stages are nested and agree with approximate expected proportions', () => {
  const ids = Array.from({length: 10000}, (_, n) => syntheticUser(n));
  let prior = [];
  for (const stage of [1, 10, 50, 100]) {
    const active = new Set(ids.filter((user) => inRollout(advanced, user, stage)));
    assert.ok(prior.every(user => active.has(user)));
    assert.ok(Math.abs(active.size / 100 - stage) < 2);
    prior = [...active];
  }
  assert.equal(prior.length, 10000);
});

test('keeps basic arithmetic and checks eligibility for extended server operations', async () => {
  const run = (operation, a, b, state) => calculateForUser(request('/api/calculate', id, { operation, a, b }), { FF_ENV: 'preview', [advanced]: state });
  assert.equal((await run('add', 8, 2, 'false')).result, 10);
  await assert.rejects(run('square', 8, null, 'false'), { status: 403 });
  assert.equal((await run('square', 8, null, 'true')).result, 64);
  assert.equal((await run('remainder', 8, 3, 'true')).result, 2);
  await assert.rejects(run('remainder', 8, 0, 'true'), { status: 422 });
});

test('validates events, derives context on server and discards unapproved fields', async () => {
  const rows = [];
  const send = (payload) => acceptEvent(request('/api/events', id, payload), (row) => rows.push(JSON.parse(row)), { FF_ENV: 'preview' });
  for (const [type, status] of [
    ['experiment_exposure', 'exposed'], ['calculation_started', 'started'],
    ['calculation_success', 'success'], ['calculation_error', 'error'], ['feature_used', 'used'],
  ]) {
    const flag = type === 'experiment_exposure' ? 'FF_NEW_CALCULATOR_UI' : type === 'feature_used' ? advanced : null;
    assert.deepEqual(await send(event(type, status, flag)), { accepted: true });
  }
  assert.equal(rows.length, 5);
  assert.ok(rows.every((row) => row.source === 'runtime' && row.environment === 'preview' && row.variant === experimentVariant(id)));
  await assert.rejects(send({ ...event('calculation_success', 'success'), a: 987 }), { status: 400 });
  await assert.rejects(send(event('calculation_success', 'error')), { status: 400 });
  await assert.rejects(acceptEvent(new Request('http://localhost/api/events', { method: 'POST' })), { status: 403 });
  await assert.rejects(send({ ...event('calculation_success', 'success'), comment: 'x'.repeat(5000) }), { status: 413 });
  assert.equal(rows.length, 5);
});
