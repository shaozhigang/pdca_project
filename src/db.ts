import Dexie, { type EntityTable } from 'dexie'
import type { DayPage, Memo, PlanLine, Project, Settings } from './types'

export class HuanjiDB extends Dexie {
  memos!: EntityTable<Memo, 'id'>
  days!: EntityTable<DayPage, 'date'>
  lines!: EntityTable<PlanLine, 'id'>
  projects!: EntityTable<Project, 'id'>
  settings!: EntityTable<Settings, 'id'>

  constructor() {
    super('huanji')
    this.version(1).stores({
      memos: 'id, status, createdAt',
      days: 'date',
      lines: 'id, date, projectId, status, createdAt',
      projects: 'id, status, createdAt',
      settings: 'id',
    })
  }
}

export const db = new HuanjiDB()
