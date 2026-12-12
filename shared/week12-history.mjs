function validHistoryEntry(entry) {
  return typeof entry?.operation === 'string' && Number.isFinite(entry.result);
}

export function filterHistory(entries, operation = 'all') {
  if (!Array.isArray(entries) || typeof operation !== 'string' || !operation) throw new TypeError('Invalid history filter.');
  return entries.filter(validHistoryEntry).filter(entry => operation === 'all' || entry.operation === operation);
}
