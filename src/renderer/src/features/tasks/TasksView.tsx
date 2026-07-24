import { useCallback, useEffect, useState } from 'react'
import type { Project, Task, TaskStatus } from '@shared/models'
import { TaskCard } from './TaskCard'

const COLUMNS: { status: TaskStatus; label: string }[] = [
  { status: 'todo', label: 'To Do' },
  { status: 'in_progress', label: 'In Progress' },
  { status: 'done', label: 'Done' }
]

export function TasksView({ project }: { project: Project }): JSX.Element {
  const [tasks, setTasks] = useState<Task[]>([])
  const [newTitle, setNewTitle] = useState('')
  const [dragId, setDragId] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setTasks(await window.api.tasks.list(project.id))
  }, [project.id])

  useEffect(() => {
    reload()
  }, [reload])

  async function addTask(): Promise<void> {
    const title = newTitle.trim()
    if (!title) return
    setNewTitle('')
    await window.api.tasks.create({ projectId: project.id, title })
    await reload()
  }

  async function patchTask(id: string, patch: Partial<Task>): Promise<void> {
    await window.api.tasks.update(id, patch)
    await reload()
  }

  async function removeTask(id: string): Promise<void> {
    await window.api.tasks.delete(id)
    await reload()
  }

  async function onDrop(status: TaskStatus): Promise<void> {
    if (!dragId) return
    const task = tasks.find((t) => t.id === dragId)
    setDragId(null)
    if (task && task.status !== status) await patchTask(dragId, { status })
  }

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-4 flex gap-2">
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addTask()}
          placeholder="Add a task and press Enter…"
          className="flex-1 rounded border border-neutral-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-neutral-700"
        />
        <button
          onClick={addTask}
          className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          Add
        </button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-3 gap-4">
        {COLUMNS.map((col) => {
          const colTasks = tasks
            .filter((t) => t.status === col.status)
            .sort((a, b) => b.priority - a.priority || a.sortOrder - b.sortOrder)
          return (
            <div
              key={col.status}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDrop(col.status)}
              className="flex min-h-0 flex-col rounded-lg bg-neutral-100 dark:bg-neutral-800/50"
            >
              <div className="flex items-center justify-between px-3 py-2 text-sm font-semibold text-neutral-600 dark:text-neutral-300">
                <span>{col.label}</span>
                <span className="text-xs text-neutral-400">{colTasks.length}</span>
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto px-3 pb-3">
                {colTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    project={project}
                    onDragStart={() => setDragId(task.id)}
                    onChange={(patch) => patchTask(task.id, patch)}
                    onDelete={() => removeTask(task.id)}
                  />
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
