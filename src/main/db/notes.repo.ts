import { and, asc, eq, isNull } from 'drizzle-orm'
import { v4 as uuid } from 'uuid'
import type { Note, NoteCreateInput, NoteUpdateInput } from '@shared/models'
import { getDb } from './client'
import { notes } from './schema'

function now(): number {
  return Date.now()
}

/** Returns all live notes for a project as a flat list; the renderer builds the tree via parentId. */
export function listNotes(projectId: string): Note[] {
  return getDb()
    .select()
    .from(notes)
    .where(and(eq(notes.projectId, projectId), isNull(notes.deletedAt)))
    .orderBy(asc(notes.sortOrder), asc(notes.createdAt))
    .all() as Note[]
}

export function getNote(id: string): Note | null {
  const row = getDb()
    .select()
    .from(notes)
    .where(and(eq(notes.id, id), isNull(notes.deletedAt)))
    .get()
  return (row as Note) ?? null
}

export function createNote(input: NoteCreateInput): Note {
  const ts = now()
  const row = {
    id: uuid(),
    projectId: input.projectId,
    parentId: input.parentId ?? null,
    title: input.title ?? 'Untitled note',
    contentJson: input.contentJson ?? '{}',
    sortOrder: ts,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null
  }
  getDb().insert(notes).values(row).run()
  return row as Note
}

/** Persist a reordered sibling group (index becomes sortOrder). */
export function reorderNotes(ids: string[]): void {
  const ts = now()
  getDb().transaction((tx) => {
    ids.forEach((id, index) => {
      tx.update(notes).set({ sortOrder: index, updatedAt: ts }).where(eq(notes.id, id)).run()
    })
  })
}

export function updateNote(id: string, patch: NoteUpdateInput): Note | null {
  getDb()
    .update(notes)
    .set({ ...patch, updatedAt: now() })
    .where(eq(notes.id, id))
    .run()
  return getNote(id)
}

/** Soft-delete a note and all of its descendants (so a subtree disappears together). */
export function deleteNote(id: string): void {
  const db = getDb()
  const ts = now()
  db.transaction((tx) => {
    // Collect the subtree by walking children breadth-first over the live set.
    const all = tx
      .select({ id: notes.id, parentId: notes.parentId })
      .from(notes)
      .where(isNull(notes.deletedAt))
      .all() as { id: string; parentId: string | null }[]

    const toDelete = new Set<string>([id])
    let changed = true
    while (changed) {
      changed = false
      for (const n of all) {
        if (n.parentId && toDelete.has(n.parentId) && !toDelete.has(n.id)) {
          toDelete.add(n.id)
          changed = true
        }
      }
    }

    for (const nid of toDelete) {
      tx.update(notes).set({ deletedAt: ts, updatedAt: ts }).where(eq(notes.id, nid)).run()
    }
  })
}
