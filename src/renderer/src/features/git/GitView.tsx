import { useCallback, useEffect, useRef, useState } from 'react'
import type { GitCommit, GitFile, GitProvider, GitStatus, Project, ProjectUpdateInput } from '@shared/models'
import { useStore } from '../../store'
import { PromptDialog } from '../../components/PromptDialog'
import { GitGraph, CommitDetailPanel } from './GitGraph'
import { DiffView } from './DiffView'
import { parseGitRemote, pickRemote } from './parseRemote'

export function GitView({ project }: { project: Project }): JSX.Element {
  const updateProject = useStore((s) => s.updateProject)
  const onUpdate = (patch: ProjectUpdateInput): Promise<void> => updateProject(project.id, patch)

  if (!project.repoPath) {
    return <RepoSetup project={project} onUpdate={onUpdate} />
  }
  return <RepoPanel key={project.repoPath} project={project} onUpdate={onUpdate} />
}

type HostCfg = { type: 'cloud' | 'server'; baseUrl: string } | null

/** Provider name for display. */
function providerLabel(provider: GitProvider): string {
  return provider === 'github' ? 'GitHub' : 'Bitbucket'
}

/** Derive an HTTPS clone URL from the repo mapping + configured host. Empty if unmappable. */
function deriveCloneUrl(project: Project, provider: GitProvider, cfg: HostCfg): string {
  const ns = project.bitbucketNamespace
  const slug = project.bitbucketRepo
  if (!ns || !slug) return ''
  if (provider === 'github') {
    // GHES: clone host = the web host (baseUrl). Cloud: github.com.
    if (cfg?.type === 'server' && cfg.baseUrl) return `${cfg.baseUrl.replace(/\/$/, '')}/${ns}/${slug}.git`
    return `https://github.com/${ns}/${slug}.git`
  }
  if (cfg?.type === 'server' && cfg.baseUrl) return `${cfg.baseUrl.replace(/\/$/, '')}/scm/${ns}/${slug}.git`
  return `https://bitbucket.org/${ns}/${slug}.git`
}

function RepoSetup({
  project,
  onUpdate
}: {
  project: Project
  onUpdate: (patch: ProjectUpdateInput) => Promise<void>
}): JSX.Element {
  const provider: GitProvider = project.gitProvider ?? 'bitbucket'
  const cfg = useStore((s) => s.integrations[provider])
  const mapped = !!project.bitbucketNamespace && !!project.bitbucketRepo
  // When nothing is configured yet, let the user pick which side to set up first.
  const [choice, setChoice] = useState<'choice' | 'local' | 'online'>(mapped ? 'local' : 'choice')

  if (mapped || choice === 'local') {
    return (
      <LocalSetup
        project={project}
        provider={provider}
        cfg={cfg}
        onLink={(path) => onUpdate({ repoPath: path })}
        onBack={mapped ? undefined : () => setChoice('choice')}
      />
    )
  }

  if (choice === 'online') {
    return (
      <OnlineSetup
        provider={provider}
        onSave={(namespace, slug) =>
          onUpdate({ gitProvider: provider, bitbucketNamespace: namespace, bitbucketRepo: slug })
        }
        onBack={() => setChoice('choice')}
      />
    )
  }

  return (
    <div className="mx-auto flex h-full max-w-md flex-col justify-center gap-4 p-6">
      <div>
        <h2 className="text-lg font-medium">Set up this project&apos;s repository</h2>
        <p className="mt-1 text-sm text-neutral-400">
          Start from a local folder you already have, or configure the online repo and clone it.
        </p>
      </div>
      <button
        onClick={() => setChoice('local')}
        className="rounded-lg border border-neutral-200 p-4 text-left hover:border-indigo-400 dark:border-neutral-700"
      >
        <div className="font-medium">💻 Start from a local repository</div>
        <div className="mt-0.5 text-sm text-neutral-400">Link an existing folder or clone from a URL.</div>
      </button>
      <button
        onClick={() => setChoice('online')}
        className="rounded-lg border border-neutral-200 p-4 text-left hover:border-indigo-400 dark:border-neutral-700"
      >
        <div className="font-medium">🔗 Configure the online repo</div>
        <div className="mt-0.5 text-sm text-neutral-400">
          Set the {providerLabel(provider)} repo (owner + name), then clone it locally.
        </div>
      </button>
    </div>
  )
}

