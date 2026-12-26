import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Eye, Plus, ShieldCheck, User } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { TeamHeader } from './teamParts'
import { useCreateRole, useRoles } from './teamQueries'
import { errorText } from './teamUtils'

export function RolesPage() {
  const { data: roles = [], isLoading, isError, error, refetch } = useRoles()
  const [adding, setAdding] = useState(false)

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      <TeamHeader title="Roles & Permissions" backTo="/admin" />
      <div className="mx-auto w-full max-w-4xl space-y-3 px-3 pb-10 pt-3 sm:px-4">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 px-1 text-[13px] text-[var(--text-muted)]">
            {!isLoading && !isError && (
              <span className="font-semibold text-[var(--text-h)]">
                {roles.length} role{roles.length === 1 ? '' : 's'}
              </span>
            )}
            <span className="block text-[12px]">Choose what each role can see and do.</span>
          </p>
          <button type="button" onClick={() => setAdding(true)} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-[13px] font-semibold text-white shadow-sm">
            <Plus size={16} aria-hidden /> Add role
          </button>
        </div>
        {isLoading ? (
          <PageLoader label="Loading roles…" />
        ) : isError ? (
          <div className="space-y-3 py-10 text-center">
            <p className="text-[13px] text-[var(--error)]">{errorText(error)}</p>
            <Button variant="secondary" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : roles.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">No roles yet. Add your first role.</p>
        ) : (
          <ul aria-label="Roles" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {roles.map((role) => {
              const seesAll = role.sees_all_by_name || role.sees_all_data
              const Icon = seesAll ? Eye : User
              return (
                <li key={role.id}>
                  <Link to={`/admin/roles/${role.id}`} className="flex h-full items-center gap-3 rounded-2xl bg-[var(--surface)] p-3 shadow-sm ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-bg)] text-[var(--accent-strong)]">
                      <ShieldCheck size={20} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[15px] font-bold leading-tight text-[var(--text-h)]">{role.role}</span>
                      <span className={`mt-1 flex items-center gap-1 text-[12px] font-medium ${seesAll ? 'text-[var(--accent-strong)]' : 'text-[var(--text-muted)]'}`}>
                        <Icon size={13} aria-hidden className="shrink-0" />
                        {seesAll ? 'Sees everyone’s data' : 'Sees only their own records'}
                      </span>
                    </span>
                    <ChevronRight size={18} aria-hidden className="shrink-0 text-[var(--text-muted)]" />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {adding && <AddRoleDialog onClose={() => setAdding(false)} />}
    </div>
  )
}

function AddRoleDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const create = useCreateRole()
  const [name, setName] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || create.isPending) return
    create.mutate(name.trim(), {
      onSuccess: (role) => {
        toast.show({ title: 'Role created. Now choose its permissions.', tone: 'success' })
        navigate(`/admin/roles/${role.id}`)
      },
      onError: (err) => toast.show({ title: errorText(err), tone: 'error' }),
    })
  }

  return (
    <Dialog open onClose={onClose} variant="sheet" className="sm:max-w-sm">
      <Dialog.Header>
        <Dialog.Title>Add role</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <form onSubmit={submit}>
        <Dialog.Body>
          <Field label="Role name">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Field Staff" className="h-11 rounded-2xl" />
          </Field>
        </Dialog.Body>
        <Dialog.Footer>
          <Button type="submit" className="h-12 w-full justify-center rounded-full" disabled={!name.trim() || create.isPending}>
            {create.isPending ? 'Saving…' : 'Add role'}
          </Button>
        </Dialog.Footer>
      </form>
    </Dialog>
  )
}
