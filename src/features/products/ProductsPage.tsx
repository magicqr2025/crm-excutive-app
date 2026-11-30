import { useState } from 'react'
import { Plus, Shapes, Sparkles, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { SearchBox } from '@/components/ui/SearchBox'
import { PageLoader } from '@/components/ui/Spinner'
import type { Product, ProductStatus } from '@/api/productsApi'
import { TeamHeader } from '@/features/team/teamParts'
import { errorText, SELECT_CLASSES } from '@/features/team/teamUtils'
import { rupees } from '@/features/performance/performanceUtils'
import { chipClass } from '@/features/reports/reportStyles'
import { useProductCategories, useProductPage } from './productQueries'
import { ProductFormDialog } from './ProductFormDialog'
import { CategoriesTaxesDialog } from './CategoriesTaxesDialog'
import { DeleteProductDialog } from './DeleteProductDialog'

/** Admin: the catalogue used on deals, subscriptions and leads, and by AI agents. */
export function ProductsPage() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<ProductStatus | ''>('')
  const [categoryId, setCategoryId] = useState('')
  // undefined = closed, null = adding
  const [editing, setEditing] = useState<Product | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Product | null>(null)
  const [managing, setManaging] = useState(false)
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
      <TeamHeader
        title="Products"
        subtitle={isLoading ? 'Your catalogue' : `${total} product${total === 1 ? '' : 's'}`}
        backTo="/admin"
        action={
          <Button size="sm" className="h-10 gap-1.5" onClick={() => setEditing(null)}>
            <Plus size={15} /> Add
          </Button>
        }
      />
      <div className="mx-auto w-full max-w-5xl space-y-3 px-4 pb-10 pt-4 md:px-6">
        <SearchBox value={search} onSubmit={setSearch} placeholder="Search by name or barcode…" />
        <div className="flex flex-wrap gap-2">
          <select value={status} onChange={(e) => setStatus(e.target.value as ProductStatus | '')} aria-label="Status" className={`${SELECT_CLASSES} min-w-0 flex-1 sm:max-w-48`}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <Button variant="secondary" className="h-11 shrink-0 gap-1.5" onClick={() => setManaging(true)}>
            <Shapes size={15} /> Categories & taxes
          </Button>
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

        {isLoading ? (
          <PageLoader />
        ) : isError ? (
          <p role="alert" className="py-10 text-center text-[13px] text-[var(--error)]">
            {errorText(error)}
          </p>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">{filtered ? 'No products match. Try a different search, category or status.' : 'No products yet. Tap Add to create your first one.'}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((product) => {
              const category = categoryName(product.category_id)
              return (
                <li key={product.id} className="flex min-w-0 items-start gap-1 rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]">
                  <button type="button" onClick={() => setEditing(product)} className="min-w-0 flex-1 rounded-2xl p-3.5 text-left hover:bg-[var(--surface-hover)]">
                    <span className="block break-words text-[14px] font-semibold text-[var(--text-h)]">{product.name}</span>
                    {product.description && <span className="mt-0.5 line-clamp-2 text-[12px] text-[var(--text-muted)]">{product.description}</span>}
                    <span className="mt-2 flex flex-wrap items-baseline gap-x-1.5">
                      <span className="font-mono-num text-[17px] font-semibold text-[var(--accent-strong)]">{rupees(product.selling_price)}</span>
                      <span className="text-[12px] text-[var(--text-muted)]">/ {product.unit}</span>
                      {product.mrp > product.selling_price && <span className="font-mono-num text-[12px] text-[var(--text-muted)] line-through">{rupees(product.mrp)}</span>}
                    </span>
                    <span className="mt-2 flex flex-wrap gap-1.5">
                      <Badge tone={product.status === 'active' ? 'success' : 'neutral'}>{product.status === 'active' ? 'Active' : 'Inactive'}</Badge>
                      {category && <Badge tone="neutral">{category}</Badge>}
                      {product.ai_notes && (
                        <Badge tone="accent">
                          <Sparkles size={10} aria-hidden /> AI trained
                        </Badge>
                      )}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(product)}
                    aria-label={`Delete ${product.name}`}
                    title="Delete product"
                    className="mr-1.5 mt-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--error)] hover:bg-[var(--surface-hover)]"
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
      {editing !== undefined && <ProductFormDialog key={editing?.id ?? 'new'} product={editing} onClose={() => setEditing(undefined)} />}
      {deleting && <DeleteProductDialog key={deleting.id} product={deleting} onClose={() => setDeleting(null)} />}
      {managing && <CategoriesTaxesDialog onClose={() => setManaging(false)} />}
    </div>
  )
}
