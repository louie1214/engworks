import { and, desc, eq, isNull } from 'drizzle-orm'
import { v4 as uuid } from 'uuid'
import type { Document } from '@shared/models'
import { getDb } from './client'
import { documents } from './schema'

function now(): number {
  return Date.now()
}

export interface DocumentCreateRow {
  projectId: string
  fileName: string
  relPath: string
  mimeType: string
  sizeBytes: number
  folderId?: string | null
}

export function listDocuments(projectId: string): Document[] {
  return getDb()
    .select()
    .from(documents)
    .where(and(eq(documents.projectId, projectId), isNull(documents.deletedAt)))
    .orderBy(desc(documents.createdAt))
    .all() as Document[]
}

export function getDocument(id: string): Document | null {
  const row = getDb()
    .select()
    .from(documents)
    .where(and(eq(documents.id, id), isNull(documents.deletedAt)))
    .get()
  return (row as Document) ?? null
}

export function createDocument(input: DocumentCreateRow): Document {
  const ts = now()
  const row = {
    id: uuid(),
    projectId: input.projectId,
    fileName: input.fileName,
    relPath: input.relPath,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    folderId: input.folderId ?? null,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null
  }
  getDb().insert(documents).values(row).run()
  return row as Document
}

/** Update a document's folder, stored relative path, and/or display name (kept in sync with disk). */
export function updateDocumentLocation(
  id: string,
  patch: { folderId?: string | null; relPath?: string; fileName?: string }
): void {
  getDb()
    .update(documents)
    .set({ ...patch, updatedAt: now() })
    .where(eq(documents.id, id))
    .run()
}

export function deleteDocument(id: string): void {
  getDb()
    .update(documents)
    .set({ deletedAt: now(), updatedAt: now() })
    .where(eq(documents.id, id))
    .run()
}
