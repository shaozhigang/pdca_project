import { isStale } from './rules'
import { blankDay, type DayPage, type Destination, type Memo, type PlanLine, type Project, type Snapshot } from './types'

export function dayOf(days: DayPage[], date: string): DayPage {
  return days.find((day) => day.date === date) ?? blankDay(date)
}

export function inboxMemos(memos: Memo[]): Memo[] {
  return memos.filter((memo) => memo.status === 'inbox').sort((a, b) => b.createdAt - a.createdAt)
}

export function laterMemos(memos: Memo[]): Memo[] {
  return memos.filter((memo) => memo.status === 'later').sort((a, b) => b.createdAt - a.createdAt)
}

export function processedMemos(memos: Memo[]): Memo[] {
  return memos.filter((memo) => memo.status === 'dropped' || memo.status === 'routed').sort((a, b) => b.createdAt - a.createdAt)
}

export function unplacedOn(lines: PlanLine[], date: string): PlanLine[] {
  return lines.filter((line) => line.status === 'open' && line.role === 'plan' && line.date === date && line.startHour === null)
}

export function undatedPlans(lines: PlanLine[]): PlanLine[] {
  return lines.filter((line) => line.status === 'open' && line.role === 'plan' && line.date === null)
}

export function linesStartingAt(lines: PlanLine[], date: string, hour: number): PlanLine[] {
  return lines.filter((line) => line.role === 'plan' && line.date === date && line.startHour === hour)
}

export function continuationAt(lines: PlanLine[], date: string, hour: number): PlanLine | undefined {
  return lines.find((line) => {
    if (line.date !== date || line.status === 'dropped' || line.role === 'note' || line.startHour === null) return false
    if (line.startHour === hour) return false
    const end = line.endHour ?? line.startHour + 1
    return hour >= line.startHour && hour < end
  })
}

export function projectName(projects: Project[], id: string | null): string {
  if (!id) return ''
  return projects.find((project) => project.id === id)?.title ?? ''
}

export function activeProjects(projects: Project[]): Project[] {
  return projects.filter((project) => project.status === 'active').sort((a, b) => b.createdAt - a.createdAt)
}

export function projectPlans(lines: PlanLine[], projectId: string): PlanLine[] {
  return lines
    .filter((line) => line.projectId === projectId && line.status !== 'dropped')
    .sort((a, b) => {
      if (a.date === b.date) return (a.startHour ?? -1) - (b.startHour ?? -1)
      if (!a.date) return -1
      if (!b.date) return 1
      return a.date < b.date ? -1 : 1
    })
}

export interface LineNote {
  text: string
  finding: string
  nextTry: string
  projectId: string | null
}

export interface ReviewEntry {
  date: string
  finding: string
  nextTry: string
  destination: Destination | null
  projectIds: string[]
  lineNotes: LineNote[]
}

export function reviewByTime(snap: Snapshot): ReviewEntry[] {
  const dates = new Set<string>()
  for (const day of snap.days) {
    if (day.finding.trim() || day.nextTry.trim()) dates.add(day.date)
  }
  for (const line of snap.lines) {
    if (line.date && line.status === 'open' && (line.finding.trim() || line.nextTry.trim())) dates.add(line.date)
  }
  return [...dates]
    .sort((a, b) => (a < b ? 1 : -1))
    .map((date) => {
      const day = dayOf(snap.days, date)
      const projectIds = [
        ...new Set(
          snap.lines.filter((line) => line.date === date && line.projectId && line.status === 'open').map((line) => line.projectId as string),
        ),
      ]
      if (day.destinationProjectId && !projectIds.includes(day.destinationProjectId)) {
        projectIds.push(day.destinationProjectId)
      }
      const lineNotes = snap.lines
        .filter((line) => line.date === date && line.status === 'open' && (line.finding.trim() || line.nextTry.trim()))
        .map((line) => ({
          text: line.text,
          finding: line.finding,
          nextTry: line.nextTry,
          projectId: line.projectId,
        }))
      return {
        date,
        finding: day.finding,
        nextTry: day.nextTry,
        destination: day.destination,
        projectIds,
        lineNotes,
      }
    })
    .filter((entry) => entry.finding.trim() || entry.nextTry.trim() || entry.lineNotes.length > 0)
}

export function reviewForProject(snap: Snapshot, projectId: string): ReviewEntry[] {
  return reviewByTime(snap).filter(
    (entry) => entry.projectIds.includes(projectId) || entry.lineNotes.some((note) => note.projectId === projectId),
  )
}

export function staleProjects(projects: Project[], now = Date.now()): Project[] {
  return projects.filter((project) => project.status === 'active' && isStale(project.touchedAt, now))
}

export function openImprovements(days: DayPage[], today: string): DayPage[] {
  return days
    .filter((day) => day.date < today && day.nextTry.trim() && !day.destination)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
}

export function showMorningGuide(settings: Snapshot['settings'], today: string): boolean {
  if (settings.guideDismissedDate === today) return false
  return settings.guideLastDate === today || settings.guideCount < 7
}
