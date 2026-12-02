import { formatCn, formatSpan } from './dates'
import { dayOf } from './select'
import type { Snapshot } from './types'

const STATUS_LABEL = { active: '在做', paused: '先放着', done: '做完了' } as const

export function toReadable(snap: Snapshot): string {
  const dates = new Set<string>()
  for (const day of snap.days) dates.add(day.date)
  for (const line of snap.lines) if (line.date) dates.add(line.date)
  const out: string[] = ['环记', '']
  for (const date of [...dates].sort()) {
    const day = dayOf(snap.days, date)
    out.push(`# ${formatCn(date)}`)
    if (day.goal.trim()) out.push(`目标：${day.goal.trim()}`)
    const plans = snap.lines
      .filter((line) => line.date === date && line.status === 'open' && line.role === 'plan')
      .sort((a, b) => (a.startHour ?? 99) - (b.startHour ?? 99))
    if (plans.length > 0) {
      out.push('计划：')
      for (const line of plans) {
        const when = line.startHour === null ? '待放入' : formatSpan(line.startHour, line.endHour)
        out.push(`- ${when} ${line.text}`)
        if (line.fact.trim()) out.push(`  结果：${line.fact.trim()}`)
        if (line.finding.trim()) out.push(`  发现：${line.finding.trim()}`)
        if (line.nextTry.trim()) out.push(`  下一回：${line.nextTry.trim()}`)
      }
    }
    if (day.finding.trim()) out.push(`发现：${day.finding.trim()}`)
    if (day.nextTry.trim()) out.push(`下一回：${day.nextTry.trim()}`)
    out.push('')
  }
  if (snap.projects.length > 0) {
    out.push('# 项目')
    for (const project of snap.projects) {
      out.push(`- ${project.title}（${STATUS_LABEL[project.status]}）`)
      if (project.goal.trim()) out.push(`  目标：${project.goal.trim()}`)
      for (const focus of project.focuses) {
        if (focus.trim()) out.push(`  重点：${focus.trim()}`)
      }
      if (project.nextTry.trim()) out.push(`  下一回：${project.nextTry.trim()}`)
    }
    out.push('')
  }
  const held = snap.memos.filter((memo) => memo.status === 'inbox' || memo.status === 'later')
  if (held.length > 0) {
    out.push('# 备忘录')
    for (const memo of held) {
      out.push(`- ${memo.text}${memo.status === 'later' ? '（先放着）' : ''}`)
    }
    out.push('')
  }
  return out.join('\n')
}

export function download(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
