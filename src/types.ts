export type MemoStatus = 'inbox' | 'later' | 'dropped' | 'routed'
export type MemoRoute = 'today' | 'project' | null
export type LineSource = 'written' | 'memo' | 'improvement' | 'project'
export type LineRole = 'plan' | 'note'
export type LineStatus = 'open' | 'dropped'
export type ProjectStatus = 'active' | 'paused' | 'done'
export type Destination = 'tomorrow' | 'date' | 'project' | 'later'

export interface Memo {
  id: string
  text: string
  createdAt: number
  status: MemoStatus
  route: MemoRoute
  projectId: string | null
}

export interface PlanLine {
  id: string
  text: string
  date: string | null
  startHour: number | null
  endHour: number | null
  fact: string
  finding: string
  nextTry: string
  source: LineSource
  role: LineRole
  projectId: string | null
  memoId: string | null
  fromDay: string | null
  status: LineStatus
  createdAt: number
}

export interface DayPage {
  date: string
  goal: string
  finding: string
  nextTry: string
  destination: Destination | null
  destinationDate: string | null
  destinationProjectId: string | null
  spawnedLineId: string | null
  spawnedMemoId: string | null
  closedAt: number | null
  dirtyAfterClose: boolean
}

export interface Project {
  id: string
  title: string
  goal: string
  focuses: [string, string, string]
  nextTry: string
  status: ProjectStatus
  createdAt: number
  touchedAt: number
}

export interface Settings {
  id: 'app'
  dayStart: number
  dayEnd: number
  guideCount: number
  guideLastDate: string
  guideDismissedDate: string
  seenGuide: boolean
}

export interface Snapshot {
  memos: Memo[]
  days: DayPage[]
  lines: PlanLine[]
  projects: Project[]
  settings: Settings
}

export type PlaceResult =
  | { ok: true }
  | { ok: false; reason: 'conflict'; with: string }
  | { ok: false; reason: 'cap'; items: string[] }
  | { ok: false; reason: 'empty' }

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  dayStart: 6,
  dayEnd: 22,
  guideCount: 0,
  guideLastDate: '',
  guideDismissedDate: '',
  seenGuide: false,
}

export function blankDay(date: string): DayPage {
  return {
    date,
    goal: '',
    finding: '',
    nextTry: '',
    destination: null,
    destinationDate: null,
    destinationProjectId: null,
    spawnedLineId: null,
    spawnedMemoId: null,
    closedAt: null,
    dirtyAfterClose: false,
  }
}
