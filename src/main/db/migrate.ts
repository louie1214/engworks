import { getSqlite } from './client'

/**
 * Lightweight, embedded migration system.
 *
 * Migrations are ordered SQL statements tracked in a `_migrations` table. They are embedded in
 * code (rather than read from a folder) so they resolve identically in `dev` and packaged builds
 * with no filesystem path juggling. Add a new entry to the array to evolve the schema — never edit
 * or reorder an already-shipped migration.
 */
interface Migration {
  id: string
  statements: string[]
}

const MIGRATIONS: Migration[] = [
  {
    id: '0001_init',
    statements: [
      `CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL DEFAULT '#6366f1',
        is_dev_project INTEGER NOT NULL DEFAULT 0,
        archived INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        deleted_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id),
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'todo',
        priority INTEGER NOT NULL DEFAULT 0,
        due_date INTEGER,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        deleted_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id),
        title TEXT NOT NULL DEFAULT 'Untitled note',
        content_json TEXT NOT NULL DEFAULT '{}',
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        deleted_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id),
        file_name TEXT NOT NULL,
        rel_path TEXT NOT NULL,
        mime_type TEXT NOT NULL DEFAULT '',
        size_bytes INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        deleted_at INTEGER
      )`,
      `CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id)`,
      `CREATE INDEX IF NOT EXISTS idx_notes_project ON notes(project_id)`,
      `CREATE INDEX IF NOT EXISTS idx_documents_project ON documents(project_id)`
    ]
  },
  {
    // Nested sub-notes: self-referencing parent + manual sibling ordering.
    id: '0002_note_hierarchy',
    statements: [
      `ALTER TABLE notes ADD COLUMN parent_id TEXT`,
      `ALTER TABLE notes ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0`,
      `CREATE INDEX IF NOT EXISTS idx_notes_parent ON notes(parent_id)`
    ]
  },
  {
    // Time tracking: billing/project codes + per-day hour entries.
    id: '0003_time_tracking',
    statements: [
      `CREATE TABLE IF NOT EXISTS billing_codes (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id),
        code TEXT NOT NULL,
        label TEXT NOT NULL DEFAULT '',
        archived INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        deleted_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS time_entries (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id),
        billing_code_id TEXT NOT NULL REFERENCES billing_codes(id),
        date TEXT NOT NULL,
        hours REAL NOT NULL DEFAULT 0,
        note TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        deleted_at INTEGER
      )`,
      `CREATE INDEX IF NOT EXISTS idx_billing_codes_project ON billing_codes(project_id)`,
      `CREATE INDEX IF NOT EXISTS idx_time_entries_date ON time_entries(date)`,
      `CREATE INDEX IF NOT EXISTS idx_time_entries_code_date ON time_entries(billing_code_id, date)`
    ]
  },
  {
    // Project grouping/categorization in the sidebar.
    id: '0004_project_groups',
    statements: [
      `CREATE TABLE IF NOT EXISTS project_groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        deleted_at INTEGER
      )`,
      `ALTER TABLE projects ADD COLUMN group_id TEXT`
    ]
  },
  {
    // Per-group color and icon.
    id: '0005_group_color_icon',
    statements: [
      `ALTER TABLE project_groups ADD COLUMN color TEXT NOT NULL DEFAULT '#64748b'`,
      `ALTER TABLE project_groups ADD COLUMN icon TEXT NOT NULL DEFAULT ''`
    ]
  },
  {
    // Phase 3: link a dev project to a local git repo.
    id: '0006_project_repo_path',
    statements: [`ALTER TABLE projects ADD COLUMN repo_path TEXT`]
  },
  {
    // Phase 3: per-project Jira/Bitbucket mapping.
    id: '0007_project_integration_mapping',
    statements: [
      `ALTER TABLE projects ADD COLUMN jira_project_key TEXT`,
      `ALTER TABLE projects ADD COLUMN bitbucket_namespace TEXT`,
      `ALTER TABLE projects ADD COLUMN bitbucket_repo TEXT`
    ]
  },
  {
    // Phase 3: link a task to a Jira issue.
    id: '0008_task_jira_issue',
    statements: [`ALTER TABLE tasks ADD COLUMN jira_issue_key TEXT`]
  },
  {
    // Phase 4: per-project brainstorming board (mindmap canvas).
    id: '0009_canvas',
    statements: [
      `CREATE TABLE IF NOT EXISTS canvas_nodes (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id),
        text TEXT NOT NULL DEFAULT '',
        x REAL NOT NULL DEFAULT 0,
        y REAL NOT NULL DEFAULT 0,
        color TEXT NOT NULL DEFAULT '#6366f1',
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        deleted_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS canvas_edges (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id),
        from_node_id TEXT NOT NULL,
        to_node_id TEXT NOT NULL,
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        deleted_at INTEGER
      )`,
      `CREATE INDEX IF NOT EXISTS idx_canvas_nodes_project ON canvas_nodes(project_id)`,
      `CREATE INDEX IF NOT EXISTS idx_canvas_edges_project ON canvas_edges(project_id)`
    ]
  },
  {
    // Phase 4: node size + shape for the board.
    id: '0010_canvas_node_shape',
    statements: [
      `ALTER TABLE canvas_nodes ADD COLUMN width REAL NOT NULL DEFAULT 180`,
      `ALTER TABLE canvas_nodes ADD COLUMN height REAL NOT NULL DEFAULT 64`,
      `ALTER TABLE canvas_nodes ADD COLUMN shape TEXT NOT NULL DEFAULT 'rounded'`
    ]
  },
  {
    // Phase 4: multiple boards per project.
    id: '0011_boards',
    statements: [
      `CREATE TABLE IF NOT EXISTS boards (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id),
        name TEXT NOT NULL DEFAULT 'Board',
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        deleted_at INTEGER
      )`,
      `ALTER TABLE canvas_nodes ADD COLUMN board_id TEXT`,
      `ALTER TABLE canvas_edges ADD COLUMN board_id TEXT`,
      `CREATE INDEX IF NOT EXISTS idx_boards_project ON boards(project_id)`,
      `CREATE INDEX IF NOT EXISTS idx_canvas_nodes_board ON canvas_nodes(board_id)`,
      `CREATE INDEX IF NOT EXISTS idx_canvas_edges_board ON canvas_edges(board_id)`
    ]
  },
  {
    // The email-capture feature (its 0012 create migration) was tried and removed before being
    // committed; this drops the table for any dev DB that already ran that create.
    id: '0013_drop_emails',
    statements: [`DROP TABLE IF EXISTS emails`]
  },
  {
    // Virtual folders for organizing project documents (files stay flat on disk; folder_id is logical).
    id: '0014_document_folders',
    statements: [
      `CREATE TABLE IF NOT EXISTS document_folders (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        parent_id TEXT,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        deleted_at INTEGER
      )`,
      `ALTER TABLE documents ADD COLUMN folder_id TEXT`,
      `CREATE INDEX IF NOT EXISTS idx_document_folders_project ON document_folders(project_id)`,
      `CREATE INDEX IF NOT EXISTS idx_documents_folder ON documents(folder_id)`
    ]
  },
  {
    // Document folders are now mirrored on disk; each folder needs a filesystem-safe dir segment.
    id: '0015_folder_disk_name',
    statements: [`ALTER TABLE document_folders ADD COLUMN disk_name TEXT NOT NULL DEFAULT ''`]
  },
  {
    // Board upgrades: per-node text formatting + freehand drawings.
    id: '0016_canvas_text_and_draw',
    statements: [
      `ALTER TABLE canvas_nodes ADD COLUMN font_size REAL NOT NULL DEFAULT 14`,
      `ALTER TABLE canvas_nodes ADD COLUMN bold INTEGER NOT NULL DEFAULT 0`,
      `ALTER TABLE canvas_nodes ADD COLUMN italic INTEGER NOT NULL DEFAULT 0`,
      `ALTER TABLE canvas_nodes ADD COLUMN align TEXT NOT NULL DEFAULT 'center'`,
      `CREATE TABLE IF NOT EXISTS canvas_drawings (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        board_id TEXT,
        points TEXT NOT NULL DEFAULT '[]',
        color TEXT NOT NULL DEFAULT '#334155',
        width REAL NOT NULL DEFAULT 2,
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        deleted_at INTEGER
      )`,
      `CREATE INDEX IF NOT EXISTS idx_canvas_drawings_board ON canvas_drawings(board_id)`
    ]
  },
  {
    // Rich (inline-formatted) node text, stored as TipTap HTML; `text` stays the plain fallback.
    id: '0017_canvas_node_content',
    statements: [`ALTER TABLE canvas_nodes ADD COLUMN content TEXT NOT NULL DEFAULT ''`]
  },
  {
    // Per-project bookmarks (saved web/SharePoint links).
    id: '0018_bookmarks',
    statements: [
      `CREATE TABLE IF NOT EXISTS bookmarks (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        title TEXT NOT NULL DEFAULT '',
        url TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        deleted_at INTEGER
      )`,
      `CREATE INDEX IF NOT EXISTS idx_bookmarks_project ON bookmarks(project_id)`
    ]
  },
  {
    // Per-project hosted git provider (Bitbucket or GitHub). Backfill existing repo mappings to
    // 'bitbucket' so current projects keep their Pull Requests / clone behavior.
    id: '0019_git_provider',
    statements: [
      `ALTER TABLE projects ADD COLUMN git_provider TEXT`,
      `UPDATE projects SET git_provider = 'bitbucket' WHERE bitbucket_namespace IS NOT NULL AND bitbucket_repo IS NOT NULL`
    ]
  },
  {
    // Board type: existing boards are free-form 'standard'; 'mindmap' is the new auto-laid-out type.
    id: '0020_board_type',
    statements: [`ALTER TABLE boards ADD COLUMN type TEXT NOT NULL DEFAULT 'standard'`]
  },
  {
    id: '0021_task_assigned_to',
    statements: [`ALTER TABLE tasks ADD COLUMN assigned_to TEXT NOT NULL DEFAULT ''`]
  }
]

export function runMigrations(): void {
  const db = getSqlite()
  db.exec(
    `CREATE TABLE IF NOT EXISTS _migrations (
      id TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    )`
  )

  const isApplied = db.prepare('SELECT 1 FROM _migrations WHERE id = ?')
  const markApplied = db.prepare('INSERT INTO _migrations (id, applied_at) VALUES (?, ?)')

  for (const migration of MIGRATIONS) {
    if (isApplied.get(migration.id)) continue
    const apply = db.transaction(() => {
      for (const stmt of migration.statements) db.exec(stmt)
      markApplied.run(migration.id, Date.now())
    })
    apply()
  }
}