function OnlineSetup({
  provider,
  onSave,
  onBack
}: {
  provider: GitProvider
  onSave: (namespace: string, slug: string) => void
  onBack: () => void
}): JSX.Element {
  const [namespace, setNamespace] = useState('')
  const [slug, setSlug] = useState('')
  const gh = provider === 'github'
  return (
    <div className="mx-auto flex h-full max-w-md flex-col justify-center gap-3 p-6">
      <button onClick={onBack} className="self-start text-sm text-indigo-600 hover:underline dark:text-indigo-400">
        ← back
      </button>
      <h2 className="text-lg font-medium">Configure the {providerLabel(provider)} repo</h2>
      <p className="text-sm text-neutral-400">
        {gh
          ? 'Enter the GitHub owner (user or org) and the repository name.'
          : 'Enter the Bitbucket workspace (Cloud) or project key (Server) and the repository slug.'}{' '}
        Credentials are set in ⚙️ Integrations.
      </p>
      <input
        value={namespace}
        onChange={(e) => setNamespace(e.target.value)}
        placeholder={gh ? 'owner (user / org)' : 'workspace / project key'}
        className="w-full rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
      />
      <input
        value={slug}
        onChange={(e) => setSlug(e.target.value)}
        placeholder={gh ? 'repository name' : 'repository slug'}
        className="w-full rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
      />
      <button
        onClick={() => onSave(namespace.trim(), slug.trim())}
        disabled={!namespace.trim() || !slug.trim()}
        className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
      >
        Save & continue
      </button>
    </div>
  )
}

function LocalSetup({
  project,
  provider,
  cfg,
  onLink,
  onBack
}: {
  project: Project
  provider: GitProvider
  cfg: HostCfg
  onLink: (path: string) => void
  onBack?: () => void
}): JSX.Element {
  const mapped = !!project.bitbucketNamespace && !!project.bitbucketRepo
  const [url, setUrl] = useState(() => deriveCloneUrl(project, provider, cfg))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function linkExisting(): Promise<void> {
    setError('')
    const path = await window.api.git.pickFolder()
    if (!path) return
    if (!(await window.api.git.isRepo(path))) {
      setError(`That folder isn't a git repository: ${path}`)
      return
    }
    onLink(path)
  }

  async function clone(): Promise<void> {
    setError('')
    if (!url.trim()) {
      setError('Enter a repository URL to clone.')
      return
    }
    const parent = await window.api.git.pickFolder()
    if (!parent) return
    setBusy(true)
    const res = await window.api.git.clone(url.trim(), parent)
    setBusy(false)
    if (res.ok && res.path) onLink(res.path)
    else setError(res.message || 'Clone failed')
  }

  return (
    <div className="mx-auto flex h-full max-w-md flex-col justify-center gap-4 p-6">
      {onBack && (
        <button onClick={onBack} className="self-start text-sm text-indigo-600 hover:underline dark:text-indigo-400">
          ← back
        </button>
      )}
      {mapped && (
        <div className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-700">
          <div className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
            Linked online repository
          </div>
          <div className="mt-1 font-mono text-sm">
            {project.bitbucketNamespace}/{project.bitbucketRepo}
          </div>
          <div className="mt-0.5 text-xs text-neutral-400">
            {providerLabel(provider)}{' '}
            {cfg ? (cfg.type === 'server' ? 'Server' : 'Cloud') : '(not configured)'}
          </div>
        </div>
      )}

      <div>
        <label className="mb-1 block text-sm font-medium">Clone from remote</label>
        <p className="mb-2 text-xs text-neutral-400">
          Clone to a local folder using your system git credentials (SSH keys / credential helper).
        </p>
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://… or git@host:namespace/repo.git"
          className="mb-2 w-full rounded border border-neutral-300 bg-transparent px-2 py-1 font-mono text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
        />
        <button
          onClick={clone}
          disabled={busy || !url.trim()}
          className="w-full rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
        >
          {busy ? 'Cloning…' : 'Choose folder & clone'}
        </button>
      </div>

      <div className="flex items-center gap-2 text-xs text-neutral-400">
        <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-700" />
        or
        <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-700" />
      </div>

      <button
        onClick={linkExisting}
        disabled={busy}
        className="w-full rounded border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-800"
      >
        Link an existing local folder…
      </button>

      {error && <p className="whitespace-pre-wrap text-sm text-red-500">{error}</p>}
    </div>
  )
}

