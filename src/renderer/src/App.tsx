import { useEffect } from 'react'
import { useStore, type Tab } from './store'
import { Sidebar } from './components/Sidebar'
import { UpdateBanner } from './components/UpdateBanner'
import { TasksView } from './features/tasks/TasksView'
import { NotesView } from './features/notes/NotesView'
import { DocumentsView } from './features/documents/DocumentsView'
import { BookmarksView } from './features/bookmarks/BookmarksView'
import { DashboardView } from './features/dashboard/DashboardView'
import { TimesheetView } from './features/time/TimesheetView'
import { ProjectTimeView } from './features/time/ProjectTimeView'
import { GitView } from './features/git/GitView'
import { IssuesView } from './features/integrations/IssuesView'
import { PullRequestsView } from './features/integrations/PullRequestsView'
import { BoardView } from './features/board/BoardView'

const BASE_TABS: { id: Tab; label: string }[] = [
  { id: 'tasks', label: 'Tasks' },
  { id: 'notes', label: 'Notes' },
  { id: 'board', label: 'Board' },
  { id: 'documents', label: 'Documents' },
  { id: 'bookmarks', label: 'Bookmarks' },
  { id: 'time', label: 'Time' }
]

export default function App(): JSX.Element {
  const { projects, selectedProjectId, activeTab, view, loading, loadProjects, loadGroups, loadIntegrations, setTab } =
    useStore()
  const integrations = useStore((s) => s.integrations)

  useEffect(() => {
    loadProjects()
    loadGroups()
    loadIntegrations()
  }, [loadProjects, loadGroups, loadIntegrations])

  const selected = projects.find((p) => p.id === selectedProjectId) ?? null
  // Jira shows on any project when configured; Git + Pull Requests are dev-only. Fall back to Tasks.
  const tabs = [...BASE_TABS]
  if (selected?.isDevProject) tabs.push({ id: 'git', label: 'Git' })
  if (integrations.jira?.configured) tabs.push({ id: 'issues', label: 'Jira' })
  // Pull Requests show when the project's chosen git provider is configured.
  const prProviderConfigured = !!(
    selected?.gitProvider && integrations[selected.gitProvider]?.configured
  )
  if (selected?.isDevProject && prProviderConfigured) {
    tabs.push({ id: 'prs', label: 'Pull Requests' })
  }
  const currentTab = tabs.some((t) => t.id === activeTab) ? activeTab : 'tasks'

  return (
    <div className="flex h-full bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100">
      <UpdateBanner />
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">
        {loading ? (
          <>
            <div className="app-drag h-10 w-full shrink-0" />
            <div className="flex flex-1 items-center justify-center text-neutral-400">Loading…</div>
          </>
        ) : view === 'dashboard' ? (
          <>
            <div className="app-drag h-10 w-full shrink-0" />
            <DashboardView />
          </>
        ) : view === 'timesheet' ? (
          <>
            <div className="app-drag h-10 w-full shrink-0" />
            <TimesheetView />
          </>
        ) : selected ? (
          <>
            <header className="app-drag flex items-center gap-3 border-b border-neutral-200 px-6 pt-3 dark:border-neutral-800">
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: selected.color }}
              />
              <h1 className="truncate text-lg font-semibold">{selected.name}</h1>
              {selected.isDevProject && (
                <span className="rounded bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200">
                  Dev
                </span>
              )}
              <nav className="app-no-drag ml-6 flex gap-1 self-end">
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    className={`rounded-t px-4 py-2 text-sm font-medium transition-colors ${
                      currentTab === t.id
                        ? 'border-b-2 border-indigo-500 text-indigo-600 dark:text-indigo-300'
                        : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </nav>
            </header>
            <section className="min-h-0 flex-1 overflow-hidden">
              {currentTab === 'tasks' && <TasksView project={selected} />}
              {currentTab === 'notes' && <NotesView key={selected.id} project={selected} />}
              {currentTab === 'board' && <BoardView key={selected.id} project={selected} />}
              {currentTab === 'documents' && <DocumentsView project={selected} />}
              {currentTab === 'bookmarks' && <BookmarksView project={selected} />}
              {currentTab === 'time' && <ProjectTimeView project={selected} />}
              {currentTab === 'git' && <GitView project={selected} />}
              {currentTab === 'issues' && <IssuesView project={selected} />}
              {currentTab === 'prs' && <PullRequestsView project={selected} />}
            </section>
          </>
        ) : (
          <>
            <div className="app-drag h-10 w-full shrink-0" />
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-neutral-400">
              <p className="text-lg">No project selected</p>
              <p className="text-sm">Create a project from the sidebar to get started.</p>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
