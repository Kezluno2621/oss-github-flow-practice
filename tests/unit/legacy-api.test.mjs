import { afterAll, beforeAll, expect, jest, test } from '@jest/globals';
import { once } from 'node:events';
import core from '../../server/calculate.js';
import server from '../../server/index.js';
import calc from '../../api/calculate.mjs';
import flags from '../../api/flags.mjs';
import events from '../../api/events.mjs';
import { endpoint } from '../../server/vercel-api.mjs';
import { evaluate } from '../../server/week11-flags.mjs';
import { syntheticUser, event, request } from '../../scripts/week11-fixtures.mjs';

const id = syntheticUser(1);
const origin = 'https://calculator.example';
const log = jest.fn();
const app = server.createApi({ origins: origin, log });
const advanced = 'FF_ADVANCED_OPERATIONS';
let base;

beforeAll(async () => {
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  base = 'http://127.0.0.1:' + app.address().port;
});
afterAll(() => new Promise(resolve => app.close(resolve)));

test('characterizes arithmetic, validation precedence and exact legacy messages', () => {
  expect(core.calculate({operation:'divide',a:-9,b:2})).toEqual({operation:'divide',result:-4.5});
  const cases = [
    [undefined,400,'INVALID_OPERATION','Choose add, subtract, multiply or divide.'],
    [{operation:'divide',a:'8',b:0},400,'INVALID_OPERANDS','Both operands must be finite numbers.'],
    [{operation:'divide',a:8,b:-0},422,'DIVIDE_BY_ZERO','Cannot divide by zero.'],
    [{operation:'multiply',a:Number.MAX_VALUE,b:2},422,'RESULT_OUT_OF_RANGE','The result is outside the supported range.'],
  ];
  for (const [input,status,code,message] of cases) {
    expect(() => core.calculate(input)).toThrow(expect.objectContaining({status,code,message}));
  }
});

test('Docker HTTP app handles expected endpoints, methods and CORS', async () => {
  expect(await (await fetch(base + '/health')).json()).toEqual({status:'ok'});
  expect(await (await fetch(base + '/api/version')).json()).toEqual({version:'1.0.1'});
  expect((await fetch(base + '/missing')).status).toBe(404);
  expect((await fetch(base + '/api/calculate')).status).toBe(405);
  expect((await fetch(base + '/api/calculate', {headers:{Origin:'https://other.example'}})).status).toBe(403);
  const preflight = await fetch(base + '/api/calculate', {method:'OPTIONS',headers:{Origin:origin}});
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get('access-control-allow-origin')).toBe(origin);
  const send = (body, type='application/json') => fetch(base + '/api/calculate?do-not-log', {
    method:'POST',headers:{Origin:origin,'Content-Type':type},body,
  });
  expect(await (await send('{"operation":"add","a":8,"b":2}')).json()).toEqual({operation:'add',result:10});
  for (const [body,type,status] of [
    ['{','application/json',400], ['{}','text/plain',415], [' '.repeat(4100),'application/json',413],
    ['{"operation":"divide","a":8,"b":0}','application/json',422],
  ]) expect((await send(body,type)).status).toBe(status);
  expect(log.mock.calls.some(([line]) => JSON.parse(line).status === 422)).toBe(true);
  expect(JSON.stringify(log.mock.calls)).not.toContain('do-not-log');
});

test('Vercel routes validate methods, data and advanced eligibility', async () => {
  const response = await calc.fetch(request('/api/calculate', id, {operation:'subtract',a:8,b:2}));
  expect(await response.json()).toEqual({operation:'subtract',result:6});
  expect(response.headers.get('x-request-id')).toBeTruthy();
  expect((await calc.fetch(request('/api/calculate', id))).status).toBe(405);
  for (const [body,type,status] of [['{','application/json',400],['{}','text/plain',415],[' '.repeat(4100),'application/json',413]]) {
    expect((await calc.fetch(new Request('https://test.example', {method:'POST',headers:{'Content-Type':type},body}))).status).toBe(status);
  }
  async function advancedCall(operation,a,b) {
    return calc.fetch(request('/api/calculate',id,{operation,a,b}));
  }
  expect(await (await advancedCall('square',8,null)).json()).toEqual({operation:'square',result:64});
  expect(await (await advancedCall('remainder',8,3)).json()).toEqual({operation:'remainder',result:2});
  expect((await advancedCall('remainder',8,0)).status).toBe(422);
  expect((await advancedCall('square','8',null)).status).toBe(400);
  expect((await advancedCall('square',Number.MAX_VALUE,null)).status).toBe(422);
  expect((await calc.fetch(new Request('https://test.example', {
    method:'POST',headers:{'Content-Type':'application/json'},body:'{"operation":"square","a":8}',
  }))).status).toBe(403);
  expect((await endpoint('/test','GET', () => { throw Error('internal'); }).fetch(request('/test',id))).status).toBe(500);
});

test('flag and event routes validate targets, deduced context and forbidden fields', async () => {
  const targeted = {FF_ENV:'production',[advanced+'_PERCENT']:'0',[advanced+'_TARGETS']:'group:beta',FF_GROUPS:JSON.stringify({beta:[id]})};
  expect(evaluate(id,targeted).flags[advanced]).toBe(true);
  expect(evaluate(syntheticUser(2),targeted).flags[advanced]).toBe(false);
  for (const value of ['{}','null','[]','broken','{"bad":[null]}']) {
    expect(evaluate(id,{...targeted,FF_GROUPS:value}).flags[advanced]).toBe(false);
  }
  for (const env of [{FF_ENV:'unknown'},{FF_ENV:'preview',[advanced]:'false'},{[advanced+'_PERCENT']:'101'}]) {
    expect(evaluate(id,env).flags[advanced]).toBe(false);
  }
  expect((await flags.fetch(request('/api/flags',id))).status).toBe(200);
  expect((await flags.fetch(new Request('https://test.example/api/flags'))).status).toBe(200);
  const send = (payload) => events.fetch(request('/api/events',id,payload));
  const exposure=event('experiment_exposure','exposed','FF_NEW_CALCULATOR_UI');
  expect((await send(exposure)).status).toBe(200);
  expect((await send(event('feature_used','used',advanced))).status).toBe(200);
  expect((await send(event('feature_used','used','UNKNOWN'))).status).toBe(400);
  expect((await send({...exposure,operand:8})).status).toBe(400);
  expect((await send({...exposure,status:'success'})).status).toBe(400);
  expect((await events.fetch(new Request('https://test.example/api/events',{method:'POST'}))).status).toBe(403);
});
