import { useCallback, useEffect, useState } from 'react'
import type { BillingCode, Project } from '@shared/models'
import { useStore } from '../../store'
import { useNow, formatElapsed } from '../../hooks/useNow'
import { addDays, parseDateStr, todayStr } from './dateUtils'

const QUICK_ADDS = [
  { label: '+15m', hours: 0.25 },
  { label: '+30m', hours: 0.5 },
  { label: '+1h', hours: 1 }
]

function fmtHours(n: number): string {
  return n ? String(Number(n.toFixed(2))) : '0'
}

export function ProjectTimeView({ project }: { project: Project }): JSX.Element {
  const timer = useStore((s) => s.timer)
  const startTimer = useStore((s) => s.startTimer)
  const stopTimer = useStore((s) => s.stopTimer)

  const [codes, setCodes] = useState<BillingCode[]>([])
  const [date, setDate] = useState(todayStr())
  const [hoursByCode, setHoursByCode] = useState<Record<string, number>>({})

  useEffect(() => {
    window.api.billingCodes.listByProject(project.id).then((list) => setCodes(list.filter((c) => !c.archived)))
  }, [project.id])

  const loadDay = useCallback(async () => {
    const entries = await window.api.timeEntries.listRange(date, date)
    const map: Record<string, number> = {}
    for (const e of entries) map[e.billingCodeId] = e.hours
    setHoursByCode(map)
  }, [date])

  useEffect(() => {
    loadDay()
  }, [loadDay])

  // Refresh when the timer stops (it commits elapsed hours to today).
  useEffect(() => {
    if (!timer) loadDay()
  }, [timer, loadDay])

  async function quickAdd(code: BillingCode, hours: number): Promise<void> {
    await window.api.timeEntries.add({
      billingCodeId: code.id,
      projectId: project.id,
      date,
      deltaHours: hours
    })
    await loadDay()
  }

  async function setExact(code: BillingCode, value: string): Promise<void> {
    const hours = Math.max(0, parseFloat(value) || 0)
    await window.api.timeEntries.set({ billingCodeId: code.id, projectId: project.id, date, hours })
    await loadDay()
  }

  async function toggleTimer(code: BillingCode): Promise<void> {
    if (timer && timer.billingCodeId === code.id) await stopTimer()
    else await startTimer(project.id, code.id)
    await loadDay()
  }

  const isToday = date === todayStr()
  const dayTotal = codes.reduce((s, c) => s + (hoursByCode[c.id] ?? 0), 0)
  const dateLabel = parseDateStr(date).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-4 flex items-center gap-2">
        <button
          onClick={() => setDate((d) => addDays(d, -1))}
          className="rounded px-2 py-1 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
          title="Previous day"
        >
          ‹
        </button>
        <button
          onClick={() => setDate(todayStr())}
          className="rounded px-2 py-1 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
        >
          Today
        </button>
        <button
          onClick={() => setDate((d) => addDays(d, 1))}
          className="rounded px-2 py-1 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
          title="Next day"
        >
          ›
        </button>
        <span className="ml-2 text-sm font-medium">{dateLabel}</span>
        {!isToday && (
          <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-700 dark:bg-amber-900/50 dark:text-amber-200">
            timer logs to today
          </span>
        )}
        <span className="ml-auto text-sm text-neutral-500">
          Day total: <span className="font-semibold text-neutral-800 dark:text-neutral-100">{fmtHours(dayTotal)}h</span>
        </span>
      </div>

      {codes.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-neutral-400">
          <p className="text-lg">No billing codes for this project</p>
          <p className="max-w-sm text-sm">
            Add billing codes in this project's settings (the ⋯ next to its name in the sidebar) to
            start logging time.
          </p>
        </div>
      ) : (
        <div className="space-y-2 overflow-y-auto">
          {codes.map((code) => (
            <CodeRow
              key={code.id}
              code={code}
              hours={hoursByCode[code.id] ?? 0}
              running={timer?.billingCodeId === code.id}
              onQuickAdd={(h) => quickAdd(code, h)}
              onSetExact={(v) => setExact(code, v)}
              onToggleTimer={() => toggleTimer(code)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function CodeRow({
  code,
  hours,
  running,
  onQuickAdd,
  onSetExact,
  onToggleTimer
}: {
  code: BillingCode
  hours: number
  running: boolean
  onQuickAdd: (hours: number) => void
  onSetExact: (value: string) => void
  onToggleTimer: () => void
}): JSX.Element {
  const timer = useStore((s) => s.timer)
  const now = useNow(1000)
  const elapsed = running && timer ? now - timer.startedAt : 0

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-neutral-200 p-3 dark:border-neutral-700">
      <div className="min-w-32">
        <div className="font-medium">{code.code}</div>
        {code.label && <div className="text-xs text-neutral-400">{code.label}</div>}
      </div>

      <label className="flex items-center gap-1 text-sm">
        <input
          type="number"
          min={0}
          step={0.25}
          defaultValue={hours || ''}
          key={hours}
          onBlur={(e) => onSetExact(e.target.value)}
          className="w-16 rounded border border-neutral-300 bg-transparent px-2 py-1 text-center outline-none focus:border-indigo-500 dark:border-neutral-600"
        />
        <span className="text-neutral-400">h</span>
      </label>

      <div className="flex gap-1">
        {QUICK_ADDS.map((q) => (
          <button
            key={q.label}
            onClick={() => onQuickAdd(q.hours)}
            className="rounded bg-neutral-100 px-2 py-1 text-xs hover:bg-neutral-200 dark:bg-neutral-700 dark:hover:bg-neutral-600"
          >
            {q.label}
          </button>
        ))}
      </div>

      <div className="ml-auto flex items-center gap-2">
        {running && (
          <span className="font-mono text-sm tabular-nums text-indigo-600 dark:text-indigo-300">
            {formatElapsed(elapsed)}
          </span>
        )}
        <button
          onClick={onToggleTimer}
          className={`rounded px-3 py-1 text-sm font-medium text-white ${
            running ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'
          }`}
        >
          {running ? 'Stop' : 'Start'}
        </button>
      </div>
    </div>
  )
}
