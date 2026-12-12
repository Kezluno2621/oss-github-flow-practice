function validHistoryEntry(entry) {
  return typeof entry?.operation === 'string' && Number.isFinite(entry.result);
}

export function filterHistory(entries, operation = 'all') {
  if (!Array.isArray(entries) || typeof operation !== 'string' || !operation) throw new TypeError('Invalid history filter.');
  return entries.filter(validHistoryEntry).filter(entry => operation === 'all' || entry.operation === operation);
}

function averageOf(values, total, min, max) {
  if (Number.isFinite(total)) return total / values.length;
  // Scaling avoids overflow when finite values near Number.MAX_VALUE are added.
  const scale = Math.max(Math.abs(min), Math.abs(max));
  return values.reduce((sum, value) => sum + value / scale, 0) / values.length * scale;
}

export function historyStats(entries) {
  const values = filterHistory(entries).map(entry => entry.result);
  const count = values.length;
  if (!count) return {count,min:null,max:null,average:null};
  const bounds = values.reduce(({min,max,total}, value) => ({
    min: Math.min(min, value), max: Math.max(max, value), total: total + value,
  }), {min:Infinity,max:-Infinity,total:0});
  const {min,max,total} = bounds;
  return {count,min,max,average:averageOf(values,total,min,max)};
}
