import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { NotebookPen, Trash2 } from 'lucide-react'
import { deleteProject, updateProject, type Project } from '@/api/projectsApi'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { Section, TeamHeader, ToggleRow } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { useAllProjects, useProjectChange } from './projectQueries'
import { ProjectMembers } from './ProjectMembers'
import { ProjectStatuses } from './ProjectStatuses'

/** Admin: one project's name, members and statuses. */
export function ProjectPage() {
  const { projectId } = useParams()
  const query = useAllProjects()
  const project = query.data?.find((p) => p.id === projectId)

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <TeamHeader title={project?.name ?? 'Project'} subtitle="Name, members and statuses." backTo="/admin/projects" />
      <div className="mx-auto w-full max-w-3xl space-y-3 px-4 pb-10 pt-4 md:px-6">
        {project ? (
          <ProjectDetail key={project.id} project={project} />
        ) : query.isLoading ? (
          <PageLoader />
        ) : (
          <p role={query.isError ? 'alert' : undefined} className="py-10 text-center text-[13px] text-[var(--text-muted)]">
            {query.isError ? errorText(query.error) : 'This project no longer exists.'}
          </p>
        )}
      </div>
    </div>
  )
}

function ProjectDetail({ project }: { project: Project }) {
  const navigate = useNavigate()
  const { show } = useToast()
  const [name, setName] = useState(project.name)
  const [deleting, setDeleting] = useState(false)
  const update = useProjectChange(
    (patch: { name?: string; isActive?: boolean }) => updateProject(project.id, patch),
    () => show({ title: 'Project saved', tone: 'success' }),
  )
  const remove = useProjectChange(
    () => deleteProject(project.id),
    () => {
      show({ title: 'Project deleted', tone: 'success' })
      navigate('/admin/projects', { replace: true })
    },
    { leaveFirst: true },
  )
  const renamed = name.trim() !== '' && name.trim() !== project.name

  function rename(e: FormEvent) {
    e.preventDefault()
    if (renamed && !update.isPending) update.mutate({ name: name.trim() })
  }

  return (
    <>
      <Section title="Details" hint="A new name also shows on the project's existing tasks.">
        <form onSubmit={rename} className="space-y-2">
          <Field label="Project name *">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className="h-11" />
          </Field>
          {renamed && (
            <Button type="submit" className="h-11 w-full justify-center sm:w-auto" disabled={update.isPending}>
              Save name
            </Button>
          )}
        </form>
        <div className="rounded-xl ring-1 ring-[var(--border)]">
          <ToggleRow title="Active" text="An inactive project can't be picked for new tasks." checked={project.is_active} disabled={update.isPending} onChange={(isActive) => update.mutate({ isActive })} />
        </div>
      </Section>

      <Button variant="secondary" className="h-11 w-full justify-center gap-1.5" onClick={() => navigate(`/tasks/projects/${project.id}/notes`, { state: { from: `/admin/projects/${project.id}` } })}>
        <NotebookPen size={15} /> Project notes
      </Button>

      <ProjectMembers project={project} />
      <ProjectStatuses project={project} />

      <Button variant="secondary" className="h-11 w-full justify-center gap-1.5 text-[var(--error)]" onClick={() => setDeleting(true)}>
        <Trash2 size={15} /> Delete project
      </Button>
      {deleting && (
        <ConfirmDialog
          title={`Delete “${project.name}”?`}
          confirmLabel="Delete project"
          busy={remove.isPending}
          onConfirm={() => remove.mutate(undefined, { onError: () => setDeleting(false) })}
          onClose={() => setDeleting(false)}
        >
          <p>This can't be undone. A project that tasks already use can't be deleted: switch Active off instead.</p>
        </ConfirmDialog>
      )}
    </>
  )
}
