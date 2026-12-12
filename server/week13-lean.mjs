import { anonymousId } from '../shared/week11.mjs';
import { LEAN_ID, LEAN_FLAG, leanVariant, leanPayload } from '../shared/week13.mjs';
import { evaluate, flagEnabled, userId } from './week11-flags.mjs';
import { readJson } from './vercel-api.mjs';
import { canCollect, participant, verifyOrigin } from './week13-participation.mjs';
import { experimentStore } from './week13-store.mjs';
import core from './calculate.js';

const allowed=new Set(['event_id','event_type','status','session_id','task_id','duration_ms','rating']);
const {ApiError}=core;

export function leanAssignment(id,env=process.env){
  const base=evaluate(id,env);
  const enrolled=flagEnabled(LEAN_FLAG,id,env,100);
  return {enrolled,experiment_id:LEAN_ID,variant:enrolled?leanVariant(id):'A',
    ui_variant:base.variant,environment:base.environment};
}

export async function acceptLean(request,env=process.env,store=experimentStore(env)){
  verifyOrigin(request);
  const id=participant(request,env);
  if(!id)throw new ApiError(403,'CONSENT_REQUIRED','Opt in to the experiment first.');
  if(!canCollect(env,store))throw new ApiError(503,'STORAGE_NOT_CONFIGURED','Experiment storage is unavailable.');
  const input=await readJson(request);
  const {environment,enrolled,variant}=leanAssignment(id,env);
  if(!enrolled||!leanPayload(input)||Object.keys(input).some(key=>!allowed.has(key))||
    !anonymousId(input.event_id)||!anonymousId(input.session_id)||
    (input.task_id!==undefined&&!anonymousId(input.task_id))||
    (['feature_used','result_copied'].includes(input.event_type)&&variant!=='B')||
    (input.event_type.startsWith('history_')&&!evaluate(userId(request),env).flags.FF_CALC_HISTORY)){
    throw new ApiError(400,'INVALID_LEAN_EVENT','Invalid lean experiment event.');
  }
  const row={...input,variant,ui_variant:evaluate(userId(request),env).variant,
    environment,experiment_id:LEAN_ID,anonymous_user_id:id,scenario_id:'calculator',data_source:'actual_participant'};
  let result;
  try{result=await store.record(row);}
  catch{throw new ApiError(503,'EVENT_STORE_FAILED','The experiment event was not confirmed.');}
  if(result==='no_consent')throw new ApiError(403,'CONSENT_REQUIRED','Opt in to the experiment first.');
  if(result==='conflict')throw new ApiError(409,'EVENT_CONFLICT','The event identifier is already in use.');
  if(!['stored','duplicate'].includes(result))throw new ApiError(503,'EVENT_STORE_FAILED','The experiment event was not confirmed.');
  return {accepted:true,duplicate:result==='duplicate'};
}
