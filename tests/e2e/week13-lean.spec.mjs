import AxeBuilder from '@axe-core/playwright';
import { expect,test } from '@playwright/test';
import { startLocal } from '../../scripts/week11-local.mjs';
import { LEAN_ID } from '../../shared/week13.mjs';

let app;
test.beforeAll(async()=>{if(!process.env.WEEK13_BASE_URL)app=await startLocal();});
test.afterAll(()=>app?.close());

for(const variant of ['A','B']){
  test('consent, calculation and accessible result in arm '+variant,async({page,context})=>{
    const url=process.env.WEEK13_BASE_URL??app.url;
    await page.setViewportSize({width:390,height:780});
    await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(url).origin});
    let participating=false;
    const events=[];
    // Isolated browser fixture. Production measurement uses a separate authenticated control probe.
    await page.route('**/api/lean',async route=>{
      const body=route.request().postDataJSON();
      if(body)participating=body.action==='grant';
      await route.fulfill({json:{enrolled:true,available:true,open:true,variant,
        participating,canDelete:participating}});
    });
    await page.route('**/api/events',async route=>{
      if(route.request().headers()['x-experiment-id']!==LEAN_ID)return route.continue();
      events.push(route.request().postDataJSON());
      await route.fulfill({json:{accepted:true}});
    });
    await page.goto(url);
    await page.getByRole('button',{name:'참여하지 않기'}).click();
    const calculate=async()=>{
      await page.getByRole('spinbutton',{name:'첫 번째 숫자'}).fill('8');
      await page.getByRole('spinbutton',{name:'두 번째 숫자'}).fill('2');
      await page.getByRole('button',{name:'계산하기'}).click();
      await expect(page.locator('output')).toHaveText('10');
    };
    await calculate();
    expect(events).toHaveLength(0);
    await page.getByRole('button',{name:'실험 참여에 동의'}).click();
    await expect(page.locator('#lean-variant')).toHaveText(variant);
    await page.reload();
    await expect(page.locator('#lean-variant')).toHaveText(variant);
    await calculate();
    await expect.poll(()=>events.some(e=>e.event_type==='task_completed')).toBe(true);
    const copy=page.getByRole('button',{name:'결과 복사'});
    if(variant==='B'){
      await page.getByRole('button',{name:'내 실험 데이터 삭제'}).focus();
      await page.keyboard.press('Tab');
      await expect(copy).toBeFocused();
      await copy.press('Enter');
      await expect(page.locator('#lean-status')).toHaveText('결과를 복사했어요.');
      expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe('10');
      await copy.press('Space');
      await expect.poll(()=>events.filter(e=>e.event_type==='result_copied').length).toBe(2);
      await page.evaluate(()=>Object.defineProperty(navigator.clipboard,'writeText',{value:async()=>{throw new Error('Denied');}}));
      await copy.press('Space');
      await expect(page.locator('#lean-status')).toHaveText(/복사할 수 없어요/);
      await expect(page.locator('#lean-status')).toHaveAttribute('aria-live','polite');
      const tree=await page.locator('#lean-experiment').ariaSnapshot();
      expect(tree).toContain('button "결과 복사"');
      expect(tree).toContain('복사할 수 없어요');
      await page.getByRole('combobox',{name:'연산 종류 검색'}).selectOption('add');
      await page.getByRole('button',{name:'기록 통계 확인'}).click();
      await expect.poll(()=>events.some(e=>e.event_type==='history_stats_viewed')).toBe(true);
      expect(events.some(e=>e.event_type==='history_filtered')).toBe(true);
      await page.setViewportSize({width:320,height:640});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      await page.evaluate(()=>{document.documentElement.style.zoom='200%';});
      await expect(copy).toBeVisible();
      await page.evaluate(()=>{document.documentElement.style.zoom='';});
      const results=await new AxeBuilder({page}).include('#lean-experiment').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
      expect(results.violations).toEqual([]);
    }else await expect(copy).toBeHidden();
    await page.getByRole('button',{name:'참여 동의 철회'}).click();
    await expect(page.locator('#lean-variant')).toHaveText('미참여');
    const count=events.length;
    await calculate();
    expect(events).toHaveLength(count);
  });
}
