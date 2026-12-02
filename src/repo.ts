import { addDays, todayKey } from './dates'
import { db } from './db'
import { countsTowardCap, findConflict, missingToClose, PLAN_CAP, spanOf } from './rules'
import {
  blankDay,
  DEFAULT_SETTINGS,
  type DayPage,
  type Destination,
  type LineSource,
  type Memo,
  type PlaceResult,
  type PlanLine,
  type Project,
  type ProjectStatus,
  type Settings,
  type Snapshot,
} from './types'

function nid(): string {
  return crypto.randomUUID()
}

function edited(day: DayPage): DayPage {
  if (!day.closedAt) return day
  return { ...day, dirtyAfterClose: true }
}

async function getSettings(): Promise<Settings> {
  return (await db.settings.get('app')) ?? DEFAULT_SETTINGS
}

async function getDay(date: string): Promise<DayPage> {
  return (await db.days.get(date)) ?? blankDay(date)
}

async function dirty(date: string | null) {
  if (!date) return
  const day = await db.days.get(date)
  if (day?.closedAt && !day.dirtyAfterClose) {
    await db.days.put({ ...day, dirtyAfterClose: true })
  }
}

async function touchProject(projectId: string | null) {
  if (!projectId) return
  const project = await db.projects.get(projectId)
  if (!project) return
  await db.projects.put({ ...project, touchedAt: Date.now() })
}

function makeLine(partial: {
  text: string
  source: LineSource
  date?: string | null
  startHour?: number | null
  endHour?: number | null
  fact?: string
  projectId?: string | null
  memoId?: string | null
  fromDay?: string | null
  role?: PlanLine['role']
}): PlanLine {
  return {
    id: nid(),
    text: partial.text,
    date: partial.date ?? null,
    startHour: partial.startHour ?? null,
    endHour: partial.endHour ?? null,
    fact: partial.fact ?? '',
    finding: '',
    nextTry: '',
    source: partial.source,
    role: partial.role ?? 'plan',
    projectId: partial.projectId ?? null,
    memoId: partial.memoId ?? null,
    fromDay: partial.fromDay ?? null,
    status: 'open',
    createdAt: Date.now(),
  }
}

async function checkSlot(
  date: string,
  start: number | null,
  end: number | null,
  ignoreId: string | null,
  text: string,
  force: boolean,
): Promise<PlaceResult> {
  if (start === null) return { ok: true }
  const lines = await db.lines.where('date').equals(date).toArray()
  const others = lines.filter(
    (line) => line.id !== ignoreId && line.status === 'open' && line.role === 'plan' && line.startHour !== null,
  )
  const candidate = spanOf(start, end)
  const hitIndex = findConflict(
    candidate,
    others.map((line) => spanOf(line.startHour as number, line.endHour)),
  )
  if (hitIndex >= 0) return { ok: false, reason: 'conflict', with: others[hitIndex].text }
  const occupying = others.filter(countsTowardCap)
  if (!force && text.trim() !== '缓冲' && occupying.length >= PLAN_CAP) {
    return { ok: false, reason: 'cap', items: occupying.map((line) => line.text) }
  }
  return { ok: true }
}

export async function loadAll(): Promise<Snapshot> {
  const [memos, days, lines, projects, settings] = await Promise.all([
    db.memos.toArray(),
    db.days.toArray(),
    db.lines.toArray(),
    db.projects.toArray(),
    getSettings(),
  ])
  return { memos, days, lines, projects, settings }
}

export async function addMemo(text: string) {
  const trimmed = text.trim()
  if (!trimmed) return
  await db.memos.add({
    id: nid(),
    text: trimmed,
    createdAt: Date.now(),
    status: 'inbox',
    route: null,
    projectId: null,
  })
}

export async function editMemo(id: string, text: string) {
  const memo = await db.memos.get(id)
  if (!memo || (memo.status !== 'inbox' && memo.status !== 'later')) return
  const trimmed = text.trim()
  if (!trimmed) return
  await db.memos.put({ ...memo, text: trimmed })
}

