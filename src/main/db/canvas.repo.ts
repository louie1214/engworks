import { and, asc, eq, inArray, isNull } from 'drizzle-orm'
import { v4 as uuid } from 'uuid'
import type {
  Board,
  CanvasDrawing,
  CanvasDrawingCreateInput,
  CanvasEdge,
  CanvasNode,
  CanvasNodeCreateInput,
  CanvasNodeUpdateInput
} from '@shared/models'
import { getDb } from './client'
import { boards, canvasDrawings, canvasEdges, canvasNodes } from './schema'

function now(): number {
  return Date.now()
}

// ---- Boards ----

export function listBoards(projectId: string): Board[] {
  return getDb()
    .select()
    .from(boards)
    .where(and(eq(boards.projectId, projectId), isNull(boards.deletedAt)))
    .orderBy(asc(boards.sortOrder), asc(boards.createdAt))
    .all() as Board[]
}

export function createBoard(projectId: string, name: string, type: Board['type'] = 'standard'): Board {
  const ts = now()
  const row = { id: uuid(), projectId, name, type, sortOrder: ts, createdAt: ts, updatedAt: ts, deletedAt: null }
  getDb().insert(boards).values(row).run()
  return row as Board
}

export function renameBoard(id: string, name: string): void {
  getDb().update(boards).set({ name, updatedAt: now() }).where(eq(boards.id, id)).run()
}

/** Soft-delete a board and all of its nodes/edges. */
export function deleteBoard(id: string): void {
  const db = getDb()
  const ts = now()
  db.transaction((tx) => {
    tx.update(boards).set({ deletedAt: ts, updatedAt: ts }).where(eq(boards.id, id)).run()
    tx.update(canvasNodes).set({ deletedAt: ts, updatedAt: ts }).where(eq(canvasNodes.boardId, id)).run()
    tx.update(canvasEdges).set({ deletedAt: ts, updatedAt: ts }).where(eq(canvasEdges.boardId, id)).run()
  })
}

/**
 * Return a project's boards. If none exist but the project has legacy (pre-multi-board) nodes/edges
 * with no board_id, adopt them into a default board. A genuinely new project returns an empty list
 * so the UI can prompt the user to choose their first board's type.
 */
export function ensureBoards(projectId: string): Board[] {
  const existing = listBoards(projectId)
  if (existing.length > 0) return existing
  const db = getDb()
  const orphan = db
    .select({ id: canvasNodes.id })
    .from(canvasNodes)
    .where(and(eq(canvasNodes.projectId, projectId), isNull(canvasNodes.boardId), isNull(canvasNodes.deletedAt)))
    .limit(1)
    .all()
  if (orphan.length === 0) return [] // new project — let the user pick the first board's type
  const board = createBoard(projectId, 'Board 1')
  const ts = now()
  db.update(canvasNodes)
    .set({ boardId: board.id, updatedAt: ts })
    .where(and(eq(canvasNodes.projectId, projectId), isNull(canvasNodes.boardId)))
    .run()
  db.update(canvasEdges)
    .set({ boardId: board.id, updatedAt: ts })
    .where(and(eq(canvasEdges.projectId, projectId), isNull(canvasEdges.boardId)))
    .run()
  return [board]
}

// ---- Nodes / edges (scoped to a board) ----

export function listNodes(boardId: string): CanvasNode[] {
  return getDb()
    .select()
    .from(canvasNodes)
    .where(and(eq(canvasNodes.boardId, boardId), isNull(canvasNodes.deletedAt)))
    .all() as CanvasNode[]
}

export function listEdges(boardId: string): CanvasEdge[] {
  return getDb()
    .select()
    .from(canvasEdges)
    .where(and(eq(canvasEdges.boardId, boardId), isNull(canvasEdges.deletedAt)))
    .all() as CanvasEdge[]
}

export function createNode(input: CanvasNodeCreateInput): CanvasNode {
  const ts = now()
  const row = {
    id: uuid(),
    projectId: input.projectId,
    boardId: input.boardId,
    text: input.text ?? '',
    content: input.content ?? '',
    x: input.x,
    y: input.y,
    width: input.width ?? 180,
    height: input.height ?? 64,
    shape: input.shape ?? 'rounded',
    color: input.color ?? '#6366f1',
    fontSize: input.fontSize ?? 14,
    bold: input.bold ?? false,
    italic: input.italic ?? false,
    align: input.align ?? 'center',
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null
  }
  getDb().insert(canvasNodes).values(row).run()
  return row as CanvasNode
}

export function updateNode(id: string, patch: CanvasNodeUpdateInput): void {
  getDb()
    .update(canvasNodes)
    .set({ ...patch, updatedAt: now() })
    .where(eq(canvasNodes.id, id))
    .run()
}

