import { anonymousId } from '../shared/week11.mjs';
import { LEAN_ID, leanPayload, leanVariant } from '../shared/week13.mjs';

function validate(row, source) {
  const { data_source, experiment_id, variant, anonymous_user_id, event_id, task_id, scenario_id } = row;
  if (data_source !== source || experiment_id !== LEAN_ID || !anonymousId(anonymous_user_id) ||
      !anonymousId(event_id) || (task_id !== undefined && !anonymousId(task_id)) ||
      variant !== leanVariant(anonymous_user_id) || !['A','B'].includes(row.ui_variant) ||
      !/^(calculator|S(0[1-9]|10))$/.test(scenario_id) || !leanPayload(row)) {
    throw new Error('Invalid event or inconsistent assignment.');
  }
  if (['actual_participant','controlled_probe'].includes(source) && !anonymousId(row.session_id)) {
    throw new Error('Invalid session ID.');
  }
  if (source === 'synthetic' ? !Number.isInteger(row.simulation_day) || row.simulation_day < 1 || row.simulation_day > 14
      : typeof row.timestamp !== 'string' || !Number.isFinite(Date.parse(row.timestamp))) {
    throw new Error('Invalid event time.');
  }
}

function median(times) {
  if (!times.length) return null;
  times.sort((a,b)=>a-b);
  const mid=Math.floor(times.length/2);
  return times.length % 2 ? times[mid] : (times[mid-1]+times[mid])/2;
}
const ratio=(a,b)=>b?a/b:null;

export function aggregate(rows, source) {
  if (!['actual','synthetic','actual_participant','controlled_probe'].includes(source)) throw new Error('Unknown data source.');
  const events = new Map();
  for (const row of rows) {
    validate(row,source);
    const prior=events.get(row.event_id);
    if(prior && JSON.stringify(prior)!==JSON.stringify(row)) throw new Error('Conflicting event ID.');
    events.set(row.event_id,row);
  }
  const group = [...events.values()];
  const result = {};
  for(const variant of ['A','B']){
    const exposure=new Set(), history=new Set(), tasks=new Map();
    for(const row of group.filter(e=>e.variant===variant)){
      if(row.event_type==='experiment_exposure'){
        exposure.add(row.anonymous_user_id);
        continue;
      }
      const key=row.anonymous_user_id+':'+row.task_id;
      const task=tasks.get(key)??new Map();
      if(!task.has(row.event_type))task.set(row.event_type,row);
      if(row.event_type.startsWith('history_'))history.add(row.anonymous_user_id);
      tasks.set(key,task);
    }
    const started=[...tasks.values()].filter(t=>t.has('task_started'));
    const completed=started.filter(t=>t.has('task_completed')&&!t.has('task_failed'));
    const failed=started.filter(t=>t.has('task_failed')&&!t.has('task_completed'));
    const ambiguous=started.filter(t=>t.has('task_failed')&&t.has('task_completed')).length;
    const users=new Set(completed.map(t=>t.get('task_completed').anonymous_user_id));
    const copyUsers=new Set(completed.filter(t=>t.has('feature_used')||t.has('result_copied')).map(t=>t.get('task_completed').anonymous_user_id));
    const historyUsers=[...users].filter(id=>history.has(id)).length;
    const ratings=completed.filter(t=>t.has('feedback_submitted')).map(t=>t.get('feedback_submitted').rating);
    result[variant]={
      exposed:exposure.size,started:started.length,completed:completed.length,failed:failed.length,
      incomplete:started.length-completed.length-failed.length-ambiguous,ambiguous,
      orphaned:tasks.size-started.length,completionRate:ratio(completed.length,started.length),
      errorRate:ratio(failed.length,started.length),
      medianCompletedMs:median(completed.map(t=>t.get('task_completed').duration_ms)),
      completedUsers:users.size,copyUsers:copyUsers.size,copyRate:ratio(copyUsers.size,users.size),
      ratingCount:ratings.length,meanSatisfaction:ratio(ratings.reduce((a,b)=>a+b,0),ratings.length),
      ...(['actual_participant','controlled_probe'].includes(source)?{historyUsers,historyRate:ratio(historyUsers,users.size)}:{}),
    };
  }
  return {source,uniqueEvents:group.length,duplicateEvents:rows.length-group.length,variants:result};
}
