import { useState } from 'react'
import { AlertTriangle, Plus, Tag, UsersRound, Users, type LucideIcon } from 'lucide-react'
import type { AudiencePreview } from '@/api/broadcastsApi'
import { addLabels, createGroup } from '@/api/leadSetupApi'
import { PALETTE } from '@/features/leadSetup/palette'
import { useContactGroups, useLabels } from '@/api/queries'
import { useToast } from '@/components/ui/useToast'
import { useCan } from '@/store/useAuthStore'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { Section, ToggleRow } from '@/features/team/teamParts'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { COUNTRIES, MAX_RECIPIENTS, reachesEveryone, RECENT_DAYS, splitTags, type CampaignConfig } from './campaignDraft'
import { Segmented } from './Segmented'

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
    <Section icon={<Users size={18} />} title="Audience" hint="Who receives it. It is worked out again at the moment of sending.">
      <Segmented
        label="Audience type"
        value={session ? 'session' : 'any'}
        options={[
          { value: 'any', label: 'Any contact' },
          { value: 'session', label: 'Active chats' },
        ]}
        onChange={(audienceType) => onChange({ audienceType })}
      />
      {session && (
        <HoursPicker value={config.sessionWindowHours} onChange={(sessionWindowHours) => onChange({ sessionWindowHours })} />
      )}

      <LabelPicker title="Include labels" hint="Anyone with at least one of these." value={config.includeLabelIds} onChange={(includeLabelIds) => onChange({ includeLabelIds })} />
      <LabelPicker title="Exclude labels" hint="Nobody with any of these." value={config.excludeLabelIds} onChange={(excludeLabelIds) => onChange({ excludeLabelIds })} />
      <GroupPicker title="Include groups" empty="Any group" value={config.includeGroupIds ?? []} onChange={(includeGroupIds) => onChange({ includeGroupIds })} />
      <GroupPicker title="Exclude groups" empty="No group excluded" value={config.excludeGroupIds ?? []} onChange={(excludeGroupIds) => onChange({ excludeGroupIds })} />
      <ChoiceField
        label="Country"
        value={config.country}
        options={[{ value: '', label: 'Any country' }, ...[...new Set([...COUNTRIES, ...(config.country ? [config.country] : [])])].map((c) => ({ value: c, label: c }))]}
        onChange={(country) => onChange({ country })}
      />
      <div className="rounded-2xl ring-1 ring-[var(--border)]">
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

const FIXED_HOURS = [24, 48, 72]

/** The usual windows as buttons; anything else is typed under Custom. */
function HoursPicker({ value, onChange }: { value: number | undefined; onChange: (hours: number | undefined) => void }) {
  const [typing, setTyping] = useState(false)
  const custom = typing || value === undefined || !FIXED_HOURS.includes(value)

  return (
    <div className="space-y-1.5">
      <p className="text-[13px] font-medium text-[var(--text-h)]">Wrote to you within</p>
      <Segmented
        label="Wrote to you within"
        value={custom ? 'custom' : String(value)}
        options={[...FIXED_HOURS.map((h) => ({ value: String(h), label: `${h}h` })), { value: 'custom', label: 'Custom' }]}
        onChange={(next) => {
          setTyping(next === 'custom')
          if (next !== 'custom') onChange(Number(next))
        }}
      />
      {custom && (
        <Input type="number" inputMode="numeric" min={1} max={168} aria-label="Hours" placeholder="Hours, up to 168" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} className="h-11 rounded-2xl" />
      )}
      <p className="text-[12px] text-[var(--text-muted)]">Over 24 hours, only a template can be sent.</p>
    </div>
  )
}

/** Labels are saved by name, comma separated, as the admin web app saves them. */
function LabelPicker({ title, hint, value, onChange }: { title: string; hint: string; value: string; onChange: (value: string) => void }) {
  const client = useQueryClient()
  const { data: labels = [], isLoading, isError } = useLabels()
  const selected = splitTags(value)
  // A saved name that no longer exists stays listed, so it can be unticked.
  const names = [...new Set([...labels.map((l) => l.name), ...selected])]
  return (
    <Picker
      noun="label"
      icon={Tag}
      title={title}
      hint={hint}
      empty="No filter"
      options={names.map((n) => ({ value: n, label: n }))}
      selected={selected}
      onChange={(next) => onChange(next.join(', '))}
      loading={isLoading}
      failed={isError}
      // Commas separate the stored names, so none inside one.
      onCreate={async (name) => {
        const clean = name.replace(/,/g, ' ').trim()
        const [made] = await addLabels([clean])
        await client.invalidateQueries({ queryKey: ['labels'] })
        return made?.name ?? clean
      }}
    />
  )
}

