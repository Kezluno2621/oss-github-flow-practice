import { LEAN_ID, copyResult } from './week13.mjs';
import { flagHeaders } from './week11-ui.mjs';

const panel = document.querySelector('#lean-experiment');
const copy = document.querySelector('#lean-copy');
const rating = document.querySelector('#lean-rating');
const message = document.querySelector('#lean-status');
const demo = document.querySelector('#rollout-demo');
let assignment;
let completed;
let acceptingEvents=false;
let sessionId;
let queue=Promise.resolve();
const preferenceKey='oss-lean13-denied';
function refusal(value){
  try {
    if(value===undefined)return localStorage.getItem(preferenceKey)==='1';
    if(value)localStorage.setItem(preferenceKey,'1');
    else localStorage.removeItem(preferenceKey);
  } catch { /* Consent still defaults to off without a server receipt. */ }
}
const consentStatus=panel.querySelector('#lean-consent-status');
const join=panel.querySelector('#lean-join');
const decline=panel.querySelector('#lean-decline');
const remove=panel.querySelector('#lean-delete');
const statsControl=document.querySelector('#history-stats-control');

function setSession(){
  try {
    sessionId=sessionStorage.getItem('oss-lean13-session')||crypto.randomUUID();
    sessionStorage.setItem('oss-lean13-session',sessionId);
  } catch { sessionId=crypto.randomUUID(); }
}

function send(event_type,status,fields={}) {
  if (!acceptingEvents || demo.value !== '') return Promise.resolve(false);
  const payload=JSON.stringify({event_id:crypto.randomUUID(),session_id:sessionId,event_type,status,...fields});
  const current=assignment;
  async function transmit(){
    if (!acceptingEvents||assignment!==current) return false;
    const options={
    method:'POST',
    headers:{...flagHeaders,'Content-Type':'application/json','X-Experiment-Id':LEAN_ID},
    body:payload,keepalive:true,signal:AbortSignal.timeout(6000),
    };
    for(let attempt=0;attempt<2;attempt++){
      try{
        const response=await fetch('/api/events',options);
        if(response.ok)return true;
        if(response.status<500)return false;
      }catch {/* Retry the same ID once. */}
    }
    return false;
  }
  queue=queue.then(transmit);
  return queue;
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
  if (!acceptingEvents || demo.value !== '') return () => {};
  const current=assignment;
  const task_id = crypto.randomUUID();
  const started = performance.now();
  void send('task_started','started',{task_id});
  return (value) => {
    if(!acceptingEvents||assignment!==current)return;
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
    void send('result_copied','used',{task_id:task.task_id});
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

function renderConsent(result){
  assignment=result;
  acceptingEvents=Boolean(result?.participating&&result.enrolled&&result.available&&!refusal());
  panel.hidden=!result?.enrolled&&!result?.canDelete;
  join.hidden=!result?.open||!result.enrolled||acceptingEvents;
  decline.hidden=(!result?.open||!result.enrolled)&&!result?.participating;
  decline.textContent=result?.participating?'참여 동의 철회':'참여하지 않기';
  remove.hidden=!result?.canDelete;
  statsControl.hidden=!acceptingEvents;
  panel.querySelector('#lean-variant').textContent=acceptingEvents?result.variant:'미참여';
  if(!acceptingEvents){resetLean();return;}
  setSession();
  void send('experiment_exposure','exposed');
}

async function changeConsent(action){
  [join,decline,remove].forEach(button=>{button.disabled=true;});
  if(action!=='grant'){refusal(true);acceptingEvents=false;resetLean();}
  try{
    const response=await fetch('/api/lean',{method:'POST',headers:{...flagHeaders,'Content-Type':'application/json'},
      body:JSON.stringify({action}),signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new Error('Consent not confirmed');
    if(action==='grant')refusal(false);
    renderConsent(await response.json());
    consentStatus.textContent={grant:'실험 참여에 동의했어요.',withdraw:'실험에 참여하지 않아요.',delete:'저장된 실험 데이터를 삭제했어요.'}[action];
    (action==='grant'?decline:join).focus();
  }catch{
    consentStatus.textContent='요청을 확인하지 못했어요. 다시 시도해 주세요.';
  }finally{
    [join,decline,remove].forEach(button=>{button.disabled=false;});
  }
}

join.addEventListener('click',()=>void changeConsent('grant'));
decline.addEventListener('click',()=>{
  if(assignment?.canDelete)void changeConsent('withdraw');
  else {refusal(true);consentStatus.textContent='실험에 참여하지 않아요.';}
});
remove.addEventListener('click',()=>void changeConsent('delete'));

const historySignal=(type)=>{
  if(completed&&!document.querySelector('#history').hidden)void send(type,'used',{task_id:completed.task_id});
};
document.querySelector('#history-filter').addEventListener('change',()=>historySignal('history_filtered'));
statsControl.addEventListener('click',()=>{
  historySignal('history_stats_viewed');
  const stats=document.querySelector('#history-stats');
  stats.tabIndex=-1;
  stats.focus();
});

fetch('/api/lean',{headers:flagHeaders,signal:AbortSignal.timeout(10000)})
  .then(response=>response.ok?response.json():null).then(result=>{
    if(!result)return;
    renderConsent(result);
    if(result.enrolled&&!result.open)consentStatus.textContent='실험 참여를 준비 중이에요. 계산기는 사용할 수 있어요.';
  }).catch(()=>{});
