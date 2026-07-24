import { useState } from 'react'
import { Modal } from './Modal'

/**
 * A small text-input modal — replacement for window.prompt(), which Electron does not support.
 */
export function PromptDialog({
  title,
  placeholder,
  initialValue = '',
  submitLabel = 'Save',
  onSubmit,
  onClose
}: {
  title: string
  placeholder?: string
  initialValue?: string
  submitLabel?: string
  onSubmit: (value: string) => void
  onClose: () => void
}): JSX.Element {
  const [value, setValue] = useState(initialValue)

  function submit(): void {
    const trimmed = value.trim()
    if (!trimmed) return
    onSubmit(trimmed)
    onClose()
  }

  return (
    <Modal title={title} onClose={onClose}>
      <input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit()
          if (e.key === 'Escape') onClose()
        }}
        placeholder={placeholder}
        className="mb-4 w-full rounded border border-neutral-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
      />
      <div className="flex justify-end gap-2">
        <button
          onClick={onClose}
          className="rounded px-4 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700"
        >
          Cancel
        </button>
        <button
          onClick={submit}
          disabled={!value.trim()}
          className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {submitLabel}
        </button>
      </div>
    </Modal>
  )
}
