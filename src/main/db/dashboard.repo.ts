import { and, desc, eq, gte, isNull, lte } from 'drizzle-orm'
import type {
  DashboardActivity,
  DashboardData,
  DashboardJiraLink,
  DashboardProjectSummary,
  DashboardRange,
  DashboardTask,
  TaskPriority,
  TaskStatus
} from '@shared/models'
import { getDb } from './client'
import { bookmarks, documents, notes, projects, tasks, timeEntries } from './schema'

const DAY_MS = 24 * 60 * 60 * 1000
const REASON_ORDER = { overdue: 0, dueSoon: 1, inProgress: 2 } as const

/** Cross-project overview for the home dashboard, computed in a single pass over live rows. */
export function getDashboard(range: DashboardRange): DashboardData {
  const db = getDb()

  const projList = db
    .select()
    .from(projects)
    .where(and(eq(projects.archived, false), isNull(projects.deletedAt)))
    .all()
  const projById = new Map(projList.map((p) => [p.id, p]))

  const summaries = new Map<string, DashboardProjectSummary>(
    projList.map((p) => [
      p.id,
      { id: p.id, name: p.name, color: p.color, isDevProject: p.isDevProject, todo: 0, inProgress: 0, done: 0 }
    ])
  )

  const taskList = db.select().from(tasks).where(isNull(tasks.deletedAt)).all()

  const attention: DashboardTask[] = []
  let openTaskCount = 0
  let overdueCount = 0
  let dueSoonCount = 0
  const soonEnd = range.todayStart + 7 * DAY_MS

  for (const t of taskList) {
    const p = projById.get(t.projectId)
    if (!p) continue // task belongs to an archived/deleted project
    const s = summaries.get(p.id)!
    if (t.status === 'todo') s.todo++
    else if (t.status === 'in_progress') s.inProgress++
    else s.done++

    if (t.status === 'done') continue
    openTaskCount++
    const base = {
      id: t.id,
      title: t.title,
      status: t.status as TaskStatus,
      priority: t.priority as TaskPriority,
      dueDate: t.dueDate,
      projectId: p.id,
      projectName: p.name,
      projectColor: p.color
    }
    if (t.dueDate != null && t.dueDate < range.todayStart) {
      attention.push({ ...base, reason: 'overdue' })
      overdueCount++
    } else if (t.dueDate != null && t.dueDate <= soonEnd) {
      attention.push({ ...base, reason: 'dueSoon' })
      dueSoonCount++
    } else if (t.status === 'in_progress') {
      attention.push({ ...base, reason: 'inProgress' })
    }
  }

  attention.sort(
    (a, b) =>
      REASON_ORDER[a.reason] - REASON_ORDER[b.reason] ||
      (a.dueDate ?? Infinity) - (b.dueDate ?? Infinity) ||
      b.priority - a.priority
  )

  const weekEntries = db
    .select()
    .from(timeEntries)
    .where(
      and(gte(timeEntries.date, range.weekStart), lte(timeEntries.date, range.weekEnd), isNull(timeEntries.deletedAt))
    )
    .all()
  const weekHours = weekEntries.reduce((sum, e) => sum + (e.hours || 0), 0)

  const projectSummaries = [...summaries.values()].sort(
    (a, b) => b.todo + b.inProgress - (a.todo + a.inProgress)
  )

  // Jira issue key -> linked local task, for dashboard click-through (active projects only).
  const jiraLinks: Record<string, DashboardJiraLink> = {}
  for (const t of taskList) {
    const p = projById.get(t.projectId)
    if (p && t.jiraIssueKey) {
      jiraLinks[t.jiraIssueKey] = { taskId: t.id, projectId: p.id, projectName: p.name }
    }
  }

  // Recent activity: most recently updated items across entity types (active projects only).
  const activity: DashboardActivity[] = []
  const collect = <T extends { id: string; projectId: string; updatedAt: number }>(
    type: DashboardActivity['type'],
    rows: T[],
    title: (r: T) => string
  ): void => {
    for (const r of rows) {
      const p = projById.get(r.projectId)
      if (!p) continue
      activity.push({
        type,
        id: r.id,
        title: title(r) || '(untitled)',
        projectId: p.id,
        projectName: p.name,
        projectColor: p.color,
        updatedAt: r.updatedAt
      })
    }
  }
  collect('task', db.select().from(tasks).where(isNull(tasks.deletedAt)).orderBy(desc(tasks.updatedAt)).limit(15).all(), (r) => r.title)
  collect('note', db.select().from(notes).where(isNull(notes.deletedAt)).orderBy(desc(notes.updatedAt)).limit(15).all(), (r) => r.title)
  collect('document', db.select().from(documents).where(isNull(documents.deletedAt)).orderBy(desc(documents.updatedAt)).limit(15).all(), (r) => r.fileName)
  collect('bookmark', db.select().from(bookmarks).where(isNull(bookmarks.deletedAt)).orderBy(desc(bookmarks.updatedAt)).limit(15).all(), (r) => r.title || r.url)
  activity.sort((a, b) => b.updatedAt - a.updatedAt)

  return {
    projectCount: projList.length,
    openTaskCount,
    overdueCount,
    dueSoonCount,
    weekHours,
    attention: attention.slice(0, 12),
    projects: projectSummaries,
    recent: activity.slice(0, 10),
    jiraLinks
  }
}