/** Soft-delete a node and any edges touching it. */
export function deleteNode(id: string): void {
  const db = getDb()
  const ts = now()
  db.transaction((tx) => {
    tx.update(canvasNodes).set({ deletedAt: ts, updatedAt: ts }).where(eq(canvasNodes.id, id)).run()
    tx.update(canvasEdges)
      .set({ deletedAt: ts, updatedAt: ts })
      .where(eq(canvasEdges.fromNodeId, id))
      .run()
    tx.update(canvasEdges)
      .set({ deletedAt: ts, updatedAt: ts })
      .where(eq(canvasEdges.toNodeId, id))
      .run()
  })
}

export function createEdge(
  projectId: string,
  boardId: string,
  fromNodeId: string,
  toNodeId: string
): CanvasEdge {
  const ts = now()
  const row = {
    id: uuid(),
    projectId,
    boardId,
    fromNodeId,
    toNodeId,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null
  }
  getDb().insert(canvasEdges).values(row).run()
  return row as CanvasEdge
}

export function deleteEdge(id: string): void {
  getDb().update(canvasEdges).set({ deletedAt: now(), updatedAt: now() }).where(eq(canvasEdges.id, id)).run()
}

// ---- Drawings (freehand strokes) ----

/** Map a DB row (points stored as JSON text) to a CanvasDrawing with a parsed points array. */
function toDrawing(row: typeof canvasDrawings.$inferSelect): CanvasDrawing {
  let points: CanvasDrawing['points'] = []
  try {
    points = JSON.parse(row.points)
  } catch {
    points = []
  }
  return { ...row, points }
}

export function listDrawings(boardId: string): CanvasDrawing[] {
  return getDb()
    .select()
    .from(canvasDrawings)
    .where(and(eq(canvasDrawings.boardId, boardId), isNull(canvasDrawings.deletedAt)))
    .all()
    .map(toDrawing)
}

export function createDrawing(input: CanvasDrawingCreateInput): CanvasDrawing {
  const ts = now()
  const row = {
    id: uuid(),
    projectId: input.projectId,
    boardId: input.boardId,
    points: JSON.stringify(input.points),
    color: input.color ?? '#334155',
    width: input.width ?? 2,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null
  }
  getDb().insert(canvasDrawings).values(row).run()
  return toDrawing(row)
}

export function deleteDrawing(id: string): void {
  getDb()
    .update(canvasDrawings)
    .set({ deletedAt: now(), updatedAt: now() })
    .where(eq(canvasDrawings.id, id))
    .run()
}

/**
 * Replace a board's entire contents with the given nodes/edges/drawings (used for undo/redo).
 * Deletes rows both by board scope AND by the incoming ids, then stamps every inserted row with
 * this board — so an id that lingers under another board (possible across undo/redo with multiple
 * boards) can't trip a primary-key collision.
 */
export function replaceBoardContents(
  boardId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  drawings: CanvasDrawing[]
): void {
  const db = getDb()
  // Dedupe by id so a stray in-memory duplicate can't collide within the insert loop.
  const uniqById = <T extends { id: string }>(rows: T[]): T[] => [
    ...new Map(rows.map((r) => [r.id, r])).values()
  ]
  const uNodes = uniqById(nodes)
  const uEdges = uniqById(edges)
  const uDrawings = uniqById(drawings)
  const nodeIds = uNodes.map((n) => n.id)
  const edgeIds = uEdges.map((e) => e.id)
  const drawingIds = uDrawings.map((d) => d.id)
  db.transaction((tx) => {
    tx.delete(canvasNodes).where(eq(canvasNodes.boardId, boardId)).run()
    tx.delete(canvasEdges).where(eq(canvasEdges.boardId, boardId)).run()
    tx.delete(canvasDrawings).where(eq(canvasDrawings.boardId, boardId)).run()
    if (nodeIds.length) tx.delete(canvasNodes).where(inArray(canvasNodes.id, nodeIds)).run()
    if (edgeIds.length) tx.delete(canvasEdges).where(inArray(canvasEdges.id, edgeIds)).run()
    if (drawingIds.length) tx.delete(canvasDrawings).where(inArray(canvasDrawings.id, drawingIds)).run()
    for (const n of uNodes) tx.insert(canvasNodes).values({ ...n, boardId }).run()
    for (const e of uEdges) tx.insert(canvasEdges).values({ ...e, boardId }).run()
    for (const d of uDrawings)
      tx.insert(canvasDrawings).values({ ...d, boardId, points: JSON.stringify(d.points) }).run()
  })
}
