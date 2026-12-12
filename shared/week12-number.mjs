function requireFinite(...values) {
  if (!values.every(Number.isFinite)) throw new TypeError('Expected finite numbers.');
}

export function percentage(value, percent) {
  requireFinite(value, percent);
  const result = value * (percent / 100);
  if (!Number.isFinite(result)) throw new RangeError('Result is outside the supported range.');
  return result || 0;
}

export function squareRoot(value) {
  requireFinite(value);
  if (value < 0) throw new RangeError('Square root requires a non-negative number.');
  return Math.sqrt(value) || 0;
}
