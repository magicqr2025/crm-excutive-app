import { useTeam } from '@/features/team/teamQueries'
import { SELECT_CLASSES, staffName } from '@/features/team/teamUtils'

/** Admin only. Former staff stay listed: their subscriptions still need finding. */
export function SalespersonFilter({ value, onChange }: { value: string; onChange: (staffId: string) => void }) {
  const { data: team = [] } = useTeam()
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Salesperson" className={`${SELECT_CLASSES} sm:max-w-xs`}>
      <option value="">All salespeople</option>
      {team.map((m) => (
        <option key={m.user_id} value={m.user_id}>
          {staffName(m)}
          {m.status !== '1' ? ' (inactive)' : ''}
        </option>
      ))}
    </select>
  )
}
