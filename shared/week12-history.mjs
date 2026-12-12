function validHistoryEntry(entry) {
  return typeof entry?.operation === 'string' && Number.isFinite(entry.result);
}

export function filterHistory(entries, operation = 'all') {
  if (!Array.isArray(entries) || typeof operation !== 'string' || !operation) throw new TypeError('Invalid history filter.');
  return entries.filter(validHistoryEntry).filter(entry => operation === 'all' || entry.operation === operation);
}

export function historyStats(entries) {
  const values = filterHistory(entries).map(entry => entry.result);
  if (!values.length) return {count:0,min:null,max:null,average:null};
  const min = values.reduce((a,b) => Math.min(a,b));
  const max = values.reduce((a,b) => Math.max(a,b));
  const total = values.reduce((sum, n) => sum + n, 0);
  const scale = Math.max(Math.abs(min), Math.abs(max));
  const average = Number.isFinite(total) ? total / values.length
    : values.reduce((sum, n) => sum + n / scale, 0) / values.length * scale;
  return {count:values.length,min,max,average};
}
