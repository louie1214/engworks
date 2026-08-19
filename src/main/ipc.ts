import { BrowserWindow, dialog, ipcMain } from 'electron'
import { writeFile } from 'fs/promises'
import { IPC } from '@shared/ipc'
import type {
  BillingCodeCreateInput,
  BillingCodeUpdateInput,
  BookmarkCreateInput,
  BookmarkUpdateInput,
  NoteCreateInput,
  NoteUpdateInput,
  ProjectCreateInput,
  ProjectGroupCreateInput,
  ProjectGroupUpdateInput,
  ProjectUpdateInput,
  TaskCreateInput,
  TaskUpdateInput,
  TimeEntryAddInput,
  TimeEntrySetInput
} from '@shared/models'
import {
  createProject,
  deleteProject,
  listProjects,
  reorderProjects,
  updateProject
} from './db/projects.repo'
import {
  createProjectGroup,
  deleteProjectGroup,
  listProjectGroups,
  reorderProjectGroups,
  updateProjectGroup
} from './db/projectGroups.repo'
import {
  createTask,
  deleteTask,
  listTasks,
  reorderTasks,
  updateTask
} from './db/tasks.repo'
import { createNote, deleteNote, listNotes, reorderNotes, updateNote } from './db/notes.repo'
import {
  createBookmark,
  deleteBookmark,
  listBookmarks,
  reorderBookmarks,
  updateBookmark
} from './db/bookmarks.repo'
import { getDashboard } from './db/dashboard.repo'
import { listDocuments } from './db/documents.repo'
import { listFolders } from './db/documentFolders.repo'
import {
  createFolder,
  deleteFolder,
  importDocument,
  moveDocument,
  moveFolder,
  openDocument,
  removeDocument,
  renameDocument,
  renameFolder,
  revealProjectDocuments
} from './services/documentStorage'
import {
  createBillingCode,
  deleteBillingCode,
  listAllBillingCodes,
  listBillingCodesByProject,
  updateBillingCode
} from './db/billingCodes.repo'
import { addTimeEntry, listTimeEntriesInRange, setTimeEntry } from './db/timeEntries.repo'
import * as canvas from './db/canvas.repo'
import * as git from './services/git'
import * as system from './services/system'
import * as integrations from './services/integrations'
import type {
  BitbucketCreatePrInput,
  CanvasDrawingCreateInput,
  CanvasNodeCreateInput,
  CanvasNodeUpdateInput,
  GitProvider,
  IntegrationConfig,
  IntegrationService
} from '@shared/models'

