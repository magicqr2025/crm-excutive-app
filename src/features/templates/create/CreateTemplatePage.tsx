import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, CheckCircle2, Plus, Upload, X } from 'lucide-react'
import { botLabel, fetchBots, type Bot } from '@/api/botsApi'
import { createTemplate, type HeaderFormat, type MessageTemplate } from '@/api/templatesApi'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { chipClass } from '@/features/reports/reportStyles'
import { SaveBar, Section } from '@/features/team/teamParts'
import { errorText, SELECT_CLASSES } from '@/features/team/teamUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { TemplatePreview } from '../TemplatePreview'
import { ButtonsEditor } from './ButtonsEditor'
import { previewButtons, toMetaButtons, validateButtons, type DraftButton } from './buttonRules'
import {
  BODY_MAX,
  draftProblems,
  EMPTY_DRAFT,
  FOOTER_MAX,
  HEADER_TEXT_MAX,
  inputOfTemplate,
  isMediaFormat,
  LANGUAGES,
  SAMPLE_RULES,
  toTemplateName,
  variablesOf,
  type TemplateDraft,
} from './templateDraft'
import { useHeaderSample } from './useHeaderSample'

const HEADERS: { value: HeaderFormat; label: string }[] = [
  { value: 'NONE', label: 'None' },
  { value: 'TEXT', label: 'Text' },
  { value: 'IMAGE', label: 'Image' },
  { value: 'VIDEO', label: 'Video' },
  { value: 'DOCUMENT', label: 'PDF' },
]

const LIST = '/admin/templates'

/** The templates list, unless another screen sent us here and wants us back. */
const useBack = () => (useLocation().state as { returnTo?: string } | null)?.returnTo ?? LIST

/** Admin: write a WhatsApp template and send it to WhatsApp for approval. */
export function CreateTemplatePage() {
  const navigate = useNavigate()
  const back = useBack()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const bots = useQuery({ queryKey: ['bots', businessId], queryFn: fetchBots })
  const connected = (bots.data ?? []).filter((b) => b.meta)

  if (connected.length > 0) return <TemplateForm key={businessId} bots={connected} />
  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="New template"
        action={
          <Button size="sm" variant="secondary" onClick={() => navigate(back)}>
            <ArrowLeft size={14} /> Back
          </Button>
        }
      />
      {bots.isLoading ? (
        <PageLoader />
      ) : (
        <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">
          {bots.isError ? errorText(bots.error) : 'Connect a WhatsApp number first, in the admin web app: Control Panel → Integrations → WhatsApp. Templates are created on its WhatsApp account.'}
        </p>
      )}
    </div>
  )
}

