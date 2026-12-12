import { expect, test } from '@jest/globals';
import calculator from '../../js/calculator.js';
import { evaluate } from '../../server/week11-flags.mjs';
import health from '../../api/health.mjs';
import version from '../../api/version.mjs';

test('existing arithmetic and divide-by-zero contract', () => {
  expect(calculator.add(8, 2)).toBe(10);
  expect(calculator.subtract(8, 2)).toBe(6);
  expect(calculator.multiply(8, 2)).toBe(16);
  expect(calculator.divide(8, 2)).toBe(4);
  expect(() => calculator.divide(8, 0)).toThrow(RangeError);
});

test('preview enrollment and public health and version contracts', async () => {
  const id = '00000000-0000-4000-8000-000000000001';
  expect(evaluate(id, { FF_ENV: 'preview' })).toMatchObject({ variant: 'A', enrolled: true });
  expect(await (await health.fetch(new Request('https://test.example/api/health'))).json()).toEqual({status: 'ok'});
  expect(await (await version.fetch(new Request('https://test.example/api/version'))).json()).toMatchObject({version: '1.0.1'});
});
