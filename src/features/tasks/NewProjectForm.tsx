import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { createProject } from '@/api/projectsApi'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useProjectChange } from './admin/projectQueries'

/** Admin: name a new project. Used by the task list and the board. */
export function NewProjectForm({ onCreated, onManage }: { onCreated: (name: string) => void; onManage: () => void }) {
  const [name, setName] = useState('')
  const create = useProjectChange(createProject, (project) => onCreated(project.name))

  function add(e: FormEvent) {
    e.preventDefault()
    if (name.trim() && !create.isPending) create.mutate(name.trim())
  }

  return (
    <div className="space-y-2">
      <form onSubmit={add} className="flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="New project name" aria-label="New project name" className="h-11 rounded-full" />
        <Button type="submit" className="h-11 shrink-0 gap-1 rounded-full" disabled={!name.trim() || create.isPending}>
          <Plus size={15} /> Create
        </Button>
      </form>
      <button type="button" onClick={onManage} className="w-full py-1.5 text-[13px] font-semibold text-[var(--accent-strong)]">
        Manage projects, members and statuses
      </button>
    </div>
  )
}
