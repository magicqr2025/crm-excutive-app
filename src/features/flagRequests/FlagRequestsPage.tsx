import { PageHeader } from '@/components/layout/PageHeader'
import { FlagViews } from './FlagViews'

/** /flags: opened from the Menu. */
export function FlagRequestsPage() {
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title="Flags" />
      <div className="mx-auto w-full max-w-5xl p-3 sm:p-4">
        <FlagViews />
      </div>
    </div>
  )
}
