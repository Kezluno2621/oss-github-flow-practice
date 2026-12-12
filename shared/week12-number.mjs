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

export function roundPrecision(value, places) {
  if (!Number.isFinite(value)) throw new TypeError('Expected finite numbers.');
  if (!Number.isInteger(places) || places < 0 || places > 10) throw new RangeError('Precision must be an integer from 0 through 10.');
  const [coefficient, exponent = '0'] = Math.abs(value).toString().split('e');
  const shifted = Number(coefficient + 'e' + (Number(exponent) + places));
  if (!Number.isFinite(shifted)) return value;
  const [rounded, power = '0'] = Math.round(shifted).toString().split('e');
  return Math.sign(value) * Number(rounded + 'e' + (Number(power) - places)) || 0;
}
