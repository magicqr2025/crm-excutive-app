import { useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, Plus, Send, Upload, X } from 'lucide-react'
import { botLabel, fetchBots, type Bot } from '@/api/botsApi'
import { createTemplate, type HeaderFormat, type MessageTemplate } from '@/api/templatesApi'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { Segmented } from '@/features/broadcast/create/Segmented'
import { SaveBar } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { cn } from '@/lib/utils'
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

const STEPS = ['Basics', 'Message', 'Preview']

/** Where you are in writing the template. Any step can be tapped. */
function Steps({ current, onPick }: { current: number; onPick: (step: number) => void }) {
  return (
    <ol className="flex shrink-0 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
      {STEPS.map((label, i) => (
        <li key={label} className="relative flex-1">
          {i > 0 && <span aria-hidden className={cn('absolute right-[calc(50%+18px)] top-3.5 h-0.5 w-[calc(100%-36px)]', i <= current ? 'bg-[var(--accent)]' : 'bg-[var(--border)]')} />}
          <button type="button" onClick={() => onPick(i)} aria-current={i === current ? 'step' : undefined} className="flex w-full flex-col items-center gap-1">
            <span className={cn('flex h-7 w-7 items-center justify-center rounded-full text-[12.5px] font-bold', i <= current ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface-hover)] text-[var(--text-muted)]')}>
              {i < current ? <Check size={15} aria-hidden /> : i + 1}
            </span>
            <span className={cn('text-[11.5px] font-semibold', i === current ? 'text-[var(--text-h)]' : 'text-[var(--text-muted)]')}>{label}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}

function Card({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="space-y-3.5 rounded-2xl bg-[var(--surface)] p-4 ring-1 ring-[var(--border)]">
      <h2 className="flex items-baseline justify-between gap-2 text-[15px] font-semibold text-[var(--text-h)]">
        {title}
        {note && <span className="text-[11.5px] font-medium text-[var(--text-muted)]">{note}</span>}
      </h2>
      {children}
    </section>
  )
}

/** The round Back beside the line under the header. */
function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Back" className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--text-h)] ring-1 ring-[var(--border)]">
      <ArrowLeft size={17} />
    </button>
  )
}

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
      <PageHeader title="New template" leading={<BackButton onClick={() => navigate(back)} />} />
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
  const [step, setStep] = useState(0)
  // The furthest step whose mistakes are shown; -1 until Next or Submit is first tapped.
  const [checked, setChecked] = useState(-1)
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
  // The name is filled on the first step; everything else that can be wrong is on the second.
  const stepOf = (key: string) => (key === 'name' ? 0 : 1)
  const stepWrong = (at: number) => Object.keys(problems).some((key) => stepOf(key) === at) || (at === 1 && buttonsWrong)
  const error = (key: keyof typeof problems) => (checked >= stepOf(key) ? problems[key] : undefined)

  function next() {
    if (stepWrong(step)) setChecked((c) => Math.max(c, step))
    else setStep(step + 1)
  }

  function submit() {
    setChecked(1)
    if (valid) setConfirming(true)
    else setStep(stepWrong(0) ? 0 : 1)
  }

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
        // Not the app's own Back: this one asks before throwing changes away.
        leading={<BackButton onClick={() => (dirty ? setLeaving(true) : navigate(back))} />}
      />
      <Steps current={step} onPick={setStep} />

      {/* Keyed by step, so each step starts at its top. */}
      <div key={step} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-xl space-y-3 px-3 py-3">
          {step === 0 && (
            <Card title="Name your template">
              {bots.length > 1 && (
                <ChoiceField
                  label="WhatsApp number"
                  value={bot.id}
                  onChange={(id) => {
                    // A sample belongs to the number it was uploaded for.
                    clear()
                    setBotId(id)
                  }}
                  options={bots.map((b) => ({ value: b.id, label: botLabel(b) }))}
                />
              )}
              <Field label="Template name *" error={error('name')} hint={toTemplateName(draft.name) ? `Saved on WhatsApp as ${toTemplateName(draft.name)}` : undefined}>
                <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Diwali Offer" className="h-11 rounded-xl" />
              </Field>
              <div className="space-y-1.5">
                <p className="text-[13px] font-medium text-[var(--text-h)]">Category *</p>
                <Segmented
                  label="Category"
                  value={draft.category}
                  onChange={(category) => set({ category })}
                  options={[
                    { value: 'MARKETING', label: 'Marketing' },
                    { value: 'UTILITY', label: 'Utility' },
                  ]}
                />
                <p className="text-[12px] text-[var(--text-muted)]">{draft.category === 'MARKETING' ? 'Offers, announcements, reminders to buy.' : 'Order, booking and account updates.'}</p>
              </div>
              <ChoiceField label="Language *" value={draft.language} onChange={(language) => set({ language })} options={LANGUAGES} />
            </Card>
          )}

          {step === 1 && (
            <>
                <Card title="Header" note="Optional">
              <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Header type">
                {HEADERS.map((h) => (
                  <button key={h.value} type="button" aria-pressed={draft.headerFormat === h.value} onClick={() => draft.headerFormat !== h.value && changeHeader(h.value)} className={cn('h-10 min-w-0 rounded-full border text-[12.5px] font-semibold', draft.headerFormat === h.value ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]')}>
                    {h.label}
                  </button>
                ))}
              </div>
              {draft.headerFormat === 'TEXT' && (
                <Field label="Header text *" error={error('header')} hint={`${draft.headerText.length}/${HEADER_TEXT_MAX}`}>
                  <Input value={draft.headerText} maxLength={HEADER_TEXT_MAX} onChange={(e) => set({ headerText: e.target.value })} className="h-11 rounded-xl" />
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
                  <Button type="button" variant="secondary" className="h-20 w-full flex-col justify-center gap-1.5 rounded-2xl border-dashed" onClick={() => fileRef.current?.click()} disabled={sample?.status === 'uploading'}>
                    <Upload size={19} /> {sample ? 'Choose another file' : 'Choose a sample file *'}
                  </Button>
                  <p className="text-[12px] text-[var(--text-muted)]">{SAMPLE_RULES[draft.headerFormat].hint}. WhatsApp uses it to review the template.</p>
                  {error('header') && <p className="text-[12.5px] text-[var(--error)]">{error('header')}</p>}
                </div>
              )}
                </Card>
                <Card title="Message">
              <Field label="Message *" error={error('body')} hint={`${draft.body.length}/${BODY_MAX}`}>
                <Textarea ref={bodyRef} rows={6} value={draft.body} onChange={(e) => set({ body: e.target.value })} placeholder="Hi {{1}}, our offer is live: {{2}} off until Sunday." className="rounded-xl" />
              </Field>
              <Button type="button" variant="secondary" className="h-10 w-full justify-center gap-1.5 rounded-full sm:w-auto sm:px-5" onClick={addVariable}>
                <Plus size={15} /> Add variable
              </Button>
              {variables.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[13px] font-medium text-[var(--text-h)]">Examples, for WhatsApp's review *</p>
                  {variables.map((n) => (
                    <label key={n} className="flex items-center gap-2">
                      <span className="w-12 shrink-0 font-mono text-[13px] text-[var(--text-muted)]">{`{{${n}}}`}</span>
                      <Input value={draft.examples[n] ?? ''} onChange={(e) => set({ examples: { ...draft.examples, [n]: e.target.value } })} aria-label={`Example for {{${n}}}`} className="h-11 rounded-xl" />
                    </label>
                  ))}
                  {error('examples') && <p className="text-[12.5px] text-[var(--error)]">{error('examples')}</p>}
                </div>
              )}
                </Card>
                <Card title="Footer" note="Optional">
              <Field label="Footer text" hint={`${draft.footer.length}/${FOOTER_MAX}`}>
                <Input value={draft.footer} maxLength={FOOTER_MAX} onChange={(e) => set({ footer: e.target.value })} placeholder="e.g. Reply STOP to unsubscribe" className="h-11 rounded-xl" />
              </Field>
                </Card>
                <Card title="Buttons" note="Optional">
              <ButtonsEditor buttons={buttons} onChange={setButtons} submitted={checked >= 1} />
                </Card>
            </>
          )}

          {step === 2 && (
            <>
              <TemplatePreview template={preview} />
              <dl className="divide-y divide-[var(--border)] rounded-2xl bg-[var(--surface)] px-4 ring-1 ring-[var(--border)]">
                {[
                  ['Name', toTemplateName(draft.name) || 'Not filled'],
                  ['Category', draft.category === 'MARKETING' ? 'Marketing' : 'Utility'],
                  ['Language', LANGUAGES.find((l) => l.value === draft.language)?.label ?? draft.language],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-[12.5px] text-[var(--text-muted)]">{label}</dt>
                    <dd className="min-w-0 break-all text-right text-[13.5px] font-semibold text-[var(--text-h)]">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-center text-[12px] text-[var(--text-muted)]">It is sent to WhatsApp for approval.</p>
            </>
          )}
        </div>
      </div>

      <SaveBar note={(checked >= step && stepWrong(step)) || (step === 2 && checked >= 0 && !valid) ? <span className="text-[var(--error)]">Fix the highlighted fields.</span> : null}>
        <div className="flex w-full gap-2">
          <Button variant="secondary" onClick={() => (step > 0 ? setStep(step - 1) : dirty ? setLeaving(true) : navigate(back))} className="h-11 justify-center rounded-full px-6">
            {step > 0 ? 'Back' : 'Cancel'}
          </Button>
          {step < 2 ? (
            <Button onClick={next} className="h-11 flex-1 justify-center rounded-full">
              Next
            </Button>
          ) : (
            <Button onClick={submit} disabled={create.isPending || sample?.status === 'uploading'} className="h-11 flex-1 justify-center gap-2 rounded-full">
              <Send size={16} aria-hidden /> {create.isPending ? 'Sending…' : 'Submit to WhatsApp'}
            </Button>
          )}
        </div>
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
