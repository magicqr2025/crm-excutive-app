import { useQuery } from '@tanstack/react-query'
import { fetchBots } from '@/api/botsApi'
import { PageHeader } from '@/components/layout/PageHeader'
import { useAuthStore } from '@/store/useAuthStore'
import { ConnectionCard } from './ConnectionCard'
import { OptOutCard } from './OptOutCard'

/** Admin: the WhatsApp number, and the unsubscribe settings that go with it. */
export function WhatsAppConnectionPage() {
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const bots = useQuery({ queryKey: ['bots', businessId], queryFn: fetchBots })
  const connected = Boolean(bots.data?.some((b) => b.meta))
  return (
    <div className="flex h-full flex-col">
      <PageHeader title="WhatsApp connection" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
          <ConnectionCard />
          {connected && <OptOutCard />}
        </div>
      </div>
    </div>
  )
}