export async function deleteMemo(id: string) {
  const memo = await db.memos.get(id)
  if (!memo || memo.status !== 'inbox') return
  await db.memos.delete(id)
}

export async function holdMemo(id: string) {
  const memo = await db.memos.get(id)
  if (!memo || memo.status === 'dropped' || memo.status === 'routed') return
  await db.memos.put({ ...memo, status: 'later' })
}

export async function dropMemo(id: string) {
  const memo = await db.memos.get(id)
  if (!memo || memo.status === 'routed') return
  await db.memos.put({ ...memo, status: 'dropped', route: null })
}

export async function memoToToday(id: string) {
  await db.transaction('rw', db.memos, db.lines, db.days, async () => {
    const memo = await db.memos.get(id)
    if (!memo || memo.status === 'dropped' || memo.status === 'routed') return
    const date = todayKey()
    await db.lines.add(makeLine({ text: memo.text, date, source: 'memo', memoId: memo.id }))
    await db.memos.put({ ...memo, status: 'routed', route: 'today', projectId: null })
    await dirty(date)
  })
}

export async function memoToProject(id: string, projectId: string | null, title: string): Promise<string> {
  let created = projectId ?? ''
  await db.transaction('rw', db.memos, db.lines, db.projects, async () => {
    const memo = await db.memos.get(id)
    if (!memo || memo.status === 'dropped' || memo.status === 'routed') throw new Error('这条已经处理过了')
    let project: Project | undefined
    if (projectId) {
      project = await db.projects.get(projectId)
      if (!project || project.status !== 'active') throw new Error('这个项目不在做')
    } else {
      const name = title.trim()
      if (!name) throw new Error('写一个项目名字')
      project = {
        id: nid(),
        title: name,
        goal: '',
        focuses: ['', '', ''],
        nextTry: memo.text,
        status: 'active',
        createdAt: Date.now(),
        touchedAt: Date.now(),
      }
      await db.projects.add(project)
    }
    created = project.id
    if (!project.nextTry.trim()) {
      await db.projects.put({ ...project, nextTry: memo.text })
    }
    await db.lines.add(
      makeLine({ text: memo.text, source: 'memo', projectId: project.id, memoId: memo.id }),
    )
    await db.memos.put({ ...memo, status: 'routed', route: 'project', projectId: project.id })
  })
  return created
}

export async function saveGoal(date: string, goal: string) {
  const day = await getDay(date)
  await db.days.put(edited({ ...day, goal }))
}

export async function saveFinding(date: string, finding: string) {
  const day = await getDay(date)
  await db.days.put(edited({ ...day, finding }))
}

export async function saveNextTry(date: string, text: string) {
  await db.transaction('rw', db.days, db.lines, db.memos, db.projects, async () => {
    const day = await getDay(date)
    const trimmed = text.trim()
    if (!trimmed) {
      if (day.spawnedLineId) {
        const line = await db.lines.get(day.spawnedLineId)
        await db.lines.delete(day.spawnedLineId)
        await dirty(line?.date ?? null)
      }
      if (day.spawnedMemoId) await db.memos.delete(day.spawnedMemoId)
      await db.days.put(
        edited({
          ...day,
          nextTry: '',
          destination: null,
          destinationDate: null,
          destinationProjectId: null,
          spawnedLineId: null,
          spawnedMemoId: null,
        }),
      )
      return
    }
    if (day.spawnedLineId) {
      const line = await db.lines.get(day.spawnedLineId)
      if (line) await db.lines.put({ ...line, text: trimmed })
    }
    if (day.spawnedMemoId) {
      const memo = await db.memos.get(day.spawnedMemoId)
      if (memo) await db.memos.put({ ...memo, text: trimmed })
    }
    if (day.destinationProjectId) {
      const project = await db.projects.get(day.destinationProjectId)
      if (project) await db.projects.put({ ...project, nextTry: trimmed, touchedAt: Date.now() })
    }
    await db.days.put(edited({ ...day, nextTry: trimmed }))
  })
}

