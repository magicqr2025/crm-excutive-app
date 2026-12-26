import { useNavigate } from 'react-router-dom'
import { History, PhoneCall, Upload, UserPlus } from 'lucide-react'

/** Admin buttons on a pipeline's leads list: get leads in, and see its calls. */
export function PipelineLeadTools({ pipelineId }: { pipelineId: string }) {
  const navigate = useNavigate()
  const base = `/campaigns/${pipelineId}`
  const tools = [
    { label: 'Bulk upload', icon: Upload, to: `${base}/upload` },
    { label: 'Add existing', icon: UserPlus, to: `${base}/add-existing` },
    { label: 'Call logs', icon: PhoneCall, to: `${base}/call-logs` },
    { label: 'History', icon: History, to: `${base}/upload?view=history` },
  ]
  return (
    <ul className="space-y-1">
      {tools.map(({ label, icon: Icon, to }) => (
        <li key={label}>
          <button type="button" onClick={() => navigate(to)} className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 text-left text-[14px] font-semibold text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)]">
              <Icon size={18} aria-hidden />
            </span>
            {label}
          </button>
        </li>
      ))}
    </ul>
  )
}
