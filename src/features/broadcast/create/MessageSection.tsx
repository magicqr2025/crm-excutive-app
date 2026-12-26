import { useRef } from 'react'
import { Link2, MessageSquare, Paperclip, Plus, Upload, X } from 'lucide-react'
import type { MessageTemplate } from '@/api/templatesApi'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { Section } from '@/features/team/teamParts'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { uploadCampaignFile } from '@/lib/cloudMedia'
import { useAuthStore } from '@/store/useAuthStore'
import {
  buttonInputs,
  buttonValueProblem,
  CUSTOM_RULES,
  customAllowed,
  customFileType,
  HEADER_RULES,
  headerKindOf,
  MAX_LINK_LABEL,
  MAX_REPLY_BUTTONS,
  MAX_REPLY_LENGTH,
  NEEDS_FALLBACK,
  savedHeader,
  textLimit,
  tooLarge,
  VARIABLE_SOURCES,
  type CampaignConfig,
  type MessageKind,
  type VariableSource,
  type VariableValue,
} from './campaignDraft'
import { Segmented } from './Segmented'
import type { useCampaignUpload } from './useCampaignUpload'

interface MessageSectionProps {
  config: CampaignConfig
  onChange: (update: (config: CampaignConfig) => CampaignConfig) => void
  kind: MessageKind
  onKind: (kind: MessageKind) => void
  templates: MessageTemplate[]
  template: MessageTemplate | undefined
  upload: ReturnType<typeof useCampaignUpload>
  error: string | undefined
  /** Leaves for the template page and comes back to this draft. */
  onNewTemplate: () => void
}

export function MessageSection(props: MessageSectionProps) {
  const { config, kind, onKind, error } = props
  return (
    <Section icon={<MessageSquare size={18} />} title="Message" hint="An approved template, or your own message to active chats.">
      {config.audienceType === 'session' && (
        <Segmented
          label="Kind of message"
          value={kind}
          options={[
            { value: 'template', label: 'Template' },
            { value: 'custom', label: 'Custom message' },
          ]}
          onChange={onKind}
        />
      )}
      {kind === 'custom' && !customAllowed(config) && (
        <p className="rounded-2xl bg-[color-mix(in_oklab,var(--warning)_14%,var(--surface))] px-3 py-2.5 text-[12.5px] text-[var(--text-h)]">
          WhatsApp only delivers a custom message to people who wrote in the last 24 hours. To send it, choose <b>24h</b> under Audience, or use a template.
        </p>
      )}
      {kind === 'custom' ? <CustomFields {...props} /> : <TemplateFields {...props} />}
      {error && (
        <p role="alert" className="text-[12.5px] text-[var(--error)]">
          {error}
        </p>
      )}
    </Section>
  )
}

