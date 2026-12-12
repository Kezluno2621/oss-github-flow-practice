import { expect, test } from '@jest/globals';
import * as api from '../../shared/week12-history.mjs';

test('history statistics handles normal and boundary inputs', () => {
  expect(typeof api.historyStats).toBe('function');
  const rows = [{operation:'add',result:4}, {operation:'subtract',result:-2}, {operation:'add',result:10}, null];
  expect(api.historyStats(rows)).toEqual({count:3,min:-2,max:10,average:4});
  expect(api.historyStats([])).toEqual({count:0,min:null,max:null,average:null});
  expect(api.historyStats([{operation:'add',result:0}])).toEqual({count:1,min:0,max:0,average:0});
  const big = Number.MAX_VALUE;
  expect(api.historyStats([{operation:'add',result:big},{operation:'add',result:big}]).average).toBe(big);
  expect(() => api.historyStats({})).toThrow(TypeError);
});
