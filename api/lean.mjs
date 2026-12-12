import { endpoint } from '../server/vercel-api.mjs';
import { userId } from '../server/week11-flags.mjs';
import { leanAssignment } from '../server/week13-lean.mjs';

export default endpoint('/api/lean','GET',request=>leanAssignment(userId(request)));
