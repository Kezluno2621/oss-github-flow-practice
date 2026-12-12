import { endpoint } from '../server/vercel-api.mjs';
import { evaluate, userId } from '../server/week11-flags.mjs';

export default endpoint('/api/flags', 'GET', (request) => evaluate(userId(request)));
