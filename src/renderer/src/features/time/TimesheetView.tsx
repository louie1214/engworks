import { useCallback, useEffect, useMemo, useState } from 'react'
import type { BillingCode } from '@shared/models'
import { useStore } from '../../store'
import {
  columnLabel,
  rangeDays,
  rangeLabel,
  shiftAnchor,
  todayStr,
  type RangeKind
} from './dateUtils'

const RANGES: { id: RangeKind; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' }
]

function parseNum(s: string): number {
  const n = parseFloat(s)
  return isFinite(n) && n > 0 ? n : 0
}

function fmtHours(n: number): string {
  return n ? String(Number(n.toFixed(2))) : ''
}

const cellKey = (codeId: string, date: string): string => `${codeId}|${date}`

export function TimesheetView(): JSX.Element {
  const projects = useStore((s) => s.projects)
  const [range, setRange] = useState<RangeKind>('week')
  const [anchor, setAnchor] = useState(todayStr())
  const [codes, setCodes] = useState<BillingCode[]>([])
  const [draft, setDraft] = useState<Record<string, string>>({})

  const { start, end, days } = useMemo(() => rangeDays(anchor, range), [anchor, range])
  const today = todayStr()

  useEffect(() => {
    window.api.billingCodes.listAll().then(setCodes)
  }, [])

  const loadEntries = useCallback(async () => {
    const entries = await window.api.timeEntries.listRange(start, end)
    const next: Record<string, string> = {}
    for (const e of entries) next[cellKey(e.billingCodeId, e.date)] = fmtHours(e.hours)
    setDraft(next)
  }, [start, end])

  useEffect(() => {
    loadEntries()
  }, [loadEntries])

  // Group visible codes by project (skip archived projects/codes), following sidebar project order.
  const groups = useMemo(() => {
    const byProject = new Map<string, BillingCode[]>()
    for (const c of codes) {
      if (c.archived) continue
      const project = projects.find((p) => p.id === c.projectId)
      if (!project || project.archived) continue
      const list = byProject.get(c.projectId) ?? []
      list.push(c)
      byProject.set(c.projectId, list)
    }
    return projects
      .filter((p) => byProject.has(p.id))
      .map((p) => ({ project: p, codes: byProject.get(p.id)! }))
  }, [codes, projects])

  const visibleCodes = useMemo(() => groups.flatMap((g) => g.codes), [groups])

  function setCell(codeId: string, date: string, value: string): void {
    setDraft((d) => ({ ...d, [cellKey(codeId, date)]: value }))
  }

  async function commitCell(code: BillingCode, date: string): Promise<void> {
    const hours = parseNum(draft[cellKey(code.id, date)] ?? '')
    await window.api.timeEntries.set({
      billingCodeId: code.id,
      projectId: code.projectId,
      date,
      hours
    })
    // Normalize the displayed value (blank when zero).
    setCell(code.id, date, fmtHours(hours))
  }

  const val = (codeId: string, date: string): number => parseNum(draft[cellKey(codeId, date)] ?? '')
  const rowTotal = (codeId: string): number => days.reduce((s, d) => s + val(codeId, d), 0)
  const colTotal = (date: string): number => visibleCodes.reduce((s, c) => s + val(c.id, date), 0)
  const grandTotal = visibleCodes.reduce((s, c) => s + rowTotal(c.id), 0)

  // ---- Export ----
  function buildMatrix(): string[][] {
    const header = ['Project', 'Code', 'Label', ...days, 'Total']
    const rows = groups.flatMap((g) =>
      g.codes.map((c) => [
        g.project.name,
        c.code,
        c.label,
        ...days.map((d) => fmtHours(val(c.id, d)) || '0'),
        fmtHours(rowTotal(c.id)) || '0'
      ])
    )
    const totals = ['Total', '', '', ...days.map((d) => fmtHours(colTotal(d)) || '0'), fmtHours(grandTotal) || '0']
    return [header, ...rows, totals]
  }

  function escapeCsv(v: string): string {
    return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
  }

  async function copyTsv(): Promise<void> {
    const tsv = buildMatrix()
      .map((r) => r.join('\t'))
      .join('\n')
    await navigator.clipboard.writeText(tsv)
  }

  async function exportCsv(): Promise<void> {
    const csv = buildMatrix()
      .map((r) => r.map(escapeCsv).join(','))
      .join('\n')
    await window.api.exportCsv(`timesheet-${start}_to_${end}.csv`, csv)
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-neutral-200 px-6 py-3 dark:border-neutral-800">
        <h1 className="text-lg font-semibold">Timesheet</h1>

        <div className="flex overflow-hidden rounded border border-neutral-300 dark:border-neutral-600">
          {RANGES.map((r) => (
            <button
              key={r.id}
              onClick={() => setRange(r.id)}
              className={`px-3 py-1 text-sm ${
                range === r.id
                  ? 'bg-indigo-600 text-white'
                  : 'hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setAnchor((a) => shiftAnchor(a, range, -1))}
            className="rounded px-2 py-1 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
            title="Previous"
          >
            ‹
          </button>
          <button
            onClick={() => setAnchor(todayStr())}
            className="rounded px-2 py-1 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            Today
          </button>
          <button
            onClick={() => setAnchor((a) => shiftAnchor(a, range, 1))}
            className="rounded px-2 py-1 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
            title="Next"
          >
            ›
          </button>
        </div>

        <span className="text-sm text-neutral-500">{rangeLabel(anchor, range)}</span>

        <div className="ml-auto flex gap-2">
          <button
            onClick={copyTsv}
            disabled={visibleCodes.length === 0}
            className="rounded border border-neutral-300 px-3 py-1 text-sm hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-800"
          >
            Copy
          </button>
          <button
            onClick={exportCsv}
            disabled={visibleCodes.length === 0}
            className="rounded bg-indigo-600 px-3 py-1 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
          >
            Export CSV
          </button>
        </div>
      </header>

      {visibleCodes.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-neutral-400">
          <p className="text-lg">No billing codes yet</p>
          <p className="max-w-sm text-sm">
            Open a project's settings (the ⋯ next to its name) to add billing codes, then log time
            against them here.
          </p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto px-6 py-4">
          <table className="border-collapse text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 border-b border-neutral-200 bg-white px-2 py-2 text-left dark:border-neutral-800 dark:bg-neutral-900">
                  Code
                </th>
                {days.map((d) => {
                  const c = columnLabel(d)
                  return (
                    <th
                      key={d}
                      className={`min-w-16 border-b border-neutral-200 px-1 py-2 text-center font-medium dark:border-neutral-800 ${
                        c.isWeekend ? 'text-neutral-400' : ''
                      } ${d === today ? 'bg-indigo-50 dark:bg-indigo-950/40' : ''}`}
                    >
                      <div className="text-xs">{c.weekday}</div>
                      <div>{c.day}</div>
                    </th>
                  )
                })}
                <th className="border-b border-neutral-200 px-2 py-2 text-right dark:border-neutral-800">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <ProjectGroup
                  key={g.project.id}
                  name={g.project.name}
                  color={g.project.color}
                  colSpan={days.length + 2}
                >
                  {g.codes.map((code) => (
                    <tr key={code.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/30">
                      <td className="sticky left-0 z-10 border-b border-neutral-100 bg-white px-2 py-1 dark:border-neutral-800/50 dark:bg-neutral-900">
                        <span className="font-medium">{code.code}</span>
                        {code.label && (
                          <span className="ml-2 text-xs text-neutral-400">{code.label}</span>
                        )}
                      </td>
                      {days.map((d) => (
                        <td
                          key={d}
                          className={`border-b border-neutral-100 px-0.5 py-0.5 text-center dark:border-neutral-800/50 ${
                            d === today ? 'bg-indigo-50/60 dark:bg-indigo-950/30' : ''
                          }`}
                        >
                          <input
                            type="number"
                            min={0}
                            step={0.25}
                            value={draft[cellKey(code.id, d)] ?? ''}
                            onChange={(e) => setCell(code.id, d, e.target.value)}
                            onBlur={() => commitCell(code, d)}
                            className="w-14 rounded bg-transparent px-1 py-1 text-center outline-none focus:bg-white focus:ring-1 focus:ring-indigo-400 dark:focus:bg-neutral-800"
                          />
                        </td>
                      ))}
                      <td className="border-b border-neutral-100 px-2 py-1 text-right font-medium dark:border-neutral-800/50">
                        {fmtHours(rowTotal(code.id))}
                      </td>
                    </tr>
                  ))}
                </ProjectGroup>
              ))}
              <tr className="font-semibold">
                <td className="sticky left-0 z-10 bg-white px-2 py-2 dark:bg-neutral-900">Total</td>
                {days.map((d) => (
                  <td key={d} className="px-1 py-2 text-center">
                    {fmtHours(colTotal(d))}
                  </td>
                ))}
                <td className="px-2 py-2 text-right">{fmtHours(grandTotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function ProjectGroup({
  name,
  color,
  colSpan,
  children
}: {
  name: string
  color: string
  colSpan: number
  children: React.ReactNode
}): JSX.Element {
  return (
    <>
      <tr>
        <td
          colSpan={colSpan}
          className="sticky left-0 bg-neutral-100 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:bg-neutral-800/60"
        >
          <span className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ backgroundColor: color }} />
          {name}
        </td>
      </tr>
      {children}
    </>
  )
}