function statusChar(f: GitFile): string {
  if (f.untracked) return 'U'
  return (f.staged ? f.index : f.workTree).trim() || 'M'
}

function RepoPanel({
  project,
  onUpdate
}: {
  project: Project
  onUpdate: (patch: ProjectUpdateInput) => Promise<void>
}): JSX.Element {
  const repoPath = project.repoPath as string
  const [status, setStatus] = useState<GitStatus | null>(null)
  const [dismissedDetect, setDismissedDetect] = useState(false)
  const [commits, setCommits] = useState<GitCommit[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [mode, setMode] = useState<'working' | 'graph'>('working')
  const [selectedFile, setSelectedFile] = useState<{ path: string; staged: boolean; untracked: boolean } | null>(null)
  const [selectedCommit, setSelectedCommit] = useState<string | null>(null)
  const [diffVersion, setDiffVersion] = useState(0)

  const reload = useCallback(async () => {
    const [s, log] = await Promise.all([
      window.api.git.status(repoPath),
      window.api.git.log(repoPath, 1)
    ])
    setStatus(s)
    setCommits(log)
  }, [repoPath])

  useEffect(() => {
    reload()
  }, [reload])

  // Auto-refresh: poll git status while the Git tab is open AND the window is focused, and refresh
  // immediately when the window regains focus (e.g. after editing files in another app). Cheap —
  // `git status` is fast, and polling pauses whenever the window is blurred or hidden.
  const busyRef = useRef(false)
  useEffect(() => {
    busyRef.current = busy
  }, [busy])
  useEffect(() => {
    const canPoll = (): boolean => document.visibilityState === 'visible' && document.hasFocus()
    const id = setInterval(() => {
      if (!busyRef.current && canPoll()) reload()
    }, 4000)
    const onFocus = (): void => {
      if (!busyRef.current) reload()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [reload])

  // Drop the diff selection if the file no longer exists in the side it was opened from.
  useEffect(() => {
    if (!selectedFile || !status) return
    const ok = status.files.some(
      (f) =>
        f.path === selectedFile.path &&
        (selectedFile.staged ? f.staged : selectedFile.untracked ? f.untracked : f.unstaged)
    )
    if (!ok) setSelectedFile(null)
  }, [status, selectedFile])

  async function act(fn: () => Promise<{ ok: boolean; message: string } | void>): Promise<void> {
    setBusy(true)
    setFeedback('')
    try {
      const res = await fn()
      if (res && !res.ok) setFeedback(res.message || 'Command failed')
      else if (res && res.message) setFeedback(res.message)
    } finally {
      setBusy(false)
      await reload()
      setDiffVersion((v) => v + 1) // refresh any open working diff after an action
    }
  }

  const staged = status?.files.filter((f) => f.staged) ?? []
  const unstaged = status?.files.filter((f) => f.unstaged) ?? []

  // Offer to detect the online repo from the git remote when it isn't mapped yet.
  const remote = status ? pickRemote(status.remotes) : null
  const detected =
    !project.bitbucketNamespace && !project.bitbucketRepo && remote ? parseGitRemote(remote.url) : null

  // Infer the hosted provider from the remote URL host (GitHub vs Bitbucket).
  const detectedProvider: GitProvider = remote && /github/i.test(remote.url) ? 'github' : 'bitbucket'

  function acceptDetected(): void {
    if (!detected) return
    if (
      window.confirm(
        `Link this project to ${providerLabel(detectedProvider)} repo "${detected.namespace}/${detected.slug}" detected from ${remote?.name}?`
      )
    ) {
      onUpdate({
        gitProvider: detectedProvider,
        bitbucketNamespace: detected.namespace,
        bitbucketRepo: detected.slug
      })
    }
  }

  async function commit(): Promise<void> {
    const msg = message.trim()
    if (!msg) return
    await act(async () => {
      const res = await window.api.git.commit(repoPath, msg)
      if (res.ok) setMessage('')
      return res
    })
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-neutral-200 px-6 py-3 dark:border-neutral-800">
        {status ? (
          <BranchMenu
            current={status.branch}
            branches={status.branches}
            remoteBranches={status.remoteBranches}
            busy={busy}
            onSwitch={(b) => act(() => window.api.git.checkout(repoPath, b))}
            onCheckoutRemote={(r) => act(() => window.api.git.checkoutRemote(repoPath, r))}
            onCreate={(n) => act(() => window.api.git.createBranch(repoPath, n))}
            onDelete={(n) => act(() => window.api.git.deleteBranch(repoPath, n))}
          />
        ) : (
          <span className="rounded bg-neutral-100 px-2 py-1 font-mono text-sm dark:bg-neutral-800">…</span>
        )}
        {status && (status.ahead > 0 || status.behind > 0) && (
          <span className="text-sm text-neutral-500">
            {status.ahead > 0 && <>↑{status.ahead} </>}
            {status.behind > 0 && <>↓{status.behind}</>}
          </span>
        )}
        {status?.upstream && <span className="text-xs text-neutral-400">→ {status.upstream}</span>}

        <div className="ml-auto flex items-center gap-2">
          <div className="flex overflow-hidden rounded border border-neutral-300 dark:border-neutral-600">
            {(['working', 'graph'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3 py-1 text-sm capitalize ${
                  mode === m ? 'bg-indigo-600 text-white' : 'hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <button onClick={reload} disabled={busy} className="rounded border border-neutral-300 px-3 py-1 text-sm hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-800">
            Refresh
          </button>
          <button onClick={() => act(() => window.api.git.fetch(repoPath))} disabled={busy} title="git fetch --all --prune" className="rounded border border-neutral-300 px-3 py-1 text-sm hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-800">
            Fetch
          </button>
          <button onClick={() => act(() => window.api.git.pull(repoPath))} disabled={busy} className="rounded border border-neutral-300 px-3 py-1 text-sm hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-800">
            Pull
          </button>
          {status && !status.upstream ? (
            <button
              onClick={() =>
                act(() =>
                  window.api.git.publishBranch(repoPath, status.remotes[0]?.name ?? 'origin', status.branch)
                )
              }
              disabled={busy || status.remotes.length === 0}
              title={status.remotes.length === 0 ? 'No remote configured' : `Push -u ${status.remotes[0]?.name ?? 'origin'} ${status.branch}`}
              className="rounded bg-emerald-600 px-3 py-1 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
            >
              Publish
            </button>
          ) : (
            <button onClick={() => act(() => window.api.git.push(repoPath))} disabled={busy} className="rounded bg-indigo-600 px-3 py-1 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-40">
              Push
            </button>
          )}
          <StashMenu repoPath={repoPath} busy={busy} onAction={act} />
          <OpenMenu repoPath={repoPath} onFeedback={setFeedback} />
        </div>
      </div>

      <div className="flex items-center gap-2 px-6 pt-2 text-xs text-neutral-400">
        <span className="shrink-0 truncate" title={repoPath}>
          {repoPath}
        </span>
        {status && status.remotes.length > 0 ? (
          <span className="min-w-0 flex-1 truncate" title={status.remotes.map((r) => `${r.name}: ${r.url}`).join('\n')}>
            · {status.remotes[0].name}: <span className="font-mono">{status.remotes[0].url}</span>
            {status.remotes.length > 1 && ` (+${status.remotes.length - 1})`}
          </span>
        ) : (
          status && <span className="flex-1 italic">· no remote configured</span>
        )}
        <button onClick={() => onUpdate({ repoPath: null })} className="shrink-0 hover:text-red-500">
          Unlink
        </button>
      </div>

      {detected && !dismissedDetect && (
        <div className="mx-6 mt-2 flex items-center gap-2 rounded border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs dark:border-indigo-900 dark:bg-indigo-950/40">
          <span className="min-w-0 flex-1">
            Detected online repo <span className="font-mono">{detected.namespace}/{detected.slug}</span> from{' '}
            {remote?.name}. Link it to this project?
          </span>
          <button onClick={acceptDetected} className="shrink-0 rounded bg-indigo-600 px-2 py-1 font-medium text-white hover:bg-indigo-500">
            Link
          </button>
          <button onClick={() => setDismissedDetect(true)} className="shrink-0 rounded px-2 py-1 hover:bg-neutral-200 dark:hover:bg-neutral-700">
            Dismiss
          </button>
        </div>
      )}

      {feedback && (
        <div className="mx-6 mt-2 max-h-24 overflow-y-auto whitespace-pre-wrap rounded bg-neutral-100 px-3 py-2 font-mono text-xs text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
          {feedback}
        </div>
      )}

      {mode === 'graph' ? (
        <div className="min-h-0 flex-1 overflow-hidden px-4 pb-4 pt-2">
          <GitGraph repoPath={repoPath} onChanged={reload} />
        </div>
      ) : (
      <div className="flex min-h-0 flex-1 overflow-hidden">
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-4 overflow-hidden p-6">
        <div className="flex min-h-0 flex-col">
          <FileSection
            title="Staged"
            files={staged}
            actionLabel="Unstage"
            onAction={(paths) => act(() => window.api.git.unstage(repoPath, paths))}
            allLabel="Unstage all"
            busy={busy}
            selectedPath={selectedFile?.staged ? selectedFile.path : null}
            onSelect={(f) => {
              setSelectedCommit(null)
              setSelectedFile({ path: f.path, staged: true, untracked: false })
            }}
          />
          <div className="mt-3">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Commit message…"
              rows={3}
              className="w-full resize-none rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
            />
            <button
              onClick={commit}
              disabled={busy || !message.trim() || staged.length === 0}
              className="mt-2 w-full rounded bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
            >
              Commit {staged.length > 0 && `(${staged.length})`}
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-col gap-4">
          <FileSection
            title="Unstaged"
            files={unstaged}
            actionLabel="Stage"
            onAction={(paths) => act(() => window.api.git.stage(repoPath, paths))}
            allLabel="Stage all"
            busy={busy}
            selectedPath={selectedFile && !selectedFile.staged ? selectedFile.path : null}
            onSelect={(f) => {
              setSelectedCommit(null)
              setSelectedFile({ path: f.path, staged: false, untracked: f.untracked })
            }}
            onDiscard={(f) => {
              const msg = f.untracked
                ? `Delete untracked file "${f.path}"? This cannot be undone.`
                : `Discard changes to "${f.path}"? This cannot be undone.`
              if (window.confirm(msg)) act(() => window.api.git.discardFile(repoPath, f.path, f.untracked))
            }}
          />
          <div className="shrink-0">
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">
              Last commit
            </h3>
            {commits[0] ? (
              <button
                onClick={() => {
                  setSelectedFile(null)
                  setSelectedCommit(commits[0].hash)
                }}
                className={`w-full rounded border p-2 text-left text-sm hover:bg-neutral-50 dark:hover:bg-neutral-800/40 ${
                  selectedCommit === commits[0].hash
                    ? 'border-indigo-400'
                    : 'border-neutral-200 dark:border-neutral-800'
                }`}
                title="Show this commit's changes"
              >
                <div className="truncate">{commits[0].subject}</div>
                <div className="text-xs text-neutral-400">
                  <span className="font-mono">{commits[0].shortHash}</span> · {commits[0].author} ·{' '}
                  {commits[0].date}
                </div>
              </button>
            ) : (
              <p className="text-sm text-neutral-400">No commits yet.</p>
            )}
            <p className="mt-1 text-xs text-neutral-400">See the Graph tab for full history.</p>
          </div>
        </div>
      </div>
      {selectedCommit ? (
        <CommitDetailPanel
          repoPath={repoPath}
          hash={selectedCommit}
          onClose={() => setSelectedCommit(null)}
          onChanged={() => {
            setSelectedCommit(null)
            reload()
          }}
        />
      ) : selectedFile ? (
        <WorkingDiffPanel
          repoPath={repoPath}
          sel={selectedFile}
          version={diffVersion}
          onClose={() => setSelectedFile(null)}
        />
      ) : null}
      </div>
      )}
    </div>
  )
}

function WorkingDiffPanel({
  repoPath,
  sel,
  version,
  onClose
}: {
  repoPath: string
  sel: { path: string; staged: boolean; untracked: boolean }
  version: number
  onClose: () => void
}): JSX.Element {
  const [text, setText] = useState('')
  useEffect(() => {
    window.api.git.workingDiff(repoPath, sel.path, sel.staged, sel.untracked).then(setText)
  }, [repoPath, sel.path, sel.staged, sel.untracked, version])

  return (
    <div className="flex w-96 shrink-0 flex-col border-l border-neutral-200 dark:border-neutral-800">
      <div className="flex items-center gap-2 border-b border-neutral-200 px-3 py-2 dark:border-neutral-800">
        <span className="shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-500 dark:bg-neutral-800">
          {sel.staged ? 'staged' : sel.untracked ? 'new' : 'changes'}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-xs" title={sel.path}>
          {sel.path}
        </span>
        <button onClick={onClose} className="shrink-0 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200">
          ✕
        </button>
      </div>
      <DiffView text={text} />
    </div>
  )
}

function BranchMenu({
  current,
  branches,
  remoteBranches,
  busy,
  onSwitch,
  onCheckoutRemote,
  onCreate,
  onDelete
}: {
  current: string
  branches: string[]
  remoteBranches: string[]
  busy: boolean
  onSwitch: (branch: string) => void
  onCheckoutRemote: (remoteRef: string) => void
  onCreate: (name: string) => void
  onDelete: (name: string) => void
}): JSX.Element {
  const [open, setOpen] = useState(false)
  const [showNew, setShowNew] = useState(false)

  // Remote branches without a matching local branch — checking one out creates a tracking branch.
  const localSet = new Set(branches)
  const remoteOnly = remoteBranches.filter((r) => {
    const local = r.slice(r.indexOf('/') + 1)
    return !localSet.has(local)
  })

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        disabled={busy}
        className="flex items-center gap-1 rounded bg-neutral-100 px-2 py-1 font-mono text-sm hover:bg-neutral-200 disabled:opacity-40 dark:bg-neutral-800 dark:hover:bg-neutral-700"
        title="Switch / manage branches"
      >
        <span>⑂</span>
        <span>{current}</span>
        <span className="text-neutral-400">▾</span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full z-40 mt-1 max-h-80 w-80 overflow-y-auto rounded-md border border-neutral-200 bg-white py-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-800">
            {branches.map((b) => {
              const isCurrent = b === current
              return (
                <div
                  key={b}
                  className={`group flex items-center gap-2 px-2 py-1 text-sm ${
                    isCurrent ? 'bg-indigo-50 dark:bg-indigo-900/40' : 'hover:bg-neutral-100 dark:hover:bg-neutral-700'
                  }`}
                >
                  <button
                    onClick={() => {
                      setOpen(false)
                      if (!isCurrent) onSwitch(b)
                    }}
                    className="min-w-0 flex-1 truncate text-left font-mono"
                  >
                    {isCurrent && <span className="mr-1 text-indigo-500">●</span>}
                    {b}
                  </button>
                  {!isCurrent && (
                    <button
                      onClick={() => {
                        if (window.confirm(`Delete branch "${b}"? (only if already merged)`)) {
                          setOpen(false)
                          onDelete(b)
                        }
                      }}
                      title="Delete branch"
                      className="hidden shrink-0 text-neutral-400 hover:text-red-500 group-hover:block"
                    >
                      ✕
                    </button>
                  )}
                </div>
              )
            })}
            {remoteOnly.length > 0 && (
              <>
                <div className="my-1 border-t border-neutral-200 dark:border-neutral-700" />
                <div className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">
                  Remote
                </div>
                {remoteOnly.map((r) => {
                  const remoteName = r.slice(0, r.indexOf('/'))
                  const branchName = r.slice(r.indexOf('/') + 1)
                  return (
                    <button
                      key={r}
                      onClick={() => {
                        setOpen(false)
                        onCheckoutRemote(r)
                      }}
                      title={`Check out ${r} (creates a local tracking branch)`}
                      className="flex w-full items-center gap-2 px-2 py-1 text-left text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700"
                    >
                      <span className="shrink-0 text-neutral-400">↓</span>
                      <span className="min-w-0 flex-1 truncate font-mono">{branchName}</span>
                      <span className="shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-400 dark:bg-neutral-700">
                        {remoteName}
                      </span>
                    </button>
                  )
                })}
              </>
            )}
            <div className="my-1 border-t border-neutral-200 dark:border-neutral-700" />
            <button
              onClick={() => {
                setOpen(false)
                setShowNew(true)
              }}
              className="w-full px-2 py-1 text-left text-sm text-indigo-600 hover:bg-neutral-100 dark:text-indigo-400 dark:hover:bg-neutral-700"
            >
              + New branch…
            </button>
          </div>
        </>
      )}

      {showNew && (
        <PromptDialog
          title="New branch"
          placeholder="branch name"
          submitLabel="Create & switch"
          onSubmit={onCreate}
          onClose={() => setShowNew(false)}
        />
      )}
    </div>
  )
}

function OpenMenu({
  repoPath,
  onFeedback
}: {
  repoPath: string
  onFeedback: (msg: string) => void
}): JSX.Element {
  const [open, setOpen] = useState(false)
  async function run(fn: () => Promise<{ ok: boolean; message: string }>): Promise<void> {
    setOpen(false)
    const r = await fn()
    if (!r.ok) onFeedback(r.message)
  }
  const item = 'block w-full px-3 py-1 text-left text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700'
  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} className="rounded border border-neutral-300 px-3 py-1 text-sm hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800">
        Open ▾
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full z-40 mt-1 w-52 rounded-md border border-neutral-200 bg-white py-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-800">
            <button className={item} onClick={() => run(() => window.api.system.openInEditor(repoPath))}>
              Open in VS Code
            </button>
            <button className={item} onClick={() => run(() => window.api.system.revealFolder(repoPath))}>
              Reveal in file manager
            </button>
            <button className={item} onClick={() => run(() => window.api.system.openTerminal(repoPath))}>
              Open in terminal
            </button>
          </div>
        </>
      )}
    </div>
  )
}

