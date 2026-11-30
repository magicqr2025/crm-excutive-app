import { useState } from 'react'
import type { HostChoice, LinkDetails } from '@/api/linkEditorApi'
import { Field, Input } from '@/components/ui/Input'
import { chipClass } from '@/features/reports/reportStyles'
import { Section } from '@/features/team/teamParts'
import { SELECT_CLASSES } from '@/features/team/teamUtils'
import type { LinkDraft } from './linkForm'

interface LinkPeopleProps {
  draft: LinkDraft
  existing: LinkDetails | null
  hosts: HostChoice[]
  onChange: (patch: Partial<LinkDraft>) => void
}

/** Who takes the meetings: one person, or a team where the first to take a booking hosts it. */
export function LinkPeople({ draft, existing, hosts, onChange }: LinkPeopleProps) {
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const visible = hosts.filter((h) => !term || h.name.toLowerCase().includes(term))
  // The server refuses a team naming anyone who is no longer active staff.
  const unavailable = draft.teamIds.filter((id) => !hosts.some((h) => h.user_id === id))
  const toggle = (id: string) => {
    const listed = draft.teamIds.filter((x) => hosts.some((h) => h.user_id === x))
    onChange({ teamIds: listed.includes(id) ? listed.filter((x) => x !== id) : [...listed, id] })
  }

  const currentListed = hosts.some((h) => h.user_id === existing?.host_user_id)
  const hostName = (id: string) => hosts.find((h) => h.user_id === id)?.name ?? 'the new host'
  const switched = Boolean(existing) && !draft.teamMode && draft.hostId !== existing!.host_user_id

  return (
    <Section title="Who takes the meetings" hint="One person hosts every booking. With a team, a booking waits until one of them takes it; the first gets the meeting and the lead.">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="One person or a team">
        <button type="button" aria-pressed={!draft.teamMode} onClick={() => onChange({ teamMode: false })} className={chipClass(!draft.teamMode)}>
          One person
        </button>
        <button type="button" aria-pressed={draft.teamMode} onClick={() => onChange({ teamMode: true })} className={chipClass(draft.teamMode)}>
          A team
        </button>
      </div>

      {/* A new link can be made for someone else (team or not); an existing one-person link can be handed over. */}
      {(!existing || !draft.teamMode) && (
        <Field label={existing ? 'Host' : 'Create this link for'} hint={existing ? 'Who gets new bookings from this link.' : "The booking address and meetings use this person's name."}>
          <select value={draft.hostId} onChange={(e) => onChange({ hostId: e.target.value })} className={`${SELECT_CLASSES} h-11 w-full`}>
            {!existing && <option value="">Myself</option>}
            {existing && !currentListed && <option value={existing.host_user_id}>{existing.host_username ?? 'Current host'} (current)</option>}
            {hosts.map((h) => (
              <option key={h.user_id} value={h.user_id}>
                {h.name}
                {h.user_id === existing?.host_user_id ? ' (current)' : ''}
              </option>
            ))}
          </select>
        </Field>
      )}
      {switched && (
        <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
          New bookings will go to {hostName(draft.hostId)}. Meetings already booked stay with the current host, and links already shared keep working.
        </p>
      )}

      {draft.teamMode && (
        <div className="space-y-2">
          <p className="text-[13px] font-medium text-[var(--text-h)]">Team ({draft.teamIds.length - unavailable.length} picked)</p>
          {hosts.length > 6 && <Input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} placeholder="Search staff…" aria-label="Search staff" className="h-11" />}
          <ul className="max-h-64 overflow-y-auto rounded-xl ring-1 ring-[var(--border)]">
            {visible.length === 0 && <li className="px-3 py-3 text-[13px] text-[var(--text-muted)]">No staff found.</li>}
            {visible.map((h) => (
              <li key={h.user_id}>
                <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-[var(--surface-hover)]">
                  <input type="checkbox" checked={draft.teamIds.includes(h.user_id)} onChange={() => toggle(h.user_id)} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
                  <span className="min-w-0 truncate text-[14px] text-[var(--text-h)]">
                    {h.name}
                    {h.is_admin ? ' (admin)' : ''}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {unavailable.length > 0 && (
            <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
              {unavailable.length} person on this team is no longer available. Changing the team removes them.
            </p>
          )}
          <p className="text-[12px] text-[var(--text-muted)]">Everyone uses this link's hours. A lead who already belongs to someone keeps that person.</p>
        </div>
      )}
    </Section>
  )
}
