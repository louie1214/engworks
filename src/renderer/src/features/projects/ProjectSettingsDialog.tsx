import { useCallback, useEffect, useState } from 'react'
import { useStore } from '../../store'
import { Modal, PROJECT_COLORS } from '../../components/Modal'
import type { BillingCode, GitProvider, Project } from '@shared/models'

export function ProjectSettingsDialog({
  project,
  onClose
}: {
  project: Project
  onClose: () => void
}): JSX.Element {
  const { updateProject, deleteProject, groups, integrations } = useStore()
  const jiraConfigured = !!integrations.jira?.configured
  const [name, setName] = useState(project.name)
  const [color, setColor] = useState(project.color)
  const [isDevProject, setIsDevProject] = useState(project.isDevProject)
  const [groupId, setGroupId] = useState<string | null>(project.groupId)
  const [jiraKey, setJiraKey] = useState(project.jiraProjectKey ?? '')
  const [gitProvider, setGitProvider] = useState<GitProvider>(project.gitProvider ?? 'bitbucket')
  const [bbNamespace, setBbNamespace] = useState(project.bitbucketNamespace ?? '')
  const [bbRepo, setBbRepo] = useState(project.bitbucketRepo ?? '')
  const isGithub = gitProvider === 'github'
  const [confirmDelete, setConfirmDelete] = useState(false)

  const [codes, setCodes] = useState<BillingCode[]>([])
  const [newCode, setNewCode] = useState('')
  const [newLabel, setNewLabel] = useState('')

  const loadCodes = useCallback(async () => {
    setCodes(await window.api.billingCodes.listByProject(project.id))
  }, [project.id])

  useEffect(() => {
    loadCodes()
  }, [loadCodes])

  async function addCode(): Promise<void> {
    const code = newCode.trim()
    if (!code) return
    setNewCode('')
    setNewLabel('')
    await window.api.billingCodes.create({ projectId: project.id, code, label: newLabel.trim() })
    await loadCodes()
  }

  async function removeCode(id: string): Promise<void> {
    await window.api.billingCodes.delete(id)
    await loadCodes()
  }

  async function save(): Promise<void> {
    const trimmed = name.trim()
    if (!trimmed) return
    await updateProject(project.id, {
      name: trimmed,
      color,
      isDevProject,
      groupId,
      jiraProjectKey: jiraKey.trim() || null,
      gitProvider: isDevProject ? gitProvider : null,
      bitbucketNamespace: bbNamespace.trim() || null,
      bitbucketRepo: bbRepo.trim() || null
    })
    onClose()
  }

  async function toggleArchive(): Promise<void> {
    await updateProject(project.id, { archived: !project.archived })
    onClose()
  }

  async function remove(): Promise<void> {
    await deleteProject(project.id)
    onClose()
  }

  return (
    <Modal title="Project settings" onClose={onClose}>
      <label className="mb-1 block text-sm font-medium">Name</label>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="mb-4 w-full rounded border border-neutral-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
      />

      <label className="mb-1 block text-sm font-medium">Color</label>
      <div className="mb-4 flex gap-2">
        {PROJECT_COLORS.map((c) => (
          <button
            key={c}
            onClick={() => setColor(c)}
            className={`h-6 w-6 rounded-full ${color === c ? 'ring-2 ring-offset-2 ring-neutral-400 dark:ring-offset-neutral-800' : ''}`}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>

      <label className="mb-4 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={isDevProject}
          onChange={(e) => setIsDevProject(e.target.checked)}
        />
        Development project
      </label>

      <label className="mb-1 block text-sm font-medium">Group</label>
      <select
        value={groupId ?? ''}
        onChange={(e) => setGroupId(e.target.value || null)}
        className="mb-5 w-full rounded border border-neutral-300 bg-transparent px-2 py-2 text-sm dark:border-neutral-600"
      >
        <option value="">Ungrouped</option>
        {groups.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>

      {(jiraConfigured || isDevProject) && (
        <div className="mb-5 border-t border-neutral-200 pt-4 dark:border-neutral-700">
          <label className="mb-2 block text-sm font-medium">Integrations</label>
          <p className="mb-2 text-xs text-neutral-400">
            Configure credentials in ⚙️ Integrations.
          </p>
          <div className="space-y-2">
            {jiraConfigured && (
              <input
                value={jiraKey}
                onChange={(e) => setJiraKey(e.target.value)}
                placeholder="Jira project key (e.g. NET) — optional, scopes the Jira tab"
                className="w-full rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
              />
            )}
            {isDevProject && (
              <>
                <select
                  value={gitProvider}
                  onChange={(e) => setGitProvider(e.target.value as GitProvider)}
                  className="w-full rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600"
                >
                  <option value="bitbucket">Bitbucket</option>
                  <option value="github">GitHub</option>
                </select>
                <div className="flex gap-2">
                  <input
                    value={bbNamespace}
                    onChange={(e) => setBbNamespace(e.target.value)}
                    placeholder={isGithub ? 'GitHub owner (user/org)' : 'Bitbucket workspace/project'}
                    className="w-1/2 rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
                  />
                  <input
                    value={bbRepo}
                    onChange={(e) => setBbRepo(e.target.value)}
                    placeholder={isGithub ? 'repository name' : 'repo slug'}
                    className="w-1/2 rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <div className="mb-5 border-t border-neutral-200 pt-4 dark:border-neutral-700">
        <label className="mb-2 block text-sm font-medium">Billing codes</label>
        <p className="mb-2 text-xs text-neutral-400">
          Used to log time against this project in the Timesheet.
        </p>
        {codes.length > 0 && (
          <ul className="mb-2 space-y-1">
            {codes.map((c) => (
              <li
                key={c.id}
                className="group flex items-center gap-2 rounded bg-neutral-100 px-2 py-1 text-sm dark:bg-neutral-700/50"
              >
                <span className="font-medium">{c.code}</span>
                {c.label && <span className="text-xs text-neutral-400">{c.label}</span>}
                <button
                  onClick={() => removeCode(c.id)}
                  title="Remove code"
                  className="ml-auto hidden text-neutral-400 hover:text-red-500 group-hover:block"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <input
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addCode()}
            placeholder="Code (e.g. PRJ-123)"
            className="w-36 rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
          />
          <input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addCode()}
            placeholder="Label (optional)"
            className="flex-1 rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
          />
          <button
            onClick={addCode}
            disabled={!newCode.trim()}
            className="rounded bg-indigo-600 px-3 py-1 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
          >
            Add
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-neutral-200 pt-4 dark:border-neutral-700">
        <div className="flex gap-2">
          <button
            onClick={toggleArchive}
            className="rounded px-3 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700"
          >
            {project.archived ? 'Unarchive' : 'Archive'}
          </button>
          {confirmDelete ? (
            <button
              onClick={remove}
              className="rounded bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-500"
            >
              Confirm delete
            </button>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              className="rounded px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
            >
              Delete
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <button onClick={onClose} className="rounded px-4 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700">
            Cancel
          </button>
          <button
            onClick={save}
            className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Save
          </button>
        </div>
      </div>
    </Modal>
  )
}
