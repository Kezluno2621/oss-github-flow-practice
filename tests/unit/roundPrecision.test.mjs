import { expect, test } from '@jest/globals';
import * as api from '../../shared/week12-number.mjs';

test('rounding to decimal places handles normal and boundary inputs', () => {
  expect(typeof api.roundPrecision).toBe('function');
  expect(api.roundPrecision(1.005, 2)).toBe(1.01);
  expect(api.roundPrecision(-2.5, 0)).toBe(-3);
  expect(api.roundPrecision(1.23456789e-7, 9)).toBe(1.23e-7);
  expect(api.roundPrecision(Number.MAX_VALUE, 10)).toBe(Number.MAX_VALUE);
  expect(api.roundPrecision(-0.0001, 0)).toBe(0);
  expect(() => api.roundPrecision(Infinity, 1)).toThrow(TypeError);
  for (const places of [-1, 11, 1.5, '2']) expect(() => api.roundPrecision(10, places)).toThrow(RangeError);
});