function TemplateForm({ bots }: { bots: Bot[] }) {
  const navigate = useNavigate()
  const back = useBack()
  const { show } = useToast()
  const queryClient = useQueryClient()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const [botId, setBotId] = useState(bots[0].id)
  const bot = bots.find((b) => b.id === botId) ?? bots[0]
  const [draft, setDraft] = useState<TemplateDraft>(EMPTY_DRAFT)
  const [buttons, setButtons] = useState<DraftButton[]>([])
  const [submitted, setSubmitted] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const { sample, pick, clear } = useHeaderSample(bot.id, businessId)

  const set = (patch: Partial<TemplateDraft>) => setDraft((d) => ({ ...d, ...patch }))
  const problems = draftProblems(draft, sample?.status ?? 'none')
  const buttonsWrong = validateButtons(buttons, true).any
  const valid = Object.keys(problems).length === 0 && !buttonsWrong
  const variables = variablesOf(draft.body)
  const dirty = JSON.stringify(draft) !== JSON.stringify(EMPTY_DRAFT) || buttons.length > 0 || sample !== null
  const error = (key: keyof typeof problems) => (submitted ? problems[key] : undefined)

  const create = useMutation({
    mutationFn: () => createTemplate(bot.id, inputOfTemplate(draft, sample ?? {}, toMetaButtons(buttons))),
    onSuccess: async () => {
      show({ title: 'Template sent to WhatsApp for approval', tone: 'success' })
      await Promise.all(['templates', 'inbox-templates'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
      navigate(back, { replace: true })
    },
    onError: (e) => {
      setConfirming(false)
      show({ title: errorText(e), tone: 'error' })
    },
  })

  function changeHeader(format: HeaderFormat) {
    clear()
    set({ headerFormat: format })
  }

  function addVariable() {
    const token = `{{${variables.reduce((max, v) => Math.max(max, Number(v)), 0) + 1}}}`
    const box = bodyRef.current
    const from = box?.selectionStart ?? draft.body.length
    const to = box?.selectionEnd ?? draft.body.length
    set({ body: draft.body.slice(0, from) + token + draft.body.slice(to) })
    requestAnimationFrame(() => {
      box?.focus()
      box?.setSelectionRange(from + token.length, from + token.length)
    })
  }

  const preview: MessageTemplate = {
    id: 'preview',
    templateId: '',
    name: draft.name,
    category: draft.category,
    type: 'text',
    status: 'PENDING',
    body: draft.body || 'Your message appears here.',
    updatedAt: '',
    headerType: draft.headerFormat === 'TEXT' ? 'Text' : isMediaFormat(draft.headerFormat) ? SAMPLE_RULES[draft.headerFormat].header : undefined,
    headerText: draft.headerText,
    headerMediaUrl: sample?.previewUrl,
    footerText: draft.footer,
    variant: 'mixed',
    mixedButtons: previewButtons(buttons),
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="New template"
        subtitle="WhatsApp reviews it before it can be sent."
        action={
          <Button size="sm" variant="secondary" onClick={() => (dirty ? setLeaving(true) : navigate(back))}>
            <ArrowLeft size={14} /> Back
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-5xl gap-3 px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-3">
            <Section title="Basics" hint="What it is called and what it is for.">
              {bots.length > 1 && (
                <Field label="WhatsApp number">
                  <select
                    value={bot.id}
                    onChange={(e) => {
                      // A sample belongs to the number it was uploaded for.
                      clear()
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
              )}
              <Field label="Template name *" error={error('name')} hint={toTemplateName(draft.name) ? `Saved on WhatsApp as ${toTemplateName(draft.name)}` : undefined}>
                <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Diwali Offer" className="h-11" />
              </Field>
              <div className="space-y-1.5">
                <p className="text-[13px] font-medium text-[var(--text-h)]">Category *</p>
                <div className="flex gap-1.5" role="group" aria-label="Category">
                  {(['MARKETING', 'UTILITY'] as const).map((value) => (
                    <button key={value} type="button" aria-pressed={draft.category === value} onClick={() => set({ category: value })} className={chipClass(draft.category === value)}>
                      {value === 'MARKETING' ? 'Marketing' : 'Utility'}
                    </button>
                  ))}
                </div>
                <p className="text-[12px] text-[var(--text-muted)]">{draft.category === 'MARKETING' ? 'Offers, announcements, reminders to buy.' : 'Order, booking and account updates.'}</p>
              </div>
              <Field label="Language *">
                <select value={draft.language} onChange={(e) => set({ language: e.target.value })} className={`${SELECT_CLASSES} h-11 w-full`}>
                  {LANGUAGES.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </Field>
            </Section>

            <Section title="Header (optional)" hint="Shown above the message.">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Header type">
                {HEADERS.map((h) => (
                  <button key={h.value} type="button" aria-pressed={draft.headerFormat === h.value} onClick={() => draft.headerFormat !== h.value && changeHeader(h.value)} className={chipClass(draft.headerFormat === h.value)}>
                    {h.label}
                  </button>
                ))}
              </div>
              {draft.headerFormat === 'TEXT' && (
                <Field label="Header text *" error={error('header')} hint={`${draft.headerText.length}/${HEADER_TEXT_MAX}`}>
                  <Input value={draft.headerText} maxLength={HEADER_TEXT_MAX} onChange={(e) => set({ headerText: e.target.value })} className="h-11" />
                </Field>
              )}
              {isMediaFormat(draft.headerFormat) && (
                <div className="space-y-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept={SAMPLE_RULES[draft.headerFormat].types.join(',')}
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file && isMediaFormat(draft.headerFormat)) void pick(draft.headerFormat, file)
                      e.target.value = ''
                    }}
                  />
                  {sample && (
                    <div className="flex items-center gap-2 rounded-xl px-3 py-2 ring-1 ring-[var(--border)]">
                      {sample.status === 'failed' ? <AlertTriangle size={16} className="shrink-0 text-[var(--error)]" /> : <CheckCircle2 size={16} className={`shrink-0 ${sample.status === 'ready' ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'}`} />}
                      <span className="min-w-0 flex-1" aria-live="polite">
                        <span className="block truncate text-[13px] text-[var(--text-h)]">{sample.fileName}</span>
                        <span className={`block text-[12px] ${sample.status === 'failed' ? 'text-[var(--error)]' : 'text-[var(--text-muted)]'}`}>
                          {sample.status === 'uploading' ? 'Uploading to WhatsApp…' : sample.status === 'ready' ? 'Uploaded' : sample.error}
                        </span>
                      </span>
                      <Button type="button" variant="ghost" className="h-10 w-10 shrink-0 justify-center p-0" onClick={clear} aria-label="Remove the sample file">
                        <X size={16} />
                      </Button>
                    </div>
                  )}
                  <Button type="button" variant="secondary" className="h-11 w-full justify-center gap-1.5" onClick={() => fileRef.current?.click()} disabled={sample?.status === 'uploading'}>
                    <Upload size={15} /> {sample ? 'Choose another file' : 'Choose a sample file *'}
                  </Button>
                  <p className="text-[12px] text-[var(--text-muted)]">{SAMPLE_RULES[draft.headerFormat].hint}. WhatsApp uses it to review the template.</p>
                  {error('header') && <p className="text-[12.5px] text-[var(--error)]">{error('header')}</p>}
                </div>
              )}
            </Section>

            <Section title="Message" hint="Use *bold*, _italic_ and ~strike~. Variables are filled in when sending.">
              <Field label="Message *" error={error('body')} hint={`${draft.body.length}/${BODY_MAX}`}>
                <Textarea ref={bodyRef} rows={6} value={draft.body} onChange={(e) => set({ body: e.target.value })} placeholder="Hi {{1}}, our offer is live: {{2}} off until Sunday." />
              </Field>
              <Button type="button" variant="secondary" className="h-11 w-full justify-center gap-1.5 sm:w-auto" onClick={addVariable}>
                <Plus size={15} /> Add variable
              </Button>
              {variables.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--text-h)]">Examples, for WhatsApp's review *</p>
                  {variables.map((n) => (
                    <label key={n} className="flex items-center gap-2">
                      <span className="w-12 shrink-0 font-mono text-[13px] text-[var(--text-muted)]">{`{{${n}}}`}</span>
                      <Input value={draft.examples[n] ?? ''} onChange={(e) => set({ examples: { ...draft.examples, [n]: e.target.value } })} aria-label={`Example for {{${n}}}`} className="h-11" />
                    </label>
                  ))}
                  {error('examples') && <p className="text-[12.5px] text-[var(--error)]">{error('examples')}</p>}
                </div>
              )}
            </Section>

            <Section title="Buttons (optional)" hint="Shown under the message.">
              <ButtonsEditor buttons={buttons} onChange={setButtons} submitted={submitted} />
            </Section>

            <Section title="Footer (optional)" hint="Small grey text under the message.">
              <Field label="Footer text" hint={`${draft.footer.length}/${FOOTER_MAX}`}>
                <Input value={draft.footer} maxLength={FOOTER_MAX} onChange={(e) => set({ footer: e.target.value })} placeholder="e.g. Reply STOP to unsubscribe" className="h-11" />
              </Field>
            </Section>
          </div>

          <div className="min-w-0 space-y-2 lg:sticky lg:top-4 lg:self-start">
            <h2 className="text-[13px] font-semibold text-[var(--text-h)]">Preview</h2>
            <TemplatePreview template={preview} />
          </div>
        </div>
      </div>

      <SaveBar note={submitted && !valid ? <span className="text-[var(--error)]">Fix the highlighted fields.</span> : 'It is sent to WhatsApp for approval.'}>
        <Button
          onClick={() => {
            setSubmitted(true)
            if (valid) setConfirming(true)
          }}
          disabled={create.isPending || sample?.status === 'uploading'}
        >
          {create.isPending ? 'Sending…' : 'Submit to WhatsApp'}
        </Button>
      </SaveBar>

      {confirming && (
        <ConfirmDialog title="Send this template to WhatsApp?" confirmLabel="Send for approval" busy={create.isPending} onConfirm={() => create.mutate()} onClose={() => setConfirming(false)}>
          <p>
            <span className="break-all font-semibold">{toTemplateName(draft.name)}</span> will be created on {botLabel(bot)}. It can't be edited afterwards. If you delete it, the name can't be used again for 30 days.
          </p>
        </ConfirmDialog>
      )}
      {leaving && (
        <ConfirmDialog title="Discard this template?" confirmLabel="Discard" busy={false} onConfirm={() => navigate(back)} onClose={() => setLeaving(false)}>
          <p>What you have written will be lost.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
