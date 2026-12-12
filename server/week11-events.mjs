import { anonymousId, FLAGS } from '../shared/week11.mjs';
import { evaluate, userId } from './week11-flags.mjs';
import { readJson } from './vercel-api.mjs';
import shared from './calculate.js';

const { ApiError } = shared;
const statuses = new Map([
  ['experiment_exposure', 'exposed'], ['calculation_started', 'started'],
  ['calculation_success', 'success'], ['calculation_error', 'error'], ['feature_used', 'used'],
]);
const fields = new Set(['event_id', 'event_type', 'feature_flag', 'status']);

export async function acceptEvent(request, log = console.log, env = process.env) {
  const origin = request.headers.get('origin');
  if (origin !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site') {
    throw new ApiError(403, 'EVENT_ORIGIN', 'Events must originate from this site.');
  }
  const id = userId(request);
  const input = await readJson(request);
  if (!id || !input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some((field) => !fields.has(field)) || !anonymousId(input.event_id) ||
      !statuses.has(input.event_type) || statuses.get(input.event_type) !== input.status) {
    throw new ApiError(400, 'INVALID_EVENT', 'Invalid event envelope.');
  }
  const { environment, flags, enrolled, experiment_id, variant } = evaluate(id, env);
  const feature = input.feature_flag ?? null;
  const featureValid = FLAGS.includes(feature) && flags[feature];
  if ((input.event_type === 'feature_used' && !featureValid) ||
      (input.event_type === 'experiment_exposure' && (!enrolled || feature !== 'FF_NEW_CALCULATOR_UI')) ||
      (feature !== null && !featureValid)) {
    throw new ApiError(400, 'INVALID_EVENT_FEATURE', 'This event does not match an enabled feature.');
  }
  log(JSON.stringify({
    source: 'runtime', timestamp: new Date().toISOString(), event_id: input.event_id,
    anonymous_user_id: id, experiment_id, variant, enrolled, event_type: input.event_type, environment,
    feature_flag: feature, status: input.status,
  }));
  return { accepted: true };
}
