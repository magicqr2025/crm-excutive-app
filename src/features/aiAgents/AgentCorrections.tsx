import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { AI_AGENTS_KEY, aiAgentKey, deleteAiCorrection, updateAiCorrection, type AiAgentCorrection } from '@/api/aiAgentsApi'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { Section, ToggleRow } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'

/** What your team taught the agent from the test chat. The agent follows these over everything else it knows. */
export function AgentCorrections({ agentId, items }: { agentId: string; items: AiAgentCorrection[] }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [removing, setRemoving] = useState<AiAgentCorrection | null>(null)
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: aiAgentKey(agentId) }), queryClient.invalidateQueries({ queryKey: AI_AGENTS_KEY })])
  const toggle = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => updateAiCorrection(agentId, id, { is_active: on }),
    onSettled: refresh,
    onError: (e) => toast.show({ title: errorText(e), tone: 'error' }),
  })
  const remove = useMutation({
    mutationFn: (id: string) => deleteAiCorrection(agentId, id),
    onSettled: async () => {
      await refresh()
      setRemoving(null)
    },
    onError: (e) => toast.show({ title: errorText(e), tone: 'error' }),
  })

  return (
    <Section title="Teaching notes" hint="Corrections you saved from the test chat. They apply to real chats right away. Switch one off to stop using it.">
      {items.length === 0 ? (
        <p className="text-[13px] text-[var(--text-muted)]">Nothing yet. When the agent answers wrongly in the test chat, press “Wrong answer? Teach it”.</p>
      ) : (
        <ul className="space-y-2.5">
          {items.map((c) => (
            <li key={c.id} className="rounded-xl ring-1 ring-[var(--border)]">
              <div className="px-3 pt-2.5">
                <p className="break-words text-[12px] text-[var(--text-muted)]">
                  When a customer says: <span className="text-[var(--text)]">{c.question}</span>
                </p>
                <p className={`mt-0.5 break-words text-[13px] ${c.is_active ? 'text-[var(--text-h)]' : 'text-[var(--text-muted)] line-through'}`}>{c.correction}</p>
              </div>
              <ToggleRow title="Follow this" text={c.is_active ? 'On.' : 'Off. Kept, but not followed.'} checked={c.is_active} disabled={toggle.isPending} onChange={(on) => toggle.mutate({ id: c.id, on })} />
              <div className="px-3 pb-2.5">
                <Button size="sm" variant="secondary" aria-label="Delete this note" onClick={() => setRemoving(c)}>
                  <Trash2 size={14} /> Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {removing && (
        <ConfirmDialog title="Delete this teaching note?" confirmLabel="Delete" busy={remove.isPending} onConfirm={() => remove.mutate(removing.id)} onClose={() => setRemoving(null)}>
          <p>The agent stops following it, and it can’t be brought back. To keep it but stop using it, switch it off instead.</p>
        </ConfirmDialog>
      )}
    </Section>
  )
}
