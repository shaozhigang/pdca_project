import { describe, expect, it } from 'vitest'
import { blankDay, type PlanLine } from '../src/types'
import { countsTowardCap, findConflict, looksLikeSlogan, missingToClose, spanOf, vagueGoal } from '../src/rules'

function line(partial: Partial<PlanLine> & Pick<PlanLine, 'text'>): PlanLine {
  return {
    id: partial.id ?? '1',
    text: partial.text,
    date: partial.date ?? '2026-12-02',
    startHour: partial.startHour ?? null,
    endHour: partial.endHour ?? null,
    fact: '',
    finding: '',
    nextTry: '',
    source: 'written',
    role: partial.role ?? 'plan',
    projectId: null,
    memoId: null,
    fromDay: null,
    status: partial.status ?? 'open',
    createdAt: 0,
  }
}

describe('口号和目标', () => {
  it('短口号会提示，写成动作的不会', () => {
    expect(looksLikeSlogan('下次更专注')).toBe(true)
    expect(looksLikeSlogan('明天上午先把价格问题写成一张清单再拜访')).toBe(false)
  })

  it('看不出结果的目标会提示', () => {
    expect(vagueGoal('今天加油')).toBe(true)
    expect(vagueGoal('上午把报价发出去')).toBe(false)
  })
})

describe('时间重叠', () => {
  it('同一小时的多行不算重叠，跨进别人的小时才算', () => {
    expect(findConflict(spanOf(9, null), [spanOf(9, null)])).toBe(-1)
    expect(findConflict(spanOf(9, 11), [spanOf(9, null)])).toBe(-1)
    expect(findConflict(spanOf(9, 11), [spanOf(10, null)])).toBe(0)
    expect(findConflict(spanOf(8, 10), [spanOf(9, 11)])).toBe(0)
  })
})

describe('一天的软上限和闭合', () => {
  it('缓冲不计入 5 条', () => {
    expect(countsTowardCap(line({ text: '缓冲', startHour: 10 }))).toBe(false)
    expect(countsTowardCap(line({ text: '打电话', startHour: 9 }))).toBe(true)
    expect(countsTowardCap(line({ text: '打电话' }))).toBe(false)
  })

  it('缺什么就说什么；下一回空着表示今天不改', () => {
    const day = { ...blankDay('2026-12-02'), goal: '把报价发出去', finding: '价格没讲清' }
    expect(missingToClose(day, [])).toEqual(['至少一条计划'])
    const withPlan = missingToClose(day, [line({ text: '写清单', startHour: 9 })])
    expect(withPlan).toEqual([])
    expect(missingToClose({ ...day, nextTry: '明天先写清单' }, [line({ text: '写清单' })])).toEqual([
      '下一回试的去向',
    ])
  })
})
