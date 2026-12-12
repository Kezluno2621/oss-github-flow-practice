import { endpoint } from '../server/vercel-api.mjs';

export default endpoint('/api/health', 'GET', () => ({ status: 'ok' }));
