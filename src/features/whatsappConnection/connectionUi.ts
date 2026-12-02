import type { ConnectionCheck, DisconnectImpact, OptOutSettings, SaveOptOut } from '@/api/whatsappConnectionApi'

// ---- Disconnect: a slow, cancellable countdown ----

export const COUNTDOWN_MS = 2 * 60 * 1000
/** Past the deadline by more than this means the screen was asleep or in the background: it must not fire. */
export const AWAY_MS = 15_000
export const CONFIRM_WORD = 'DISCONNECT'

export type Tick = { kind: 'counting'; remainingMs: number } | { kind: 'fire' } | { kind: 'away' }

/**
 * What a tick of the countdown means. The time is read from a fixed deadline, not counted down, so a throttled tab
 * can't stretch it. If the deadline passed a while ago, the person was not looking, so it is cancelled, not run.
 */
export function tick(deadline: number, now: number): Tick {
  const left = deadline - now
  if (left > 0) return { kind: 'counting', remainingMs: left }
  return now - deadline > AWAY_MS ? { kind: 'away' } : { kind: 'fire' }
}

export const clock = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export const typedOk = (typed: string) => typed.trim().toUpperCase() === CONFIRM_WORD

const plural = (count: number, noun: string) => `${count.toLocaleString()} ${noun}${count === 1 ? '' : 's'}`

/** What stops working, in plain words. `bad` rows have something that will actually break. */
export function impactRows(i: DisconnectImpact): { title: string; detail: string; bad: boolean }[] {
  return [
    { title: 'Live messaging', detail: 'Customers can no longer be messaged and their new messages are not received. The number is also released from WhatsApp Cloud API on Meta.', bad: true },
    { title: 'Chats and history', detail: `${plural(i.conversations, 'conversation')} and ${plural(i.messages, 'message')} stay stored but can't be replied to.`, bad: i.conversations > 0 },
    { title: 'Photos, files and voice notes', detail: `${plural(i.mediaMessages, 'WhatsApp-hosted attachment')} can no longer be opened in chats.`, bad: i.mediaMessages > 0 },
    { title: 'Broadcasts', detail: `${plural(i.activeBroadcasts, 'scheduled or running campaign')} will fail (${plural(i.totalBroadcasts, 'campaign')} in total).`, bad: i.activeBroadcasts > 0 },
    { title: 'Sequences', detail: `${plural(i.activeSequences, 'active sequence')} stop sending to ${plural(i.activeEnrollments, 'enrolled contact')}.`, bad: i.activeSequences + i.activeEnrollments > 0 },
    { title: 'Keyword replies and bot flows', detail: `${plural(i.keywordReplies, 'flow')} can no longer answer customers.`, bad: i.keywordReplies > 0 },
    { title: 'Message templates', detail: `${plural(i.templates, 'template')} can't be synced or sent until a number is connected again.`, bad: i.templates > 0 },
  ]
}

// ---- Check with Meta ----

const QUALITY: Record<string, string> = { GREEN: 'High', YELLOW: 'Medium', RED: 'Low', UNKNOWN: 'Not rated yet' }

export const qualityText = (q: string | null | undefined) => (q ? (QUALITY[q.toUpperCase()] ?? q) : 'Not rated yet')

export function limitText(limit: { tier: string | null; perDay: number | null; unlimited: boolean } | undefined): string {
  if (!limit) return 'Not reported'
  if (limit.unlimited) return 'No daily limit'
  return limit.perDay ? `${limit.perDay.toLocaleString()} customers a day` : 'Not reported'
}

/** A status word from Meta, as plain text: "PENDING_REVIEW" -> "Pending review". */
export const humanize = (value: string | null | undefined) => (value ? value.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : 'Not reported')

