import { useRef, useState, type FormEvent } from 'react'
import { Check, Download, Pencil, Plus, Search, Tag, Trash2, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { useLabels } from '@/api/queries'
import type { CrmLabel } from '@/api/crmApi'
import { addLabels, deleteLabel, renameLabel } from '@/api/leadSetupApi'
import { downloadCsv } from '@/lib/csv'
import { readLabelNames, splitNames } from '@/features/contacts/admin/importRows'
import { ConfirmDialog, SetupPage } from './setupParts'
import { useSetupAction } from './useSetupAction'

const pill = 'flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-hover)] text-[12.5px] font-semibold text-[var(--text-h)]'

/** The server takes at most this many per request. */
const MAX_PER_SAVE = 500
const REFRESH = ['labels']

export function LabelsPage() {
  const query = useLabels()
  const labels = query.data ?? []
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const [deleting, setDeleting] = useState<CrmLabel | null>(null)
  const add = useSetupAction((names: string[]) => addLabels(names), 'Labels saved', REFRESH)
  const remove = useSetupAction((labelId: string) => deleteLabel(labelId), 'Label deleted', REFRESH)
  const names = splitNames(text)

  async function pick(file: File | undefined) {
    if (!file) return
    try {
      const found = readLabelNames(await file.text())
      if (found.length === 0) toast.show({ title: 'No labels found in that file', tone: 'error' })
      // Added to the box, so they can be checked before saving.
      else setText((current) => [...splitNames(current), ...found].join('\n'))
    } catch {
      toast.show({ title: 'Could not read that file', tone: 'error' })
    }
    if (input.current) input.current.value = ''
  }

  const shown = labels.filter((l) => l.name.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <SetupPage bare title="Labels" subtitle="Tags your team puts on contacts." query={query} action={null}>
      <section aria-label="Add labels" className="space-y-2 rounded-2xl bg-[var(--surface)] p-3 ring-1 ring-[var(--border)]">
        <h2 className="text-[14px] font-semibold text-[var(--text-h)]">Add labels</h2>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} aria-label="New labels" placeholder={'One label per line, or separate with commas\nVIP\nWebinar'} className="rounded-2xl" />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => input.current?.click()} className={pill}>
            <Upload size={14} aria-hidden /> Upload CSV
          </button>
          <button type="button" onClick={() => downloadCsv('labels-template.csv', [['Label'], ['VIP'], ['Webinar']])} className={pill}>
            <Download size={14} aria-hidden /> Template
          </button>
          <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
        </div>
        {names.length > MAX_PER_SAVE && <p className="text-[12px] text-[var(--error)]">Add at most {MAX_PER_SAVE} labels at a time.</p>}
        <Button
          className="h-11 w-full justify-center rounded-full"
          disabled={names.length === 0 || names.length > MAX_PER_SAVE || add.isPending}
          onClick={() => add.mutate(names, { onSuccess: () => setText('') })}
        >
          <Plus size={16} />
          {add.isPending ? 'Adding…' : `Add ${names.length || ''} label${names.length === 1 ? '' : 's'}`}
        </Button>
        <p className="text-center text-[11.5px] text-[var(--text-muted)]">Labels that already exist are not added twice.</p>
      </section>

      <div className="relative">
        <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
        <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search ${labels.length} labels…`} aria-label="Search labels" className="h-11 rounded-full pl-10" />
      </div>
      {shown.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">{labels.length === 0 ? 'No labels yet.' : 'No label matches.'}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {shown.map((label) => (
            <LabelRow key={label.id} label={label} onDelete={() => setDeleting(label)} />
          ))}
        </ul>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete label?"
          confirmLabel="Delete"
          busy={remove.isPending}
          onClose={() => setDeleting(null)}
          onConfirm={() => remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
        >
          “{deleting.name}” will be removed from every contact that has it. This can’t be undone.
        </ConfirmDialog>
      )}
    </SetupPage>
  )
}

function LabelRow({ label, onDelete }: { label: CrmLabel; onDelete: () => void }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(label.name)
  const rename = useSetupAction((next: string) => renameLabel(label.id, next), 'Label renamed', REFRESH)
  const icon = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full'
  const row = 'rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]'

  function submit(e: FormEvent) {
    e.preventDefault()
    if (name.trim() && !rename.isPending) rename.mutate(name.trim(), { onSuccess: () => setEditing(false) })
  }

  if (editing) {
    return (
      <li className={row}>
        <form onSubmit={submit} className="flex items-center gap-1.5 px-2 py-1.5">
          <Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} aria-label="Label name" autoFocus className="min-w-0 flex-1" />
          <button type="submit" aria-label="Save" disabled={!name.trim() || rename.isPending} className={`${icon} text-[var(--accent-strong)]`}>
            <Check size={16} />
          </button>
          <button
            type="button"
            aria-label="Cancel"
            onClick={() => {
              setName(label.name)
              setEditing(false)
            }}
            className={`${icon} text-[var(--text-muted)]`}
          >
            <X size={16} />
          </button>
        </form>
      </li>
    )
  }
  return (
    <li className={`${row} flex items-center gap-2 py-1.5 pl-2.5 pr-2`}>
      <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)]">
        <Tag size={14} />
      </span>
      <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-[var(--text-h)]">{label.name}</span>
      <button type="button" aria-label={`Rename ${label.name}`} onClick={() => setEditing(true)} className={`${icon} bg-[var(--surface-hover)] text-[var(--text-h)]`}>
        <Pencil size={15} />
      </button>
      <button type="button" aria-label={`Delete ${label.name}`} onClick={onDelete} className={`${icon} bg-[var(--error-bg)] text-[var(--error)]`}>
        <Trash2 size={15} />
      </button>
    </li>
  )
}
