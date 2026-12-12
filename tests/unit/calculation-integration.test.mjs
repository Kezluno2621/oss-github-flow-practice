import { expect, test } from '@jest/globals';
import calculate from '../../api/calculate.mjs';
import { request, syntheticUser } from '../../scripts/week11-fixtures.mjs';

const id = syntheticUser(1);
const call = (operation,a,b,user=id) => calculate.fetch(request('/api/calculate',user,{operation,a,b}));

test.each([
  ['percentage',80,25,200,20],
  ['sqrt',81,undefined,200,9],
  ['round',1.005,2,200,1.01],
  ['sqrt',-1,undefined,422,'INVALID_DOMAIN'],
  ['round',1.5,1.2,400,'INVALID_PRECISION'],
  ['percentage',Number.MAX_VALUE,200,422,'RESULT_OUT_OF_RANGE'],
])('calculates %s through the Vercel function (%s, %s)', async (operation,a,b,status,value) => {
  const result = await call(operation,a,b);
  expect(result.status).toBe(status);
  const body = await result.json();
  if (status === 200) expect(body).toEqual({operation,result:value});
  else expect(body.error.code).toBe(value);
});

test('new operations obey the feature flag gate', async () => {
  expect((await call('percentage',80,25,'invalid')).status).toBe(403);
});