export function registerIpcHandlers(): void {
  // ---- Projects ----
  ipcMain.handle(IPC.projectsList, () => listProjects())
  ipcMain.handle(IPC.projectsCreate, (_e, input: ProjectCreateInput) => createProject(input))
  ipcMain.handle(IPC.projectsUpdate, (_e, id: string, patch: ProjectUpdateInput) =>
    updateProject(id, patch)
  )
  ipcMain.handle(IPC.projectsDelete, (_e, id: string) => deleteProject(id))
  ipcMain.handle(IPC.projectsReorder, (_e, ids: string[]) => reorderProjects(ids))

  // ---- Project groups ----
  ipcMain.handle(IPC.projectGroupsList, () => listProjectGroups())
  ipcMain.handle(IPC.projectGroupsCreate, (_e, input: ProjectGroupCreateInput) =>
    createProjectGroup(input)
  )
  ipcMain.handle(IPC.projectGroupsUpdate, (_e, id: string, patch: ProjectGroupUpdateInput) =>
    updateProjectGroup(id, patch)
  )
  ipcMain.handle(IPC.projectGroupsDelete, (_e, id: string) => deleteProjectGroup(id))
  ipcMain.handle(IPC.projectGroupsReorder, (_e, ids: string[]) => reorderProjectGroups(ids))

  // ---- Tasks ----
  ipcMain.handle(IPC.tasksList, (_e, projectId: string) => listTasks(projectId))
  ipcMain.handle(IPC.tasksCreate, (_e, input: TaskCreateInput) => createTask(input))
  ipcMain.handle(IPC.tasksUpdate, (_e, id: string, patch: TaskUpdateInput) => updateTask(id, patch))
  ipcMain.handle(IPC.tasksDelete, (_e, id: string) => deleteTask(id))
  ipcMain.handle(IPC.tasksReorder, (_e, ids: string[]) => reorderTasks(ids))

  // ---- Notes ----
  ipcMain.handle(IPC.notesList, (_e, projectId: string) => listNotes(projectId))
  ipcMain.handle(IPC.notesCreate, (_e, input: NoteCreateInput) => createNote(input))
  ipcMain.handle(IPC.notesUpdate, (_e, id: string, patch: NoteUpdateInput) => updateNote(id, patch))
  ipcMain.handle(IPC.notesDelete, (_e, id: string) => deleteNote(id))
  ipcMain.handle(IPC.notesReorder, (_e, ids: string[]) => reorderNotes(ids))

  // ---- Dashboard ----
  ipcMain.handle(IPC.dashboardGet, (_e, range: import('@shared/models').DashboardRange) =>
    getDashboard(range)
  )

  // ---- Bookmarks ----
  ipcMain.handle(IPC.bookmarksList, (_e, projectId: string) => listBookmarks(projectId))
  ipcMain.handle(IPC.bookmarksCreate, (_e, input: BookmarkCreateInput) => createBookmark(input))
  ipcMain.handle(IPC.bookmarksUpdate, (_e, id: string, patch: BookmarkUpdateInput) =>
    updateBookmark(id, patch)
  )
  ipcMain.handle(IPC.bookmarksDelete, (_e, id: string) => deleteBookmark(id))
  ipcMain.handle(IPC.bookmarksReorder, (_e, ids: string[]) => reorderBookmarks(ids))

  // ---- Documents ----
  ipcMain.handle(IPC.documentsList, (_e, projectId: string) => listDocuments(projectId))
  ipcMain.handle(IPC.documentsImport, async (e, projectId: string, folderId: string | null = null) => {
    const win = BrowserWindow.fromWebContents(e.sender) ?? undefined
    const result = await dialog.showOpenDialog(win!, {
      properties: ['openFile', 'multiSelections']
    })
    if (result.canceled) return []
    const imported = []
    for (const filePath of result.filePaths) {
      imported.push(await importDocument(projectId, filePath, folderId))
    }
    return imported
  })
  ipcMain.handle(
    IPC.documentsImportPaths,
    async (_e, projectId: string, paths: string[], folderId: string | null = null) => {
      const imported = []
      for (const filePath of paths) {
        try {
          imported.push(await importDocument(projectId, filePath, folderId))
        } catch {
          // Skip anything that can't be copied (e.g. a dropped folder).
        }
      }
      return imported
    }
  )
  ipcMain.handle(IPC.documentsOpen, (_e, id: string) => openDocument(id))
  ipcMain.handle(IPC.documentsRevealFolder, (_e, projectId: string) => revealProjectDocuments(projectId))
  ipcMain.handle(IPC.documentsDelete, (_e, id: string) => removeDocument(id))
  ipcMain.handle(IPC.documentsMove, (_e, id: string, folderId: string | null) => moveDocument(id, folderId))
  ipcMain.handle(IPC.documentsRename, (_e, id: string, name: string) => renameDocument(id, name))

  // ---- Document folders ----
  ipcMain.handle(IPC.documentFoldersList, (_e, projectId: string) => listFolders(projectId))
  ipcMain.handle(
    IPC.documentFoldersCreate,
    (_e, projectId: string, name: string, parentId: string | null) =>
      createFolder(projectId, name, parentId)
  )
  ipcMain.handle(IPC.documentFoldersRename, (_e, id: string, name: string) => renameFolder(id, name))
  ipcMain.handle(IPC.documentFoldersMove, (_e, id: string, parentId: string | null) =>
    moveFolder(id, parentId)
  )
  ipcMain.handle(IPC.documentFoldersDelete, (_e, id: string) => deleteFolder(id))

  // ---- Billing codes ----
  ipcMain.handle(IPC.billingCodesListAll, () => listAllBillingCodes())
  ipcMain.handle(IPC.billingCodesListByProject, (_e, projectId: string) =>
    listBillingCodesByProject(projectId)
  )
  ipcMain.handle(IPC.billingCodesCreate, (_e, input: BillingCodeCreateInput) =>
    createBillingCode(input)
  )
  ipcMain.handle(IPC.billingCodesUpdate, (_e, id: string, patch: BillingCodeUpdateInput) =>
    updateBillingCode(id, patch)
  )
  ipcMain.handle(IPC.billingCodesDelete, (_e, id: string) => deleteBillingCode(id))

  // ---- Time entries ----
  ipcMain.handle(IPC.timeEntriesListRange, (_e, start: string, end: string) =>
    listTimeEntriesInRange(start, end)
  )
  ipcMain.handle(IPC.timeEntriesSet, (_e, input: TimeEntrySetInput) => setTimeEntry(input))
  ipcMain.handle(IPC.timeEntriesAdd, (_e, input: TimeEntryAddInput) => addTimeEntry(input))

  // ---- Git ----
  ipcMain.handle(IPC.gitPickFolder, async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender) ?? undefined
    const result = await dialog.showOpenDialog(win!, { properties: ['openDirectory'] })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  ipcMain.handle(IPC.gitClone, (_e, url: string, parentDir: string) => git.clone(url, parentDir))
  ipcMain.handle(IPC.gitIsRepo, (_e, path: string) => git.isGitRepo(path))
  ipcMain.handle(IPC.gitStatus, (_e, path: string) => git.status(path))
  ipcMain.handle(IPC.gitLog, (_e, path: string, limit?: number) => git.log(path, limit))
  ipcMain.handle(IPC.gitGraph, (_e, path: string, limit?: number) => git.graph(path, limit))
  ipcMain.handle(IPC.gitStage, (_e, path: string, files: string[]) => git.stage(path, files))
  ipcMain.handle(IPC.gitUnstage, (_e, path: string, files: string[]) => git.unstage(path, files))
  ipcMain.handle(IPC.gitCommit, (_e, path: string, message: string) => git.commit(path, message))
  ipcMain.handle(IPC.gitFetch, (_e, path: string) => git.fetch(path))
  ipcMain.handle(IPC.gitPull, (_e, path: string) => git.pull(path))
  ipcMain.handle(IPC.gitPush, (_e, path: string) => git.push(path))
  ipcMain.handle(IPC.gitPublishBranch, (_e, path: string, remote: string, branch: string) =>
    git.publishBranch(path, remote, branch)
  )
  ipcMain.handle(IPC.gitCheckout, (_e, path: string, branch: string) => git.checkout(path, branch))
  ipcMain.handle(IPC.gitCheckoutRemote, (_e, path: string, remoteRef: string) =>
    git.checkoutRemote(path, remoteRef)
  )
  ipcMain.handle(IPC.gitCreateBranch, (_e, path: string, name: string) => git.createBranch(path, name))
  ipcMain.handle(IPC.gitDeleteBranch, (_e, path: string, name: string) => git.deleteBranch(path, name))
  ipcMain.handle(IPC.gitCommitDetail, (_e, path: string, hash: string) => git.commitDetail(path, hash))
  ipcMain.handle(IPC.gitFileDiff, (_e, path: string, hash: string, file: string) =>
    git.fileDiff(path, hash, file)
  )
  ipcMain.handle(IPC.gitWorkingDiff, (_e, path: string, file: string, staged: boolean, untracked: boolean) =>
    git.workingDiff(path, file, staged, untracked)
  )
  ipcMain.handle(IPC.gitReset, (_e, path: string, hash: string, mode: 'soft' | 'mixed' | 'hard') =>
    git.resetTo(path, hash, mode)
  )
  ipcMain.handle(IPC.gitDiscardFile, (_e, path: string, file: string, untracked: boolean) =>
    git.discardFile(path, file, untracked)
  )
  ipcMain.handle(IPC.gitStashPush, (_e, path: string, message: string) => git.stashPush(path, message))
  ipcMain.handle(IPC.gitStashList, (_e, path: string) => git.stashList(path))
  ipcMain.handle(IPC.gitStashApply, (_e, path: string, index: number, pop: boolean) =>
    git.stashApply(path, index, pop)
  )
  ipcMain.handle(IPC.gitStashDrop, (_e, path: string, index: number) => git.stashDrop(path, index))

  // ---- System / external tools ----
  ipcMain.handle(IPC.sysOpenEditor, (_e, path: string) => system.openInEditor(path))
  ipcMain.handle(IPC.sysRevealFolder, (_e, path: string) => system.revealFolder(path))
  ipcMain.handle(IPC.sysOpenTerminal, (_e, path: string) => system.openTerminal(path))

  // ---- Integrations (Jira / Bitbucket) ----
  ipcMain.handle(IPC.integrationsGetConfig, () => integrations.publicConfig())
  ipcMain.handle(IPC.integrationsSaveConfig, (_e, service: IntegrationService, config: IntegrationConfig) =>
    integrations.saveConfig(service, config)
  )
  ipcMain.handle(IPC.integrationsClearConfig, (_e, service: IntegrationService) =>
    integrations.removeConfig(service)
  )
  ipcMain.handle(IPC.integrationsTest, (_e, service: IntegrationService) =>
    integrations.testConnection(service)
  )
  ipcMain.handle(IPC.jiraMyIssues, (_e, projectKey?: string | null) =>
    integrations.jiraMyIssues(projectKey)
  )
  ipcMain.handle(IPC.jiraIssueDetail, (_e, key: string) => integrations.jiraIssueDetail(key))
  ipcMain.handle(IPC.jiraTransitions, (_e, key: string) => integrations.jiraTransitions(key))
  ipcMain.handle(IPC.jiraTransition, (_e, key: string, transitionId: string) =>
    integrations.jiraTransition(key, transitionId)
  )
  ipcMain.handle(IPC.jiraComments, (_e, key: string) => integrations.jiraComments(key))
  ipcMain.handle(IPC.jiraAddComment, (_e, key: string, body: string) =>
    integrations.jiraAddComment(key, body)
  )
  ipcMain.handle(IPC.jiraProjectIssueTypes, (_e, projectKey: string) =>
    integrations.jiraProjectIssueTypes(projectKey)
  )
  ipcMain.handle(
    IPC.jiraCreateIssue,
    (
      _e,
      projectKey: string,
      input: { summary: string; description: string; issueTypeId: string; assignToMe?: boolean }
    ) => integrations.jiraCreateIssue(projectKey, input)
  )
  // Provider-agnostic pull-request handlers dispatch on provider to Bitbucket or GitHub.
  const gh = (p: GitProvider): boolean => p === 'github'
  ipcMain.handle(IPC.prList, (_e, provider: GitProvider, ns: string, slug: string) =>
    gh(provider) ? integrations.githubOpenPrs(ns, slug) : integrations.bitbucketOpenPrs(ns, slug)
  )
  ipcMain.handle(IPC.prDetail, (_e, provider: GitProvider, ns: string, slug: string, id: number) =>
    gh(provider) ? integrations.githubPrDetail(ns, slug, id) : integrations.bitbucketPrDetail(ns, slug, id)
  )
  ipcMain.handle(IPC.prDiff, (_e, provider: GitProvider, ns: string, slug: string, id: number) =>
    gh(provider) ? integrations.githubPrDiff(ns, slug, id) : integrations.bitbucketPrDiff(ns, slug, id)
  )
  ipcMain.handle(IPC.prBranches, (_e, provider: GitProvider, ns: string, slug: string) =>
    gh(provider) ? integrations.githubBranches(ns, slug) : integrations.bitbucketBranches(ns, slug)
  )
  ipcMain.handle(IPC.prCreate, (_e, provider: GitProvider, ns: string, slug: string, input: BitbucketCreatePrInput) =>
    gh(provider) ? integrations.githubCreatePr(ns, slug, input) : integrations.bitbucketCreatePr(ns, slug, input)
  )
  ipcMain.handle(IPC.prApprove, (_e, provider: GitProvider, ns: string, slug: string, id: number) =>
    gh(provider) ? integrations.githubApprovePr(ns, slug, id) : integrations.bitbucketApprovePr(ns, slug, id)
  )
  ipcMain.handle(
    IPC.prMerge,
    (_e, provider: GitProvider, ns: string, slug: string, id: number, version: number | null) =>
      gh(provider) ? integrations.githubMergePr(ns, slug, id) : integrations.bitbucketMergePr(ns, slug, id, version)
  )

  // ---- Board (canvas) ----
  ipcMain.handle(IPC.canvasListBoards, (_e, projectId: string) => canvas.listBoards(projectId))
  ipcMain.handle(IPC.canvasEnsureBoards, (_e, projectId: string) => canvas.ensureBoards(projectId))
  ipcMain.handle(
    IPC.canvasCreateBoard,
    (_e, projectId: string, name: string, type: import('@shared/models').BoardType = 'standard') =>
      canvas.createBoard(projectId, name, type)
  )
  ipcMain.handle(IPC.canvasRenameBoard, (_e, id: string, name: string) => canvas.renameBoard(id, name))
  ipcMain.handle(IPC.canvasDeleteBoard, (_e, id: string) => canvas.deleteBoard(id))
  ipcMain.handle(IPC.canvasNodes, (_e, boardId: string) => canvas.listNodes(boardId))
  ipcMain.handle(IPC.canvasEdges, (_e, boardId: string) => canvas.listEdges(boardId))
  ipcMain.handle(IPC.canvasCreateNode, (_e, input: CanvasNodeCreateInput) => canvas.createNode(input))
  ipcMain.handle(IPC.canvasUpdateNode, (_e, id: string, patch: CanvasNodeUpdateInput) =>
    canvas.updateNode(id, patch)
  )
  ipcMain.handle(IPC.canvasDeleteNode, (_e, id: string) => canvas.deleteNode(id))
  ipcMain.handle(IPC.canvasCreateEdge, (_e, projectId: string, boardId: string, from: string, to: string) =>
    canvas.createEdge(projectId, boardId, from, to)
  )
  ipcMain.handle(IPC.canvasDeleteEdge, (_e, id: string) => canvas.deleteEdge(id))
  ipcMain.handle(IPC.canvasDrawings, (_e, boardId: string) => canvas.listDrawings(boardId))
  ipcMain.handle(IPC.canvasCreateDrawing, (_e, input: CanvasDrawingCreateInput) =>
    canvas.createDrawing(input)
  )
  ipcMain.handle(IPC.canvasDeleteDrawing, (_e, id: string) => canvas.deleteDrawing(id))
  ipcMain.handle(
    IPC.canvasReplaceBoard,
    (
      _e,
      boardId: string,
      nodes: import('@shared/models').CanvasNode[],
      edges: import('@shared/models').CanvasEdge[],
      drawings: import('@shared/models').CanvasDrawing[]
    ) => canvas.replaceBoardContents(boardId, nodes, edges, drawings)
  )

  // ---- Export ----
  ipcMain.handle(IPC.exportCsv, async (e, defaultName: string, content: string) => {
    const win = BrowserWindow.fromWebContents(e.sender) ?? undefined
    const result = await dialog.showSaveDialog(win!, {
      defaultPath: defaultName,
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    })
    if (result.canceled || !result.filePath) return ''
    await writeFile(result.filePath, content, 'utf-8')
    return result.filePath
  })
}
