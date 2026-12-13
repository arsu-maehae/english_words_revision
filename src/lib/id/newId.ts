/**
 * A random (version 4) UUID.
 *
 * `crypto.randomUUID` exists only in secure contexts (HTTPS and localhost), so
 * over plain HTTP, such as a phone opening the dev server on the local network,
 * the id is built from `crypto.getRandomValues`, which exists everywhere.
 */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte, i) => {
    // Byte 6 carries the version (4), byte 8 the variant.
    const value = i === 6 ? (byte & 0x0f) | 0x40 : i === 8 ? (byte & 0x3f) | 0x80 : byte
    return value.toString(16).padStart(2, '0')
  }).join('')
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-')
}