export async function setDestination(
  date: string,
  dest: Destination,
  extra?: { date?: string; projectId?: string },
) {
  await db.transaction('rw', db.days, db.lines, db.memos, db.projects, async () => {
    const day = await getDay(date)
    const text = day.nextTry.trim()
    if (!text) throw new Error('先写下下一回要试的动作')
    if (day.spawnedLineId) {
      const previous = await db.lines.get(day.spawnedLineId)
      await db.lines.delete(day.spawnedLineId)
      await dirty(previous?.date ?? null)
    }
    if (day.spawnedMemoId) await db.memos.delete(day.spawnedMemoId)

    let spawnedLineId: string | null = null
    let spawnedMemoId: string | null = null
    let destinationDate: string | null = null
    let destinationProjectId: string | null = null

    if (dest === 'later') {
      const memo: Memo = {
        id: nid(),
        text,
        createdAt: Date.now(),
        status: 'later',
        route: null,
        projectId: null,
      }
      await db.memos.add(memo)
      spawnedMemoId = memo.id
    } else {
      const target = dest === 'tomorrow' ? addDays(date, 1) : extra?.date
      if (!target) throw new Error('选一个日期')
      destinationDate = target
      if (dest === 'project') {
        if (!extra?.projectId) throw new Error('选一个项目')
        const project = await db.projects.get(extra.projectId)
        if (!project || project.status === 'done') throw new Error('这个项目已经做完了')
        destinationProjectId = project.id
        await db.projects.put({ ...project, nextTry: text, touchedAt: Date.now() })
      }
      const line = makeLine({
        text,
        date: target,
        source: 'improvement',
        projectId: destinationProjectId,
        fromDay: date,
      })
      await db.lines.add(line)
      spawnedLineId = line.id
      await dirty(target)
    }

    await db.days.put(
      edited({
        ...day,
        destination: dest,
        destinationDate,
        destinationProjectId,
        spawnedLineId,
        spawnedMemoId,
      }),
    )
  })
}

export async function addPlan(input: {
  text: string
  date: string
  startHour: number | null
  endHour?: number | null
  source?: LineSource
  projectId?: string | null
  force?: boolean
}): Promise<PlaceResult> {
  const text = input.text.trim()
  if (!text) return { ok: false, reason: 'empty' }
  const endHour = input.startHour === null ? null : (input.endHour ?? null)
  const check = await checkSlot(input.date, input.startHour, endHour, null, text, Boolean(input.force))
  if (!check.ok) return check
  await db.transaction('rw', db.lines, db.days, async () => {
    await db.lines.add(
      makeLine({
        text,
        date: input.date,
        startHour: input.startHour,
        endHour,
        source: input.source ?? 'written',
        projectId: input.projectId,
      }),
    )
    await dirty(input.date)
  })
  return { ok: true }
}

export async function moveLine(
  id: string,
  date: string,
  startHour: number | null,
  endHour: number | null,
  force = false,
): Promise<PlaceResult> {
  const line = await db.lines.get(id)
  if (!line || line.status !== 'open' || line.role !== 'plan') return { ok: false, reason: 'empty' }
  const check = await checkSlot(date, startHour, endHour, id, line.text, force)
  if (!check.ok) return check
  await db.transaction('rw', db.lines, db.days, async () => {
    await db.lines.put({
      ...line,
      date,
      startHour,
      endHour: startHour === null ? null : endHour,
    })
    await dirty(line.date)
    await dirty(date)
  })
  return { ok: true }
}

