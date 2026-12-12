import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function summarize(rows) {
  const result = Object.fromEntries(['A', 'B'].map((variant) => [variant, { exposures: 0, started: 0, success: 0, errors: 0 }]));
  const ids = new Set();
  const exposures = new Set();
  for (const row of rows) {
    if (!row.enrolled || !Object.hasOwn(result, row.variant)) continue;
    const key = JSON.stringify([row.source, row.environment, row.event_id]);
    if (ids.has(key)) continue;
    ids.add(key);
    const counts = result[row.variant];
    if (row.event_type === 'experiment_exposure') {
      const exposure = JSON.stringify([row.source, row.environment, row.experiment_id, row.anonymous_user_id, row.variant]);
      if (!exposures.has(exposure)) counts.exposures++;
      exposures.add(exposure);
    }
    if (row.event_type === 'calculation_started') counts.started++;
    if (row.event_type === 'calculation_success') counts.success++;
    if (row.event_type === 'calculation_error') counts.errors++;
  }
  for (const counts of Object.values(result)) {
    const completed = counts.success + counts.errors;
    counts.successRate = completed ? counts.success / completed : null;
    counts.errorRate = completed ? counts.errors / completed : null;
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const text = await readFile(process.argv[2], 'utf8');
  const rows = text.trim().split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
  const source = process.argv[3] ?? 'synthetic';
  console.log(JSON.stringify(summarize(rows.filter(row => row.source === source)), null, 2));
}
