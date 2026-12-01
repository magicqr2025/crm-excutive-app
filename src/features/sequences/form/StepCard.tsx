import { useRef } from 'react'
import { ArrowDown, ArrowUp, Info, Trash2, Upload } from 'lucide-react'
import type { MessageTemplate } from '@/api/templatesApi'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { SELECT_CLASSES } from '@/features/team/teamUtils'
import { afterText, delayOf, durationText, IMAGE_MAX_MB, IMAGE_TYPES, UNIT_MINUTES, usableInSequence, WINDOW_MINUTES, type StepDraft, type StepType, type Unit } from './sequenceDraft'

interface StepCardProps {
  step: StepDraft
  index: number
  count: number
  /** Minutes after joining that this step goes out. */
  elapsed: number
  templates: MessageTemplate[]
  /** The image picked on this device, if it was just uploaded. */
  preview: string | undefined
  error: string | null
  onChange: (patch: Partial<StepDraft>) => void
  onPickImage: (file: File) => void
  onMove: (by: -1 | 1) => void
  onRemove: () => void
}

export function StepCard({ step, index, count, elapsed, templates, preview, error, onChange, onPickImage, onMove, onRemove }: StepCardProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const templateOnly = elapsed >= WINDOW_MINUTES
  /** The part of that time which comes from the steps before this one. */
  const earlier = elapsed - (delayOf(step) ?? 0)
  const usable = templates.filter(usableInSequence)
  const chosen = templates.find((t) => t.id === step.templateId)
  const number = index + 1

  return (
    <li className="space-y-3 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
      <div className="flex items-center gap-1">
        <h3 className="min-w-0 flex-1 text-[14px] font-semibold text-[var(--text-h)]">
          Step {number} <span className="text-[12px] font-normal text-[var(--text-muted)]">· sent {afterText(elapsed)}{elapsed ? ' from joining' : ''}</span>
        </h3>
        {count > 1 && (
          <>
            <IconButton label={`Move step ${number} up`} disabled={index === 0} onClick={() => onMove(-1)}>
              <ArrowUp size={15} />
            </IconButton>
            <IconButton label={`Move step ${number} down`} disabled={index === count - 1} onClick={() => onMove(1)}>
              <ArrowDown size={15} />
            </IconButton>
            <IconButton label={`Remove step ${number}`} onClick={onRemove}>
              <Trash2 size={15} />
            </IconButton>
          </>
        )}
      </div>

      <Field label={index === 0 ? 'Wait after joining' : 'Wait after the previous step'}>
        <div className="space-y-2">
          <Input type="number" inputMode="numeric" min={0} value={step.amount} onChange={(e) => onChange({ amount: e.target.value })} aria-label={`Step ${number} wait`} className="h-11" />
          <select value={step.unit} onChange={(e) => onChange({ unit: e.target.value as Unit })} aria-label={`Step ${number} wait unit`} className={`${SELECT_CLASSES} h-11 w-full`}>
            {(Object.keys(UNIT_MINUTES) as Unit[]).map((unit) => (
              <option key={unit} value={unit}>
                {unit}
              </option>
            ))}
          </select>
        </div>
      </Field>

      {/* Said out loud, so the greyed-out choices below don't look like a fault. */}
      {templateOnly && (
        <div role="status" className="flex items-start gap-2 rounded-lg bg-[var(--warning-bg)] px-3 py-2.5 text-[12.5px] leading-snug text-[var(--text)]">
          <Info size={16} className="mt-0.5 shrink-0 text-[var(--warning)]" aria-hidden />
          <p>
            <span className="font-semibold text-[var(--text-h)]">Only a template can be sent here.</span> {earlier > 0 ? 'Waits are added together: this' : 'This'} step goes out{' '}
            <span className="font-semibold">{durationText(elapsed)}</span> after joining{earlier > 0 ? `, including ${durationText(earlier)} from earlier steps` : ''}. WhatsApp doesn't allow a normal text or image 24 hours or
            more after joining, so they are turned off. {step.type === 'template' ? 'To use them, ' : 'Choose Template, or '}
            {earlier >= WINDOW_MINUTES ? 'shorten the waits of the earlier steps' : 'make the total wait'}
            {earlier >= WINDOW_MINUTES ? ' so the total is' : ''} less than 24 hours.
          </p>
        </div>
      )}

      <Field label="Message type">
        <select value={step.type} onChange={(e) => onChange({ type: e.target.value as StepType })} aria-label={`Step ${number} message type`} className={`${SELECT_CLASSES} h-11 w-full`}>
          <option value="text" disabled={templateOnly}>
            {templateOnly ? 'Text (only within 24 hours)' : 'Text'}
          </option>
          <option value="image" disabled={templateOnly}>
            {templateOnly ? 'Image (only within 24 hours)' : 'Image'}
          </option>
          <option value="template">Template</option>
        </select>
      </Field>

      {step.type === 'text' && (
        <Field label="Message *">
          <Textarea rows={4} maxLength={4096} value={step.body} onChange={(e) => onChange({ body: e.target.value })} />
        </Field>
      )}

      {step.type === 'image' && (
        <div className="space-y-2">
          <input
            ref={fileRef}
            type="file"
            hidden
            accept={IMAGE_TYPES.join(',')}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) onPickImage(file)
              e.target.value = ''
            }}
          />
          {preview && <img src={preview} alt={`Step ${number}`} className="max-h-40 rounded-lg object-contain" />}
          <p className="break-all text-[13px] text-[var(--text-muted)]" aria-live="polite">
            {step.uploading ? 'Uploading…' : step.mediaId || step.mediaUrl ? step.fileName : `JPG or PNG, up to ${IMAGE_MAX_MB} MB`}
          </p>
          <Button type="button" variant="secondary" className="h-11 w-full justify-center gap-1.5" onClick={() => fileRef.current?.click()} disabled={step.uploading}>
            <Upload size={15} /> {step.mediaId || step.mediaUrl ? 'Replace image' : 'Upload image'}
          </Button>
          {step.mediaId && (
            <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12px] text-[var(--text)]">
              This image was uploaded to WhatsApp, and may stop working after about 30 days. Replace it once to keep it in storage.
            </p>
          )}
          <Field label="Caption (optional)">
            <Input value={step.caption} onChange={(e) => onChange({ caption: e.target.value })} maxLength={1024} className="h-11" />
          </Field>
        </div>
      )}

      {step.type === 'template' && (
        <>
          <Field label="Template *" hint={usable.length === 0 ? 'No template can be used yet: it must be approved, without a media header, with at most one variable.' : "A template's one variable gets the contact's name."}>
            <select value={step.templateId} onChange={(e) => onChange({ templateId: e.target.value })} aria-label={`Step ${number} template`} className={`${SELECT_CLASSES} h-11 w-full`}>
              <option value="">Choose a template</option>
              {/* A saved choice that can no longer be used stays visible. */}
              {step.templateId && !usable.some((t) => t.id === step.templateId) && <option value={step.templateId}>{chosen?.name ?? 'Unavailable template'} (can't be used)</option>}
              {usable.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          {chosen && <p className="line-clamp-4 whitespace-pre-wrap break-words rounded-lg bg-[var(--surface-hover)] px-3 py-2 text-[13px] text-[var(--text)]">{chosen.body}</p>}
        </>
      )}

      {error && (
        <p role="alert" className="text-[12.5px] text-[var(--error)]">
          {error}
        </p>
      )}
    </li>
  )
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-h)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
    >
      {children}
    </button>
  )
}
