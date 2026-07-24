import { and, asc, eq, isNull } from 'drizzle-orm'
import { v4 as uuid } from 'uuid'
import type { BillingCode, BillingCodeCreateInput, BillingCodeUpdateInput } from '@shared/models'
import { getDb } from './client'
import { billingCodes } from './schema'

function now(): number {
  return Date.now()
}

/** All live billing codes across every project (renderer groups them by project). */
export function listAllBillingCodes(): BillingCode[] {
  return getDb()
    .select()
    .from(billingCodes)
    .where(isNull(billingCodes.deletedAt))
    .orderBy(asc(billingCodes.sortOrder), asc(billingCodes.createdAt))
    .all() as BillingCode[]
}

export function listBillingCodesByProject(projectId: string): BillingCode[] {
  return getDb()
    .select()
    .from(billingCodes)
    .where(and(eq(billingCodes.projectId, projectId), isNull(billingCodes.deletedAt)))
    .orderBy(asc(billingCodes.sortOrder), asc(billingCodes.createdAt))
    .all() as BillingCode[]
}

export function createBillingCode(input: BillingCodeCreateInput): BillingCode {
  const ts = now()
  const row = {
    id: uuid(),
    projectId: input.projectId,
    code: input.code,
    label: input.label ?? '',
    archived: false,
    sortOrder: ts,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null
  }
  getDb().insert(billingCodes).values(row).run()
  return row as BillingCode
}

export function updateBillingCode(id: string, patch: BillingCodeUpdateInput): BillingCode | null {
  getDb()
    .update(billingCodes)
    .set({ ...patch, updatedAt: now() })
    .where(eq(billingCodes.id, id))
    .run()
  const row = getDb().select().from(billingCodes).where(eq(billingCodes.id, id)).get()
  return (row as BillingCode) ?? null
}

export function deleteBillingCode(id: string): void {
  getDb()
    .update(billingCodes)
    .set({ deletedAt: now(), updatedAt: now() })
    .where(eq(billingCodes.id, id))
    .run()
}
