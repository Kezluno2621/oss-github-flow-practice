import { randomUUID } from 'node:crypto';

export const syntheticUser = (index) => '00000000-0000-4000-8000-' + index.toString(16).padStart(12, '0');
export function request(path, id, body) {
  return new Request('http://localhost' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'X-Anonymous-Id': id, 'Content-Type': 'application/json', Origin: 'http://localhost' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
export const event = (event_type, status, feature_flag) => ({
  event_id: randomUUID(), event_type, status, ...(feature_flag ? { feature_flag } : {}),
});
