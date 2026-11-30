import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { botLabel, fetchBots, type Bot } from '@/api/botsApi'
import { fetchCampaign, previewAudience, type Campaign } from '@/api/broadcastsApi'
import { fetchTemplates, type MessageTemplate } from '@/api/templatesApi'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { chipClass } from '@/features/reports/reportStyles'
import { SaveBar, Section } from '@/features/team/teamParts'
import { errorText, SELECT_CLASSES } from '@/features/team/teamUtils'
import { TemplatePreview } from '@/features/templates/TemplatePreview'
import { useAuthStore } from '@/store/useAuthStore'
import { AudienceSection } from './AudienceSection'
import {
  audienceConfig,
  campaignProblems,
  customAllowed,
  DEFAULT_CONFIG,
  MAX_RECIPIENTS,
  savedConfig,
  scheduledAt,
  type CampaignConfig,
  type MessageKind,
} from './campaignDraft'
import { ConfirmSendDialog, type PendingCampaign } from './ConfirmSendDialog'
import { MessageSection } from './MessageSection'
import { useCampaignUpload } from './useCampaignUpload'

const BACK = '/admin/broadcasts'

/** Admin: write a WhatsApp campaign, or change one that hasn't started. */
export function CampaignFormPage() {
  const { campaignId } = useParams()
  const navigate = useNavigate()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const bots = useQuery({ queryKey: ['bots', businessId], queryFn: fetchBots })
  const templates = useQuery({ queryKey: ['templates', businessId], queryFn: fetchTemplates })
  // An edit starts from a fresh read and is not refreshed while being filled in.
  const campaign = useQuery({
    queryKey: ['broadcast-edit', campaignId],
    queryFn: () => fetchCampaign(campaignId!),
    enabled: Boolean(campaignId),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
  })

  const connected = (bots.data ?? []).filter((b) => b.meta)
  const failed = [bots, templates, ...(campaignId ? [campaign] : [])].find((q) => q.isError)
  const ready = !failed && bots.data && templates.data && (!campaignId || (campaign.isFetchedAfterMount && campaign.data))
  const locked = ready && campaign.data && campaign.data.status !== 'scheduled'

  if (ready && !locked && connected.length > 0) {
    return <CampaignForm key={campaignId ?? 'new'} campaign={campaignId ? campaign.data! : null} bots={connected} templates={templates.data!} />
  }
  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={campaignId ? 'Edit campaign' : 'New campaign'}
        action={
          <Button size="sm" variant="secondary" onClick={() => navigate(BACK)}>
            <ArrowLeft size={14} /> Back
          </Button>
        }
      />
      {failed ? (
        <p role="alert" className="px-4 py-10 text-center text-[13px] text-[var(--error)]">
          {errorText(failed.error)}
        </p>
      ) : !ready ? (
        <PageLoader />
      ) : (
        <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">
          {locked ? "This campaign has already started, so it can't be changed." : 'Connect a WhatsApp number first, in the admin web app: Control Panel → Integrations → WhatsApp.'}
        </p>
      )}
    </div>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')
const localParts = (iso: string) => {
  const d = new Date(iso)
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
}

function CampaignForm({ campaign, bots, templates }: { campaign: Campaign | null; bots: Bot[]; templates: MessageTemplate[] }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const saved = campaign?.config as Partial<CampaignConfig> | undefined
  const [start] = useState(() => ({
    name: campaign?.name ?? '',
    config: { ...DEFAULT_CONFIG, ...saved } as CampaignConfig,
    kind: (saved?.audienceType === 'session' && !saved.templateId && (saved.messageText || saved.customMedia) ? 'custom' : 'template') as MessageKind,
    ...(saved?.sendLater && campaign ? localParts(campaign.scheduledAt) : { date: '', time: '' }),
  }))
  const [name, setName] = useState(start.name)
  const [config, setConfig] = useState<CampaignConfig>(start.config)
  const [chosenKind, setKind] = useState<MessageKind>(start.kind)
  const [date, setDate] = useState(start.date)
  const [time, setTime] = useState(start.time)
  const [botId, setBotId] = useState(() => campaign?.botId ?? bots.find((b) => b.id === params.get('bot'))?.id ?? bots[0].id)
  /** When Save was last pressed: problems are shown as they were at that moment. */
  const [submittedAt, setSubmittedAt] = useState<number | null>(null)
  const [pending, setPending] = useState<PendingCampaign | null>(null)
  const [leaving, setLeaving] = useState(false)
  const upload = useCampaignUpload()

  const bot = bots.find((b) => b.id === botId) ?? bots[0]
  const template = templates.find((t) => t.id === config.templateId)
  // Past 24 hours, or for any contact, WhatsApp delivers templates only.
  const kind: MessageKind = customAllowed(config) ? chosenKind : 'template'
  const state = { name, config, kind, template, uploading: upload.uploading, date, time }
  const problems = submittedAt === null ? {} : campaignProblems(state, submittedAt)

  // The live count follows the filters, a moment after they stop changing.
  const filters = JSON.stringify(audienceConfig(config))
  const [settled, setSettled] = useState(filters)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(filters), 400)
    return () => clearTimeout(timer)
  }, [filters])
  const audience = useQuery({ queryKey: ['broadcast-audience', bot.id, settled], queryFn: () => previewAudience(bot.id, JSON.parse(settled)), retry: false })
  const counting = settled !== filters || audience.isFetching

  const dirty = name !== start.name || JSON.stringify(config) !== JSON.stringify(start.config) || kind !== start.kind || date !== start.date || time !== start.time

  function review() {
    const now = Date.now()
    setSubmittedAt(now)
    if (Object.keys(campaignProblems(state, now)).length > 0) return
    setPending({
      campaignId: campaign?.id,
      botId: bot.id,
      botName: botLabel(bot),
      name: name.trim(),
      config: savedConfig(state),
      at: scheduledAt(state),
      messageName: kind === 'custom' ? 'Custom message' : (template?.name ?? ''),
    })
  }

  const picked = upload.preview?.slot === (kind === 'custom' ? 'custom' : 'header') ? upload.preview.url : undefined
  const preview: MessageTemplate | null =
    kind === 'custom'
      ? {
          id: 'custom',
          templateId: '',
          name: '',
          category: 'MARKETING',
          type: 'text',
          status: 'APPROVED',
          updatedAt: '',
          body: config.messageText || (config.customMedia ? '' : 'Your message appears here.'),
          headerType: config.customMedia ? (config.customMedia.kind === 'image' ? 'Image' : 'Document') : undefined,
          headerMediaUrl: picked ?? config.customMedia?.url,
          variant: 'mixed',
          mixedButtons: (config.customLink ? [config.customLink.label] : (config.customButtons ?? [])).filter((t) => t.trim()).map((text, i) => ({ id: `b-${i}`, text })),
        }
      : template
        ? { ...template, headerMediaUrl: picked ?? config.headerMedia?.url }
        : null

  const listProblem = Object.values(problems)[0]
  const countBlocks = !counting && audience.data !== undefined && (audience.data.recipients === 0 || audience.data.recipients > MAX_RECIPIENTS)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title={campaign ? 'Edit campaign' : 'New campaign'}
        subtitle="Message your WhatsApp contacts in bulk."
        action={
          <Button size="sm" variant="secondary" onClick={() => (dirty ? setLeaving(true) : navigate(BACK))}>
            <ArrowLeft size={14} /> Back
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-5xl gap-3 px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-3">
            <Section title="Campaign details" hint="A name for your own records, and the number it is sent from.">
              <Field label="Campaign name *" error={problems.name}>
                <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} className="h-11" />
              </Field>
              <Field label="Send from">
                <select
                  value={bot.id}
                  // A saved campaign keeps its number.
                  disabled={Boolean(campaign)}
                  onChange={(e) => {
                    // A WhatsApp media id belongs to the number it was uploaded for; a stored link works for any.
                    upload.cancel()
                    setConfig((c) => ({ ...c, headerMedia: c.headerMedia?.url ? c.headerMedia : null, customMedia: c.customMedia?.url ? c.customMedia : null }))
                    setBotId(e.target.value)
                  }}
                  className={`${SELECT_CLASSES} h-11 w-full`}
                >
                  {bots.map((b) => (
                    <option key={b.id} value={b.id}>
                      {botLabel(b)}
                    </option>
                  ))}
                </select>
              </Field>
            </Section>

            <AudienceSection config={config} onChange={(patch) => setConfig((c) => ({ ...c, ...patch }))} audience={audience.data} counting={counting} failed={audience.isError} />

            <MessageSection config={config} onChange={setConfig} kind={kind} onKind={setKind} templates={templates} template={template} upload={upload} error={problems.message} />

            <Section title="When to send" hint="Send it now, or pick a later time.">
              <div className="flex gap-1.5" role="group" aria-label="When to send">
                <button type="button" aria-pressed={!config.sendLater} onClick={() => setConfig((c) => ({ ...c, sendLater: false }))} className={chipClass(!config.sendLater)}>
                  Send now
                </button>
                <button type="button" aria-pressed={config.sendLater} onClick={() => setConfig((c) => ({ ...c, sendLater: true }))} className={chipClass(config.sendLater)}>
                  Schedule for later
                </button>
              </div>
              {config.sendLater && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Date *" error={problems.schedule}>
                    <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-11" />
                  </Field>
                  <Field label="Time *" hint="Your device's time.">
                    <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="h-11" />
                  </Field>
                </div>
              )}
              {config.sendLater && config.audienceType === 'session' && <p className="text-[12.5px] text-[var(--warning)]">People whose chat is no longer recent enough at that time are skipped.</p>}
            </Section>

            <Section title="After sending (optional)" hint="Tag the people it was sent to.">
              <Field label="Label recipients as">
                <Input value={config.assignLabelAfterBroadcast} onChange={(e) => setConfig((c) => ({ ...c, assignLabelAfterBroadcast: e.target.value }))} maxLength={100} placeholder="e.g. Diwali Broadcast Sent" className="h-11" />
              </Field>
            </Section>
          </div>

          <div className="min-w-0 space-y-2 lg:sticky lg:top-4 lg:self-start">
            <h2 className="text-[13px] font-semibold text-[var(--text-h)]">Preview</h2>
            {preview ? <TemplatePreview template={preview} /> : <p className="rounded-2xl border border-dashed border-[var(--border)] px-4 py-8 text-center text-[13px] text-[var(--text-muted)]">Pick a template to preview it.</p>}
          </div>
        </div>
      </div>

      <SaveBar
        note={
          listProblem ? (
            <span className="text-[var(--error)]">{listProblem}</span>
          ) : counting ? (
            'Counting contacts…'
          ) : (
            `${audience.data?.recipients.toLocaleString() ?? '—'} recipients. You confirm before anything is sent.`
          )
        }
      >
        <Button onClick={review} disabled={counting || upload.uploading || !audience.data || countBlocks}>
          {config.sendLater ? 'Review and schedule' : 'Review and send'}
        </Button>
      </SaveBar>

      {pending && <ConfirmSendDialog pending={pending} onClose={() => setPending(null)} onSaved={() => navigate(`${BACK}?bot=${pending.botId}`, { replace: true })} />}
      {leaving && (
        <ConfirmDialog title="Discard your changes?" confirmLabel="Discard" busy={false} onConfirm={() => navigate(BACK)} onClose={() => setLeaving(false)}>
          <p>What you changed in this campaign will be lost.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