function GroupPicker({ title, empty, value, onChange }: { title: string; empty: string; value: string[]; onChange: (value: string[]) => void }) {
  const client = useQueryClient()
  const { data: groups = [], isLoading, isError } = useContactGroups()
  const canAdd = useCan('contact_groups', 'add')
  const options = groups.map((g) => ({ value: String(g.id), label: g.name }))
  return (
    <Picker
      noun="group"
      icon={UsersRound}
      title={title}
      empty={empty}
      options={[...options, ...value.filter((v) => !options.some((o) => o.value === v)).map((v) => ({ value: v, label: 'Unavailable group' }))]}
      selected={value}
      onChange={onChange}
      loading={isLoading}
      failed={isError}
      onCreate={
        canAdd
          ? async (name) => {
              const made = await createGroup({ name, description: null, color: PALETTE[3] })
              await client.invalidateQueries({ queryKey: ['contact-groups'] })
              return String(made.id)
            }
          : undefined
      }
    />
  )
}

interface PickerProps {
  noun: 'label' | 'group'
  icon: LucideIcon
  title: string
  hint?: string
  empty: string
  options: { value: string; label: string }[]
  selected: string[]
  onChange: (selected: string[]) => void
  loading: boolean
  failed: boolean
  /** Adds a new one by name and gives back its value. */
  onCreate?: (name: string) => Promise<string>
}

/** A button showing what is picked; tapping it lists everything with tick boxes. */
function Picker({ noun, icon: Icon, title, hint, empty, options, selected, onChange, loading, failed, onCreate }: PickerProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const { show } = useToast()
  const term = search.trim().toLowerCase()
  const visible = options.filter((o) => !term || o.label.toLowerCase().includes(term))
  const toggle = (v: string) => onChange(selected.includes(v) ? selected.filter((s) => s !== v) : [...selected, v])
  const create = useMutation({
    mutationFn: (name: string) => onCreate!(name),
    onSuccess: (made) => {
      if (!selected.includes(made)) onChange([...selected, made])
      setSearch('')
    },
    onError: (e) => show({ title: e instanceof Error ? e.message : `Could not add the ${noun}`, tone: 'error' }),
  })
  const isNew = Boolean(onCreate && term && !options.some((o) => o.label.toLowerCase() === term))

  return (
    <div className="space-y-1">
      <p className="text-[13px] font-medium text-[var(--text-h)]">{title}</p>
      <Button type="button" variant="secondary" className="h-auto min-h-11 w-full justify-start gap-2 whitespace-normal rounded-2xl py-2 text-left" onClick={() => setOpen(true)}>
        <Icon size={15} className="shrink-0" />
        <span className="min-w-0 break-words">{selected.length ? options.filter((o) => selected.includes(o.value)).map((o) => o.label).join(', ') : empty}</span>
      </Button>
      {hint && <p className="text-[12px] text-[var(--text-muted)]">{hint}</p>}
      {open && (
        <Dialog open onClose={() => setOpen(false)}>
          <Dialog.Header>
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.CloseButton onClose={() => setOpen(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-2">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={onCreate ? `Search or add a ${noun}…` : `Search ${noun}s…`} aria-label={`Search ${noun}s`} className="h-11 rounded-full" />
            {failed && <p className="text-[13px] text-[var(--error)]">Couldn't load the {noun}s.</p>}
            {isNew && (
              <Button type="button" variant="secondary" className="h-11 w-full justify-center gap-1.5 rounded-full" disabled={create.isPending} onClick={() => create.mutate(search.trim())}>
                <Plus size={15} /> {create.isPending ? 'Adding…' : `Add “${search.trim()}”`}
              </Button>
            )}
            <ul className="rounded-2xl ring-1 ring-[var(--border)]">
              {visible.length === 0 && <li className="px-3 py-3 text-[13px] text-[var(--text-muted)]">{loading ? 'Loading…' : `No ${noun}s found.`}</li>}
              {visible.map((o) => (
                <li key={o.value}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-[var(--surface-hover)]">
                    <input type="checkbox" checked={selected.includes(o.value)} onChange={() => toggle(o.value)} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
                    <span className="min-w-0 break-words text-[14px] text-[var(--text-h)]">{o.label}</span>
                  </label>
                </li>
              ))}
            </ul>
          </Dialog.Body>
          <Dialog.Footer>
            <Button type="button" variant="secondary" className="mr-auto" onClick={() => onChange([])} disabled={selected.length === 0}>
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
