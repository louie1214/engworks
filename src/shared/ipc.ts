import type {
  BillingCode,
  BillingCodeCreateInput,
  BillingCodeUpdateInput,
  Board,
  CanvasNode,
  CanvasEdge,
  CanvasDrawing,
  CanvasDrawingCreateInput,
  CanvasNodeCreateInput,
  CanvasNodeUpdateInput,
  UpdateStatus,
  Document,
  DocumentFolder,
  Note,
  NoteCreateInput,
  NoteUpdateInput,
  Bookmark,
  BookmarkCreateInput,
  BookmarkUpdateInput,
  DashboardData,
  DashboardRange,
  Project,
  ProjectCreateInput,
  ProjectGroup,
  ProjectGroupCreateInput,
  ProjectGroupUpdateInput,
  ProjectUpdateInput,
  Task,
  TaskCreateInput,
  TaskUpdateInput,
  TimeEntry,
  TimeEntryAddInput,
  TimeEntrySetInput,
  GitStatus,
  GitCommit,
  GitGraphCommit,
  GitCommitDetail,
  GitCloneResult,
  GitResetMode,
  GitResult,
  GitStash,
  IntegrationConfig,
  IntegrationsPublic,
  IntegrationService,
  ConnectionResult,
  JiraIssue,
  JiraIssueDetail,
  JiraTransition,
  JiraComment,
  JiraIssueType,
  JiraCreateResult,
  BitbucketPr,
  BitbucketPrDetail,
  BitbucketCreatePrInput
} from './models'

