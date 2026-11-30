import { Field } from '@/components/ui/Input'
import { useTeam } from '@/features/team/teamQueries'
import { SELECT_CLASSES, staffName } from '@/features/team/teamUtils'

/**
 * Admin only: who earns this money (or, for a refund, loses it). Lists active staff, plus the
 * person already named even if they are no longer active.
 */
export function CreditSelect({
  label,
  value,
  hint,
  keepId,
  onChange,
}: {
  label: string
  value: string
  hint?: string
  keepId?: string | null
  onChange: (staffId: string) => void
}) {
  const { data: team = [], isLoading, isError } = useTeam()
  return (
    <Field label={label} hint={isLoading ? 'Loading staff…' : hint} error={isError ? 'Could not load the staff list. Close and try again.' : undefined}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={SELECT_CLASSES}>
        {!value && <option value="">Select staff</option>}
        {team
          .filter((m) => m.status === '1' || m.user_id === value || m.user_id === keepId)
          .map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {staffName(m)}
            </option>
          ))}
      </select>
    </Field>
  )
}
