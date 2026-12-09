import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, Plus, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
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
    <div className="flex h-full flex-col overflow-y-auto">
      <TeamHeader
        title="Roles & Permissions"
        subtitle="Choose what each role can see and do."
        backTo="/admin"
        action={
          <Button onClick={() => setAdding(true)}>
            <Plus size={15} /> Add role
          </Button>
        }
      />
      <div className="mx-auto w-full max-w-4xl px-4 pb-10 pt-5 md:px-6">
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
          <section aria-label="Roles" className="flex flex-col gap-3">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Roles <span className="font-mono-num">({roles.length})</span>
            </h2>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {roles.map((role) => {
                const seesAll = role.sees_all_by_name || role.sees_all_data
                return (
                  <li key={role.id}>
                    <Link
                      to={`/admin/roles/${role.id}`}
                      className="group flex h-full min-h-16 items-center gap-3 rounded-2xl bg-[var(--surface)] p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[var(--border)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-bg)] text-[var(--accent-strong)]">
                        <ShieldCheck size={20} aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-semibold leading-tight text-[var(--text-h)]">{role.role}</span>
                        <span className="mt-1 flex">
                          <Badge tone={seesAll ? 'info' : 'neutral'}>{seesAll ? 'Sees everyone’s data' : 'Sees only their own records'}</Badge>
                        </span>
                      </span>
                      <ArrowUpRight size={16} aria-hidden className="shrink-0 text-[var(--text-muted)] transition-colors group-hover:text-[var(--text-h)]" />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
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
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Field Staff" className="h-11" />
          </Field>
        </Dialog.Body>
        <Dialog.Footer>
          <Button type="submit" className="w-full justify-center" disabled={!name.trim() || create.isPending}>
            {create.isPending ? 'Saving…' : 'Add role'}
          </Button>
        </Dialog.Footer>
      </form>
    </Dialog>
  )
}