function TemplateFields({ config, onChange, templates, template, upload, onNewTemplate }: MessageSectionProps) {
  const { show } = useToast()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const fileRef = useRef<HTMLInputElement>(null)
  const approved = templates.filter((t) => t.status === 'APPROVED')
  const header = headerKindOf(template)

  function pickTemplate(id: string) {
    const picked = templates.find((t) => t.id === id)
    upload.cancel()
    onChange((c) => ({ ...c, templateId: id, templateVariables: {}, templateButtonValues: {}, headerMedia: picked ? savedHeader(picked) : null }))
  }

  function pickHeader(file: File) {
    if (!header || header === 'unknown' || !businessId) return
    const rules = HEADER_RULES[header]
    if (!rules.types.includes(file.type) || tooLarge(file.size, rules.maxMb)) return show({ title: `Choose a ${rules.hint} file`, tone: 'error' })
    onChange((c) => ({ ...c, headerMedia: null }))
    // Kept in storage and sent by its link, so a campaign scheduled far ahead still has its file.
    void upload.upload(
      file,
      'header',
      () => uploadCampaignFile(businessId, file),
      (url) => onChange((c) => ({ ...c, headerMedia: { url, fileName: file.name, mimeType: file.type } })),
    )
  }

  const setVariable = (name: string, value: VariableValue) => onChange((c) => ({ ...c, templateVariables: { ...c.templateVariables, [name]: value } }))

  return (
    <>
      <div>
        <ChoiceField
          label="Template *"
          value={config.templateId}
          options={[
            { value: '', label: 'Select a template' },
            // A saved choice that is no longer approved stays visible.
            ...(config.templateId && !approved.some((t) => t.id === config.templateId) ? [{ value: config.templateId, label: `${template?.name ?? 'Unavailable template'} (not approved)` }] : []),
            ...approved.map((t) => {
              const kind = headerKindOf(t)
              return { value: t.id, label: kind && kind !== 'unknown' ? `${t.name} · ${kind.toLowerCase()} header` : t.name }
            }),
          ]}
          onChange={pickTemplate}
        />
        <p className="mt-1 text-[12px] text-[var(--text-muted)]">Only templates WhatsApp has approved.</p>
        <Button type="button" variant="secondary" className="mt-2 h-11 w-full justify-center gap-1.5 rounded-full" onClick={onNewTemplate} disabled={upload.uploading}>
          <Plus size={14} /> New template
        </Button>
      </div>

      {header && header !== 'unknown' && (
        <div className="space-y-1.5">
          <p className="text-[13px] font-medium text-[var(--text-h)]">Header {header.toLowerCase()} *</p>
          <input
            ref={fileRef}
            type="file"
            hidden
            accept={HEADER_RULES[header].types.join(',')}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) pickHeader(file)
              e.target.value = ''
            }}
          />
          <p className="break-all text-[13px] text-[var(--text-muted)]" aria-live="polite">
            {upload.uploading ? 'Uploading…' : config.headerMedia?.url && config.headerMedia.url === template?.headerMediaUrl ? 'Using the file saved with the template.' : config.headerMedia ? `Uploaded: ${config.headerMedia.fileName}` : 'Everyone gets this file above the message.'}
          </p>
          <Button type="button" variant="secondary" className="h-11 w-full justify-center gap-1.5 rounded-full" onClick={() => fileRef.current?.click()} disabled={upload.uploading}>
            <Upload size={15} /> {config.headerMedia ? 'Replace file' : `Choose ${HEADER_RULES[header].hint}`}
          </Button>
        </div>
      )}

      {(template?.variables ?? []).map((name) => {
        const value = config.templateVariables[name]
        return (
          <div key={name} className="space-y-2 rounded-2xl p-3 ring-1 ring-[var(--border)]">
            <ChoiceField
              label={`What goes in {{${name}}} *`}
              value={value?.source ?? ''}
              options={[{ value: '', label: 'Choose a value' }, ...VARIABLE_SOURCES.map((s) => ({ value: s.value, label: s.label }))]}
              onChange={(source) => setVariable(name, { source: source as VariableSource, text: value?.text, fallback: value?.fallback })}
            />
            {value?.source === 'text' && <Input value={value.text ?? ''} onChange={(e) => setVariable(name, { source: 'text', text: e.target.value })} placeholder="Same text for everyone" aria-label={`Text for {{${name}}}`} className="h-11 rounded-2xl" />}
            {value && NEEDS_FALLBACK.includes(value.source) && (
              <Input value={value.fallback ?? ''} onChange={(e) => setVariable(name, { ...value, fallback: e.target.value })} placeholder={value.source === 'name' ? 'If empty, send: there' : 'If empty, send: -'} aria-label={`Text when {{${name}}} is empty`} className="h-11 rounded-2xl" />
            )}
          </div>
        )
      })}

      {buttonInputs(template).map((input) => {
        const typed = config.templateButtonValues?.[String(input.index)] ?? ''
        const problem = buttonValueProblem(input, typed)
        return (
          <Field key={input.index} label={input.kind === 'copy_code' ? 'Offer code' : `Value for the “${input.text}” link`} error={problem ?? undefined} hint={input.defaultValue ? `Left empty: ${input.defaultValue}. Same for everyone.` : 'Same for everyone.'}>
            <Input value={typed} onChange={(e) => onChange((c) => ({ ...c, templateButtonValues: { ...c.templateButtonValues, [String(input.index)]: e.target.value } }))} className="h-11 rounded-2xl" />
          </Field>
        )
      })}
    </>
  )
}

