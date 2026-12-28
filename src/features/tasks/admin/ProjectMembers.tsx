import { useState } from 'react'
import { Globe, Lock, Users } from 'lucide-react'
import { setProjectMembers, type Project } from '@/api/projectsApi'
import type { TeamMember } from '@/api/teamApi'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { useTeam } from '@/features/team/teamQueries'
import { Section } from '@/features/team/teamParts'
import { errorText, staffName } from '@/features/team/teamUtils'
import { useProjectChange } from './projectQueries'

/** Who works on the project. No members = open to everyone. */
export function ProjectMembers({ project }: { project: Project }) {
  const team = useTeam()
  const [choosing, setChoosing] = useState(false)
  const people = team.data ?? []
  const isPrivate = project.member_ids.length > 0
  const names = project.member_ids.map((id) => {
    const member = people.find((m) => m.user_id === id)
    return member ? staffName(member) : `Staff #${id}`
  })

  return (
    <Section
      icon={<Users size={18} />}
      title="Members"
      hint={
        isPrivate
          ? 'Private: only these staff (and admins) see this project. A member sees only the tasks they created or are assigned, and only members can be assigned.'
          : 'Open to everyone: every staff member can use this project and sees only their own tasks in it. Choose members to make it private.'
      }
    >
      <p className="flex items-start gap-2 text-[13.5px] text-[var(--text-h)]">
        {isPrivate ? <Lock size={15} className="mt-0.5 shrink-0" aria-hidden /> : <Globe size={15} className="mt-0.5 shrink-0" aria-hidden />}
        <span className="min-w-0 break-words">{isPrivate ? (team.isLoading ? `${project.member_ids.length} members` : names.join(', ')) : 'Everyone'}</span>
      </p>
      <Button className="h-11 w-full justify-center gap-1.5 rounded-xl sm:w-auto" onClick={() => setChoosing(true)}>
        <Users size={15} /> Choose members
      </Button>
      {choosing && (
        <Dialog open onClose={() => setChoosing(false)}>
          <Dialog.Header>
            <Dialog.Title>Project members</Dialog.Title>
            <Dialog.CloseButton onClose={() => setChoosing(false)} />
          </Dialog.Header>
          {team.isError ? (
            <Dialog.Body className="space-y-3 py-8 text-center">
              <p role="alert" className="text-[13px] text-[var(--error)]">
                {errorText(team.error)}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void team.refetch()}>
                Try again
              </Button>
            </Dialog.Body>
          ) : !team.data ? (
            <Dialog.Body>
              <PageLoader />
            </Dialog.Body>
          ) : (
            <MembersForm project={project} team={team.data} onClose={() => setChoosing(false)} />
          )}
        </Dialog>
      )}
    </Section>
  )
}

function MembersForm({ project, team, onClose }: { project: Project; team: TeamMember[]; onClose: () => void }) {
  const { show } = useToast()
  // The server refuses a member list naming anyone who isn't active staff.
  const options = team.filter((m) => m.status === '1')
  const startSelected = project.member_ids.filter((id) => options.some((m) => m.user_id === id))
  const unavailable = project.member_ids.filter((id) => !startSelected.includes(id))
  const [selected, setSelected] = useState(startSelected)
  const [search, setSearch] = useState('')
  const [confirming, setConfirming] = useState(false)

  const nameOf = (id: string) => {
    const member = team.find((m) => m.user_id === id)
    return member ? staffName(member) : `Staff #${id}`
  }
  const dirty = selected.length !== startSelected.length || selected.some((id) => !startSelected.includes(id))
  const removed = project.member_ids.filter((id) => !selected.includes(id))
  const opening = project.member_ids.length > 0 && selected.length === 0
  const closing = project.member_ids.length === 0 && selected.length > 0

  const save = useProjectChange(
    (ids: string[]) => setProjectMembers(project.id, ids),
    () => {
      show({ title: 'Members saved', tone: 'success' })
      onClose()
    },
  )

  const term = search.trim().toLowerCase()
  const visible = options.filter((m) => !term || [staffName(m), m.user_email, m.user_role_type_name].some((v) => v?.toLowerCase().includes(term)))
  const toggle = (id: string) => setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))

  return (
    <>
      <Dialog.Body className="space-y-2">
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search staff…" aria-label="Search staff" className="h-11 rounded-xl" />
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] text-[var(--text-muted)]">{selected.length === 0 ? 'Nobody chosen: open to everyone' : `${selected.length} chosen: private`}</p>
          <Button variant="ghost" className="h-10" onClick={() => setSelected([])} disabled={selected.length === 0}>
            Clear
          </Button>
        </div>
        <ul className="rounded-xl ring-1 ring-[var(--border)]">
          {visible.length === 0 && <li className="px-3 py-3 text-[13px] text-[var(--text-muted)]">No staff found.</li>}
          {visible.map((m) => (
            <li key={m.user_id}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-[var(--surface-hover)]">
                <input type="checkbox" checked={selected.includes(m.user_id)} onChange={() => toggle(m.user_id)} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
                <Avatar name={staffName(m)} size={28} />
                <span className="min-w-0">
                  <span className="block truncate text-[14px] text-[var(--text-h)]">{staffName(m)}</span>
                  <span className="block truncate text-[12px] text-[var(--text-muted)]">{m.user_role_type_name ?? m.user_email}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        {unavailable.length > 0 && (
          <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text)]">
            Not in the list: {unavailable.map(nameOf).join(', ')}. They are no longer active, so saving removes them.
          </p>
        )}
      </Dialog.Body>
      <Dialog.Footer>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => (closing || removed.length > 0 ? setConfirming(true) : save.mutate(selected))} disabled={!dirty || save.isPending}>
          {save.isPending ? 'Saving…' : 'Save members'}
        </Button>
      </Dialog.Footer>
      {confirming && (
        <ConfirmDialog
          title={opening ? 'Open to everyone?' : closing ? 'Make this project private?' : 'Remove members?'}
          confirmLabel="Save members"
          busy={save.isPending}
          onConfirm={() => save.mutate(selected, { onSettled: () => setConfirming(false) })}
          onClose={() => setConfirming(false)}
        >
          {opening ? (
            <p>Every staff member will be able to use “{project.name}”. Each still sees only their own tasks in it.</p>
          ) : closing ? (
            <p>Staff who aren't chosen will no longer see this project or its tasks, including tasks already assigned to them.</p>
          ) : (
            <p>
              <span className="font-semibold">{removed.map(nameOf).join(', ')}</span> will no longer see this project or its tasks, including tasks assigned to them.
            </p>
          )}
        </ConfirmDialog>
      )}
    </>
  )
}
