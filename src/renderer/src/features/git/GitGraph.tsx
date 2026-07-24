import { useCallback, useEffect, useMemo, useState } from 'react'
import type { GitCommitDetail, GitGraphCommit, GitResetMode } from '@shared/models'
import { computeGraphLayout, type GraphRow, type Segment } from './graphLayout'
import { DiffView } from './DiffView'

const ROW_H = 30
const LANE_W = 18
const NODE_R = 4.5
const PAGE = 200

function refLabel(ref: string): { text: string; tag: boolean; head: boolean } {
  if (ref.startsWith('tag: ')) return { text: ref.slice(5), tag: true, head: false }
  if (ref.startsWith('HEAD -> ')) return { text: ref.slice(8), tag: false, head: true }
  if (ref === 'HEAD') return { text: 'HEAD', tag: false, head: true }
  return { text: ref, tag: false, head: false }
}

const x = (col: number): number => col * LANE_W + LANE_W
const y = (frac: number): number => frac * ROW_H

/**
 * The contiguous set of rows through which the hovered commit's lane (column) runs — walk up/down
 * while the same column stays occupied. Lets us highlight one branch's line and dim the rest.
 */
function laneHighlight(rows: GraphRow[], idx: number): { set: Set<number>; col: number } {
  const col = rows[idx].col
  const occupied = (r: number): boolean =>
    rows[r].col === col || rows[r].lines.some((l) => l.x1 === col && l.x2 === col)
  const set = new Set<number>([idx])
  for (let r = idx - 1; r >= 0 && occupied(r); r--) set.add(r)
  for (let r = idx + 1; r < rows.length && occupied(r); r++) set.add(r)
  return { set, col }
}

/** Best-guess branch name for a hovered lane: the newest ref (non-tag) on any commit in the lane. */
function laneBranchName(rows: GraphRow[], idx: number): string | null {
  const { set } = laneHighlight(rows, idx)
  for (const r of [...set].sort((a, b) => a - b)) {
    for (const ref of rows[r].commit.refs) {
      const l = refLabel(ref)
      if (!l.tag) return l.text
    }
  }
  return null
}

/** Vertical → straight line; diagonal → smooth cubic bezier (Fork-style rails). */
function segPath(l: Segment): string {
  const x1 = x(l.x1)
  const y1 = y(l.y1)
  const x2 = x(l.x2)
  const y2 = y(l.y2)
  if (x1 === x2) return `M ${x1} ${y1} L ${x2} ${y2}`
  const ym = (y1 + y2) / 2
  return `M ${x1} ${y1} C ${x1} ${ym}, ${x2} ${ym}, ${x2} ${y2}`
}