function CustomFields({ config, onChange, upload }: MessageSectionProps) {
  const { show } = useToast()
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const imageRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const buttons = config.customButtons ?? []
  const set = (patch: Partial<CampaignConfig>) => onChange((c) => ({ ...c, ...patch }))

  function pick(kind: 'image' | 'file', file: File) {
    const rules = CUSTOM_RULES[kind]
    const mimeType = customFileType(kind, file)
    if (!mimeType || tooLarge(file.size, rules.maxMb)) return show({ title: `Choose a ${rules.hint} file`, tone: 'error' })
    if (!businessId) return
    set({ customMedia: { kind, fileName: file.name, mimeType } })
    void upload.upload(
      file,
      'custom',
      () => uploadCampaignFile(businessId, file, mimeType),
      (url) => onChange((c) => (c.customMedia ? { ...c, customMedia: { ...c.customMedia, url } } : c)),
    )
  }

  const fileInput = (kind: 'image' | 'file', ref: typeof imageRef) => (
    <input
      ref={ref}
      type="file"
      hidden
      accept={CUSTOM_RULES[kind].accept}
      onChange={(e) => {
        const file = e.target.files?.[0]
        if (file) pick(kind, file)
        e.target.value = ''
      }}
    />
  )

  return (
    <>
      <Field label={config.customMedia ? 'Caption' : 'Message *'} hint={`${(config.messageText ?? '').length}/${textLimit(config)}`}>
        <Textarea rows={5} value={config.messageText ?? ''} onChange={(e) => set({ messageText: e.target.value })} className="rounded-2xl" />
      </Field>
      {fileInput('image', imageRef)}
      {fileInput('file', fileRef)}
      {config.customMedia ? (
        <div className="flex items-center gap-2 rounded-xl px-3 py-2 ring-1 ring-[var(--border)]">
          <Paperclip size={15} className="shrink-0 text-[var(--text-muted)]" />
          <span className="min-w-0 flex-1" aria-live="polite">
            <span className="block truncate text-[13px] text-[var(--text-h)]">{config.customMedia.fileName}</span>
            <span className="block text-[12px] text-[var(--text-muted)]">{upload.uploading ? 'Uploading…' : config.customMedia.url || config.customMedia.mediaId ? 'Uploaded' : 'Upload failed'}</span>
          </span>
          <Button
            type="button"
            variant="ghost"
            className="h-10 w-10 shrink-0 justify-center p-0"
            onClick={() => {
              upload.cancel()
              set({ customMedia: null })
            }}
            aria-label="Remove the attachment"
          >
            <X size={16} />
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="secondary" className="h-11 justify-center gap-1.5 rounded-full" onClick={() => imageRef.current?.click()}>
            <Plus size={14} /> Image
          </Button>
          <Button type="button" variant="secondary" className="h-11 justify-center gap-1.5 rounded-full" onClick={() => fileRef.current?.click()}>
            <Plus size={14} /> File
          </Button>
        </div>
      )}

      {!config.customLink && (
        <div className="space-y-2">
          {buttons.map((label, i) => (
            <div key={i} className="flex items-center gap-1">
              <Input value={label} onChange={(e) => set({ customButtons: buttons.map((b, j) => (j === i ? e.target.value : b)) })} maxLength={MAX_REPLY_LENGTH} placeholder={`Reply button ${i + 1}`} aria-label={`Reply button ${i + 1}`} className="h-11 rounded-2xl" />
              <Button type="button" variant="ghost" className="h-11 w-10 shrink-0 justify-center p-0" onClick={() => set({ customButtons: buttons.filter((_, j) => j !== i) })} aria-label={`Remove reply button ${i + 1}`}>
                <X size={15} />
              </Button>
            </div>
          ))}
          {buttons.length < MAX_REPLY_BUTTONS && (
            <Button type="button" variant="secondary" className="h-11 w-full justify-center gap-1.5 rounded-full" onClick={() => set({ customButtons: [...buttons, ''] })}>
              <Plus size={14} /> Reply button
            </Button>
          )}
        </div>
      )}
      {config.customLink ? (
        <div className="space-y-2 rounded-2xl p-3 ring-1 ring-[var(--border)]">
          <Input value={config.customLink.label} onChange={(e) => set({ customLink: { ...config.customLink!, label: e.target.value } })} maxLength={MAX_LINK_LABEL} placeholder="Button label" aria-label="Link button label" className="h-11 rounded-2xl" />
          <Input value={config.customLink.url} onChange={(e) => set({ customLink: { ...config.customLink!, url: e.target.value } })} placeholder="https://…" aria-label="Link button address" autoCapitalize="none" className="h-11 rounded-2xl" />
          <Button type="button" variant="ghost" className="h-10" onClick={() => set({ customLink: null })}>
            Remove link button
          </Button>
        </div>
      ) : (
        buttons.length === 0 && (
          <Button type="button" variant="secondary" className="h-11 w-full justify-center gap-1.5 rounded-full" onClick={() => set({ customLink: { label: '', url: '' } })}>
            <Link2 size={14} /> Link button instead
          </Button>
        )
      )}
    </>
  )
}
