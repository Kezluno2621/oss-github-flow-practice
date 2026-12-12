import { calculate, endpoint, readJson } from '../server/vercel-api.mjs';

export default endpoint('/api/calculate', 'POST', async (request) => calculate(await readJson(request)));
