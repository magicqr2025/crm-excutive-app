import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { History } from 'lucide-react'
import { fetchBotReply } from '@/api/botsApi'
import { useLeadStatuses } from '@/api/queries'
import { fetchPipeline } from '@/api/pipelineApi'
import { fetchSequences } from '@/api/sequencesApi'
import { fetchTemplates } from '@/api/templatesApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { useStaffNames } from '@/features/emailSetup/useStaffNames'
import { ruleText } from '@/features/conditions/conditionCatalog'
import { Section, TeamHeader } from '@/features/team/teamParts'
import { errorText } from '@/features/team/teamUtils'
import { templateButtons } from '@/features/templates/templateButtons'
import { Chips } from '@/features/voiceCalls/Chips'
import { formatDate } from '@/lib/dateFormat'
import { useAuthStore } from '@/store/useAuthStore'
import { blockLabel } from '../admin/blockLabels'
import { toGraph } from './diagramModel'
import { FlowDiagram } from './FlowDiagram'
import { buildOutline, type Lookups } from './flowOutline'
import { NodeSheet, type StartInfo } from './NodeSheet'
import { OutlineView, Step } from './OutlineView'
import { settingsLines } from './settingsLines'

type View = 'diagram' | 'steps'
const VIEWS: { value: View; label: string }[] = [
  { value: 'diagram', label: 'Diagram' },
  { value: 'steps', label: 'Steps' },
]

