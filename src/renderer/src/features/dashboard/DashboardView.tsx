import { useEffect, useState } from 'react'
import type {
  BitbucketPr,
  DashboardActivity,
  DashboardData,
  DashboardTask,
  JiraIssue
} from '@shared/models'
import { useStore, type Tab } from '../../store'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}
function fmt(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Local today-midnight + the current Mon–Sun week as 'YYYY-MM-DD' strings. */
function computeRange(): { todayStart: number; weekStart: string; weekEnd: string } {
  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const mondayOffset = (now.getDay() + 6) % 7 // days since Monday
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset)
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
  return { todayStart, weekStart: fmt(monday), weekEnd: fmt(sunday) }
}

function greeting(): string {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

function dueLabel(ms: number | null): string {
  if (ms == null) return ''
  const today = new Date()
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  const days = Math.round((ms - t0) / 86400000)
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  if (days === -1) return 'Due yesterday'
  if (days < 0) return `${-days} days overdue`
  return `Due in ${days} days`
}

const ACTIVITY_META: Record<DashboardActivity['type'], { icon: string; tab: Tab; label: string }> = {
  task: { icon: '✓', tab: 'tasks', label: 'Task' },
  note: { icon: '📝', tab: 'notes', label: 'Note' },
  document: { icon: '📄', tab: 'documents', label: 'Document' },
  bookmark: { icon: '🔖', tab: 'bookmarks', label: 'Bookmark' }
}

function timeAgo(ms: number): string {
  const s = Math.max(0, Math.floor((Date.now() - ms) / 1000))
  if (s < 60) return 'just now'
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  if (d < 7) return `${d}d ago`
  return new Date(ms).toLocaleDateString()
}

const REASON_BADGE: Record<DashboardTask['reason'], { label: string; cls: string }> = {
  overdue: { label: 'Overdue', cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' },
  dueSoon: { label: 'Due soon', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
  inProgress: {
    label: 'In progress',
    cls: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
  }
}

export function DashboardView(): JSX.Element {
  const selectProject = useStore((s) => s.selectProject)
  const setTab = useStore((s) => s.setTab)
  const projects = useStore((s) => s.projects)
  const jiraConfigured = useStore((s) => !!s.integrations.jira?.configured)
  const integrations = useStore((s) => s.integrations)
  const prProvidersConfigured = !!(integrations.bitbucket?.configured || integrations.github?.configured)
  const [data, setData] = useState<DashboardData | null>(null)
  const [issues, setIssues] = useState<JiraIssue[] | null>(null)
  const [prs, setPrs] = useState<{ pr: BitbucketPr; projectName: string }[] | null>(null)

  useEffect(() => {
    let active = true
    window.api.dashboard.get(computeRange()).then((d) => {
      if (active) setData(d)
    })
    return () => {
      active = false
    }
  }, [projects])

  // My assigned Jira issues (all projects) — remote, loaded independently of the local data.
  useEffect(() => {
    if (!jiraConfigured) {
      setIssues([])
      return
    }
    let active = true
    setIssues(null)
    window.api.integrations
      .jiraIssues()
      .then((list) => active && setIssues(list))
      .catch(() => active && setIssues([]))
    return () => {
      active = false
    }
  }, [jiraConfigured])

  // Open pull requests aggregated across projects with a repo mapping + a configured provider.
  useEffect(() => {
    if (!prProvidersConfigured) {
      setPrs([])
      return
    }
    let active = true
    setPrs(null)
    const mapped = projects.filter(
      (p) => p.gitProvider && p.bitbucketNamespace && p.bitbucketRepo && integrations[p.gitProvider]?.configured
    )
    Promise.all(
      mapped.map((p) =>
        window.api.integrations
          .prList(p.gitProvider!, p.bitbucketNamespace!, p.bitbucketRepo!)
          .then((list) => list.map((pr) => ({ pr, projectName: p.name })))
          .catch(() => [])
      )
    ).then((results) => active && setPrs(results.flat()))
    return () => {
      active = false
    }
  }, [prProvidersConfigured, projects, integrations])

  function open(projectId: string, tab: Tab = 'tasks'): void {
    selectProject(projectId)
    setTab(tab)
  }

  const stats = [
    { label: 'Projects', value: data?.projectCount ?? 0 },
    { label: 'Open tasks', value: data?.openTaskCount ?? 0 },
    { label: 'Overdue', value: data?.overdueCount ?? 0, alert: (data?.overdueCount ?? 0) > 0 },
    { label: 'Hours this week', value: data ? Math.round(data.weekHours * 10) / 10 : 0 }
  ]

  return (
    <div className="flex-1 overflow-y-auto px-8 py-6">
      <h1 className="text-2xl font-semibold">{greeting()}</h1>
      <p className="mb-6 text-sm text-neutral-400">
        {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
      </p>

      {/* Stat cards */}
      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div
            key={s.label}
            className="rounded-lg border border-neutral-200 px-4 py-3 dark:border-neutral-800"
          >
            <div
              className={`text-2xl font-semibold ${s.alert ? 'text-red-600 dark:text-red-400' : ''}`}
            >
              {s.value}
            </div>
            <div className="text-xs text-neutral-500">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Needs attention */}
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">
            Needs attention
          </h2>
          {!data ? (
            <p className="text-sm text-neutral-400">Loading…</p>
          ) : data.attention.length === 0 ? (
            <p className="rounded-lg border border-neutral-200 px-4 py-6 text-center text-sm text-neutral-400 dark:border-neutral-800">
              Nothing overdue, due soon, or in progress. 🎉
            </p>
          ) : (
            <ul className="space-y-1">
              {data.attention.map((t) => {
                const badge = REASON_BADGE[t.reason]
                return (
                  <li key={t.id}>
                    <button
                      onClick={() => open(t.projectId)}
                      className="flex w-full items-center gap-3 rounded-lg border border-neutral-100 px-3 py-2 text-left hover:bg-neutral-50 dark:border-neutral-800/60 dark:hover:bg-neutral-800/30"
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: t.projectColor }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{t.title || 'Untitled task'}</span>
                        <span className="block truncate text-xs text-neutral-400">
                          {t.projectName}
                          {t.dueDate != null ? ` · ${dueLabel(t.dueDate)}` : ''}
                        </span>
                      </span>
                      <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* Projects */}
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">Projects</h2>
          {!data ? (
            <p className="text-sm text-neutral-400">Loading…</p>
          ) : data.projects.length === 0 ? (
            <p className="rounded-lg border border-neutral-200 px-4 py-6 text-center text-sm text-neutral-400 dark:border-neutral-800">
              No projects yet. Create one from the sidebar to get started.
            </p>
          ) : (
            <ul className="space-y-1">
              {data.projects.map((p) => {
                const total = p.todo + p.inProgress + p.done
                const donePct = total ? (p.done / total) * 100 : 0
                return (
                  <li key={p.id}>
                    <button
                      onClick={() => open(p.id)}
                      className="flex w-full items-center gap-3 rounded-lg border border-neutral-100 px-3 py-2 text-left hover:bg-neutral-50 dark:border-neutral-800/60 dark:hover:bg-neutral-800/30"
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium">{p.name}</span>
                          {p.isDevProject && (
                            <span className="rounded bg-indigo-100 px-1 text-[10px] font-medium text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200">
                              Dev
                            </span>
                          )}
                        </span>
                        <span className="mt-1 flex items-center gap-2 text-xs text-neutral-400">
                          <span>{p.todo} to do</span>
                          <span>·</span>
                          <span>{p.inProgress} in progress</span>
                          <span>·</span>
                          <span>{p.done} done</span>
                        </span>
                        {total > 0 && (
                          <span className="mt-1 block h-1 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700">
                            <span className="block h-full bg-emerald-500" style={{ width: `${donePct}%` }} />
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* Open pull requests */}
        {prProvidersConfigured && (
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">
              Open pull requests
            </h2>
            {prs === null ? (
              <p className="text-sm text-neutral-400">Loading…</p>
            ) : prs.length === 0 ? (
              <p className="rounded-lg border border-neutral-200 px-4 py-6 text-center text-sm text-neutral-400 dark:border-neutral-800">
                No open pull requests.
              </p>
            ) : (
              <ul className="max-h-80 space-y-1 overflow-y-auto">
                {prs.map(({ pr, projectName }) => (
                  <li key={`${projectName}-${pr.id}`}>
                    <button
                      onClick={() => window.open(pr.url, '_blank')}
                      title="Open pull request"
                      className="flex w-full items-start gap-2 rounded-lg border border-neutral-100 px-3 py-2 text-left hover:bg-neutral-50 dark:border-neutral-800/60 dark:hover:bg-neutral-800/30"
                    >
                      <span className="shrink-0 pt-0.5 text-xs text-neutral-400">#{pr.id}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{pr.title}</span>
                        <span className="block truncate text-xs text-neutral-400">
                          {projectName} · {pr.source} → {pr.target} · {pr.author}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* My Jira issues */}
        {jiraConfigured && (
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">
              My Jira issues
            </h2>
            {issues === null ? (
              <p className="text-sm text-neutral-400">Loading…</p>
            ) : issues.length === 0 ? (
              <p className="rounded-lg border border-neutral-200 px-4 py-6 text-center text-sm text-neutral-400 dark:border-neutral-800">
                No open issues assigned to you.
              </p>
            ) : (
              <ul className="max-h-80 space-y-1 overflow-y-auto">
                {issues.slice(0, 20).map((iss) => {
                  const link = data?.jiraLinks[iss.key]
                  return (
                    <li
                      key={iss.key}
                      className="flex items-center gap-1 rounded-lg border border-neutral-100 hover:bg-neutral-50 dark:border-neutral-800/60 dark:hover:bg-neutral-800/30"
                    >
                      <button
                        onClick={() => window.open(iss.url, '_blank')}
                        title="Open in Jira"
                        className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left"
                      >
                        <span className="shrink-0 font-mono text-xs font-medium text-indigo-600 dark:text-indigo-400">
                          {iss.key}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm">{iss.summary}</span>
                        <span className="shrink-0 text-xs text-neutral-400">{iss.status}</span>
                      </button>
                      {link && (
                        <button
                          onClick={() => open(link.projectId, 'tasks')}
                          title={`Go to the linked task in ${link.projectName}`}
                          className="mr-2 shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium text-neutral-500 hover:bg-neutral-200 dark:bg-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-600"
                        >
                          → task
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )}

        {/* Recent activity */}
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">
            Recent activity
          </h2>
          {!data ? (
            <p className="text-sm text-neutral-400">Loading…</p>
          ) : data.recent.length === 0 ? (
            <p className="rounded-lg border border-neutral-200 px-4 py-6 text-center text-sm text-neutral-400 dark:border-neutral-800">
              Nothing yet — create a task, note, document, or bookmark.
            </p>
          ) : (
            <ul className="space-y-1">
              {data.recent.map((a) => {
                const meta = ACTIVITY_META[a.type]
                return (
                  <li key={`${a.type}-${a.id}`}>
                    <button
                      onClick={() => open(a.projectId, meta.tab)}
                      className="flex w-full items-center gap-3 rounded-lg border border-neutral-100 px-3 py-2 text-left hover:bg-neutral-50 dark:border-neutral-800/60 dark:hover:bg-neutral-800/30"
                    >
                      <span className="w-4 shrink-0 text-center text-neutral-400">{meta.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{a.title}</span>
                        <span className="block truncate text-xs text-neutral-400">
                          {meta.label} · {a.projectName}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-neutral-400">{timeAgo(a.updatedAt)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
