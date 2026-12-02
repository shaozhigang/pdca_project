/** 日历日，用本机时区，格式 YYYY-MM-DD。 */
export function todayKey(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + n)
  return todayKey(dt)
}

export function lastDays(end: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(end, i - (n - 1)))
}

const WEEK = ['日', '一', '二', '三', '四', '五', '六']

export function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function formatCn(key: string): string {
  const dt = parseKey(key)
  return `${dt.getMonth() + 1}月${dt.getDate()}日`
}

export function formatWeekday(key: string): string {
  return `星期${WEEK[parseKey(key).getDay()]}`
}

export function formatClock(hour: number): string {
  return `${hour}:00`
}

export function formatSpan(start: number, end: number | null): string {
  const stop = end ?? start + 1
  if (stop <= start + 1) return `${start}:00`
  return `${start}:00–${stop}:00`
}

export function formatWhen(ts: number, today = todayKey()): string {
  const d = new Date(ts)
  const key = todayKey(d)
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  if (key === today) return `今天 ${hm}`
  if (key === addDays(today, -1)) return '昨天'
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

export function formatStamp(ts: number): string {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
