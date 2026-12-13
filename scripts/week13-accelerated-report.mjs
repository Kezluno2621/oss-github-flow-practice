import { writeFile } from 'node:fs/promises';
import { leanPayload, LEAN_ID } from '../shared/week13.mjs';

const unique=rows=>new Set(rows);
const ratio=(a,b)=>b?a/b:null;
const fmt=(v,percent=false)=>v===null?'—':percent?(100*v).toFixed(1)+'%':Number(v.toFixed(2));
const terminal=['task_completed','task_failed'];

export function summarize(data,roles){
  if(data.data_source!=='llm_simulation'||data.experiment_id!==LEAN_ID)throw Error('Wrong experiment source');
  const planned=new Set(roles.flatMap(role=>role.response.days.map(day=>role.persona_id+':'+day)));
  const seen=unique(data.visits.map(v=>v.persona_id+':'+v.simulation_day));
  if(seen.size!==planned.size||seen.size!==data.visits.length||[...seen].some(key=>!planned.has(key))||
    unique(data.visits.map(v=>v.simulation_day)).size!==14)throw Error('Incomplete 14-day visit manifest');
  const assignments=new Map();
  for(const visit of data.visits){
    const {persona_id,variant,executed_at,finished_at}=visit;
    if((assignments.has(persona_id)&&assignments.get(persona_id)!==variant)||!['A','B'].includes(variant)||
      !Number.isFinite(Date.parse(executed_at))||Date.parse(finished_at)<Date.parse(executed_at))throw Error('Invalid visit evidence');
    assignments.set(persona_id,variant);
    const events=data.events.filter(e=>e.persona_id===persona_id&&e.simulation_day===visit.simulation_day);
    const count=type=>events.filter(e=>e.event_type===type).length;
    if(count('experiment_exposure')!==1||
      count('task_started')!==(visit.exception==='retry'?2:1)||
      count('task_failed')!==(visit.exception==='retry'?1:0)||
      count('task_completed')!==(visit.outcome==='completed'?1:0))throw Error('Visit/task evidence mismatch');
  }
  if([...assignments.values()].filter(v=>v==='A').length!==5||assignments.size!==10)throw Error('Expected 5:5 controlled cohorts');
  if(unique(data.events.map(e=>e.event_id)).size!==data.events.length||
    data.events.some(e=>!leanPayload(e)||e.experiment_id!==LEAN_ID||e.data_source!=='llm_simulation'||
      e.variant!==assignments.get(e.persona_id)||!seen.has(e.persona_id+':'+e.simulation_day)||
      !Number.isFinite(Date.parse(e.executed_at))))throw Error('Invalid, mixed, or duplicate event');
  const ordered=data.events.filter(e=>e.event_type==='task_started');
  const keys=unique(ordered.map(e=>e.task_id));
  if(keys.size!==ordered.length||data.events.some(e=>e.task_id&&!keys.has(e.task_id)))throw Error('Unpaired task identifier');

  function window(from,to){
    return Object.fromEntries(['A','B'].map(arm=>{
      const visits=data.visits.filter(v=>v.variant===arm&&v.simulation_day>=from&&v.simulation_day<=to);
      const events=data.events.filter(e=>e.variant===arm&&e.simulation_day>=from&&e.simulation_day<=to);
      const starts=events.filter(e=>e.event_type==='task_started');
      const completed=events.filter(e=>e.event_type==='task_completed');
      const failed=events.filter(e=>e.event_type==='task_failed');
      const duration=completed.map(e=>e.duration_ms).sort((a,b)=>a-b);
      const mid=Math.floor(duration.length/2);
      const exposed=unique(visits.map(v=>v.persona_id));
      const finishers=unique(completed.map(e=>e.persona_id));
      const usersOf=predicate=>unique(events.filter(e=>predicate(e.event_type)&&finishers.has(e.persona_id)).map(e=>e.persona_id)).size;
      const ratings=events.filter(e=>e.event_type==='feedback_submitted').map(e=>e.rating);
      const returning=[...exposed].filter(id=>visits.filter(v=>v.persona_id===id).length>=2).length;
      return [arm,{exposed:exposed.size,visits:visits.length,started:starts.length,completed:completed.length,failed:failed.length,
        incomplete:starts.length-events.filter(e=>terminal.includes(e.event_type)).length,
        completionRate:ratio(completed.length,starts.length),errorRate:ratio(failed.length,starts.length),
        medianMs:duration.length?(duration[mid]+duration[Math.floor((duration.length-1)/2)])/2:null,
        copyRate:ratio(usersOf(t=>t==='result_copied'),finishers.size),
        historyRate:ratio(usersOf(t=>t==='history_filtered'||t==='history_stats_viewed'),finishers.size),
        satisfaction:ratio(ratings.reduce((sum,r)=>sum+r,0),ratings.length),ratings:ratings.length,
        revisitRate:ratio(returning,exposed.size)}];
    }));
  }
  const total=window(1,14), week1=window(1,7), week2=window(8,14);
  const crossWeekRevisit=Object.fromEntries(['A','B'].map(arm=>{
    const prior=unique(data.visits.filter(v=>v.variant===arm&&v.simulation_day<8).map(v=>v.persona_id));
    const next=unique(data.visits.filter(v=>v.variant===arm&&v.simulation_day>=8).map(v=>v.persona_id));
    return [arm,ratio([...prior].filter(id=>next.has(id)).length,prior.size)];
  }));
  const goals={copy:total.B.copyRate>=0.2,completion:total.B.completionRate+0.05+1e-10>=total.A.completionRate,
    errors:total.B.errorRate<=total.A.errorRate+0.05+1e-10};
  return {data_source:data.data_source,total,week1,week2,crossWeekRevisit,goals,
    actualEligibility:'not applicable to virtual personas', assignments:Object.fromEntries(assignments),
    daily:Array.from({length:14},(_,i)=>({simulation_day:i+1,...window(i+1,i+1)})),
    browserApiCalls:data.visits.flatMap(v=>v.api_calls).filter(x=>x.channel==='browser').length,
    directApiCalls:data.visits.flatMap(v=>v.api_calls).filter(x=>x.channel==='direct').map(x=>({status:x.status,code:x.code})),
    captured_at:data.captured_at};
}

