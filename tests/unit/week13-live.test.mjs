import { expect,test } from '@jest/globals';
import { leanEndpoint } from '../../api/lean.mjs';
import { acceptLean } from '../../server/week13-lean.mjs';
import { experimentStore } from '../../server/week13-store.mjs';
import { experimentStatus } from '../../scripts/week13-status.mjs';
import { LEAN_ID,leanVariant } from '../../shared/week13.mjs';
import { syntheticUser } from '../../scripts/week11-fixtures.mjs';

const env={FF_ENV:'production',WEEK13_CONSENT_SECRET:'test-'.repeat(8),WEEK13_MONITOR_SECRET:'probe-'.repeat(8)};
const origin='https://local.test';
const id=syntheticUser(500);
function request(route,body,cookie='',headers={}){
  return new Request(origin+route,{method:body===null?'GET':'POST',
    headers:{origin,'Content-Type':'application/json','X-Anonymous-Id':id,cookie,...headers},
    ...(body===null?{}:{body:JSON.stringify(body)})});
}
function fixture(){
  const users=new Set(),events=new Map();
  return {users,events,
    async consent(id,action){
      if(action==='supported')return true;
      if(action==='grant')users.add(id);
      if(['withdraw','delete'].includes(action))users.delete(id);
      if(action==='delete')for(const [key,event] of events)if(event.anonymous_user_id===id)events.delete(key);
      return users.has(id);
    },
    async record(row){
      if(row.data_source==='actual_participant'&&!users.has(row.anonymous_user_id))return 'no_consent';
      if(events.has(row.event_id))return JSON.stringify(events.get(row.event_id))===JSON.stringify(row)?'duplicate':'conflict';
      events.set(row.event_id,row);
      return 'stored';
    },
    async snapshot(probe){
      return {started_at:null,captured_at:new Date().toISOString(),probe_verified:events.has(probe),
        events:[...events.values()].map(row=>({...row,timestamp:new Date().toISOString()}))};
    },
  };
}

test('server refuses unconsented and spoofed data, handles duplicates, withdrawal and deletion',async()=>{
  const store=fixture();
  const api=leanEndpoint(env,store);
  const event={event_id:syntheticUser(501),session_id:id,task_id:syntheticUser(502),event_type:'task_completed',status:'success',duration_ms:100};
  const send=(payload,cookie='')=>acceptLean(request('/api/events',payload,cookie),env,store);
  await expect(send(event)).rejects.toMatchObject({status:403});
  expect(await (await api.fetch(request('/api/lean',null))).json()).toMatchObject({participating:false});
  const grant=await api.fetch(request('/api/lean',{action:'grant'}));
  expect(grant.status).toBe(200);
  const cookie=grant.headers.get('set-cookie').split(';')[0];
  expect(grant.headers.get('set-cookie')).toMatch(/HttpOnly; SameSite=Strict; Secure/);
  expect(await (await api.fetch(request('/api/lean',null,cookie))).json()).toMatchObject({participating:true});
  await expect(send(event,cookie+'forged')).rejects.toMatchObject({status:403});
  await expect(send({...event,data_source:'controlled_probe'},cookie)).rejects.toMatchObject({status:400});
  await expect(send({...event,operand:5},cookie)).rejects.toMatchObject({status:400});
  await expect(send({...event,duration_ms:99999},cookie)).rejects.toMatchObject({status:400});
  await expect(send({...event,task_id:'invalid'},cookie)).rejects.toMatchObject({status:400});
  await expect(acceptLean(request('/api/events',event,cookie,{origin:'https://other.test'}),env,store)).rejects.toMatchObject({status:403});
  await expect(send(event,cookie)).resolves.toEqual({accepted:true,duplicate:false});
  await expect(send(event,cookie)).resolves.toEqual({accepted:true,duplicate:true});
  await expect(send({...event,duration_ms:101},cookie)).rejects.toMatchObject({status:409});
  expect([...store.events.values()][0]).toMatchObject({data_source:'actual_participant',experiment_id:LEAN_ID});
  expect([...store.events.values()][0].anonymous_user_id).not.toBe(id);
  await api.fetch(request('/api/lean',{action:'withdraw'},cookie));
  await expect(send(event,cookie)).rejects.toMatchObject({status:403});
  expect(store.events.size).toBe(1);
  expect((await api.fetch(request('/api/lean',{action:'delete'},cookie))).headers.get('set-cookie')).toContain('Max-Age=0');
  expect(store.events.size).toBe(0);
});

