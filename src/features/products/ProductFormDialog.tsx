import { useState } from 'react'
import { Plus, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input, Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import type { DiscountType, Product, ProductStatus } from '@/api/productsApi'
import { errorText, SELECT_CLASSES } from '@/features/team/teamUtils'
import { useProductCategories, useProductTaxes, useSaveProduct } from './productQueries'
import { QuickAddCategory, QuickAddTax } from './quickAdd'
import { changedFields, draftOf, draftProblems, inputOf, UNITS, type ProductDraft } from './productForm'

const AI_NOTES_MAX = 5000

/** Add (product = null) or edit one product. */
export function ProductFormDialog({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { show } = useToast()
  const save = useSaveProduct()
  const { data: categories = [] } = useProductCategories()
  const { data: taxes = [] } = useProductTaxes()
  const [draft, setDraft] = useState<ProductDraft>(() => draftOf(product))
  const [addingCategory, setAddingCategory] = useState(false)
  const [addingTax, setAddingTax] = useState(false)

  const set = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const problems = draftProblems(draft)
  // An edit sends only what changed, so it can't undo someone else's change to another field.
  const patch = product ? changedFields(inputOf(draftOf(product)), inputOf(draft)) : null
  const canSave = Object.keys(problems).length === 0 && draft.name.trim() !== '' && draft.sellingPrice.trim() !== '' && (!patch || Object.keys(patch).length > 0)
  const units = UNITS.includes(draft.unit) ? UNITS : [draft.unit, ...UNITS]

  function submit() {
    if (!canSave || save.isPending) return
    save.mutate(
      { id: product?.id ?? null, input: patch ?? inputOf(draft) },
      {
        onSuccess: () => {
          show({ title: product ? 'Product updated' : 'Product added', tone: 'success' })
          onClose()
        },
      },
    )
  }

  const close = () => !save.isPending && onClose()
  const money = (key: 'sellingPrice' | 'mrp' | 'purchasePrice', label: string) => (
    <Field label={label} error={problems[key]}>
      <Input type="number" inputMode="decimal" min="0" step="0.01" value={draft[key]} onChange={(e) => set(key, e.target.value)} placeholder="0" />
    </Field>
  )

  return (
    <Dialog open onClose={close}>
      <Dialog.Header>
        <Dialog.Title>{product ? 'Edit product' : 'Add product'}</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      <Dialog.Body className="space-y-4">
        <Field label="Product name *">
          <Input value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="Enter product name" maxLength={200} />
        </Field>

        <div className="space-y-2">
          <Field label="Category">
            <div className="flex gap-2">
              <select value={draft.categoryId} onChange={(e) => set('categoryId', e.target.value)} className={SELECT_CLASSES}>
                <option value="">No category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <AddToggle label="New category" open={addingCategory} onClick={() => setAddingCategory((v) => !v)} />
            </div>
          </Field>
          {addingCategory && (
            <QuickAddCategory
              onAdded={(id) => {
                set('categoryId', id)
                setAddingCategory(false)
              }}
            />
          )}
        </div>

        <Field label="Status" hint={draft.status === 'inactive' ? "Inactive products aren't offered on new deals and sales." : undefined}>
          <select value={draft.status} onChange={(e) => set('status', e.target.value as ProductStatus)} className={SELECT_CLASSES}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </Field>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {money('sellingPrice', 'Selling price (₹) *')}
          {money('mrp', 'MRP (₹)')}
          {money('purchasePrice', 'Purchase price (₹)')}
        </div>

        <Field label="Unit">
          <select value={draft.unit} onChange={(e) => set('unit', e.target.value)} className={SELECT_CLASSES}>
            {units.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </Field>

        <div className="space-y-2">
          <Field label="Tax">
            <div className="flex gap-2">
              <select value={draft.taxId} onChange={(e) => set('taxId', e.target.value)} className={SELECT_CLASSES}>
                <option value="">No tax</option>
                {taxes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.rate}%)
                  </option>
                ))}
              </select>
              <AddToggle label="New tax" open={addingTax} onClick={() => setAddingTax((v) => !v)} />
            </div>
          </Field>
          {addingTax && (
            <QuickAddTax
              onAdded={(id) => {
                set('taxId', id)
                setAddingTax(false)
              }}
            />
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Discount type">
            <select value={draft.discountType} onChange={(e) => set('discountType', e.target.value as DiscountType)} className={SELECT_CLASSES}>
              <option value="flat">Flat (₹)</option>
              <option value="percentage">Percentage (%)</option>
            </select>
          </Field>
          <Field label="Discount value" error={problems.discountValue}>
            <Input type="number" inputMode="decimal" min="0" step="0.01" value={draft.discountValue} onChange={(e) => set('discountValue', e.target.value)} placeholder="0" />
          </Field>
        </div>

        <Field label="Barcode" hint="Optional">
          <Input value={draft.barcode} onChange={(e) => set('barcode', e.target.value)} maxLength={100} />
        </Field>
        <Field label="Description" hint="Optional">
          <Textarea value={draft.description} onChange={(e) => set('description', e.target.value)} rows={3} />
        </Field>

        {/* The one place a product's AI knowledge lives; AI agents set to use the product catalog read it. */}
        <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-bg)] p-3.5">
          <label htmlFor="product-ai-notes" className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--accent-strong)]">
            <Sparkles size={14} aria-hidden /> AI agent training
          </label>
          <p className="mt-1 text-[12px] text-[var(--text)]">
            Add what the description doesn't say: who it's for, common questions and answers, objections, what to offer or never promise. AI agents that use your product catalog read this when they chat with customers.
          </p>
          <Textarea
            id="product-ai-notes"
            value={draft.aiNotes}
            onChange={(e) => set('aiNotes', e.target.value)}
            rows={5}
            maxLength={AI_NOTES_MAX}
            placeholder="e.g. Best for teams of 5 or more. If they ask for a trial, offer a demo only."
            className="mt-2.5"
          />
          <p className="mt-1 text-right font-mono-num text-[11px] text-[var(--text-muted)]">
            {draft.aiNotes.length.toLocaleString()} / {AI_NOTES_MAX.toLocaleString()}
          </p>
        </div>

        {save.isError && (
          <p role="alert" className="text-[13px] text-[var(--error)]">
            {errorText(save.error)}
          </p>
        )}
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={close} disabled={save.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={!canSave || save.isPending}>
          {save.isPending ? 'Saving…' : product ? 'Save changes' : 'Add product'}
        </Button>
      </Dialog.Footer>
    </Dialog>
  )
}

function AddToggle({ label, open, onClick }: { label: string; open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={open}
      title={label}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
    >
      <Plus size={16} className={open ? 'rotate-45' : undefined} />
    </button>
  )
}
