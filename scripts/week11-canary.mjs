import assert from 'node:assert/strict';
import { appendFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import health from '../api/health.mjs';
import { endpoint } from '../server/vercel-api.mjs';
import { calculateForUser } from '../server/week11-api.mjs';
import { evaluate, userId } from '../server/week11-flags.mjs';
import rollout from '../server/week11-rollout.json' with { type: 'json' };
import { inRollout } from '../shared/week11.mjs';
import { syntheticUser } from './week11-fixtures.mjs';
import { startLocal } from './week11-local.mjs';

const output = process.argv[2] ?? 'docs/evidence/week11';
await mkdir(output, { recursive: true });
const flag = 'FF_ADVANCED_OPERATIONS';
const env = { FF_ENV: 'production' };
const ids = Array.from({ length: 10000 }, (_, index) => syntheticUser(index));
const included = ids.find(id => inRollout(flag, id, 1));
const excluded = ids.find(id => !inRollout(flag, id, 99));

async function scenario(fault) {
  const root = await mkdtemp(join(tmpdir(), 'oss-week11-canary-'));
  const state = join(root, 'rollout.json');
  const report = { environment: 'isolated-local-http', scenario: fault ? 'controlled-failure' : 'healthy', stages: [] };
  const read = async () => JSON.parse(await readFile(state, 'utf8'));
  const write = async (value) => {
    await writeFile(state + '.next', JSON.stringify(value));
    await rename(state + '.next', state);
  };
  await write({ previousHealthy: rollout.previousHealthy, current: rollout.previousHealthy });
  const app = await startLocal(new Map([
    ['/api/health', async (request) => fault && (await read()).current === 50
      ? Response.json({ status: 'unavailable' }, { status: 503 }) : health.fetch(request)],
    ['/api/flags', endpoint('/api/flags', 'GET', async (request) => evaluate(userId(request), env, (await read()).current)).fetch],
    ['/api/calculate', endpoint('/api/calculate', 'POST', async (request) => calculateForUser(request, env, (await read()).current)).fetch],
  ]));
  async function check(stage) {
    const request = (path, options) => fetch(app.url + path, { ...options, signal: AbortSignal.timeout(5000) });
    const response = await request('/api/health');
    assert.equal(response.status, 200, 'health must return HTTP 200');
    assert.deepEqual(await response.json(), { status: 'ok' });
    const flagResponse = await request('/api/flags', { headers: { 'X-Anonymous-Id': included } });
    assert.equal(flagResponse.status, 200);
    assert.equal((await flagResponse.json()).flags[flag], true);
    const run = async (operation, a, b, id = included) => {
      const result = await request('/api/calculate', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Anonymous-Id': id },
        body: JSON.stringify({ operation, a, b }),
      });
      return [result.status, await result.json()];
    };
    assert.deepEqual(await run('add', 8, 2), [200, { operation: 'add', result: 10 }]);
    assert.deepEqual(await run('square', 8, 0), [200, { operation: 'square', result: 64 }]);
    assert.equal((await run('remainder', 8, 0))[0], 422);
    if (stage < 100) assert.equal((await run('square', 8, 0, excluded))[0], 403);
  }
  try {
    for (const stage of rollout.stages) {
      const prior = await read();
      try {
        await write({ previousHealthy: prior.current, current: stage });
        await check(stage);
        report.stages.push({ percent: stage, status: 'passed' });
      } catch (error) {
        report.stages.push({ percent: stage, status: 'failed', reason: error.message });
        try {
          await write(prior);
          assert.deepEqual(await read(), prior);
          await check(prior.current);
          report.rollback = { status: 'passed', restored: prior.current, health: 'ok' };
        } catch (rollbackError) {
          report.rollback = { status: 'failed', reason: rollbackError.message,
            guidance: 'Restore the last healthy configuration and redeploy, then rerun the health check.' };
        }
        break;
      }
    }
    report.final = await read();
  } finally {
    app.close();
    await rm(root, { force: true, recursive: true });
  }
  return report;
}

const healthy = await scenario(false);
const controlled = await scenario(true);
const evidence = { healthy, controlled };
await writeFile(join(output, 'canary-verification.json'), JSON.stringify(evidence, null, 2) + '\n');
console.log(JSON.stringify(evidence));
if (process.env.GITHUB_STEP_SUMMARY) {
  await appendFile(process.env.GITHUB_STEP_SUMMARY, Object.values(evidence).map(report =>
    '- ' + report.scenario + ': ' + report.stages.map(item => item.percent + '% ' + item.status).join(', ')
    + (report.rollback ? '; rollback ' + report.rollback.status + ' to ' + (report.rollback.restored ?? 'unknown') + '%' : '')
  ).join('\n') + '\n');
}
assert.deepEqual(healthy.stages.map(step => step.status), ['passed','passed','passed','passed']);
assert.deepEqual(controlled.stages.map(step => step.status), ['passed','passed','failed']);
assert.deepEqual(controlled.rollback, { status: 'passed', restored: 10, health: 'ok' });
