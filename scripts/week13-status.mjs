import { aggregate } from './week13-metrics.mjs';

const day=86400000;
const maxGap=30*3600000;

export function experimentStatus(snapshot,flagActive){
  const start=Date.parse(snapshot.started_at);
  const now=Date.parse(snapshot.captured_at);
  const hasStart=Number.isFinite(start);
  const end=start+14*day;
  const elapsedDays=hasStart?Math.floor((now-start)/day):0;
  const overflow=snapshot.events.length>20000;
  const rows=snapshot.events.slice(0,20000);
  const probes=rows.filter(row=>row.data_source==='controlled_probe');
  const checkpoints=probes.map(row=>Date.parse(row.timestamp)).filter(t=>t>=start).sort((a,b)=>a-b);
  const coverageEnd=hasStart?Math.min(now,end):now;
  const gaps=[];
  if(hasStart){
    let previous=start;
    for(const point of checkpoints){
      if(previous>=coverageEnd)break;
      if(point-previous>maxGap)gaps.push([previous,point]);
      previous=point;
    }
    if(coverageEnd-previous>maxGap)gaps.push([previous,coverageEnd]);
  }
  const scope=rows.filter(row=>row.data_source==='actual_participant'&&
    Date.parse(row.timestamp)>=start&&Date.parse(row.timestamp)<end);
  const participants=aggregate(scope,'actual_participant');
  const monitoring=aggregate(probes,'controlled_probe');
  const {A,B}=participants.variants;
  const samples=[A,B].every(v=>v.exposed>=30&&v.started>=30);
  const reconciled=!overflow&&!snapshot.purged_at&&!gaps.length&&flagActive&&
    [A,B].every(v=>!v.ambiguous&&!v.orphaned&&!v.incomplete)&&!participants.duplicateEvents;
  const coverage=hasStart&&now>=end&&checkpoints.some(t=>t>=end)&&reconciled;
  const ready=coverage&&samples;
  const goals={copy:B.copyRate!==null&&B.copyRate>=0.20,
    completion:A.completionRate!==null&&B.completionRate!==null&&B.completionRate+0.05+1e-10>=A.completionRate,
    errors:A.errorRate!==null&&B.errorRate!==null&&B.errorRate<=A.errorRate+0.05+1e-10};
  const observedDays=Array.from({length:hasStart?Math.min(14,Math.max(0,elapsedDays+1)):0},(_,index)=>{
    const from=start+index*day;
    const daily=scope.filter(row=>Date.parse(row.timestamp)>=from&&Date.parse(row.timestamp)<from+day);
    return {day:index+1,events:daily.length,
      probes:checkpoints.filter(t=>t>=from&&t<from+day).length};
  });
  return {status:!hasStart?'NOT_STARTED':ready?'READY_FOR_DECISION':
    (now>=end||overflow||snapshot.purged_at||gaps.length||!flagActive)?'DATA_INSUFFICIENT':'MEASURING',
    startedAt:hasStart?snapshot.started_at:null,scheduledEnd:hasStart?new Date(end).toISOString():null,
    capturedAt:snapshot.captured_at,elapsedDays,participants,monitoring,observedDays,
    coverage:{gaps:gaps.map(gap=>gap.map(t=>new Date(t).toISOString())),overflow,
      expiredData:Boolean(snapshot.purged_at),reconciled,verifiedThroughEnd:coverage},
    eligibility:{samples,coverage},goals:ready?goals:null,
    proposedDecision:ready?(Object.values(goals).every(Boolean)?'PERSEVERE':'PIVOT_REVIEW'):null};
}
