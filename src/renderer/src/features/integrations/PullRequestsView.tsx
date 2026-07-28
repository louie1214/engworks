import { useCallback, useEffect, useState } from 'react'
import type { BitbucketPr, BitbucketPrDetail, GitProvider, Project } from '@shared/models'
import { Modal } from '../../components/Modal'
import { DiffView } from '../git/DiffView'

export function PullRequestsView({ project }: { project: Project }): JSX.Element {
  const [prs, setPrs] = useState<BitbucketPr[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<number | null>(null)
  const [showCreate, setShowCreate] = useState(false)

  const provider: GitProvider = project.gitProvider ?? 'bitbucket'
  const ns = project.bitbucketNamespace
  const slug = project.bitbucketRepo
  const mapped = !!ns && !!slug

  const reload = useCallback(async () => {
    if (!mapped) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      setPrs(await window.api.integrations.prList(provider, ns!, slug!))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [mapped, provider, ns, slug])

  useEffect(() => {
    reload()
  }, [reload])

  if (!mapped) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-neutral-400">
        <p className="text-lg">No repository linked</p>
        <p className="max-w-sm text-sm">
          Set this project&apos;s git provider and repo (owner + name) in its settings (the ⋯ next to
          its name) to see pull requests.
        </p>
      </div>
    )
  }

  return (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col p-6">
        <div className="mb-3 flex items-center gap-3">
          <h2 className="text-sm font-semibold">Open pull requests</h2>
          <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-500 dark:bg-neutral-800">
            {ns}/{slug}
          </span>
          <div className="ml-auto flex gap-2">
            <button onClick={() => setShowCreate(true)} className="rounded bg-indigo-600 px-3 py-1 text-sm font-medium text-white hover:bg-indigo-500">
              New PR
            </button>
            <button onClick={reload} disabled={loading} className="rounded border border-neutral-300 px-3 py-1 text-sm hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-800">
              Refresh
            </button>
          </div>
        </div>

        {error ? (
          <div className="rounded bg-red-50 p-3 text-sm text-red-600 dark:bg-red-950/40">{error}</div>
        ) : loading ? (
          <div className="text-sm text-neutral-400">Loading…</div>
        ) : prs.length === 0 ? (
          <div className="text-sm text-neutral-400">No open pull requests.</div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {prs.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelected(p.id)}
                className={`flex w-full items-center gap-3 border-b border-neutral-100 py-2 text-left dark:border-neutral-800/50 ${
                  selected === p.id ? 'bg-indigo-50 dark:bg-indigo-900/30' : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/30'
                }`}
              >
                <span className="shrink-0 font-mono text-xs text-neutral-400">#{p.id}</span>
                <span className="min-w-0 flex-1 truncate text-sm">{p.title}</span>
                <span className="shrink-0 font-mono text-xs text-neutral-400">
                  {p.source} → {p.target}
                </span>
                {p.author && <span className="shrink-0 text-xs text-neutral-400">{p.author}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {selected != null && (
        <PrDetailPanel
          provider={provider}
          ns={ns!}
          slug={slug!}
          id={selected}
          onClose={() => setSelected(null)}
          onChanged={reload}
        />
      )}
      {showCreate && (
        <CreatePrDialog
          provider={provider}
          ns={ns!}
          slug={slug!}
          onClose={() => setShowCreate(false)}
          onCreated={reload}
        />
      )}
    </div>
  )
}

function CreatePrDialog({
  provider,
  ns,
  slug,
  onClose,
  onCreated
}: {
  provider: GitProvider
  ns: string
  slug: string
  onClose: () => void
  onCreated: () => void
}): JSX.Element {
  const [title, setTitle] = useState('')
  const [source, setSource] = useState('')
  const [target, setTarget] = useState('')
  const [description, setDescription] = useState('')
  const [branches, setBranches] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    window.api.integrations
      .prBranches(provider, ns, slug)
      .then((list) => {
        setBranches(list)
        const def = list.find((b) => b === 'main' || b === 'master') ?? list[0] ?? ''
        setTarget(def)
        setSource(list.find((b) => b !== def) ?? '')
      })
      .catch(() => setBranches([])) // fall back to free-text inputs
  }, [provider, ns, slug])

  async function submit(): Promise<void> {
    if (!title.trim() || !source.trim() || !target.trim()) return
    setBusy(true)
    setError('')
    const res = await window.api.integrations.prCreate(provider, ns, slug, {
      title: title.trim(),
      source: source.trim(),
      target: target.trim(),
      description
    })
    setBusy(false)
    if (res.ok) {
      onCreated()
      onClose()
    } else {
      setError(res.message)
    }
  }

  const input = 'w-full rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600'
  return (
    <Modal title="New pull request" onClose={onClose}>
      <div className="space-y-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className={input} autoFocus />
        <div className="flex items-center gap-2">
          {branches.length > 0 ? (
            <>
              <select value={source} onChange={(e) => setSource(e.target.value)} className={input}>
                <option value="">source branch…</option>
                {branches.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
              <span className="text-neutral-400">→</span>
              <select value={target} onChange={(e) => setTarget(e.target.value)} className={input}>
                <option value="">target branch…</option>
                {branches.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <>
              <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="source branch" className={input} />
              <span className="text-neutral-400">→</span>
              <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="target branch" className={input} />
            </>
          )}
        </div>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optional)" rows={4} className={`${input} resize-y`} />
        {error && <p className="whitespace-pre-wrap text-xs text-red-500">{error}</p>}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className="rounded px-4 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700">
          Cancel
        </button>
        <button
          onClick={submit}
          disabled={busy || !title.trim() || !source.trim() || !target.trim()}
          className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          Create
        </button>
      </div>
    </Modal>
  )
}

function PrDetailPanel({
  provider,
  ns,
  slug,
  id,
  onClose,
  onChanged
}: {
  provider: GitProvider
  ns: string
  slug: string
  id: number
  onClose: () => void
  onChanged: () => void
}): JSX.Element {
  const [detail, setDetail] = useState<BitbucketPrDetail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [diff, setDiff] = useState<string | null>(null)
  const [diffLoading, setDiffLoading] = useState(false)

  const load = useCallback(() => {
    setDetail(null)
    setError('')
    setDiff(null)
    window.api.integrations
      .prDetail(provider, ns, slug, id)
      .then(setDetail)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [provider, ns, slug, id])

  async function toggleDiff(): Promise<void> {
    if (diff !== null) {
      setDiff(null)
      return
    }
    setDiffLoading(true)
    try {
      setDiff(await window.api.integrations.prDiff(provider, ns, slug, id))
    } catch (e) {
      setDiff(`Error loading diff: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setDiffLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [load])

  async function approve(): Promise<void> {
    setBusy(true)
    setNote('')
    const res = await window.api.integrations.prApprove(provider, ns, slug, id)
    setBusy(false)
    setNote(res.message)
    if (res.ok) load()
  }

  async function merge(): Promise<void> {
    if (!window.confirm(`Merge PR #${id} (${detail?.source} → ${detail?.target})?`)) return
    setBusy(true)
    setNote('')
    const res = await window.api.integrations.prMerge(provider, ns, slug, id, detail?.version ?? null)
    setBusy(false)
    setNote(res.message)
    if (res.ok) onChanged()
  }

  return (
    <div className="flex w-96 shrink-0 flex-col border-l border-neutral-200 dark:border-neutral-800">
      <div className="flex items-center gap-2 border-b border-neutral-200 p-3 dark:border-neutral-800">
        <span className="font-mono text-sm text-neutral-400">#{id}</span>
        <button
          onClick={() => detail && window.open(detail.url, '_blank')}
          className="text-xs text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
        >
          Open in browser ↗
        </button>
        <button onClick={onClose} className="ml-auto text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200">
          ✕
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {error ? (
          <div className="rounded bg-red-50 p-2 text-sm text-red-600 dark:bg-red-950/40">{error}</div>
        ) : !detail ? (
          <div className="text-sm text-neutral-400">Loading…</div>
        ) : (
          <>
            <div className="mb-1 text-sm font-medium">{detail.title}</div>
            <div className="mb-2 text-xs text-neutral-400">
              <span className="font-mono">{detail.source} → {detail.target}</span> · {detail.state} ·{' '}
              {detail.author}
            </div>
            <div className="mb-3 flex items-center gap-2">
              <button
                onClick={approve}
                disabled={busy}
                className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-700"
              >
                Approve
              </button>
              <button
                onClick={merge}
                disabled={busy}
                className="rounded bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                Merge
              </button>
              <button
                onClick={toggleDiff}
                disabled={diffLoading}
                className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-700"
              >
                {diffLoading ? 'Loading…' : diff !== null ? 'Hide changes' : 'View changes'}
              </button>
              {note && <span className="text-xs text-neutral-500">{note}</span>}
            </div>
            <div className="mb-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-neutral-400">Reviewers</div>
              {detail.reviewers.length === 0 ? (
                <div className="text-xs text-neutral-400">None</div>
              ) : (
                detail.reviewers.map((r) => (
                  <div key={r.name} className="flex items-center gap-2 text-sm">
                    <span className={r.approved ? 'text-emerald-600' : 'text-neutral-400'}>
                      {r.approved ? '✓' : '○'}
                    </span>
                    <span>{r.name}</span>
                  </div>
                ))
              )}
            </div>
            {detail.description && (
              <pre className="whitespace-pre-wrap border-t border-neutral-100 pt-2 text-xs text-neutral-600 dark:border-neutral-800/50 dark:text-neutral-300">
                {detail.description}
              </pre>
            )}
            {diff !== null && (
              <div className="mt-3 flex h-[55vh] flex-col overflow-hidden rounded border border-neutral-200 dark:border-neutral-800">
                <DiffView text={diff} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
