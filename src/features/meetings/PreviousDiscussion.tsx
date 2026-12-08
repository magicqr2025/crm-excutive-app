import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { useMeetingBackground } from '@/api/queries'
import { formatMeetingWhen } from './meetingUi'

const FIRST_SHOWN = 3

// Timeline entries carry their kind as a prefix; it is shown as a tag instead.
const PREFIXES: [string, string][] = [
  ['Discussion updated: ', 'Discussion'],
  ['Follow-up discussion: ', 'Follow-up'],
  ['Follow-up completed: ', 'Follow-up'],
]

function written(note: { id: string; content: string; created_at: string }) {
  const match = note.id.startsWith('d') ? PREFIXES.find(([prefix]) => note.content.startsWith(prefix)) : undefined
  return {
    id: note.id,
    text: match ? note.content.slice(match[0].length) : note.content,
    tag: match ? match[1] : note.id.startsWith('d') ? 'Discussion' : 'Note',
    when: note.created_at,
    who: '',
  }
}

/** What was discussed with this customer before, for whoever takes an open meeting. Read-only. */
export function PreviousDiscussion({ meetingId }: { meetingId: string }) {
  const { data } = useMeetingBackground(meetingId)
  const [picked, setPicked] = useState<'meetings' | 'notes' | null>(null)
  const [showAll, setShowAll] = useState(false)
  // Not allowed to read it (or still loading): show nothing.
  if (!data) return null

  const tabs = [
    {
      key: 'meetings' as const,
      label: 'Meetings',
      items: data.meetings.map((m) => ({
        id: m.id,
        text: m.meeting_summary || 'No discussion was recorded.',
        tag: 'Meeting',
        when: m.meeting_time,
        who: m.attendees.join(', '),
      })),
    },
    { key: 'notes' as const, label: 'Notes & discussions', items: data.notes.map(written) },
  ]
  // Opens on the first tab that has something in it.
  const active = tabs.find((t) => t.key === picked) ?? tabs.find((t) => t.items.length > 0) ?? tabs[0]
  const shown = showAll ? active.items : active.items.slice(0, FIRST_SHOWN)

  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]">
      <h2 className="text-[14px] font-semibold text-[var(--text-h)]">Previous discussion</h2>
      <div className="mt-2 flex gap-4 border-b border-[var(--border)]">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={t.key === active.key}
            onClick={() => {
              setPicked(t.key)
              setShowAll(false)
            }}
            className={`-mb-px min-h-11 border-b-2 text-[13px] font-medium ${
              t.key === active.key ? 'border-[var(--accent-strong)] text-[var(--accent-strong)]' : 'border-transparent text-[var(--text-muted)]'
            }`}
          >
            {t.label} ({t.items.length})
          </button>
        ))}
      </div>

      {active.items.length === 0 ? (
        <p className="mt-3 text-[13px] text-[var(--text-muted)]">Nothing recorded yet.</p>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {shown.map((item) => (
            <li key={item.id} className="py-3">
              <p className="whitespace-pre-wrap break-words text-[13.5px] text-[var(--text-h)]">{item.text}</p>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-[var(--text-muted)]">
                <span className="flex flex-wrap items-center gap-2">
                  <Badge tone="info">{item.tag}</Badge>
                  {item.who}
                </span>
                <span className="tabular-nums">{formatMeetingWhen(item.when)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {active.items.length > FIRST_SHOWN && (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="min-h-11 w-full text-[13px] font-medium text-[var(--accent-strong)]">
          {showAll ? 'Show less' : `Show all ${active.items.length}`}
        </button>
      )}
    </section>
  )
}
