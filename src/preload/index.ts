import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC } from '@shared/ipc'
import type { Api } from '@shared/ipc'

const api: Api = {
  projects: {
    list: () => ipcRenderer.invoke(IPC.projectsList),
    create: (input) => ipcRenderer.invoke(IPC.projectsCreate, input),
    update: (id, patch) => ipcRenderer.invoke(IPC.projectsUpdate, id, patch),
    delete: (id) => ipcRenderer.invoke(IPC.projectsDelete, id),
    reorder: (ids) => ipcRenderer.invoke(IPC.projectsReorder, ids)
  },
  projectGroups: {
    list: () => ipcRenderer.invoke(IPC.projectGroupsList),
    create: (input) => ipcRenderer.invoke(IPC.projectGroupsCreate, input),
    update: (id, patch) => ipcRenderer.invoke(IPC.projectGroupsUpdate, id, patch),
    delete: (id) => ipcRenderer.invoke(IPC.projectGroupsDelete, id),
    reorder: (ids) => ipcRenderer.invoke(IPC.projectGroupsReorder, ids)
  },
  tasks: {
    list: (projectId) => ipcRenderer.invoke(IPC.tasksList, projectId),
    create: (input) => ipcRenderer.invoke(IPC.tasksCreate, input),
    update: (id, patch) => ipcRenderer.invoke(IPC.tasksUpdate, id, patch),
    delete: (id) => ipcRenderer.invoke(IPC.tasksDelete, id),
    reorder: (ids) => ipcRenderer.invoke(IPC.tasksReorder, ids)
  },
  notes: {
    list: (projectId) => ipcRenderer.invoke(IPC.notesList, projectId),
    create: (input) => ipcRenderer.invoke(IPC.notesCreate, input),
    update: (id, patch) => ipcRenderer.invoke(IPC.notesUpdate, id, patch),
    delete: (id) => ipcRenderer.invoke(IPC.notesDelete, id),
    reorder: (ids) => ipcRenderer.invoke(IPC.notesReorder, ids)
  },
  dashboard: {
    get: (range) => ipcRenderer.invoke(IPC.dashboardGet, range)
  },
  bookmarks: {
    list: (projectId) => ipcRenderer.invoke(IPC.bookmarksList, projectId),
    create: (input) => ipcRenderer.invoke(IPC.bookmarksCreate, input),
    update: (id, patch) => ipcRenderer.invoke(IPC.bookmarksUpdate, id, patch),
    delete: (id) => ipcRenderer.invoke(IPC.bookmarksDelete, id),
    reorder: (ids) => ipcRenderer.invoke(IPC.bookmarksReorder, ids)
  },
  documents: {
    list: (projectId) => ipcRenderer.invoke(IPC.documentsList, projectId),
    import: (projectId, folderId = null) => ipcRenderer.invoke(IPC.documentsImport, projectId, folderId),
    importPaths: (projectId, paths, folderId = null) =>
      ipcRenderer.invoke(IPC.documentsImportPaths, projectId, paths, folderId),
    open: (id) => ipcRenderer.invoke(IPC.documentsOpen, id),
    revealFolder: (projectId) => ipcRenderer.invoke(IPC.documentsRevealFolder, projectId),
    delete: (id) => ipcRenderer.invoke(IPC.documentsDelete, id),
    move: (id, folderId) => ipcRenderer.invoke(IPC.documentsMove, id, folderId),
    rename: (id, name) => ipcRenderer.invoke(IPC.documentsRename, id, name)
  },
  documentFolders: {
    list: (projectId) => ipcRenderer.invoke(IPC.documentFoldersList, projectId),
    create: (projectId, name, parentId) =>
      ipcRenderer.invoke(IPC.documentFoldersCreate, projectId, name, parentId),
    rename: (id, name) => ipcRenderer.invoke(IPC.documentFoldersRename, id, name),
    move: (id, parentId) => ipcRenderer.invoke(IPC.documentFoldersMove, id, parentId),
    delete: (id) => ipcRenderer.invoke(IPC.documentFoldersDelete, id)
  },
  billingCodes: {
    listAll: () => ipcRenderer.invoke(IPC.billingCodesListAll),
    listByProject: (projectId) => ipcRenderer.invoke(IPC.billingCodesListByProject, projectId),
    create: (input) => ipcRenderer.invoke(IPC.billingCodesCreate, input),
    update: (id, patch) => ipcRenderer.invoke(IPC.billingCodesUpdate, id, patch),
    delete: (id) => ipcRenderer.invoke(IPC.billingCodesDelete, id)
  },
  timeEntries: {
    listRange: (start, end) => ipcRenderer.invoke(IPC.timeEntriesListRange, start, end),
    set: (input) => ipcRenderer.invoke(IPC.timeEntriesSet, input),
    add: (input) => ipcRenderer.invoke(IPC.timeEntriesAdd, input)
  },
  exportCsv: (defaultName, content) => ipcRenderer.invoke(IPC.exportCsv, defaultName, content),
  canvas: {
    listBoards: (projectId) => ipcRenderer.invoke(IPC.canvasListBoards, projectId),
    ensureBoards: (projectId) => ipcRenderer.invoke(IPC.canvasEnsureBoards, projectId),
    createBoard: (projectId, name) => ipcRenderer.invoke(IPC.canvasCreateBoard, projectId, name),
    renameBoard: (id, name) => ipcRenderer.invoke(IPC.canvasRenameBoard, id, name),
    deleteBoard: (id) => ipcRenderer.invoke(IPC.canvasDeleteBoard, id),
    nodes: (boardId) => ipcRenderer.invoke(IPC.canvasNodes, boardId),
    edges: (boardId) => ipcRenderer.invoke(IPC.canvasEdges, boardId),
    createNode: (input) => ipcRenderer.invoke(IPC.canvasCreateNode, input),
    updateNode: (id, patch) => ipcRenderer.invoke(IPC.canvasUpdateNode, id, patch),
    deleteNode: (id) => ipcRenderer.invoke(IPC.canvasDeleteNode, id),
    createEdge: (projectId, boardId, from, to) =>
      ipcRenderer.invoke(IPC.canvasCreateEdge, projectId, boardId, from, to),
    deleteEdge: (id) => ipcRenderer.invoke(IPC.canvasDeleteEdge, id),
    drawings: (boardId) => ipcRenderer.invoke(IPC.canvasDrawings, boardId),
    createDrawing: (input) => ipcRenderer.invoke(IPC.canvasCreateDrawing, input),
    deleteDrawing: (id) => ipcRenderer.invoke(IPC.canvasDeleteDrawing, id),
    replaceBoard: (boardId, nodes, edges, drawings) =>
      ipcRenderer.invoke(IPC.canvasReplaceBoard, boardId, nodes, edges, drawings)
  },
  git: {
    pickFolder: () => ipcRenderer.invoke(IPC.gitPickFolder),
    clone: (url, parentDir) => ipcRenderer.invoke(IPC.gitClone, url, parentDir),
    isRepo: (path) => ipcRenderer.invoke(IPC.gitIsRepo, path),
    status: (path) => ipcRenderer.invoke(IPC.gitStatus, path),
    log: (path, limit) => ipcRenderer.invoke(IPC.gitLog, path, limit),
    graph: (path, limit) => ipcRenderer.invoke(IPC.gitGraph, path, limit),
    stage: (path, files) => ipcRenderer.invoke(IPC.gitStage, path, files),
    unstage: (path, files) => ipcRenderer.invoke(IPC.gitUnstage, path, files),
    commit: (path, message) => ipcRenderer.invoke(IPC.gitCommit, path, message),
    fetch: (path) => ipcRenderer.invoke(IPC.gitFetch, path),
    pull: (path) => ipcRenderer.invoke(IPC.gitPull, path),
    push: (path) => ipcRenderer.invoke(IPC.gitPush, path),
    publishBranch: (path, remote, branch) =>
      ipcRenderer.invoke(IPC.gitPublishBranch, path, remote, branch),
    checkout: (path, branch) => ipcRenderer.invoke(IPC.gitCheckout, path, branch),
    checkoutRemote: (path, remoteRef) => ipcRenderer.invoke(IPC.gitCheckoutRemote, path, remoteRef),
    createBranch: (path, name) => ipcRenderer.invoke(IPC.gitCreateBranch, path, name),
    deleteBranch: (path, name) => ipcRenderer.invoke(IPC.gitDeleteBranch, path, name),
    commitDetail: (path, hash) => ipcRenderer.invoke(IPC.gitCommitDetail, path, hash),
    fileDiff: (path, hash, file) => ipcRenderer.invoke(IPC.gitFileDiff, path, hash, file),
    workingDiff: (path, file, staged, untracked) =>
      ipcRenderer.invoke(IPC.gitWorkingDiff, path, file, staged, untracked),
    reset: (path, hash, mode) => ipcRenderer.invoke(IPC.gitReset, path, hash, mode),
    discardFile: (path, file, untracked) => ipcRenderer.invoke(IPC.gitDiscardFile, path, file, untracked),
    stashPush: (path, message) => ipcRenderer.invoke(IPC.gitStashPush, path, message),
    stashList: (path) => ipcRenderer.invoke(IPC.gitStashList, path),
    stashApply: (path, index, pop) => ipcRenderer.invoke(IPC.gitStashApply, path, index, pop),
    stashDrop: (path, index) => ipcRenderer.invoke(IPC.gitStashDrop, path, index)
  },
  system: {
    openInEditor: (path) => ipcRenderer.invoke(IPC.sysOpenEditor, path),
    revealFolder: (path) => ipcRenderer.invoke(IPC.sysRevealFolder, path),
    openTerminal: (path) => ipcRenderer.invoke(IPC.sysOpenTerminal, path)
  },
  integrations: {
    getConfig: () => ipcRenderer.invoke(IPC.integrationsGetConfig),
    saveConfig: (service, config) => ipcRenderer.invoke(IPC.integrationsSaveConfig, service, config),
    clearConfig: (service) => ipcRenderer.invoke(IPC.integrationsClearConfig, service),
    test: (service) => ipcRenderer.invoke(IPC.integrationsTest, service),
    jiraIssues: (projectKey) => ipcRenderer.invoke(IPC.jiraMyIssues, projectKey),
    jiraIssueDetail: (key) => ipcRenderer.invoke(IPC.jiraIssueDetail, key),
    jiraTransitions: (key) => ipcRenderer.invoke(IPC.jiraTransitions, key),
    jiraTransition: (key, transitionId) => ipcRenderer.invoke(IPC.jiraTransition, key, transitionId),
    jiraComments: (key) => ipcRenderer.invoke(IPC.jiraComments, key),
    jiraAddComment: (key, body) => ipcRenderer.invoke(IPC.jiraAddComment, key, body),
    jiraProjectIssueTypes: (projectKey) => ipcRenderer.invoke(IPC.jiraProjectIssueTypes, projectKey),
    jiraCreateIssue: (projectKey, inp) => ipcRenderer.invoke(IPC.jiraCreateIssue, projectKey, inp),
    bitbucketPrs: (namespace, slug) => ipcRenderer.invoke(IPC.bitbucketPrs, namespace, slug),
    bitbucketPrDetail: (namespace, slug, id) =>
      ipcRenderer.invoke(IPC.bitbucketPrDetail, namespace, slug, id),
    bitbucketPrDiff: (namespace, slug, id) =>
      ipcRenderer.invoke(IPC.bitbucketPrDiff, namespace, slug, id),
    bitbucketBranches: (namespace, slug) =>
      ipcRenderer.invoke(IPC.bitbucketBranches, namespace, slug),
    bitbucketCreatePr: (namespace, slug, input) =>
      ipcRenderer.invoke(IPC.bitbucketCreatePr, namespace, slug, input),
    bitbucketApprovePr: (namespace, slug, id) =>
      ipcRenderer.invoke(IPC.bitbucketApprovePr, namespace, slug, id),
    bitbucketMergePr: (namespace, slug, id, version) =>
      ipcRenderer.invoke(IPC.bitbucketMergePr, namespace, slug, id, version)
  },
  getPathForFile: (file) => webUtils.getPathForFile(file as Parameters<typeof webUtils.getPathForFile>[0]),
  updates: {
    onStatus: (cb) => {
      const handler = (_e: unknown, status: Parameters<typeof cb>[0]): void => cb(status)
      ipcRenderer.on(IPC.updateStatus, handler)
      return () => ipcRenderer.removeListener(IPC.updateStatus, handler)
    },
    download: () => ipcRenderer.invoke(IPC.updateDownload),
    install: () => ipcRenderer.invoke(IPC.updateInstall),
    check: () => ipcRenderer.invoke(IPC.updateCheck)
  }
}

contextBridge.exposeInMainWorld('api', api)
