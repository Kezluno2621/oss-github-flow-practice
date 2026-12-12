import { expect, test } from '@jest/globals';
import { readFile } from 'node:fs/promises';
import { leanAssignment } from '../../server/week13-lean.mjs';
import { LEAN_ID, leanVariant } from '../../shared/week13.mjs';
import { syntheticUser } from '../../scripts/week11-fixtures.mjs';
import { aggregate } from '../../scripts/week13-metrics.mjs';
import { markdown, report } from '../../scripts/week13-report.mjs';
import { simulate } from '../../scripts/week13-simulate.mjs';
import lean from '../../api/lean.mjs';

const people=JSON.parse(await readFile(new URL('../../docs/experiments/week13/personas.json',import.meta.url),'utf8'));
const id = Array.from({length:20},(_,i)=>syntheticUser(i)).find(user=>leanVariant(user)==='B');
const task_id=syntheticUser(201);
const env={FF_ENV:'production'};

test('has ten distinct realistic profiles, stable arms and an off switch', async()=>{
  expect(people).toHaveLength(10);
  expect(new Set(people.map(p=>p.scenario_id)).size).toBe(10);
  expect(people.every(p=>p.goal&&p.pattern&&p.criterion&&p.weekly_tasks>0&&p.weekly_tasks<=7)).toBe(true);
  expect(leanAssignment(id,env)).toEqual(leanAssignment(id,env));
  expect(leanAssignment(id,env)).toMatchObject({experiment_id:LEAN_ID,variant:'B',enrolled:true});
  expect(leanAssignment(id,{...env,FF_WEEK13_IMPROVED_FLOW:'false'}).enrolled).toBe(false);
  expect(leanAssignment(id,{...env,FF_WEEK13_IMPROVED_FLOW_PERCENT:'invalid'}).enrolled).toBe(false);
  const response=await lean.fetch(new Request('https://example.test/api/lean',{headers:{'X-Anonymous-Id':id}}));
  expect(await response.json()).toMatchObject({variant:'B'});
  const count=Array.from({length:10000},(_,i)=>syntheticUser(i)).filter(user=>leanVariant(user)==='A').length;
  expect(count).toBeGreaterThan(4750);
  expect(count).toBeLessThan(5250);
});


test('deduplicates, counts unfinished attempts, and rejects mixed sources and arms',()=>{
  const makeRow=(index,event_type,status,extra={})=>({
    event_id:syntheticUser(index+300),anonymous_user_id:id,variant:'B',ui_variant:'A',experiment_id:LEAN_ID,
    scenario_id:'calculator',data_source:'actual',timestamp:'2026-12-13T00:00:00Z',task_id,event_type,status,...extra,
  });
  const start=makeRow(1,'task_started','started');
  const rows=[start,start,makeRow(2,'task_completed','success',{duration_ms:90}),
    makeRow(3,'task_started','started',{task_id:syntheticUser(2)}),makeRow(4,'feature_used','used'),
    makeRow(5,'feedback_submitted','rated',{rating:4})];
  expect(aggregate(rows,'actual')).toMatchObject({duplicateEvents:1,variants:{B:{
    started:2,completed:1,incomplete:1,completionRate:0.5,medianCompletedMs:90,copyRate:1,meanSatisfaction:4,
  }}});
  expect(()=>aggregate(rows,'synthetic')).toThrow('Invalid event');
  expect(()=>aggregate([{...start,variant:'A'}],'actual')).toThrow('inconsistent assignment');
  expect(()=>aggregate([start,{...start,scenario_id:'S01'}],'actual')).toThrow('Conflicting event');
});

test('generates identical fourteen-day synthetic metrics and separate actual reporting',()=>{
  const sample=simulate(people);
  expect(sample).toEqual(simulate(people));
  expect(new Set(sample.map(row=>row.simulation_day)).size).toBe(14);
  const {summary}=report(people,[]);
  expect(summary.daily).toHaveLength(14);
  expect(summary.weekly).toHaveLength(2);
  expect(summary.actual.uniqueEvents).toBe(0);
  expect(summary.synthetic.uniqueEvents).toBe(sample.length);
  expect(markdown(summary)).toContain('Actual controlled');
  expect(markdown(summary)).toContain('Synthetic week 2');
});
