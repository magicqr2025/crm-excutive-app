export interface UpiQrResult {
  upi_id: string
  name: string | null
}

/** The same shape of UPI ID the server accepts. */
export const UPI_ID_PATTERN = /^[\w.-]{2,}@[\w.-]{2,}$/

/** What a UPI QR says: "upi://pay?pa=name@bank&pn=Shop". Null for any other kind of QR. */
export function parseUpiText(text: string): UpiQrResult | null {
  if (!/^upi:\/\//i.test(text)) return null
  let params: URLSearchParams
  try {
    params = new URL(text).searchParams
  } catch {
    return null
  }
  const id = params.get('pa')?.trim()
  if (!id || !UPI_ID_PATTERN.test(id)) return null
  return { upi_id: id, name: params.get('pn')?.trim() || null }
}

/** What the last QR upload said about itself. */
export type QrReading = UpiQrResult | 'unreadable' | null

/** True when the uploaded QR pays a different account from the UPI ID typed in. */
export const qrMismatch = (reading: QrReading, upiId: string) =>
  reading !== null && reading !== 'unreadable' && upiId.trim() !== '' && reading.upi_id.toLowerCase() !== upiId.trim().toLowerCase()

/** What a payment QR with the amount inside says. Scanning it opens the UPI app with the amount filled in. */
export function buildUpiPayUri({ upiId, name, amount, note }: { upiId: string; name: string; amount: number; note?: string | null }): string {
  // Encoded by hand: some UPI apps show the "+" that URLSearchParams writes for a space. "@" stays as it is.
  const params = [`pa=${encodeURIComponent(upiId).replace('%40', '@')}`, `pn=${encodeURIComponent(name)}`, `am=${amount.toFixed(2)}`, 'cu=INR']
  // Cut by whole characters: half an emoji can't be encoded.
  if (note) params.push(`tn=${encodeURIComponent(Array.from(note).slice(0, 60).join(''))}`)
  return `upi://pay?${params.join('&')}`
}
