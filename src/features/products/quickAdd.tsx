// Small "add one" rows for categories and taxes. They sit inside another dialog, so they open in
// place instead of stacking a second popup on a phone.
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { errorText } from '@/features/team/teamUtils'
import { useCreateCategory, useCreateTax, useProductCategories, useProductTaxes } from './productQueries'

const sameName = (list: { name: string }[], name: string) => list.some((x) => x.name.trim().toLowerCase() === name.toLowerCase())

export function QuickAddCategory({ onAdded }: { onAdded?: (id: string) => void }) {
  const { data: categories = [] } = useProductCategories()
  const create = useCreateCategory()
  const [name, setName] = useState('')
  const trimmed = name.trim()
  const taken = trimmed !== '' && sameName(categories, trimmed)

  function add() {
    if (!trimmed || taken || create.isPending) return
    create.mutate(trimmed, {
      onSuccess: (category) => {
        setName('')
        onAdded?.(category.id)
      },
    })
  }

  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="New category name" aria-label="New category name" maxLength={100} />
        <Button variant="secondary" className="shrink-0" onClick={add} disabled={!trimmed || taken || create.isPending}>
          {create.isPending ? 'Adding…' : 'Add'}
        </Button>
      </div>
      {(taken || create.isError) && (
        <p role="alert" className="text-[12px] text-[var(--error)]">
          {taken ? 'That category already exists.' : errorText(create.error)}
        </p>
      )}
    </div>
  )
}

export function QuickAddTax({ onAdded }: { onAdded?: (id: string) => void }) {
  const { data: taxes = [] } = useProductTaxes()
  const create = useCreateTax()
  const [name, setName] = useState('')
  const [rate, setRate] = useState('')
  const trimmed = name.trim()
  const rateNumber = Number(rate)
  const rateValid = rate.trim() !== '' && rateNumber >= 0 && rateNumber <= 100
  const taken = trimmed !== '' && sameName(taxes, trimmed)

  function add() {
    if (!trimmed || !rateValid || taken || create.isPending) return
    create.mutate(
      { name: trimmed, rate: rateNumber },
      {
        onSuccess: (tax) => {
          setName('')
          setRate('')
          onAdded?.(tax.id)
        },
      },
    )
  }

  const problem = taken ? 'A tax with that name already exists.' : rate !== '' && !rateValid ? 'The rate must be between 0 and 100.' : create.isError ? errorText(create.error) : ''

  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tax name, e.g. GST 18%" aria-label="Tax name" maxLength={100} className="min-w-0 flex-1" />
        <Input type="number" inputMode="decimal" min="0" max="100" value={rate} onChange={(e) => setRate(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="%" aria-label="Tax rate in percent" className="w-20 shrink-0" />
        <Button variant="secondary" className="shrink-0" onClick={add} disabled={!trimmed || !rateValid || taken || create.isPending}>
          {create.isPending ? 'Adding…' : 'Add'}
        </Button>
      </div>
      {problem && (
        <p role="alert" className="text-[12px] text-[var(--error)]">
          {problem}
        </p>
      )}
    </div>
  )
}
