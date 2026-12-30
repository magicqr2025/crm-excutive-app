import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Filter, Search, Upload } from 'lucide-react'
import { ActionTile } from '@/features/campaigns/ActionTile'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'

/** Bulk upload from the Pipelines page. Leads always go into one pipeline, so it is picked first. */
export function BulkUploadPicker({ pipelines }: { pipelines: { id: string; name: string; lead_count: number }[] }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const shown = pipelines.filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <>
      <ActionTile
        icon={Upload}
        label="Bulk upload"
        color="#16a36a"
        disabled={pipelines.length === 0}
        title={pipelines.length === 0 ? 'Create a pipeline first' : undefined}
        onClick={() => {
          setSearch('')
          setOpen(true)
        }}
      />
      {open && (
        <Dialog open onClose={() => setOpen(false)} variant="sheet" className="sm:max-w-md">
          <Dialog.Header>
            <Dialog.Title>Upload into which pipeline?</Dialog.Title>
            <Dialog.CloseButton onClose={() => setOpen(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-2 px-3 py-3">
            {pipelines.length > 6 && (
              <div className="relative">
                <Search size={15} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search pipelines…" aria-label="Search pipelines" className="h-11 rounded-full pl-10" />
              </div>
            )}
            {shown.length === 0 && <p className="py-4 text-center text-[13px] text-[var(--text-muted)]">No pipeline matches.</p>}
            {shown.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => navigate(`/campaigns/${p.id}/upload`)}
                className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5 text-left shadow-[var(--shadow-sm)] hover:bg-[var(--surface-hover)]"
              >
                <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)]">
                  <Filter size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[14px] font-semibold text-[var(--text-h)]">{p.name}</span>
                  <span className="block text-[12px] text-[var(--text-muted)]">
                    {p.lead_count} lead{p.lead_count === 1 ? '' : 's'}
                  </span>
                </span>
                <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                  <ChevronRight size={16} />
                </span>
              </button>
            ))}
          </Dialog.Body>
        </Dialog>
      )}
    </>
  )
}
