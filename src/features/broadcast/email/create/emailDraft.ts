// Who a new bulk email goes to, and how it is handed to the server. No UI here.

/** The server takes at most this many recipients in one request. */
export const BATCH_SIZE = 500

// The same check the server makes before it accepts an address.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type RecipientMode = 'contacts' | 'emails'

/** What is kept of a ticked contact. */
export interface PickedLead {
  id: string
  name: string
  email: string
}

export const usableEmail = (email: string | null | undefined) => EMAIL_RE.test((email ?? '').trim())

export function parseEmails(text: string): { valid: string[]; invalid: string[]; repeated: number } {
  const seen = new Set<string>()
  const valid: string[] = []
  const invalid: string[] = []
  let repeated = 0
  for (const part of text.split(/[\s,;]+/)) {
    const email = part.trim()
    if (!email) continue
    if (seen.has(email.toLowerCase())) repeated++
    else {
      seen.add(email.toLowerCase())
      ;(EMAIL_RE.test(email) ? valid : invalid).push(email)
    }
  }
  return { valid, invalid, repeated }
}

export interface Recipients {
  mode: RecipientMode
  /** Lead ids or addresses, according to the mode: one for each address that will be emailed. */
  items: string[]
  /** The addresses behind them, in the same order. */
  addresses: string[]
  /** Left out because another recipient has the same address. */
  repeated: number
  /** Left out because the address isn't a usable one. */
  invalid: string[]
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/**
 * One entry per address, always in the same order however they were chosen: sending the same people again has to make
 * exactly the same batches, because each batch's key is reused.
 *
 * One per address because the server only removes repeats inside one request, so with more than 500 recipients the
 * same address could otherwise be emailed twice.
 */
export function recipientsOf(mode: RecipientMode, picked: Iterable<PickedLead>, typed: string): Recipients {
  if (mode === 'emails') {
    const { valid, invalid, repeated } = parseEmails(typed)
    valid.sort((a, b) => byText(a.toLowerCase(), b.toLowerCase()))
    return { mode, items: valid, addresses: valid, repeated, invalid }
  }
  const seen = new Set<string>()
  const result: Recipients = { mode, items: [], addresses: [], repeated: 0, invalid: [] }
  for (const lead of [...picked].sort((a, b) => byText(a.id, b.id))) {
    const email = lead.email.trim()
    if (!usableEmail(email)) result.invalid.push(email)
    else if (seen.has(email.toLowerCase())) result.repeated++
    else {
      seen.add(email.toLowerCase())
      result.items.push(lead.id)
      result.addresses.push(email)
    }
  }
  return result
}

export function batchesOf<T>(items: T[]): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += BATCH_SIZE) out.push(items.slice(i, i + BATCH_SIZE))
  return out
}

export interface PlannedBatch {
  /** From openBulkSend, which keeps it across failures so that nobody is emailed twice. */
  key: string
  items: string[]
  /** Set once the server has accepted the batch. */
  id: string | null
}

/** `keys` has one entry for each batch. */
export const planOf = (items: string[], keys: string[]): PlannedBatch[] => batchesOf(items).map((part, i) => ({ key: keys[i], items: part, id: null }))

/**
 * Hands over, one after another, every batch the server hasn't accepted yet. Marks each accepted one on the plan and
 * stops at the first failure.
 */
export async function queueRemaining(
  plan: PlannedBatch[],
  send: (batch: PlannedBatch) => Promise<{ id: string }>,
  onProgress: (accepted: number) => void,
): Promise<{ index: number; error: unknown } | null> {
  for (let index = 0; index < plan.length; index++) {
    const batch = plan[index]
    if (batch.id !== null) continue
    try {
      batch.id = (await send(batch)).id
    } catch (error) {
      return { index, error }
    }
    onProgress(plan.filter((b) => b.id !== null).length)
  }
  return null
}
