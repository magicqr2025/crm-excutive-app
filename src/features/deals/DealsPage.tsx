import { PageLoader } from '@/components/ui/Spinner'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Plus, X, Pencil, Trash2 } from 'lucide-react'
import { useAuthStore } from '@/store/useAuthStore'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/Card'
import { SearchBox } from '@/components/ui/SearchBox'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input, Field, Textarea } from '@/components/ui/Input'
import { ContactPicker } from '@/components/ui/ContactPicker'
import { useToast } from '@/components/ui/useToast'
import { useActiveProducts, useDealsPage, useCreateDeal, useDeleteDeal, useUpdateDeal } from '@/api/queries'
import type { CrmContact, CrmDeal, DealPaymentStatus, DealStatus } from '@/api/crmApi'
import { DealPaymentBadge, DealPaymentSummary } from '@/features/payments/DealPaymentSummary'

const STATUS_TONE: Record<DealStatus, 'success' | 'error' | 'accent'> = {
  accepted: 'success',
  canceled: 'error',
  created: 'accent',
}

const PAYMENT_FILTER_LABEL: Record<DealPaymentStatus, string> = { partial: 'Partial', unpaid: 'Unpaid', paid: 'Paid' }

const STATUS_OPTIONS: DealStatus[] = ['created', 'accepted', 'canceled']

function formatMoney(n: number) {
  return n.toLocaleString(undefined, { maximumFractionDigits: 0 })
}

