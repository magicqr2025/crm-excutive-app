import { useState } from 'react'
import { Check, Users } from 'lucide-react'
import type { HostChoice, LinkDetails } from '@/api/linkEditorApi'
import { Input } from '@/components/ui/Input'
import { Segmented } from '@/features/broadcast/create/Segmented'
import { Section } from '@/features/team/teamParts'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { cn } from '@/lib/utils'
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
    <Section title="Who takes the meetings" hint="One person hosts every booking. With a team, a booking waits until one of them takes it; the first gets the meeting and the lead." icon={<Users size={19} />}>
      <Segmented
        label="One person or a team"
        value={draft.teamMode ? 'team' : 'one'}
        onChange={(value) => onChange({ teamMode: value === 'team' })}
        options={[
          { value: 'one', label: 'One person' },
          { value: 'team', label: 'A team' },
        ]}
      />

      {/* A new link can be made for someone else (team or not); an existing one-person link can be handed over. */}
      {(!existing || !draft.teamMode) && (
        <div>
          <ChoiceField
            label={existing ? 'Host' : 'Create this link for'}
            value={draft.hostId}
            onChange={(hostId) => onChange({ hostId })}
            options={[
              ...(!existing ? [{ value: '', label: 'Myself' }] : []),
              ...(existing && !currentListed ? [{ value: existing.host_user_id, label: `${existing.host_username ?? 'Current host'} (current)` }] : []),
              ...hosts.map((h) => ({ value: h.user_id, label: `${h.name}${h.user_id === existing?.host_user_id ? ' (current)' : ''}` })),
            ]}
          />
          <p className="mt-1 text-[12px] text-[var(--text-muted)]">{existing ? 'Who gets new bookings from this link.' : "The booking address and meetings use this person's name."}</p>
        </div>
      )}
      {switched && (
        <p className="rounded-xl bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
          New bookings will go to {hostName(draft.hostId)}. Meetings already booked stay with the current host, and links already shared keep working.
        </p>
      )}

      {draft.teamMode && (
        <div className="space-y-2">
          <p className="text-[13px] font-medium text-[var(--text-h)]">Team ({draft.teamIds.length - unavailable.length} picked)</p>
          {hosts.length > 6 && <Input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} placeholder="Search staff…" aria-label="Search staff" className="h-11 rounded-xl" />}
          <ul className="max-h-64 space-y-1.5 overflow-y-auto">
            {visible.length === 0 && <li className="px-3 py-3 text-[13px] text-[var(--text-muted)]">No staff found.</li>}
            {visible.map((h) => {
              const picked = draft.teamIds.includes(h.user_id)
              return (
                <li key={h.user_id}>
                  <label className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)]', picked ? 'border-[var(--accent-border)] bg-[var(--accent-bg)]' : 'border-[var(--border)]')}>
                    <input type="checkbox" checked={picked} onChange={() => toggle(h.user_id)} className="sr-only" />
                    <span aria-hidden className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold', picked ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface-hover)] text-[var(--text-muted)]')}>
                      {picked ? <Check size={16} /> : h.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 truncate text-[14px] font-medium text-[var(--text-h)]">
                      {h.name}
                      {h.is_admin ? ' (admin)' : ''}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          {unavailable.length > 0 && (
            <p className="rounded-xl bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
              {unavailable.length} person on this team is no longer available. Changing the team removes them.
            </p>
          )}
          <p className="text-[12px] text-[var(--text-muted)]">Everyone uses this link's hours. A lead who already belongs to someone keeps that person.</p>
        </div>
      )}
    </Section>
  )
}
