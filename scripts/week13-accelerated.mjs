import { createHmac } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { leanEndpoint } from '../api/lean.mjs';
import { endpoint } from '../server/vercel-api.mjs';
import { acceptLean } from '../server/week13-lean.mjs';
import { LEAN_ID, leanVariant } from '../shared/week13.mjs';
import { syntheticUser } from './week11-fixtures.mjs';
import { startLocal } from './week11-local.mjs';
import { publishReport } from './week13-accelerated-report.mjs';

const source='docs/experiments/week13';
const read=async path=>JSON.parse(await readFile(source+'/'+path,'utf8'));
const [{roles},personas]=await Promise.all([read('accelerated/role-dialogues.json'),read('personas.json')]);
const out=process.argv[2]??'reports/week13-accelerated';
const stamp=()=>new Date().toISOString();
const cards=[
  ['percentage',80,25,'20',120,25,'30'],['round',18.995,2,'19',2.675,2,'2.68'],
  ['sqrt',81,0,'9',144,0,'12'],['percentage',20000,15,'3000',24000,15,'3600'],
  ['round',1.005,2,'1.01',10.075,2,'10.08'],['divide',8,2,'4',21,3,'7'],
  ['add',120,35,'155',95,26,'121'],['multiply',7,6,'42',12,4,'48'],
  ['add',8,2,'10',19,5,'24'],['add',8,2,'10',34,5,'39'],
];
const plan=roles.map((role,index)=>{
  const profile=personas[index];
  const days=role.response.days;
  if(profile.persona_id!==role.persona_id||new Set(days).size!==days.length||days.some(day=>day<1||day>14)||
    [0,7].some(offset=>days.filter(day=>day>offset&&day<=offset+7).length!==profile.weekly_tasks)||
    [...role.response.copy,...role.response.history,...Object.keys(role.response.exceptions).map(Number)]
      .some(day=>!days.includes(day)))throw Error('Role/visit plan is invalid for '+role.persona_id);
  return {...role,profile,card:cards[index]};
});
if(plan.length!==10)throw Error('Expected ten original personas');
const arms=['A','B'].map(arm=>Array.from({length:400},(_,i)=>syntheticUser(i+13000))
  .filter(id=>leanVariant(id)===arm).slice(0,5));
const identities=plan.map((_,i)=>arms[i%2][Math.floor(i/2)]);
const map=new Map(identities.map((id,i)=>[id,plan[i].persona_id]));
const activeDay=new Map(), rows=new Map(), visits=[];
const env={FF_ENV:'development',WEEK13_CONSENT_SECRET:'isolated-browser-simulation-secret-value'};
const store={
  consent:async(id,action)=>action==='open'||map.has(id),
  record:async(row)=>{
    const id=row.anonymous_user_id;
    if(!activeDay.has(id))return 'no_consent';
    const previous=rows.get(row.event_id);
    if(previous)return 'duplicate';
    // The real validator runs first. This adapter writes exclusively into an isolated evidence buffer.
    const {anonymous_user_id,environment,...event}=row;
    rows.set(row.event_id,{...event,persona_id:map.get(id),simulation_day:activeDay.get(id),
      data_source:'llm_simulation',executed_at:stamp()});
    return 'stored';
  },
};
const api=leanEndpoint(env,store);
const collector=endpoint('/api/events','POST',request=>request.headers.get('x-experiment-id')===LEAN_ID?
  acceptLean(request,env,store):{accepted:true});