/** IPC channel names. Keep in sync with handlers (main) and the preload bridge. */
export const IPC = {
  projectsList: 'projects:list',
  projectsCreate: 'projects:create',
  projectsUpdate: 'projects:update',
  projectsDelete: 'projects:delete',
  projectsReorder: 'projects:reorder',

  projectGroupsList: 'projectGroups:list',
  projectGroupsCreate: 'projectGroups:create',
  projectGroupsUpdate: 'projectGroups:update',
  projectGroupsDelete: 'projectGroups:delete',
  projectGroupsReorder: 'projectGroups:reorder',

  tasksList: 'tasks:list',
  tasksCreate: 'tasks:create',
  tasksUpdate: 'tasks:update',
  tasksDelete: 'tasks:delete',
  tasksReorder: 'tasks:reorder',

  notesList: 'notes:list',
  notesCreate: 'notes:create',
  notesUpdate: 'notes:update',
  notesDelete: 'notes:delete',
  notesReorder: 'notes:reorder',
  dashboardGet: 'dashboard:get',
  bookmarksList: 'bookmarks:list',
  bookmarksCreate: 'bookmarks:create',
  bookmarksUpdate: 'bookmarks:update',
  bookmarksDelete: 'bookmarks:delete',
  bookmarksReorder: 'bookmarks:reorder',

  documentsList: 'documents:list',
  documentsImport: 'documents:import',
  documentsImportPaths: 'documents:importPaths',
  documentsOpen: 'documents:open',
  documentsRevealFolder: 'documents:revealFolder',
  documentsDelete: 'documents:delete',
  documentsMove: 'documents:move',
  documentsRename: 'documents:rename',
  documentFoldersList: 'documentFolders:list',
  documentFoldersCreate: 'documentFolders:create',
  documentFoldersRename: 'documentFolders:rename',
  documentFoldersMove: 'documentFolders:move',
  documentFoldersDelete: 'documentFolders:delete',

  billingCodesListAll: 'billingCodes:listAll',
  billingCodesListByProject: 'billingCodes:listByProject',
  billingCodesCreate: 'billingCodes:create',
  billingCodesUpdate: 'billingCodes:update',
  billingCodesDelete: 'billingCodes:delete',

  timeEntriesListRange: 'timeEntries:listRange',
  timeEntriesSet: 'timeEntries:set',
  timeEntriesAdd: 'timeEntries:add',

  exportCsv: 'export:csv',

  updateStatus: 'update:status',
  updateInstall: 'update:install',
  updateCheck: 'update:check',
  updateDownload: 'update:download',

  canvasListBoards: 'canvas:listBoards',
  canvasEnsureBoards: 'canvas:ensureBoards',
  canvasCreateBoard: 'canvas:createBoard',
  canvasRenameBoard: 'canvas:renameBoard',
  canvasDeleteBoard: 'canvas:deleteBoard',
  canvasNodes: 'canvas:nodes',
  canvasEdges: 'canvas:edges',
  canvasCreateNode: 'canvas:createNode',
  canvasUpdateNode: 'canvas:updateNode',
  canvasDeleteNode: 'canvas:deleteNode',
  canvasCreateEdge: 'canvas:createEdge',
  canvasDeleteEdge: 'canvas:deleteEdge',
  canvasDrawings: 'canvas:drawings',
  canvasCreateDrawing: 'canvas:createDrawing',
  canvasDeleteDrawing: 'canvas:deleteDrawing',
  canvasReplaceBoard: 'canvas:replaceBoard',

  gitPickFolder: 'git:pickFolder',
  gitClone: 'git:clone',
  gitIsRepo: 'git:isRepo',
  gitStatus: 'git:status',
  gitLog: 'git:log',
  gitGraph: 'git:graph',
  gitStage: 'git:stage',
  gitUnstage: 'git:unstage',
  gitCommit: 'git:commit',
  gitFetch: 'git:fetch',
  gitPull: 'git:pull',
  gitPush: 'git:push',
  gitPublishBranch: 'git:publishBranch',
  gitCheckout: 'git:checkout',
  gitCheckoutRemote: 'git:checkoutRemote',
  gitCreateBranch: 'git:createBranch',
  gitDeleteBranch: 'git:deleteBranch',
  gitCommitDetail: 'git:commitDetail',
  gitFileDiff: 'git:fileDiff',
  gitWorkingDiff: 'git:workingDiff',
  gitReset: 'git:reset',
  gitDiscardFile: 'git:discardFile',
  gitStashPush: 'git:stashPush',
  gitStashList: 'git:stashList',
  gitStashApply: 'git:stashApply',
  gitStashDrop: 'git:stashDrop',

  sysOpenEditor: 'sys:openEditor',
  sysRevealFolder: 'sys:revealFolder',
  sysOpenTerminal: 'sys:openTerminal',

  integrationsGetConfig: 'integrations:getConfig',
  integrationsSaveConfig: 'integrations:saveConfig',
  integrationsClearConfig: 'integrations:clearConfig',
  integrationsTest: 'integrations:test',
  jiraMyIssues: 'integrations:jiraMyIssues',
  jiraIssueDetail: 'integrations:jiraIssueDetail',
  jiraTransitions: 'integrations:jiraTransitions',
  jiraTransition: 'integrations:jiraTransition',
  jiraComments: 'integrations:jiraComments',
  jiraAddComment: 'integrations:jiraAddComment',
  jiraProjectIssueTypes: 'integrations:jiraProjectIssueTypes',
  jiraCreateIssue: 'integrations:jiraCreateIssue',
  bitbucketPrs: 'integrations:bitbucketPrs',
  bitbucketPrDetail: 'integrations:bitbucketPrDetail',
  bitbucketPrDiff: 'integrations:bitbucketPrDiff',
  bitbucketBranches: 'integrations:bitbucketBranches',
  bitbucketCreatePr: 'integrations:bitbucketCreatePr',
  bitbucketApprovePr: 'integrations:bitbucketApprovePr',
  bitbucketMergePr: 'integrations:bitbucketMergePr'
} as const

/**
 * The typed surface exposed to the renderer as `window.api`.
 * The renderer imports this type only; the implementation lives in preload.
 */
