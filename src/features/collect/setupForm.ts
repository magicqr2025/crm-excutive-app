// The payment setup form: its starting values, its checks, and which changes move where customers send money.
import type { PaymentSetup, PaymentSetupInput } from '@/api/collectApi'
import { UPI_ID_PATTERN } from './upiText.ts'

export const DEFAULT_EXPIRY_HOURS = 48
const MAX_EXPIRY_HOURS = 24 * 90

/** Every text field, with the server's length limit. */
export const TEXT_LIMITS = {
  business_name: 120,
  logo_url: 500,
  address: 300,
  gstin: 20,
  support_phone: 20,
  support_email: 120,
  account_holder: 120,
  bank_name: 120,
  account_number: 30,
  ifsc: 15,
  branch: 120,
  upi_id: 80,
  upi_name: 120,
  qr_image_url: 500,
  instructions: 500,
} as const

export type TextKey = keyof typeof TEXT_LIMITS

export type SetupDraft = Record<TextKey, string> & { enabled: boolean; expiryHours: string }

export function draftOfSetup(setup: PaymentSetup | null): SetupDraft {
  const draft = { enabled: setup?.enabled ?? true, expiryHours: String(setup?.default_expiry_hours ?? DEFAULT_EXPIRY_HOURS) } as SetupDraft
  for (const key of Object.keys(TEXT_LIMITS) as TextKey[]) draft[key] = setup?.[key] ?? ''
  return draft
}

/** All fields, every time: the server blanks any text field a save leaves out. */
export function inputOfDraft(draft: SetupDraft): PaymentSetupInput {
  const { expiryHours, enabled, ...text } = draft
  const trimmed = Object.fromEntries(Object.entries(text).map(([key, value]) => [key, value.trim()])) as Record<TextKey, string>
  return { ...trimmed, enabled, default_expiry_hours: Number(expiryHours) }
}

export function setupProblems(draft: SetupDraft): { upi_id?: string; expiryHours?: string } {
  const problems: { upi_id?: string; expiryHours?: string } = {}
  const upi = draft.upi_id.trim()
  if (upi && !UPI_ID_PATTERN.test(upi)) problems.upi_id = 'Enter a UPI ID like name@bank'
  const hours = Number(draft.expiryHours)
  if (!Number.isInteger(hours) || hours < 1 || hours > MAX_EXPIRY_HOURS) problems.expiryHours = `Enter a whole number from 1 to ${MAX_EXPIRY_HOURS}`
  return problems
}

const DESTINATION: { key: TextKey; label: string }[] = [
  { key: 'upi_id', label: 'UPI ID' },
  { key: 'qr_image_url', label: 'UPI QR picture' },
  { key: 'account_holder', label: 'Account holder' },
  { key: 'bank_name', label: 'Bank name' },
  { key: 'account_number', label: 'Account number' },
  { key: 'ifsc', label: 'IFSC' },
]

/** The fields about where money goes that a save would change. */
export function destinationChanges(before: SetupDraft, after: SetupDraft): { label: string; from: string; to: string; isPicture: boolean }[] {
  return DESTINATION.filter(({ key }) => before[key].trim() !== after[key].trim()).map(({ key, label }) => ({
    label,
    from: before[key].trim(),
    to: after[key].trim(),
    isPicture: key === 'qr_image_url',
  }))
}
