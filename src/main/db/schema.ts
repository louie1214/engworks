import { sql } from 'drizzle-orm'
import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * Sync-ready conventions (see plan): every table has a UUID text primary key,
 * `created_at`/`updated_at` epoch-ms integers, and a nullable `deleted_at` soft-delete marker.
 * A future sync layer can use these for change tracking / last-writer-wins without a rewrite.
 */
const timestamps = {
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updatedAt: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  deletedAt: integer('deleted_at')
}

/** Named, collapsible groups for organizing projects in the sidebar. */
export const projectGroups = sqliteTable('project_groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  color: text('color').notNull().default('#64748b'),
  icon: text('icon').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  ...timestamps
})

export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  color: text('color').notNull().default('#6366f1'),
  isDevProject: integer('is_dev_project', { mode: 'boolean' }).notNull().default(false),
  archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
  // Null = ungrouped. References project_groups.id (not enforced via FK on ALTER).
  groupId: text('group_id'),
  // Absolute path to a linked local git repo (dev projects). Null = not linked.
  repoPath: text('repo_path'),
  // Integration mapping (Phase 3).
  jiraProjectKey: text('jira_project_key'),
  // Hosted git provider for this project: 'bitbucket' | 'github' | null.
  gitProvider: text('git_provider'),
  // Repo owner/namespace + slug/name (generic across providers; column names are historical).
  bitbucketNamespace: text('bitbucket_namespace'),
  bitbucketRepo: text('bitbucket_repo'),
  sortOrder: integer('sort_order').notNull().default(0),
  ...timestamps
})

export const tasks = sqliteTable('tasks', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => projects.id),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  // 'todo' | 'in_progress' | 'done'
  status: text('status').notNull().default('todo'),
  // 0 = none, 1 = low, 2 = medium, 3 = high
  priority: integer('priority').notNull().default(0),
  dueDate: integer('due_date'),
  // Linked Jira issue key (e.g. "NET-123"). Null = not linked.
  jiraIssueKey: text('jira_issue_key'),
  // Free-text assignee for the user's own reference (not integrated with anything).
  assignedTo: text('assigned_to').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  ...timestamps
})

export const notes = sqliteTable('notes', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => projects.id),
  // Self-reference for nested sub-notes (OneNote-style). Null = top level.
  parentId: text('parent_id'),
  title: text('title').notNull().default('Untitled note'),
  // Serialized TipTap/ProseMirror JSON document.
  contentJson: text('content_json').notNull().default('{}'),
  // Manual ordering among siblings.
  sortOrder: integer('sort_order').notNull().default(0),
  ...timestamps
})

/** Folders for organizing a project's documents. The tree is mirrored on disk (see documentStorage). */
export const documentFolders = sqliteTable('document_folders', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull(),
  // Null = a top-level folder at the project's document root. Otherwise nests under another folder.
  parentId: text('parent_id'),
  name: text('name').notNull(),
  // Filesystem-safe directory segment for this folder, unique among its siblings on disk.
  diskName: text('disk_name').notNull().default(''),
  ...timestamps
})

/** Per-project saved links (web pages, SharePoint, etc.). */
export const bookmarks = sqliteTable('bookmarks', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => projects.id),
  title: text('title').notNull().default(''),
  url: text('url').notNull().default(''),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  ...timestamps
})

export const documents = sqliteTable('documents', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => projects.id),
  fileName: text('file_name').notNull(),
  // Path relative to the app-managed documents root under userData.
  relPath: text('rel_path').notNull(),
  mimeType: text('mime_type').notNull().default(''),
  sizeBytes: integer('size_bytes').notNull().default(0),
  // Null = at the project's document root. Otherwise references document_folders.id (logical only).
  folderId: text('folder_id'),
  ...timestamps
})

/** Billing/project codes assigned per project, used to categorize logged time. */
export const billingCodes = sqliteTable('billing_codes', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => projects.id),
  code: text('code').notNull(),
  label: text('label').notNull().default(''),
  archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  ...timestamps
})

/** Hours logged against a billing code on a given day (grain: one row per code per date). */
export const timeEntries = sqliteTable('time_entries', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => projects.id),
  billingCodeId: text('billing_code_id')
    .notNull()
    .references(() => billingCodes.id),
  // Local calendar day as 'YYYY-MM-DD' (sorts lexicographically, TZ-free).
  date: text('date').notNull(),
  hours: real('hours').notNull().default(0),
  note: text('note').notNull().default(''),
  ...timestamps
})

/** A named board (canvas) within a project; a project can have several. */
export const boards = sqliteTable('boards', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => projects.id),
  name: text('name').notNull().default('Board'),
  // 'standard' (free-form canvas) | 'mindmap' (auto-laid-out hierarchy).
  type: text('type').notNull().default('standard'),
  sortOrder: integer('sort_order').notNull().default(0),
  ...timestamps
})

/** A node on a project's brainstorming/mindmap board. */
export const canvasNodes = sqliteTable('canvas_nodes', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => projects.id),
  boardId: text('board_id'),
  text: text('text').notNull().default(''),
  // Rich node text as TipTap HTML (inline formatting). Empty = fall back to plain `text`.
  content: text('content').notNull().default(''),
  x: real('x').notNull().default(0),
  y: real('y').notNull().default(0),
  width: real('width').notNull().default(180),
  height: real('height').notNull().default(64),
  // 'rect' | 'rounded' | 'diamond' | 'ellipse' | 'parallelogram' | 'text' (borderless text box)
  shape: text('shape').notNull().default('rounded'),
  color: text('color').notNull().default('#6366f1'),
  // Text formatting.
  fontSize: real('font_size').notNull().default(14),
  bold: integer('bold', { mode: 'boolean' }).notNull().default(false),
  italic: integer('italic', { mode: 'boolean' }).notNull().default(false),
  align: text('align').notNull().default('center'),
  ...timestamps
})

/** Freehand pen strokes drawn on a board. `points` is a JSON array of {x,y} world coordinates. */
export const canvasDrawings = sqliteTable('canvas_drawings', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => projects.id),
  boardId: text('board_id'),
  points: text('points').notNull().default('[]'),
  color: text('color').notNull().default('#334155'),
  width: real('width').notNull().default(2),
  ...timestamps
})

/** A connection between two board nodes. */
export const canvasEdges = sqliteTable('canvas_edges', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => projects.id),
  boardId: text('board_id'),
  fromNodeId: text('from_node_id').notNull(),
  toNodeId: text('to_node_id').notNull(),
  ...timestamps
})
