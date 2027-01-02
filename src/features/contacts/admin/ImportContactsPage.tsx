import { useRef, useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/layout/PageHeader'
import { useToast } from '@/components/ui/useToast'
import { CountryCodeInput } from '@/components/ui/CountryCodeInput'
import { WrongNumbers } from '@/components/WrongNumbers'
import { ContactUploadLimitNotice, ContactUsageLine, useContactUploadCheck } from '@/components/ContactLimit'
import { checkRows, type CheckedRow } from '@/lib/checkRows'
import { addLeadsToContactGroup } from '@/api/crmApi'
import { createGroup, fetchGroups } from '@/api/leadSetupApi'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Download, Upload } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useLabels, useLeadStatuses } from '@/api/queries'
import { setLeadLabels } from '@/api/crmApi'
import { addLabels, importLead } from '@/api/leadSetupApi'
import { downloadCsv, safeText } from '@/lib/csv'
import { cn } from '@/lib/utils'
import { TEMPLATE_ROWS, readImportRows, type ImportRow } from './importRows'

interface RowResult {
  row: number
  name: string
  ok: boolean
  message: string
}

/** Rows are added one at a time, so each one gets its own result. */
export function ImportContactsPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const { data: statuses = [] } = useLeadStatuses()
  const { data: labels = [] } = useLabels()
  const input = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState<ImportRow[]>([])
  const [fileError, setFileError] = useState('')
  // Added to every imported contact, besides the file's Labels column.
  const [commonLabelIds, setCommonLabelIds] = useState<string[]>([])
  const [labelSearch, setLabelSearch] = useState('')
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [results, setResults] = useState<RowResult[] | null>(null)
  const stop = useRef(false)
  // Used for rows whose number has no country code of its own.
  const [countryCode, setCountryCode] = useState('91')
  // Each row's number checked against its country's length; null when the row has no name or number.
  const checks = useMemo(() => rows.map((r) => (r.name && r.phone ? checkRows([r], countryCode)[0] : null)), [rows, countryCode])
  const checked = checks.filter((c): c is CheckedRow => c !== null)
  const validRows = checked.filter((c) => c.valid)
  const wrongRows = checked.filter((c) => !c.valid)
  const missingCode = checked.filter((c) => !c.ownCode).length
  const upload = useContactUploadCheck(!importing && !results ? validRows : [])

  // Leaving the page stops the import after the row in progress; a refresh is warned about.
  useEffect(() => () => void (stop.current = true), [])
  useEffect(() => {
    if (!importing) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [importing])

  function downloadWrong() {
    downloadCsv('wrong-numbers.csv', [
      ['Name', 'Country Code', 'Mobile Number', 'Email', 'Lead Status', 'Label', 'Group', 'Problem'],
      ...rows.flatMap((r, i) => {
        const check = checks[i]
        if (!check || check.valid) return []
        // A "+971…" number is kept as typed: the + says which country it is.
        const phone = /^[=@]/.test(r.phone) ? `'${r.phone}` : r.phone
        return [[safeText(r.name), check.countryCode, phone, safeText(r.email), safeText(r.statusName), safeText(r.labelNames.join('|')), safeText(r.groupNames.join('|')), check.message]]
      }),
    ])
  }

  function reset() {
    setRows([])
    setFileName('')
    setFileError('')
    setResults(null)
    setCommonLabelIds([])
    setCountryCode('91')
  }

  async function pick(file: File | undefined) {
    if (!file) return
    setFileName(file.name)
    try {
      const parsed = readImportRows(await file.text())
      setRows(parsed)
      setFileError(parsed.length === 0 ? 'No rows found. The file needs a header row and at least one contact.' : '')
    } catch {
      setRows([])
      setFileError('Could not read that file.')
    }
    // So the same file can be chosen again after fixing it.
    if (input.current) input.current.value = ''
  }

  async function start() {
    setImporting(true)
    setProgress(0)
    stop.current = false
    const outcomes: RowResult[] = []

    // Every label named in the file is made sure to exist first, in one request.
    const labelIdByName = new Map<string, string>()
    let labelProblem = ''
    const named = [...new Set(rows.flatMap((r) => r.labelNames))]
    if (named.length > 0) {
      try {
        for (const label of await addLabels(named)) labelIdByName.set(label.name.toLowerCase(), label.id)
      } catch (err) {
        labelProblem = err instanceof Error ? err.message : 'Could not create the labels'
      }
    }

    // Groups named in the file: find each one, creating those that don't exist yet.
    const groupIdByName = new Map<string, string>()
    const groupNames = new Map(rows.flatMap((r) => r.groupNames).map((n) => [n.toLowerCase(), n]))
    let groupProblem = ''
    if (groupNames.size > 0) {
      try {
        for (const g of await fetchGroups()) groupIdByName.set(g.name.toLowerCase(), g.id)
        for (const [key, name] of groupNames) {
          if (!groupIdByName.has(key)) groupIdByName.set(key, (await createGroup({ name, description: null, color: '#6d4cff' })).id)
        }
      } catch (err) {
        groupProblem = err instanceof Error ? err.message : 'Could not create the groups'
      }
    }
    // Filled as contacts are saved, then each group gets its people in one request.
    const groupMembers = new Map<string, { leadId: string; outcome: RowResult }[]>()

    for (let i = 0; i < rows.length && !stop.current; i++) {
      const row = rows[i]
      // Line number in the file: the header is line 1.
      const result = (ok: boolean, message: string) => {
        const outcome: RowResult = { row: i + 2, name: row.name || '(no name)', ok, message }
        outcomes.push(outcome)
        return outcome
      }
      const check = checks[i]
      const status = row.statusName ? statuses.find((s) => s.status !== '0' && s.lead_status.toLowerCase() === row.statusName.toLowerCase()) : undefined
      if (!check || !check.valid) result(false, check?.message ?? 'Missing name or mobile number')
      else if (row.statusName && !status) result(false, `Lead status “${row.statusName}” not found`)
      else {
        try {
          const lead = await importLead({ name: row.name, phone: check.phone, countryCode: check.countryCode, email: row.email || undefined, leadStatusId: status?.id })
          const ids = [...new Set([...commonLabelIds, ...row.labelNames.flatMap((n) => labelIdByName.get(n.toLowerCase()) ?? [])])]
          let note = ''
          if (ids.length > 0) {
            try {
              await setLeadLabels(lead.id, ids)
            } catch {
              note = 'Added, but its labels could not be applied'
            }
          }
          if (!note && labelProblem && row.labelNames.length > 0) note = `Added, but file labels could not be applied (${labelProblem})`
          const outcome = result(true, note)
          for (const groupName of row.groupNames) {
            const groupId = groupIdByName.get(groupName.toLowerCase())
            if (groupId) groupMembers.set(groupId, [...(groupMembers.get(groupId) ?? []), { leadId: lead.id, outcome }])
            else outcome.message = `Added, but not to the group “${groupName}”${groupProblem ? ` (${groupProblem})` : ''}`
          }
        } catch (err) {
          result(false, err instanceof Error ? err.message : 'Could not add this contact')
        }
      }
      setProgress(i + 1)
    }

    for (const [groupId, members] of groupMembers) {
      for (let start = 0; start < members.length; start += 1000) {
        const chunk = members.slice(start, start + 1000)
        try {
          await addLeadsToContactGroup(groupId, chunk.map((m) => m.leadId))
        } catch (err) {
          const reason = err instanceof Error ? err.message : 'request failed'
          for (const m of chunk) m.outcome.message = `Added, but not to a group (${reason})`
        }
      }
    }

    const saved = outcomes.filter((o) => o.ok).length
    toast.show({ title: `Import finished: ${saved} added, ${outcomes.length - saved} skipped`, tone: 'success' })
    setResults(outcomes)
    setImporting(false)
    void queryClient.invalidateQueries()
  }

  const added = results?.filter((r) => r.ok).length ?? 0
  const notes = results?.filter((r) => !r.ok || r.message) ?? []
  const notRun = results ? rows.length - results.length : 0

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader
        title="Import contacts"
        action={
          <Button size="sm" variant="secondary" onClick={() => navigate('/contacts')}>
            <ArrowLeft size={14} /> Contacts
          </Button>
        }
      />
      <div className="mx-auto w-full max-w-2xl space-y-4 p-3 sm:p-4">
        <ContactUsageLine />
        {results ? (
          <>
            <p className="text-[14px] font-semibold text-[var(--text-h)]">
              {added} imported, {results.length - added} skipped{notRun > 0 ? `, ${notRun} not tried (stopped)` : ''}
            </p>
            {notes.length > 0 && (
              <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
                {notes.map((r) => (
                  <li key={r.row} className="px-3 py-2 text-[12.5px]">
                    <span className="block font-medium text-[var(--text-h)]">
                      Row {r.row}: {r.name}
                    </span>
                    <span className={r.ok ? 'text-[var(--warning)]' : 'text-[var(--error)]'}>{r.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <>
            <button type="button" onClick={() => downloadCsv('contacts-import-template.csv', TEMPLATE_ROWS)} className="flex h-9 items-center gap-1.5 text-[13px] font-medium text-[var(--accent-strong)]">
              <Download size={14} /> Sample CSV template
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={() => input.current?.click()}
              className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-[var(--border)] px-4 py-6 text-center disabled:opacity-60"
            >
              <Upload size={20} className="text-[var(--text-muted)]" />
              <span className="break-all text-[13px] text-[var(--text-h)]">{fileName || 'Choose a CSV file'}</span>
            </button>
            <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
            {fileError && <p className="text-[12.5px] text-[var(--error)]">{fileError}</p>}
            {rows.length > 0 && (
              <p className="text-[12.5px] text-[var(--text-muted)]">
                {rows.length} row{rows.length === 1 ? '' : 's'} found, {validRows.length} ready to import. Name and Mobile Number are required. Put several labels or groups in one cell like
                VIP|Diwali.
              </p>
            )}
            {missingCode > 0 && (
              <div className="space-y-1.5 rounded-2xl border border-[var(--border)] p-3">
                <p className="text-[12.5px] text-[var(--text-muted)]">
                  {missingCode} number{missingCode === 1 ? ' has' : 's have'} no country code in the file. Choose the country for {missingCode === 1 ? 'it' : 'them'}.
                </p>
                <CountryCodeInput value={countryCode} onChange={setCountryCode} className="max-w-[240px]" />
              </div>
            )}
            <WrongNumbers rows={wrongRows} onDownload={downloadWrong} />
            <ContactUploadLimitNotice check={upload.check} />
            {labels.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[12.5px] font-medium text-[var(--text-h)]">
                  Add labels to every contact in this file{commonLabelIds.length > 0 ? ` (${commonLabelIds.length} chosen)` : ''}
                </p>
                <input
                  value={labelSearch}
                  onChange={(e) => setLabelSearch(e.target.value)}
                  placeholder="Search labels…"
                  aria-label="Search labels"
                  className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm outline-none focus:border-[var(--accent-border)]"
                />
                <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                  {labels
                    .filter((l) => l.name.toLowerCase().includes(labelSearch.trim().toLowerCase()))
                    .map((l) => {
                      const on = commonLabelIds.includes(l.id)
                      return (
                        <button
                          key={l.id}
                          type="button"
                          aria-pressed={on}
                          disabled={importing}
                          onClick={() => setCommonLabelIds((ids) => (on ? ids.filter((x) => x !== l.id) : [...ids, l.id]))}
                          className={cn('h-9 rounded-full border px-3 text-[12.5px]', on ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] text-[var(--text-h)]')}
                        >
                          {l.name}
                        </button>
                      )
                    })}
                </div>
              </div>
            )}
            {importing && (
              <p role="status" className="text-[13px] font-medium text-[var(--text-h)]">
                Importing {progress} of {rows.length}… Keep this open.
              </p>
            )}
          </>
        )}
        {results ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" className="flex-1 justify-center" onClick={reset}>
              Import another file
            </Button>
            <Button className="flex-1 justify-center" onClick={() => navigate('/contacts')}>
              Go to Contacts
            </Button>
          </div>
        ) : importing ? (
          <Button variant="secondary" className="w-full justify-center" onClick={() => (stop.current = true)}>
            Stop after the current row
          </Button>
        ) : (
          <Button
            className="w-full justify-center"
            onClick={() => void start()}
            disabled={validRows.length === 0 || (missingCode > 0 && !countryCode) || upload.checking || upload.blocked}
          >
            Import {validRows.length || ''} contact{validRows.length === 1 ? '' : 's'}
          </Button>
        )}
      </div>
    </div>
  )
}