export async function changeSpan(id: string, endHour: number | null): Promise<PlaceResult> {
  const line = await db.lines.get(id)
  if (!line || line.startHour === null || !line.date) return { ok: false, reason: 'empty' }
  const check = await checkSlot(line.date, line.startHour, endHour, id, line.text, true)
  if (!check.ok) return check
  await db.lines.put({ ...line, endHour })
  await dirty(line.date)
  return { ok: true }
}

export async function patchLine(
  id: string,
  patch: Partial<Pick<PlanLine, 'text' | 'fact' | 'finding' | 'nextTry'>>,
) {
  await db.transaction('rw', db.lines, db.days, db.projects, async () => {
    const line = await db.lines.get(id)
    if (!line || line.status !== 'open') return
    const next = { ...line, ...patch }
    if (patch.text !== undefined) {
      const trimmed = patch.text.trim()
      if (!trimmed) return
      next.text = trimmed
    }
    await db.lines.put(next)
    await dirty(line.date)
    if (patch.fact !== undefined || patch.finding !== undefined || patch.nextTry !== undefined) {
      await touchProject(line.projectId)
    }
  })
}

export async function dropLine(id: string, intoFinding: boolean) {
  await db.transaction('rw', db.lines, db.days, async () => {
    const line = await db.lines.get(id)
    if (!line) return
    await db.lines.put({ ...line, status: 'dropped' })
    await dirty(line.date)
    if (intoFinding && line.date) {
      const day = await getDay(line.date)
      const finding = day.finding.trim() ? `${day.finding.trim()}\n${line.text}` : line.text
      await db.days.put(edited({ ...day, finding }))
    }
  })
}

export async function deleteLine(id: string) {
  await db.transaction('rw', db.lines, db.days, async () => {
    const line = await db.lines.get(id)
    if (!line) return
    await db.lines.delete(id)
    await dirty(line.date)
    const days = await db.days.toArray()
    for (const day of days) {
      if (day.spawnedLineId !== id) continue
      await db.days.put({
        ...day,
        spawnedLineId: null,
        destination: null,
        destinationDate: null,
        destinationProjectId: null,
        dirtyAfterClose: day.closedAt ? true : day.dirtyAfterClose,
      })
    }
  })
}

export async function lineToLater(id: string) {
  await db.transaction('rw', db.lines, db.memos, db.days, async () => {
    const line = await db.lines.get(id)
    if (!line) return
    const memo: Memo = {
      id: nid(),
      text: line.text,
      createdAt: Date.now(),
      status: 'later',
      route: null,
      projectId: line.projectId,
    }
    await db.memos.add(memo)
    await db.lines.delete(id)
    await dirty(line.date)
    const days = await db.days.toArray()
    for (const day of days) {
      if (day.spawnedLineId !== id) continue
      await db.days.put({
        ...day,
        spawnedLineId: null,
        spawnedMemoId: memo.id,
        destination: 'later',
        destinationDate: null,
        dirtyAfterClose: day.closedAt ? true : day.dirtyAfterClose,
      })
    }
  })
}

function hourTaken(lines: PlanLine[], hour: number): boolean {
  return lines.some((line) => {
    if (line.status !== 'open' || line.role === 'note' || line.startHour === null) return false
    const span = spanOf(line.startHour, line.endHour)
    return hour >= span.start && hour < span.end
  })
}

function pickHour(lines: PlanLine[], prefer: number, from: number, to: number): number | null {
  if (prefer >= from && prefer <= to && !hourTaken(lines, prefer)) return prefer
  for (let hour = from; hour <= to; hour++) {
    if (!hourTaken(lines, hour)) return hour
  }
  return null
}

