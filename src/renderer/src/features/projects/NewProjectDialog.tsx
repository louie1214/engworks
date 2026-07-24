import { useState } from 'react'
import { useStore } from '../../store'
import { Modal, PROJECT_COLORS } from '../../components/Modal'

export function NewProjectDialog({ onClose }: { onClose: () => void }): JSX.Element {
  const createProject = useStore((s) => s.createProject)
  const [name, setName] = useState('')
  const [color, setColor] = useState(PROJECT_COLORS[0])
  const [isDevProject, setIsDevProject] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(): Promise<void> {
    const trimmed = name.trim()
    if (!trimmed || busy) return
    setBusy(true)
    await createProject({ name: trimmed, color, isDevProject })
    onClose()
  }

  return (
    <Modal title="New project" onClose={onClose}>
      <label className="mb-1 block text-sm font-medium">Name</label>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder="e.g. Core Network Upgrade"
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

      <label className="mb-5 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={isDevProject}
          onChange={(e) => setIsDevProject(e.target.checked)}
        />
        Development project (enables dev tooling later)
      </label>

      <div className="flex justify-end gap-2">
        <button onClick={onClose} className="rounded px-4 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700">
          Cancel
        </button>
        <button
          onClick={submit}
          disabled={!name.trim() || busy}
          className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          Create
        </button>
      </div>
    </Modal>
  )
}
