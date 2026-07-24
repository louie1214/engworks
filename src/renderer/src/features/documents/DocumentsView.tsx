import { useCallback, useEffect, useState } from 'react'
import type { Document, Project } from '@shared/models'

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function DocumentsView({ project }: { project: Project }): JSX.Element {
  const [docs, setDocs] = useState<Document[]>([])
  const [dragOver, setDragOver] = useState(false)

  const reload = useCallback(async () => {
    setDocs(await window.api.documents.list(project.id))
  }, [project.id])

  useEffect(() => {
    reload()
  }, [reload])

  async function addFiles(): Promise<void> {
    await window.api.documents.import(project.id)
    await reload()
  }

  async function importPaths(paths: string[]): Promise<void> {
    if (paths.length === 0) return
    await window.api.documents.importPaths(project.id, paths)
    await reload()
  }

  function onDrop(e: React.DragEvent): void {
    e.preventDefault()
    setDragOver(false)
    const paths = Array.from(e.dataTransfer.files)
      .map((f) => window.api.getPathForFile(f))
      .filter(Boolean)
    void importPaths(paths)
  }

  async function open(id: string): Promise<void> {
    const err = await window.api.documents.open(id)
    if (err) alert(`Could not open file: ${err}`)
  }

  async function revealFolder(): Promise<void> {
    const err = await window.api.documents.revealFolder(project.id)
    if (err) alert(`Could not open folder: ${err}`)
  }

  async function remove(id: string): Promise<void> {
    await window.api.documents.delete(id)
    await reload()
  }

  return (
    <div
      className={`flex h-full flex-col p-6 ${
        dragOver ? 'bg-indigo-50/60 ring-2 ring-inset ring-indigo-400 dark:bg-indigo-950/30' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault()
        if (!dragOver) setDragOver(true)
      }}
      onDragLeave={(e) => {
        // Only clear when leaving the container itself (not moving between children).
        if (e.currentTarget === e.target) setDragOver(false)
      }}
      onDrop={onDrop}
    >
      <div className="mb-4 flex items-center gap-3">
        <button
          onClick={addFiles}
          className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          Add files…
        </button>
        <button
          onClick={revealFolder}
          className="rounded border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
        >
          Reveal in File Manager
        </button>
        <span className="text-xs text-neutral-400">or drag &amp; drop files here</span>
      </div>

      {docs.length === 0 ? (
        <div className="flex flex-1 items-center justify-center text-center text-neutral-400">
          {dragOver ? 'Drop to add files to this project.' : 'No documents yet. Add or drop files to keep them with this project.'}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-neutral-400">
              <tr className="border-b border-neutral-200 dark:border-neutral-800">
                <th className="py-2 pr-4 font-medium">Name</th>
                <th className="py-2 pr-4 font-medium">Size</th>
                <th className="py-2 pr-4 font-medium">Added</th>
                <th className="py-2"></th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr
                  key={d.id}
                  className="group border-b border-neutral-100 hover:bg-neutral-50 dark:border-neutral-800/50 dark:hover:bg-neutral-800/30"
                >
                  <td className="py-2 pr-4">
                    <button
                      onClick={() => open(d.id)}
                      className="text-left text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {d.fileName}
                    </button>
                  </td>
                  <td className="py-2 pr-4 text-neutral-500">{formatSize(d.sizeBytes)}</td>
                  <td className="py-2 pr-4 text-neutral-500">
                    {new Date(d.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-2 text-right">
                    <button
                      onClick={() => remove(d.id)}
                      className="hidden text-neutral-400 hover:text-red-500 group-hover:inline"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
