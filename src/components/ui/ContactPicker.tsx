import { useState } from 'react'
import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/Input'
import { useContactSearch } from '@/api/queries'
import type { CrmContact } from '@/api/crmApi'

interface ContactPickerProps {
  value: CrmContact | null
  onChange: (contact: CrmContact | null) => void
}

// Searches only when the search button (or Enter) is pressed, never while typing: each search is a server call.
export function ContactPicker({ value, onChange }: ContactPickerProps) {
  const [search, setSearch] = useState('')
  /** The text last searched for ('' = nothing yet). */
  const [query, setQuery] = useState('')
  const [tooShort, setTooShort] = useState(false)

  const { data: results = [], isFetching, isError, refetch } = useContactSearch(query)
  const typed = search.trim()
  // Results are shown only while the box still holds what was searched for.
  const showResults = query !== '' && query === typed

  function runSearch() {
    if (typed.length < 2) return setTooShort(true)
    // Pressing again on the same text asks the server again, e.g. after a failed search.
    if (typed === query) void refetch()
    else setQuery(typed)
  }

  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium text-[var(--text-h)]">{value.name}</p>
          {value.phone && <p className="font-mono-num text-[11.5px] text-[var(--text-muted)]">{value.phone}</p>}
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
        >
          <X size={14} />
        </button>
      </div>
    )
  }

  return (
    <div className="relative">
      <div className="flex gap-2">
        <Input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setTooShort(false)
          }}
          // Not a <form>: this picker sits inside other forms, so Enter must not submit them.
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            runSearch()
          }}
          placeholder="Name or phone…"
          aria-label="Search a contact by name or phone"
          enterKeyHint="search"
          className="h-11 min-w-0 flex-1"
        />
        <button
          type="button"
          onClick={runSearch}
          disabled={!typed || (showResults && isFetching)}
          aria-label="Search contacts"
          title="Search"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white hover:brightness-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          <Search size={17} />
        </button>
      </div>
      {tooShort && <p className="mt-1.5 text-[12px] text-[var(--text-muted)]">Type at least 2 letters or numbers.</p>}
      {showResults && (
        <div className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-md)]">
          {isFetching ? (
            <p className="px-3 py-2.5 text-[12.5px] text-[var(--text-muted)]">Searching…</p>
          ) : isError ? (
            <p className="px-3 py-2.5 text-[12.5px] text-[var(--error)]">
              Couldn't search contacts — you may not have contacts access yet.
            </p>
          ) : results.length === 0 ? (
            <p className="px-3 py-2.5 text-[12.5px] text-[var(--text-muted)]">No contacts found.</p>
          ) : (
            results.map((contact) => (
              <button
                key={contact.id}
                type="button"
                onClick={() => {
                  onChange(contact)
                  setSearch('')
                  setQuery('')
                }}
                className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-[var(--surface-hover)]"
              >
                <span className="text-[13px] font-medium text-[var(--text-h)]">{contact.name}</span>
                {contact.phone && <span className="font-mono-num text-[11.5px] text-[var(--text-muted)]">{contact.phone}</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
