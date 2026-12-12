export function experimentStore(env = process.env, fetcher = fetch) {
  const url = env.WEEK13_SUPABASE_URL;
  const key = env.WEEK13_SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  async function rpc(name, body) {
    const response = await fetcher(new URL('/rest/v1/rpc/lean13_' + name, url), {
      method:'POST',
      headers:{apikey:key,'Content-Type':'application/json'},
      body:JSON.stringify(body),
      signal:AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Week 13 database request failed');
    return response.json();
  }
  return {
    consent:(id, action)=>rpc('consent',{p_id:id,p_action:action}),
    record:event=>rpc('record',{p_event:event}),
    snapshot:(probe = null, start = false, cleanup = false)=>
      rpc('snapshot',{p_probe:probe,p_start:start,p_cleanup:cleanup}),
  };
}
