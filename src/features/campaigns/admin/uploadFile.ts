import { parseCsv } from '@/lib/csv'
import type { ParsedRow } from '@/lib/checkRows'

/**
 * The server refuses a request over about 100 KB, and a file goes up in one request (so it is one entry in the
 * upload history). Kept a little under that.
 */
export const MAX_UPLOAD_BYTES = 95_000

export interface UploadFileResult {
  /** Numbers as typed: the page checks each against its country. */
  rows: ParsedRow[]
  /** Rows left out because the name or the number is missing. */
  skipped: number
  error?: string
}

/** Reads a bulk-upload file: "Name" and "Phone" (or "Mobile Number"), with "Country Code" optional. */
export function readUploadFile(text: string): UploadFileResult {
  const [header, ...body] = parseCsv(text)
  if (!header) return { rows: [], skipped: 0, error: 'The file is empty.' }
  // trim() also removes the invisible mark Excel puts before the first heading.
  const names = header.map((h) => h.trim().toLowerCase())
  const column = (...wanted: string[]) => names.findIndex((n) => wanted.includes(n))
  const nameAt = column('name')
  const phoneAt = column('phone', 'mobile number', 'mobile', 'phone number')
  const codeAt = column('country code')
  const fullAt = column('full number')
  if (nameAt === -1 || phoneAt === -1) return { rows: [], skipped: 0, error: 'The first row must have “Name” and “Phone” columns.' }

  const rows: ParsedRow[] = []
  let skipped = 0
  for (const cells of body) {
    const cell = (at: number) => (at === -1 ? '' : (cells[at] ?? '').trim())
    const name = cell(nameAt)
    const phone = cell(phoneAt)
    if (!name || !/\d/.test(phone)) skipped += 1
    else rows.push({ name, phone, code: cell(codeAt).replace(/\D/g, ''), full: cell(fullAt).replace(/\D/g, '') })
  }
  return { rows, skipped, ...(rows.length === 0 ? { error: 'No row has both a name and a phone number.' } : {}) }
}
