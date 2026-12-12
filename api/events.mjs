import { endpoint } from '../server/vercel-api.mjs';
import { acceptEvent } from '../server/week11-events.mjs';

export default endpoint('/api/events', 'POST', (request) => acceptEvent(request));
