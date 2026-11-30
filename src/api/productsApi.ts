// The product catalogue (admin area). Same endpoints as orm-whatsapp. The server has no routes to
// change or delete a category or a tax.
import { apiRequest, apiRequestWithMeta } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'
import { toPageResult, type PageResult } from '@/lib/paging'
import { useAuthStore } from '@/store/useAuthStore'

const businessId = () => useAuthStore.getState().activeBusinessId ?? ''

export type ProductStatus = 'active' | 'inactive'
export type DiscountType = 'flat' | 'percentage'

export interface Product {
  id: string
  name: string
  category_id: string | null
  status: ProductStatus
  selling_price: number
  mrp: number
  purchase_price: number
  unit: string
  tax_id: string | null
  discount_type: DiscountType
  discount_value: number
  barcode: string | null
  description: string | null
  /** Extra facts for AI agents: what the description doesn't say. */
  ai_notes: string | null
  created_at: string
}

export type ProductInput = Omit<Product, 'id' | 'created_at' | 'barcode' | 'description' | 'ai_notes'> & {
  // '' clears one of these; the server takes text, not null.
  barcode: string
  description: string
  ai_notes: string
}

export interface ProductFilters {
  search?: string
  status?: ProductStatus
  categoryId?: string
}

export interface ProductCategory {
  id: string
  name: string
}

export interface ProductTax {
  id: string
  name: string
  rate: number
}

export async function fetchProductsPage(opts: ProductFilters & { page: number }): Promise<PageResult<Product>> {
  const params = new URLSearchParams({ business_id: businessId(), page: String(opts.page), per_page: '20' })
  if (opts.search) params.set('search', opts.search)
  if (opts.status) params.set('status', opts.status)
  if (opts.categoryId) params.set('category_id', opts.categoryId)
  const result = await apiRequestWithMeta<Product[]>(`/crm/products/list?${params}`, { headers: crmSessionAuthHeaders() })
  return toPageResult(result.data, result.meta)
}

function send<T>(path: string, method: 'POST' | 'PUT' | 'DELETE', body?: unknown): Promise<T> {
  return apiRequest<T>(path, { method, headers: crmSessionAuthHeaders(), ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
}

const get = <T>(path: string) => apiRequest<T>(path, { headers: crmSessionAuthHeaders() })

export function createProduct(input: ProductInput) {
  // On create the server wants a missing value, not null.
  const { category_id, tax_id, ...rest } = input
  return send<Product>('/crm/products/add', 'POST', {
    business_id: businessId(),
    ...rest,
    ...(category_id ? { category_id } : {}),
    ...(tax_id ? { tax_id } : {}),
  })
}

export const updateProduct = (id: string, patch: Partial<ProductInput>) => send<Product>(`/crm/products/update/${encodeURIComponent(id)}`, 'PUT', patch)

export const deleteProduct = (id: string) => send<void>(`/crm/products/delete/${encodeURIComponent(id)}`, 'DELETE')

export const fetchCategories = () => get<ProductCategory[]>(`/crm/products/categories/list?business_id=${encodeURIComponent(businessId())}`)

export const createCategory = (name: string) => send<ProductCategory>('/crm/products/categories/add', 'POST', { business_id: businessId(), name })

export const fetchTaxes = () => get<ProductTax[]>(`/crm/products/taxes/list?business_id=${encodeURIComponent(businessId())}`)

export const createTax = (input: { name: string; rate: number }) => send<ProductTax>('/crm/products/taxes/add', 'POST', { business_id: businessId(), ...input })
