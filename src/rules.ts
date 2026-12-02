import type { DayPage, PlanLine } from './types'

export const PLAN_CAP = 5

const SLOGAN = /(更专注|更努力|加强沟通|注意一点|提高效率|加油|认真一点|下次注意|提高专注)/

export function looksLikeSlogan(text: string): boolean {
  const t = text.trim()
  if (!t || t.length > 16) return false
  return SLOGAN.test(t)
}

export function vagueGoal(text: string): boolean {
  const t = text.trim()
  if (!t) return false
  if (/\d/.test(t)) return false
  if (/[把将]/.test(t) && t.length >= 6) return false
  if (/(发出|写出|写完|打完|见面|签下|完成)/.test(t)) return false
  if (t.length <= 4) return true
  return /(加油|努力|专注|顺利)/.test(t)
}

export interface Span {
  start: number
  end: number
}

export function spanOf(start: number, end: number | null): Span {
  return { start, end: end ?? start + 1 }
}

/** 同一小时起头的多行不算重叠。跨小时的中间段再放另一条，才算重叠。 */
export function findConflict(candidate: Span, others: Span[]): number {
  for (let i = 0; i < others.length; i++) {
    const other = others[i]
    if (other.start === candidate.start) continue
    if (candidate.start < other.end && other.start < candidate.end) return i
  }
  return -1
}

export function countsTowardCap(line: PlanLine): boolean {
  return line.status === 'open' && line.role === 'plan' && line.startHour !== null && line.text.trim() !== '缓冲'
}

export function missingToClose(day: DayPage, lines: PlanLine[]): string[] {
  const missing: string[] = []
  if (!day.goal.trim()) missing.push('今天的目标')
  const plans = lines.filter((line) => line.date === day.date && line.status === 'open' && line.role === 'plan')
  if (plans.length === 0) missing.push('至少一条计划')
  if (!day.finding.trim()) missing.push('今天的发现')
  if (day.nextTry.trim() && !day.destination) missing.push('下一回试的去向')
  return missing
}

export function isStale(touchedAt: number, now = Date.now()): boolean {
  return now - touchedAt > 7 * 24 * 60 * 60 * 1000
}
