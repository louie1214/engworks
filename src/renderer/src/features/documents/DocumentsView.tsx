import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Document, DocumentFolder, Project } from '@shared/models'
import { PromptDialog } from '../../components/PromptDialog'

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

type DragPayload = { kind: 'doc' | 'folder'; id: string }
type Dialog =
  | { mode: 'newFolder' }
  | { mode: 'renameFolder'; id: string; name: string }
  | { mode: 'renameFile'; id: string; name: string }
  | null

export function DocumentsView({ project }: { project: Project }): JSX.Element {
  const [docs, setDocs] = useState<Document[]>([])
  const [folders, setFolders] = useState<DocumentFolder[]>([])
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [dropTarget, setDropTarget] = useState<string | 'ROOT' | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  // Internal drag payload (moving a doc/folder). Held in a ref so onDrop can read it — the
  // HTML5 API forbids reading dataTransfer data during dragover.
  const dragging = useRef<DragPayload | null>(null)

  const reload = useCallback(async () => {
    const [d, f] = await Promise.all([
      window.api.documents.list(project.id),
      window.api.documentFolders.list(project.id)
    ])
    setDocs(d)
    setFolders(f)
  }, [project.id])

  useEffect(() => {
    reload()
  }, [reload])

  // Reset to root when switching projects or if the current folder no longer exists.
  useEffect(() => {
    setCurrentFolderId(null)
  }, [project.id])
  useEffect(() => {
    if (currentFolderId && !folders.some((f) => f.id === currentFolderId)) setCurrentFolderId(null)
  }, [folders, currentFolderId])

  const folderById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders])

  const breadcrumb = useMemo(() => {
    const trail: DocumentFolder[] = []
    let cur = currentFolderId ? folderById.get(currentFolderId) : undefined
    while (cur) {
      trail.unshift(cur)
      cur = cur.parentId ? folderById.get(cur.parentId) : undefined
    }
    return trail
  }, [currentFolderId, folderById])

  const subfolders = useMemo(
    () =>
      folders
        .filter((f) => (f.parentId ?? null) === currentFolderId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [folders, currentFolderId]
  )
  const files = useMemo(
    () =>
      docs
        .filter((d) => (d.folderId ?? null) === currentFolderId)
        .sort((a, b) => b.createdAt - a.createdAt),
    [docs, currentFolderId]
  )

  const itemCount = useCallback(
    (fid: string): number =>
      folders.filter((f) => (f.parentId ?? null) === fid).length +
      docs.filter((d) => (d.folderId ?? null) === fid).length,
    [folders, docs]
  )

  async function importInto(folderId: string | null): Promise<void> {
    await window.api.documents.import(project.id, folderId)
    await reload()
  }

  async function importPathsInto(paths: string[], folderId: string | null): Promise<void> {
    if (paths.length === 0) return
    await window.api.documents.importPaths(project.id, paths, folderId)
    await reload()
  }

  async function createFolder(name: string): Promise<void> {
    await window.api.documentFolders.create(project.id, name, currentFolderId)
    await reload()
  }

  async function renameFolder(id: string, name: string): Promise<void> {
    await window.api.documentFolders.rename(id, name)
    await reload()
  }

  async function deleteFolder(id: string, name: string): Promise<void> {
    const n = itemCount(id)
    const msg =
      n > 0
        ? `Delete folder "${name}"? Its ${n} item${n === 1 ? '' : 's'} will move up to the parent folder (files are not deleted).`
        : `Delete folder "${name}"?`
    if (!window.confirm(msg)) return
    await window.api.documentFolders.delete(id)
    await reload()
  }

  /** Apply an in-app drag (move) onto a destination folder (null = root). */
  async function moveInto(dest: string | null): Promise<void> {
    const payload = dragging.current
    dragging.current = null
    if (!payload) return
    if (payload.kind === 'doc') {
      await window.api.documents.move(payload.id, dest)
    } else if (payload.kind === 'folder') {
      if (payload.id === dest) return
      await window.api.documentFolders.move(payload.id, dest)
    }
    await reload()
  }

  function onExternalDrop(e: React.DragEvent, folderId: string | null): void {
    const paths = Array.from(e.dataTransfer.files)
      .map((f) => window.api.getPathForFile(f))
      .filter(Boolean)
    void importPathsInto(paths, folderId)
  }

  /** Handle a drop onto a destination: internal move if dragging, else external file import. */
  function handleDrop(e: React.DragEvent, dest: string | null): void {
    e.preventDefault()
    e.stopPropagation()
    setDragOver(false)
    setDropTarget(null)
    if (dragging.current) void moveInto(dest)
    else if (e.dataTransfer.files.length) onExternalDrop(e, dest)
  }

  async function open(id: string): Promise<void> {
    const err = await window.api.documents.open(id)
    if (err) alert(`Could not open file: ${err}`)
  }

  async function remove(id: string): Promise<void> {
    await window.api.documents.delete(id)
    await reload()
  }

  async function renameFile(id: string, name: string): Promise<void> {
    await window.api.documents.rename(id, name)
    await reload()
  }

  const empty = subfolders.length === 0 && files.length === 0

  return (
    <div
      className={`flex h-full flex-col p-6 ${
        dragOver ? 'bg-indigo-50/60 ring-2 ring-inset ring-indigo-400 dark:bg-indigo-950/30' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault()
        if (!dragging.current && !dragOver) setDragOver(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false)
      }}
      onDrop={(e) => handleDrop(e, currentFolderId)}
    >
      <div className="mb-4 flex items-center gap-3">
        <button
          onClick={() => importInto(currentFolderId)}
          className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          Add files…
        </button>
        <button
          onClick={() => setDialog({ mode: 'newFolder' })}
          className="rounded border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
        >
          New folder
        </button>
        <button
          onClick={async () => {
            const err = await window.api.documents.revealFolder(project.id)
            if (err) alert(`Could not open folder: ${err}`)
          }}
          className="rounded border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
        >
          Reveal in File Manager
        </button>
        <span className="text-xs text-neutral-400">or drag &amp; drop files here</span>
      </div>

      {/* Breadcrumb. Each crumb is also a drop target for moving items up a level. */}
      <div className="mb-3 flex flex-wrap items-center gap-1 text-sm">
        <Crumb
          label="Documents"
          active={currentFolderId === null}
          highlight={dropTarget === 'ROOT'}
          onClick={() => setCurrentFolderId(null)}
          onDragOver={(e) => {
            if (dragging.current) {
              e.preventDefault()
              setDropTarget('ROOT')
            }
          }}
          onDrop={(e) => handleDrop(e, null)}
        />
        {breadcrumb.map((f) => (
          <span key={f.id} className="flex items-center gap-1">
            <span className="text-neutral-300 dark:text-neutral-600">/</span>
            <Crumb
              label={f.name}
              active={f.id === currentFolderId}
              highlight={dropTarget === f.id}
              onClick={() => setCurrentFolderId(f.id)}
              onDragOver={(e) => {
                if (dragging.current) {
                  e.preventDefault()
                  setDropTarget(f.id)
                }
              }}
              onDrop={(e) => handleDrop(e, f.id)}
            />
          </span>
        ))}
      </div>

      {empty ? (
        <div className="flex flex-1 items-center justify-center text-center text-neutral-400">
          {dragOver
            ? 'Drop to add files to this folder.'
            : 'Empty. Add files, drop them here, or create a folder.'}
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
              {subfolders.map((f) => (
                <tr
                  key={f.id}
                  draggable
                  onDragStart={() => (dragging.current = { kind: 'folder', id: f.id })}
                  onDragEnd={() => {
                    dragging.current = null
                    setDropTarget(null)
                  }}
                  onDragOver={(e) => {
                    // Allow dropping a moved item into this folder, or external files.
                    if (dragging.current?.id === f.id) return
                    e.preventDefault()
                    e.stopPropagation()
                    setDropTarget(f.id)
                  }}
                  onDragLeave={() => setDropTarget((t) => (t === f.id ? null : t))}
                  onDrop={(e) => handleDrop(e, f.id)}
                  onClick={() => setCurrentFolderId(f.id)}
                  className={`group cursor-pointer border-b border-neutral-100 dark:border-neutral-800/50 ${
                    dropTarget === f.id
                      ? 'bg-indigo-100 dark:bg-indigo-900/40'
                      : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/30'
                  }`}
                >
                  <td className="py-2 pr-4">
                    <span className="flex items-center gap-2">
                      <span>📁</span>
                      <span className="font-medium">{f.name}</span>
                    </span>
                  </td>
                  <td className="py-2 pr-4 text-neutral-400">
                    {itemCount(f.id)} item{itemCount(f.id) === 1 ? '' : 's'}
                  </td>
                  <td className="py-2 pr-4 text-neutral-500">
                    {new Date(f.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-2 text-right">
                    <span className="hidden gap-3 group-hover:inline-flex">
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          setDialog({ mode: 'renameFolder', id: f.id, name: f.name })
                        }}
                        className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                      >
                        Rename
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          void deleteFolder(f.id, f.name)
                        }}
                        className="text-neutral-400 hover:text-red-500"
                      >
                        Delete
                      </button>
                    </span>
                  </td>
                </tr>
              ))}

              {files.map((d) => (
                <tr
                  key={d.id}
                  draggable
                  onDragStart={() => (dragging.current = { kind: 'doc', id: d.id })}
                  onDragEnd={() => {
                    dragging.current = null
                    setDropTarget(null)
                  }}
                  className="group border-b border-neutral-100 hover:bg-neutral-50 dark:border-neutral-800/50 dark:hover:bg-neutral-800/30"
                >
                  <td className="py-2 pr-4">
                    <span className="flex items-center gap-2">
                      <span className="text-neutral-400">📄</span>
                      <button
                        onClick={() => open(d.id)}
                        className="text-left text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        {d.fileName}
                      </button>
                    </span>
                  </td>
                  <td className="py-2 pr-4 text-neutral-500">{formatSize(d.sizeBytes)}</td>
                  <td className="py-2 pr-4 text-neutral-500">
                    {new Date(d.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-2 text-right">
                    <span className="hidden gap-3 group-hover:inline-flex">
                      <button
                        onClick={() => setDialog({ mode: 'renameFile', id: d.id, name: d.fileName })}
                        className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                      >
                        Rename
                      </button>
                      <button onClick={() => remove(d.id)} className="text-neutral-400 hover:text-red-500">
                        Remove
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-neutral-400">Tip: drag a file or folder onto a folder (or a breadcrumb) to move it.</p>
        </div>
      )}

      {dialog?.mode === 'newFolder' && (
        <PromptDialog
          title="New folder"
          placeholder="Folder name"
          submitLabel="Create"
          onSubmit={(name) => void createFolder(name)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.mode === 'renameFolder' && (
        <PromptDialog
          title="Rename folder"
          initialValue={dialog.name}
          submitLabel="Rename"
          onSubmit={(name) => void renameFolder(dialog.id, name)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.mode === 'renameFile' && (
        <PromptDialog
          title="Rename file"
          initialValue={dialog.name}
          submitLabel="Rename"
          onSubmit={(name) => void renameFile(dialog.id, name)}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}

function Crumb({
  label,
  active,
  highlight,
  onClick,
  onDragOver,
  onDrop
}: {
  label: string
  active: boolean
  highlight: boolean
  onClick: () => void
  onDragOver: (e: React.DragEvent) => void
  onDrop: (e: React.DragEvent) => void
}): JSX.Element {
  return (
    <button
      onClick={onClick}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`rounded px-2 py-0.5 ${
        highlight
          ? 'bg-indigo-100 dark:bg-indigo-900/40'
          : active
            ? 'font-semibold text-neutral-800 dark:text-neutral-100'
            : 'text-indigo-600 hover:underline dark:text-indigo-400'
      }`}
    >
      {label}
    </button>
  )
}