/** Things that need attention, found in what Meta says. */
export function checkWarnings(c: ConnectionCheck): string[] {
  const out: string[] = []
  if (c.errors.phone) out.push(`The number couldn't be read from Meta: ${c.errors.phone}`)
  if (c.errors.waba) out.push(`The WhatsApp account couldn't be read from Meta: ${c.errors.waba}`)
  if (c.webhook.subscribed === false) out.push('Meta is not sending new messages to the CRM (webhook not subscribed). Customers’ messages will not arrive.')
  if (c.phone?.canSendMessage && !['AVAILABLE', 'APPROVED'].includes(c.phone.canSendMessage.toUpperCase())) out.push(`Meta says this number may not be able to send messages (${humanize(c.phone.canSendMessage)}).`)
  if (c.phone?.nameStatus && ['DECLINED', 'REJECTED', 'NON_EXISTS'].includes(c.phone.nameStatus.toUpperCase())) out.push('The display name was not approved by Meta, so the number can’t send messages. Check it in Meta Business Manager.')
  if (c.phone?.qualityRating?.toUpperCase() === 'RED') out.push('The number’s quality rating is low. Meta may limit it.')
  return out
}

// ---- Reply STOP to unsubscribe ----

export const WORD_MAX = 40
export const WORDS_MAX = 20
export const MESSAGE_MAX = 1000

/** Capitals and spacing don't matter to the server, so words are kept in one form. */
export const normalizeWord = (word: string) => word.replace(/\s+/g, ' ').trim().toUpperCase()

export interface OptOutDraft {
  enabled: boolean
  stopWords: string[]
  startWords: string[]
  outMessage: string
  inMessage: string
}

export const draftFromSettings = (s: OptOutSettings): OptOutDraft => ({
  enabled: s.enabled,
  stopWords: s.stop_words,
  startWords: s.start_words,
  outMessage: s.opt_out_message ?? s.default_opt_out_message,
  inMessage: s.opt_in_message ?? s.default_opt_in_message,
})

/** A message left empty or unchanged from the built-in one keeps following the built-in one. */
export function optOutPayload(draft: OptOutDraft, saved: OptOutSettings): SaveOptOut {
  const keep = (text: string, fallback: string) => (text.trim() && text.trim() !== fallback ? text.trim() : null)
  return {
    enabled: draft.enabled,
    stop_words: draft.stopWords,
    start_words: draft.startWords,
    opt_out_message: keep(draft.outMessage, saved.default_opt_out_message),
    opt_in_message: keep(draft.inMessage, saved.default_opt_in_message),
  }
}

/** Why a word can't be added, or null. */
export function wordProblem(word: string, own: string[], other: string[], ownIsStop: boolean): string | null {
  const w = normalizeWord(word)
  if (!w) return null
  if (w.length > WORD_MAX) return `A word can be at most ${WORD_MAX} characters.`
  if (own.includes(w)) return null
  if (own.length >= WORDS_MAX) return `At most ${WORDS_MAX} words.`
  if (other.includes(w)) return `“${w}” is already a ${ownIsStop ? 'start' : 'stop'} word.`
  return null
}

export function draftProblem(d: OptOutDraft): string | null {
  if (d.enabled && d.stopWords.length === 0) return 'Add at least one stop word, or switch this off.'
  if (d.outMessage.length > MESSAGE_MAX || d.inMessage.length > MESSAGE_MAX) return `A message can be at most ${MESSAGE_MAX} characters.`
  return null
}

/** What changes for customers, for the confirm box. */
export function optOutChanges(before: OptOutDraft, after: OptOutDraft): string[] {
  const lines: string[] = []
  if (before.enabled !== after.enabled) lines.push(after.enabled ? 'Customers who reply with a stop word will be unsubscribed and stop getting broadcasts, sequences and bot messages.' : 'Stop and start words become normal messages. Anyone already unsubscribed stays unsubscribed.')
  if (JSON.stringify(before.stopWords) !== JSON.stringify(after.stopWords)) lines.push(`Stop words: ${after.stopWords.join(', ') || 'none'}.`)
  if (JSON.stringify(before.startWords) !== JSON.stringify(after.startWords)) lines.push(`Start words: ${after.startWords.join(', ') || 'none'}.`)
  if (before.outMessage !== after.outMessage) lines.push('The message sent when someone unsubscribes changes.')
  if (before.inMessage !== after.inMessage) lines.push('The message sent when someone subscribes again changes.')
  return lines
}