export interface Api {
  projects: {
    list(): Promise<Project[]>
    create(input: ProjectCreateInput): Promise<Project>
    update(id: string, patch: ProjectUpdateInput): Promise<Project | null>
    delete(id: string): Promise<void>
    reorder(ids: string[]): Promise<void>
  }
  projectGroups: {
    list(): Promise<ProjectGroup[]>
    create(input: ProjectGroupCreateInput): Promise<ProjectGroup>
    update(id: string, patch: ProjectGroupUpdateInput): Promise<ProjectGroup | null>
    delete(id: string): Promise<void>
    reorder(ids: string[]): Promise<void>
  }
  tasks: {
    list(projectId: string): Promise<Task[]>
    create(input: TaskCreateInput): Promise<Task>
    update(id: string, patch: TaskUpdateInput): Promise<Task | null>
    delete(id: string): Promise<void>
    reorder(ids: string[]): Promise<void>
  }
  notes: {
    list(projectId: string): Promise<Note[]>
    create(input: NoteCreateInput): Promise<Note>
    update(id: string, patch: NoteUpdateInput): Promise<Note | null>
    delete(id: string): Promise<void>
    reorder(ids: string[]): Promise<void>
  }
  dashboard: {
    get(range: DashboardRange): Promise<DashboardData>
  }
  bookmarks: {
    list(projectId: string): Promise<Bookmark[]>
    create(input: BookmarkCreateInput): Promise<Bookmark>
    update(id: string, patch: BookmarkUpdateInput): Promise<Bookmark | null>
    delete(id: string): Promise<void>
    reorder(ids: string[]): Promise<void>
  }
  documents: {
    list(projectId: string): Promise<Document[]>
    /** Opens a native file picker and imports the chosen files into `folderId` (null = root). */
    import(projectId: string, folderId?: string | null): Promise<Document[]>
    /** Imports files by absolute path (e.g. from a drag-and-drop) into `folderId` (null = root). */
    importPaths(projectId: string, paths: string[], folderId?: string | null): Promise<Document[]>
    /** Opens the document with the OS default handler. Returns an error string, or '' on success. */
    open(id: string): Promise<string>
    /** Opens the project's document folder in the OS file manager. Returns an error string, or '' on success. */
    revealFolder(projectId: string): Promise<string>
    delete(id: string): Promise<void>
    /** Move a document to a folder (folderId null = project document root). */
    move(id: string, folderId: string | null): Promise<void>
    /** Rename a document's file on disk + in the DB (extension preserved if omitted). */
    rename(id: string, name: string): Promise<void>
  }
  documentFolders: {
    list(projectId: string): Promise<DocumentFolder[]>
    create(projectId: string, name: string, parentId: string | null): Promise<DocumentFolder>
    rename(id: string, name: string): Promise<void>
    /** Move a folder under a new parent (null = top level); no-ops on cycles. */
    move(id: string, parentId: string | null): Promise<void>
    /** Delete a folder; its files and subfolders move up to the folder's parent. */
    delete(id: string): Promise<void>
  }
  /** Resolve the absolute path of a dropped File (Electron webUtils). Pass a DOM File. */
  getPathForFile(file: unknown): string
  updates: {
    /** Subscribe to auto-update status; returns an unsubscribe function. */
    onStatus(cb: (status: UpdateStatus) => void): () => void
    /** Start downloading an available update (user-initiated). */
    download(): Promise<void>
    /** Quit and install a downloaded update. */
    install(): Promise<void>
    /** Manually trigger an update check. */
    check(): Promise<void>
  }
  billingCodes: {
    listAll(): Promise<BillingCode[]>
    listByProject(projectId: string): Promise<BillingCode[]>
    create(input: BillingCodeCreateInput): Promise<BillingCode>
    update(id: string, patch: BillingCodeUpdateInput): Promise<BillingCode | null>
    delete(id: string): Promise<void>
  }
  timeEntries: {
    listRange(startDate: string, endDate: string): Promise<TimeEntry[]>
    set(input: TimeEntrySetInput): Promise<TimeEntry | null>
    add(input: TimeEntryAddInput): Promise<TimeEntry | null>
  }
  /** Save arbitrary text to a file the user picks. Returns the path written, or '' if cancelled. */
  exportCsv(defaultName: string, content: string): Promise<string>
  canvas: {
    listBoards(projectId: string): Promise<Board[]>
    ensureBoards(projectId: string): Promise<Board[]>
    createBoard(projectId: string, name: string): Promise<Board>
    renameBoard(id: string, name: string): Promise<void>
    deleteBoard(id: string): Promise<void>
    nodes(boardId: string): Promise<CanvasNode[]>
    edges(boardId: string): Promise<CanvasEdge[]>
    createNode(input: CanvasNodeCreateInput): Promise<CanvasNode>
    updateNode(id: string, patch: CanvasNodeUpdateInput): Promise<void>
    deleteNode(id: string): Promise<void>
    createEdge(projectId: string, boardId: string, fromNodeId: string, toNodeId: string): Promise<CanvasEdge>
    deleteEdge(id: string): Promise<void>
    drawings(boardId: string): Promise<CanvasDrawing[]>
    createDrawing(input: CanvasDrawingCreateInput): Promise<CanvasDrawing>
    deleteDrawing(id: string): Promise<void>
    replaceBoard(
      boardId: string,
      nodes: CanvasNode[],
      edges: CanvasEdge[],
      drawings: CanvasDrawing[]
    ): Promise<void>
  }
  git: {
    /** Open a folder picker; returns the chosen absolute path, or null if cancelled. */
    pickFolder(): Promise<string | null>
    /** Clone `url` into a new folder under `parentDir`. */
    clone(url: string, parentDir: string): Promise<GitCloneResult>
    isRepo(path: string): Promise<boolean>
    status(path: string): Promise<GitStatus>
    log(path: string, limit?: number): Promise<GitCommit[]>
    graph(path: string, limit?: number): Promise<GitGraphCommit[]>
    stage(path: string, files: string[]): Promise<GitResult>
    unstage(path: string, files: string[]): Promise<GitResult>
    commit(path: string, message: string): Promise<GitResult>
    fetch(path: string): Promise<GitResult>
    pull(path: string): Promise<GitResult>
    push(path: string): Promise<GitResult>
    publishBranch(path: string, remote: string, branch: string): Promise<GitResult>
    checkout(path: string, branch: string): Promise<GitResult>
    checkoutRemote(path: string, remoteRef: string): Promise<GitResult>
    createBranch(path: string, name: string): Promise<GitResult>
    deleteBranch(path: string, name: string): Promise<GitResult>
    commitDetail(path: string, hash: string): Promise<GitCommitDetail | null>
    fileDiff(path: string, hash: string, file: string): Promise<string>
    workingDiff(path: string, file: string, staged: boolean, untracked: boolean): Promise<string>
    reset(path: string, hash: string, mode: GitResetMode): Promise<GitResult>
    discardFile(path: string, file: string, untracked: boolean): Promise<GitResult>
    stashPush(path: string, message: string): Promise<GitResult>
    stashList(path: string): Promise<GitStash[]>
    stashApply(path: string, index: number, pop: boolean): Promise<GitResult>
    stashDrop(path: string, index: number): Promise<GitResult>
  }
  system: {
    openInEditor(path: string): Promise<GitResult>
    revealFolder(path: string): Promise<GitResult>
    openTerminal(path: string): Promise<GitResult>
  }
  integrations: {
    getConfig(): Promise<IntegrationsPublic>
    saveConfig(service: IntegrationService, config: IntegrationConfig): Promise<void>
    clearConfig(service: IntegrationService): Promise<void>
    test(service: IntegrationService): Promise<ConnectionResult>
    jiraIssues(projectKey?: string | null): Promise<JiraIssue[]>
    jiraIssueDetail(key: string): Promise<JiraIssueDetail>
    jiraTransitions(key: string): Promise<JiraTransition[]>
    jiraTransition(key: string, transitionId: string): Promise<ConnectionResult>
    jiraComments(key: string): Promise<JiraComment[]>
    jiraAddComment(key: string, body: string): Promise<ConnectionResult>
    jiraProjectIssueTypes(projectKey: string): Promise<JiraIssueType[]>
    jiraCreateIssue(
      projectKey: string,
      input: { summary: string; description: string; issueTypeId: string; assignToMe?: boolean }
    ): Promise<JiraCreateResult>
    bitbucketPrs(namespace: string, slug: string): Promise<BitbucketPr[]>
    bitbucketPrDetail(namespace: string, slug: string, id: number): Promise<BitbucketPrDetail>
    bitbucketPrDiff(namespace: string, slug: string, id: number): Promise<string>
    bitbucketBranches(namespace: string, slug: string): Promise<string[]>
    bitbucketCreatePr(namespace: string, slug: string, input: BitbucketCreatePrInput): Promise<ConnectionResult>
    bitbucketApprovePr(namespace: string, slug: string, id: number): Promise<ConnectionResult>
    bitbucketMergePr(namespace: string, slug: string, id: number, version: number | null): Promise<ConnectionResult>
  }
}
