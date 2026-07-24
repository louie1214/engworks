import { useState } from 'react'
import { Modal } from '../../components/Modal'

const GROUP_COLORS = ['#64748b', '#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#a855f7', '#ec4899']
const ICON_SUGGESTIONS = ['📁', '💻', '🌐', '🔧', '🧪', '📡', '🚀', '🏠', '⭐️']

export interface GroupDraft {
  name: string
  color: string
  icon: string
}

export function GroupDialog({
  mode,
  initial,
  onSubmit,
  onClose
}: {
  mode: 'new' | 'edit'
  initial?: GroupDraft
  onSubmit: (draft: GroupDraft) => void
  onClose: () => void
}): JSX.Element {
  const [name, setName] = useState(initial?.name ?? '')
  const [color, setColor] = useState(initial?.color ?? GROUP_COLORS[0])
  const [icon, setIcon] = useState(initial?.icon ?? '')

  function submit(): void {
    const trimmed = name.trim()
    if (!trimmed) return
    onSubmit({ name: trimmed, color, icon: icon.trim() })
    onClose()
  }

  return (
    <Modal title={mode === 'new' ? 'New group' : 'Edit group'} onClose={onClose}>
      <label className="mb-1 block text-sm font-medium">Name</label>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder="e.g. Network, Development"
        className="mb-4 w-full rounded border border-neutral-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
      />

      <label className="mb-1 block text-sm font-medium">Color</label>
      <div className="mb-4 flex gap-2">
        {GROUP_COLORS.map((c) => (
          <button
            key={c}
            onClick={() => setColor(c)}
            className={`h-6 w-6 rounded-full ${color === c ? 'ring-2 ring-offset-2 ring-neutral-400 dark:ring-offset-neutral-800' : ''}`}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>

      <label className="mb-1 block text-sm font-medium">Icon (optional)</label>
      <div className="mb-5 flex items-center gap-2">
        <input
          value={icon}
          onChange={(e) => setIcon(e.target.value)}
          maxLength={2}
          placeholder="🗂"
          className="w-14 rounded border border-neutral-300 bg-transparent px-2 py-2 text-center text-lg outline-none focus:border-indigo-500 dark:border-neutral-600"
        />
        <div className="flex flex-wrap gap-1">
          {ICON_SUGGESTIONS.map((e) => (
            <button
              key={e}
              onClick={() => setIcon(e)}
              className="rounded px-1 text-lg hover:bg-neutral-100 dark:hover:bg-neutral-700"
            >
              {e}
            </button>
          ))}
          {icon && (
            <button
              onClick={() => setIcon('')}
              className="rounded px-2 text-xs text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-700"
            >
              clear
            </button>
          )}
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <button onClick={onClose} className="rounded px-4 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700">
          Cancel
        </button>
        <button
          onClick={submit}
          disabled={!name.trim()}
          className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {mode === 'new' ? 'Create' : 'Save'}
        </button>
      </div>
    </Modal>
  )
}