function StashMenu({
  repoPath,
  busy,
  onAction
}: {
  repoPath: string
  busy: boolean
  onAction: (fn: () => Promise<{ ok: boolean; message: string }>) => void
}): JSX.Element {
  const [open, setOpen] = useState(false)
  const [stashes, setStashes] = useState<{ index: number; message: string }[]>([])
  useEffect(() => {
    if (open) window.api.git.stashList(repoPath).then(setStashes)
  }, [open, repoPath])

  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} disabled={busy} className="rounded border border-neutral-300 px-3 py-1 text-sm hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-800">
        Stash ▾
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full z-40 mt-1 w-72 rounded-md border border-neutral-200 bg-white py-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-800">
            <button
              className="block w-full px-3 py-1 text-left text-sm font-medium text-indigo-600 hover:bg-neutral-100 dark:text-indigo-400 dark:hover:bg-neutral-700"
              onClick={() => {
                setOpen(false)
                onAction(() => window.api.git.stashPush(repoPath, ''))
              }}
            >
              Stash all changes
            </button>
            <div className="my-1 border-t border-neutral-200 dark:border-neutral-700" />
            {stashes.length === 0 ? (
              <div className="px-3 py-1 text-xs text-neutral-400">No stashes</div>
            ) : (
              stashes.map((s) => (
                <div key={s.index} className="flex items-center gap-1 px-2 py-1 text-sm">
                  <span className="min-w-0 flex-1 truncate" title={s.message}>
                    {s.message}
                  </span>
                  <button
                    onClick={() => {
                      setOpen(false)
                      onAction(() => window.api.git.stashApply(repoPath, s.index, true))
                    }}
                    className="shrink-0 text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Pop
                  </button>
                  <button
                    onClick={() => {
                      if (window.confirm('Drop this stash? This cannot be undone.')) {
                        setOpen(false)
                        onAction(() => window.api.git.stashDrop(repoPath, s.index))
                      }
                    }}
                    className="shrink-0 text-xs text-red-500 hover:underline"
                  >
                    Drop
                  </button>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}

function FileSection({
  title,
  files,
  actionLabel,
  onAction,
  allLabel,
  busy,
  onSelect,
  selectedPath,
  onDiscard
}: {
  title: string
  files: GitFile[]
  actionLabel: string
  onAction: (paths: string[]) => void
  allLabel: string
  busy: boolean
  onSelect: (file: GitFile) => void
  selectedPath: string | null
  onDiscard?: (file: GitFile) => void
}): JSX.Element {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-1 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
          {title} <span className="text-neutral-300 dark:text-neutral-600">{files.length}</span>
        </h3>
        {files.length > 0 && (
          <button
            onClick={() => onAction(files.map((f) => f.path))}
            disabled={busy}
            className="text-xs text-indigo-600 hover:underline disabled:opacity-40 dark:text-indigo-400"
          >
            {allLabel}
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto rounded border border-neutral-200 dark:border-neutral-800">
        {files.length === 0 ? (
          <p className="p-3 text-sm text-neutral-400">Nothing here.</p>
        ) : (
          files.map((f) => (
            <div
              key={f.path}
              onClick={() => onSelect(f)}
              className={`group flex cursor-pointer items-center gap-2 px-2 py-1 text-sm ${
                selectedPath === f.path
                  ? 'bg-indigo-50 dark:bg-indigo-900/30'
                  : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
              }`}
            >
              <span className="w-4 shrink-0 text-center font-mono text-xs text-neutral-500" title={`${f.index}${f.workTree}`}>
                {statusChar(f)}
              </span>
              <span className="min-w-0 flex-1 truncate" title={f.path}>
                {f.path}
              </span>
              {onDiscard && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onDiscard(f)
                  }}
                  disabled={busy}
                  title="Discard changes"
                  className="hidden shrink-0 text-xs text-red-500 hover:underline group-hover:inline disabled:opacity-40"
                >
                  Discard
                </button>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onAction([f.path])
                }}
                disabled={busy}
                className="hidden shrink-0 text-xs text-indigo-600 hover:underline group-hover:inline disabled:opacity-40 dark:text-indigo-400"
              >
                {actionLabel}
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