function chart(summary){
  const panels=[['Completion','completionRate'],['Error','errorRate'],['Copy','copyRate'],['History','historyRate']];
  const colors={A:'#2065a2',B:'#a34719'};
  const body=panels.map(([title,key],index)=>{
    const x=20+index*177;
    const baseline=231;
    const marks=['A','B'].map((arm,i)=>['week1','week2'].map((week,j)=>{
      const height=summary[week][arm][key]*155;
      return '<rect x="'+(x+18+j*72+i*20)+'" y="'+(baseline-height)+'" width="17" height="'+height+'" fill="'+colors[arm]+'"/>';
    }).join('')).join('');
    return '<text x="'+(x+8)+'" y="57">'+title+'</text><path d="M'+x+' 76h146 M'+x+' 153h146 M'+x+' 231h146" stroke="#ccc"/>'+marks+
      '<text x="'+(x+14)+'" y="253">Week 1</text><text x="'+(x+87)+'" y="253">Week 2</text>';
  }).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 730 290" role="img" aria-labelledby="title"><title id="title">Simulated weekly A/B rates, chart guides 0, 50, and 100 percent</title><rect width="730" height="290" fill="#fff"/><g font-family="sans-serif" font-size="15" fill="#182536"><text x="20" y="26">Accelerated 14-day simulation | 0–100%</text><text x="480" y="26" fill="'+colors.A+'">Variant A</text><text x="575" y="26" fill="'+colors.B+'">Variant B</text>'+body+'</g></svg>\n';
}

export async function publishReport(data,roles,out){
  const summary=summarize(data,roles);
  const columns=Object.keys(summary.total.A);
  const daily=['simulation_day,variant,'+columns.join(','),...summary.daily.flatMap(({simulation_day,A,B})=>
    Object.entries({A,B}).map(([arm,metrics])=>[simulation_day,arm,...Object.values(metrics)].join(',')))].join('\n')+'\n';
  const table=['| Period | Arm | Exposed | Starts | Complete | Error | Incomplete | Median ms | Copy | History | LLM rating (n) | Revisit |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...Object.entries({'Week 1':summary.week1,'Week 2':summary.week2,Total:summary.total}).flatMap(([period,arms])=>
      Object.entries(arms).map(([arm,r])=>'| '+[period,arm,r.exposed,r.started,fmt(r.completionRate,true),
        fmt(r.errorRate,true),r.incomplete,fmt(r.medianMs),fmt(r.copyRate,true),fmt(r.historyRate,true),
        fmt(r.satisfaction)+' ('+r.ratings+')',fmt(r.revisitRate,true)].join(' | ')+' |'))];
  const report=['# Week 13 accelerated LLM simulation','','Isolated Chromium and local HTTP functions. Virtual days are labels; timestamps record actual execution.','','- Visits: '+data.visits.length,
    '- Browser calculation HTTP responses: '+summary.browserApiCalls,
    '- Direct API HTTP results: '+summary.directApiCalls.map(x=>x.status+(x.code?' '+x.code:'')).join(', '),
    '- Cross-week return A/B: '+fmt(summary.crossWeekRevisit.A,true)+' / '+fmt(summary.crossWeekRevisit.B,true),
    '- Closing thresholds: copy '+summary.goals.copy+', completion '+summary.goals.completion+', errors '+summary.goals.errors,'',...table,'',
    'Revisit is two or more visits within a period divided by unique exposed personas. Week 1 → Week 2 return counts Week 1 personas with any Week 2 visit. Ratings are LLM role judgments. The 14-day/live sample criteria are not satisfied by simulated data.'].join('\n')+'\n';
  const fields=['event_id','simulation_day','persona_id','experiment_id','variant','task_id','event_type','duration_ms','status','executed_at','data_source'];
  const inserts=data.events.map(row=>Object.fromEntries(fields.filter(k=>row[k]!==undefined).map(k=>[k,row[k]])));
  const sql=await import('node:fs/promises').then(fs=>fs.readFile('db/week13-simulation.sql','utf8'));
  await Promise.all([
    writeFile(out+'/summary.json',JSON.stringify(summary,null,2)+'\n'),
    writeFile(out+'/daily.csv',daily),writeFile(out+'/report.md',report),writeFile(out+'/comparison.svg',chart(summary)),
    writeFile(out+'/supabase-import.sql',sql.replace('__SIMULATION_JSON__',JSON.stringify(inserts))),
  ]);
  console.log(report);
}
