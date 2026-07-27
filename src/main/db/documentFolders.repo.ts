import { and, eq, isNull } from 'drizzle-orm'
import { v4 as uuid } from 'uuid'
import type { DocumentFolder } from '@shared/models'
import { getDb } from './client'
import { documentFolders } from './schema'

/** Folder row including the internal disk_name segment (not part of the shared model). */
export type FolderRow = DocumentFolder & { diskName: string }

function now(): number {
  return Date.now()
}

export function listFolders(projectId: string): FolderRow[] {
  return getDb()
    .select()
    .from(documentFolders)
    .where(and(eq(documentFolders.projectId, projectId), isNull(documentFolders.deletedAt)))
    .all() as FolderRow[]
}

export function getFolder(id: string): FolderRow | null {
  const row = getDb()
    .select()
    .from(documentFolders)
    .where(and(eq(documentFolders.id, id), isNull(documentFolders.deletedAt)))
    .get()
  return (row as FolderRow) ?? null
}

export function insertFolder(input: {
  projectId: string
  parentId: string | null
  name: string
  diskName: string
}): FolderRow {
  const ts = now()
  const row = {
    id: uuid(),
    projectId: input.projectId,
    parentId: input.parentId,
    name: input.name,
    diskName: input.diskName,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null
  }
  getDb().insert(documentFolders).values(row).run()
  return row as FolderRow
}

export function updateFolder(
  id: string,
  patch: Partial<Pick<FolderRow, 'name' | 'diskName' | 'parentId'>>
): void {
  getDb()
    .update(documentFolders)
    .set({ ...patch, updatedAt: now() })
    .where(eq(documentFolders.id, id))
    .run()
}

export function softDeleteFolder(id: string): void {
  getDb()
    .update(documentFolders)
    .set({ deletedAt: now(), updatedAt: now() })
    .where(eq(documentFolders.id, id))
    .run()
}

/** Ids of `folderId` plus every folder nested beneath it (used to prevent move cycles). */
export function descendantIds(projectId: string, folderId: string): Set<string> {
  const all = listFolders(projectId)
  const childrenOf = new Map<string, string[]>()
  for (const f of all) {
    const key = f.parentId ?? ''
    if (!childrenOf.has(key)) childrenOf.set(key, [])
    childrenOf.get(key)!.push(f.id)
  }
  const result = new Set<string>([folderId])
  const stack = [folderId]
  while (stack.length) {
    const cur = stack.pop()!
    for (const child of childrenOf.get(cur) ?? []) {
      if (!result.has(child)) {
        result.add(child)
        stack.push(child)
      }
    }
  }
  return result
}
