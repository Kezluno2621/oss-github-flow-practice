export function percentage(value, percent) {
  if (!Number.isFinite(value) || !Number.isFinite(percent)) throw new TypeError('Expected finite numbers.');
  const result = value * (percent / 100);
  if (!Number.isFinite(result)) throw new RangeError('Result is outside the supported range.');
  return result || 0;
}
