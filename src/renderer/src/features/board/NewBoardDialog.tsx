import { useState } from 'react'
import { Modal } from '../../components/Modal'
import type { BoardType } from '@shared/models'

const TYPES: { value: BoardType; label: string; desc: string }[] = [
  { value: 'standard', label: 'Standard', desc: 'Free-form canvas — shapes, connectors, and drawing.' },
  { value: 'mindmap', label: 'Mindmap', desc: 'Central node with auto-arranged hierarchical branches.' }
]

export function NewBoardDialog({
  onCreate,
  onClose
}: {
  onCreate: (name: string, type: BoardType) => void
  onClose: () => void
}): JSX.Element {
  const [name, setName] = useState('')
  const [type, setType] = useState<BoardType>('standard')

  function submit(): void {
    onCreate(name.trim() || (type === 'mindmap' ? 'Mindmap' : 'Board'), type)
    onClose()
  }

  return (
    <Modal title="New board" onClose={onClose}>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder="Board name"
        className="mb-3 w-full rounded border border-neutral-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
      />
      <div className="space-y-2">
        {TYPES.map((t) => (
          <button
            key={t.value}
            onClick={() => setType(t.value)}
            className={`block w-full rounded-lg border p-3 text-left ${
              type === t.value
                ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40'
                : 'border-neutral-200 hover:border-neutral-300 dark:border-neutral-700'
            }`}
          >
            <div className="text-sm font-medium">{t.label}</div>
            <div className="mt-0.5 text-xs text-neutral-500">{t.desc}</div>
          </button>
        ))}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className="rounded px-4 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700">
          Cancel
        </button>
        <button
          onClick={submit}
          className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          Create
        </button>
      </div>
    </Modal>
  )
}
