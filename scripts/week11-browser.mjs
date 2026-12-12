import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { experimentVariant } from '../shared/week11.mjs';
import { syntheticUser } from './week11-fixtures.mjs';
import { startLocal } from './week11-local.mjs';

const require = createRequire(resolve(process.env.PLAYWRIGHT_ROOT, 'package.json'));
const { chromium } = require('playwright-core');
const app = process.argv[2] ? null : await startLocal();
const url = process.argv[2] ?? app.url;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
  for (const variant of ['A', 'B']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
    const id = Array.from({length: 30}, (_, i) => syntheticUser(i)).find(user => experimentVariant(user) === variant);
    await page.addInitScript((user) => localStorage.setItem('oss-week11-user', user), id);
    const accepted = [];
    const acceptedWeek11 = (response) => new URL(response.url()).pathname === '/api/events' &&
      response.status() === 200 && !response.request().headers()['x-experiment-id'];
    page.on('response', (response) => {
      if (!acceptedWeek11(response)) return;
      accepted.push(response.request().postDataJSON()?.event_type);
    });
    const exposureResponse = page.waitForResponse((response) => acceptedWeek11(response) && response.request().postDataJSON()?.event_type === 'experiment_exposure');
    await page.goto(url);
    await page.waitForFunction((value) => document.querySelector('#variant')?.textContent === value &&
      document.querySelector('#flag-status')?.textContent.includes('새 계산기 UI ON'), variant);
    await exposureResponse;
    await page.reload();
    await page.waitForFunction((value) => document.querySelector('#variant')?.textContent === value &&
      document.querySelector('#flag-status')?.textContent.includes('새 계산기 UI ON'), variant);
    await page.locator('#operand-a').fill('8');
    await page.locator('#operand-b').fill('2');
    const completion = (type) => page.waitForResponse((response) => acceptedWeek11(response) && response.request().postDataJSON()?.event_type === type);
    const calculationEvents = Promise.all([completion('calculation_started'), completion('calculation_success')]);
    await page.getByRole('button', { name: '계산하기' }).click();
    await page.waitForFunction(() => document.querySelector('output').value === '10');
    await calculationEvents;
    if (process.env.WEEK11_SCREENSHOT_DIR) {
      await page.screenshot({ path: join(process.env.WEEK11_SCREENSHOT_DIR, 'variant-' + variant + '.png'), fullPage: true });
    }
    await page.locator('#rollout-demo').selectOption('100');
    await page.locator('input[value=square] + span').click();
    await page.getByRole('button', { name: '계산하기' }).click();
    await page.waitForFunction(() => document.querySelector('output').value === '64');
    assert.match(await page.locator('#mode').textContent(), /브라우저/);
    assert.ok(await page.locator('#history li').count());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(accepted.filter(type => type === 'experiment_exposure').length, 1);
    assert.ok(accepted.includes('calculation_started'));
    assert.ok(accepted.includes('calculation_success'));
    console.log(JSON.stringify({ variant, reloaded: true, api: 10, demoSquare: 64, url, accepted }));
    await page.close();
  }
} finally {
  if (browser) await browser.close();
  if (app) app.close();
}
