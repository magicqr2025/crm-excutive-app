import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AI_AGENTS_KEY, aiAgentKey, deleteAiAgent, type AiAgent } from '@/api/aiAgentsApi'
import { Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { CONFIRM_WORD, typedOk } from './agentUi'

/** Deleting an agent is for good: its writing and teaching notes go, and the chats it answered are left with nobody. */
export function DeleteAgentDialog({ agent, onClose }: { agent: AiAgent; onClose: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)

  async function run() {
    if (!typedOk(typed)) return toast.show({ title: `Type ${CONFIRM_WORD} to confirm`, tone: 'error' })
    setBusy(true)
    try {
      await deleteAiAgent(agent.id)
      queryClient.removeQueries({ queryKey: aiAgentKey(agent.id) })
      await queryClient.invalidateQueries({ queryKey: AI_AGENTS_KEY })
      toast.show({ title: `${agent.name} deleted`, tone: 'success' })
      navigate('/admin/ai/agents', { replace: true })
    } catch (err) {
      toast.show({ title: errorText(err), tone: 'error' })
      // If it went through before the connection dropped, the list shows that.
      void queryClient.invalidateQueries({ queryKey: AI_AGENTS_KEY })
      setBusy(false)
    }
  }

  return (
    <ConfirmDialog title={`Delete “${agent.name}”?`} confirmLabel="Delete for good" busy={busy} onConfirm={() => void run()} onClose={onClose}>
      <div className="space-y-3">
        <p>
          Everything you wrote and taught this agent is deleted, and it can’t be brought back.
          {agent.is_active && ' It is switched on now.'} Chats it was answering are left with no one: your team has to pick them up.
        </p>
        <p>To keep it for later, switch it off instead.</p>
        <label className="block space-y-1.5">
          <span className="text-[13px] font-medium text-[var(--text-h)]">Type {CONFIRM_WORD} to confirm</span>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" autoComplete="off" className="h-11" />
        </label>
      </div>
    </ConfirmDialog>
  )
}
