import { app } from 'electron'
import Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { join } from 'path'
import * as schema from './schema'

let _db: BetterSQLite3Database<typeof schema> | null = null
let _sqlite: Database.Database | null = null

export function getDbPath(): string {
  return join(app.getPath('userData'), 'project-tracker.sqlite')
}

export function getDb(): BetterSQLite3Database<typeof schema> {
  if (!_db) {
    _sqlite = new Database(getDbPath())
    _sqlite.pragma('journal_mode = WAL')
    _sqlite.pragma('foreign_keys = ON')
    _db = drizzle(_sqlite, { schema })
  }
  return _db
}

export function getSqlite(): Database.Database {
  getDb()
  return _sqlite as Database.Database
}

export function closeDb(): void {
  _sqlite?.close()
  _sqlite = null
  _db = null
}

export { schema }
