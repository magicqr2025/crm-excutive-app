import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Check, IndianRupee, NotebookPen, Package, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ContactPicker } from '@/components/ui/ContactPicker'
import { Input, Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { useActiveProducts, useCreateDeal } from '@/api/queries'
import type { CrmContact } from '@/api/crmApi'
import { FormSection } from '@/features/meetings/MeetingCreateForm'
import { canGoBack } from '@/lib/history'

/** A new deal on its own page. */
export function AddDealPage() {
  const prefillContact = (useLocation().state as { prefillContact?: CrmContact } | null)?.prefillContact ?? null
  const navigate = useNavigate()
  const { show } = useToast()
  const createDeal = useCreateDeal()
  const { data: products = [] } = useActiveProducts()
  const [contact, setContact] = useState<CrmContact | null>(prefillContact)
  const [productId, setProductId] = useState('')
  const [dealName, setDealName] = useState('')
  const [dealAmount, setDealAmount] = useState('')
  const [dealDetails, setDealDetails] = useState('')
  const missing = !contact ? 'Choose a contact first.' : !dealName.trim() ? 'Enter the deal name.' : !dealAmount ? 'Enter the amount.' : ''

  function chooseProduct(id: string) {
    setProductId(id)
    const product = products.find((p) => p.id === id)
    if (!product) return
    // Fills the name and amount if still empty — both stay editable.
    if (!dealName.trim()) setDealName(product.name)
    if (!dealAmount && product.selling_price > 0) setDealAmount(String(product.selling_price))
  }

  function submit() {
    if (!contact || missing) return
    createDeal.mutate(
      { contactId: contact.id, productId: productId || undefined, dealName: dealName.trim(), dealAmount: Number(dealAmount), dealDetails: dealDetails.trim() || undefined },
      {
        onSuccess: () => {
          show({ title: 'Deal added', tone: 'success' })
          if (canGoBack()) navigate(-1)
          else navigate('/deals', { replace: true })
        },
        onError: (err) => show({ title: err instanceof Error ? err.message : 'Failed to add deal', tone: 'error' }),
      },
    )
  }

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg)]">
      <div className="mx-auto w-full max-w-xl space-y-2.5 p-3 sm:p-4">
        <FormSection icon={UserRound} title="Contact">
          <ContactPicker value={contact} onChange={setContact} />
        </FormSection>
        <FormSection icon={Package} title="Product (optional)">
          <select
            aria-label="Product"
            value={productId}
            onChange={(e) => chooseProduct(e.target.value)}
            className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-h)]"
          >
            <option value="">No product</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </FormSection>
        <FormSection icon={IndianRupee} title="Deal">
          <Input aria-label="Deal name" value={dealName} onChange={(e) => setDealName(e.target.value)} placeholder="Deal name, e.g. Annual plan upgrade" />
          <Input type="number" inputMode="decimal" aria-label="Amount" value={dealAmount} onChange={(e) => setDealAmount(e.target.value)} placeholder="Amount ₹" />
        </FormSection>
        <FormSection icon={NotebookPen} title="Details (optional)">
          <Textarea aria-label="Details" value={dealDetails} onChange={(e) => setDealDetails(e.target.value)} rows={3} placeholder="Notes about this deal…" />
        </FormSection>
        {/* Stays in reach at the bottom of the screen. */}
        <div className="sticky bottom-0 -mx-3 border-t border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 sm:-mx-4 sm:px-4">
          {missing && <p className="mb-1.5 text-center text-[12px] text-[var(--text-muted)]">{missing}</p>}
          <Button className="h-11 w-full justify-center" onClick={submit} disabled={Boolean(missing) || createDeal.isPending}>
            <Check size={16} />
            {createDeal.isPending ? 'Saving…' : 'Save deal'}
          </Button>
        </div>
      </div>
    </div>
  )
}
