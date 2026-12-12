import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { startLocal } from '../../scripts/week11-local.mjs';
import { syntheticUser } from '../../scripts/week11-fixtures.mjs';
import { leanVariant, LEAN_ID } from '../../shared/week13.mjs';

let app;
test.beforeAll(async()=>{if(!process.env.WEEK13_BASE_URL)app=await startLocal();});
test.afterAll(()=>app?.close());

for(const variant of ['A','B']){
  test('stable arm '+variant+' with the assigned copy behavior',async({page,context})=>{
    const url=process.env.WEEK13_BASE_URL??app.url;
    const user=Array.from({length:100},(_,i)=>syntheticUser(i+1000)).find(id=>leanVariant(id)===variant);
    await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(url).origin});
    await page.addInitScript(id=>localStorage.setItem('oss-week11-user',id),user);
    const rows=[];
    page.on('response',response=>{
      const request=response.request();
      if(new URL(response.url()).pathname==='/api/events'&&response.status()===200&&request.headers()['x-experiment-id']===LEAN_ID){
        rows.push({payload:request.postDataJSON(),timestamp:new Date().toISOString(),requestId:response.headers()['x-request-id']});
      }
    });
    await page.goto(url);
    await expect(page.locator('#lean-variant')).toHaveText(variant);
    await expect.poll(()=>rows.filter(row=>row.payload.event_type==='experiment_exposure').length).toBe(1);
    await page.reload();
    await expect(page.locator('#lean-variant')).toHaveText(variant);
    await page.getByRole('spinbutton',{name:'첫 번째 숫자'}).fill('8');
    await page.getByRole('spinbutton',{name:'두 번째 숫자'}).fill('2');
    await page.getByRole('button',{name:'계산하기'}).click();
    await expect(page.getByRole('status')).toHaveText('10');
    await expect.poll(()=>rows.some(row=>row.payload.event_type==='task_completed')).toBe(true);
    const copy=page.getByRole('button',{name:'결과 복사'});
    if(variant==='B'){
      await copy.focus();
      await copy.press('Enter');
      await expect(page.getByText('결과를 복사했어요.')).toBeVisible();
      expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe('10');
      await expect.poll(()=>rows.some(row=>row.payload.event_type==='feature_used')).toBe(true);
    }else await expect(copy).toBeHidden();
    await page.getByLabel('계산 흐름 만족도').selectOption('4');
    await page.getByRole('button',{name:'평가 보내기'}).click();
    await expect(page.getByText('평가를 보냈어요.')).toBeVisible();
    expect(rows.filter(row=>row.payload.event_type==='experiment_exposure')).toHaveLength(1);
    const failure = page.waitForResponse(response => new URL(response.url()).pathname === '/api/events' &&
      response.status() === 200 && response.request().headers()['x-experiment-id'] === LEAN_ID &&
      response.request().postDataJSON()?.event_type === 'task_failed');
    await page.getByRole('spinbutton',{name:'두 번째 숫자'}).fill('0');
    await page.getByText('÷나눗셈',{exact:true}).click();
    await page.getByRole('button',{name:'계산하기'}).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await failure;
    if (process.env.WEEK13_BASE_URL && process.env.WEEK13_PROBE_DIR) {
      const response=await page.request.get(url+'/api/lean',{headers:{'X-Anonymous-Id':user}});
      expect(response.ok()).toBe(true);
      const context=await response.json();
      expect(context.variant).toBe(variant);
      const events=rows.map(row=>({...row.payload,timestamp:row.timestamp,request_id:row.requestId,
        anonymous_user_id:user,variant,ui_variant:context.ui_variant,experiment_id:LEAN_ID,
        scenario_id:'calculator',data_source:'actual'}));
      await writeFile(join(process.env.WEEK13_PROBE_DIR,variant+'.json'),JSON.stringify(events,null,2)+'\n');
    }
  });
}
