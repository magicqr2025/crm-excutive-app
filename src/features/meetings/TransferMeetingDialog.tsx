import { useState } from 'react'
import { ChoiceField } from '@/features/tickets/ChoiceField'
import { Button } from '@/components/ui/Button'
import { Field, Textarea } from '@/components/ui/Input'
import type { StaffMember } from '@/api/crmApi'

interface TransferMeetingFormProps {
  staff: StaffMember[]
  currentAssigneeId: string | null
  isSaving: boolean
  onSubmit: (input: { toStaffId: string; remark: string }) => void
}

export function TransferMeetingForm({ staff, currentAssigneeId, isSaving, onSubmit }: TransferMeetingFormProps) {
  const [toStaffId, setToStaffId] = useState('')
  const [remark, setRemark] = useState('')
  const options = staff.filter((s) => s.user_id !== currentAssigneeId)

  return (
    <div className="space-y-4">
      <ChoiceField
        label="Transfer to *"
        value={toStaffId}
        options={options.map((s) => ({ value: s.user_id, label: `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim() || s.user_id }))}
        onChange={setToStaffId}
      />
      <Field label="Reason *" hint="e.g. the client speaks a language this person doesn't. The lead itself does not move.">
        <Textarea value={remark} onChange={(e) => setRemark(e.target.value)} rows={3} className="rounded-2xl" />
      </Field>
      <Button className="h-12 w-full justify-center rounded-2xl" disabled={!toStaffId || remark.trim() === '' || isSaving} onClick={() => onSubmit({ toStaffId, remark: remark.trim() })}>
        {isSaving ? 'Transferring…' : 'Transfer'}
      </Button>
    </div>
  )
}
