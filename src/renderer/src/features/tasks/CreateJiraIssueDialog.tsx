import { useEffect, useState } from 'react'
import type { JiraIssueType, Project, Task } from '@shared/models'
import { Modal } from '../../components/Modal'

export function CreateJiraIssueDialog({
  project,
  task,
  onCreated,
  onClose
}: {
  project: Project
  task: Task
  onCreated: (key: string) => void
  onClose: () => void
}): JSX.Element {
  const [projectKey, setProjectKey] = useState(project.jiraProjectKey ?? '')
  const [summary, setSummary] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [types, setTypes] = useState<JiraIssueType[]>([])
  const [typeId, setTypeId] = useState('')
  const [assignToMe, setAssignToMe] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const key = projectKey.trim()
    if (!key) {
      setTypes([])
      return
    }
    window.api.integrations
      .jiraProjectIssueTypes(key)
      .then((list) => {
        setTypes(list)
        setTypeId((cur) => cur || list.find((t) => t.name === 'Task')?.id || list[0]?.id || '')
        setError('')
      })
      .catch((e) => {
        setTypes([])
        setError(e instanceof Error ? e.message : String(e))
      })
  }, [projectKey])

  async function submit(): Promise<void> {
    if (!projectKey.trim() || !summary.trim() || !typeId) return
    setBusy(true)
    setError('')
    const res = await window.api.integrations.jiraCreateIssue(projectKey.trim(), {
      summary: summary.trim(),
      description,
      issueTypeId: typeId,
      assignToMe
    })
    setBusy(false)
    if (res.ok && res.key) {
      onCreated(res.key)
      onClose()
    } else {
      setError(res.message)
    }
  }

  const input = 'w-full rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600'
  return (
    <Modal title="Create Jira issue from task" onClose={onClose}>
      <div className="space-y-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-neutral-500">Jira project key</label>
          <input value={projectKey} onChange={(e) => setProjectKey(e.target.value)} placeholder="e.g. NET" className={input} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-neutral-500">Issue type</label>
          <select value={typeId} onChange={(e) => setTypeId(e.target.value)} className={input} disabled={types.length === 0}>
            {types.length === 0 ? (
              <option value="">{projectKey.trim() ? 'No types loaded' : 'Enter a project key'}</option>
            ) : (
              types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))
            )}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-neutral-500">Summary</label>
          <input value={summary} onChange={(e) => setSummary(e.target.value)} className={input} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-neutral-500">Description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={`${input} resize-y`} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={assignToMe} onChange={(e) => setAssignToMe(e.target.checked)} />
          Assign to me
        </label>
        {error && <p className="whitespace-pre-wrap text-xs text-red-500">{error}</p>}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className="rounded px-4 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700">
          Cancel
        </button>
        <button
          onClick={submit}
          disabled={busy || !projectKey.trim() || !summary.trim() || !typeId}
          className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          Create &amp; link
        </button>
      </div>
    </Modal>
  )
}
