import { useState } from 'react'
import { Check, Package, Plus, Shapes, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Dialog } from '@/components/ui/Dialog'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { SearchBox } from '@/components/ui/SearchBox'
import { PageLoader } from '@/components/ui/Spinner'
import type { Product, ProductStatus } from '@/api/productsApi'
import { errorText } from '@/features/team/teamUtils'
import { rupees } from '@/features/performance/performanceUtils'
import { chipClass } from '@/features/reports/reportStyles'
import { useProductCategories, useProductPage } from './productQueries'
import { ProductFormDialog } from './ProductFormDialog'
import { CategoriesTaxesDialog } from './CategoriesTaxesDialog'
import { DeleteProductDialog } from './DeleteProductDialog'

const STATUSES: { value: ProductStatus | ''; label: string }[] = [
  { value: '', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
]

/** Admin: the catalogue used on deals, subscriptions and leads, and by AI agents. */
export function ProductsPage() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<ProductStatus | ''>('')
  const [categoryId, setCategoryId] = useState('')
  // undefined = closed, null = adding
  const [editing, setEditing] = useState<Product | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Product | null>(null)
  const [managing, setManaging] = useState(false)
  const [pickingStatus, setPickingStatus] = useState(false)
  const { data: categories = [] } = useProductCategories()
  const { items, total, isLoading, isError, error, hasNextPage, isFetchingNextPage, fetchNextPage } = useProductPage({
    search: search || undefined,
    status: status || undefined,
    categoryId: categoryId || undefined,
  })
  const filtered = Boolean(search || status || categoryId)
  const categoryName = (id: string | null) => categories.find((c) => c.id === id)?.name

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl space-y-3 px-3 pb-8 pt-3 md:px-6">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 [&_input]:h-11 [&_input]:rounded-full">
            <SearchBox value={search} onSubmit={setSearch} placeholder="Search by name or barcode…" />
          </div>
          <button
            type="button"
            onClick={() => setPickingStatus(true)}
            aria-label={`Status: ${STATUSES.find((s) => s.value === status)?.label}`}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ring-1 ${status ? 'bg-[var(--accent)] text-white ring-[var(--accent)]' : 'bg-[var(--surface)] text-[var(--text-h)] ring-[var(--border)]'}`}
          >
            <SlidersHorizontal size={17} aria-hidden />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button type="button" onClick={() => setEditing(null)} className="flex h-11 items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-[13px] font-semibold text-white">
            <Plus size={16} aria-hidden /> Add product
          </button>
          <button type="button" onClick={() => setManaging(true)} className="flex h-11 items-center justify-center gap-1.5 rounded-full bg-[var(--surface)] px-3 text-[13px] font-semibold text-[var(--text-h)] ring-1 ring-[var(--border)]">
            <Shapes size={16} aria-hidden /> Categories & taxes
          </button>
        </div>
        {categories.length > 0 && (
          <div className="scrollbar-thin flex gap-1.5 overflow-x-auto pb-1" aria-label="Filter by category">
            {[{ id: '', name: 'All' }, ...categories].map((c) => (
              <button key={c.id || 'all'} type="button" aria-pressed={categoryId === c.id} onClick={() => setCategoryId(c.id)} className={chipClass(categoryId === c.id)}>
                {c.name}
              </button>
            ))}
          </div>
        )}

        <p className="text-[12px] font-semibold text-[var(--text-muted)]">
          {isLoading ? 'Your catalogue' : `${total} product${total === 1 ? '' : 's'}`}
          {status && ` · ${STATUSES.find((s) => s.value === status)?.label}`}
        </p>

        {isLoading ? (
          <PageLoader />
        ) : isError ? (
          <p role="alert" className="py-10 text-center text-[13px] text-[var(--error)]">
            {errorText(error)}
          </p>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">{filtered ? 'No products match. Try a different search, category or status.' : 'No products yet. Tap Add product to create your first one.'}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((product) => {
              const category = categoryName(product.category_id)
              return (
                <li key={product.id} className="relative flex min-w-0 rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]">
                  <button type="button" onClick={() => setEditing(product)} className="flex min-w-0 flex-1 items-start gap-3 rounded-2xl p-3 text-left hover:bg-[var(--surface-hover)]">
                    <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-bg)] text-[var(--accent-strong)]">
                      <Package size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words pr-9 text-[14.5px] font-semibold leading-tight text-[var(--text-h)]">{product.name}</span>
                      {product.description && <span className="mt-0.5 line-clamp-1 text-[12px] text-[var(--text-muted)]">{product.description}</span>}
                      <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
                        <span className="font-mono-num text-[17px] font-semibold text-[var(--accent-strong)]">{rupees(product.selling_price)}</span>
                        <span className="text-[12px] text-[var(--text-muted)]">/ {product.unit}</span>
                        {product.mrp > product.selling_price && <span className="font-mono-num text-[12px] text-[var(--text-muted)] line-through">{rupees(product.mrp)}</span>}
                      </span>
                      <span className="mt-1.5 flex flex-wrap gap-1.5">
                        <Badge tone={product.status === 'active' ? 'success' : 'neutral'}>{product.status === 'active' ? 'Active' : 'Inactive'}</Badge>
                        {category && <Badge tone="neutral">{category}</Badge>}
                        {product.ai_notes && (
                          <Badge tone="accent">
                            <Sparkles size={10} aria-hidden /> AI trained
                          </Badge>
                        )}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(product)}
                    aria-label={`Delete ${product.name}`}
                    title="Delete product"
                    className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--error-bg)] text-[var(--error)]"
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
      </div>
      {pickingStatus && (
        <Dialog open onClose={() => setPickingStatus(false)} variant="sheet" className="sm:max-w-xs">
          <Dialog.Header>
            <Dialog.Title>Show products</Dialog.Title>
            <Dialog.CloseButton onClose={() => setPickingStatus(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-1 px-2 py-2">
            {STATUSES.map((s) => (
              <button
                key={s.value || 'all'}
                type="button"
                aria-pressed={status === s.value}
                onClick={() => {
                  setStatus(s.value)
                  setPickingStatus(false)
                }}
                className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[14px] ${status === s.value ? 'bg-[var(--accent-bg)] font-semibold text-[var(--accent-strong)]' : 'text-[var(--text-h)]'}`}
              >
                <span className="flex-1">{s.label}</span>
                {status === s.value && <Check size={16} aria-hidden />}
              </button>
            ))}
          </Dialog.Body>
        </Dialog>
      )}
      {editing !== undefined && <ProductFormDialog key={editing?.id ?? 'new'} product={editing} onClose={() => setEditing(undefined)} />}
      {deleting && <DeleteProductDialog key={deleting.id} product={deleting} onClose={() => setDeleting(null)} />}
      {managing && <CategoriesTaxesDialog onClose={() => setManaging(false)} />}
    </div>
  )
}
