import { useState } from 'react'
import { Eye, MoreVertical, RotateCcw, Trash2, X } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/Avatar'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { SearchBox } from '@/components/ui/SearchBox'
import { useToast } from '@/components/ui/useToast'
import { cn } from '@/lib/utils'
import { MoneySheet, PurgeDialog } from './TrashDialogs'
import { useDeletionLog, useRestoreContacts, useTrashList } from './useContactTrash'

const PAGE_SIZES = [25, 50, 100]
const ACTION = {
  trashed: { text: 'Moved to Trash', icon: Trash2, color: 'var(--warning)' },
  restored: { text: 'Restored', icon: RotateCcw, color: 'var(--success)' },
  deleted_forever: { text: 'Deleted forever', icon: X, color: 'var(--error)' },
} as const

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
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0])
  // The contact whose Restore / Delete forever choices are open.
  const [menu, setMenu] = useState<{ id: string; name: string } | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [moneyFor, setMoneyFor] = useState<{ id: string; name: string } | null>(null)
  const [purge, setPurge] = useState<{ ids?: string[]; all?: boolean; count: number } | null>(null)

  const trash = useTrashList({ search: search || undefined, page, perPage: pageSize })
  const log = useDeletionLog({ page, perPage: pageSize })
  const restore = useRestoreContacts()

  const items = trash.data?.items ?? []
  const total = trash.data?.total ?? 0
  const logTotal = log.data?.total ?? 0
  const allOnPage = items.length > 0 && items.every((c) => selected.has(c.id))

  function togglePage() {
    setSelected((prev) => {
      const next = new Set(prev)
      items.forEach((c) => (allOnPage ? next.delete(c.id) : next.add(c.id)))
      return next
    })
  }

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
        if (skipped.length) toast.show({ title: `${skipped[0].name}: ${skipped[0].reason}${skipped.length > 1 ? ` (+${skipped.length - 1} more)` : ''}`, tone: 'error' })
        setSelected(new Set())
      },
      onError: (err) => toast.show({ title: err instanceof Error ? err.message : 'Could not restore', tone: 'error' }),
    })
  }

  const pager = (count: number) =>
    count > PAGE_SIZES[0] && (
      <div className="space-y-2 pt-1 text-[12.5px] text-[var(--text-muted)]">
        {count > pageSize && (
          <div className="flex items-center justify-between">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <span>
              Page {page} of {Math.ceil(count / pageSize)}
            </span>
            <Button variant="secondary" size="sm" disabled={page * pageSize >= count} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        )}
        <div className="flex items-center justify-center gap-1.5">
          Per page
          {PAGE_SIZES.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={pageSize === n}
              onClick={() => {
                setPageSize(n)
                setPage(1)
              }}
              className={cn('h-8 min-w-10 rounded-full px-2 font-semibold', pageSize === n ? 'bg-[var(--accent-bg)] text-[var(--accent-strong)]' : 'hover:bg-[var(--surface-hover)]')}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
    )

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title="Trash" />
      <div role="tablist" className="flex shrink-0 border-b border-[var(--border)] bg-[var(--surface)]">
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
            className={cn('h-11 flex-1 border-b-2 text-[13.5px] font-semibold', tab === value ? 'border-[var(--accent)] text-[var(--accent-strong)]' : 'border-transparent text-[var(--text-muted)]')}
          >
            {value === 'trash' ? `Trash${total > 0 ? ` (${total})` : ''}` : 'Deletion history'}
          </button>
        ))}
      </div>
      <div className="mx-auto w-full max-w-3xl space-y-2 px-3 pb-24 pt-3 md:px-6">
        {tab === 'trash' ? (
          <>
            <SearchBox
              value={search}
              placeholder="Search name, phone or email"
              onSubmit={(q) => {
                setSearch(q)
                setPage(1)
              }}
            />
            {total > 0 && (
              <div className="flex items-center justify-between gap-2 px-2.5">
                <label className="flex min-h-9 items-center gap-2.5 text-[13px] font-medium text-[var(--text-h)]">
                  <input type="checkbox" checked={allOnPage} onChange={togglePage} className="h-5 w-5 accent-[var(--accent)]" />
                  Select all
                </label>
                <button type="button" onClick={() => setPurge({ all: true, count: total })} className="flex h-9 items-center gap-1.5 rounded-full bg-[var(--error-bg)] px-3 text-[12.5px] font-semibold text-[var(--error)]">
                  <Trash2 size={14} aria-hidden /> Empty Trash
                </button>
              </div>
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
              <ul className="space-y-2">
                {items.map((c) => {
                  const money = moneyText(c.money)
                  const phone = c.phone ? `${c.country_code ? `+${c.country_code} ` : ''}${c.phone}` : null
                  return (
                    <li key={c.id} className={cn('flex items-start gap-2.5 rounded-2xl bg-[var(--surface)] p-2.5 ring-1', selected.has(c.id) ? 'ring-[var(--accent)]' : 'ring-[var(--border)]')}>
                      <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} aria-label={`Select ${c.name}`} className="mt-2.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
                      <Avatar name={c.name} size={40} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14.5px] font-semibold text-[var(--text-h)]">{c.name}</p>
                        <p className="truncate text-[12.5px] text-[var(--text)]">{[phone, c.email].filter(Boolean).join(' · ') || '—'}</p>
                        <p className="text-[11.5px] text-[var(--text-muted)]">
                          Deleted {formatWhen(c.deleted_at)}
                          {c.deleted_by ? ` by ${c.deleted_by}` : ''}
                        </p>
                        {money && (
                          <button
                            type="button"
                            onClick={() => setMoneyFor({ id: c.id, name: c.name })}
                            aria-label={`View money records of ${c.name}`}
                            className="mt-1.5 flex min-h-7 items-center gap-1.5 rounded-full bg-[var(--error-bg)] px-2.5 text-left text-[12px] font-medium text-[var(--error)]"
                          >
                            {money} <Eye size={14} aria-hidden className="shrink-0" />
                          </button>
                        )}
                      </div>
                      <button type="button" onClick={() => setMenu({ id: c.id, name: c.name })} aria-label={`More for ${c.name}`} aria-haspopup="dialog" className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                        <MoreVertical size={18} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {pager(total)}
            {trash.data?.contactLimit != null && trash.data.contactsUsed != null && (
              <p className="text-center text-[12px] text-[var(--text-muted)]">
                {trash.data.contactsUsed} of {trash.data.contactLimit} contacts used. Trash counts until deleted forever.
              </p>
            )}
          </>
        ) : log.isLoading ? (
          <PageLoader />
        ) : (log.data?.items.length ?? 0) === 0 ? (
          <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">No deletions yet.</p>
        ) : (
          <>
            <ul className="space-y-2">
              {log.data?.items.map((r) => {
                const details = detailsText(r.details)
                const { text, icon: Icon, color } = ACTION[r.action]
                return (
                  <li key={r.id} className="flex items-start gap-2.5 rounded-2xl bg-[var(--surface)] p-2.5 ring-1 ring-[var(--border)]">
                    <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}>
                      <Icon size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-[var(--text-h)]">{r.contact_name}</p>
                      <p className="truncate text-[12px] text-[var(--text-muted)]">{r.contact_phone ?? '—'}</p>
                      <p className="text-[12px] text-[var(--text-muted)]">
                        <span className="font-semibold" style={{ color }}>
                          {text}
                        </span>{' '}
                        · {formatWhen(r.created_at)}
                        {r.by ? ` · ${r.by}` : ''}
                      </p>
                      {details && <p className="mt-0.5 text-[12px] text-[var(--text)]">{details}</p>}
                    </div>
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

      {menu && (
        <Dialog open variant="sheet" onClose={() => setMenu(null)} className="sm:max-w-sm">
          <Dialog.Header>
            <Dialog.Title>{menu.name}</Dialog.Title>
            <Dialog.CloseButton onClose={() => setMenu(null)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-1">
            <button
              type="button"
              disabled={restore.isPending}
              onClick={() => {
                restoreIds([menu.id])
                setMenu(null)
              }}
              className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)] disabled:opacity-50"
            >
              <RotateCcw size={17} aria-hidden /> Restore
            </button>
            <button
              type="button"
              onClick={() => {
                setPurge({ ids: [menu.id], count: 1 })
                setMenu(null)
              }}
              className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-[var(--error)] hover:bg-[var(--error-bg)]"
            >
              <Trash2 size={17} aria-hidden /> Delete forever
            </button>
          </Dialog.Body>
        </Dialog>
      )}
      {moneyFor && <MoneySheet contactId={moneyFor.id} name={moneyFor.name} onClose={() => setMoneyFor(null)} />}
      {purge && <PurgeDialog contactIds={purge.ids} all={purge.all} count={purge.count} onClose={() => setPurge(null)} onDone={() => setSelected(new Set())} />}
    </div>
  )
}
