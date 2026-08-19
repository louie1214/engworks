import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  Board,
  BoardType,
  CanvasAlign,
  CanvasDrawing,
  CanvasEdge,
  CanvasNode,
  CanvasPoint,
  CanvasShape,
  Project
} from '@shared/models'
import { PROJECT_COLORS } from '../../components/Modal'
import { PromptDialog } from '../../components/PromptDialog'
import { NodeTextEditor } from './NodeTextEditor'
import { NewBoardDialog } from './NewBoardDialog'
import { layoutMindmap, MINDMAP_ORIGIN } from './mindmapLayout'

const WORLD = 10000
const MIN_W = 90
const MIN_H = 44

const PEN_COLORS = ['#334155', '#dc2626', '#2563eb', '#16a34a', '#d97706', '#7c3aed']
const PEN_WIDTHS = [2, 4, 8]

const SHAPES: { id: CanvasShape; label: string }[] = [
  { id: 'rounded', label: 'Rounded' },
  { id: 'rect', label: 'Rectangle' },
  { id: 'diamond', label: 'Decision (diamond)' },
  { id: 'ellipse', label: 'Terminator (ellipse)' },
  { id: 'parallelogram', label: 'Data (parallelogram)' },
  { id: 'text', label: 'Text (no border)' }
]

/** SVG path "M x y L x y …" for a freehand stroke. */
function strokePath(points: CanvasPoint[]): string {
  if (points.length === 0) return ''
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
}

/** The node's outline as an SVG so text stays horizontal and borders render cleanly for any shape. */
function ShapeSvg({ node, selected }: { node: CanvasNode; selected: boolean }): JSX.Element | null {
  if (node.shape === 'text') return null // borderless text box
  const w = node.width
  const h = node.height
  const sw = selected ? 3 : 2
  const common = {
    fill: `${node.color}22`,
    stroke: node.color,
    strokeWidth: sw,
    vectorEffect: 'non-scaling-stroke' as const
  }
  const i = 2
  let shape: JSX.Element
  switch (node.shape) {
    case 'ellipse':
      shape = <ellipse cx={w / 2} cy={h / 2} rx={w / 2 - i} ry={h / 2 - i} {...common} />
      break
    case 'diamond':
      shape = <polygon points={`${w / 2},${i} ${w - i},${h / 2} ${w / 2},${h - i} ${i},${h / 2}`} {...common} />
      break
    case 'parallelogram': {
      const off = Math.min(28, w * 0.25)
      shape = <polygon points={`${off},${i} ${w - i},${i} ${w - off},${h - i} ${i},${h - i}`} {...common} />
      break
    }
    case 'rect':
      shape = <rect x={i} y={i} width={w - 2 * i} height={h - 2 * i} {...common} />
      break
    default:
      shape = <rect x={i} y={i} width={w - 2 * i} height={h - 2 * i} rx={8} {...common} />
  }
  return (
    <svg className="pointer-events-none absolute inset-0" width={w} height={h}>
      {shape}
    </svg>
  )
}

interface View {
  tx: number
  ty: number
  scale: number
}
type Drag =
  | { kind: 'node'; moves: { id: string; ox: number; oy: number }[]; sx: number; sy: number }
  | { kind: 'resize'; id: string; sx: number; sy: number; ow: number; oh: number }
  | { kind: 'pan'; sx: number; sy: number; otx: number; oty: number }
  | { kind: 'marquee'; sx: number; sy: number; x0: number; y0: number }
  // Mindmap node reposition: ox/oy = node center at drag start (world coords).
  | { kind: 'mmnode'; id: string; sx: number; sy: number; ox: number; oy: number }
interface Link {
  fromId: string
  x: number
  y: number
}

