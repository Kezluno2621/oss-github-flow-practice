import { expect, test } from '@jest/globals';
import * as api from '../../shared/week12-number.mjs';

test('square root handles normal and boundary inputs', () => {
  expect(typeof api.squareRoot).toBe('function');
  expect(api.squareRoot(81)).toBe(9);
  expect(api.squareRoot(0)).toBe(0);
  expect(api.squareRoot(2)).toBeCloseTo(1.41421356);
  expect(() => api.squareRoot(-1)).toThrow(RangeError);
  expect(() => api.squareRoot('4')).toThrow(TypeError);
});
