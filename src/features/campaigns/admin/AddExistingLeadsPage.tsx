import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, UserPlus } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { SearchBox } from '@/components/ui/SearchBox'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { useLeadsPage } from '@/api/queries'
import { addExistingLeads } from '@/api/pipelineLeadsApi'
import { useAuthStore } from '@/store/useAuthStore'
import { cn } from '@/lib/utils'
import { errorText } from '@/features/team/teamUtils'
import { usePipeline } from './pipelineQueries'

const MAX_AT_ONCE = 500

/** Puts contacts that already have a lead into this pipeline. */
export function AddExistingLeadsPage() {
  const { campaignId = '' } = useParams<{ campaignId: string }>()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const pipeline = usePipeline(campaignId)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [confirming, setConfirming] = useState(false)
  // Every lead in the business, a page at a time.
  const list = useLeadsPage({ staffId: userId, allStaff: true, unassigned: false, search })
  const back = () => navigate(`/campaigns/${campaignId}/leads`)

  const add = useMutation({
    mutationFn: () => addExistingLeads(campaignId, [...selected]),
    onSuccess: (result) => {
      toast.show({ title: `${result.allotted_count} lead${result.allotted_count === 1 ? '' : 's'} added to the pipeline`, tone: 'success' })
      void queryClient.invalidateQueries()
      back()
    },
    onError: (err) => toast.show({ title: errorText(err), tone: 'error' }),
  })

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else if (next.size < MAX_AT_ONCE) next.add(id)
      else toast.show({ title: `Add at most ${MAX_AT_ONCE} leads at a time` })
      return next
    })
  }

  const count = selected.size
  const plural = `${count} lead${count === 1 ? '' : 's'}`

  return (
    <div className="flex h-full flex-col bg-[var(--bg)]">
      <PageHeader title="Add existing leads" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-3 px-3 py-3 sm:px-4">
          <p className="truncate px-1 text-[13px] text-[var(--text-muted)]">
            Adding to <span className="font-semibold text-[var(--text-h)]">{pipeline.data?.name ?? 'this pipeline'}</span>
          </p>
          <div className="[&>form]:max-w-none [&_input]:rounded-full">
            <SearchBox value={search} onSubmit={setSearch} placeholder="Search by name or phone…" />
          </div>
          {list.isLoading ? (
            <PageLoader />
          ) : list.isError ? (
            <p className="py-8 text-center text-[13px] text-[var(--error)]">{errorText(list.error)}</p>
          ) : list.items.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">{search ? 'No leads match.' : 'No leads yet.'}</p>
          ) : (
            <ul className="space-y-2">
              {list.items.map((lead) => {
                const here = lead.lead_campaigns.some((c) => c.id === campaignId)
                const others = lead.lead_campaigns.filter((c) => c.id !== campaignId).map((c) => c.name)
                const on = selected.has(lead.id)
                const name = lead.contact_name ?? 'Unknown'
                return (
                  <li key={lead.id}>
                    <label className={cn('relative flex min-h-16 items-center gap-3 rounded-2xl p-3 ring-1', on ? 'bg-[var(--accent-bg)] ring-2 ring-[var(--accent)]' : 'bg-[var(--surface)] ring-[var(--border)]', here ? 'opacity-60' : 'cursor-pointer')}>
                      <input type="checkbox" disabled={here} checked={on} onChange={() => toggle(lead.id)} aria-label={`Select ${name}`} className="sr-only" />
                      <Avatar name={name} size={40} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-semibold text-[var(--text-h)]">{name}</span>
                        <span className="block truncate text-[12px] text-[var(--text-muted)]">
                          {[lead.contact_phone, lead.assign_staff_name ?? 'Unassigned'].filter(Boolean).join(' · ')}
                        </span>
                        {others.length > 0 && <span className="mt-1 inline-block max-w-full truncate rounded-md bg-[var(--surface-hover)] px-2 py-0.5 align-top text-[11.5px] font-medium text-[var(--text)]">In: {others.join(', ')}</span>}
                      </span>
                      {here ? (
                        <span className="shrink-0 rounded-full bg-[var(--surface-hover)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text-muted)]">Already here</span>
                      ) : (
                        <span aria-hidden className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)]')}>
                          {on && <Check size={15} strokeWidth={3} />}
                        </span>
                      )}
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
          <InfiniteScrollFooter hasNextPage={Boolean(list.hasNextPage)} isFetchingNextPage={list.isFetchingNextPage} onLoadMore={() => void list.fetchNextPage()} />
        </div>
      </div>

      <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
        <div className="mx-auto w-full max-w-3xl">
          <p className="mb-1.5 text-center text-[12px] font-medium text-[var(--text-muted)]">{count ? `${plural} selected` : 'Tick the leads to add'}</p>
          <div className="flex gap-2">
            {count > 0 && (
              <Button variant="secondary" className="h-12 flex-1 justify-center rounded-full" onClick={() => setSelected(new Set())}>
                Clear
              </Button>
            )}
            <Button className="h-12 flex-[2] justify-center gap-1.5 rounded-full" onClick={() => setConfirming(true)} disabled={count === 0}>
              <UserPlus size={17} aria-hidden /> Add to pipeline
            </Button>
          </div>
        </div>
      </div>

      {confirming && (
        <Dialog open onClose={() => !add.isPending && setConfirming(false)} variant="sheet" className="sm:max-w-md">
          <Dialog.Header>
            <Dialog.Title>Add {plural}?</Dialog.Title>
            <Dialog.CloseButton onClose={() => !add.isPending && setConfirming(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-2 text-[13.5px] text-[var(--text)]">
            <p>
              <span className="font-semibold">{pipeline.data?.name ?? 'This pipeline'}</span> becomes their main pipeline, so they may no longer appear in their old pipeline’s lead list.
            </p>
            <p>Leads without an owner may be assigned to staff by this pipeline’s rule.</p>
          </Dialog.Body>
          <Dialog.Footer>
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={add.isPending}>
              Cancel
            </Button>
            <Button onClick={() => add.mutate()} disabled={add.isPending}>
              {add.isPending ? 'Adding…' : 'Add leads'}
            </Button>
          </Dialog.Footer>
        </Dialog>
      )}
    </div>
  )
}
