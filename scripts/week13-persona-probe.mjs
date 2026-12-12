import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
const url = process.argv[2] ?? 'https://oss-github-flow-practice.vercel.app';
const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
const target = '00000000-0000-4000-8000-000000000018';
const cases = [
  ['P01',390,'percentage',80,25,'20'],['P02',1280,'round',18.995,2,'19'],
  ['P03',900,'sqrt',81,'','9'],['P04',390,'percentage',20000,15,'3000'],
  ['P05',1280,'round',1.005,2,'1.01'],['P06',1280,'api',8,0,'422 DIVIDE_BY_ZERO'],
  ['P07',768,'add',120,35,'155'],['P08',320,'multiply',7,6,'42'],
  ['P09',1024,'keyboard',8,2,'10'],['P10',1280,'history',8,2,'1건 · 평균 10 · 최소 10 · 최대 10'],
];
const rows=[];
try {
  for(const [persona_id,width,op,a,b,expected] of cases){
    const page=await browser.newPage({viewport:{width,height:800}});
    await page.addInitScript(id=>localStorage.setItem('oss-week11-user',id),target);
    await page.goto(url);
    await page.getByText(/확장 연산 ON/).waitFor({timeout:12000});
    const start=performance.now();
    let steps=0, result='', error=null;
    const go=async (action)=>{steps++;return await action()};
    try{
      if(op==='api'){
        const response=await go(()=>page.request.post(url+'/api/calculate',{data:{operation:'divide',a,b}}));
        result=response.status()+' '+(await response.json()).error.code;
      }else{
        const aBox=page.getByRole('spinbutton',{name:'첫 번째 숫자'});
        const bBox=page.getByRole('spinbutton',{name:'두 번째 숫자'});
        await go(()=>aBox.fill(String(a)));
        if(op==='keyboard'){
          await go(()=>aBox.press('Tab'));
          assert.equal(await page.evaluate(()=>document.activeElement.id),'operand-b');
          await go(()=>bBox.press(String(b)));
          await go(()=>bBox.press('Enter'));
        }else{
          if(b!=='')await go(()=>bBox.fill(String(b)));
          if(!['add','history'].includes(op))await go(()=>page.locator('input[value='+op+'] + span').click());
          await go(()=>page.getByRole('button',{name:'계산하기'}).click());
        }
        await page.waitForFunction(()=>document.querySelector('output').value!=='—');
        result=await page.locator('output').textContent();
        if(op==='history'){
          await go(()=>page.getByLabel('연산 종류 검색').selectOption('add'));
          result=await page.locator('#history-stats').textContent();
        }
      }
    }catch(failure){error=String(failure.message).split('\n')[0]}
    rows.push({persona_id,scenario_id:'S'+persona_id.slice(1),expected,observed:result,
      completed:result===expected&&!error,error,steps,duration_ms:Math.round(performance.now()-start),viewport:width,
      result_copy_control:await page.getByRole('button',{name:'결과 복사'}).count()>0,
      horizontal_overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
      method:op==='api'?'browser-context HTTP':'chromium UI'});
    await page.close();
  }
  await writeFile('docs/experiments/week13/baseline-observations.json',JSON.stringify({url,observed_at:new Date().toISOString(),method:'controlled automation with test inputs',rows},null,2)+'\n');
  console.log(JSON.stringify(rows));
}finally{await browser.close()}
