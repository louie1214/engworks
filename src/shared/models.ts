// Domain models shared across the main and renderer processes.
// These mirror the DB schema but are the transport shape used over IPC.

export type TaskStatus = 'todo' | 'in_progress' | 'done'

/** 0 = none, 1 = low, 2 = medium, 3 = high */
export type TaskPriority = 0 | 1 | 2 | 3

export interface ProjectGroup {
  id: string
  name: string
  color: string
  icon: string
  sortOrder: number
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface Project {
  id: string
  name: string
  description: string
  color: string
  isDevProject: boolean
  archived: boolean
  groupId: string | null
  /** Absolute path to a linked local git repo (dev projects only). Null = not linked. */
  repoPath: string | null
  /** Jira project key to scope this project's issues (e.g. "NET"). Null = show all my issues. */
  jiraProjectKey: string | null
  /** Which hosted git provider this project uses for Pull Requests / clone URL. Null = none. */
  gitProvider: GitProvider | null
  /** Repo owner: Bitbucket workspace (Cloud) / project key (Server), or GitHub owner (user/org). */
  bitbucketNamespace: string | null
  /** Repo slug: Bitbucket repository slug or GitHub repository name. */
  bitbucketRepo: string | null
  sortOrder: number
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface Task {
  id: string
  projectId: string
  title: string
  description: string
  status: TaskStatus
  priority: TaskPriority
  dueDate: number | null
  jiraIssueKey: string | null
  assignedTo: string
  sortOrder: number
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface Note {
  id: string
  projectId: string
  parentId: string | null
  title: string
  contentJson: string
  sortOrder: number
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface Document {
  id: string
  projectId: string
  fileName: string
  relPath: string
  mimeType: string
  sizeBytes: number
  /** Null = at the project's document root; otherwise a DocumentFolder id. */
  folderId: string | null
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface DocumentFolder {
  id: string
  projectId: string
  /** Null = top-level folder; otherwise nests under another DocumentFolder. */
  parentId: string | null
  name: string
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface BillingCode {
  id: string
  projectId: string
  code: string
  label: string
  archived: boolean
  sortOrder: number
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface TimeEntry {
  id: string
  projectId: string
  billingCodeId: string
  /** Local calendar day, 'YYYY-MM-DD'. */
  date: string
  hours: number
  note: string
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

// ---- Input payloads ----

export interface ProjectCreateInput {
  name: string
  description?: string
  color?: string
  isDevProject?: boolean
}

export type ProjectUpdateInput = Partial<
  Pick<
    Project,
    | 'name'
    | 'description'
    | 'color'
    | 'isDevProject'
    | 'archived'
    | 'groupId'
    | 'repoPath'
    | 'jiraProjectKey'
    | 'gitProvider'
    | 'bitbucketNamespace'
    | 'bitbucketRepo'
    | 'sortOrder'
  >
>

// ---- App updates ----

export type UpdateStatus =
  | { state: 'none' }
  | { state: 'available'; version: string }
  | { state: 'downloading'; percent: number }
  | { state: 'ready'; version: string }
  | { state: 'error'; message: string }

// ---- Board (mindmap canvas) ----

export type CanvasShape = 'rect' | 'rounded' | 'diamond' | 'ellipse' | 'parallelogram' | 'text'
export type CanvasAlign = 'left' | 'center' | 'right'
export interface CanvasPoint {
  x: number
  y: number
}

export type BoardType = 'standard' | 'mindmap'
export interface Board {
  id: string
  projectId: string
  name: string
  type: BoardType
  sortOrder: number
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface CanvasNode {
  id: string
  projectId: string
  boardId: string | null
  text: string
  /** Rich node text as TipTap HTML (inline formatting). Empty = render plain `text`. */
  content: string
  x: number
  y: number
  width: number
  height: number
  shape: CanvasShape
  color: string
  fontSize: number
  bold: boolean
  italic: boolean
  align: CanvasAlign
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}
export interface CanvasDrawing {
  id: string
  projectId: string
  boardId: string | null
  points: CanvasPoint[]
  color: string
  width: number
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}
export interface CanvasDrawingCreateInput {
  projectId: string
  boardId: string
  points: CanvasPoint[]
  color?: string
  width?: number
}

export interface CanvasEdge {
  id: string
  projectId: string
  boardId: string | null
  fromNodeId: string
  toNodeId: string
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface CanvasNodeCreateInput {
  projectId: string
  boardId: string
  text?: string
  content?: string
  x: number
  y: number
  width?: number
  height?: number
  shape?: CanvasShape
  color?: string
  fontSize?: number
  bold?: boolean
  italic?: boolean
  align?: CanvasAlign
}

export type CanvasNodeUpdateInput = Partial<
  Pick<
    CanvasNode,
    | 'text'
    | 'content'
    | 'x'
    | 'y'
    | 'width'
    | 'height'
    | 'shape'
    | 'color'
    | 'fontSize'
    | 'bold'
    | 'italic'
    | 'align'
  >
>

// ---- Git ----

export interface GitFile {
  path: string
  /** Porcelain index (staged) status char, e.g. 'M', 'A', 'D', 'R', '?', ' '. */
  index: string
  /** Porcelain work-tree (unstaged) status char. */
  workTree: string
  staged: boolean
  unstaged: boolean
  untracked: boolean
}

export interface GitRemote {
  name: string
  url: string
}

export interface GitStatus {
  branch: string
  upstream: string | null
  ahead: number
  behind: number
  files: GitFile[]
  remotes: GitRemote[]
  branches: string[]
  /** Remote-tracking branches, e.g. "origin/main" (excludes symbolic origin/HEAD). */
  remoteBranches: string[]
}

export interface GitCommit {
  hash: string
  shortHash: string
  author: string
  date: string
  subject: string
}

export interface GitResult {
  ok: boolean
  message: string
}

export interface GitCloneResult {
  ok: boolean
  message: string
  /** Absolute path of the cloned working directory on success. */
  path: string | null
}

export interface GitGraphCommit {
  hash: string
  shortHash: string
  parents: string[]
  author: string
  date: string
  subject: string
  /** Ref labels decorating this commit, e.g. "HEAD -> main", "origin/main", "tag: v1.0". */
  refs: string[]
}

export interface GitDiffFile {
  path: string
  additions: number
  deletions: number
}

export interface GitCommitDetail {
  hash: string
  shortHash: string
  author: string
  email: string
  date: string
  subject: string
  body: string
  parents: string[]
  files: GitDiffFile[]
}

export type GitResetMode = 'soft' | 'mixed' | 'hard'

export interface GitStash {
  index: number
  message: string
}

// ---- Integrations (Jira / Bitbucket) ----

export type IntegrationType = 'cloud' | 'server'
export type IntegrationService = 'jira' | 'bitbucket' | 'github'
/** Hosted git provider used for a project's Pull Requests + clone URL. */
export type GitProvider = 'bitbucket' | 'github'

/** Full config incl. token — only ever lives in the main process / secure storage. */
export interface IntegrationConfig {
  type: IntegrationType
  /** Base URL. Jira: site root (…/atlassian.net or self-hosted). Bitbucket Server: host root. Ignored for Bitbucket Cloud. */
  baseUrl: string
  /** Email (Cloud Basic auth) or username. Unused for Server (Bearer). */
  username: string
  token: string
  /** Allow self-signed / internal-CA TLS (self-hosted). */
  insecureTLS: boolean
}

/** Token-free view sent to the renderer. */
export interface IntegrationPublicConfig {
  configured: boolean
  type: IntegrationType
  baseUrl: string
  username: string
  insecureTLS: boolean
}

export interface IntegrationsPublic {
  jira: IntegrationPublicConfig | null
  bitbucket: IntegrationPublicConfig | null
  github: IntegrationPublicConfig | null
}

export interface JiraIssue {
  key: string
  summary: string
  status: string
  type: string
  priority: string
  url: string
}

export interface BitbucketPr {
  id: number
  title: string
  author: string
  source: string
  target: string
  url: string
}

export interface JiraIssueDetail {
  key: string
  summary: string
  status: string
  type: string
  priority: string
  assignee: string
  reporter: string
  description: string
  url: string
}

export interface BitbucketReviewer {
  name: string
  approved: boolean
}

export interface BitbucketPrDetail {
  id: number
  title: string
  description: string
  author: string
  source: string
  target: string
  state: string
  reviewers: BitbucketReviewer[]
  url: string
  /** Server/DC PR version, needed for later merge/approve calls. */
  version: number | null
}

export interface ConnectionResult {
  ok: boolean
  message: string
}

export interface JiraTransition {
  id: string
  name: string
}

export interface JiraComment {
  id: string
  author: string
  body: string
  created: string
}

export interface JiraIssueType {
  id: string
  name: string
}

export interface JiraCreateResult {
  ok: boolean
  message: string
  key: string | null
}

export interface BitbucketCreatePrInput {
  title: string
  source: string
  target: string
  description: string
}

export interface ProjectGroupCreateInput {
  name: string
  color?: string
  icon?: string
}

export type ProjectGroupUpdateInput = Partial<
  Pick<ProjectGroup, 'name' | 'color' | 'icon' | 'sortOrder'>
>

export interface TaskCreateInput {
  projectId: string
  title: string
  description?: string
  status?: TaskStatus
  priority?: TaskPriority
  dueDate?: number | null
  jiraIssueKey?: string | null
  assignedTo?: string
}

export type TaskUpdateInput = Partial<
  Pick<
    Task,
    'title' | 'description' | 'status' | 'priority' | 'dueDate' | 'jiraIssueKey' | 'assignedTo' | 'sortOrder'
  >
>

export interface NoteCreateInput {
  projectId: string
  parentId?: string | null
  title?: string
  contentJson?: string
}

export type NoteUpdateInput = Partial<Pick<Note, 'title' | 'contentJson' | 'parentId' | 'sortOrder'>>

export interface DashboardTask {
  id: string
  title: string
  status: TaskStatus
  priority: TaskPriority
  dueDate: number | null
  projectId: string
  projectName: string
  projectColor: string
  reason: 'overdue' | 'dueSoon' | 'inProgress'
}
export interface DashboardProjectSummary {
  id: string
  name: string
  color: string
  isDevProject: boolean
  todo: number
  inProgress: number
  done: number
}
export interface DashboardActivity {
  type: 'task' | 'note' | 'document' | 'bookmark'
  id: string
  title: string
  projectId: string
  projectName: string
  projectColor: string
  updatedAt: number
}
export interface DashboardJiraLink {
  taskId: string
  projectId: string
  projectName: string
}
export interface DashboardData {
  projectCount: number
  openTaskCount: number
  overdueCount: number
  dueSoonCount: number
  weekHours: number
  attention: DashboardTask[]
  projects: DashboardProjectSummary[]
  recent: DashboardActivity[]
  /** Jira issue key -> the local task it's linked to (for dashboard click-through). */
  jiraLinks: Record<string, DashboardJiraLink>
}
/** Client-computed date context (local time / week boundaries) passed to the dashboard query. */
export interface DashboardRange {
  todayStart: number
  weekStart: string
  weekEnd: string
}

export interface Bookmark {
  id: string
  projectId: string
  title: string
  url: string
  description: string
  sortOrder: number
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}
export interface BookmarkCreateInput {
  projectId: string
  title?: string
  url: string
  description?: string
}
export type BookmarkUpdateInput = Partial<Pick<Bookmark, 'title' | 'url' | 'description' | 'sortOrder'>>

export interface BillingCodeCreateInput {
  projectId: string
  code: string
  label?: string
}

export type BillingCodeUpdateInput = Partial<
  Pick<BillingCode, 'code' | 'label' | 'archived' | 'sortOrder'>
>

export interface TimeEntrySetInput {
  billingCodeId: string
  projectId: string
  date: string
  hours: number
  note?: string
}

export interface TimeEntryAddInput {
  billingCodeId: string
  projectId: string
  date: string
  /** Hours to add to the current cell value (may push it to 0, which clears it). */
  deltaHours: number
}
