import { mkdir,readFile,writeFile } from 'node:fs/promises';

const [mode,out='reports/week13-live']=process.argv.slice(2);
const secret=process.env.WEEK13_MONITOR_SECRET;
const base=process.env.WEEK13_BASE_URL??'https://oss-github-flow-practice.vercel.app';
const manual=process.env.GITHUB_EVENT_NAME==='workflow_dispatch';
let state={status:'NOT_STARTED',detail:'MONITOR_SECRET_NOT_CONFIGURED'};
let failed=false;
try{
  const health=await fetch(new URL('/api/health',base),{signal:AbortSignal.timeout(12000)});
  if(!health.ok)throw new Error('HEALTH_FAILED');
  const flag=await fetch(new URL('/api/lean',base),{signal:AbortSignal.timeout(12000)});
  if(!flag.ok)throw new Error('ASSIGNMENT_FAILED');
  const assignment=await flag.json();
  if(secret){
    const url=new URL('/api/lean',base);
    let response;
    for(let attempt=0;attempt<3;attempt++){
      try{
        response=await fetch(url,{method:mode==='probe'?'POST':'GET',headers:{authorization:'Bearer '+secret},
          signal:AbortSignal.timeout(45000)});
        if(response.ok)break;
      }catch {/* Transient network error. */}
      if(attempt<2)await new Promise(resolve=>setTimeout(resolve,2000*(attempt+1)));
    }
    if(!response?.ok)throw new Error('MONITOR_HTTP_'+(response?.status??'TIMEOUT'));
    state=await response.json();
    if(!['NOT_STARTED','MEASURING','DATA_INSUFFICIENT','READY_FOR_DECISION'].includes(state.status))throw new Error('MONITOR_RESPONSE_INVALID');
    if(mode==='probe'&&!state.storageVerified)throw new Error('PROBE_NOT_CONFIRMED');
    if(mode==='probe'&&!state.flagActive)throw new Error('FLAG_UNAVAILABLE');
  }else if(assignment.available){
    state={status:'DATA_INSUFFICIENT',detail:'MONITOR_SECRET_NOT_CONFIGURED'};
    failed=true;
  }else if(manual && mode==='probe'){
    failed=true;
  }
}catch(error){
  state={...state,status:'DATA_INSUFFICIENT',detail:error.message};
  failed=true;
}

if(state.status==='READY_FOR_DECISION'){
  const decision=await readFile('docs/experiments/week13/final-decision.json','utf8')
    .then(JSON.parse).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
  if(decision?.experiment_id==='calculator-lean-v1'&&Date.parse(decision.started_at)===Date.parse(state.startedAt)&&
    ['Pivot','Persevere'].includes(decision.decision)&&decision.review_pr&&
    Date.parse(decision.reviewed_at)>=Date.parse(state.scheduledEnd)){
    state={...state,status:'COMPLETED',humanDecision:decision};
  }
}

const stats=state.participants?.variants;
const number=v=>v??'—';
const percent=v=>v==null?'—':(v*100).toFixed(1)+'%';
const markdown=[
  '# Week 13 live experiment',
  '',
  '- Status: '+state.status,
  '- Detail: '+number(state.detail),
  '- Started / planned end: '+number(state.startedAt)+' / '+number(state.scheduledEnd),
  '- Elapsed whole days: '+(state.elapsedDays??0),
  '- Durable controlled probes: '+number(state.monitoring?.uniqueEvents),
  '- Read/write and deduplication check: '+(state.storageVerified?'verified':'not verified in this run'),
  '- Data gaps / consistent tasks: '+number(state.coverage?.gaps.length)+' / '+number(state.coverage?.reconciled),
  '- Sample and observation requirements: '+number(state.eligibility?.samples)+' / '+number(state.eligibility?.coverage),
  '- Preliminary review: '+number(state.proposedDecision),
  '',
  '| Actual participants | Exposed | Starts | Completed | Completion | Errors | Median ms | Copied | History | Rating (n) | Incomplete / orphaned / ambiguous |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|',
  ...['A','B'].map(arm=>{
    const v=stats?.[arm]??{};
    return '| '+[arm,number(v.exposed),number(v.started),number(v.completed),
      percent(v.completionRate),percent(v.errorRate),number(v.medianCompletedMs),percent(v.copyRate),
      percent(v.historyRate),number(v.meanSatisfaction?.toFixed(2))+' ('+number(v.ratingCount)+')',
      [v.incomplete,v.orphaned,v.ambiguous].map(number).join(' / ')].join(' | ')+' |';
  }),
  '',
  '| Observation day | Actual events | Daily probes |',
  '|---|---:|---:|',
  ...(state.observedDays??[]).map(d=>'| '+[d.day,d.events,d.probes].join(' | ')+' |'),
  '',
  'Synthetic metrics and original browser probes are in the separate exercise report.',
].join('\n')+'\n';

await mkdir(out,{recursive:true});
await writeFile(out+'/live-status.json',JSON.stringify(state,null,2)+'\n');
await writeFile(out+'/live-status.md',markdown);
console.log(markdown);
if(failed)process.exitCode=1;