export function BoardView({ project }: { project: Project }): JSX.Element {
  const [boards, setBoards] = useState<Board[]>([])
  const [boardsLoaded, setBoardsLoaded] = useState(false)
  const [boardId, setBoardId] = useState<string | null>(null)
  // Board id whose nodes/edges have finished loading; gates mindmap root auto-create.
  const [loadedBoardId, setLoadedBoardId] = useState<string | null>(null)
  const [boardPrompt, setBoardPrompt] = useState<{ mode: 'rename'; id: string; name: string } | null>(null)
  const [showNewBoard, setShowNewBoard] = useState(false)
  const [nodes, setNodes] = useState<CanvasNode[]>([])
  const [edges, setEdges] = useState<CanvasEdge[]>([])
  const [drawings, setDrawings] = useState<CanvasDrawing[]>([])
  const [view, setView] = useState<View>({ tx: 40, ty: 40, scale: 1 })
  const [tool, setTool] = useState<'select' | 'draw'>('select')
  const [penColor, setPenColor] = useState(PEN_COLORS[0])
  const [penWidth, setPenWidth] = useState(PEN_WIDTHS[0])
  const [liveStroke, setLiveStroke] = useState<CanvasPoint[] | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null)
  // Live center of a mindmap node being dragged (to reorder/reside it); null when not dragging.
  const [mmDrag, setMmDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [link, setLink] = useState<Link | null>(null)
  const [menu, setMenu] = useState<
    | { x: number; y: number; kind: 'canvas'; wx: number; wy: number }
    | { x: number; y: number; kind: 'node'; id: string }
    | null
  >(null)

  const viewportRef = useRef<HTMLDivElement>(null)
  const nodesRef = useRef<CanvasNode[]>([])
  nodesRef.current = nodes
  const edgesRef = useRef<CanvasEdge[]>([])
  edgesRef.current = edges
  const drawingsRef = useRef<CanvasDrawing[]>([])
  drawingsRef.current = drawings
  const toolRef = useRef<'select' | 'draw'>('select')
  toolRef.current = tool
  const penRef = useRef({ color: penColor, width: penWidth })
  penRef.current = { color: penColor, width: penWidth }
  const editingRef = useRef<string | null>(null)
  editingRef.current = editing
  const boardIdRef = useRef<string | null>(null)
  boardIdRef.current = boardId
  const viewRef = useRef(view)
  viewRef.current = view
  const selectedIdsRef = useRef<string[]>([])
  selectedIdsRef.current = selectedIds
  const renderNodesRef = useRef<CanvasNode[]>([])
  const mindmapPosRef = useRef<Map<string, { x: number; y: number }> | null>(null)

  const isSel = (id: string): boolean => selectedIds.includes(id)
  const selectOne = (id: string | null): void => setSelectedIds(id ? [id] : [])
  const toggleSelect = (id: string): void =>
    setSelectedIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  const currentBoard = boards.find((b) => b.id === boardId) ?? null
  const isMindmap = currentBoard?.type === 'mindmap'
  const isMindmapRef = useRef(false)
  isMindmapRef.current = isMindmap
  // Root auto-create guard, reset per board.
  const rootCreating = useRef(false)

  // ---- Undo/redo (snapshot-based) ----
  type Snapshot = { nodes: CanvasNode[]; edges: CanvasEdge[]; drawings: CanvasDrawing[] }
  const pastRef = useRef<Snapshot[]>([])
  const futureRef = useRef<Snapshot[]>([])
  const [histTick, setHistTick] = useState(0)

  function current(): Snapshot {
    return { nodes: nodesRef.current, edges: edgesRef.current, drawings: drawingsRef.current }
  }

  /** Snapshot the current board state before a mutating action, so it can be undone. */
  function commit(): void {
    pastRef.current = [...pastRef.current.slice(-49), current()]
    futureRef.current = []
    setHistTick((t) => t + 1)
  }
  function applySnapshot(s: Snapshot): void {
    setNodes(s.nodes)
    setEdges(s.edges)
    setDrawings(s.drawings)
    if (boardIdRef.current) window.api.canvas.replaceBoard(boardIdRef.current, s.nodes, s.edges, s.drawings)
  }
  function undo(): void {
    if (!pastRef.current.length) return
    const prev = pastRef.current[pastRef.current.length - 1]
    pastRef.current = pastRef.current.slice(0, -1)
    futureRef.current = [...futureRef.current, current()]
    applySnapshot(prev)
    setHistTick((t) => t + 1)
  }
  function redo(): void {
    if (!futureRef.current.length) return
    const next = futureRef.current[futureRef.current.length - 1]
    futureRef.current = futureRef.current.slice(0, -1)
    pastRef.current = [...pastRef.current, current()]
    applySnapshot(next)
    setHistTick((t) => t + 1)
  }

  // Reset history when switching boards.
  useEffect(() => {
    pastRef.current = []
    futureRef.current = []
    rootCreating.current = false
    setHistTick((t) => t + 1)
  }, [boardId])

  // Mindmap boards live around a fixed world origin — center the viewport on it when one loads.
  useEffect(() => {
    if (!isMindmap || !boardId) return
    const r = viewportRef.current?.getBoundingClientRect()
    if (!r) return
    setView({ tx: r.width / 2 - MINDMAP_ORIGIN.x, ty: r.height / 2 - MINDMAP_ORIGIN.y, scale: 1 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardId, isMindmap])

  // Keyboard: mindmap branch shortcuts + Cmd/Ctrl+Z undo / redo (ignored while editing node text).
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (editingRef.current) return
      const sel = selectedIdsRef.current
      // Mindmap: Tab = child, Enter = sibling (single node only); Delete/Backspace = remove node(s) + subtree.
      if (isMindmapRef.current && sel.length === 1) {
        if (e.key === 'Tab') {
          e.preventDefault()
          void addChild(sel[0])
          return
        }
        if (e.key === 'Enter') {
          e.preventDefault()
          void addSibling(sel[0])
          return
        }
      }
      // Delete/Backspace removes the selected node(s) — subtree on mindmap, plain node(s) on standard.
      if (sel.length && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault()
        void deleteSelected()
        return
      }
      const k = e.key.toLowerCase()
      if ((e.metaKey || e.ctrlKey) && k === 'z') {
        e.preventDefault()
        e.shiftKey ? redo() : undo()
      } else if ((e.metaKey || e.ctrlKey) && k === 'y') {
        e.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const refreshBoards = useCallback(async () => {
    const bs = await window.api.canvas.ensureBoards(project.id)
    setBoards(bs)
    setBoardId((prev) => {
      const has = (id: string | null): string | null => (id && bs.some((b) => b.id === id) ? id : null)
      const saved = localStorage.getItem(`engworks:lastBoard:${project.id}`)
      return has(prev) ?? has(saved) ?? (bs[0]?.id ?? null)
    })
    setBoardsLoaded(true)
  }, [project.id])

  useEffect(() => {
    refreshBoards()
  }, [refreshBoards])

  // Remember the last board the user viewed in this project, restored on return.
  useEffect(() => {
    if (boardId) localStorage.setItem(`engworks:lastBoard:${project.id}`, boardId)
  }, [boardId, project.id])

  // A brand-new project has no boards — prompt the user to pick their first board's type.
  useEffect(() => {
    if (boardsLoaded && boards.length === 0) setShowNewBoard(true)
  }, [boardsLoaded, boards.length])

  const load = useCallback(async () => {
    setLoadedBoardId(null) // mark "not yet loaded" so the mindmap root isn't auto-created mid-fetch
    if (!boardId) {
      setNodes([])
      setEdges([])
      setDrawings([])
      return
    }
    const [n, e, d] = await Promise.all([
      window.api.canvas.nodes(boardId),
      window.api.canvas.edges(boardId),
      window.api.canvas.drawings(boardId)
    ])
    setNodes(n)
    setEdges(e)
    setDrawings(d)
    setLoadedBoardId(boardId)
  }, [boardId])

  useEffect(() => {
    load()
  }, [load])

  async function newBoard(name: string, type: BoardType): Promise<void> {
    const b = await window.api.canvas.createBoard(project.id, name, type)
    setBoards((p) => [...p, b])
    setBoardId(b.id)
  }
  async function renameBoardTo(id: string, name: string): Promise<void> {
    await window.api.canvas.renameBoard(id, name)
    setBoards((p) => p.map((b) => (b.id === id ? { ...b, name } : b)))
  }
  async function deleteCurrentBoard(): Promise<void> {
    if (!boardId) return
    const b = boards.find((x) => x.id === boardId)
    if (!window.confirm(`Delete board "${b?.name}" and everything on it?`)) return
    await window.api.canvas.deleteBoard(boardId)
    setBoardId(null)
    await refreshBoards()
  }

  function screenToWorld(cx: number, cy: number): { x: number; y: number } {
    const r = viewportRef.current?.getBoundingClientRect()
    const v = viewRef.current
    return { x: (cx - (r?.left ?? 0) - v.tx) / v.scale, y: (cy - (r?.top ?? 0) - v.ty) / v.scale }
  }

  const cx = (n: CanvasNode): number => n.x + n.width / 2
  const cy = (n: CanvasNode): number => n.y + n.height / 2

  /** Point on node's border along the line toward (tx,ty) — gives side-anchored edges. */
  function anchor(n: CanvasNode, tx: number, ty: number): { x: number; y: number } {
    const mx = cx(n)
    const my = cy(n)
    const dx = tx - mx
    const dy = ty - my
    if (dx === 0 && dy === 0) return { x: mx, y: my }
    const t = Math.min(
      dx !== 0 ? n.width / 2 / Math.abs(dx) : Infinity,
      dy !== 0 ? n.height / 2 / Math.abs(dy) : Infinity
    )
    return { x: mx + dx * t, y: my + dy * t }
  }

  async function createNodeAt(
    x: number,
    y: number,
    extra?: Partial<Omit<Parameters<typeof window.api.canvas.createNode>[0], 'projectId' | 'boardId' | 'x' | 'y'>>
  ): Promise<void> {
    if (!boardId) return
    commit()
    const node = await window.api.canvas.createNode({ projectId: project.id, boardId, x, y, ...extra })
    setNodes((p) => [...p, node])
    selectOne(node.id)
    setEditing(node.id)
  }

  /** World point at the current viewport center. */
  function viewportCenter(): { x: number; y: number } {
    const vp = viewportRef.current?.getBoundingClientRect()
    return screenToWorld((vp?.left ?? 0) + (vp?.width ?? 400) / 2, (vp?.top ?? 0) + (vp?.height ?? 300) / 2)
  }

  async function addNode(): Promise<void> {
    const c = viewportCenter()
    await createNodeAt(c.x - 90, c.y - 32)
  }

  async function addTextBox(): Promise<void> {
    const c = viewportCenter()
    await createNodeAt(c.x - 80, c.y - 16, { shape: 'text', align: 'left', width: 160, height: 36 })
  }

  async function removeDrawing(id: string): Promise<void> {
    commit()
    setDrawings((p) => p.filter((d) => d.id !== id))
    await window.api.canvas.deleteDrawing(id)
  }

  // ---- Mindmap: hierarchical add/remove (edge = parent → child) ----
  function parentOfId(id: string): string | null {
    return edgesRef.current.find((e) => e.toNodeId === id)?.fromNodeId ?? null
  }
  /** The mindmap root = the node with no incoming edge (earliest created if several). */
  function mindmapRootId(): string | null {
    const withParent = new Set(edgesRef.current.map((e) => e.toNodeId))
    return (
      nodesRef.current
        .filter((n) => !withParent.has(n.id))
        .sort((a, b) => a.createdAt - b.createdAt)[0]?.id ?? null
    )
  }
  async function addChild(parentId: string): Promise<void> {
    const bId = boardIdRef.current
    if (!bId) return
    commit()
    // Append below existing siblings (stored y = vertical rank).
    const sibCount = nodesRef.current.filter((n) => parentOfId(n.id) === parentId).length
    const node = await window.api.canvas.createNode({
      projectId: project.id,
      boardId: bId,
      x: 0,
      y: sibCount,
      shape: 'rounded',
      width: 150,
      height: 46
    })
    const edge = await window.api.canvas.createEdge(project.id, bId, parentId, node.id)
    setNodes((p) => [...p, node])
    setEdges((p) => [...p, edge])
    selectOne(node.id)
    setEditing(node.id)
  }
  async function addSibling(nodeId: string): Promise<void> {
    // Root has no parent → add a child instead.
    await addChild(parentOfId(nodeId) ?? nodeId)
  }
  /** Collect a node plus all of its descendants (mindmap edge = parent → child). */
  function withDescendants(rootIds: string[]): Set<string> {
    const ids = new Set<string>(rootIds)
    let changed = true
    while (changed) {
      changed = false
      for (const e of edgesRef.current) {
        if (ids.has(e.fromNodeId) && !ids.has(e.toNodeId)) {
          ids.add(e.toNodeId)
          changed = true
        }
      }
    }
    return ids
  }
  async function deleteSubtree(nodeId: string): Promise<void> {
    await deleteNodeSet(withDescendants([nodeId]))
  }
  async function deleteNodeSet(ids: Set<string>): Promise<void> {
    if (!ids.size) return
    commit()
    setNodes((p) => p.filter((n) => !ids.has(n.id)))
    setEdges((p) => p.filter((e) => !ids.has(e.fromNodeId) && !ids.has(e.toNodeId)))
    setSelectedIds([])
    for (const id of ids) await window.api.canvas.deleteNode(id)
  }
  /** Delete the current selection: subtrees on a mindmap, plain node(s) on a standard board. */
  async function deleteSelected(): Promise<void> {
    const sel = selectedIdsRef.current
    if (!sel.length) return
    await deleteNodeSet(isMindmapRef.current ? withDescendants(sel) : new Set(sel))
  }

  // Mindmap boards always start with a central node — but only once the board's content has finished
  // loading (loadedBoardId === boardId), so we never clobber persisted nodes during the fetch.
  useEffect(() => {
    if (!isMindmap || !boardId || loadedBoardId !== boardId) return
    if (nodes.length === 0 && !rootCreating.current) {
      rootCreating.current = true
      void (async () => {
        const node = await window.api.canvas.createNode({
          projectId: project.id,
          boardId,
          x: 0,
          y: 0,
          shape: 'rounded',
          width: 170,
          height: 48
        })
        setNodes([node])
        selectOne(node.id)
        setEditing(node.id)
        rootCreating.current = false
      })()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMindmap, boardId, loadedBoardId, nodes.length])

  async function patchNode(id: string, patch: Partial<CanvasNode>): Promise<void> {
    commit()
    setNodes((p) => p.map((n) => (n.id === id ? { ...n, ...patch } : n)))
    await window.api.canvas.updateNode(id, patch)
  }
  /** Apply the same patch to several nodes in one undo step (multi-select formatting). */
  async function patchNodes(ids: string[], patch: Partial<CanvasNode>): Promise<void> {
    if (!ids.length) return
    commit()
    const set = new Set(ids)
    setNodes((p) => p.map((n) => (set.has(n.id) ? { ...n, ...patch } : n)))
    for (const id of ids) await window.api.canvas.updateNode(id, patch)
  }
  async function removeNode(id: string): Promise<void> {
    await deleteNodeSet(new Set([id]))
  }
  /**
   * Commit a mindmap node reposition. Rewrites layout hints: for a root child, its side (sign of
   * stored x) flips based on which side of the root it was dropped; for any node, its vertical rank
   * (stored y) is renumbered among its siblings by the drop height. The layout then re-derives.
   */
  async function commitMindmapDrag(id: string, cx: number, cy: number): Promise<void> {
    const pos = mindmapPosRef.current
    if (!pos) return
    const node = nodesRef.current.find((n) => n.id === id)
    if (!node || id === mindmapRootId()) return // the root itself isn't repositionable
    const parent = parentOfId(id)
    const isRootChild = parent === mindmapRootId()

    // A node's current visual side, read from its laid-out x relative to the root origin.
    const sideOf = (nid: string): -1 | 1 => ((pos.get(nid)?.x ?? MINDMAP_ORIGIN.x) < MINDMAP_ORIGIN.x ? -1 : 1)
    const newSide: -1 | 1 = cx < MINDMAP_ORIGIN.x ? -1 : 1

    // Siblings under the same parent (and, for a root child, on the destination side).
    let group = nodesRef.current.filter((n) => n.id !== id && parentOfId(n.id) === parent)
    if (isRootChild) group = group.filter((n) => sideOf(n.id) === newSide)
    group.sort((a, b) => (pos.get(a.id)?.y ?? 0) - (pos.get(b.id)?.y ?? 0))

    // Insert the dragged node at the vertical slot matching where it was dropped.
    let idx = group.findIndex((n) => cy < (pos.get(n.id)?.y ?? 0))
    if (idx === -1) idx = group.length
    const ordered = [...group.slice(0, idx), node, ...group.slice(idx)]

    commit()
    const patches = new Map(
      ordered.map((n, i) => [n.id, { y: i, x: isRootChild ? newSide : n.x }])
    )
    setNodes((p) => p.map((n) => (patches.has(n.id) ? { ...n, ...patches.get(n.id)! } : n)))
    for (const [pid, pt] of patches) await window.api.canvas.updateNode(pid, pt)
  }
  async function removeEdge(id: string): Promise<void> {
    commit()
    setEdges((p) => p.filter((e) => e.id !== id))
    await window.api.canvas.deleteEdge(id)
  }

  // ---- Drag / resize / pan (single window listener set, driven by `drag`) ----
  useEffect(() => {
    if (!drag) return
    let committed = false
    let mmLast: { x: number; y: number } | null = null // final center of a mindmap node drag
    const onMove = (e: PointerEvent): void => {
      const s = viewRef.current.scale
      if ((drag.kind === 'node' || drag.kind === 'resize') && !committed) {
        committed = true
        commit() // snapshot once, on the first real move
      }
      if (drag.kind === 'mmnode') {
        // Ignore sub-threshold jitter so a plain click still selects/edits without reordering.
        if (!mmLast && Math.abs(e.clientX - drag.sx) < 4 && Math.abs(e.clientY - drag.sy) < 4) return
        const x = drag.ox + (e.clientX - drag.sx) / s
        const y = drag.oy + (e.clientY - drag.sy) / s
        mmLast = { x, y }
        setMmDrag({ id: drag.id, x, y })
        return
      }
      if (drag.kind === 'node') {
        const dx = (e.clientX - drag.sx) / s
        const dy = (e.clientY - drag.sy) / s
        const moves = new Map(drag.moves.map((m) => [m.id, m]))
        setNodes((p) =>
          p.map((n) => {
            const m = moves.get(n.id)
            return m ? { ...n, x: m.ox + dx, y: m.oy + dy } : n
          })
        )
      } else if (drag.kind === 'resize') {
        const nw = Math.max(MIN_W, drag.ow + (e.clientX - drag.sx) / s)
        const nh = Math.max(MIN_H, drag.oh + (e.clientY - drag.sy) / s)
        setNodes((p) => p.map((n) => (n.id === drag.id ? { ...n, width: nw, height: nh } : n)))
      } else if (drag.kind === 'marquee') {
        const w = screenToWorld(e.clientX, e.clientY)
        const rect = {
          x1: Math.min(drag.x0, w.x),
          y1: Math.min(drag.y0, w.y),
          x2: Math.max(drag.x0, w.x),
          y2: Math.max(drag.y0, w.y)
        }
        setMarquee(rect)
        const hits = renderNodesRef.current
          .filter((n) => n.x <= rect.x2 && n.x + n.width >= rect.x1 && n.y <= rect.y2 && n.y + n.height >= rect.y1)
          .map((n) => n.id)
        setSelectedIds(hits)
      } else {
        setView((v) => ({ ...v, tx: drag.otx + (e.clientX - drag.sx), ty: drag.oty + (e.clientY - drag.sy) }))
      }
    }
    const onUp = (): void => {
      if (drag.kind === 'node') {
        for (const m of drag.moves) {
          const n = nodesRef.current.find((x) => x.id === m.id)
          if (n) window.api.canvas.updateNode(n.id, { x: n.x, y: n.y })
        }
      } else if (drag.kind === 'resize') {
        const n = nodesRef.current.find((x) => x.id === drag.id)
        if (n) window.api.canvas.updateNode(n.id, { width: n.width, height: n.height })
      } else if (drag.kind === 'marquee') {
        setMarquee(null)
      } else if (drag.kind === 'mmnode') {
        if (mmLast) void commitMindmapDrag(drag.id, mmLast.x, mmLast.y)
        setMmDrag(null)
      }
      setDrag(null)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [drag])

  function onWheel(e: React.WheelEvent): void {
    if (!e.ctrlKey && !e.metaKey && !e.altKey) return // require a modifier so plain scroll can pan later
    e.preventDefault()
    const v = viewRef.current
    const r = viewportRef.current!.getBoundingClientRect()
    const sx = e.clientX - r.left
    const sy = e.clientY - r.top
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1
    const scale = Math.min(2.5, Math.max(0.25, v.scale * factor))
    // keep the point under the cursor fixed
    const tx = sx - ((sx - v.tx) / v.scale) * scale
    const ty = sy - ((sy - v.ty) / v.scale) * scale
    setView({ tx, ty, scale })
  }

  /** Begin a freehand stroke; collects world points until pointer-up, then persists it. */
  function startStroke(e: React.PointerEvent): void {
    const pts: CanvasPoint[] = [screenToWorld(e.clientX, e.clientY)]
    setLiveStroke(pts)
    const onMove = (ev: PointerEvent): void => {
      pts.push(screenToWorld(ev.clientX, ev.clientY))
      setLiveStroke([...pts])
    }
    const onUp = async (): Promise<void> => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      setLiveStroke(null)
      if (pts.length > 1 && boardIdRef.current) {
        commit()
        const d = await window.api.canvas.createDrawing({
          projectId: project.id,
          boardId: boardIdRef.current,
          points: pts,
          color: penRef.current.color,
          width: penRef.current.width
        })
        setDrawings((p) => [...p, d])
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  function onBackgroundPointerDown(e: React.PointerEvent): void {
    if (e.target !== e.currentTarget) return // only when pressing empty space
    if (toolRef.current === 'draw') {
      startStroke(e)
      return
    }
    // Shift + drag on empty canvas = rubber-band (marquee) multi-select; plain drag pans.
    if (e.shiftKey) {
      const w = screenToWorld(e.clientX, e.clientY)
      setSelectedIds([])
      setMarquee({ x1: w.x, y1: w.y, x2: w.x, y2: w.y })
      setDrag({ kind: 'marquee', sx: e.clientX, sy: e.clientY, x0: w.x, y0: w.y })
      return
    }
    setSelectedIds([])
    const v = viewRef.current
    setDrag({ kind: 'pan', sx: e.clientX, sy: e.clientY, otx: v.tx, oty: v.ty })
  }

  function startLink(e: React.PointerEvent, node: CanvasNode): void {
    e.stopPropagation()
    setLink({ fromId: node.id, x: cx(node), y: cy(node) })
  }
  function onWorldPointerMove(e: React.PointerEvent): void {
    if (!link) return
    const p = screenToWorld(e.clientX, e.clientY)
    setLink({ ...link, x: p.x, y: p.y })
  }
  async function completeLink(targetId: string): Promise<void> {
    if (link && link.fromId !== targetId && boardId) {
      commit()
      const edge = await window.api.canvas.createEdge(project.id, boardId, link.fromId, targetId)
      setEdges((p) => [...p, edge])
    }
    setLink(null)
  }

  // Mindmap: derive positions from the hierarchy (nodes' stored x/y are ignored for display).
  const mindmapPos = useMemo(
    () => (isMindmap ? layoutMindmap(nodes, edges) : null),
    [isMindmap, nodes, edges]
  )
  mindmapPosRef.current = mindmapPos
  const renderNodes: CanvasNode[] = mindmapPos
    ? nodes.map((n) => {
        // While dragging a mindmap node, follow the cursor; otherwise use the derived layout.
        if (mmDrag && mmDrag.id === n.id) return { ...n, x: mmDrag.x - n.width / 2, y: mmDrag.y - n.height / 2 }
        const p = mindmapPos.get(n.id)
        return p ? { ...n, x: p.x - n.width / 2, y: p.y - n.height / 2 } : n
      })
    : nodes
  const nodeById = new Map(renderNodes.map((n) => [n.id, n]))
  renderNodesRef.current = renderNodes

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-neutral-200 px-6 py-2 dark:border-neutral-800">
        <div className="flex items-center gap-1">
          <select
            value={boardId ?? ''}
            onChange={(e) => setBoardId(e.target.value)}
            className="rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600"
          >
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <button onClick={() => setShowNewBoard(true)} title="New board" className="rounded border border-neutral-300 px-2 py-1 text-sm hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800">
            ＋
          </button>
          {boardId && (
            <button
              onClick={() => {
                const b = boards.find((x) => x.id === boardId)
                if (b) setBoardPrompt({ mode: 'rename', id: b.id, name: b.name })
              }}
              title="Rename board"
              className="rounded border border-neutral-300 px-2 py-1 text-sm hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
            >
              ✎
            </button>
          )}
          {boards.length > 1 && (
            <button onClick={deleteCurrentBoard} title="Delete board" className="rounded border border-neutral-300 px-2 py-1 text-sm text-red-600 hover:bg-red-50 dark:border-neutral-600 dark:hover:bg-red-950">
              ✕
            </button>
          )}
        </div>
        <div className="h-5 w-px bg-neutral-200 dark:bg-neutral-700" />
        {isMindmap ? (
          <span className="text-xs text-neutral-500">
            <b>Tab</b> = child · <b>Enter</b> = sibling · <b>＋</b> to branch · drag a node to re-side / reorder
          </span>
        ) : (
          <>
            <button onClick={addNode} className="rounded bg-indigo-600 px-3 py-1 text-sm font-medium text-white hover:bg-indigo-500">
              + Node
            </button>
            <button
              onClick={addTextBox}
              className="rounded border border-neutral-300 px-3 py-1 text-sm hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
            >
              + Text
            </button>
            <button
              onClick={() => setTool((t) => (t === 'draw' ? 'select' : 'draw'))}
              title="Freehand draw"
              className={`rounded px-3 py-1 text-sm ${
                tool === 'draw'
                  ? 'bg-indigo-600 font-medium text-white'
                  : 'border border-neutral-300 hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800'
              }`}
            >
              ✏️ Draw
            </button>
          </>
        )}
        {!isMindmap && tool === 'draw' && (
          <div className="flex items-center gap-1">
            {PEN_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => setPenColor(c)}
                className={`h-5 w-5 rounded-full ${penColor === c ? 'ring-2 ring-neutral-400 ring-offset-1 dark:ring-offset-neutral-900' : ''}`}
                style={{ backgroundColor: c }}
              />
            ))}
            <span className="mx-1 h-4 w-px bg-neutral-200 dark:bg-neutral-700" />
            {PEN_WIDTHS.map((w) => (
              <button
                key={w}
                onClick={() => setPenWidth(w)}
                title={`${w}px`}
                className={`flex h-6 w-6 items-center justify-center rounded ${
                  penWidth === w ? 'bg-neutral-200 dark:bg-neutral-700' : ''
                }`}
              >
                <span
                  className="rounded-full bg-neutral-600 dark:bg-neutral-300"
                  style={{ width: w + 2, height: w + 2 }}
                />
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-1 text-sm">
          <button onClick={() => setView((v) => ({ ...v, scale: Math.max(0.25, v.scale / 1.1) }))} className="rounded border border-neutral-300 px-2 hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800">
            −
          </button>
          <span className="w-12 text-center text-xs text-neutral-500">{Math.round(view.scale * 100)}%</span>
          <button onClick={() => setView((v) => ({ ...v, scale: Math.min(2.5, v.scale * 1.1) }))} className="rounded border border-neutral-300 px-2 hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800">
            +
          </button>
          <button onClick={() => setView({ tx: 40, ty: 40, scale: 1 })} className="ml-1 rounded border border-neutral-300 px-2 text-xs hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800">
            Reset
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={undo}
            disabled={pastRef.current.length === 0}
            title="Undo (⌘/Ctrl+Z)"
            className="rounded border border-neutral-300 px-2 py-1 text-sm hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-800"
          >
            ↶
          </button>
          <button
            onClick={redo}
            disabled={futureRef.current.length === 0}
            title="Redo (⌘/Ctrl+Shift+Z)"
            className="rounded border border-neutral-300 px-2 py-1 text-sm hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-800"
          >
            ↷
          </button>
        </div>
        <span data-hist={histTick} className="text-xs text-neutral-400">
          {tool === 'draw'
            ? 'Draw mode: drag to draw · switch to Select to move/erase · click a stroke to delete'
            : 'Drag to pan · ⌘/Ctrl-scroll to zoom · Shift-click or Shift-drag to multi-select · drag ◦ to connect'}
        </span>
      </div>

      <div ref={viewportRef} className="relative flex-1 overflow-hidden bg-neutral-50 dark:bg-neutral-950/40" onWheel={onWheel}>
        {boardsLoaded && boards.length === 0 && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm text-neutral-500">No boards yet.</p>
            <button
              onClick={() => setShowNewBoard(true)}
              className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              Create your first board
            </button>
          </div>
        )}
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{ width: WORLD, height: WORLD, transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})` }}
          onPointerDown={onBackgroundPointerDown}
          onPointerMove={onWorldPointerMove}
          onPointerUp={() => setLink(null)}
          onContextMenu={(e) => {
            if (e.target !== e.currentTarget) return
            e.preventDefault()
            const w = screenToWorld(e.clientX, e.clientY)
            setMenu({ x: e.clientX, y: e.clientY, kind: 'canvas', wx: w.x, wy: w.y })
          }}
        >
          <svg className="pointer-events-none absolute inset-0" width={WORLD} height={WORLD}>
            {drawings.map((d) => (
              <g
                key={d.id}
                className={tool === 'select' ? 'pointer-events-auto cursor-pointer' : ''}
                onClick={() => tool === 'select' && removeDrawing(d.id)}
              >
                {tool === 'select' && (
                  <path d={strokePath(d.points)} stroke="transparent" strokeWidth={d.width + 10} fill="none" />
                )}
                <path
                  d={strokePath(d.points)}
                  stroke={d.color}
                  strokeWidth={d.width}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            ))}
            {liveStroke && (
              <path
                d={strokePath(liveStroke)}
                stroke={penColor}
                strokeWidth={penWidth}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {edges.map((e) => {
              const from = nodeById.get(e.fromNodeId)
              const to = nodeById.get(e.toNodeId)
              if (!from || !to) return null
              const a = anchor(from, cx(to), cy(to))
              const b = anchor(to, cx(from), cy(from))
              if (isMindmap) {
                // Parent → child bezier: horizontal control points for a smooth branch.
                const mx = (a.x + b.x) / 2
                const d = `M ${a.x} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`
                return (
                  <path key={e.id} d={d} stroke="#94a3b8" strokeWidth={2} fill="none" strokeLinecap="round" />
                )
              }
              return (
                <g
                  key={e.id}
                  className={tool === 'select' ? 'pointer-events-auto cursor-pointer' : ''}
                  onClick={() => tool === 'select' && removeEdge(e.id)}
                >
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={12} />
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#94a3b8" strokeWidth={2} />
                </g>
              )
            })}
            {link &&
              (() => {
                const from = nodeById.get(link.fromId)
                if (!from) return null
                const a = anchor(from, link.x, link.y)
                return <line x1={a.x} y1={a.y} x2={link.x} y2={link.y} stroke="#6366f1" strokeWidth={2} strokeDasharray="4 4" />
              })()}
          </svg>

          {renderNodes.map((node) => {
            const isSelected = isSel(node.id)
            // Treat empty rich content (e.g. "<p></p>") as no content so the placeholder still shows.
            const hasContent = !!node.content && !!node.text.trim()
            const textStyle: React.CSSProperties = {
              fontSize: node.fontSize,
              // Node-level bold/italic only apply to legacy plain-text nodes; rich nodes use inline marks.
              fontWeight: !hasContent && node.bold ? 700 : undefined,
              fontStyle: !hasContent && node.italic ? 'italic' : undefined,
              textAlign: node.align,
              color: node.shape === 'text' ? node.color : undefined
            }
            const justify =
              node.align === 'left' ? 'justify-start' : node.align === 'right' ? 'justify-end' : 'justify-center'
            const draggable = editing !== node.id && tool !== 'draw'
            return (
              <div
                key={node.id}
                className={`absolute select-none ${draggable ? 'cursor-move' : ''}`}
                style={{
                  left: node.x,
                  top: node.y,
                  width: node.width,
                  height: node.height,
                  pointerEvents: tool === 'draw' ? 'none' : undefined
                }}
                onPointerDown={(e) => {
                  if (editing === node.id) return
                  e.stopPropagation()
                  // Shift/Cmd/Ctrl-click toggles this node in the multi-selection (no drag).
                  if (e.shiftKey || e.metaKey || e.ctrlKey) {
                    toggleSelect(node.id)
                    return
                  }
                  // Keep the group selected when pressing a member (so a drag moves them together);
                  // otherwise select just this node.
                  const group = isSel(node.id) && selectedIds.length > 1 ? selectedIds : [node.id]
                  if (group.length === 1) selectOne(node.id)
                  if (isMindmap) {
                    // Drag to re-side / reorder (the root stays put); layout re-derives on drop.
                    if (node.id !== mindmapRootId()) {
                      setDrag({
                        kind: 'mmnode',
                        id: node.id,
                        sx: e.clientX,
                        sy: e.clientY,
                        ox: node.x + node.width / 2,
                        oy: node.y + node.height / 2
                      })
                    }
                  } else {
                    const set = new Set(group)
                    const moves = nodesRef.current
                      .filter((n) => set.has(n.id))
                      .map((n) => ({ id: n.id, ox: n.x, oy: n.y }))
                    setDrag({ kind: 'node', moves, sx: e.clientX, sy: e.clientY })
                  }
                }}
                onPointerUp={() => link && completeLink(node.id)}
                onDoubleClick={(e) => {
                  e.stopPropagation()
                  setEditing(node.id)
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  if (isMindmap) return // no shape context menu in mindmap
                  selectOne(node.id)
                  setMenu({ x: e.clientX, y: e.clientY, kind: 'node', id: node.id })
                }}
              >
                <ShapeSvg node={node} selected={isSelected} />
                {isSelected && !editing && selectedIds.length === 1 && (
                  <div
                    className="absolute -top-9 left-0 z-10 flex items-center gap-0.5 rounded bg-white px-1 py-0.5 text-neutral-600 shadow dark:bg-neutral-800 dark:text-neutral-300"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <FmtBtn
                      onClick={() =>
                        patchNode(node.id, {
                          align: node.align === 'left' ? 'center' : node.align === 'center' ? 'right' : 'left'
                        })
                      }
                      title={`Align: ${node.align}`}
                    >
                      {node.align === 'left' ? '⬅' : node.align === 'right' ? '➡' : '↔'}
                    </FmtBtn>
                    <span className="mx-0.5 h-4 w-px bg-neutral-200 dark:bg-neutral-600" />
                    {PROJECT_COLORS.slice(0, 6).map((c) => (
                      <button
                        key={c}
                        onClick={() => patchNode(node.id, { color: c })}
                        className="h-4 w-4 rounded-full"
                        style={{ backgroundColor: c }}
                        title={node.shape === 'text' ? 'Text color' : 'Outline color'}
                      />
                    ))}
                    {isMindmap && (
                      <button
                        onClick={() => addChild(node.id)}
                        className="ml-1 rounded bg-indigo-100 px-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-200 dark:bg-indigo-900/50 dark:text-indigo-200"
                        title="Add child branch (Tab)"
                      >
                        ＋
                      </button>
                    )}
                    <button
                      onClick={() => (isMindmap ? deleteSubtree(node.id) : removeNode(node.id))}
                      className="ml-1 text-xs text-neutral-400 hover:text-red-500"
                      title={isMindmap ? 'Delete node + branch' : 'Delete'}
                    >
                      ✕
                    </button>
                    <span className="ml-1 hidden text-[10px] text-neutral-400 sm:inline">
                      {isMindmap ? 'Tab: child · Enter: sibling' : 'Double-click to format text'}
                    </span>
                  </div>
                )}

                {editing === node.id ? (
                  <NodeTextEditor
                    node={node}
                    baseStyle={textStyle}
                    align={node.align}
                    enterSaves={isMindmap}
                    onAlign={(a) => patchNode(node.id, { align: a })}
                    onDone={(content, text) => {
                      setEditing(null)
                      if (content !== node.content || text !== node.text)
                        patchNode(node.id, { content, text })
                    }}
                  />
                ) : (
                  <div
                    style={textStyle}
                    className={`flex h-full w-full items-center ${justify} whitespace-pre-wrap p-2`}
                  >
                    {hasContent ? (
                      <div className="rich-content w-full" dangerouslySetInnerHTML={{ __html: node.content }} />
                    ) : (
                      node.text ||
                      (node.shape === 'text' ? (
                        <span className="text-neutral-400">Text</span>
                      ) : (
                        <span className="text-neutral-400">Double-click to edit</span>
                      ))
                    )}
                  </div>
                )}

                {/* Connect handle (standard boards only; mindmap edges follow the hierarchy) */}
                {!isMindmap && (
                  <button
                    title="Drag to connect"
                    onPointerDown={(e) => startLink(e, node)}
                    className="absolute -right-2 top-1/2 flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full border border-neutral-300 bg-white text-[10px] text-neutral-500 hover:bg-indigo-100 dark:border-neutral-600 dark:bg-neutral-700"
                  >
                    ◦
                  </button>
                )}

                {/* Resize handle (standard boards only; mindmap nodes are auto-sized) */}
                {isSelected && !isMindmap && selectedIds.length === 1 && (
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation()
                      setDrag({ kind: 'resize', id: node.id, sx: e.clientX, sy: e.clientY, ow: node.width, oh: node.height })
                    }}
                    className="absolute -bottom-1 -right-1 h-3 w-3 cursor-nwse-resize rounded-sm border border-neutral-400 bg-white dark:bg-neutral-600"
                  />
                )}
              </div>
            )
          })}

          {/* Rubber-band selection rectangle (world coords, so it scales with zoom). */}
          {marquee && (
            <div
              className="pointer-events-none absolute border border-indigo-400 bg-indigo-400/10"
              style={{
                left: marquee.x1,
                top: marquee.y1,
                width: marquee.x2 - marquee.x1,
                height: marquee.y2 - marquee.y1
              }}
            />
          )}
        </div>

        {/* Multi-select formatting bar (applies to every selected node at once). */}
        {selectedIds.length > 1 && (
          <div
            className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-1 rounded-lg bg-white px-2 py-1 shadow-lg dark:bg-neutral-800"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span className="px-1 text-xs text-neutral-500">{selectedIds.length} selected</span>
            <span className="mx-0.5 h-4 w-px bg-neutral-200 dark:bg-neutral-600" />
            <FmtBtn onClick={() => patchNodes(selectedIds, { align: 'left' })} title="Align left">
              ⬅
            </FmtBtn>
            <FmtBtn onClick={() => patchNodes(selectedIds, { align: 'center' })} title="Align center">
              ↔
            </FmtBtn>
            <FmtBtn onClick={() => patchNodes(selectedIds, { align: 'right' })} title="Align right">
              ➡
            </FmtBtn>
            <span className="mx-0.5 h-4 w-px bg-neutral-200 dark:bg-neutral-600" />
            {PROJECT_COLORS.slice(0, 6).map((c) => (
              <button
                key={c}
                onClick={() => patchNodes(selectedIds, { color: c })}
                className="h-4 w-4 rounded-full"
                style={{ backgroundColor: c }}
                title="Set color"
              />
            ))}
            <span className="mx-0.5 h-4 w-px bg-neutral-200 dark:bg-neutral-600" />
            <button
              onClick={() => deleteSelected()}
              className="px-1 text-xs text-neutral-400 hover:text-red-500"
              title={isMindmap ? 'Delete selected + branches' : 'Delete selected'}
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {menu && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault()
              setMenu(null)
            }}
          />
          <div
            className="fixed z-50 w-56 rounded-md border border-neutral-200 bg-white py-1 text-sm shadow-lg dark:border-neutral-700 dark:bg-neutral-800"
            style={{ left: menu.x, top: menu.y }}
          >
            <div className="px-3 py-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">
              {menu.kind === 'canvas' ? 'Add node' : 'Shape'}
            </div>
            {SHAPES.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  if (menu.kind === 'canvas')
                    createNodeAt(
                      menu.wx - 90,
                      menu.wy - 32,
                      s.id === 'text' ? { shape: 'text', align: 'left', width: 160, height: 36 } : { shape: s.id }
                    )
                  else patchNode(menu.id, { shape: s.id })
                  setMenu(null)
                }}
                className="block w-full px-3 py-1 text-left hover:bg-neutral-100 dark:hover:bg-neutral-700"
              >
                {s.label}
              </button>
            ))}
            {menu.kind === 'node' && (
              <>
                <div className="my-1 border-t border-neutral-200 dark:border-neutral-700" />
                <button
                  onClick={() => {
                    removeNode(menu.id)
                    setMenu(null)
                  }}
                  className="block w-full px-3 py-1 text-left text-red-600 hover:bg-neutral-100 dark:hover:bg-neutral-700"
                >
                  Delete
                </button>
              </>
            )}
          </div>
        </>
      )}

      {boardPrompt && (
        <PromptDialog
          title="Rename board"
          placeholder="Board name"
          initialValue={boardPrompt.name}
          submitLabel="Save"
          onSubmit={(name) => renameBoardTo(boardPrompt.id, name)}
          onClose={() => setBoardPrompt(null)}
        />
      )}

      {showNewBoard && (
        <NewBoardDialog onCreate={(name, type) => newBoard(name, type)} onClose={() => setShowNewBoard(false)} />
      )}
    </div>
  )
}

/** Compact button for the per-node formatting toolbar. */
function FmtBtn({
  active,
  onClick,
  title,
  children
}: {
  active?: boolean
  onClick: () => void
  title: string
  children: React.ReactNode
}): JSX.Element {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`flex h-5 min-w-5 items-center justify-center rounded px-1 text-xs ${
        active
          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-200'
          : 'hover:bg-neutral-100 dark:hover:bg-neutral-700'
      }`}
    >
      {children}
    </button>
  )
}
