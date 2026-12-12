import rollout from './week11-rollout.json' with { type: 'json' };
import { anonymousId, EXPERIMENT, FLAGS, experimentVariant, inRollout } from '../shared/week11.mjs';

const environments = new Set(['development', 'preview', 'production']);
const presets = {
  development: [100, 100, 100],
  preview: [100, 100, 100],
  production: [100, rollout.current, 100],
};

function groupsFor(env, id) {
  try {
    const groups = JSON.parse(env.FF_GROUPS ?? '{}');
    if (!groups || typeof groups !== 'object' || Array.isArray(groups)) return [];
    return Object.entries(groups)
      .filter(([name, ids]) => /^[a-z0-9_-]{1,32}$/.test(name) &&
        Array.isArray(ids) && ids.every(anonymousId) && ids.includes(id))
      .map(([name]) => 'group:' + name);
  } catch {
    return [];
  }
}

export function flagEnabled(key, id, env, fallback) {
  const rawEnvironment = env.VERCEL_ENV ?? env.FF_ENV ?? 'development';
  const setting = env[key] ?? 'true';
  const raw = env[key + '_PERCENT'] ?? String(fallback);
  if (!environments.has(rawEnvironment) || !anonymousId(id) || setting !== 'true' || !/^(100|[1-9]?\d)$/.test(raw)) return false;
  const groups = groupsFor(env, id);
  const entries = (env[key + '_TARGETS'] ?? '').split(',').map((target) => target.trim()).filter(Boolean);
  const targeted = entries.every((target) => anonymousId(target) || /^group:[a-z0-9_-]{1,32}$/.test(target))
    && entries.some((target) => target === id || groups.includes(target));
  return targeted || inRollout(key, id, Number(raw));
}

export function evaluate(id, env = process.env, advancedDefault) {
  const rawEnvironment = env.VERCEL_ENV ?? env.FF_ENV ?? 'development';
  const environment = environments.has(rawEnvironment) ? rawEnvironment : 'development';
  const recognized = environments.has(rawEnvironment);
  const flags = Object.fromEntries(FLAGS.map((key, index) => {
    const fallback = key === 'FF_ADVANCED_OPERATIONS' && advancedDefault !== undefined
      ? advancedDefault : presets[environment][index];
    return [key, recognized && flagEnabled(key, id, env, fallback)];
  }));
  const enrolled = flags.FF_NEW_CALCULATOR_UI;
  return { environment, flags, experiment_id: EXPERIMENT, enrolled, variant: enrolled ? experimentVariant(id) : 'A' };
}

export function userId(request) {
  const id = request.headers.get('x-anonymous-id');
  return anonymousId(id) ? id.toLowerCase() : null;
}
