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

function shiftDecimal(value, places) {
  const [coefficient, exponent = '0'] = value.toString().split('e');
  return Number(coefficient + 'e' + (Number(exponent) + places));
}

export function roundPrecision(value, places) {
  requireFinite(value);
  if (!Number.isInteger(places) || places < 0 || places > 10) throw new RangeError('Precision must be an integer from 0 through 10.');
  const shifted = shiftDecimal(Math.abs(value), places);
  if (!Number.isFinite(shifted)) return value;
  return Math.sign(value) * shiftDecimal(Math.round(shifted), -places) || 0;
}
