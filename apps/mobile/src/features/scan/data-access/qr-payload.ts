const BASE58_MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

/**
 * Reads the token mint out of a scanned QR. A Solana Pay transfer request puts
 * the token in `spl-token` and the recipient in the path, so the token wins.
 */
export function mintFromQr(raw: string): string | null {
  const text = raw.trim()
  if (text.length === 0) return null
  if (BASE58_MINT.test(text)) return text

  if (!text.startsWith('solana:')) return null

  try {
    const url = new URL(text)
    const token = url.searchParams.get('spl-token')
    if (token && BASE58_MINT.test(token)) return token
    const recipient = url.pathname
    if (BASE58_MINT.test(recipient)) return recipient
  } catch {
    return null
  }

  return null
}
