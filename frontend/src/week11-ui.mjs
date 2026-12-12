import { filterHistory, historyStats } from './week12-history.mjs';
import { FLAGS, anonymousId, experimentVariant, inRollout } from './week11.mjs';

const read = (key) => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const write = (key, value) => {
  try { localStorage.setItem(key, value); } catch { /* Storage may be unavailable. */ }
};

const savedId = read('oss-week11-user');
const id = anonymousId(savedId) ? savedId : crypto.randomUUID();
write('oss-week11-user', id);

export const flagHeaders = { 'X-Anonymous-Id': id };
export const experiment = { flags: {}, variant: 'A', enrolled: false, experiment_id: 'calculator-ui-v1' };
const demo = document.querySelector('#rollout-demo');
const mode = document.querySelector('#calculation-mode');
const historyPanel = document.querySelector('#history');
const historyList = historyPanel.querySelector('ol');
const historyFilter = document.querySelector('#history-filter');
const historyStatistics = document.querySelector('#history-stats');
historyFilter.addEventListener('change', renderHistory);
const advancedButtons = document.querySelectorAll('[data-advanced]');
const labels = ['계산 기록', '확장 연산', '새 계산기 UI'];
let sessionExposure;

export function effectiveFlags() {
  if (demo.value !== '') return {
    FF_CALC_HISTORY: true,
    FF_ADVANCED_OPERATIONS: inRollout('FF_ADVANCED_OPERATIONS', id, Number(demo.value)),
    FF_NEW_CALCULATOR_UI: true,
  };
  return experiment.flags;
}

export function track(event_type, status, feature_flag) {
  if (demo.value !== '' || !experiment.environment) return;
  const exposure = event_type === 'experiment_exposure';
  const key = 'oss-week11-exposure:' + experiment.experiment_id + ':' + experiment.variant + ':' + id;
  if (exposure && (!experiment.enrolled || sessionExposure === key || read(key))) return;
  const event_id = crypto.randomUUID();
  if (exposure) {
    sessionExposure = key;
    write(key, event_id);
  }
  fetch('/api/events', {
    method: 'POST',
    headers: { ...flagHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ event_id, event_type, status, feature_flag }),
    keepalive: true,
  }).then((response) => {
    if (!response.ok) throw new Error('Event rejected.');
  }).catch(() => {
    if (exposure) {
      sessionExposure = undefined;
      if (read(key) === event_id) write(key, '');
    }
  });
}

function history() {
  try {
    const entries = JSON.parse(read('oss-week11-history') ?? '[]');
    return Array.isArray(entries) ? entries.filter((entry) =>
      typeof entry?.operation === 'string' && Number.isFinite(entry.result)).slice(0, 8) : [];
  } catch { return []; }
}
let demoHistory = [];
let liveHistory = history();

function renderHistory() {
  const entries = filterHistory(demo.value === '' ? liveHistory : demoHistory, historyFilter.value);
  historyList.replaceChildren(...entries.map(({ operation, result }) => {
    const item = document.createElement('li');
    item.textContent = operation + ' → ' + result;
    return item;
  }));
  historyPanel.querySelector('p').hidden = entries.length > 0;
  const { count, average, min, max } = historyStats(entries);
  const format = (n) => n.toLocaleString('ko-KR', { maximumFractionDigits: 10 });
  historyStatistics.textContent = count
    ? count + '건 · 평균 ' + format(average) + ' · 최소 ' + format(min) + ' · 최대 ' + format(max)
    : '0건';
}

export function record(operation, result) {
  if (!effectiveFlags().FF_CALC_HISTORY) return;
  if (demo.value === '') {
    liveHistory = [{ operation, result }, ...liveHistory].slice(0, 8);
    write('oss-week11-history', JSON.stringify(liveHistory));
    track('feature_used', 'used', 'FF_CALC_HISTORY');
  } else {
    demoHistory = [{ operation, result }, ...demoHistory].slice(0, 8);
  }
  renderHistory();
}

document.querySelector('#clear-history').addEventListener('click', () => {
  if (demo.value === '') {
    liveHistory = [];
    write('oss-week11-history', '[]');
  } else demoHistory = [];
  renderHistory();
});

function render() {
  const flags = effectiveFlags();
  const variant = demo.value === '' ? experiment.variant : experimentVariant(id);
  document.querySelector('main').dataset.variant = variant;
  document.querySelector('#variant').textContent = variant;
  document.querySelector('#flag-status').textContent = FLAGS
    .map((key, index) => labels[index] + ' ' + (flags[key] ? 'ON' : 'OFF')).join(' · ');
  for (const control of advancedButtons) {
    const input = control.querySelector('input');
    if (!flags.FF_ADVANCED_OPERATIONS && input.checked) document.querySelector('[value="add"]').checked = true;
    control.hidden = !flags.FF_ADVANCED_OPERATIONS;
    input.disabled = !flags.FF_ADVANCED_OPERATIONS;
  }
  historyPanel.hidden = !flags.FF_CALC_HISTORY;
  renderHistory();
}

let priorMode;
demo.addEventListener('change', () => {
  if (demo.value !== '') {
    priorMode ??= mode.value;
    mode.value = 'browser';
    mode.querySelector('[value="api"]').disabled = true;
  } else if (priorMode) {
    mode.querySelector('[value="api"]').disabled = false;
    mode.value = priorMode;
    priorMode = undefined;
  }
  mode.dispatchEvent(new Event('change'));
  render();
});

render();
fetch('/api/flags', { headers: flagHeaders, signal: AbortSignal.timeout(5000) })
  .then((response) => {
    if (!response.ok) throw new Error('Flag evaluation unavailable.');
    return response.json();
  })
  .then((data) => {
    Object.assign(experiment, data);
    render();
    track('experiment_exposure', 'exposed', 'FF_NEW_CALCULATOR_UI');
  }).catch(() => { /* Continue with the baseline calculator. */ });
