import { useQuery } from '@tanstack/react-query'
import { fetchVoiceTotals } from '@/api/channelTotalsApi'
import { useAuthStore } from '@/store/useAuthStore'
import { StatStrip } from './StatStrip'

/** The Voice tab of Broadcasts: its totals, until voice campaigns are in this app. */
export function VoiceTotals() {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const voice = useQuery({ queryKey: ['channel-totals', 'voice', businessId], queryFn: fetchVoiceTotals })
  const count = (n: number | undefined) => (n === undefined ? '—' : n.toLocaleString())

  return (
    <>
      <StatStrip
        channel="voice"
        totals={[
          { label: 'Calls answered', value: count(voice.data?.answered) },
          { label: 'Campaigns', value: count(voice.data?.campaigns) },
        ]}
      />
      <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">Voice campaigns are coming soon.</p>
    </>
  )
}
