import { useMemo, useState } from 'react'
import { Copy } from 'lucide-react'
import type { EmailEvent } from '@/api/emailSetupApi'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/useToast'

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Fills {{value}} tags with the event's examples, for the on-screen preview only. */
function fillExamples(text: string, event: EmailEvent) {
  const examples = Object.fromEntries(event.variables.map((v) => [v.key, v.example]))
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => escapeHtml(examples[key] ?? ''))
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** A ready-made ZeptoMail template for this event: copy it into ZeptoMail, then pick it here. */
export function SampleTemplate({ event }: { event: EmailEvent }) {
  const toast = useToast()
  const [previewing, setPreviewing] = useState(false)
  const sample = event.sample_template
  const preview = useMemo(() => (sample ? fillExamples(sample.html, event) : ''), [sample, event])
  if (!sample) return null

  async function copy(text: string, what: string) {
    toast.show((await copyText(text)) ? { title: `${what} copied`, tone: 'success' } : { title: "Couldn't copy here. Open the preview and copy it by hand.", tone: 'error' })
  }

  return (
    <div className="space-y-3">
      <ol className="list-decimal space-y-0.5 pl-5 text-[12.5px] text-[var(--text-muted)]">
        <li>Copy the subject and the HTML.</li>
        <li>In ZeptoMail open Templates → Create Template, and choose the HTML editor.</li>
        <li>Paste the HTML, set the subject and save.</li>
        <li>Come back here and pick it: every field is matched for you.</li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={() => void copy(sample.subject, 'Subject')}>
          <Copy size={13} /> Copy subject
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => void copy(sample.html, 'HTML')}>
          <Copy size={13} /> Copy HTML
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => setPreviewing((p) => !p)}>
          {previewing ? 'Hide preview' : 'Preview'}
        </Button>
      </div>
      {previewing && (
        <div className="space-y-2">
          <p className="rounded-lg bg-[var(--surface-hover)] px-3 py-2 text-[12.5px]">
            <span className="font-semibold text-[var(--text-muted)]">Subject: </span>
            <span className="break-words text-[var(--text-h)]">{fillExamples(sample.subject, event)}</span>
          </p>
          {/* Sandboxed: the sample can't run scripts or reach this page. */}
          <iframe title="Sample email preview" sandbox="" srcDoc={preview} className="h-[420px] w-full rounded-lg border border-[var(--border)] bg-white" />
          <p className="text-[11.5px] text-[var(--text-muted)]">The preview uses example values. The copied HTML keeps the {'{{merge_tags}}'} so real values are filled in when the email is sent.</p>
        </div>
      )}
    </div>
  )
}
