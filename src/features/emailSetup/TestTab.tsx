import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileText, Send } from 'lucide-react'
import { EMAIL_MAPPINGS_KEY, fetchEmailMappings, sendTestEmail } from '@/api/emailSetupApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { Section } from '@/features/team/teamParts'
import { EMAIL_PATTERN, errorText } from '@/features/team/teamUtils'

/** Admin: send one template, with sample values, to an address you choose. */
export function TestTab() {
  const toast = useToast()
  const mappings = useQuery({ queryKey: EMAIL_MAPPINGS_KEY, queryFn: fetchEmailMappings })
  const [to, setTo] = useState('')
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [showProblem, setShowProblem] = useState(false)
  const valid = EMAIL_PATTERN.test(to.trim())

  async function send(id: string) {
    setShowProblem(true)
    if (!valid) return
    setSendingId(id)
    try {
      await sendTestEmail(to.trim(), id)
      toast.show({ title: `Test email sent to ${to.trim()}`, tone: 'success' })
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
    } finally {
      setSendingId(null)
    }
  }

  const list = mappings.data ?? []
  return (
    <Section title="Send a test" hint="Sends one real email to the address below, with sample values filled in.">
      <Field label="Send the test to *" error={showProblem && !valid ? 'Enter a valid email address.' : undefined}>
        <Input type="email" inputMode="email" autoCapitalize="off" value={to} onChange={(e) => setTo(e.target.value)} placeholder="you@example.com" className="h-11 !rounded-full px-4" />
      </Field>
      {mappings.isLoading ? (
        <PageLoader />
      ) : mappings.isError && !mappings.data ? (
        <p role="alert" className="text-[13px] text-[var(--error)]">
          {errorText(mappings.error)}
        </p>
      ) : list.length === 0 ? (
        <p className="text-[13px] text-[var(--text-muted)]">No templates yet. Add one on the Templates tab.</p>
      ) : (
        <ul className="space-y-2">
          {list.map((m) => (
            <li key={m.id} className="flex items-center gap-2.5 rounded-2xl bg-[var(--surface-hover)] px-3 py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--accent-strong)]">
                <FileText size={16} aria-hidden />
              </span>
              <span className="min-w-0 flex-1 break-words text-[13.5px] font-semibold text-[var(--text-h)]">{m.label}</span>
              {!m.is_active && <Badge tone="neutral">Off</Badge>}
              <Button size="sm" className="h-9 shrink-0 rounded-full px-3.5" onClick={() => void send(m.id)} disabled={sendingId !== null || !m.is_active} title={m.is_active ? 'Send a test email' : 'Switch this template on first'}>
                <Send size={13} /> {sendingId === m.id ? 'Sending…' : 'Send test'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}
