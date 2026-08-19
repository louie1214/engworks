import { useState } from 'react'
import type { JiraIssue, Project, Task, TaskPriority } from '@shared/models'
import { useStore } from '../../store'
import { CreateJiraIssueDialog } from './CreateJiraIssueDialog'

const PRIORITY_META: Record<TaskPriority, { label: string; className: string }> = {
  0: { label: 'None', className: 'text-neutral-400' },
  1: { label: 'Low', className: 'text-sky-600 dark:text-sky-400' },
  2: { label: 'Medium', className: 'text-amber-600 dark:text-amber-400' },
  3: { label: 'High', className: 'text-red-600 dark:text-red-400' }
}

function toDateInput(ms: number | null): string {
  if (!ms) return ''
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Parse a 'yyyy-mm-dd' string into local-midnight epoch ms (or null when empty/invalid). */
function fromDateInput(str: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str)
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime()
}

export function TaskCard({
  task,
  project,
  onDragStart,
  onChange,
  onDelete
}: {
  task: Task
  project: Project
  onDragStart: () => void
  onChange: (patch: Partial<Task>) => void
  onDelete: () => void
}): JSX.Element {
  const jiraBase = useStore((s) => s.integrations.jira?.baseUrl)
  const jiraConfigured = useStore((s) => !!s.integrations.jira?.configured)
  const [expanded, setExpanded] = useState(false)
  const [description, setDescription] = useState(task.description)
  const [dueStr, setDueStr] = useState(toDateInput(task.dueDate))
  const [assignedTo, setAssignedTo] = useState(task.assignedTo)
  const [jira, setJira] = useState(task.jiraIssueKey ?? '')
  const [showCreateJira, setShowCreateJira] = useState(false)
  const [picker, setPicker] = useState<{ loading: boolean; issues: JiraIssue[] } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const priority = PRIORITY_META[task.priority]

  function commitDescription(): void {
    if (description !== task.description) onChange({ description })
  }

  function commitJira(): void {
    const next = jira.trim() || null
    if (next !== task.jiraIssueKey) onChange({ jiraIssueKey: next })
  }

  /** Load the current user's assigned Jira issues (scoped to the project's key when mapped). */
  async function openPicker(): Promise<void> {
    setPicker({ loading: true, issues: [] })
    try {
      const list = await window.api.integrations.jiraIssues(project.jiraProjectKey)
      setPicker({ loading: false, issues: list })
    } catch {
      setPicker({ loading: false, issues: [] })
    }
  }

  function pickIssue(key: string): void {
    setJira(key)
    onChange({ jiraIssueKey: key })
    setPicker(null)
  }

  function commitDueDate(): void {
    const next = fromDateInput(dueStr)
    if (next !== task.dueDate) onChange({ dueDate: next })
  }

  function commitAssignedTo(): void {
    const next = assignedTo.trim()
    if (next !== task.assignedTo) onChange({ assignedTo: next })
  }

  return (
    <div
      draggable
      onMouseDown={(e) => {
        // mousedown fires before the browser starts a drag: disable card-dragging when the press
        // lands in a text field so selecting text (even from the empty end) works normally.
        const inField = !!(e.target as HTMLElement).closest('input, textarea, select')
        e.currentTarget.draggable = !inField
      }}
      onDragStart={onDragStart}
      className="group cursor-grab rounded-md border border-neutral-200 bg-white p-3 shadow-sm active:cursor-grabbing dark:border-neutral-700 dark:bg-neutral-800"
    >
      <div
        className="flex cursor-pointer items-start gap-2"
        onClick={() => setExpanded((v) => !v)}
        title={expanded ? 'Click to hide details' : 'Click to show details'}
      >
        <span
          className={`mt-0.5 shrink-0 text-neutral-400 transition-transform ${expanded ? 'rotate-90' : ''}`}
        >
          ›
        </span>
        <p
          className={`flex-1 text-sm ${task.status === 'done' ? 'text-neutral-400 line-through' : ''}`}
        >
          {task.title}
        </p>
        <button
          onClick={(e) => {
            e.stopPropagation()
            setConfirmDelete(true)
          }}
          title="Delete task"
          className="hidden text-neutral-400 hover:text-red-500 group-hover:block"
        >
          ✕
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-3 pl-4 text-xs">
        <span className={`font-medium ${priority.className}`}>{priority.label}</span>
        {task.assignedTo.trim() && (
          <span className="text-neutral-500" title={`Assigned to ${task.assignedTo}`}>
            👤 {task.assignedTo}
          </span>
        )}
        {task.dueDate && (
          <span className="text-neutral-500">Due {new Date(task.dueDate).toLocaleDateString()}</span>
        )}
        {task.description.trim() && (
          <span className="text-neutral-400" title="Has description">
            ≡
          </span>
        )}
        {task.jiraIssueKey && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              if (jiraBase) window.open(`${jiraBase.replace(/\/$/, '')}/browse/${task.jiraIssueKey}`, '_blank')
            }}
            title={jiraBase ? 'Open in Jira' : 'Linked Jira issue'}
            className="rounded bg-sky-100 px-1.5 py-0.5 font-mono text-sky-700 hover:bg-sky-200 dark:bg-sky-900/50 dark:text-sky-200"
          >
            {task.jiraIssueKey}
          </button>
        )}
      </div>

      {confirmDelete && (
        <div
          className="mt-3 flex items-center gap-2 rounded border border-red-200 bg-red-50 px-2 py-2 text-xs dark:border-red-900 dark:bg-red-950/50"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="flex-1 text-red-700 dark:text-red-300">Delete this task?</span>
          <button
            onClick={() => setConfirmDelete(false)}
            className="rounded px-2 py-1 hover:bg-neutral-200 dark:hover:bg-neutral-700"
          >
            Cancel
          </button>
          <button
            onClick={onDelete}
            className="rounded bg-red-600 px-2 py-1 font-medium text-white hover:bg-red-500"
          >
            Delete
          </button>
        </div>
      )}

      {expanded && (
        <div className="mt-3 space-y-2 border-t border-neutral-100 pt-3 dark:border-neutral-700">
          <label className="block text-xs font-medium text-neutral-500">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={commitDescription}
            rows={3}
            placeholder="Add more detail…"
            className="w-full resize-y rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
          />

          <label className="block text-xs font-medium text-neutral-500">Assigned to</label>
          <input
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            onBlur={commitAssignedTo}
            placeholder="Name (for your reference)"
            className="w-full rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
          />

          <label className="block text-xs font-medium text-neutral-500">Priority</label>
          <select
            value={task.priority}
            onChange={(e) => onChange({ priority: Number(e.target.value) as TaskPriority })}
            className="w-full rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600"
          >
            <option value={0}>None</option>
            <option value={1}>Low</option>
            <option value={2}>Medium</option>
            <option value={3}>High</option>
          </select>

          <label className="block text-xs font-medium text-neutral-500">Due date</label>
          <input
            type="date"
            value={dueStr}
            onChange={(e) => setDueStr(e.target.value)}
            onBlur={commitDueDate}
            className="w-full rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600"
          />

          <label className="block text-xs font-medium text-neutral-500">Jira issue</label>
          <div className="flex items-center gap-2">
            <input
              value={jira}
              onChange={(e) => setJira(e.target.value)}
              onBlur={commitJira}
              placeholder="e.g. NET-123"
              className="min-w-0 flex-1 rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
            />
            {jiraConfigured && (
              <button
                onClick={() => (picker ? setPicker(null) : openPicker())}
                className="shrink-0 rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-700"
              >
                {picker ? 'Close' : 'Select…'}
              </button>
            )}
            {jiraConfigured && !jira.trim() && (
              <button
                onClick={() => setShowCreateJira(true)}
                className="shrink-0 rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-700"
              >
                Create in Jira
              </button>
            )}
          </div>
          {picker && (
            <div className="max-h-48 overflow-y-auto rounded border border-neutral-200 dark:border-neutral-700">
              {picker.loading ? (
                <div className="px-2 py-2 text-xs text-neutral-400">Loading your Jira issues…</div>
              ) : picker.issues.length === 0 ? (
                <div className="px-2 py-2 text-xs text-neutral-400">
                  No open issues assigned to you{project.jiraProjectKey ? ` in ${project.jiraProjectKey}` : ''}.
                </div>
              ) : (
                picker.issues.map((iss) => (
                  <button
                    key={iss.key}
                    onClick={() => pickIssue(iss.key)}
                    className="flex w-full items-center gap-2 border-b border-neutral-100 px-2 py-1.5 text-left text-xs last:border-0 hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-700"
                  >
                    <span className="shrink-0 font-mono font-medium text-indigo-600 dark:text-indigo-400">
                      {iss.key}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{iss.summary}</span>
                    <span className="shrink-0 text-neutral-400">{iss.status}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {showCreateJira && (
        <CreateJiraIssueDialog
          project={project}
          task={task}
          onCreated={(key) => {
            setJira(key)
            onChange({ jiraIssueKey: key })
          }}
          onClose={() => setShowCreateJira(false)}
        />
      )}
    </div>
  )
}
