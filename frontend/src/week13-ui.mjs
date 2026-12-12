import { LEAN_ID, copyResult } from './week13.mjs';
import { flagHeaders } from './week11-ui.mjs';

const panel = document.querySelector('#lean-experiment');
const copy = document.querySelector('#lean-copy');
const rating = document.querySelector('#lean-rating');
const message = document.querySelector('#lean-status');
const demo = document.querySelector('#rollout-demo');
let assignment;
let completed;

function send(event_type,status,fields={}) {
  if (!assignment?.enrolled || demo.value !== '') return Promise.resolve(false);
  return fetch('/api/events',{
    method:'POST',
    headers:{...flagHeaders,'Content-Type':'application/json','X-Experiment-Id':LEAN_ID},
    body:JSON.stringify({event_id:crypto.randomUUID(),event_type,status,...fields}),
    keepalive:true,
  }).then(response=>response.ok).catch(()=>false);
}

export function resetLean() {
  completed = undefined;
  copy.hidden = true;
  rating.hidden = true;
  message.textContent = '';
}
demo.addEventListener('change',resetLean);

export function startLean() {
  resetLean();
  if (!assignment?.enrolled || demo.value !== '') return () => {};
  const task_id = crypto.randomUUID();
  const started = performance.now();
  void send('task_started','started',{task_id});
  return (value) => {
    const duration_ms = Math.min(60000,Math.round(performance.now()-started));
    if (value === undefined) {
      void send('task_failed','error',{task_id,duration_ms});
    } else {
      completed = {task_id,value};
      void send('task_completed','success',{task_id,duration_ms});
      copy.hidden = assignment.variant !== 'B';
      rating.hidden = false;
      rating.querySelector('button').disabled = false;
    }
  };
}

copy.addEventListener('click',async () => {
  const task = completed;
  if (!task) return;
  try {
    await copyResult(task.value,text=>navigator.clipboard.writeText(text));
    if (completed === task) message.textContent = '결과를 복사했어요.';
    void send('feature_used','used',{task_id:task.task_id});
  } catch {
    if (completed === task) message.textContent = '복사할 수 없어요. 결과 숫자를 직접 선택해 주세요.';
  }
});
rating.addEventListener('submit',async event=>{
  event.preventDefault();
  const task = completed;
  if (!task) return;
  const score=Number(new FormData(rating).get('rating'));
  const button=rating.querySelector('button');
  button.disabled=true;
  const ok=await send('feedback_submitted','rated',{task_id:task.task_id,rating:score});
  if(completed===task){
    message.textContent=ok?'평가를 보냈어요.':'평가를 보내지 못했어요.';
    button.disabled=ok;
  }
});

fetch('/api/lean',{headers:flagHeaders,signal:AbortSignal.timeout(5000)})
  .then(response=>response.ok?response.json():null).then(result=>{
    if(!result?.enrolled)return;
    assignment=result;
    panel.hidden=false;
    panel.querySelector('#lean-variant').textContent=result.variant;
    const key='oss-week13-exposed:'+LEAN_ID;
    try {
      if(localStorage.getItem(key))return;
      localStorage.setItem(key,'1');
      void send('experiment_exposure','exposed').then(ok=>{if(!ok)localStorage.removeItem(key);});
    } catch { void send('experiment_exposure','exposed'); }
  }).catch(()=>{});
