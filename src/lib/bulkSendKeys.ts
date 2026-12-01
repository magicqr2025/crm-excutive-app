// Stops a bulk email going out twice.
//
// Every send-bulk request carries a key, and the server answers a repeated key with the batch it already has instead
// of sending again. When a request gets no clear answer, the emails may already be on their way, so the retry has to
// carry the same key. The keys of a send are therefore kept (also across closing the form or reloading) until the
// server has confirmed all of it.

const STORAGE_KEY = 'bulk-email-unconfirmed'
const KEEP_MS = 24 * 60 * 60 * 1000

export interface BulkSend {
  /** Who is sending: the business and the user. */
  owner: string
  mappingId: string
  leadIds: string[]
  emails: string[]
}

interface Saved {
  owner: string
  keys: string[]
  /** The server may have part or all of this send. */
  unsure: boolean
  /** "I've checked" was pressed: stop warning, but keep the keys. */
  seen?: boolean
  at: number
}

type Store = Record<string, Saved>

/** Used only while the browser's storage isn't working. */
let memory: Store = {}
let storageFailed = false

function read(now: number): Store {
  let store = memory
  if (!storageFailed) {
    try {
      store = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Store
    } catch {
      // Keep what is in memory.
    }
  }
  return Object.fromEntries(Object.entries(store).filter(([, saved]) => now - saved.at < KEEP_MS))
}

function write(store: Store) {
  memory = store
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
    storageFailed = false
  } catch {
    storageFailed = true
    // The memory copy still covers this visit.
  }
}

/** A short fingerprint (cyrb53), so that no addresses are written to storage. */
function fingerprint(text: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    a = Math.imul(a ^ code, 2654435761)
    b = Math.imul(b ^ code, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

/** The same template to the same people, in whatever order they were chosen. */
function signatureOf({ owner, mappingId, leadIds, emails }: BulkSend): string {
  return fingerprint(JSON.stringify([owner, mappingId, [...leadIds].sort(), emails.map((e) => e.toLowerCase()).sort()]))
}

/**
 * The keys to send with, one for each batch. The same send gets the same keys until `confirm` or `refused`. Call
 * before the first request, so the keys are already kept if the page goes away.
 */
export function openBulkSend(send: BulkSend, batchCount = 1, now = Date.now()) {
  const signature = signatureOf(send)
  const store = read(now)
  let saved = store[signature]
  if (!saved || saved.keys.length !== batchCount) {
    saved = { owner: send.owner, keys: Array.from({ length: batchCount }, () => crypto.randomUUID()), unsure: false, at: now }
    write({ ...store, [signature]: saved })
  }
  const update = (change: (current: Store) => void) => {
    const current = read(Date.now())
    change(current)
    write(current)
  }
  const forget = () => update((current) => delete current[signature])
  return {
    keys: saved.keys,
    /** The server has the whole send. Sending the same again later is then a new email. */
    confirm: forget,
    /** A request failed. `somethingAccepted`: an earlier batch of this send got through. */
    failed(error: unknown, somethingAccepted = false) {
      const known = read(Date.now())[signature]
      // A plain refusal with nothing before it means the server has nothing.
      if (isRefusal(error) && !somethingAccepted && !known?.unsure) return forget()
      update((current) => {
        current[signature] = { owner: send.owner, keys: saved.keys, unsure: true, at: Date.now() }
      })
    },
  }
}

/** The server clearly said no. A timeout (408) or "already submitted" (409) doesn't tell. */
function isRefusal(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status
  return typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 409
}

/** Whether the server answered with a batch it already had. */
export const wasAlreadySent = (result: object) => (result as { duplicate?: unknown }).duplicate === true

export const hasUnconfirmedSend = (owner: string, now = Date.now()) => Object.values(read(now)).some((s) => s.owner === owner && s.unsure && !s.seen)

/** Hides the warning. The keys stay, so repeating that send is still safe. */
export function dismissUnconfirmedWarning(owner: string, now = Date.now()) {
  const store = read(now)
  for (const saved of Object.values(store)) if (saved.owner === owner) saved.seen = true
  write(store)
}
