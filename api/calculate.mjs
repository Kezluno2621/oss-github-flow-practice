import { endpoint } from '../server/vercel-api.mjs';
import { calculateForUser } from '../server/week11-api.mjs';

export default endpoint('/api/calculate', 'POST', calculateForUser);
