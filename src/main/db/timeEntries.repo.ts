import { and, eq, gte, isNull, lte } from 'drizzle-orm'
import { v4 as uuid } from 'uuid'
import type { TimeEntry, TimeEntryAddInput, TimeEntrySetInput } from '@shared/models'
import { getDb } from './client'
import { timeEntries } from './schema'

function now(): number {
  return Date.now()
}

/** All live time entries whose date falls within [startDate, endDate] (inclusive, 'YYYY-MM-DD'). */
export function listTimeEntriesInRange(startDate: string, endDate: string): TimeEntry[] {
  return getDb()
    .select()
    .from(timeEntries)
    .where(
      and(gte(timeEntries.date, startDate), lte(timeEntries.date, endDate), isNull(timeEntries.deletedAt))
    )
    .all() as TimeEntry[]
}

/**
 * Upsert the hours for one (billingCode, date) cell.
 * hours <= 0 removes the entry; otherwise inserts or updates the single live row for that cell.
 */
export function setTimeEntry(input: TimeEntrySetInput): TimeEntry | null {
  const db = getDb()
  const ts = now()
  const existing = db
    .select()
    .from(timeEntries)
    .where(
      and(
        eq(timeEntries.billingCodeId, input.billingCodeId),
        eq(timeEntries.date, input.date),
        isNull(timeEntries.deletedAt)
      )
    )
    .get() as TimeEntry | undefined

  if (input.hours > 0) {
    if (existing) {
      db.update(timeEntries)
        .set({ hours: input.hours, note: input.note ?? existing.note, updatedAt: ts })
        .where(eq(timeEntries.id, existing.id))
        .run()
      return { ...existing, hours: input.hours, note: input.note ?? existing.note, updatedAt: ts }
    }
    const row = {
      id: uuid(),
      projectId: input.projectId,
      billingCodeId: input.billingCodeId,
      date: input.date,
      hours: input.hours,
      note: input.note ?? '',
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null
    }
    db.insert(timeEntries).values(row).run()
    return row as TimeEntry
  }

  // hours <= 0: clear the cell.
  if (existing) {
    db.update(timeEntries)
      .set({ deletedAt: ts, updatedAt: ts })
      .where(eq(timeEntries.id, existing.id))
      .run()
  }
  return null
}

/** Add `deltaHours` to a cell's current value (used by quick-add buttons and the timer). */
export function addTimeEntry(input: TimeEntryAddInput): TimeEntry | null {
  const existing = getDb()
    .select()
    .from(timeEntries)
    .where(
      and(
        eq(timeEntries.billingCodeId, input.billingCodeId),
        eq(timeEntries.date, input.date),
        isNull(timeEntries.deletedAt)
      )
    )
    .get() as TimeEntry | undefined

  const next = Math.max(0, (existing?.hours ?? 0) + input.deltaHours)
  return setTimeEntry({
    billingCodeId: input.billingCodeId,
    projectId: input.projectId,
    date: input.date,
    hours: next
  })
}
