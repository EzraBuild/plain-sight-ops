/**
 * Random id for client-side records (optimistic notes, idempotency keys).
 * `crypto.randomUUID` only exists in secure contexts, so plain-http LAN
 * access during development falls back to getRandomValues.
 */
export function createId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
