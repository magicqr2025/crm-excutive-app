import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/useToast'
import type { Product } from '@/api/productsApi'
import { errorText } from '@/features/team/teamUtils'
import { useDeleteProduct, useSaveProduct } from './productQueries'

/**
 * The server refuses to delete a product that leads are marked as interested in, and answers only
 * "Internal server error". So a failed delete explains itself and offers to make the product inactive.
 */
export function DeleteProductDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const { show } = useToast()
  const remove = useDeleteProduct()
  const save = useSaveProduct()
  const busy = remove.isPending || save.isPending
  const close = () => !busy && onClose()

  function confirmDelete() {
    remove.mutate(product.id, {
      onSuccess: () => {
        show({ title: 'Product deleted', tone: 'success' })
        onClose()
      },
    })
  }

  function makeInactive() {
    save.mutate(
      { id: product.id, input: { status: 'inactive' } },
      {
        onSuccess: () => {
          show({ title: 'Product is now inactive', tone: 'success' })
          onClose()
        },
        onError: (err) => show({ title: errorText(err), tone: 'error' }),
      },
    )
  }

  return (
    <Dialog open onClose={close} variant="sheet" className="sm:max-w-sm">
      <Dialog.Header>
        <Dialog.Title>Delete this product?</Dialog.Title>
        <Dialog.CloseButton onClose={close} />
      </Dialog.Header>
      <Dialog.Body className="space-y-2 text-[13.5px] text-[var(--text)]">
        <p>“{product.name}” will be removed for good. This can't be undone.</p>
        <p className="text-[var(--text-muted)]">Existing deals and subscriptions stay, but they will no longer show this product.</p>
        {remove.isError && (
          <div role="alert" className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] p-2.5 text-[13px] text-[var(--warning)]">
            <p className="font-medium">Couldn't delete it ({errorText(remove.error)}).</p>
            <p className="mt-1">
              This usually means some leads are marked as interested in it.
              {product.status === 'active' ? ' You can make it inactive instead, so it is no longer offered.' : ' It is already inactive, so it is no longer offered.'}
            </p>
          </div>
        )}
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={close} disabled={busy}>
          {remove.isError ? 'Close' : 'Cancel'}
        </Button>
        {!remove.isError ? (
          <Button variant="danger" onClick={confirmDelete} disabled={busy}>
            {remove.isPending ? 'Deleting…' : 'Delete product'}
          </Button>
        ) : (
          product.status === 'active' && (
            <Button onClick={makeInactive} disabled={busy}>
              {save.isPending ? 'Saving…' : 'Make inactive'}
            </Button>
          )
        )}
      </Dialog.Footer>
    </Dialog>
  )
}
