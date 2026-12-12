import { expect, test } from '@jest/globals';
import * as lean from '../../shared/week13.mjs';

test('copies only a finite numeric result and propagates failure', async () => {
  expect(typeof lean.copyResult).toBe('function');
  const seen=[];
  await lean.copyResult('1.01', async (text)=>seen.push(text));
  expect(seen).toEqual(['1.01']);
  await expect(lean.copyResult('—',async ()=>{})).rejects.toThrow(TypeError);
  await expect(lean.copyResult('10',async ()=>{throw Error('denied')})).rejects.toThrow('denied');
});