export function DealsPage() {
  const location = useLocation()
  const prefillContact = (location.state as { prefillContact?: CrmContact } | null)?.prefillContact ?? null
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [paymentFilter, setPaymentFilter] = useState<DealPaymentStatus | undefined>(undefined)
  const { items: deals, total, summary, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } = useDealsPage(search, paymentFilter)
  const createDeal = useCreateDeal()
  const updateDeal = useUpdateDeal()
  const deleteDeal = useDeleteDeal()
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const [deleting, setDeleting] = useState<CrmDeal | null>(null)
  const { show } = useToast()
  const [formOpen, setFormOpen] = useState(Boolean(prefillContact))
  const [contact, setContact] = useState<CrmContact | null>(prefillContact)
  const { data: products = [] } = useActiveProducts()
  const [productId, setProductId] = useState('')
  const [dealName, setDealName] = useState('')
  const [dealAmount, setDealAmount] = useState('')
  const [dealDetails, setDealDetails] = useState('')

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editAmount, setEditAmount] = useState('')
  const [editDetails, setEditDetails] = useState('')
  const [editStatus, setEditStatus] = useState<DealStatus>('created')

  function resetForm() {
    setContact(null)
    setProductId('')
    setDealName('')
    setDealAmount('')
    setDealDetails('')
  }

  function submit() {
    if (!contact || !dealName.trim() || !dealAmount) return
    createDeal.mutate(
      { contactId: contact.id, productId: productId || undefined, dealName: dealName.trim(), dealAmount: Number(dealAmount), dealDetails: dealDetails.trim() || undefined },
      {
        onSuccess: () => {
          show({ title: 'Deal added', tone: 'success' })
          resetForm()
          setFormOpen(false)
        },
        onError: (err) => show({ title: err instanceof Error ? err.message : 'Failed to add deal', tone: 'error' }),
      },
    )
  }

  function openDeal(deal: CrmDeal) {
    // Contact pages are keyed by lead id; the API gives each deal its contact's latest lead.
    const leadId = deal.lead_id
    if (!leadId) {
      show({ title: "This deal's contact isn't in your contacts", tone: 'error' })
      return
    }
    navigate(`/contacts/${leadId}?tab=deal`)
  }

  function startEdit(deal: CrmDeal) {
    setEditingId(deal.id)
    setEditName(deal.deal_name)
    setEditAmount(String(deal.deal_amount))
    setEditDetails(deal.deal_details ?? '')
    setEditStatus(deal.status)
  }

  function cancelEdit() {
    setEditingId(null)
  }

  function saveEdit() {
    if (!editingId || !editName.trim() || !editAmount) return
    updateDeal.mutate(
      {
        id: editingId,
        patch: { dealName: editName.trim(), dealAmount: Number(editAmount), dealDetails: editDetails.trim(), status: editStatus },
      },
      {
        onSuccess: () => {
          show({ title: 'Deal updated', tone: 'success' })
          setEditingId(null)
        },
        onError: (err) => show({ title: err instanceof Error ? err.message : 'Failed to update deal', tone: 'error' }),
      },
    )
  }

  function confirmDelete() {
    if (!deleting) return
    deleteDeal.mutate(deleting.id, {
      onSuccess: () => {
        show({ title: 'Deal deleted', tone: 'success' })
        setDeleting(null)
        setEditingId(null)
      },
      onError: (err) => {
        show({ title: err instanceof Error ? err.message : 'Could not delete the deal', tone: 'error' })
        setDeleting(null)
      },
    })
  }

  const totalAmount = summary?.total_amount ?? 0

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--surface)]">
      <PageHeader
        title="Deals"
        subtitle={`${total} deal${total === 1 ? '' : 's'} · ${formatMoney(totalAmount)} total`}
        action={
          <Button size="sm" onClick={() => setFormOpen((v) => !v)} className="gap-1.5">
            {formOpen ? <X size={14} /> : <Plus size={14} />}
            {formOpen ? 'Close' : 'Add Deal'}
          </Button>
        }
      />
      <div className="p-4">
        {formOpen && (
          <div className="mb-4 space-y-3 rounded-2xl border border-[var(--border)] p-4">
            <Field label="Contact">
              <ContactPicker value={contact} onChange={setContact} />
            </Field>
            <Field label="Product" hint="Optional">
              <select
                value={productId}
                onChange={(e) => {
                  const id = e.target.value
                  setProductId(id)
                  const product = products.find((p) => p.id === id)
                  if (!product) return
                  // Fills the name and amount if still empty — both stay editable.
                  if (!dealName.trim()) setDealName(product.name)
                  if (!dealAmount && product.selling_price > 0) setDealAmount(String(product.selling_price))
                }}
                className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-h)]"
              >
                <option value="">No product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Deal name">
              <Input value={dealName} onChange={(e) => setDealName(e.target.value)} placeholder="e.g. Annual plan upgrade" />
            </Field>
            <Field label="Amount">
              <Input type="number" inputMode="decimal" value={dealAmount} onChange={(e) => setDealAmount(e.target.value)} placeholder="0" />
            </Field>
            <Field label="Details" hint="Optional">
              <Textarea value={dealDetails} onChange={(e) => setDealDetails(e.target.value)} rows={3} placeholder="Notes about this deal…" />
            </Field>
            <Button
              className="w-full justify-center"
              onClick={submit}
              disabled={!contact || !dealName.trim() || !dealAmount || createDeal.isPending}
            >
              {createDeal.isPending ? 'Saving…' : 'Save Deal'}
            </Button>
          </div>
        )}

        <div className="mb-4 space-y-2">
          <SearchBox value={search} onSubmit={setSearch} placeholder="Search by deal or contact…" />
          {search && !isLoading && (
            <p className="text-[12px] text-[var(--text-muted)]">
              {total} {total === 1 ? 'result' : 'results'} for “{search}”
            </p>
          )}
          <div className="flex gap-1.5">
            {([undefined, 'partial', 'unpaid', 'paid'] as const).map((value) => (
              <Button key={value ?? 'all'} size="sm" variant={paymentFilter === value ? 'primary' : 'outline'} onClick={() => setPaymentFilter(value)}>
                {value ? PAYMENT_FILTER_LABEL[value] : 'All'}
              </Button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <PageLoader />
        ) : deals.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">{search ? `No results for “${search}”.` : 'No deals yet.'}</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {deals.map((deal) =>
              editingId === deal.id ? (
                <Card key={deal.id}>
                  <Card.Body>
                    <div className="space-y-3">
                      <Field label="Deal name">
                        <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
                      </Field>
                      <Field label="Amount">
                        <Input type="number" inputMode="decimal" value={editAmount} onChange={(e) => setEditAmount(e.target.value)} />
                      </Field>
                      <Field label="Status">
                        <select
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value as DealStatus)}
                          className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-h)]"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Details" hint="Optional">
                        <Textarea value={editDetails} onChange={(e) => setEditDetails(e.target.value)} rows={2} />
                      </Field>
                      <div className="flex gap-2">
                        <Button variant="secondary" size="sm" className="flex-1 justify-center" onClick={cancelEdit}>
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          className="flex-1 justify-center"
                          onClick={saveEdit}
                          disabled={!editName.trim() || !editAmount || updateDeal.isPending}
                        >
                          {updateDeal.isPending ? 'Saving…' : 'Save Changes'}
                        </Button>
                      </div>
                      {isAdmin && (
                        <Button variant="outline" size="sm" className="w-full justify-center gap-1.5 text-[var(--error)]" onClick={() => setDeleting(deal)}>
                          <Trash2 size={13} /> Delete deal
                        </Button>
                      )}
                    </div>
                  </Card.Body>
                </Card>
              ) : (
                <Card
                  key={deal.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openDeal(deal)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') openDeal(deal)
                  }}
                  className="cursor-pointer hover:bg-[var(--surface-hover)]"
                >
                  <Card.Body>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-semibold text-[var(--text-h)]">{deal.deal_name}</p>
                        <p className="truncate text-[12px] text-[var(--text-muted)]">
                          {deal.contact_name ?? 'Unknown contact'}
                          {deal.product_name ? ` · ${deal.product_name}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge tone={STATUS_TONE[deal.status]}>{deal.status}</Badge>
                        {deal.status !== 'canceled' && <DealPaymentBadge status={deal.payment_status} />}
                        {/* Only an admin or the deal's creator can change it (the server enforces this). */}
                        {(isAdmin || deal.offer_by_user_id === userId) && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              startEdit(deal)
                            }}
                            title="Edit deal"
                            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="mt-2.5 font-mono-num text-[17px] font-semibold text-[var(--accent-strong)]">{formatMoney(deal.deal_amount)}</p>
                    <DealPaymentSummary deal={deal} />
                    {deal.deal_details && <p className="mt-1 truncate text-[12px] text-[var(--text-muted)]">{deal.deal_details}</p>}
                  </Card.Body>
                </Card>
              ),
            )}
          </div>
        )}
        <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
      </div>
      {deleting && (
        <ConfirmDialog title="Delete this deal?" confirmLabel="Delete deal" busy={deleteDeal.isPending} onConfirm={confirmDelete} onClose={() => setDeleting(null)}>
          <p>
            “{deleting.deal_name}” for {deleting.contact_name ?? 'this contact'} will be removed for good. This can't be undone.
          </p>
          <p className="mt-2 text-[var(--text-muted)]">A deal with any payment record, even a voided one, can't be deleted.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