export async function addBuffers(date: string, dayStart: number, dayEnd: number): Promise<string> {
  const lines = (await db.lines.where('date').equals(date).toArray()).filter((line) => line.status === 'open')
  const hasMorning = lines.some((line) => line.text.trim() === '缓冲' && line.startHour !== null && line.startHour < 13)
  const hasAfternoon = lines.some((line) => line.text.trim() === '缓冲' && line.startHour !== null && line.startHour >= 13)
  const morning = hasMorning ? null : pickHour(lines, 10, dayStart, Math.min(12, dayEnd))
  const afternoon = hasAfternoon ? null : pickHour(lines, 15, Math.max(13, dayStart), dayEnd)
  if (morning === null && afternoon === null) return '上午和下午都没有空出的一小时'
  await db.transaction('rw', db.lines, db.days, async () => {
    if (morning !== null) {
      await db.lines.add(makeLine({ text: '缓冲', date, startHour: morning, source: 'written' }))
    }
    if (afternoon !== null) {
      await db.lines.add(makeLine({ text: '缓冲', date, startHour: afternoon, source: 'written' }))
    }
    await dirty(date)
  })
  if (morning !== null && afternoon !== null) return '上午、下午各留了一段缓冲'
  if (morning !== null) return '上午留了一段缓冲'
  return '下午留了一段缓冲'
}

export async function completeDay(date: string, force: boolean): Promise<{ ok: true } | { ok: false; missing: string[] }> {
  const day = await getDay(date)
  const lines = await db.lines.where('date').equals(date).toArray()
  const missing = missingToClose(day, lines)
  if (missing.length > 0 && !force) return { ok: false, missing }
  await db.days.put({ ...day, closedAt: Date.now(), dirtyAfterClose: false })
  return { ok: true }
}

export async function saveProjectFields(
  id: string,
  patch: Partial<Pick<Project, 'title' | 'goal' | 'nextTry' | 'focuses'>>,
) {
  const project = await db.projects.get(id)
  if (!project) return
  if (patch.title !== undefined && !patch.title.trim()) throw new Error('标题要留着')
  const focuses = patch.focuses ?? project.focuses
  if (focuses.filter((item) => item.trim()).length > 3) throw new Error('重点正好 3 个')
  const nextFocuses: [string, string, string] = [focuses[0] ?? '', focuses[1] ?? '', focuses[2] ?? '']
  const touch = patch.focuses !== undefined || patch.nextTry !== undefined
  await db.projects.put({
    ...project,
    ...patch,
    title: patch.title?.trim() ?? project.title,
    focuses: nextFocuses,
    touchedAt: touch ? Date.now() : project.touchedAt,
  })
}

export async function setProjectStatus(id: string, status: ProjectStatus) {
  const project = await db.projects.get(id)
  if (!project) return
  await db.projects.put({ ...project, status })
}

export async function addProjectLine(projectId: string, text: string, date: string | null) {
  const trimmed = text.trim()
  if (!trimmed) return
  await db.transaction('rw', db.projects, db.lines, db.days, async () => {
    const project = await db.projects.get(projectId)
    if (!project) return
    if (project.status === 'done') throw new Error('这个项目已经做完了')
    await db.lines.add(makeLine({ text: trimmed, date, source: 'project', projectId }))
    await dirty(date)
    if (!project.nextTry.trim()) await db.projects.put({ ...project, nextTry: trimmed })
  })
}

export async function noteProgress(projectId: string, text: string) {
  const trimmed = text.trim()
  if (!trimmed) return
  await db.transaction('rw', db.lines, db.projects, async () => {
    await db.lines.add(
      makeLine({
        text: trimmed,
        fact: trimmed,
        date: todayKey(),
        source: 'project',
        projectId,
        role: 'note',
      }),
    )
    await touchProject(projectId)
  })
}

