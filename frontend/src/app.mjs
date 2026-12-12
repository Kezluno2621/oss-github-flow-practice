import calculator from './calculator.mjs';
import { apiBase } from './config.mjs';

const form = document.querySelector('#calculator');
const output = document.querySelector('#result');
const error = document.querySelector('#error');
const submit = form.querySelector('button');
const aInput = form.elements.a;
const bInput = form.elements.b;

document.querySelector('#mode').textContent = apiBase ? '서버 API에서 계산' : '브라우저에서 계산';

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.hidden = true;
  const operation = new FormData(form).get('operation');
  const a = aInput.valueAsNumber;
  const b = bInput.valueAsNumber;
  const badInput = !Number.isFinite(a) ? aInput : !Number.isFinite(b) ? bInput : null;
  if (badInput || (operation === 'divide' && b === 0)) {
    output.value = '—';
    error.textContent = badInput ? '두 칸에 숫자를 입력해 주세요.' : '0으로 나눌 수 없어요.';
    error.hidden = false;
    (badInput ?? bInput).focus();
    return;
  }

  submit.disabled = true;
  try {
    let result;
    if (apiBase) {
      const response = await fetch(apiBase + '/api/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operation, a, b }),
        signal: AbortSignal.timeout(8000),
      });
      const payload = await response.json();
      if (!response.ok && payload.error?.code !== 'RESULT_OUT_OF_RANGE') {
        throw new Error('API request failed');
      }
      result = payload.result;
    } else {
      result = calculator[operation](a, b);
    }
    if (!Number.isFinite(result)) {
      output.value = '—';
      error.textContent = '결과가 계산할 수 있는 범위를 벗어났어요.';
      error.hidden = false;
    } else {
      output.value = String(result);
    }
  } catch {
    output.value = '—';
    error.textContent = '계산 요청을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.';
    error.hidden = false;
  } finally {
    submit.disabled = false;
  }
});
