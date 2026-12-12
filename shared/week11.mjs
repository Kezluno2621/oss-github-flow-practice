import { percentage, roundPrecision, squareRoot } from './week12-number.mjs';

export const EXPERIMENT = 'calculator-ui-v1';
export const FLAGS = ['FF_CALC_HISTORY', 'FF_ADVANCED_OPERATIONS', 'FF_NEW_CALCULATOR_UI'];
export const OPERATIONS = new Map([
  ['square', (a) => a ** 2],
  ['remainder', (a, b) => a % b],
  ['percentage', percentage],
  ['sqrt', squareRoot],
  ['round', roundPrecision],
]);
export const UNARY_OPERATIONS = new Set(['square', 'sqrt']);
export const anonymousId = (value) => typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

export function bucket(purpose, name, user) {
  let hash = 2166136261;
  for (const char of JSON.stringify([purpose, name, user])) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296 * 100;
}

export const experimentVariant = (user) => bucket('experiment', EXPERIMENT, user) < 50 ? 'A' : 'B';
export const inRollout = (flag, user, percent) => bucket('feature-rollout', flag, user) < percent;
