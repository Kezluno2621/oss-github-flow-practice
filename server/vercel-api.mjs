import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import shared from './calculate.js';

const { ApiError, calculate } = shared;
const maxBodyBytes = 4096;

async function readJson(request) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send application/json.');
  }

  const chunks = [];
  let size = 0;
  if (request.body) {
    for await (const chunk of request.body) {
      size += chunk.byteLength;
      if (size > maxBodyBytes) {
        throw new ApiError(413, 'BODY_TOO_LARGE', 'JSON body exceeds 4096 bytes.');
      }
      chunks.push(chunk);
    }
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Send valid JSON.');
  }
}

function endpoint(route, method, handle) {
  return {
    async fetch(request) {
      const start = performance.now();
      const requestId = randomUUID();
      const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
      let status = 200;
      let errorCode;
      let payload;
      try {
        if (request.method !== method) {
          headers.Allow = method;
          throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
        }
        payload = await handle(request, headers);
      } catch (error) {
        const failure = error instanceof ApiError
          ? error
          : new ApiError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
        status = failure.status;
        errorCode = failure.code;
        payload = { error: { code: errorCode, message: failure.message } };
      }
      console.log(JSON.stringify({
        event: 'serverless_http_request',
        requestId,
        route,
        method: request.method,
        status,
        durationMs: Math.round(performance.now() - start),
        errorCode,
      }));
      return Response.json(payload, { status, headers });
    },
  };
}

export { calculate, endpoint, readJson };
