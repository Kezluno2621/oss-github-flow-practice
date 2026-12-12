import { endpoint } from '../server/vercel-api.mjs';
import { userId } from '../server/week11-flags.mjs';
import { leanAssignment } from '../server/week13-lean.mjs';
import { experimentStore } from '../server/week13-store.mjs';
import { assignmentId, canCollect, participant, participation, sameSecret } from '../server/week13-participation.mjs';
import { monitorExperiment } from '../server/week13-monitor.mjs';
import core from '../server/calculate.js';

const {ApiError}=core;

export function leanEndpoint(env=process.env, store=experimentStore(env)){
  const state=async request=>{
    const available=canCollect(env,store);
    const id=participant(request,env);
    const assignment=leanAssignment(assignmentId(request,env),env);
    const participating=Boolean(available&&id&&await store.consent(id,'status'));
    const open=Boolean(available&&await store.consent(null,'open'));
    return {...assignment,available,open,participating,canDelete:Boolean(id)};
  };
  const get=endpoint('/api/lean','GET',request=>{
    if(request.headers.has('authorization'))return monitor(request,false);
    return state(request);
  });
  const post=endpoint('/api/lean','POST',async(request,headers)=>{
    if(request.headers.has('authorization'))return monitor(request,true);
    const enabled=leanAssignment(userId(request),env).enrolled;
    const result=await participation(request,env,store,headers,enabled);
    const assignment=leanAssignment(result.participant??userId(request),env);
    return {...assignment,available:true,open:await store.consent(null,'open'),participating:result.participating,canDelete:result.participating||
      Boolean(participant(request,env)&&!headers['Set-Cookie'])};
  });
  function monitor(request, probe){
    const secret=env.WEEK13_MONITOR_SECRET;
    if(!secret||secret.length<32||!sameSecret(request.headers.get('authorization'),'Bearer '+secret)){
      throw new ApiError(401,'MONITOR_AUTH','Monitoring authorization required.');
    }
    return monitorExperiment({env,store,probe});
  }
  return {fetch:request=>request.method==='POST'?post.fetch(request):get.fetch(request)};
}

export default leanEndpoint();