/** Admin: how one bot automation works, as boxes and arrows or as a list of steps. Nothing here can change it. */
export function FlowViewerPage() {
  const { replyId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'steps' ? 'steps' : 'diagram'
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const reply = useQuery({ queryKey: ['bot-reply', businessId, replyId], queryFn: () => fetchBotReply(replyId), enabled: Boolean(replyId), refetchOnMount: 'always' })
  const r = reply.data
  const back = r ? `/admin/bots?tab=replies&bot=${r.botId}` : '/admin/bots'

  // Names are a nicety: if one can't be loaded the step still reads, just with a general word.
  const templates = useQuery({ queryKey: ['templates', businessId], queryFn: fetchTemplates, enabled: Boolean(r) })
  const statuses = useLeadStatuses()
  const sequences = useQuery({ queryKey: ['sequences-names', businessId, r?.botId], queryFn: () => fetchSequences(r!.botId), enabled: Boolean(r?.config?.subscribeSequence || r?.config?.unsubscribeSequence) })
  const pipeline = useQuery({ queryKey: ['pipeline-name', businessId, r?.config?.assignCampaign], queryFn: () => fetchPipeline(r!.config!.assignCampaign!), enabled: Boolean(r?.config?.assignCampaign) })
  const staffName = useStaffNames()

  const lookups = useMemo<Lookups>(() => {
    const byId = new Map((templates.data ?? []).flatMap((t) => [[t.id, t] as const, [t.templateId, t] as const]))
    return {
      template: (id) => {
        const t = byId.get(id)
        return t ? { name: t.name, body: t.body, buttons: templateButtons(t).map((b) => b.text) } : undefined
      },
      rule: (rule) => ruleText(rule),
      blockLabel,
    }
  }, [templates.data])

  const flow = r?.flow
  const keywords = r?.keywords
  const outline = useMemo(() => (flow ? buildOutline(flow, lookups) : null), [flow, lookups])
  const settings = useMemo(
    () =>
      settingsLines(r?.config, {
        sequence: (id) => sequences.data?.find((s) => s.id === id)?.name,
        staff: staffName,
        pipeline: (id) => (pipeline.data && String(pipeline.data.id) === id ? pipeline.data.name : undefined),
        leadStatus: (id) => statuses.data?.find((s) => s.id === id)?.lead_status,
      }),
    [r?.config, sequences.data, pipeline.data, statuses.data, staffName],
  )

  const matchText = r ? `${r.config?.matchType === 'string' ? 'A message that contains' : 'A message that is exactly'} one of these words` : ''
  const graph = useMemo(() => (flow && outline ? toGraph(flow, outline.details, { keywords: keywords ?? [], matchText }) : null), [flow, keywords, outline, matchText])
  const startNodeId = r?.flow?.nodes.find((n) => n.type === 'start')?.id
  const startInfo: StartInfo | undefined = r ? { keywords: r.keywords, matchText, facts: `Folder: ${r.folder} · ID ${r.uniqueId} · changed ${formatDate(r.updatedAt)}`, settings } : undefined
  const sheetDetail = selectedId && selectedId !== startNodeId ? outline?.details[selectedId] : undefined
  const sheetStart = selectedId && selectedId === startNodeId ? startInfo : undefined

  const runsLink = r ? (
    <Link to={`/admin/bots?tab=runs&bot=${r.botId}&flow=${r.id}`} className="inline-flex h-10 shrink-0 items-center gap-1.5 text-[13px] font-semibold text-[var(--accent-strong)] underline">
      <History size={14} /> Runs
    </Link>
  ) : null

  return (
    <div className="flex h-full flex-col">
      <TeamHeader title={r?.referenceName ?? 'Bot reply'} subtitle="How this automation works. Read only." backTo={back} />
      {reply.isLoading ? (
        <PageLoader />
      ) : reply.isError && !r ? (
        <div className="space-y-3 px-4 py-10 text-center">
          <p role="alert" className="text-[13px] text-[var(--error)]">
            {errorText(reply.error)}
          </p>
          <Button variant="secondary" size="sm" onClick={() => void reply.refetch()}>
            Try again
          </Button>
        </div>
      ) : r ? (
        <>
          <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-2 pt-1 md:px-6">
            <Chips
              label="View"
              value={view}
              options={VIEWS}
              onChange={(v) => {
                setSelectedId(null)
                setParams(v === 'steps' ? { view: 'steps' } : {}, { replace: true })
              }}
            />
            {runsLink}
          </div>

          {view === 'diagram' ? (
            <div className="relative min-h-0 flex-1 border-t border-[var(--border)]">
              {graph && graph.nodes.length > 0 ? (
                <FlowDiagram nodes={graph.nodes} edges={graph.edges} selectedId={selectedId} onSelect={setSelectedId} />
              ) : (
                <p className="px-4 py-10 text-center text-[13px] text-[var(--text-muted)]">This flow has nothing in it yet.</p>
              )}
              <NodeSheet detail={sheetDetail} start={sheetStart} onClose={() => setSelectedId(null)} />
              {!selectedId && graph && graph.nodes.length > 0 && <p className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[11.5px] text-[var(--text-muted)]">Drag to move around, pinch to zoom, tap a box to read it.</p>}
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4 md:px-6">
                <p className="rounded-2xl bg-[var(--surface-hover)] px-4 py-3 text-[12.5px] text-[var(--text-muted)]">This is a read-only view. To change this automation, use the admin web app.</p>

                <Section title="Starts when" hint={`${matchText}.`}>
                  {r.keywords.length === 0 ? (
                    <p className="text-[13px] text-[var(--text-muted)]">No keywords.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {r.keywords.map((k, i) => (
                        <Badge key={`${k}-${i}`} tone="accent">
                          {k}
                        </Badge>
                      ))}
                    </div>
                  )}
                  <p className="text-[12px] text-[var(--text-muted)]">{startInfo?.facts}</p>
                </Section>

                {settings.length > 0 && (
                  <Section title="Then, straight away" hint="Done to the person, and their lead, before any step below.">
                    <ul className="space-y-1.5 text-[13px] text-[var(--text-h)]">
                      {settings.map((l, i) => (
                        <li key={i} className="break-words">
                          {l}
                        </li>
                      ))}
                    </ul>
                  </Section>
                )}

                <Section title={`Steps (${outline?.total ?? 0})`} hint="In the order a customer meets them. Where a customer’s answer decides the way, each choice is shown below the step.">
                  {!outline || outline.total === 0 ? (
                    <p className="text-[13px] text-[var(--text-muted)]">This flow has no steps yet.</p>
                  ) : outline.steps.length === 0 ? (
                    <p className="text-[13px] text-[var(--text-muted)]">Nothing is connected to the start, so no step ever runs.</p>
                  ) : (
                    <OutlineView nodes={outline.steps} />
                  )}
                  {outline?.truncated && <p className="rounded-xl bg-[var(--warning-bg)] px-3 py-2 text-[12.5px] text-[var(--text-h)]">This flow is very long, so only the first part is shown. Use the admin web app to see all of it.</p>}
                </Section>

                {outline && outline.loose.length > 0 && (
                  <Section title={`Not connected (${outline.loose.length})`} hint="Nothing leads to these, so a customer never gets them.">
                    <div className="space-y-2">
                      {outline.loose.map((s) => (
                        <Step key={s.nodeId} step={s} depth={0} />
                      ))}
                    </div>
                  </Section>
                )}
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  )
}
