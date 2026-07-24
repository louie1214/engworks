import { and, asc, eq, isNull } from 'drizzle-orm'
import { v4 as uuid } from 'uuid'
import type { Project, ProjectCreateInput, ProjectUpdateInput } from '@shared/models'
import { getDb } from './client'
import { projects } from './schema'

function now(): number {
  return Date.now()
}

export function listProjects(): Project[] {
  return getDb()
    .select()
    .from(projects)
    .where(isNull(projects.deletedAt))
    .orderBy(asc(projects.sortOrder), asc(projects.createdAt))
    .all() as Project[]
}

export function createProject(input: ProjectCreateInput): Project {
  const ts = now()
  const row = {
    id: uuid(),
    name: input.name,
    description: input.description ?? '',
    color: input.color ?? '#6366f1',
    isDevProject: input.isDevProject ?? false,
    archived: false,
    sortOrder: ts,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null
  }
  getDb().insert(projects).values(row).run()
  return row as Project
}

export function updateProject(id: string, patch: ProjectUpdateInput): Project | null {
  getDb()
    .update(projects)
    .set({ ...patch, updatedAt: now() })
    .where(eq(projects.id, id))
    .run()
  return getProject(id)
}

export function getProject(id: string): Project | null {
  const row = getDb()
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), isNull(projects.deletedAt)))
    .get()
  return (row as Project) ?? null
}

export function deleteProject(id: string): void {
  getDb().update(projects).set({ deletedAt: now(), updatedAt: now() }).where(eq(projects.id, id)).run()
}

/** Persist a reordered set of project ids (index becomes sortOrder). */
export function reorderProjects(ids: string[]): void {
  const ts = now()
  getDb().transaction((tx) => {
    ids.forEach((id, index) => {
      tx.update(projects).set({ sortOrder: index, updatedAt: ts }).where(eq(projects.id, id)).run()
    })
  })
}
