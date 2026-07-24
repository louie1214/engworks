import { useCallback, useEffect, useState } from 'react'
import type { JiraComment, JiraIssue, JiraIssueDetail, JiraTransition, Project } from '@shared/models'

export function IssuesView({ project }: { project: Project }): JSX.Element {
  const [issues, setIssues] = useState<JiraIssue[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setIssues(await window.api.integrations.jiraIssues(project.jiraProjectKey))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [project.jiraProjectKey])

  useEffect(() => {
    reload()
  }, [reload])

  return (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col p-6">
        <div className="mb-3 flex items-center gap-3">
          <h2 className="text-sm font-semibold">My open issues</h2>
          {project.jiraProjectKey && (
            <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-500 dark:bg-neutral-800">
              {project.jiraProjectKey}
            </span>
          )}
          <button onClick={reload} disabled={loading} className="ml-auto rounded border border-neutral-300 px-3 py-1 text-sm hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-800">
            Refresh
          </button>
        </div>

        {error ? (
          <div className="rounded bg-red-50 p-3 text-sm text-red-600 dark:bg-red-950/40">{error}</div>
        ) : loading ? (
          <div className="text-sm text-neutral-400">Loading…</div>
        ) : issues.length === 0 ? (
          <div className="text-sm text-neutral-400">No open issues assigned to you.</div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {issues.map((i) => (
              <button
                key={i.key}
                onClick={() => setSelected(i.key)}
                className={`flex w-full items-center gap-3 border-b border-neutral-100 py-2 text-left dark:border-neutral-800/50 ${
                  selected === i.key ? 'bg-indigo-50 dark:bg-indigo-900/30' : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/30'
                }`}
              >
                <span className="shrink-0 font-mono text-xs text-indigo-600 dark:text-indigo-400">{i.key}</span>
                <span className="min-w-0 flex-1 truncate text-sm">{i.summary}</span>
                {i.type && <span className="shrink-0 text-xs text-neutral-400">{i.type}</span>}
                {i.priority && <span className="shrink-0 text-xs text-neutral-400">{i.priority}</span>}
                <span className="shrink-0 rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600 dark:bg-neutral-700 dark:text-neutral-200">
                  {i.status}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <IssueDetailPanel
          issueKey={selected}
          projectId={project.id}
          onClose={() => setSelected(null)}
          onChanged={reload}
        />
      )}
    </div>
  )
}

function IssueDetailPanel({
  issueKey,
  projectId,
  onClose,
  onChanged
}: {
  issueKey: string
  projectId: string
  onClose: () => void
  onChanged: () => void
}): JSX.Element {
  const [detail, setDetail] = useState<JiraIssueDetail | null>(null)
  const [transitions, setTransitions] = useState<JiraTransition[]>([])
  const [comments, setComments] = useState<JiraComment[]>([])
  const [newComment, setNewComment] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const loadComments = useCallback(() => {
    window.api.integrations.jiraComments(issueKey).then(setComments).catch(() => setComments([]))
  }, [issueKey])

  const load = useCallback(() => {
    setDetail(null)
    setError('')
    window.api.integrations
      .jiraIssueDetail(issueKey)
      .then(setDetail)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
    window.api.integrations.jiraTransitions(issueKey).then(setTransitions).catch(() => setTransitions([]))
    loadComments()
  }, [issueKey, loadComments])

  async function addComment(): Promise<void> {
    const body = newComment.trim()
    if (!body) return
    setBusy(true)
    setNote('')
    const res = await window.api.integrations.jiraAddComment(issueKey, body)
    setBusy(false)
    setNote(res.message)
    if (res.ok) {
      setNewComment('')
      loadComments()
    }
  }

  useEffect(() => {
    load()
  }, [load])

  async function transition(t: JiraTransition): Promise<void> {
    setBusy(true)
    setNote('')
    const res = await window.api.integrations.jiraTransition(issueKey, t.id)
    setBusy(false)
    setNote(res.message)
    if (res.ok) {
      load()
      onChanged()
    }
  }

  async function createTask(): Promise<void> {
    if (!detail) return
    setBusy(true)
    await window.api.tasks.create({
      projectId,
      title: `${detail.key} ${detail.summary}`,
      jiraIssueKey: detail.key
    })
    setBusy(false)
    setNote('Task created in this project')
  }

  return (
    <div className="flex w-96 shrink-0 flex-col border-l border-neutral-200 dark:border-neutral-800">
      <div className="flex items-center gap-2 border-b border-neutral-200 p-3 dark:border-neutral-800">
        <span className="font-mono text-sm text-indigo-600 dark:text-indigo-400">{issueKey}</span>
        <button
          onClick={() => detail && window.open(detail.url, '_blank')}
          className="text-xs text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
        >
          Open in browser ↗
        </button>
        <button onClick={onClose} className="ml-auto text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200">
          ✕
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {error ? (
          <div className="rounded bg-red-50 p-2 text-sm text-red-600 dark:bg-red-950/40">{error}</div>
        ) : !detail ? (
          <div className="text-sm text-neutral-400">Loading…</div>
        ) : (
          <>
            <div className="mb-2 text-sm font-medium">{detail.summary}</div>
            <dl className="mb-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
              <dt className="text-neutral-400">Status</dt>
              <dd>{detail.status}</dd>
              <dt className="text-neutral-400">Type</dt>
              <dd>{detail.type}</dd>
              <dt className="text-neutral-400">Priority</dt>
              <dd>{detail.priority}</dd>
              <dt className="text-neutral-400">Assignee</dt>
              <dd>{detail.assignee}</dd>
              <dt className="text-neutral-400">Reporter</dt>
              <dd>{detail.reporter}</dd>
            </dl>

            {transitions.length > 0 && (
              <div className="mb-2">
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">
                  Move to
                </div>
                <div className="flex flex-wrap gap-1">
                  {transitions.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => transition(t)}
                      disabled={busy}
                      className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-700"
                    >
                      → {t.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mb-2 flex items-center gap-2">
              <button
                onClick={createTask}
                disabled={busy}
                className="rounded bg-indigo-600 px-2 py-1 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
              >
                Create task from issue
              </button>
              {note && <span className="text-xs text-neutral-500">{note}</span>}
            </div>

            {detail.description && (
              <pre className="whitespace-pre-wrap border-t border-neutral-100 pt-2 text-xs text-neutral-600 dark:border-neutral-800/50 dark:text-neutral-300">
                {detail.description}
              </pre>
            )}

            <div className="mt-3 border-t border-neutral-100 pt-2 dark:border-neutral-800/50">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">
                Comments {comments.length > 0 && <span className="text-neutral-300 dark:text-neutral-600">{comments.length}</span>}
              </div>
              {comments.length === 0 ? (
                <div className="text-xs text-neutral-400">No comments yet.</div>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="mb-2 rounded bg-neutral-50 p-2 dark:bg-neutral-800/40">
                    <div className="text-xs text-neutral-400">
                      {c.author}
                      {c.created && ` · ${new Date(c.created).toLocaleString()}`}
                    </div>
                    <pre className="mt-0.5 whitespace-pre-wrap text-xs text-neutral-700 dark:text-neutral-200">
                      {c.body}
                    </pre>
                  </div>
                ))
              )}
              <textarea
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                rows={2}
                placeholder="Add a comment…"
                className="mt-1 w-full resize-y rounded border border-neutral-300 bg-transparent px-2 py-1 text-xs outline-none focus:border-indigo-500 dark:border-neutral-600"
              />
              <button
                onClick={addComment}
                disabled={busy || !newComment.trim()}
                className="mt-1 rounded bg-indigo-600 px-2 py-1 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
              >
                Comment
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
