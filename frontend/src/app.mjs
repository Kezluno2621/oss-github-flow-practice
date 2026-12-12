import calculator from './calculator.mjs';
import { apiBase } from './config.mjs';
import { OPERATIONS } from './week11.mjs';
import { flagHeaders, record, track } from './week11-ui.mjs';

const form = document.querySelector('#calculator');
const output = document.querySelector('#result');
const error = document.querySelector('#error');
const submit = form.querySelector('button');
const aInput = form.elements.a;
const bInput = form.elements.b;

const modeSelect = document.querySelector('#calculation-mode');
const apiOption = modeSelect.querySelector('[value="api"]');
const mode = document.querySelector('#mode');
if (apiBase) apiOption.textContent = '외부 서버 API';

function showMode() {
  mode.textContent = modeSelect.value === 'browser'
    ? '브라우저에서 계산'
    : apiBase ? '외부 서버 API에서 계산' : 'Vercel 서버리스 API에서 계산';
}

modeSelect.addEventListener('change', () => {
  error.hidden = true;
  output.value = '—';
  showMode();
});
showMode();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.hidden = true;
  const operation = new FormData(form).get('operation');
  const advanced = OPERATIONS.has(operation);
  const feature = advanced ? 'FF_ADVANCED_OPERATIONS' : undefined;
  track('calculation_started', 'started', feature);
  const fail = () => track('calculation_error', 'error', feature);
  const a = aInput.valueAsNumber;
  const b = operation === 'square' ? 0 : bInput.valueAsNumber;
  const badInput = !Number.isFinite(a) ? aInput : !Number.isFinite(b) ? bInput : null;
  if (badInput || (['divide', 'remainder'].includes(operation) && b === 0)) {
    output.value = '—';
    error.textContent = badInput ? '두 칸에 숫자를 입력해 주세요.' : '0으로 나눌 수 없어요.';
    error.hidden = false;
    (badInput ?? bInput).focus();
    fail();
    return;
  }

  const demo = document.querySelector('#rollout-demo');
  demo.disabled = true;
  submit.disabled = true;
  modeSelect.disabled = true;
  try {
    let result;
    if (modeSelect.value === 'api') {
      const response = await fetch(apiBase + '/api/calculate', {
        method: 'POST',
        headers: { ...(!apiBase ? flagHeaders : {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({ operation, a, b }),
        signal: AbortSignal.timeout(8000),
      });
      const payload = await response.json();
      if (!response.ok && payload.error?.code !== 'RESULT_OUT_OF_RANGE') {
        throw new Error('API request failed');
      }
      result = payload.result;
    } else {
      result = (OPERATIONS.get(operation) ?? calculator[operation])(a, b);
    }
    if (!Number.isFinite(result)) {
      output.value = '—';
      error.textContent = '결과가 계산할 수 있는 범위를 벗어났어요.';
      fail();
      error.hidden = false;
    } else {
      output.value = String(result);
      record(operation, result);
      track('calculation_success', 'success', feature);
      if (advanced) track('feature_used', 'used', feature);
    }
  } catch {
    output.value = '—';
    error.textContent = 'API 계산을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.';
    fail();
    error.hidden = false;
  } finally {
    demo.disabled = false;
    submit.disabled = false;
    modeSelect.disabled = false;
  }
});
