import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { useProductCategories, useProductTaxes } from './productQueries'
import { QuickAddCategory, QuickAddTax } from './quickAdd'

export function CategoriesTaxesDialog({ onClose }: { onClose: () => void }) {
  const categories = useProductCategories()
  const taxes = useProductTaxes()
  return (
    <Dialog open onClose={onClose}>
      <Dialog.Header>
        <Dialog.Title>Categories and taxes</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="space-y-5">
        <p className="text-[12.5px] text-[var(--text-muted)]">You can add these. They can't be renamed or deleted yet, so check the spelling first.</p>
        <List title="Categories" query={categories} items={(categories.data ?? []).map((c) => ({ id: c.id, text: c.name }))} empty="No categories yet.">
          <QuickAddCategory />
        </List>
        <List title="Taxes" query={taxes} items={(taxes.data ?? []).map((t) => ({ id: t.id, text: `${t.name} · ${t.rate}%` }))} empty="No taxes yet.">
          <QuickAddTax />
        </List>
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </Dialog.Footer>
    </Dialog>
  )
}

function List({
  title,
  query,
  items,
  empty,
  children,
}: {
  title: string
  query: { isLoading: boolean; isError: boolean }
  items: { id: string; text: string }[]
  empty: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-[14px] font-semibold text-[var(--text-h)]">{title}</h3>
      {query.isLoading ? (
        <p className="text-[13px] text-[var(--text-muted)]">Loading…</p>
      ) : query.isError ? (
        <p role="alert" className="text-[13px] text-[var(--error)]">
          Could not load this list.
        </p>
      ) : items.length === 0 ? (
        <p className="text-[13px] text-[var(--text-muted)]">{empty}</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <li key={item.id} className="rounded-full border border-[var(--border)] px-3 py-1 text-[12.5px] text-[var(--text-h)]">
              {item.text}
            </li>
          ))}
        </ul>
      )}
      {children}
    </section>
  )
}