export function GitGraph({
  repoPath,
  onChanged
}: {
  repoPath: string
  onChanged: () => void
}): JSX.Element {
  const [commits, setCommits] = useState<GitGraphCommit[]>([])
  const [limit, setLimit] = useState(PAGE)
  const [loading, setLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [mouse, setMouse] = useState({ x: 0, y: 0 })

  useEffect(() => {
    setLoading(true)
    window.api.git.graph(repoPath, limit).then((c) => {
      setCommits(c)
      setLoading(false)
    })
  }, [repoPath, limit, refreshKey])

  const { rows, maxCols } = useMemo(() => computeGraphLayout(commits), [commits])
  const graphWidth = maxCols * LANE_W + LANE_W / 2
  const hasMore = commits.length === limit
  const hi = useMemo(
    () => (hoverIdx == null || !rows[hoverIdx] ? null : laneHighlight(rows, hoverIdx)),
    [rows, hoverIdx]
  )
  const branchName = useMemo(
    () => (hoverIdx == null || !rows[hoverIdx] ? null : laneBranchName(rows, hoverIdx)),
    [rows, hoverIdx]
  )

  function onScroll(e: React.UIEvent<HTMLDivElement>): void {
    const el = e.currentTarget
    if (hasMore && !loading && el.scrollTop + el.clientHeight >= el.scrollHeight - 300) {
      setLimit((n) => n + PAGE)
    }
  }

  const refresh = useCallback(() => {
    setRefreshKey((k) => k + 1)
    onChanged()
  }, [onChanged])

  if (!loading && commits.length === 0) {
    return <div className="flex h-full items-center justify-center text-neutral-400">No commits yet.</div>
  }

  return (
    <div className="flex h-full">
      <div
        className="min-w-0 flex-1 overflow-auto"
        onScroll={onScroll}
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => setMouse({ x: e.clientX, y: e.clientY })}
      >
        <div className="min-w-full">
          {rows.map((row, idx) => {
            const onLaneRow = hi?.set.has(idx) ?? false
            return (
            <div
              key={row.commit.hash}
              onClick={() => setSelected(row.commit.hash)}
              onMouseEnter={() => setHoverIdx(idx)}
              className={`flex cursor-pointer items-center border-b border-neutral-100 dark:border-neutral-800/50 ${
                selected === row.commit.hash
                  ? 'bg-indigo-50 dark:bg-indigo-900/30'
                  : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/30'
              }`}
              style={{ height: ROW_H }}
            >
              <svg width={graphWidth} height={ROW_H} className="shrink-0" style={{ minWidth: graphWidth }}>
                {row.lines.map((l, i) => {
                  const onLane = onLaneRow && (l.x1 === hi!.col || l.x2 === hi!.col)
                  return (
                    <path key={i} d={segPath(l)} stroke={l.color} strokeWidth={onLane ? 3.5 : 2} fill="none" />
                  )
                })}
                <circle cx={x(row.col)} cy={y(0.5)} r={NODE_R} fill={row.color} stroke="white" strokeWidth={1.5} />
              </svg>

              <div className="flex min-w-0 flex-1 items-center gap-2 pr-4 text-sm">
                {row.commit.refs.map((ref) => {
                  const r = refLabel(ref)
                  return (
                    <span
                      key={ref}
                      className={`shrink-0 rounded px-1.5 py-0.5 text-xs font-medium ${
                        r.tag
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-200'
                          : r.head
                            ? 'bg-indigo-600 text-white'
                            : 'bg-neutral-200 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-200'
                      }`}
                      title={ref}
                    >
                      {r.tag ? `🏷 ${r.text}` : r.text}
                    </span>
                  )
                })}
                <span className="min-w-0 flex-1 truncate">{row.commit.subject}</span>
                <span className="shrink-0 font-mono text-xs text-neutral-400">{row.commit.shortHash}</span>
                <span className="hidden shrink-0 text-xs text-neutral-400 sm:inline">{row.commit.author}</span>
                <span className="shrink-0 text-xs text-neutral-400">{row.commit.date}</span>
              </div>
            </div>
            )
          })}
          {hasMore && (
            <div className="py-3 text-center text-xs text-neutral-400">Loading more…</div>
          )}
        </div>
      </div>

      {selected && (
        <CommitDetailPanel
          repoPath={repoPath}
          hash={selected}
          onClose={() => setSelected(null)}
          onChanged={() => {
            setSelected(null)
            refresh()
          }}
        />
      )}

      {hoverIdx != null && (
        <div
          className="pointer-events-none fixed z-50 rounded bg-neutral-800 px-2 py-1 text-xs text-white shadow-lg dark:bg-neutral-700"
          style={{ left: mouse.x + 14, top: mouse.y + 14 }}
        >
          ⑂ {branchName ?? 'no branch label in view'}
        </div>
      )}
    </div>
  )
}

