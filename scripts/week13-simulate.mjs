import { syntheticUser } from './week11-fixtures.mjs';
import { experimentVariant } from '../shared/week11.mjs';
import { LEAN_ID, leanVariant } from '../shared/week13.mjs';

export const SEED = 130044;
export function simulate(personas,seed=SEED){
  const rows=[];
  let state=seed>>>0;
  const rand=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
  const seen=new Set();
  for(let simulation_day=1;simulation_day<=14;simulation_day++){
    for(const [index,p] of personas.entries()){
      if(rand()>=p.weekly_tasks/7)continue;
      const anonymous_user_id=syntheticUser(index+100);
      const variant=leanVariant(anonymous_user_id);
      const attrs={simulation_day,anonymous_user_id,variant,ui_variant:experimentVariant(anonymous_user_id),
        experiment_id:LEAN_ID,scenario_id:p.scenario_id,data_source:'synthetic'};
      const emit=(event_type,status,fields={})=>rows.push({...attrs,event_id:syntheticUser(20000+rows.length),event_type,status,...fields});
      if(!seen.has(index)){emit('experiment_exposure','exposed');seen.add(index);}
      const task_id=syntheticUser(30000+rows.length);
      emit('task_started','started',{task_id});
      if(rand()<0.05)continue;
      const duration_ms=Math.round(p.baseline_ms*(0.7+rand()*0.8));
      const error=rand()<p.error_probability;
      emit(error?'task_failed':'task_completed',error?'error':'success',{task_id,duration_ms});
      if(error)continue;
      const copy=rand()<p.copy_interest;
      if(variant==='B'&&copy)emit('feature_used','used',{task_id});
      if(rand()<0.45)emit('feedback_submitted','rated',{task_id,rating:3+Math.floor(rand()*3)});
    }
  }
  return rows;
}
