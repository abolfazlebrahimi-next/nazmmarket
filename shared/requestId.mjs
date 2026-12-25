// A deduplication key, NOT a password, session token or security credential.
// randomUUID is unavailable on some HTTP/IP previews; don't crash the page.
export function makeRequestId(source = globalThis.crypto) {
  if (typeof source?.randomUUID === 'function') return source.randomUUID();
  if (typeof source?.getRandomValues === 'function') {
    return Array.from(source.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
  }
  return `sms-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}
