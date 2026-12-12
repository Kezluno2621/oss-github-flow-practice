import metadata from '../package.json' with { type: 'json' };
import { endpoint } from '../server/vercel-api.mjs';

export default endpoint('/api/version', 'GET', () => ({
  version: metadata.version,
  commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
}));
