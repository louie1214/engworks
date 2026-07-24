import { asc, eq, isNull } from 'drizzle-orm'
import { v4 as uuid } from 'uuid'
import type { ProjectGroup, ProjectGroupCreateInput, ProjectGroupUpdateInput } from '@shared/models'
import { getDb } from './client'
import { projectGroups, projects } from './schema'

function now(): number {
  return Date.now()
}

export function listProjectGroups(): ProjectGroup[] {
  return getDb()
    .select()
    .from(projectGroups)
    .where(isNull(projectGroups.deletedAt))
    .orderBy(asc(projectGroups.sortOrder), asc(projectGroups.createdAt))
    .all() as ProjectGroup[]
}

export function createProjectGroup(input: ProjectGroupCreateInput): ProjectGroup {
  const ts = now()
  const row = {
    id: uuid(),
    name: input.name,
    color: input.color ?? '#64748b',
    icon: input.icon ?? '',
    sortOrder: ts,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null
  }
  getDb().insert(projectGroups).values(row).run()
  return row as ProjectGroup
}

/** Persist a reordered set of group ids (index becomes sortOrder). */
export function reorderProjectGroups(ids: string[]): void {
  const ts = now()
  getDb().transaction((tx) => {
    ids.forEach((id, index) => {
      tx.update(projectGroups).set({ sortOrder: index, updatedAt: ts }).where(eq(projectGroups.id, id)).run()
    })
  })
}

export function updateProjectGroup(id: string, patch: ProjectGroupUpdateInput): ProjectGroup | null {
  getDb()
    .update(projectGroups)
    .set({ ...patch, updatedAt: now() })
    .where(eq(projectGroups.id, id))
    .run()
  const row = getDb().select().from(projectGroups).where(eq(projectGroups.id, id)).get()
  return (row as ProjectGroup) ?? null
}

/** Soft-delete a group and move its projects back to ungrouped. */
export function deleteProjectGroup(id: string): void {
  const db = getDb()
  const ts = now()
  db.transaction((tx) => {
    tx.update(projects).set({ groupId: null, updatedAt: ts }).where(eq(projects.groupId, id)).run()
    tx.update(projectGroups).set({ deletedAt: ts, updatedAt: ts }).where(eq(projectGroups.id, id)).run()
  })
}
