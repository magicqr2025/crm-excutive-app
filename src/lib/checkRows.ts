import { COUNTRY_CODES } from '@/data/countryCodes'
import { checkPhone } from '@/lib/phoneLength'

// Number checks for CSV uploads. The same rules as orm-whatsapp's uploadRows.

export interface ParsedRow {
  name: string
  phone: string
  /** The row's own country code; empty when the file has none. */
  code: string
  /** "Full Number" from an exported file, used when the row has no country code. */
  full: string
}

export interface CheckedRow {
  name: string
  phone: string
  countryCode: string
  /** False when the file gave no code for this row, so the one chosen on the page was used. */
  ownCode: boolean
  valid: boolean
  message: string
}

const DIAL_CODES = [...new Set(COUNTRY_CODES.map((c) => c.code))].sort((a, b) => b.length - a.length)

/** The country code a number written as "+971…" or "00971…" carries, if its length fits that country. */
function writtenCode(phone: string): string | undefined {
  if (!/^\s*(\+|00)/.test(phone)) return undefined
  const digits = phone.replace(/\D/g, '').replace(/^00/, '')
  return DIAL_CODES.find((code) => digits.startsWith(code) && checkPhone(digits.slice(code.length), code).valid)
}

/** The row's own code wins, then a "+code" written in the number, then the code chosen on the page. */
export function checkRows(rows: ParsedRow[], chosenCode: string): CheckedRow[] {
  return rows.map((r) => {
    const phone = !r.code && r.full ? `+${r.full}` : r.phone
    const fromFile = r.code || writtenCode(phone)
    const countryCode = fromFile || chosenCode
    const check = checkPhone(phone, countryCode)
    return {
      name: r.name,
      phone: check.valid ? check.national : r.phone,
      countryCode,
      ownCode: Boolean(fromFile),
      valid: check.valid,
      message: check.message,
    }
  })
}
