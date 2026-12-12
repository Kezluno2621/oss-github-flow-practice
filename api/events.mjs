import { endpoint } from '../server/vercel-api.mjs';
import { acceptEvent } from '../server/week11-events.mjs';
import { acceptLean } from '../server/week13-lean.mjs';
import { LEAN_ID } from '../shared/week13.mjs';

export default endpoint('/api/events','POST',request=>
  request.headers.get('x-experiment-id') === LEAN_ID ? acceptLean(request) : acceptEvent(request));
