import { randomUUID } from 'node:crypto';
import { LEAN_FLAG, LEAN_ID, leanVariant } from '../shared/week13.mjs';
import { experimentStatus } from '../scripts/week13-status.mjs';
import { leanAssignment } from './week13-lean.mjs';
import { canCollect } from './week13-participation.mjs';
import core from './calculate.js';

const {ApiError}=core;
const actor='00000000-0000-4000-8000-000000001313';

export async function monitorExperiment({env,store,probe}){
  if(!canCollect(env,store))throw new ApiError(503,'STORAGE_NOT_CONFIGURED','Experiment storage is unavailable.');
  const flagActive=leanAssignment(actor,env).enrolled&&
    (env[LEAN_FLAG+'_PERCENT']===undefined||Number(env[LEAN_FLAG+'_PERCENT'])===100);
  try{
    if(!await store.consent(null,'supported'))throw new Error('Enrollment schema is not current');
    let eventId=null;
    if(probe){
      eventId=randomUUID();
      const event={event_id:eventId,event_type:'experiment_exposure',status:'exposed',
        session_id:randomUUID(),anonymous_user_id:actor,experiment_id:LEAN_ID,variant:leanVariant(actor),
        ui_variant:'A',scenario_id:'calculator',data_source:'controlled_probe',environment:'production'};
      if(await store.record(event)!=='stored'||await store.record(event)!=='duplicate'){
        throw new Error('Probe write or duplicate verification failed');
      }
    }
    const snapshot=await store.snapshot(eventId,probe&&flagActive,probe);
    if(probe&&!snapshot.probe_verified)throw new Error('Probe read-back failed');
    const status=experimentStatus(snapshot,flagActive);
    const enrollmentOpen=await store.consent(null,'open');
    if(flagActive&&status.status==='MEASURING'&&!enrollmentOpen)throw new Error('Enrollment window did not open');
    return {...status,storageVerified:Boolean(probe&&snapshot.probe_verified),enrollmentOpen,flagActive};
  }catch{
    throw new ApiError(503,'MONITOR_STORE_FAILED','The experiment database could not be verified.');
  }
}
