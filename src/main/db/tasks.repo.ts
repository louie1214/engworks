import { and, asc, eq, isNull } from 'drizzle-orm'
import { v4 as uuid } from 'uuid'
import type { Task, TaskCreateInput, TaskUpdateInput } from '@shared/models'
import { getDb } from './client'
import { tasks } from './schema'

function now(): number {
  return Date.now()
}

export function listTasks(projectId: string): Task[] {
  return getDb()
    .select()
    .from(tasks)
    .where(and(eq(tasks.projectId, projectId), isNull(tasks.deletedAt)))
    .orderBy(asc(tasks.sortOrder), asc(tasks.createdAt))
    .all() as Task[]
}

export function getTask(id: string): Task | null {
  const row = getDb()
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), isNull(tasks.deletedAt)))
    .get()
  return (row as Task) ?? null
}

export function createTask(input: TaskCreateInput): Task {
  const ts = now()
  const row = {
    id: uuid(),
    projectId: input.projectId,
    title: input.title,
    description: input.description ?? '',
    status: input.status ?? 'todo',
    priority: input.priority ?? 0,
    dueDate: input.dueDate ?? null,
    jiraIssueKey: input.jiraIssueKey ?? null,
    assignedTo: input.assignedTo ?? '',
    sortOrder: ts,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null
  }
  getDb().insert(tasks).values(row).run()
  return row as Task
}

export function updateTask(id: string, patch: TaskUpdateInput): Task | null {
  getDb()
    .update(tasks)
    .set({ ...patch, updatedAt: now() })
    .where(eq(tasks.id, id))
    .run()
  return getTask(id)
}

export function deleteTask(id: string): void {
  getDb().update(tasks).set({ deletedAt: now(), updatedAt: now() }).where(eq(tasks.id, id)).run()
}

/** Persist a reordered set of task ids (index becomes sortOrder). */
export function reorderTasks(ids: string[]): void {
  const ts = now()
  getDb().transaction((tx) => {
    ids.forEach((id, index) => {
      tx.update(tasks).set({ sortOrder: index, updatedAt: ts }).where(eq(tasks.id, id)).run()
    })
  })
}
