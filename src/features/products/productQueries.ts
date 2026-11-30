import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from '@/api/productsApi'
import { usePagedList } from '@/lib/usePagedList'

export function useProductPage(filters: api.ProductFilters) {
  return usePagedList({ queryKey: ['products', 'catalog', filters], fetchPage: (page) => api.fetchProductsPage({ ...filters, page }) })
}

export function useProductCategories() {
  return useQuery({ queryKey: ['product-categories'], queryFn: api.fetchCategories })
}

export function useProductTaxes() {
  return useQuery({ queryKey: ['product-taxes'], queryFn: api.fetchTaxes })
}

/** ['products'] also covers the product pickers on deals, payments and leads. */
function useRefresh(key: string) {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: [key] })
}

export function useSaveProduct() {
  const refresh = useRefresh('products')
  return useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: Partial<api.ProductInput> }) =>
      id ? api.updateProduct(id, input) : api.createProduct(input as api.ProductInput),
    onSuccess: refresh,
  })
}

export function useDeleteProduct() {
  const refresh = useRefresh('products')
  return useMutation({ mutationFn: api.deleteProduct, onSuccess: refresh })
}

export function useCreateCategory() {
  const refresh = useRefresh('product-categories')
  return useMutation({ mutationFn: api.createCategory, onSuccess: refresh })
}

export function useCreateTax() {
  const refresh = useRefresh('product-taxes')
  return useMutation({ mutationFn: api.createTax, onSuccess: refresh })
}
