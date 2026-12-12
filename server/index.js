'use strict';

const { createServer } = require('node:http');
const { performance } = require('node:perf_hooks');
const { ApiError, calculate } = require('./calculate');
const { version } = require('../package.json');

const routes = new Map([
  ['/health', 'GET'],
  ['/api/version', 'GET'],
  ['/api/calculate', 'POST'],
]);
const maxBodyBytes = 4096;

async function readJson(request) {
  const contentType = request.headers['content-type']?.split(';')[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send application/json.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBodyBytes) {
      throw new ApiError(413, 'BODY_TOO_LARGE', 'JSON body exceeds 4096 bytes.');
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Send valid JSON.');
  }
}

function createApi({ origins = process.env.CORS_ORIGINS ?? '', log = console.log } = {}) {
  const allowedOrigins = new Set(origins.split(',').map((origin) => origin.trim()).filter(Boolean));

  return createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (request, response) => {
    const start = performance.now();
    const path = request.url.split('?')[0];
    const method = routes.get(path);
    let code;

    response.on('finish', () => {
      log(JSON.stringify({
        severity: response.statusCode >= 500 ? 'ERROR' : response.statusCode >= 400 ? 'WARNING' : 'INFO',
        event: 'http_request',
        method: request.method,
        route: method ? path : 'unmatched',
        status: response.statusCode,
        durationMs: Math.round(performance.now() - start),
        code,
      }));
    });

    function send(status, body) {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(body));
    }

    try {
      const { origin } = request.headers;
      response.setHeader('Vary', 'Origin');
      if (origin && !allowedOrigins.has(origin)) {
        throw new ApiError(403, 'ORIGIN_NOT_ALLOWED', 'This browser origin is not allowed.');
      }
      if (origin) {
        response.setHeader('Access-Control-Allow-Origin', origin);
      }
      if (!method) {
        throw new ApiError(404, 'NOT_FOUND', 'Endpoint not found.');
      }
      if (request.method === 'OPTIONS' && origin) {
        response.writeHead(204, {
          'Access-Control-Allow-Methods': method,
          'Access-Control-Allow-Headers': 'Content-Type',
        });
        response.end();
        return;
      }
      if (request.method !== method) {
        response.setHeader('Allow', method);
        throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
      }
      if (path === '/api/calculate') {
        send(200, calculate(await readJson(request)));
      } else {
        send(200, path === '/health' ? { status: 'ok' } : { version });
      }
    } catch (error) {
      request.resume();
      const failure = error instanceof ApiError
        ? error
        : new ApiError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
      code = failure.code;
      if (!response.destroyed) {
        send(failure.status, { error: { code, message: failure.message } });
      }
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer from 1 to 65535.');
  }
  createApi().listen(port, '0.0.0.0', () => {
    console.log(JSON.stringify({ severity: 'INFO', event: 'listening', port }));
  });
}

module.exports = { createApi };
