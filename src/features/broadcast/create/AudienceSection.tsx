import { useState } from 'react'
import { AlertTriangle, Tag, Users } from 'lucide-react'
import type { AudiencePreview } from '@/api/broadcastsApi'
import { useLabels } from '@/api/queries'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Input'
import { chipClass } from '@/features/reports/reportStyles'
import { Section, ToggleRow } from '@/features/team/teamParts'
import { SELECT_CLASSES } from '@/features/team/teamUtils'
import { COUNTRIES, MAX_RECIPIENTS, reachesEveryone, RECENT_DAYS, splitTags, type CampaignConfig } from './campaignDraft'

interface AudienceSectionProps {
  config: CampaignConfig
  onChange: (patch: Partial<CampaignConfig>) => void
  audience: AudiencePreview | undefined
  counting: boolean
  failed: boolean
}

export function AudienceSection({ config, onChange, audience, counting, failed }: AudienceSectionProps) {
  const session = config.audienceType === 'session'

  return (
    <Section title="Audience" hint="Who receives it. It is worked out again at the moment of sending.">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Audience type">
        <button type="button" aria-pressed={!session} onClick={() => onChange({ audienceType: 'any' })} className={chipClass(!session)}>
          Any contact
        </button>
        <button type="button" aria-pressed={session} onClick={() => onChange({ audienceType: 'session' })} className={chipClass(session)}>
          Active chats
        </button>
      </div>
      {session && (
        <Field label="Wrote to you within (hours)" hint="Up to 168. Over 24 hours, only a template can be sent.">
          <Input type="number" inputMode="numeric" min={1} max={168} value={config.sessionWindowHours ?? ''} onChange={(e) => onChange({ sessionWindowHours: e.target.value === '' ? undefined : Number(e.target.value) })} className="h-11" />
        </Field>
      )}

      <LabelPicker title="Include labels" hint="Anyone with at least one of these." value={config.includeLabelIds} onChange={(includeLabelIds) => onChange({ includeLabelIds })} />
      <LabelPicker title="Exclude labels" hint="Nobody with any of these." value={config.excludeLabelIds} onChange={(excludeLabelIds) => onChange({ excludeLabelIds })} />
      <Field label="Country">
        <select value={config.country} onChange={(e) => onChange({ country: e.target.value })} className={`${SELECT_CLASSES} h-11 w-full`}>
          <option value="">Any country</option>
          {[...new Set([...COUNTRIES, ...(config.country ? [config.country] : [])])].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Field>
      <div className="rounded-xl ring-1 ring-[var(--border)]">
        <ToggleRow title={`Only contacts added in the last ${RECENT_DAYS} days`} text="Leave off to include older contacts." checked={config.useRecentSubscribers} onChange={(useRecentSubscribers) => onChange({ useRecentSubscribers })} />
      </div>

      <div className="rounded-2xl bg-[var(--accent-bg)] px-4 py-3" aria-live="polite">
        {counting ? (
          <p className="text-[13.5px] text-[var(--text-h)]">Counting contacts…</p>
        ) : failed || !audience ? (
          <p className="text-[13.5px] text-[var(--error)]">Couldn't count the contacts. Change a filter to try again.</p>
        ) : (
          <>
            <p className="flex items-center gap-2 text-[var(--text-h)]">
              <Users size={18} aria-hidden />
              <span className="text-[22px] font-semibold tabular-nums">{audience.recipients.toLocaleString()}</span>
              <span className="text-[13.5px]">recipient{audience.recipients === 1 ? '' : 's'}</span>
            </p>
            <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
              {[
                audience.optedOut > 0 && `${audience.optedOut} skipped: replied STOP`,
                audience.invalidPhone > 0 && `${audience.invalidPhone} without a usable number`,
                session && audience.outsideWindow > 0 && `${audience.outsideWindow} haven't written recently enough`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {audience.recipients > MAX_RECIPIENTS && <p className="mt-1 text-[12.5px] font-medium text-[var(--error)]">A campaign can reach at most {MAX_RECIPIENTS.toLocaleString()}. Narrow it with labels or country.</p>}
          </>
        )}
      </div>
      {reachesEveryone(config) && (
        <p className="flex items-start gap-2 rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
          <AlertTriangle size={14} className="mt-0.5 shrink-0 text-[var(--warning)]" aria-hidden />
          No filter is set, so this goes to every contact that can be messaged.
        </p>
      )}
    </Section>
  )
}

/** Labels are saved by name, comma separated, as the admin web app saves them. */
function LabelPicker({ title, hint, value, onChange }: { title: string; hint: string; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const { data: labels = [], isLoading, isError } = useLabels()
  const selected = splitTags(value)
  // A saved name that no longer exists stays listed, so it can be unticked.
  const names = [...new Set([...labels.map((l) => l.name), ...selected])]
  const term = search.trim().toLowerCase()
  const visible = names.filter((n) => !term || n.toLowerCase().includes(term))
  const toggle = (name: string) => onChange((selected.includes(name) ? selected.filter((n) => n !== name) : [...selected, name]).join(', '))

  return (
    <div className="space-y-1.5">
      <p className="text-[13px] font-medium text-[var(--text-h)]">{title}</p>
      <Button type="button" variant="secondary" className="h-auto min-h-11 w-full justify-start gap-2 whitespace-normal py-2 text-left" onClick={() => setOpen(true)}>
        <Tag size={15} className="shrink-0" />
        <span className="min-w-0 break-words">{selected.length ? selected.join(', ') : 'No filter'}</span>
      </Button>
      <p className="text-[12px] text-[var(--text-muted)]">{hint}</p>
      {open && (
        <Dialog open onClose={() => setOpen(false)}>
          <Dialog.Header>
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.CloseButton onClose={() => setOpen(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-2">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search labels…" aria-label="Search labels" className="h-11" />
            {isError && <p className="text-[13px] text-[var(--error)]">Couldn't load the labels.</p>}
            <ul className="rounded-xl ring-1 ring-[var(--border)]">
              {visible.length === 0 && <li className="px-3 py-3 text-[13px] text-[var(--text-muted)]">{isLoading ? 'Loading…' : 'No labels found.'}</li>}
              {visible.map((name) => (
                <li key={name}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-[var(--surface-hover)]">
                    <input type="checkbox" checked={selected.includes(name)} onChange={() => toggle(name)} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
                    <span className="min-w-0 break-words text-[14px] text-[var(--text-h)]">{name}</span>
                  </label>
                </li>
              ))}
            </ul>
          </Dialog.Body>
          <Dialog.Footer>
            <Button type="button" variant="secondary" className="mr-auto" onClick={() => onChange('')} disabled={selected.length === 0}>
              Clear
            </Button>
            <Button type="button" onClick={() => setOpen(false)}>
              Done
            </Button>
          </Dialog.Footer>
        </Dialog>
      )}
    </div>
  )
}
