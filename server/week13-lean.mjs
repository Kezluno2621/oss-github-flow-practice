import { anonymousId } from '../shared/week11.mjs';
import { LEAN_ID, LEAN_FLAG, leanVariant, leanPayload } from '../shared/week13.mjs';
import { evaluate, flagEnabled, userId } from './week11-flags.mjs';
import { readJson } from './vercel-api.mjs';
import core from './calculate.js';

const allowed = new Set(['event_id','event_type','status','task_id','duration_ms','rating']);
const { ApiError } = core;

export function leanAssignment(id, env = process.env) {
  const base = evaluate(id, env);
  const enrolled = flagEnabled(LEAN_FLAG, id, env, 100);
  return {
    enrolled, experiment_id: LEAN_ID, variant: enrolled ? leanVariant(id) : 'A',
    ui_variant: base.variant, environment: base.environment,
  };
}

export async function acceptLean(request, log = console.log, env = process.env) {
  if (request.headers.get('origin') !== new URL(request.url).origin ||
      request.headers.get('sec-fetch-site') === 'cross-site') {
    throw new ApiError(403,'EVENT_ORIGIN','Events must originate from this site.');
  }
  const id = userId(request);
  const input = await readJson(request);
  const assignment = leanAssignment(id, env);
  if (!assignment.enrolled || !leanPayload(input) || Object.keys(input).some((key)=>!allowed.has(key)) ||
      !anonymousId(input.event_id) || (input.task_id !== undefined && !anonymousId(input.task_id)) ||
      (input.event_type === 'feature_used' && assignment.variant !== 'B')) {
    throw new ApiError(400,'INVALID_LEAN_EVENT','Invalid lean experiment event.');
  }
  const row = {
    ...input, ...assignment, timestamp:new Date().toISOString(), anonymous_user_id:id,
    scenario_id:'calculator', data_source:'actual',
  };
  log(JSON.stringify(row));
  return {accepted:true};
}
