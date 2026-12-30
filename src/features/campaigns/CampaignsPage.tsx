import { PageLoader } from '@/components/ui/Spinner'
import { useNavigate } from 'react-router-dom'
import { BarChart3, LineChart, Plus } from 'lucide-react'
import { ActionTile } from '@/features/campaigns/ActionTile'
import { useMyLeadCampaigns } from '@/api/queries'
import { useAuthStore } from '@/store/useAuthStore'
import { CampaignCard } from '@/features/campaigns/CampaignCard'
import { BulkUploadPicker } from '@/features/campaigns/admin/BulkUploadPicker'

export function CampaignsPage() {
  const { data: campaigns = [], isLoading } = useMyLeadCampaigns()
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const navigate = useNavigate()

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      {/* The page's name is in the top header; this starts with what you can do here. */}
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pb-8 pt-4 md:px-6">
        {isAdmin && (
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <ActionTile icon={Plus} label="New pipeline" color="#7c3aed" onClick={() => navigate('/campaigns/new')} />
            <BulkUploadPicker pipelines={campaigns} />
            <ActionTile icon={LineChart} label="Sales dashboard" color="#2563eb" onClick={() => navigate('/campaigns/dashboard')} />
            <ActionTile icon={BarChart3} label="Campaign performance" color="#d97706" onClick={() => navigate('/campaigns/performance')} />
          </div>
        )}
        {isLoading ? (
          <PageLoader />
        ) : campaigns.length === 0 ? (
          <p className="text-[13px] text-[var(--text-muted)]">{isAdmin ? 'No pipelines yet. Create your first one.' : 'No pipelines assigned to you yet.'}</p>
        ) : (
          <>
            {/* The server sends them by creation date, latest first. */}
            <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
              {campaigns.length} {campaigns.length === 1 ? 'pipeline' : 'pipelines'} · Newest first
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {campaigns.map((c) => (
                <CampaignCard key={c.id} campaign={c} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
