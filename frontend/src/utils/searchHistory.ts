type Entry = { term: string; count: number; last: number };
const keyFor = (identity: string) => `nazarabad_search_${identity}`;
export function readSearchHistory(identity: string): Entry[] {
  try { const value = JSON.parse(localStorage.getItem(keyFor(identity)) || '[]'); return Array.isArray(value) ? value.filter(x => typeof x.term === 'string' && Number.isFinite(x.count) && Number.isFinite(x.last)).slice(0, 40) : []; } catch { return []; }
}
export function rememberSearch(identity: string, term: string) {
  term = term.trim().slice(0, 100);
  if (!term) return;
  const previous = readSearchHistory(identity);
  const entry = previous.find(x => x.term === term);
  const next = [{term, count: (entry?.count || 0) + 1, last: Date.now()}, ...previous.filter(x => x.term !== term)].slice(0,40);
  try { localStorage.setItem(keyFor(identity),JSON.stringify(next)); } catch { /* blocked storage */ }
}
