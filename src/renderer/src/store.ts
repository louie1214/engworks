import { create } from 'zustand'
import type {
  IntegrationsPublic,
  Project,
  ProjectCreateInput,
  ProjectGroup,
  ProjectGroupCreateInput,
  ProjectGroupUpdateInput,
  ProjectUpdateInput
} from '@shared/models'
import { todayStr } from './features/time/dateUtils'

export type Tab = 'tasks' | 'notes' | 'board' | 'documents' | 'bookmarks' | 'time' | 'git' | 'issues' | 'prs'
/** Which top-level surface the main pane shows. */
export type View = 'dashboard' | 'project' | 'timesheet'

/** A live running timer (one at a time). Persisted so it survives navigation and restarts. */
export interface TimerState {
  projectId: string
  billingCodeId: string
  startedAt: number
}

const TIMER_KEY = 'pt.timer'
function loadTimer(): TimerState | null {
  try {
    const s = localStorage.getItem(TIMER_KEY)
    return s ? (JSON.parse(s) as TimerState) : null
  } catch {
    return null
  }
}
function saveTimer(t: TimerState | null): void {
  try {
    if (t) localStorage.setItem(TIMER_KEY, JSON.stringify(t))
    else localStorage.removeItem(TIMER_KEY)
  } catch {
    /* ignore storage errors */
  }
}

interface AppState {
  projects: Project[]
  groups: ProjectGroup[]
  selectedProjectId: string | null
  activeTab: Tab
  view: View
  loading: boolean
  timer: TimerState | null
  integrations: IntegrationsPublic

  loadProjects: () => Promise<void>
  loadGroups: () => Promise<void>
  loadIntegrations: () => Promise<void>
  selectProject: (id: string | null) => void
  setTab: (tab: Tab) => void
  setView: (view: View) => void
  createProject: (input: ProjectCreateInput) => Promise<void>
  updateProject: (id: string, patch: ProjectUpdateInput) => Promise<void>
  deleteProject: (id: string) => Promise<void>
  createGroup: (input: ProjectGroupCreateInput) => Promise<void>
  updateGroup: (id: string, patch: ProjectGroupUpdateInput) => Promise<void>
  deleteGroup: (id: string) => Promise<void>
  reorderGroups: (ids: string[]) => Promise<void>
  setProjectGroup: (projectId: string, groupId: string | null) => Promise<void>
  /** Assign a project to a group (null = ungrouped) and persist the target group's ordering. */
  moveProject: (projectId: string, groupId: string | null, orderedIds: string[]) => Promise<void>
  /** Start a timer for a billing code; auto-commits any already-running timer first. */
  startTimer: (projectId: string, billingCodeId: string) => Promise<void>
  /** Stop the running timer and add its elapsed hours to today's cell for that code. */
  stopTimer: () => Promise<void>
}

export const useStore = create<AppState>((set, get) => ({
  projects: [],
  groups: [],
  selectedProjectId: null,
  activeTab: 'tasks',
  view: 'dashboard',
  loading: true,
  timer: loadTimer(),
  integrations: { jira: null, bitbucket: null, github: null },

  loadProjects: async () => {
    const projects = await window.api.projects.list()
    set((s) => {
      const stillExists = projects.some((p) => p.id === s.selectedProjectId)
      return {
        projects,
        loading: false,
        selectedProjectId: stillExists ? s.selectedProjectId : (projects[0]?.id ?? null)
      }
    })
  },

  loadGroups: async () => {
    set({ groups: await window.api.projectGroups.list() })
  },

  loadIntegrations: async () => {
    set({ integrations: await window.api.integrations.getConfig() })
  },

  // Selecting a project also returns the main pane to the project surface.
  selectProject: (id) => set({ selectedProjectId: id, view: 'project' }),
  setTab: (tab) => set({ activeTab: tab }),
  setView: (view) => set({ view }),

  createProject: async (input) => {
    const project = await window.api.projects.create(input)
    await get().loadProjects()
    set({ selectedProjectId: project.id, activeTab: 'tasks', view: 'project' })
  },

  updateProject: async (id, patch) => {
    await window.api.projects.update(id, patch)
    await get().loadProjects()
  },

  deleteProject: async (id) => {
    await window.api.projects.delete(id)
    set((s) => ({
      selectedProjectId: s.selectedProjectId === id ? null : s.selectedProjectId
    }))
    await get().loadProjects()
  },

  createGroup: async (input) => {
    await window.api.projectGroups.create(input)
    await get().loadGroups()
  },

  updateGroup: async (id, patch) => {
    await window.api.projectGroups.update(id, patch)
    await get().loadGroups()
  },

  deleteGroup: async (id) => {
    await window.api.projectGroups.delete(id)
    await get().loadGroups()
    await get().loadProjects()
  },

  reorderGroups: async (ids) => {
    await window.api.projectGroups.reorder(ids)
    await get().loadGroups()
  },

  setProjectGroup: async (projectId, groupId) => {
    await window.api.projects.update(projectId, { groupId })
    await get().loadProjects()
  },

  moveProject: async (projectId, groupId, orderedIds) => {
    const proj = get().projects.find((p) => p.id === projectId)
    if (proj && (proj.groupId ?? null) !== groupId) {
      await window.api.projects.update(projectId, { groupId })
    }
    await window.api.projects.reorder(orderedIds)
    await get().loadProjects()
  },

  startTimer: async (projectId, billingCodeId) => {
    if (get().timer) await get().stopTimer()
    const t: TimerState = { projectId, billingCodeId, startedAt: Date.now() }
    saveTimer(t)
    set({ timer: t })
  },

  stopTimer: async () => {
    const t = get().timer
    if (!t) return
    saveTimer(null)
    set({ timer: null })
    // Ignore accidental starts (< 1 min). Otherwise round to the nearest 15 minutes,
    // with a 15-minute (0.25h) minimum.
    const elapsedMs = Date.now() - t.startedAt
    const hours = elapsedMs < 60_000 ? 0 : Math.max(0.25, Math.round((elapsedMs / 3_600_000) * 4) / 4)
    if (hours > 0) {
      await window.api.timeEntries.add({
        billingCodeId: t.billingCodeId,
        projectId: t.projectId,
        date: todayStr(),
        deltaHours: hours
      })
    }
  }
}))
