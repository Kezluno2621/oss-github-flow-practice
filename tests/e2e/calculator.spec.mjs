import { expect, test } from '@playwright/test';
import { startLocal } from '../../scripts/week11-local.mjs';
import { syntheticUser } from '../../scripts/week11-fixtures.mjs';
import { inRollout } from '../../shared/week11.mjs';

const eligible = Array.from({length:500}, (_, n) => syntheticUser(n))
  .find(id => inRollout('FF_ADVANCED_OPERATIONS', id, 10));
let app;

test.beforeAll(async () => {
  if (!process.env.WEEK12_BASE_URL) app = await startLocal();
});
test.afterAll(() => app?.close());
test.beforeEach(async ({ page }) => {
  await page.addInitScript(id => localStorage.setItem('oss-week11-user', id), eligible);
  await page.goto(process.env.WEEK12_BASE_URL ?? app.url);
  await expect(page.getByRole('heading', {name:'계산기',exact:true})).toBeVisible();
  await expect(page.getByText(/확장 연산 ON/)).toBeVisible();
});

async function calculate(page, a, b, operator) {
  await page.getByRole('spinbutton', {name:'첫 번째 숫자'}).fill(String(a));
  await page.getByRole('spinbutton', {name:'두 번째 숫자'}).fill(String(b));
  await page.getByText(operator, {exact:true}).click();
  await page.getByRole('button', {name:'계산하기'}).click();
}

test('adds with the server and preserves the divide-by-zero warning', async ({ page }) => {
  await calculate(page, 8, 2, '+덧셈');
  await expect(page.getByRole('status')).toHaveText('10');
  await calculate(page, 8, 0, '÷나눗셈');
  await expect(page.getByRole('alert')).toHaveText('0으로 나눌 수 없어요.');
});

test('calculates percent, square root and rounded values', async ({ page }) => {
  await calculate(page, 80, 25, '%백분율');
  await expect(page.getByRole('status')).toHaveText('20');
  await calculate(page, 81, '', '√제곱근');
  await expect(page.getByRole('status')).toHaveText('9');
  await calculate(page, 1.005, 2, '≈반올림');
  await expect(page.getByRole('status')).toHaveText('1.01');
});

test('filters saved operations and summarizes matching results', async ({ page }) => {
  await calculate(page, 8, 2, '+덧셈');
  await expect(page.getByRole('status')).toHaveText('10');
  await calculate(page, 80, 25, '%백분율');
  await expect(page.getByRole('status')).toHaveText('20');
  await page.getByLabel('연산 종류 검색').selectOption('percentage');
  const history = page.getByRole('region', {name:'계산 기록'});
  await expect(history.getByRole('listitem')).toHaveCount(1);
  await expect(history.getByRole('listitem')).toHaveText('percentage → 20');
  await expect(history.getByText(/1건.*평균 20.*최소 20.*최대 20/)).toBeVisible();
  await page.getByLabel('연산 종류 검색').selectOption('all');
  await expect(history.getByRole('listitem')).toHaveCount(2);
  await expect(history.getByText(/2건.*평균 15.*최소 10.*최대 20/)).toBeVisible();
});

test('@capture controlled screenshot probe', async ({ page }) => {
  await calculate(page, 8, 2, '+덧셈');
  await expect(page.getByRole('status')).toHaveText('10');
  await expect(page.getByRole('status')).toHaveText('intentionally-false-result', {timeout:500});
});
