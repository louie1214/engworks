import { and, asc, eq, isNull } from 'drizzle-orm'
import { v4 as uuid } from 'uuid'
import type {
  Board,
  CanvasEdge,
  CanvasNode,
  CanvasNodeCreateInput,
  CanvasNodeUpdateInput
} from '@shared/models'
import { getDb } from './client'
import { boards, canvasEdges, canvasNodes } from './schema'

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

export function createBoard(projectId: string, name: string): Board {
  const ts = now()
  const row = { id: uuid(), projectId, name, sortOrder: ts, createdAt: ts, updatedAt: ts, deletedAt: null }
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
 * Return a project's boards, creating a default one if none exist and adopting any legacy
 * (pre-multi-board) nodes/edges that have no board_id into it.
 */
export function ensureBoards(projectId: string): Board[] {
  const existing = listBoards(projectId)
  if (existing.length > 0) return existing
  const board = createBoard(projectId, 'Board 1')
  const db = getDb()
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
    x: input.x,
    y: input.y,
    width: input.width ?? 180,
    height: input.height ?? 64,
    shape: input.shape ?? 'rounded',
    color: input.color ?? '#6366f1',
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

/** Replace a board's entire contents with the given nodes/edges (used for undo/redo). */
export function replaceBoardContents(boardId: string, nodes: CanvasNode[], edges: CanvasEdge[]): void {
  const db = getDb()
  db.transaction((tx) => {
    tx.delete(canvasNodes).where(eq(canvasNodes.boardId, boardId)).run()
    tx.delete(canvasEdges).where(eq(canvasEdges.boardId, boardId)).run()
    for (const n of nodes) tx.insert(canvasNodes).values(n).run()
    for (const e of edges) tx.insert(canvasEdges).values(e).run()
  })
}
