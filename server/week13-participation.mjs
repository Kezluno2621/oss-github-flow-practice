import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import { anonymousId } from '../shared/week11.mjs';
import { userId } from './week11-flags.mjs';
import { readJson } from './vercel-api.mjs';
import core from './calculate.js';

const { ApiError }=core;
const cookieName='oss_lean13';
const lifetime=60*24*60*60;
const configured=key=>typeof key==='string'&&Buffer.byteLength(key)>=32;
const signature=(value,key)=>createHmac('sha256',key).update(value).digest('base64url');

export function sameSecret(a,b){
  return typeof a==='string' && typeof b==='string' && Buffer.byteLength(a)===Buffer.byteLength(b) &&
    timingSafeEqual(Buffer.from(a),Buffer.from(b));
}

export function verifyOrigin(request){
  if(request.headers.get('origin')!==new URL(request.url).origin || request.headers.get('sec-fetch-site')==='cross-site'){
    throw new ApiError(403,'EVENT_ORIGIN','Use the calculator on this site.');
  }
}

export function participant(request,env){
  const key=env.WEEK13_CONSENT_SECRET;
  if(!configured(key))return null;
  const receipt=request.headers.get('cookie')?.split(/;\s*/).find(entry=>entry.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  const [id,until,mac,extra]=receipt?.split('.')??[];
  if(extra!==undefined||!anonymousId(id)||!/^\d{10}$/.test(until??'')||Number(until)<=Date.now()/1000||
    !sameSecret(mac,signature(id+'.'+until,key)))return null;
  return id;
}

export function canCollect(env,store) {
  return Boolean(store && configured(env.WEEK13_CONSENT_SECRET));
}

export async function participation(request,env,store,headers,enabled){
  verifyOrigin(request);
  const {action}=await readJson(request)??{};
  if(!['grant','withdraw','delete'].includes(action)) throw new ApiError(400,'INVALID_CONSENT','Unknown consent action.');
  if(!canCollect(env,store)) throw new ApiError(503,'STORAGE_NOT_CONFIGURED','Experiment storage is unavailable.');
  const id=participant(request,env);
  const secure=new URL(request.url).protocol==='https:'?'; Secure':'';
  const attrs='; Path=/; HttpOnly; SameSite=Strict'+secure;
  if(action==='grant'){
    if(!enabled)throw new ApiError(409,'EXPERIMENT_DISABLED','The experiment is not accepting participants.');
    if(id && await store.consent(id,'resume'))return {participating:true,participant:id};
    // Use a separate pseudonym. The prior UI arm is recorded without its user identifier.
    const newId=randomUUID();
    if(!await store.consent(newId,'grant')) throw new ApiError(409,'CONSENT_CLOSED','The observation window is not open.');
    const value=newId+'.'+(Math.floor(Date.now()/1000)+lifetime);
    headers['Set-Cookie']=cookieName+'='+value+'.'+signature(value,env.WEEK13_CONSENT_SECRET)+attrs+'; Max-Age='+lifetime;
    return {participating:true,participant:newId};
  }
  if(id)await store.consent(id,action);
  if(action==='delete')headers['Set-Cookie']=cookieName+'='+attrs+'; Max-Age=0';
  return {participating:false};
}

export function assignmentId(request,env){
  return participant(request,env)??userId(request);
}
