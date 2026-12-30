import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Mail, PhoneCall } from 'lucide-react'
import type { Bot } from '@/api/botsApi'
import { fetchEmailTotals, fetchVoiceTotals } from '@/api/channelTotalsApi'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'
import { useAuthStore } from '@/store/useAuthStore'

// The three channels of the admin web app's Broadcast Center. Tapping WhatsApp or Email shows that list;
// Voice campaigns aren't in this app yet: its tab shows the totals only.

interface ChannelView {
  color: string
  label: string
  icon: ReactNode
  /** null while checking; 'unknown' when the check failed. */
  connected: boolean | null | 'unknown'
  viewing?: boolean
  onSelect: () => void
}

export type BroadcastChannel = 'whatsapp' | 'email' | 'voice'

interface ChannelCardsProps {
  /** undefined while loading. */
  bot: Bot | undefined
  botsLoaded: boolean
  channel: BroadcastChannel
  onChannel: (channel: BroadcastChannel) => void
}

export function ChannelCards({ bot, botsLoaded, channel, onChannel }: ChannelCardsProps) {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const email = useQuery({ queryKey: ['channel-totals', 'email', businessId], queryFn: fetchEmailTotals })
  const voice = useQuery({ queryKey: ['channel-totals', 'voice', businessId], queryFn: fetchVoiceTotals })

  const views: ChannelView[] = [
    {
      color: '#25D366',
      label: 'WhatsApp',
      icon: <WhatsAppIcon size={20} />,
      connected: !botsLoaded ? null : Boolean(bot?.meta),
      viewing: channel === 'whatsapp',
      onSelect: () => onChannel('whatsapp'),
    },
    {
      color: '#d97706',
      label: 'Email',
      icon: <Mail size={20} />,
      connected: email.data ? email.data.configured : email.isError ? 'unknown' : null,
      viewing: channel === 'email',
      onSelect: () => onChannel('email'),
    },
    {
      color: '#7c3aed',
      label: 'Voice',
      icon: <PhoneCall size={20} />,
      connected: voice.data ? voice.data.configured : voice.isError ? 'unknown' : null,
      viewing: channel === 'voice',
      onSelect: () => onChannel('voice'),
    },
  ]

  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Broadcast channels">
      {views.map((v) => (
        <button
          key={v.label}
          type="button"
          aria-pressed={v.viewing}
          onClick={v.onSelect}
          className="flex min-w-0 flex-col items-center gap-1 rounded-2xl border bg-[var(--surface)] px-1 py-2.5"
          style={{ borderColor: v.viewing ? v.color : 'var(--border)', boxShadow: v.viewing ? `0 0 0 1px ${v.color}` : undefined }}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full text-white" style={{ background: v.color }}>
            {v.icon}
          </span>
          <span className="text-[13.5px] font-semibold text-[var(--text-h)]">{v.label}</span>
          <span className={`text-[11.5px] font-medium ${v.connected === true ? 'text-[var(--success)]' : v.connected === false ? 'text-[var(--warning)]' : 'text-[var(--text-muted)]'}`}>
            {v.label === 'Voice' ? 'Coming soon' : v.connected === true ? 'Connected' : v.connected === false ? 'Not set up' : v.connected === null ? 'Checking…' : "Couldn't check"}
          </span>
        </button>
      ))}
    </div>
  )
}
