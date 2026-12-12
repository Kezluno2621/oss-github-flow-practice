import { bucket } from './week11.mjs';

export const LEAN_ID = 'calculator-lean-v1';
export const LEAN_FLAG = 'FF_WEEK13_IMPROVED_FLOW';

export const leanVariant = (id) => bucket('lean-experiment', LEAN_ID, id) < 50 ? 'A' : 'B';

export async function copyResult(result, writeText) {
  if (typeof result !== 'string' || !result.trim() || result !== String(Number(result)) || !Number.isFinite(Number(result))) {
    throw new TypeError('A displayed numeric result is required.');
  }
  await writeText(result);
}

const statuses = new Map([
  ['experiment_exposure', 'exposed'], ['task_started','started'], ['task_completed','success'],
  ['task_failed','error'], ['feature_used','used'], ['result_copied','used'], ['feedback_submitted','rated'],
  ['history_viewed','used'], ['history_filtered','used'], ['history_stats_viewed','used'],
]);

export function leanPayload(input) {
  if (!input || !statuses.has(input.event_type) || statuses.get(input.event_type) !== input.status) return false;
  const exposure = input.event_type === 'experiment_exposure';
  const terminal = ['task_completed','task_failed'].includes(input.event_type);
  return (exposure ? !input.task_id : Boolean(input.task_id)) &&
    (terminal ? Number.isInteger(input.duration_ms) && input.duration_ms >= 0 && input.duration_ms <= 60000 : input.duration_ms === undefined) &&
    (input.event_type === 'feedback_submitted' ? Number.isInteger(input.rating) && input.rating >= 1 && input.rating <= 5 : input.rating === undefined);
}
