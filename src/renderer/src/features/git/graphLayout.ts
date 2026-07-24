import type { GitGraphCommit } from '@shared/models'

/** Lane colors, cycled by column index. */
export const LANE_COLORS = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#0ea5e9',
  '#a855f7',
  '#ec4899',
  '#14b8a6'
]

export function laneColor(col: number): string {
  return LANE_COLORS[col % LANE_COLORS.length]
}

/** A line segment within one row's cell, in (column, yFraction) units — y: 0 top, 0.5 node, 1 bottom. */
export interface Segment {
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
}

export interface GraphRow {
  commit: GitGraphCommit
  col: number
  color: string
  lines: Segment[]
}

export interface GraphLayout {
  rows: GraphRow[]
  maxCols: number
}

function seg(x1: number, y1: number, x2: number, y2: number, color: string): Segment {
  return { x1, y1, x2, y2, color }
}

/**
 * Assign lanes to commits (topo-ordered, newest first) and produce the line segments needed to
 * render the classic "railroad" commit graph.
 *
 * `lanes[i]` holds the commit hash that lane i is currently flowing toward (downward). Each row:
 * incoming edges from lanes expecting this commit converge on its node; the first parent continues
 * in the node's lane; extra (merge) parents branch into their own lanes.
 */
export function computeGraphLayout(commits: GitGraphCommit[]): GraphLayout {
  const rows: GraphRow[] = []
  let lanes: (string | null)[] = []
  let maxCols = 1

  for (const commit of commits) {
    const above = lanes.slice()
    const h = commit.hash

    let col = above.indexOf(h)
    if (col === -1) {
      col = above.indexOf(null)
      if (col === -1) col = above.length
    }

    const below = above.slice()
    while (below.length <= col) below.push(null)
    // Lanes expecting this commit converge on the node.
    for (let i = 0; i < below.length; i++) if (below[i] === h) below[i] = null

    const firstParent = commit.parents[0] ?? null
    below[col] = firstParent

    const extraParentCols: number[] = []
    for (let pi = 1; pi < commit.parents.length; pi++) {
      const p = commit.parents[pi]
      let pc = below.indexOf(p)
      if (pc === -1) {
        pc = below.indexOf(null)
        if (pc === -1) pc = below.length
        below[pc] = p
      }
      extraParentCols.push(pc)
    }
    while (below.length && below[below.length - 1] === null) below.pop()

    const lines: Segment[] = []
    // Incoming edges: lanes above that expected this commit → node.
    for (let i = 0; i < above.length; i++) {
      if (above[i] === h) lines.push(seg(i, 0, col, 0.5, laneColor(i)))
    }
    // Pass-through lanes (unrelated branches flowing past this row).
    for (let i = 0; i < above.length; i++) {
      const v = above[i]
      if (v === null || v === h) continue
      const bc = below.indexOf(v)
      if (bc !== -1) lines.push(seg(i, 0, bc, 1, laneColor(i)))
    }
    // Node → first parent (continues straight down).
    if (firstParent !== null && below[col] === firstParent) {
      lines.push(seg(col, 0.5, col, 1, laneColor(col)))
    }
    // Node → each merge parent.
    for (const pc of extraParentCols) {
      lines.push(seg(col, 0.5, pc, 1, laneColor(pc)))
    }

    maxCols = Math.max(maxCols, above.length, below.length, col + 1)
    rows.push({ commit, col, color: laneColor(col), lines })
    lanes = below
  }

  return { rows, maxCols }
}
