export type RangeKind = 'day' | 'week' | 'month'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** Date → 'YYYY-MM-DD' using local calendar fields. */
export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 'YYYY-MM-DD' → Date at local midnight. */
export function parseDateStr(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function todayStr(): string {
  return toDateStr(new Date())
}

export function addDays(s: string, n: number): string {
  const d = parseDateStr(s)
  d.setDate(d.getDate() + n)
  return toDateStr(d)
}

/** The list of day-columns (and start/end bounds) for a range anchored on `anchor`. */
export function rangeDays(anchor: string, kind: RangeKind): { start: string; end: string; days: string[] } {
  if (kind === 'day') return { start: anchor, end: anchor, days: [anchor] }
  if (kind === 'week') {
    const start = addDays(anchor, -parseDateStr(anchor).getDay()) // Sunday-start
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
    return { start, end: days[6], days }
  }
  // month
  const d = parseDateStr(anchor)
  const y = d.getFullYear()
  const m = d.getMonth() // 0-based
  const count = new Date(y, m + 1, 0).getDate()
  const days = Array.from({ length: count }, (_, i) => `${y}-${pad(m + 1)}-${pad(i + 1)}`)
  return { start: days[0], end: days[count - 1], days }
}

/** Move the anchor forward/back by one unit of the range. */
export function shiftAnchor(anchor: string, kind: RangeKind, dir: 1 | -1): string {
  if (kind === 'day') return addDays(anchor, dir)
  if (kind === 'week') return addDays(anchor, dir * 7)
  const d = parseDateStr(anchor)
  d.setDate(1)
  d.setMonth(d.getMonth() + dir)
  return toDateStr(d)
}

/** Short column header, e.g. "Mon 21". */
export function columnLabel(s: string): { weekday: string; day: number; isWeekend: boolean } {
  const d = parseDateStr(s)
  const weekday = d.toLocaleDateString(undefined, { weekday: 'short' })
  return { weekday, day: d.getDate(), isWeekend: d.getDay() === 0 || d.getDay() === 6 }
}

/** Human label for the current range shown in the header. */
export function rangeLabel(anchor: string, kind: RangeKind): string {
  const { start, end } = rangeDays(anchor, kind)
  const fmt = (s: string): string =>
    parseDateStr(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  if (kind === 'day') return fmt(start)
  if (kind === 'month')
    return parseDateStr(anchor).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  return `${fmt(start)} – ${fmt(end)}`
}
