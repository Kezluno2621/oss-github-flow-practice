import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { aggregate } from './week13-metrics.mjs';
import { SEED, simulate } from './week13-simulate.mjs';

export function report(personas, actualRows) {
  const synthetic=simulate(personas);
  const total=aggregate(synthetic,'synthetic');
  const daily=Array.from({length:14},(_,i)=>({day:i+1,variants:aggregate(synthetic.filter(row=>row.simulation_day===i+1),'synthetic').variants}));
  const weekly=[aggregate(synthetic.filter(row=>row.simulation_day<=7),'synthetic'),
    aggregate(synthetic.filter(row=>row.simulation_day>7),'synthetic')];
  const actual=aggregate(actualRows,'actual');
  const actualDays=new Set(actualRows.map(row=>row.timestamp.slice(0,10))).size;
  const byPriorUi=Object.fromEntries(['A','B'].map(ui=>[ui,{
    actual:aggregate(actualRows.filter(row=>row.ui_variant===ui),'actual'),
    synthetic:aggregate(synthetic.filter(row=>row.ui_variant===ui),'synthetic'),
  }]));
  return {synthetic,summary:{seed:SEED,synthetic:total,weekly,daily,actual,actualDays,byPriorUi,actualCoverage:'controlled snapshots only'}};
}

function tabulate(label,data){
  const percent=value=>value===null?'—':(100*value).toFixed(1)+'%';
  return Object.entries(data.variants).map(([variant,v])=>'| '+[
    label,variant,v.exposed,v.started,v.completed,v.failed,v.incomplete,v.ambiguous,v.orphaned,percent(v.completionRate),
    percent(v.errorRate),v.medianCompletedMs??'—',percent(v.copyRate),v.meanSatisfaction?.toFixed(2)??'—',v.ratingCount,
  ].join(' | ')+' |').join('\n');
}

export function markdown(summary){
  return [
    '# Week 13 experiment report',
    '',
    'Actual rows are controlled Production probes. Observed dates: '+summary.actualDays+'. They do not represent a complete operating period.',
    'Synthetic rows are simulated days, seed '+summary.seed+'.',
    '',
    '| Source / period | Arm | Exposed | Starts | Complete | Error | Incomplete | Ambiguous | Orphaned | Completion | Error rate | Median ms | Copy rate | Rating | Rating n |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    tabulate('Actual controlled',summary.actual),
    tabulate('Synthetic total',summary.synthetic),
    ...summary.weekly.map((week,index)=>tabulate('Synthetic week '+(index+1),week)),
    ...Object.entries(summary.byPriorUi).flatMap(([ui,group])=>[
      tabulate('Actual / Week 11 '+ui,group.actual),
      tabulate('Synthetic / Week 11 '+ui,group.synthetic),
    ]),
    '',
    'Daily synthetic metrics are available in daily-metrics.csv. No personal information or calculator inputs are included.',
  ].join('\n')+'\n';
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const source='docs/experiments/week13';
  const out=process.argv[2]??source;
  const people=JSON.parse(await readFile(join(source,'personas.json'),'utf8'));
  const probe=await readFile(join(source,'actual-probe.json'),'utf8').catch(error=>{
    if(error.code==='ENOENT')return '{"events":[]}';
    throw error;
  });
  const {synthetic,summary}=report(people,JSON.parse(probe).events);
  await mkdir(out,{recursive:true});
  await writeFile(join(out,'synthetic-events.jsonl'),synthetic.map(row=>JSON.stringify(row)).join('\n')+'\n');
  await writeFile(join(out,'metrics-summary.json'),JSON.stringify(summary,null,2)+'\n');
  const columns=Object.keys(summary.daily[0].variants.A);
  const daily=['day,variant,'+columns.join(','),...summary.daily.flatMap(({day,variants})=>
    Object.entries(variants).map(([variant,counts])=>[day,variant,...columns.map(key=>counts[key])].join(',')))];
  await writeFile(join(out,'daily-metrics.csv'),daily.join('\n')+'\n');
  await writeFile(join(out,'report.md'),markdown(summary));
  console.log(markdown(summary));
}