export function CommitDetailPanel({
  repoPath,
  hash,
  onClose,
  onChanged
}: {
  repoPath: string
  hash: string
  onClose: () => void
  onChanged: () => void
}): JSX.Element {
  const [detail, setDetail] = useState<GitCommitDetail | null>(null)
  const [file, setFile] = useState<string | null>(null)
  const [diff, setDiff] = useState('')
  const [resetOpen, setResetOpen] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    setFile(null)
    setDiff('')
    setMsg('')
    window.api.git.commitDetail(repoPath, hash).then(setDetail)
  }, [repoPath, hash])

  async function openFile(f: string): Promise<void> {
    setFile(f)
    setDiff(await window.api.git.fileDiff(repoPath, hash, f))
  }

  async function checkout(): Promise<void> {
    const res = await window.api.git.checkout(repoPath, hash)
    if (res.ok) onChanged()
    else setMsg(res.message)
  }

  async function reset(mode: GitResetMode): Promise<void> {
    setResetOpen(false)
    if (mode === 'hard' && !window.confirm('Hard reset will discard uncommitted changes. Continue?')) return
    const res = await window.api.git.reset(repoPath, hash, mode)
    if (res.ok) onChanged()
    else setMsg(res.message)
  }

  return (
    <div className="flex w-96 shrink-0 flex-col border-l border-neutral-200 dark:border-neutral-800">
      <div className="flex items-start gap-2 border-b border-neutral-200 p-3 dark:border-neutral-800">
        <div className="min-w-0 flex-1">
          <div className="font-medium">{detail?.subject ?? '…'}</div>
          <div className="mt-0.5 text-xs text-neutral-400">
            <span className="font-mono">{detail?.shortHash}</span>
            {detail && ` · ${detail.author} · ${detail.date}`}
          </div>
        </div>
        <button onClick={onClose} className="shrink-0 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200">
          ✕
        </button>
      </div>

      <div className="flex items-center gap-2 border-b border-neutral-200 p-2 dark:border-neutral-800">
        <button onClick={checkout} className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800">
          Checkout
        </button>
        <div className="relative">
          <button onClick={() => setResetOpen((v) => !v)} className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800">
            Reset to here ▾
          </button>
          {resetOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setResetOpen(false)} />
              <div className="absolute left-0 top-full z-40 mt-1 w-40 rounded-md border border-neutral-200 bg-white py-1 text-xs shadow-lg dark:border-neutral-700 dark:bg-neutral-800">
                {(['soft', 'mixed', 'hard'] as const).map((m) => (
                  <button key={m} onClick={() => reset(m)} className="block w-full px-2 py-1 text-left capitalize hover:bg-neutral-100 dark:hover:bg-neutral-700">
                    {m}
                    <span className="ml-1 text-neutral-400">
                      {m === 'soft' ? '(keep changes staged)' : m === 'mixed' ? '(unstage)' : '(discard)'}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {msg && <div className="border-b border-neutral-200 bg-red-50 px-3 py-1 text-xs text-red-600 dark:border-neutral-800 dark:bg-red-950/40">{msg}</div>}

      {file ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center gap-2 border-b border-neutral-200 px-3 py-1 text-xs dark:border-neutral-800">
            <button onClick={() => setFile(null)} className="text-indigo-600 hover:underline dark:text-indigo-400">
              ← files
            </button>
            <span className="min-w-0 flex-1 truncate font-mono">{file}</span>
          </div>
          <DiffView text={diff} />
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {detail?.body && (
            <pre className="whitespace-pre-wrap border-b border-neutral-100 p-3 text-xs text-neutral-600 dark:border-neutral-800/50 dark:text-neutral-300">
              {detail.body}
            </pre>
          )}
          <div className="p-2">
            <div className="px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">
              {detail ? `${detail.files.length} file${detail.files.length === 1 ? '' : 's'} changed` : 'Loading…'}
            </div>
            {detail?.files.map((f) => (
              <button
                key={f.path}
                onClick={() => openFile(f.path)}
                className="flex w-full items-center gap-2 rounded px-1 py-1 text-left text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <span className="min-w-0 flex-1 truncate font-mono text-xs">{f.path}</span>
                {f.additions > 0 && <span className="shrink-0 text-xs text-emerald-600">+{f.additions}</span>}
                {f.deletions > 0 && <span className="shrink-0 text-xs text-red-500">−{f.deletions}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

