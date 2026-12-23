import { useState } from 'react'
import { Eye, RotateCcw, Trash2, X } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { SearchBox } from '@/components/ui/SearchBox'
import { useToast } from '@/components/ui/useToast'
import { TeamHeader } from '@/features/team/teamParts'
import { cn } from '@/lib/utils'
import { MoneySheet, PurgeDialog } from './TrashDialogs'
import { useDeletionLog, useRestoreContacts, useTrashList } from './useContactTrash'

const PAGE_SIZE = 20
const ACTION = { trashed: { text: 'Moved to Trash', tone: 'warning' }, restored: { text: 'Restored', tone: 'success' }, deleted_forever: { text: 'Deleted forever', tone: 'error' } } as const

const formatWhen = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function moneyText(m: NonNullable<ReturnType<typeof useTrashList>['data']>['items'][number]['money']) {
  if (!m) return null
  const parts = [
    m.payments ? `${m.payments} payment${m.payments === 1 ? '' : 's'}` : '',
    m.deals ? `${m.deals} deal${m.deals === 1 ? '' : 's'}` : '',
    m.subscriptions ? `${m.subscriptions} subscription${m.subscriptions === 1 ? '' : 's'}` : '',
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : null
}

function detailsText(d: Record<string, number> | null) {
  if (!d) return null
  const parts = [
    d.leads ? `${d.leads} lead${d.leads === 1 ? '' : 's'}` : '',
    d.messages ? `${d.messages} message${d.messages === 1 ? '' : 's'}` : '',
    d.payments_kept ? `${d.payments_kept} payment${d.payments_kept === 1 ? '' : 's'} kept (${Number(d.payments_total ?? 0).toLocaleString()})` : '',
    d.deals_kept ? `${d.deals_kept} deal${d.deals_kept === 1 ? '' : 's'} kept` : '',
    d.subscriptions_kept ? `${d.subscriptions_kept} subscription${d.subscriptions_kept === 1 ? '' : 's'} kept` : '',
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : null
}

/** Admin > Trash: restore deleted contacts, delete them forever, and see the deletion history. */
export function ContactTrashPage() {
  const toast = useToast()
  const [tab, setTab] = useState<'trash' | 'history'>('trash')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [moneyFor, setMoneyFor] = useState<{ id: string; name: string } | null>(null)
  const [purge, setPurge] = useState<{ ids?: string[]; all?: boolean; count: number } | null>(null)

  const trash = useTrashList({ search: search || undefined, page, perPage: PAGE_SIZE })
  const log = useDeletionLog({ page, perPage: PAGE_SIZE })
  const restore = useRestoreContacts()

  const items = trash.data?.items ?? []
  const total = trash.data?.total ?? 0
  const logTotal = log.data?.total ?? 0

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function restoreIds(ids: string[]) {
    restore.mutate(ids, {
      onSuccess: ({ restored, skipped }) => {
        if (restored > 0) toast.show({ title: `${restored} contact${restored === 1 ? '' : 's'} restored`, tone: 'success' })
        if (skipped.length) toast.show({ title: `${skipped[0].name}: ${skipped[0].reason}`, tone: 'error' })
        setSelected(new Set())
      },
      onError: (err) => toast.show({ title: err instanceof Error ? err.message : 'Could not restore', tone: 'error' }),
    })
  }

  const pager = (count: number) =>
    count > PAGE_SIZE && (
      <div className="flex items-center justify-between pt-2 text-[12.5px] text-[var(--text-muted)]">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
          Previous
        </Button>
        <span>
          Page {page} of {Math.ceil(count / PAGE_SIZE)}
        </span>
        <Button variant="secondary" size="sm" disabled={page * PAGE_SIZE >= count} onClick={() => setPage((p) => p + 1)}>
          Next
        </Button>
      </div>
    )

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <TeamHeader title="Trash" subtitle="Deleted contacts wait here. Restore them, or delete them forever." backTo="/admin" />
      <div className="mx-auto w-full max-w-3xl space-y-3 px-4 pb-24 pt-4 md:px-6">
        <div role="tablist" className="flex gap-1 rounded-xl bg-[var(--surface-hover)] p-1">
          {(['trash', 'history'] as const).map((value) => (
            <button
              key={value}
              role="tab"
              aria-selected={tab === value}
              onClick={() => {
                setTab(value)
                setPage(1)
                setSelected(new Set())
              }}
              className={cn('h-9 flex-1 rounded-lg text-[13px] font-semibold', tab === value ? 'bg-[var(--surface)] text-[var(--text-h)] shadow-[var(--shadow-sm)]' : 'text-[var(--text-muted)]')}
            >
              {value === 'trash' ? `Trash${total > 0 ? ` (${total})` : ''}` : 'Deletion history'}
            </button>
          ))}
        </div>

        {tab === 'trash' ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
                <SearchBox
                  value={search}
                  placeholder="Search name, phone or email"
                  onSubmit={(q) => {
                    setSearch(q)
                    setPage(1)
                  }}
                />
              </div>
              {total > 0 && (
                <Button variant="danger" size="sm" onClick={() => setPurge({ all: true, count: total })}>
                  <Trash2 size={14} /> Empty Trash
                </Button>
              )}
            </div>
            {trash.data?.contactLimit != null && trash.data.contactsUsed != null && (
              <p className="text-[12px] text-[var(--text-muted)]">
                {trash.data.contactsUsed} of {trash.data.contactLimit} contacts used. Trash counts until deleted forever.
              </p>
            )}

            {trash.isLoading ? (
              <PageLoader />
            ) : trash.isError ? (
              <p role="alert" className="py-10 text-center text-[13px] text-[var(--error)]">
                {trash.error instanceof Error ? trash.error.message : 'Could not load Trash.'}
              </p>
            ) : items.length === 0 ? (
              <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">{search ? 'No matching contacts in Trash.' : 'Trash is empty.'}</p>
            ) : (
              <ul className="space-y-3">
                {items.map((c) => {
                  const money = moneyText(c.money)
                  return (
                    <li key={c.id} className="rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
                      <div className="flex items-start gap-3">
                        <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} aria-label={`Select ${c.name}`} className="mt-1 h-5 w-5 shrink-0 accent-[var(--accent)]" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14.5px] font-semibold text-[var(--text-h)]">{c.name}</p>
                          <p className="text-[12.5px] text-[var(--text-muted)]">{[c.phone ? `${c.country_code ? `+${c.country_code} ` : ''}${c.phone}` : null, c.email].filter(Boolean).join(' · ') || '—'}</p>
                          <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                            Deleted {formatWhen(c.deleted_at)}
                            {c.deleted_by ? ` by ${c.deleted_by}` : ''}
                          </p>
                          {money && (
                            <p className="mt-1 inline-flex items-center gap-1.5 text-[12.5px] text-[var(--error)]">
                              {money}
                              <button
                                type="button"
                                onClick={() => setMoneyFor({ id: c.id, name: c.name })}
                                aria-label={`View money records of ${c.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                              >
                                <Eye size={16} />
                              </button>
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <Button variant="secondary" className="flex-1 justify-center" disabled={restore.isPending} onClick={() => restoreIds([c.id])}>
                          <RotateCcw size={14} /> Restore
                        </Button>
                        <Button variant="outline" className="flex-1 justify-center" onClick={() => setPurge({ ids: [c.id], count: 1 })}>
                          <Trash2 size={14} /> Delete forever
                        </Button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
            {pager(total)}
          </>
        ) : log.isLoading ? (
          <PageLoader />
        ) : (log.data?.items.length ?? 0) === 0 ? (
          <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">No deletions yet.</p>
        ) : (
          <>
            <ul className="space-y-3">
              {log.data?.items.map((r) => {
                const details = detailsText(r.details)
                return (
                  <li key={r.id} className="rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-[var(--text-h)]">{r.contact_name}</p>
                        <p className="text-[12px] text-[var(--text-muted)]">{r.contact_phone ?? '—'}</p>
                      </div>
                      <Badge tone={ACTION[r.action].tone}>{ACTION[r.action].text}</Badge>
                    </div>
                    <p className="mt-1.5 text-[12px] text-[var(--text-muted)]">
                      {formatWhen(r.created_at)}
                      {r.by ? ` · ${r.by}` : ''}
                    </p>
                    {details && <p className="mt-1 text-[12.5px] text-[var(--text)]">{details}</p>}
                  </li>
                )
              })}
            </ul>
            {pager(logTotal)}
          </>
        )}
      </div>

      {tab === 'trash' && selected.size > 0 && (
        <div className="sticky bottom-0 z-10 border-t border-[var(--accent-border)] bg-[var(--surface)] px-4 py-2.5 shadow-[0_-8px_20px_-14px_rgba(0,0,0,0.35)]">
          <div className="mx-auto flex max-w-3xl items-center gap-2">
            <button type="button" onClick={() => setSelected(new Set())} aria-label="Clear selection" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--surface-hover)]">
              <X size={16} />
            </button>
            <span className="flex-1 text-[13px] font-medium text-[var(--accent-strong)]">{selected.size} selected</span>
            <Button variant="secondary" disabled={restore.isPending} onClick={() => restoreIds([...selected])}>
              <RotateCcw size={14} /> Restore
            </Button>
            <Button variant="danger" onClick={() => setPurge({ ids: [...selected], count: selected.size })}>
              <Trash2 size={14} /> Delete forever
            </Button>
          </div>
        </div>
      )}

      {moneyFor && <MoneySheet contactId={moneyFor.id} name={moneyFor.name} onClose={() => setMoneyFor(null)} />}
      {purge && <PurgeDialog contactIds={purge.ids} all={purge.all} count={purge.count} onClose={() => setPurge(null)} onDone={() => setSelected(new Set())} />}
    </div>
  )
}
