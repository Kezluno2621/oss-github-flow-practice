function requireFinite(...values) {
  if (!values.every(Number.isFinite)) throw new TypeError('Expected finite numbers.');
}

export function percentage(value, percent) {
  requireFinite(value, percent);
  const result = value * (percent / 100);
  if (!Number.isFinite(result)) throw new RangeError('Result is outside the supported range.');
  return result || 0;
}
