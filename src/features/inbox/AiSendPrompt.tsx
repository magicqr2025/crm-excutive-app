import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'

/**
 * Shown when staff send something into a chat an AI agent is still answering. The agent does not pause by itself when a
 * person types, so without this the customer could get two answers.
 */
export function AiSendPrompt({ agentName, busy, onStopAndSend, onSendKeep, onCancel }: { agentName: string | null; busy: boolean; onStopAndSend: () => void; onSendKeep: () => void; onCancel: () => void }) {
  const close = () => !busy && onCancel()
  return (
    <Dialog open onClose={close} variant="sheet" className="sm:max-w-sm">
      <Dialog.Header>
        <Dialog.Title>The AI agent is still replying</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      <Dialog.Body className="text-[13.5px] text-[var(--text)]">
        <p>
          {agentName ? `“${agentName}”` : 'An AI agent'} answers every new message in this chat. If you reply yourself while it is still on, the customer may get two answers. Stop the AI agent so the chat is yours?
        </p>
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={close} disabled={busy}>
          Cancel
        </Button>
        <Button variant="secondary" onClick={onSendKeep} disabled={busy}>
          Send, keep AI on
        </Button>
        <Button onClick={onStopAndSend} disabled={busy}>
          {busy ? 'Stopping…' : 'Stop AI and send'}
        </Button>
      </Dialog.Footer>
    </Dialog>
  )
}
