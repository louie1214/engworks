import { and, asc, eq, isNull } from 'drizzle-orm'
import { v4 as uuid } from 'uuid'
import type { Bookmark, BookmarkCreateInput, BookmarkUpdateInput } from '@shared/models'
import { getDb } from './client'
import { bookmarks } from './schema'

function now(): number {
  return Date.now()
}

export function listBookmarks(projectId: string): Bookmark[] {
  return getDb()
    .select()
    .from(bookmarks)
    .where(and(eq(bookmarks.projectId, projectId), isNull(bookmarks.deletedAt)))
    .orderBy(asc(bookmarks.sortOrder), asc(bookmarks.createdAt))
    .all() as Bookmark[]
}

function getBookmark(id: string): Bookmark | null {
  const row = getDb()
    .select()
    .from(bookmarks)
    .where(and(eq(bookmarks.id, id), isNull(bookmarks.deletedAt)))
    .get()
  return (row as Bookmark) ?? null
}

export function createBookmark(input: BookmarkCreateInput): Bookmark {
  const ts = now()
  const row = {
    id: uuid(),
    projectId: input.projectId,
    title: input.title ?? '',
    url: input.url,
    description: input.description ?? '',
    sortOrder: ts,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null
  }
  getDb().insert(bookmarks).values(row).run()
  return row as Bookmark
}

export function updateBookmark(id: string, patch: BookmarkUpdateInput): Bookmark | null {
  getDb()
    .update(bookmarks)
    .set({ ...patch, updatedAt: now() })
    .where(eq(bookmarks.id, id))
    .run()
  return getBookmark(id)
}

export function deleteBookmark(id: string): void {
  getDb()
    .update(bookmarks)
    .set({ deletedAt: now(), updatedAt: now() })
    .where(eq(bookmarks.id, id))
    .run()
}

/** Persist a reordered list (index becomes sortOrder). */
export function reorderBookmarks(ids: string[]): void {
  const ts = now()
  getDb().transaction((tx) => {
    ids.forEach((id, index) => {
      tx.update(bookmarks).set({ sortOrder: index, updatedAt: ts }).where(eq(bookmarks.id, id)).run()
    })
  })
}