export async function bringNextToToday(projectId: string) {
  await db.transaction('rw', db.projects, db.lines, db.days, async () => {
    const project = await db.projects.get(projectId)
    if (!project) return
    const text = project.nextTry.trim()
    if (!text) throw new Error('先写一条下一回')
    const date = todayKey()
    const lines = await db.lines.toArray()
    const undated = lines.find(
      (line) =>
        line.projectId === projectId &&
        line.date === null &&
        line.text === text &&
        line.status === 'open' &&
        line.role === 'plan',
    )
    if (undated) {
      await db.lines.put({ ...undated, date, startHour: null, endHour: null })
      await dirty(date)
      return
    }
    const exists = lines.some(
      (line) =>
        line.projectId === projectId &&
        line.date === date &&
        line.text === text &&
        line.status === 'open' &&
        line.role === 'plan',
    )
    if (exists) return
    await db.lines.add(makeLine({ text, date, source: 'project', projectId }))
    await dirty(date)
  })
}

export async function noteGuideShown(today: string) {
  await db.transaction('rw', db.settings, async () => {
    const settings = (await db.settings.get('app')) ?? DEFAULT_SETTINGS
    if (settings.guideCount >= 7 || settings.guideLastDate === today) return
    await db.settings.put({ ...settings, guideCount: settings.guideCount + 1, guideLastDate: today })
  })
}

export async function createProject(title: string): Promise<string> {
  const name = title.trim()
  if (!name) throw new Error('写一个项目名字')
  const project: Project = {
    id: nid(),
    title: name,
    goal: '',
    focuses: ['', '', ''],
    nextTry: '',
    status: 'active',
    createdAt: Date.now(),
    touchedAt: Date.now(),
  }
  await db.projects.add(project)
  return project.id
}

export async function dismissGuide(today: string) {
  const settings = await getSettings()
  await db.settings.put({ ...settings, guideDismissedDate: today })
}

export async function markGuideSeen() {
  const settings = await getSettings()
  if (settings.seenGuide) return
  await db.settings.put({ ...settings, seenGuide: true })
}

export async function saveDayHours(dayStart: number, dayEnd: number) {
  if (!Number.isFinite(dayStart) || !Number.isFinite(dayEnd)) throw new Error('小时要是数字')
  if (dayEnd < dayStart) throw new Error('结束要晚于开始')
  if (dayStart < 0 || dayEnd > 23) throw new Error('选在 0 点到 23 点之间')
  const settings = await getSettings()
  await db.settings.put({ ...settings, dayStart, dayEnd })
}

export interface BackupFile {
  app: 'huanji'
  version: 1
  exportedAt: string
  memos: Memo[]
  days: DayPage[]
  lines: PlanLine[]
  projects: Project[]
  settings: Settings
}

export async function exportData(): Promise<BackupFile> {
  const snap = await loadAll()
  return { app: 'huanji', version: 1, exportedAt: new Date().toISOString(), ...snap }
}

function asFocuses(value: unknown): [string, string, string] {
  const list = Array.isArray(value) ? value : []
  return [String(list[0] ?? ''), String(list[1] ?? ''), String(list[2] ?? '')]
}

export async function importData(raw: string) {
  let data: Partial<BackupFile>
  try {
    data = JSON.parse(raw) as Partial<BackupFile>
  } catch {
    throw new Error('这不是环记的备份')
  }
  if (data?.app !== 'huanji' || !Array.isArray(data.memos) || !Array.isArray(data.days) || !Array.isArray(data.lines) || !Array.isArray(data.projects)) {
    throw new Error('这不是环记的备份')
  }
  const projects = data.projects.map((project) => ({ ...project, focuses: asFocuses(project.focuses) }))
  const settings = data.settings ? { ...DEFAULT_SETTINGS, ...data.settings, id: 'app' as const } : DEFAULT_SETTINGS
  await db.transaction('rw', db.memos, db.days, db.lines, db.projects, db.settings, async () => {
    await Promise.all([db.memos.clear(), db.days.clear(), db.lines.clear(), db.projects.clear(), db.settings.clear()])
    await db.memos.bulkAdd(data.memos as Memo[])
    await db.days.bulkAdd(data.days as DayPage[])
    await db.lines.bulkAdd(data.lines as PlanLine[])
    await db.projects.bulkAdd(projects)
    await db.settings.put(settings)
  })
}
