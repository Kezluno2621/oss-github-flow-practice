export function filterHistory(entries, operation = 'all') {
  if (!Array.isArray(entries) || typeof operation !== 'string' || !operation) throw new TypeError('Invalid history filter.');
  return entries.filter(entry => typeof entry?.operation === 'string' && Number.isFinite(entry.result) &&
    (operation === 'all' || entry.operation === operation));
}
