import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, FolderKanban, Globe, Lock, Plus } from 'lucide-react'
import { createProject } from '@/api/projectsApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { useAllProjects, useProjectChange } from './projectQueries'

/** Admin: the projects tasks belong to. "General" is built in and isn't listed. */
export function ProjectsPage() {
  const navigate = useNavigate()
  const query = useAllProjects()
  const [name, setName] = useState('')
  const [search, setSearch] = useState('')
  const create = useProjectChange(createProject, (project) => {
    setName('')
    navigate(`/admin/projects/${project.id}`)
  })

  function add(e: FormEvent) {
    e.preventDefault()
    if (name.trim() && !create.isPending) create.mutate(name.trim())
  }

  const projects = query.data ?? []
  const term = search.trim().toLowerCase()
  const visible = projects.filter((p) => !term || p.name.toLowerCase().includes(term))

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <TeamHeader title="Projects" subtitle="Who works on what, and each project's statuses." backTo="/admin" />
      <div className="mx-auto w-full max-w-3xl space-y-3 px-4 pb-10 pt-4 md:px-6">
        <form onSubmit={add} className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="New project, e.g. Website" aria-label="New project name" className="h-11" />
          <Button type="submit" className="h-11 shrink-0 gap-1" disabled={!name.trim() || create.isPending}>
            <Plus size={15} /> Add
          </Button>
        </form>
        {projects.length > 6 && <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search projects…" aria-label="Search projects" className="h-11" />}

        {query.isLoading ? (
          <PageLoader />
        ) : query.isError ? (
          <div className="space-y-3 py-10 text-center">
            <p role="alert" className="text-[13px] text-[var(--error)]">
              {errorText(query.error)}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        ) : visible.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">{term ? 'No projects match.' : 'No projects yet. Add your first one above.'}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {visible.map((p) => (
              <li key={p.id}>
                <Link to={`/admin/projects/${p.id}`} className="flex h-full items-center gap-3 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-bg)] text-[var(--accent-strong)]">
                    <FolderKanban size={19} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[14.5px] font-semibold text-[var(--text-h)]">{p.name}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
                      {p.member_ids.length > 0 ? <Lock size={11} aria-hidden /> : <Globe size={11} aria-hidden />}
                      {p.member_ids.length > 0 ? `${p.member_ids.length} member${p.member_ids.length === 1 ? '' : 's'}` : 'Everyone'}
                      <span aria-hidden>·</span>
                      {p.stages.length === 0 ? 'Default statuses' : `${p.stages.length} status${p.stages.length === 1 ? '' : 'es'}`}
                      {!p.is_active && <Badge>Inactive</Badge>}
                    </span>
                  </span>
                  <ChevronRight size={17} aria-hidden className="shrink-0 text-[var(--text-muted)]" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
