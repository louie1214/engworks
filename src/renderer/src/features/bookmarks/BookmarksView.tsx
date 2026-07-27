import { useCallback, useEffect, useState } from 'react'
import type { Bookmark, Project } from '@shared/models'

/** Prepend https:// when the user omits a scheme, so window.open resolves it as an absolute URL. */
function normalizeUrl(url: string): string {
  const u = url.trim()
  if (!u) return u
  return /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`
}

function hostOf(url: string): string {
  try {
    return new URL(normalizeUrl(url)).host || url
  } catch {
    return url
  }
}

type EditState = { id: string; title: string; url: string; description: string } | null

const inputCls =
  'rounded border border-neutral-300 bg-transparent px-2 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600'

export function BookmarksView({ project }: { project: Project }): JSX.Element {
  const [items, setItems] = useState<Bookmark[]>([])
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [description, setDescription] = useState('')
  const [editing, setEditing] = useState<EditState>(null)

  const reload = useCallback(async () => {
    setItems(await window.api.bookmarks.list(project.id))
  }, [project.id])

  useEffect(() => {
    reload()
  }, [reload])

  async function add(): Promise<void> {
    const u = url.trim()
    if (!u) return
    await window.api.bookmarks.create({
      projectId: project.id,
      url: u,
      title: title.trim(),
      description: description.trim()
    })
    setTitle('')
    setUrl('')
    setDescription('')
    await reload()
  }

  function open(u: string): void {
    window.open(normalizeUrl(u), '_blank')
  }

  async function remove(id: string): Promise<void> {
    await window.api.bookmarks.delete(id)
    await reload()
  }

  async function saveEdit(): Promise<void> {
    if (!editing || !editing.url.trim()) return
    await window.api.bookmarks.update(editing.id, {
      title: editing.title.trim(),
      url: editing.url.trim(),
      description: editing.description.trim()
    })
    setEditing(null)
    await reload()
  }

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder="URL (web page, SharePoint, …)"
          className={`min-w-64 flex-1 ${inputCls}`}
        />
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder="Title (optional)"
          className={`w-44 ${inputCls}`}
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder="Note (optional)"
          className={`w-44 ${inputCls}`}
        />
        <button
          onClick={add}
          disabled={!url.trim()}
          className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          Add bookmark
        </button>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-1 items-center justify-center text-center text-neutral-400">
          No bookmarks yet. Add a link to a web page, SharePoint site, or anything relevant to this project.
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          <ul className="space-y-1">
            {items.map((b) =>
              editing?.id === b.id ? (
                <li
                  key={b.id}
                  className="rounded border border-indigo-300 p-3 dark:border-indigo-700"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={editing.url}
                      onChange={(e) => setEditing({ ...editing, url: e.target.value })}
                      placeholder="URL"
                      className={`min-w-64 flex-1 ${inputCls}`}
                    />
                    <input
                      value={editing.title}
                      onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                      placeholder="Title"
                      className={`w-44 ${inputCls}`}
                    />
                    <input
                      value={editing.description}
                      onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                      placeholder="Note"
                      className={`w-44 ${inputCls}`}
                    />
                    <button
                      onClick={saveEdit}
                      className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500"
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setEditing(null)}
                      className="rounded px-3 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700"
                    >
                      Cancel
                    </button>
                  </div>
                </li>
              ) : (
                <li
                  key={b.id}
                  className="group flex items-start gap-3 rounded border border-neutral-100 px-3 py-2 hover:bg-neutral-50 dark:border-neutral-800/60 dark:hover:bg-neutral-800/30"
                >
                  <span className="pt-0.5 text-neutral-400">🔖</span>
                  <div className="min-w-0 flex-1">
                    <button
                      onClick={() => open(b.url)}
                      title={b.url}
                      className="block max-w-full truncate text-left text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {b.title || b.url}
                    </button>
                    <div className="truncate text-xs text-neutral-400">{hostOf(b.url)}</div>
                    {b.description && (
                      <div className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-300">{b.description}</div>
                    )}
                  </div>
                  <div className="hidden shrink-0 gap-3 pt-0.5 text-xs group-hover:flex">
                    <button
                      onClick={() => setEditing({ id: b.id, title: b.title, url: b.url, description: b.description })}
                      className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                    >
                      Edit
                    </button>
                    <button onClick={() => remove(b.id)} className="text-neutral-400 hover:text-red-500">
                      Remove
                    </button>
                  </div>
                </li>
              )
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
