// The product form's text fields, their checks, and what is sent to the server.
import type { DiscountType, Product, ProductInput, ProductStatus } from '@/api/productsApi'

/** Same list as orm-whatsapp. */
export const UNITS = ['pcs', 'license', 'hr', 'box', 'kg']

/** The largest price the database can hold. */
const MAX_PRICE = 99_999_999.99

export interface ProductDraft {
  name: string
  categoryId: string
  status: ProductStatus
  sellingPrice: string
  mrp: string
  purchasePrice: string
  unit: string
  taxId: string
  discountType: DiscountType
  discountValue: string
  barcode: string
  description: string
  aiNotes: string
}

export function draftOf(p: Product | null): ProductDraft {
  return {
    name: p?.name ?? '',
    categoryId: p?.category_id ?? '',
    status: p?.status ?? 'active',
    sellingPrice: p ? String(p.selling_price) : '',
    mrp: p ? String(p.mrp) : '',
    purchasePrice: p ? String(p.purchase_price) : '',
    unit: p?.unit ?? UNITS[0],
    taxId: p?.tax_id ?? '',
    discountType: p?.discount_type ?? 'flat',
    discountValue: p ? String(p.discount_value) : '',
    barcode: p?.barcode ?? '',
    description: p?.description ?? '',
    aiNotes: p?.ai_notes ?? '',
  }
}

type NumberField = 'sellingPrice' | 'mrp' | 'purchasePrice' | 'discountValue'

/** Messages for the number fields that can't be saved. An empty field is fine here and counts as 0. */
export function draftProblems(d: ProductDraft): Partial<Record<NumberField, string>> {
  const problems: Partial<Record<NumberField, string>> = {}
  for (const key of ['sellingPrice', 'mrp', 'purchasePrice', 'discountValue'] as const) {
    const value = Number(d[key])
    if (!Number.isFinite(value) || value < 0) problems[key] = 'Enter 0 or more'
    else if (value > MAX_PRICE) problems[key] = 'Too large'
  }
  if (!problems.discountValue && d.discountType === 'percentage' && Number(d.discountValue) > 100) problems.discountValue = "Can't be over 100%"
  return problems
}

export function inputOf(d: ProductDraft): ProductInput {
  return {
    name: d.name.trim(),
    category_id: d.categoryId || null,
    status: d.status,
    selling_price: Number(d.sellingPrice),
    mrp: Number(d.mrp),
    purchase_price: Number(d.purchasePrice),
    unit: d.unit,
    tax_id: d.taxId || null,
    discount_type: d.discountType,
    discount_value: Number(d.discountValue),
    barcode: d.barcode.trim(),
    description: d.description.trim(),
    ai_notes: d.aiNotes.trim(),
  }
}

export function changedFields(before: ProductInput, after: ProductInput): Partial<ProductInput> {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => before[key as keyof ProductInput] !== value))
}
