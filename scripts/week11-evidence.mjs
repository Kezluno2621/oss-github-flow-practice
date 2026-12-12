import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { evaluate } from '../server/week11-flags.mjs';
import { syntheticUser } from './week11-fixtures.mjs';
import { summarize } from './week11-summary.mjs';
import rollout from '../server/week11-rollout.json' with { type: 'json' };

const output = process.argv[2] ?? 'docs/evidence/week11';
await mkdir(output, { recursive: true });
const ids = Array.from({length: 10000}, (_, i) => syntheticUser(i));
const counts = { A: 0, B: 0 };
const events = [];
for (const [index, id] of ids.entries()) {
  const assignment = evaluate(id, { FF_ENV: 'preview' });
  counts[assignment.variant]++;
  if (index >= 100) continue;
  const success = index % 7 !== 0;
  for (const [event_type, status, feature_flag] of [
    ['experiment_exposure', 'exposed', 'FF_NEW_CALCULATOR_UI'],
    ['calculation_started', 'started', null],
    success ? ['calculation_success', 'success', null] : ['calculation_error', 'error', null],
    ...(!success ? [] : [['feature_used', 'used', 'FF_CALC_HISTORY']]),
  ]) {
    events.push({
      timestamp: new Date(Date.UTC(2026, 11, 12, 0, 0, events.length)).toISOString(),
      event_id: syntheticUser(10000 + events.length), anonymous_user_id: id,
      source: 'synthetic', environment: 'preview', experiment_id: assignment.experiment_id,
      variant: assignment.variant, enrolled: true, event_type, feature_flag, status,
    });
  }
}
const distribution = rollout.stages.map(percent => {
  const count = ids.filter(id => evaluate(id, { FF_ENV: 'production' }, percent).flags.FF_ADVANCED_OPERATIONS).length;
  return { percent, count, actualPercent: count / 100 };
});
await writeFile(join(output, 'synthetic-events.jsonl'), events.map(row => JSON.stringify(row)).join('\n') + '\n');
const summary = { sampleSize: ids.length, experiment: counts, rollout: distribution, events: summarize(events) };
await writeFile(join(output, 'distribution.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary));