const app=await startLocal(new Map([['/api/lean',api.fetch],['/api/events',collector.fetch]]));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
try{
  const contexts=[];
  for(const [index,role] of plan.entries()){
    const width=Number(role.profile.device.match(/\d+(?=px)/)[0]);
    const ctx=await browser.newContext({viewport:{width,height:800},permissions:['clipboard-read','clipboard-write']});
    const id=identities[index];
    const value=id+'.'+(Math.floor(Date.now()/1000)+3600);
    const sig=createHmac('sha256',env.WEEK13_CONSENT_SECRET).update(value).digest('base64url');
    await ctx.addCookies([{name:'oss_lean13',value:value+'.'+sig,url:app.url,httpOnly:true,sameSite:'Strict'}]);
    await ctx.addInitScript(id=>localStorage.setItem('oss-week11-user',id),syntheticUser(index+14000));
    await ctx.route('**/*',route=>new URL(route.request().url()).origin===app.url?route.continue():route.abort());
    contexts.push(ctx);
  }
  for(let day=1;day<=14;day++){
    for(const [i,role] of plan.entries()){
      const {persona_id,response,card}=role;
      if(!response.days.includes(day))continue;
      const id=identities[i];
      activeDay.set(id,day);
      const page=await contexts[i].newPage();
      const start=stamp();
      const events=()=>[...rows.values()].filter(row=>row.simulation_day===day&&row.persona_id===persona_id);
      const apiCalls=[];
      page.on('response',res=>{
        if(new URL(res.url()).pathname==='/api/calculate'){
          apiCalls.push({channel:'browser',status:res.status(),executed_at:stamp()});
        }
      });
      const assignment=page.waitForResponse(res=>new URL(res.url()).pathname==='/api/lean'&&res.ok());
      await page.goto(app.url);
      const {variant}=await (await assignment).json();
      if(variant!==leanVariant(id))throw Error('API cohort drift');
      await expect(page.locator('#lean-variant')).toHaveText(variant);
      await expect.poll(()=>events().some(row=>row.event_type==='experiment_exposure')).toBe(true);
      const [operation,one,two,expected,altOne,altTwo,altExpected]=card;
      const [a,b,result]=day%2?[one,two,expected]:[altOne,altTwo,altExpected];
      const submit=async(x,y)=>{
        await page.locator('input[name=operation][value='+operation+'] + span').click();
        await page.locator('#operand-a').fill(String(x));
        if(persona_id==='P09'){
          await page.keyboard.press('Tab');
          await expect(page.locator('#operand-b')).toBeFocused();
          await page.keyboard.type(String(y));
          await page.keyboard.press('Enter');
        }else{
          if(operation!=='sqrt')await page.locator('#operand-b').fill(String(y));
          await page.getByRole('button',{name:'계산하기',exact:true}).click();
        }
      };
      const exception=response.exceptions[day];
      if(persona_id==='P06'){
        const check=await page.request.post(app.url+'/api/calculate',{data:{operation:'divide',a:8,b:exception?0:2}});
        const payload=await check.json();
        apiCalls.push({channel:'direct',status:check.status(),code:payload.error?.code,executed_at:stamp()});
        if(exception ? (check.status()!==422||payload.error?.code!=='DIVIDE_BY_ZERO') : (check.status()!==200||payload.result!==4)){
          throw Error('API contract differs from scenario');
        }
      }
      if(exception==='retry'){
        await submit(operation==='sqrt'?-1:a,operation==='divide'?0:'');
        await expect(page.locator('#error')).toBeVisible();
        await expect.poll(()=>events().some(row=>row.event_type==='task_failed')).toBe(true);
      }
      let observed={outcome:'incomplete'};
      if(exception==='interrupt'){
        // End the tab after the application records start while the calculator response is pending.
        let release;
        const gate=new Promise(resolve=>{release=resolve;});
        await page.route('**/api/calculate',async route=>{await gate;await route.abort().catch(()=>{});});
        try{
          await submit(a,b);
          await expect.poll(()=>events().some(row=>row.event_type==='task_started')).toBe(true);
          await page.close();
        } finally {release();}
        if(events().some(row=>['task_completed','task_failed'].includes(row.event_type)))throw Error('An interrupted task unexpectedly settled');
      }else{
        await submit(a,b);
        await expect(page.locator('#result')).toHaveText(result);
        await expect.poll(()=>events().some(row=>row.event_type==='task_completed')).toBe(true);
        observed={outcome:'completed',result,copy:'not_requested',history:null};
        const copy=page.getByRole('button',{name:'결과 복사',exact:true});
        if(response.copy.includes(day)){
          if(variant==='B'){
            if(persona_id==='P09')await copy.press('Enter');
            else await copy.click();
            await expect(page.locator('#lean-status')).toHaveText('결과를 복사했어요.');
            if(await page.evaluate(()=>navigator.clipboard.readText())!==result)throw Error('Clipboard differs');
            await expect.poll(()=>events().some(row=>row.event_type==='result_copied')).toBe(true);
            observed.copy='verified';
          }else{
            await expect(copy).toBeHidden();
            observed.copy='unavailable';
          }
        }
        if(response.history.includes(day)){
          await page.locator('#history-filter').selectOption(operation);
          await page.getByRole('button',{name:'기록 통계 확인'}).click();
          await expect(page.locator('#history-stats')).toContainText('평균');
          await expect.poll(()=>events().some(row=>row.event_type==='history_stats_viewed')).toBe(true);
          observed.history=await page.locator('#history-stats').innerText();
        }
        if(day===response.days.filter(d=>d<=7).at(-1)||day===response.days.at(-1)){
          await page.locator('#lean-score').selectOption(String(response.rating));
          await page.getByRole('button',{name:'평가 보내기'}).click();
          await expect(page.locator('#lean-status')).toHaveText('평가를 보냈어요.');
        }
        await page.close();
      }
      if(events().some(row=>row.variant!==variant))throw Error('Stored cohort drift');
      visits.push({persona_id,simulation_day:day,variant,executed_at:start,finished_at:stamp(),exception:exception??null,
        ...observed,api_calls:apiCalls});
      activeDay.delete(id);
    }
  }
  const data={experiment_id:LEAN_ID,environment:'isolated_loopback',data_source:'llm_simulation',
    captured_at:stamp(),visits,events:[...rows.values()]};
  await mkdir(out,{recursive:true});
  await writeFile(out+'/observations.json',JSON.stringify(data,null,2)+'\n');
  await publishReport(data,roles,out);
}finally{
  await browser.close();
  app.close();
}
