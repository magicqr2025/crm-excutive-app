import { useTeam } from '@/features/team/teamQueries'
import { staffName } from '@/features/team/teamUtils'

/** The people an automation can name, shown by name. */
export function useStaffNames() {
  const team = useTeam()
  return (id: string) => {
    const member = team.data?.find((m) => m.user_id === id)
    return member ? staffName(member) : `Staff ${id}`
  }
}
