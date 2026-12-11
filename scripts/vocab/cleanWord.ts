/**
 * Rule-based cleaning applied to every word:
 *  - strip the trademark sign ("Wi-Fi™" -> "Wi-Fi")
 *  - replace curly apostrophes ("o’clock" -> "o'clock")
 * Accents and capitals are kept. Anything else is a manual override.
 */
export function cleanWord(raw: string): string {
  return raw.replaceAll('™', '').replaceAll('’', "'").trim()
}
