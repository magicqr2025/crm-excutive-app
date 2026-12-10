import { type ChangeEvent, useRef, useState } from 'react'
import { FileText, Image as ImageIcon, Send, Upload, Video } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { uploadCampaignFile } from '@/lib/cloudMedia'
import { useAuthStore } from '@/store/useAuthStore'
import type { SendableTemplate, TemplateSendExtras } from '@/api/inboxApi'

const MB = 1024 * 1024
const HEADER_RULES = {
  image: { types: ['image/jpeg', 'image/png'], maxBytes: 5 * MB, hint: 'PNG, JPG — up to 5 MB', icon: ImageIcon },
  video: { types: ['video/mp4', 'video/3gpp'], maxBytes: 16 * MB, hint: 'MP4 — up to 16 MB', icon: Video },
  document: { types: ['application/pdf'], maxBytes: 20 * MB, hint: 'PDF — up to 20 MB', icon: FileText },
}

export interface TemplateContact {
  name?: string | null
  phone?: string | null
}

// A first guess for a variable from its name; positional {{1}} is nearly always the person's name.
function guessValue(variable: string, contact: TemplateContact): string {
  const name = (contact.name ?? '').trim()
  const phone = (contact.phone ?? '').trim()
  const v = variable.toLowerCase()
  if (v === '1' || v.includes('name')) return name && name !== phone ? name : ''
  if (v.includes('phone') || v.includes('mobile') || v.includes('number')) return phone
  return ''
}

interface Props {
  template: SendableTemplate
  contact: TemplateContact
  onBack: () => void
  onSend: (extras: TemplateSendExtras) => void
}

/**
 * Shown before a template is sent, so staff read it first: the message as the customer will see it, plus a box for
 * each {{variable}} and the header file when the template needs them. Renders inside the template picker's Dialog.
 */
export function SendTemplateConfirm({ template, contact, onBack, onSend }: Props) {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const variables = template.variables ?? []
  const [values, setValues] = useState<string[]>(() => variables.map((v) => guessValue(v, contact)))
  const [mediaUrl, setMediaUrl] = useState(template.headerMediaUrl ?? '')
  const [fileName, setFileName] = useState<string | undefined>()
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const unknownHeader = template.mediaHeader === 'unknown'
  const headerKind = template.mediaHeader && template.mediaHeader !== 'unknown' ? template.mediaHeader : null
  const rules = headerKind ? HEADER_RULES[headerKind] : null
  const missingVariables = variables.some((_, i) => !(values[i] ?? '').trim())
  const missingMedia = headerKind !== null && !mediaUrl.trim().startsWith('https://')
  const canSend = !unknownHeader && !missingVariables && !missingMedia && !uploading

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !rules || !businessId) return
    if (!rules.types.includes(file.type)) return setError(`That file can't be used here. Allowed: ${rules.hint}.`)
    if (file.size > rules.maxBytes) return setError(`That file is too large. Allowed: ${rules.hint}.`)
    setError('')
    setUploading(true)
    try {
      setMediaUrl(await uploadCampaignFile(businessId, file))
      setFileName(file.name)
    } catch (err) {
      setError(err instanceof Error && err.message !== 'Failed to fetch' ? err.message : "Couldn't upload the file. Check your connection and try again.")
    } finally {
      setUploading(false)
    }
  }

  function send() {
    if (!canSend) return
    onSend({
      variables: variables.length ? values.map((v) => v.trim()) : undefined,
      // WhatsApp shows a file name only for documents.
      headerMedia: headerKind ? { url: mediaUrl.trim(), fileName: headerKind === 'document' ? fileName : undefined } : undefined,
    })
  }

  const filled = template.body.split(/(\{\{[^}]+\}\})/g).map((part, i) => {
    const match = /^\{\{([^}]+)\}\}$/.exec(part)
    if (!match) return part
    const value = values[variables.indexOf(match[1])]?.trim()
    return (
      <span key={i} className={value ? 'font-semibold' : 'rounded bg-white/80 px-1 font-mono text-[12px]'}>
        {value || part}
      </span>
    )
  })

  return (
    <>
      <Dialog.Body className="space-y-4">
        <p className="text-[13.5px] font-medium text-[var(--text-h)]">Are you sure you want to send this template?</p>

        {/* WhatsApp's own colours, in light and dark mode alike. */}
        <div className="rounded-2xl bg-[#ECE5DD] p-3">
          <div className="overflow-hidden rounded-xl rounded-tr-none shadow-sm">
            {rules &&
              (headerKind === 'image' && mediaUrl.startsWith('https://') ? (
                <img src={mediaUrl} alt="Header" className="max-h-48 w-full bg-[#e5e5e5] object-cover" />
              ) : (
                <div className="flex h-20 flex-col items-center justify-center gap-1 bg-[#e5e5e5] text-[#6b7280]">
                  <rules.icon size={22} aria-hidden />
                  <span className="max-w-full truncate px-3 text-[11px]">{fileName ?? `Header ${headerKind}`}</span>
                </div>
              ))}
            <div className="bg-[#DCF8C6] px-3 py-2.5 text-[13.5px] leading-relaxed text-[#1f2937]">
              {template.headerText && <p className="mb-1 break-words font-semibold">{template.headerText}</p>}
              <p className="whitespace-pre-wrap break-words">{filled}</p>
              {template.footerText && <p className="mt-1 break-words text-[11.5px] text-[#6b7280]">{template.footerText}</p>}
            </div>
          </div>
        </div>

        {unknownHeader && (
          <p className="text-[13px] text-[var(--warning)]">This template's header type isn't known yet. Ask an admin to sync templates from WhatsApp.</p>
        )}

        {rules && (
          <div className="space-y-2">
            <p className="text-[12.5px] font-semibold text-[var(--text-h)]">Header {headerKind}</p>
            <input ref={fileRef} type="file" accept={rules.types.join(',')} className="hidden" onChange={(e) => void handleFile(e)} />
            <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={uploading}>
              <Upload size={15} /> {uploading ? 'Uploading…' : mediaUrl ? 'Replace file' : 'Choose file'}
            </Button>
            <p className="text-[11.5px] text-[var(--text-muted)]">{rules.hint}</p>
            {error && <p className="text-[12px] text-[var(--error)]">{error}</p>}
          </div>
        )}

        {variables.map((variable, i) => (
          <label key={variable} className="block">
            <span className="mb-1 block text-[12.5px] font-semibold text-[var(--text-h)]">Value for {`{{${variable}}}`}</span>
            <Input value={values[i] ?? ''} maxLength={1024} onChange={(e) => setValues((all) => all.map((x, j) => (j === i ? e.target.value : x)))} />
          </label>
        ))}
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
        <Button onClick={send} disabled={!canSend}>
          <Send size={15} /> Yes, send
        </Button>
      </Dialog.Footer>
    </>
  )
}
