import { useState, type FormEvent } from 'react'
import { ChevronDown, ChevronUp, MoreVertical, Pencil, Plus, Trash2, Workflow } from 'lucide-react'
import { createStage, deleteStage, reorderStages, updateStage, type Project, type ProjectStage } from '@/api/projectsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Input'
import { ColorPicker, ConfirmDialog } from '@/features/leadSetup/setupParts'
import { PALETTE } from '@/features/leadSetup/palette'
import { Section, ToggleRow } from '@/features/team/teamParts'
import { useProjectChange } from './projectQueries'

/** A project's own statuses (its board columns). Tasks start in the first; the last stage means done. */
export function ProjectStatuses({ project }: { project: Project }) {
  /** 'new' = adding; a stage = editing it; null = closed. */
  const [editing, setEditing] = useState<ProjectStage | 'new' | null>(null)
  const [deleting, setDeleting] = useState<ProjectStage | null>(null)
  // The status whose Edit / Delete choices are open.
  const [menu, setMenu] = useState<ProjectStage | null>(null)
  const stages = project.stages
  const reorder = useProjectChange((ids: string[]) => reorderStages(project.id, ids))
  const remove = useProjectChange(
    (id: string) => deleteStage(id),
    () => setDeleting(null),
  )
  // The last stage stays at the bottom, so nothing moves to or past it.
  const lastMovable = stages.some((s) => s.is_final) ? stages.length - 2 : stages.length - 1

  function move(index: number, by: -1 | 1) {
    const ids = stages.map((s) => s.id)
    ;[ids[index], ids[index + by]] = [ids[index + by], ids[index]]
    reorder.mutate(ids)
  }

  return (
    <Section
      icon={<Workflow size={18} />}
      title="Statuses"
      hint={
        stages.length === 0
          ? 'None yet, so this project uses the default ones: To do, Ongoing, In review, Completed. Add them in the order work moves.'
          : 'Top to bottom is the order of work. New tasks start in the first; moving a task to the last stage completes it. Changing the order can change a task’s status.'
      }
    >
      {stages.length > 0 && (
        <ol className="space-y-2">
          {stages.map((stage, index) => (
            <li key={stage.id} className="flex items-center gap-1 rounded-xl py-1 pl-3 pr-1 ring-1 ring-[var(--border)]">
              <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: stage.color }} />
              <span className="min-w-0 flex-1 pl-1.5">
                <span className="block break-words text-[14px] font-medium text-[var(--text-h)]">{stage.name}</span>
                {stage.is_final && <Badge tone="success">Last stage</Badge>}
              </span>
              <Button variant="ghost" className="h-11 w-9 shrink-0 justify-center p-0" onClick={() => move(index, -1)} disabled={stage.is_final || index === 0 || reorder.isPending} aria-label={`Move ${stage.name} up`}>
                <ChevronUp size={17} />
              </Button>
              <Button variant="ghost" className="h-11 w-9 shrink-0 justify-center p-0" onClick={() => move(index, 1)} disabled={stage.is_final || index >= lastMovable || reorder.isPending} aria-label={`Move ${stage.name} down`}>
                <ChevronDown size={17} />
              </Button>
              <Button variant="ghost" className="h-11 w-9 shrink-0 justify-center p-0" onClick={() => setMenu(stage)} aria-label={`More for ${stage.name}`} aria-haspopup="dialog">
                <MoreVertical size={18} />
              </Button>
            </li>
          ))}
        </ol>
      )}
      <Button className="h-11 w-full justify-center gap-1.5 rounded-xl sm:w-auto" onClick={() => setEditing('new')}>
        <Plus size={15} /> Add status
      </Button>

      {menu && (
        <Dialog open variant="sheet" onClose={() => setMenu(null)} className="sm:max-w-sm">
          <Dialog.Header>
            <Dialog.Title>{menu.name}</Dialog.Title>
            <Dialog.CloseButton onClose={() => setMenu(null)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setEditing(menu)
                setMenu(null)
              }}
              className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
            >
              <Pencil size={17} aria-hidden /> Edit
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleting(menu)
                setMenu(null)
              }}
              className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-[var(--error)] hover:bg-[var(--error-bg)]"
            >
              <Trash2 size={17} aria-hidden /> Delete
            </button>
          </Dialog.Body>
        </Dialog>
      )}
      {editing && <StageDialog projectId={project.id} stage={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog title={`Delete “${deleting.name}”?`} confirmLabel="Delete status" busy={remove.isPending} onConfirm={() => remove.mutate(deleting.id)} onClose={() => setDeleting(null)}>
          <p>Its tasks aren't deleted: they move to another of the project's statuses. The remaining statuses are worked out again, so some tasks can change status.</p>
        </ConfirmDialog>
      )}
    </Section>
  )
}

function StageDialog({ projectId, stage, onClose }: { projectId: string; stage: ProjectStage | null; onClose: () => void }) {
  const [name, setName] = useState(stage?.name ?? '')
  const [color, setColor] = useState(stage?.color ?? PALETTE[0])
  const [isFinal, setIsFinal] = useState(stage?.is_final ?? false)
  const save = useProjectChange(
    () =>
      stage
        ? updateStage(stage.id, { name: name.trim(), color, isFinal: isFinal === stage.is_final ? undefined : isFinal })
        : createStage(projectId, { name: name.trim(), color }),
    onClose,
  )

  function submit(e: FormEvent) {
    e.preventDefault()
    if (name.trim() && !save.isPending) save.mutate(undefined)
  }

  return (
    <Dialog open onClose={onClose} variant="sheet">
      <Dialog.Header>
        <Dialog.Title>{stage ? 'Edit status' : 'New status'}</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <Dialog.Body className="space-y-4">
          <Field label="Name *">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Testing" className="h-11 rounded-xl" />
          </Field>
          <div className="space-y-2">
            <p className="text-[13px] font-medium text-[var(--text-h)]">Colour</p>
            <ColorPicker value={color} onChange={setColor} />
          </div>
          {stage && (
            <div className="rounded-xl ring-1 ring-[var(--border)]">
              <ToggleRow title="Last stage" text="Means done. Only one status can be the last stage." checked={isFinal} onChange={setIsFinal} />
            </div>
          )}
          {stage && isFinal !== stage.is_final && (
            <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
              {isFinal ? 'Tasks now in this status will be marked completed, and it moves to the bottom.' : 'Tasks now in this status will no longer count as completed.'}
              {isFinal ? ' Tasks in the current last stage will no longer count as completed.' : ''}
            </p>
          )}
        </Dialog.Body>
        <Dialog.Footer>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!name.trim() || save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </Dialog.Footer>
      </form>
    </Dialog>
  )
}
