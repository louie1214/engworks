import type { CanvasEdge, CanvasNode } from '@shared/models'

export interface Point {
  x: number
  y: number
}

const COL = 220 // horizontal step per depth level
const ROW = 84 // vertical step per leaf row
/** Fixed world origin (root position) so coords stay positive; BoardView centers the view here. */
export const MINDMAP_ORIGIN: Point = { x: 4000, y: 4000 }

/**
 * Balanced two-sided mindmap layout. Edges are parent → child. Returns each node's CENTER position
 * in world coords: root centered at MINDMAP_ORIGIN, top-level branches split left/right by subtree
 * size, deeper nodes tiled outward with a tidy vertical (leaf-based) assignment.
 */
export function layoutMindmap(nodes: CanvasNode[], edges: CanvasEdge[]): Map<string, Point> {
  const pos = new Map<string, Point>()
  if (nodes.length === 0) return pos

  const byId = new Map(nodes.map((n) => [n.id, n]))
  const childIds = new Map<string, string[]>()
  const hasParent = new Set<string>()
  for (const e of edges) {
    if (!byId.has(e.fromNodeId) || !byId.has(e.toNodeId)) continue
    if (!childIds.has(e.fromNodeId)) childIds.set(e.fromNodeId, [])
    childIds.get(e.fromNodeId)!.push(e.toNodeId)
    hasParent.add(e.toNodeId)
  }
  const children = (id: string): string[] => childIds.get(id) ?? []
  // Child order = manual vertical rank (stored y), falling back to creation time. Dragging a node
  // vertically rewrites these y ranks so siblings reorder.
  const orderKey = (a: string, b: string): number =>
    byId.get(a)!.y - byId.get(b)!.y || byId.get(a)!.createdAt - byId.get(b)!.createdAt
  for (const arr of childIds.values()) arr.sort(orderKey)

  const root = nodes.filter((n) => !hasParent.has(n.id)).sort((a, b) => a.createdAt - b.createdAt)[0]
  if (!root) return pos

  const leafMemo = new Map<string, number>()
  const leafCount = (id: string, seen = new Set<string>()): number => {
    if (leafMemo.has(id)) return leafMemo.get(id)!
    if (seen.has(id)) return 1
    seen.add(id)
    const ch = children(id)
    const n = ch.length === 0 ? 1 : ch.reduce((s, c) => s + leafCount(c, seen), 0)
    leafMemo.set(id, n)
    return n
  }

  // Split the root's direct children left/right. A node dragged across the root pins its side via
  // the sign of its stored x (< 0 = left, > 0 = right); undragged nodes (x === 0) auto-balance by
  // subtree size. Vertical order within each side follows the stored y rank.
  const rootChildren = children(root.id)
  const left: string[] = rootChildren.filter((id) => byId.get(id)!.x < 0)
  const right: string[] = rootChildren.filter((id) => byId.get(id)!.x > 0)
  let lw = left.reduce((s, id) => s + leafCount(id), 0)
  let rw = right.reduce((s, id) => s + leafCount(id), 0)
  const auto = rootChildren.filter((id) => byId.get(id)!.x === 0)
  for (const c of auto.sort((a, b) => leafCount(b) - leafCount(a))) {
    if (rw <= lw) {
      right.push(c)
      rw += leafCount(c)
    } else {
      left.push(c)
      lw += leafCount(c)
    }
  }
  left.sort(orderKey)
  right.sort(orderKey)

  const rowOf = new Map<string, number>()
  const depthOf = new Map<string, number>()
  const assign = (id: string, depth: number, counter: { row: number }, seen: Set<string>): number => {
    if (seen.has(id)) return counter.row
    seen.add(id)
    depthOf.set(id, depth)
    const ch = children(id)
    let row: number
    if (ch.length === 0) {
      row = counter.row
      counter.row += 1
    } else {
      const rows = ch.map((c) => assign(c, depth + 1, counter, seen))
      row = (rows[0] + rows[rows.length - 1]) / 2
    }
    rowOf.set(id, row)
    return row
  }

  const layoutSide = (branches: string[], dir: 1 | -1): void => {
    const counter = { row: 0 }
    const seen = new Set<string>()
    for (const b of branches) assign(b, 1, counter, seen)
    const shift = (counter.row - 1) / 2 // center this side vertically on the root
    for (const id of seen) {
      pos.set(id, {
        x: MINDMAP_ORIGIN.x + dir * depthOf.get(id)! * COL,
        y: MINDMAP_ORIGIN.y + (rowOf.get(id)! - shift) * ROW
      })
    }
  }
  layoutSide(right, 1)
  layoutSide(left, -1)
  pos.set(root.id, { ...MINDMAP_ORIGIN })

  // Any disconnected node still gets a spot so it isn't stacked at the origin.
  let extra = 1
  for (const n of nodes) {
    if (!pos.has(n.id)) pos.set(n.id, { x: MINDMAP_ORIGIN.x, y: MINDMAP_ORIGIN.y + extra++ * ROW * 3 })
  }
  return pos
}
