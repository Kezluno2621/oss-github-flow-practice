import { expect, test } from '@jest/globals';
import * as api from '../../shared/week12-history.mjs';

test('history operation filter handles normal and boundary inputs', () => {
  expect(typeof api.filterHistory).toBe('function');
  const add = {operation: 'add', result: 4};
  const square = {operation: 'square', result: 9};
  const rows = [add, null, square, {operation: 'add', result: Infinity}, {}];
  expect(api.filterHistory(rows, 'square')).toEqual([square]);
  expect(api.filterHistory(rows, 'all')).toEqual([add, square]);
  expect(api.filterHistory(rows, 'divide')).toEqual([]);
  expect(api.filterHistory(rows)).toEqual([add, square]);
  expect(rows).toHaveLength(5);
  expect(() => api.filterHistory(null)).toThrow(TypeError);
  expect(() => api.filterHistory(rows, '')).toThrow(TypeError);
});
