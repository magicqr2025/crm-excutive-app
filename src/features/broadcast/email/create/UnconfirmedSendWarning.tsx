import { useState } from 'react'
import { Link } from 'react-router-dom'
import { dismissUnconfirmedWarning, hasUnconfirmedSend } from '@/lib/bulkSendKeys'
import { useAuthStore } from '@/store/useAuthStore'

/** Shown after a bulk email that got no clear answer, here or in Contacts → bulk email. */
export function UnconfirmedSendWarning() {
  const owner = useAuthStore((s) => `${s.activeBusinessId}:${s.user?.id}`)
  const [, setDismissed] = useState(0)
  if (!hasUnconfirmedSend(owner)) return null
  return (
    <div role="alert" className="rounded-2xl border border-[var(--warning)] bg-[var(--warning-bg)] px-4 py-3 text-[13px] text-[var(--text-h)]">
      <p>
        <span className="font-semibold">An earlier send didn't finish clearly, so part or all of it may have gone through.</span> Sending the same template to the
        same people again is safe. Before changing either, check the email list.
      </p>
      <div className="mt-2 flex flex-wrap gap-4 font-semibold">
        <Link to="/admin/broadcasts?channel=email" className="underline">
          Open the email list
        </Link>
        <button
          type="button"
          className="underline"
          onClick={() => {
            dismissUnconfirmedWarning(owner)
            setDismissed((n) => n + 1)
          }}
        >
          I've checked, hide this
        </button>
      </div>
    </div>
  )
}
