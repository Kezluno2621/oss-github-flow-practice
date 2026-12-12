import { expect, test } from '@jest/globals';
import * as api from '../../shared/week12-number.mjs';

test('percentage calculation handles normal and boundary inputs', () => {
  expect(typeof api.percentage).toBe('function');
  expect(api.percentage(80, 25)).toBe(20);
  expect(api.percentage(-80, 0)).toBe(0);
  expect(api.percentage(80, -25)).toBe(-20);
  expect(() => api.percentage('80', 25)).toThrow(TypeError);
  expect(() => api.percentage(80, Infinity)).toThrow(TypeError);
  expect(() => api.percentage(Number.MAX_VALUE, 200)).toThrow(RangeError);
});
