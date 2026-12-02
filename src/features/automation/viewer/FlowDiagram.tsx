import { useMemo } from 'react'
import { Background, BackgroundVariant, Controls, MarkerType, ReactFlow, type Edge, type Node, type ReactFlowInstance } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { ActionsNode, MessageNode, StartNode } from './DiagramNodes'
import type { DiagramEdge, DiagramNode } from './diagramModel'

// Kept outside the component so they are the same objects on every draw.
const nodeTypes = { start: StartNode, actions: ActionsNode, message: MessageNode }
const EDGE_COLOR = '#8696a0'
const edgeOptions = { type: 'default', style: { stroke: EDGE_COLOR, strokeWidth: 1.5 }, markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_COLOR, width: 16, height: 16 } }

/** A small flow is shown whole. A long one opens with its Start box at the top left, large enough to read, ready to pan along. */
const SMALL_FLOW = 6
const PHONE_ZOOM = 0.65
const TABLET_ZOOM = 0.8
const MARGIN = { x: 16, y: 72 }

function openOnStart(flow: ReactFlowInstance, nodes: DiagramNode[]) {
  if (nodes.length <= SMALL_FLOW) return void flow.fitView({ padding: 0.12, minZoom: 0.55, maxZoom: 1 })
  const start = nodes.find((n) => n.type === 'start') ?? nodes.reduce((a, n) => (n.position.x < a.position.x ? n : a), nodes[0])
  const zoom = window.innerWidth >= 768 ? TABLET_ZOOM : PHONE_ZOOM
  void flow.setViewport({ x: MARGIN.x - start.position.x * zoom, y: MARGIN.y - start.position.y * zoom, zoom })
}

/**
 * The flow as boxes and arrows, where the admin drew them. Read only: it can be panned and zoomed (pinch on a phone) and a
 * box can be tapped, and that is all.
 */
export function FlowDiagram({ nodes, edges, selectedId, onSelect }: { nodes: DiagramNode[]; edges: DiagramEdge[]; selectedId: string | null; onSelect: (id: string | null) => void }) {
  const shown = useMemo(() => nodes.map((n) => ({ ...n, selected: n.id === selectedId })) as Node[], [nodes, selectedId])
  const lines = edges as Edge[]
  return (
    <ReactFlow
      nodes={shown}
      edges={lines}
      nodeTypes={nodeTypes}
      defaultEdgeOptions={edgeOptions}
      nodesDraggable={false}
      nodesConnectable={false}
      edgesFocusable={false}
      elementsSelectable
      onNodeClick={(_, node) => onSelect(node.id)}
      onPaneClick={() => onSelect(null)}
      onInit={(flow) => openOnStart(flow as unknown as ReactFlowInstance, nodes)}
      minZoom={0.1}
      maxZoom={1.5}
      panOnDrag
      zoomOnPinch
      zoomOnScroll
      className="!bg-[var(--bg)]"
    >
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.5} color="var(--border)" />
      <Controls showInteractive={false} fitViewOptions={{ padding: 0.12 }} />
    </ReactFlow>
  )
}