test('monitor is authenticated and its write and read-back never affect the eligible sample',async()=>{
  const store=fixture();
  const api=leanEndpoint(env,store);
  expect((await api.fetch(request('/api/lean',null,'',{authorization:'Bearer invalid'}))).status).toBe(401);
  const res=await api.fetch(request('/api/lean',{},'',{authorization:'Bearer '+env.WEEK13_MONITOR_SECRET}));
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({status:'NOT_STARTED',storageVerified:true,
    participants:{uniqueEvents:0},monitoring:{uniqueEvents:1}});
});

test('PostgREST adapter sends a server-side key and explicit RPC parameters',async()=>{
  const calls=[];
  const store=experimentStore({WEEK13_SUPABASE_URL:'https://example.test',WEEK13_SUPABASE_SECRET_KEY:'fake'},async(url,options)=>{
    calls.push({url:url.pathname,headers:options.headers,body:JSON.parse(options.body)});
    return Response.json(true);
  });
  expect(await store.consent(id,'grant')).toBe(true);
  await store.snapshot(id,true,true);
  expect(calls[0]).toEqual({url:'/rest/v1/rpc/lean13_consent',headers:{apikey:'fake','Content-Type':'application/json'},
    body:{p_id:id,p_action:'grant'}});
  expect(calls[1].body).toEqual({p_probe:id,p_start:true,p_cleanup:true});
});

test('fourteen full days, real sample and reconciled observations gate a provisional recommendation',()=>{
  const start=Date.parse('2026-12-13T00:00:00Z');
  const day=86400000;
  const iso=ms=>new Date(ms).toISOString();
  const events=[];
  let n=20000;
  function add(user,type,status,extra={},date=start+1000,source='actual_participant'){
    events.push({event_id:syntheticUser(n++),session_id:id,anonymous_user_id:user,event_type:type,status,
      experiment_id:LEAN_ID,variant:leanVariant(user),ui_variant:'A',scenario_id:'calculator',data_source:source,
      timestamp:iso(date),...extra});
  }
  for(let d=0;d<=14;d++)add(id,'experiment_exposure','exposed',{},start+d*day,'controlled_probe');
  for(const arm of ['A','B']){
    const users=Array.from({length:120},(_,i)=>syntheticUser(i)).filter(user=>leanVariant(user)===arm).slice(0,30);
    for(const user of users){
      add(user,'experiment_exposure','exposed');
      const task_id=user;
      add(user,'task_started','started',{task_id});
      add(user,'task_completed','success',{task_id,duration_ms:10});
      if(arm==='B')add(user,'result_copied','used',{task_id});
      if(user===users[0])add(user,'history_filtered','used',{task_id});
    }
  }
  const input={started_at:iso(start),captured_at:iso(start+14*day),events};
  expect(experimentStatus(input,true)).toMatchObject({status:'READY_FOR_DECISION',proposedDecision:'PERSEVERE',
    participants:{variants:{B:{exposed:30,started:30,historyUsers:1,historyRate:1/30}}}});
  expect(experimentStatus({...input,captured_at:iso(start+14*day-1),events:events.filter(e=>e.timestamp<input.captured_at)},true).status).toBe('MEASURING');
  expect(experimentStatus({...input,events:events.filter(e=>e.data_source==='controlled_probe')},true).status).toBe('DATA_INSUFFICIENT');
  expect(experimentStatus({...input,events:events.filter(e=>e.timestamp!==iso(start+2*day))},true).status).toBe('DATA_INSUFFICIENT');
  expect(experimentStatus(input,false).status).toBe('DATA_INSUFFICIENT');
});
