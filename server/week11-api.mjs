import { OPERATIONS, UNARY_OPERATIONS } from '../shared/week11.mjs';
import { evaluate, userId } from './week11-flags.mjs';
import { calculate, readJson } from './vercel-api.mjs';
import shared from './calculate.js';

const { ApiError, finiteResult } = shared;

export async function calculateForUser(request, env, advancedDefault) {
  const input = await readJson(request);
  const operation = input?.operation;
  if (!OPERATIONS.has(operation)) return calculate(input);
  const { flags } = evaluate(userId(request), env, advancedDefault);
  if (!flags.FF_ADVANCED_OPERATIONS) {
    throw new ApiError(403, 'FEATURE_DISABLED', 'Advanced operations are disabled for this user.');
  }
  const { a, b } = input;
  if (!Number.isFinite(a) || (!UNARY_OPERATIONS.has(operation) && !Number.isFinite(b))) {
    throw new ApiError(400, 'INVALID_OPERANDS', 'Supply finite operands.');
  }
  if (operation === 'remainder' && b === 0) {
    throw new ApiError(422, 'DIVIDE_BY_ZERO', 'Cannot take a remainder with a zero divisor.');
  }
  if (operation === 'sqrt' && a < 0) {
    throw new ApiError(422, 'INVALID_DOMAIN', 'Square root requires a non-negative number.');
  }
  if (operation === 'round' && (!Number.isInteger(b) || b < 0 || b > 10)) {
    throw new ApiError(400, 'INVALID_PRECISION', 'Precision must be an integer from 0 through 10.');
  }
  try {
    return finiteResult(operation, OPERATIONS.get(operation)(a, b));
  } catch (error) {
    if (error instanceof RangeError && operation === 'percentage') {
      throw new ApiError(422, 'RESULT_OUT_OF_RANGE', error.message);
    }
    throw error;
  }
}
