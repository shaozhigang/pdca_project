import { useEffect, useState, type DragEvent } from 'react'
import { addDays, formatCn, formatSpan, formatStamp, formatWeekday, lastDays, todayKey } from '../dates'
import {
  addBuffers,
  addPlan,
  changeSpan,
  completeDay,
  deleteLine,
  dismissGuide,
  dropLine,
  lineToLater,
  moveLine,
  noteGuideShown,
  patchLine,
  saveFinding,
  saveGoal,
  saveNextTry,
  setDestination,
} from '../repo'
import { looksLikeSlogan, missingToClose, PLAN_CAP, vagueGoal } from '../rules'
import {
  continuationAt,
  dayOf,
  inboxMemos,
  linesStartingAt,
  openImprovements,
  projectName,
  showMorningGuide,
  undatedPlans,
  unplacedOn,
} from '../select'
import { useStore } from '../store'
import type { Destination, PlaceResult, PlanLine } from '../types'
import { MemoActions } from './MemoActions'

function conflictText(result: PlaceResult): string | null {
  if (result.ok || result.reason !== 'conflict') return null
  return `这一段和「${result.with}」叠在一起了。改一下时间。`
}

export function Today() {
  const today = todayKey()
  const { snap, run } = useStore()
  const [date, setDate] = useState(today)
  const day = dayOf(snap.days, date)
  const { dayStart, dayEnd } = snap.settings
  const hours = Array.from({ length: dayEnd - dayStart + 1 }, (_, index) => dayStart + index)
  const [goal, setGoal] = useState(day.goal)
  const [finding, setFinding] = useState(day.finding)
  const [nextTry, setNextTry] = useState(day.nextTry)
  const [adding, setAdding] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [conflict, setConflict] = useState<string | null>(null)
  const [cap, setCap] = useState<{ items: string[]; go: () => Promise<unknown> } | null>(null)
  const [notice, setNotice] = useState('')
  const [destMode, setDestMode] = useState<'date' | 'project' | null>(null)
  const [destDate, setDestDate] = useState(addDays(today, 1))
  const [destProject, setDestProject] = useState('')
  const [dropId, setDropId] = useState<string | null>(null)
  const [intoFinding, setIntoFinding] = useState(true)

  useEffect(() => {
    const current = dayOf(snap.days, date)
    setGoal(current.goal)
    setFinding(current.finding)
    setNextTry(current.nextTry)
    setDestDate(addDays(date, 1))
    setAdding(null)
    setDraft('')
    setConflict(null)
    setCap(null)
  }, [date]) // 只在换日时收回输入，避免保存后把正在写的字盖掉

  useEffect(() => {
    if (date !== today) return
    if (snap.settings.guideDismissedDate === today) return
    if (snap.settings.guideCount >= 7 || snap.settings.guideLastDate === today) return
    void run(() => noteGuideShown(today))
  }, [date, today, run, snap.settings.guideCount, snap.settings.guideDismissedDate, snap.settings.guideLastDate])

  const inbox = inboxMemos(snap.memos)
  const unplaced = unplacedOn(snap.lines, date)
  const waiting = date === today ? openImprovements(snap.days, today) : []
  const undated = date === today ? undatedPlans(snap.lines) : []
  const active = snap.projects.filter((project) => project.status === 'active')
  const preview = { ...day, goal, finding, nextTry }
  const missing = missingToClose(preview, snap.lines)
  const anyPlan = snap.lines.some((line) => line.date === date && line.role === 'plan' && line.status === 'open' && line.text.trim())
  const anyFact = snap.lines.some((line) => line.date === date && line.fact.trim())
  const anyFinding = Boolean(finding.trim()) || snap.lines.some((line) => line.date === date && line.finding.trim())
  const anyNext = Boolean(nextTry.trim()) || snap.lines.some((line) => line.date === date && line.nextTry.trim())

  async function handlePlace(result: PlaceResult, retry: () => Promise<unknown>) {
    if (!result.ok && result.reason === 'cap') {
      setCap({ items: result.items, go: retry })
      return
    }
    const message = conflictText(result)
    setConflict(message)
    if (result.ok) {
      setCap(null)
      setAdding(null)
      setDraft('')
    }
  }

  async function place(id: string, hour: number, force = false) {
    await run(async () => {
      const result = await moveLine(id, date, hour, null, force)
      await handlePlace(result, () => moveLine(id, date, hour, null, true))
    })
  }

  async function commitNew(hour: number, force = false) {
    await run(async () => {
      const result = await addPlan({ text: draft, date, startHour: hour, force })
      await handlePlace(result, () => addPlan({ text: draft, date, startHour: hour, force: true }))
    })
  }

  function onDropHour(event: DragEvent, hour: number) {
    event.preventDefault()
    const id = event.dataTransfer.getData('text/plain')
    if (!id) return
    const continued = continuationAt(snap.lines, date, hour)
    if (continued) {
      setConflict(`这一小时在「${continued.text}」里面。要放这里，先改那一条的时间。`)
      return
    }
    void place(id, hour)
  }

  const placedLabel = (() => {
    if (!day.destination) return ''
    if (day.destination === 'later') return '已放进「先放着」'
    if (day.destination === 'project') {
      const name = projectName(snap.projects, day.destinationProjectId)
      const when = day.destinationDate ? formatCn(day.destinationDate) : ''
      return `已放进「${name}」${when ? ` · ${when} 的待放入` : ''}`
    }
    return day.destinationDate ? `已放进 ${formatCn(day.destinationDate)} 的待放入` : ''
  })()

  return (
    <>
      {date === today && showMorningGuide(snap.settings, today) ? (
        <div className="note">
          <p>早晨做一步就够。可以跳过。</p>
          <div className="actions">
            <a className="texty" href="#memo">处理一条备忘录</a>
            <button type="button" className="texty" onClick={() => document.getElementById('unplaced')?.scrollIntoView({ behavior: 'smooth' })}>看留下的下一回</button>
            <button type="button" className="texty" onClick={() => document.getElementById('goal')?.focus()}>写今天的目标</button>
            <button type="button" className="texty" onClick={() => document.getElementById('sheet')?.scrollIntoView({ behavior: 'smooth' })}>把一件事放到小时上</button>
            <button type="button" className="texty" onClick={() => void run(() => dismissGuide(today))}>跳过</button>
          </div>
        </div>
      ) : null}

      <div className="date-row">
        <button type="button" className="texty" onClick={() => setDate(addDays(date, -1))}>前一天</button>
        <strong>{formatCn(date)} {formatWeekday(date)}</strong>
        <button type="button" className="texty" onClick={() => setDate(addDays(date, 1))}>后一天</button>
        {date !== today ? <button type="button" className="texty" onClick={() => setDate(today)}>回到今天</button> : null}
      </div>

      {date === today && inbox.length > 10 ? (
        <div className="note">
          <p>未处理还有 {inbox.length} 条。先处理几条，今天的计划才是真的。</p>
          <b>{inbox[0].text}</b>
          <MemoActions memo={inbox[0]} />
          <p className="quiet"><a href="#memo">其余的去备忘录</a></p>
        </div>
      ) : null}

      <div className="sheet" id="sheet">
        <div className="goalbar">
          <span>{formatCn(date)}</span>
          <input
            id="goal"
            className="line"
            aria-label="今天的目标"
            placeholder="今天的目标"
            value={goal}
            onChange={(event) => setGoal(event.target.value)}
            onBlur={() => void run(() => saveGoal(date, goal))}
          />
          <span>今天的目标</span>
          <span className="hint">想取得的成果，和想实现的愿望</span>
        </div>
        {vagueGoal(goal) ? <p className="hint" style={{ padding: '0 14px' }}>能否改成一个看得到的结果，或一个数字？</p> : null}

        <div className="unplaced" id="unplaced">
          <h2>待放入</h2>
          {waiting.map((old) => (
            <div className="place-row" key={old.date}>
              <span>
                <b>{old.nextTry}</b>
                <span className="from"> {formatCn(old.date)}留下的</span>
              </span>
              <button type="button" className="texty" onClick={() => void run(() => setDestination(old.date, 'date', { date: today }))}>放到今天</button>
              <button type="button" className="texty" onClick={() => void run(() => setDestination(old.date, 'tomorrow'))}>明天</button>
              <button type="button" className="texty" onClick={() => void run(() => setDestination(old.date, 'later'))}>以后做</button>
            </div>
          ))}
          {unplaced.length === 0 && waiting.length === 0 ? <p className="faint">决定今天做、还没放到钟点上的事，会在这里。</p> : null}
          {unplaced.map((line) => (
            <UnplacedRow
              key={line.id}
              line={line}
              hours={hours}
              project={projectName(snap.projects, line.projectId)}
              onPlace={(hour) => void place(line.id, hour)}
              onDate={(next) => void run(() => moveLine(line.id, next, null, null, true))}
              onLater={() => void run(() => lineToLater(line.id))}
            />
          ))}
          {undated.length > 0 ? (
            <>
              <h2>还没定日子</h2>
              {undated.map((line) => (
                <div className="place-row" key={line.id}>
                  <span>
                    <b>{line.text}</b>
                    {line.projectId ? <em className="tag"> {projectName(snap.projects, line.projectId)}</em> : null}
                  </span>
                  <button type="button" className="texty" onClick={() => void run(() => moveLine(line.id, today, null, null, true))}>拿到今天</button>
                </div>
              ))}
            </>
          ) : null}
          <div className="actions">
            <button
              type="button"
              className="texty"
              onClick={() => {
                void run(async () => {
                  setNotice(await addBuffers(date, dayStart, dayEnd))
                })
              }}
            >
              上午下午各留一段缓冲
            </button>
            {notice ? <span className="quiet">{notice}</span> : null}
          </div>
        </div>

        {cap ? (
          <div className="note">
            <p>今天已经排了 {PLAN_CAP} 件。再加一件之前，先看看要不要移走一条。</p>
            <ul>{cap.items.map((item) => <li key={item}>{item}</li>)}</ul>
            <div className="actions">
              <button type="button" className="texty" onClick={() => void run(cap.go).then(() => setCap(null))}>仍然添加</button>
              <button type="button" className="texty" onClick={() => setCap(null)}>先不加</button>
            </div>
          </div>
        ) : null}
        {conflict ? <p className="hint" role="status" style={{ padding: '0 14px' }}>{conflict}</p> : null}

        <div className="head">
          <div />
          <div className="c col-p"><i className="letter lp">P</i><b>计划</b><small>{anyPlan ? '时间表' : '从备忘录拿进来的事'}</small></div>
          <div className="c col-d"><i className="letter ld">D</i><b>结果</b><small>{anyFact ? '发生了什么' : '成果写在这里'}</small></div>
          <div className="c col-c"><i className="letter lc">C</i><b>发现</b><small>{anyFinding ? '自己有什么发现' : '不顺利的原因'}</small></div>
          <div className="c col-a"><i className="letter la">A</i><b>下一回试</b><small>{anyNext ? '解决问题的行动' : '写成一个动作'}</small></div>
        </div>

        {hours.map((hour) => {
          const starting = linesStartingAt(snap.lines, date, hour)
          const continued = continuationAt(snap.lines, date, hour)
          if (adding === hour) {
            return (
              <form
                key={hour}
                className="h fill"
                onSubmit={(event) => {
                  event.preventDefault()
                  void commitNew(hour)
                }}
              >
                <div className="t">{hour}:00</div>
                <div className="c col-p">
                  <input className="cell-input" autoFocus aria-label="计划" placeholder="要做的事" value={draft} onChange={(event) => setDraft(event.target.value)} />
                </div>
                <div className="c col-d"><button className="btn" type="submit">写下</button></div>
                <div className="c col-c" />
                <div className="c col-a"><button type="button" className="texty" onClick={() => setAdding(null)}>取消</button></div>
              </form>
            )
          }
          if (starting.length === 0) {
            return (
              <div
                key={hour}
                className={continued ? 'h cont' : 'h empty'}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => onDropHour(event, hour)}
              >
                <div className="t">{hour}:00</div>
                <button
                  type="button"
                  className="hour-hit"
                  aria-label={continued ? `${hour}点这一小时在上一条里面` : `在 ${hour}:00 写入`}
                  onClick={() => {
                    if (continued) {
                      setConflict(`这一小时在「${continued.text}」里面。要放这里，先改那一条的时间。`)
                      return
                    }
                    setConflict(null)
                    setAdding(hour)
                  }}
                >
                  {continued ? `延续 · ${continued.text}` : ''}
                </button>
              </div>
            )
          }
          return starting.map((line) => (
            <LineRow
              key={line.id}
              line={line}
              hours={hours}
              project={projectName(snap.projects, line.projectId)}
              dropping={dropId === line.id}
              intoFinding={intoFinding}
              onDropping={(value) => setIntoFinding(value)}
              onAskDrop={() => setDropId(line.id)}
              onCancelDrop={() => setDropId(null)}
              onSpan={(endHour) => {
                void run(async () => {
                  const result = await changeSpan(line.id, endHour)
                  setConflict(conflictText(result))
                })
              }}
            />
          ))
        })}

        <div className="close-row">
          <div className="t">这一天</div>
          <div className="c">
            <span className="quiet">发现</span>
            <textarea rows={3} aria-label="今天的发现" placeholder="哪里不顺利，原因是什么。也可以写顺利的发现。" value={finding} onChange={(event) => setFinding(event.target.value)} onBlur={() => void run(() => saveFinding(date, finding))} />
          </div>
          <div className="c">
            <span className="quiet">下一回试</span>
            <textarea rows={3} aria-label="下一回试" placeholder="什么时候、做什么、做到哪一步算数" value={nextTry} onChange={(event) => setNextTry(event.target.value)} onBlur={() => void run(() => saveNextTry(date, nextTry))} />
            {looksLikeSlogan(nextTry) ? <p className="hint">这句像口号。改成：什么时候、做什么、做到哪一步算数。</p> : null}
            {nextTry.trim() ? (
              <div className="actions">
                <button type="button" className="texty" onClick={() => void run(async () => { await saveNextTry(date, nextTry); await setDestination(date, 'tomorrow') })}>明天</button>
                <button type="button" className="texty" onClick={() => setDestMode(destMode === 'date' ? null : 'date')}>指定日期</button>
                <button type="button" className="texty" onClick={() => setDestMode(destMode === 'project' ? null : 'project')}>放进项目</button>
                <button type="button" className="texty" onClick={() => void run(async () => { await saveNextTry(date, nextTry); await setDestination(date, 'later') })}>以后做</button>
              </div>
            ) : null}
            {destMode === 'date' ? (
              <div className="actions">
                <input type="date" aria-label="放到哪一天" value={destDate} onChange={(event) => setDestDate(event.target.value)} />
                <button type="button" className="btn" onClick={() => void choose('date', { date: destDate })}>放到这天</button>
              </div>
            ) : null}
            {destMode === 'project' ? (
              <div className="actions">
                <select aria-label="哪个项目" value={destProject} onChange={(event) => setDestProject(event.target.value)}>
                  <option value="">选一个在做的项目</option>
                  {active.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
                </select>
                <input type="date" aria-label="项目里的哪一天" value={destDate} onChange={(event) => setDestDate(event.target.value)} />
                <button type="button" className="btn" disabled={!destProject || !destDate} onClick={() => void choose('project', { date: destDate, projectId: destProject })}>放进这天</button>
              </div>
            ) : null}
            {placedLabel ? <p className="hint">{placedLabel}</p> : null}
          </div>
        </div>
        <div className="seal-wrap">
          {day.closedAt && !day.dirtyAfterClose ? <div className="seal">完成<br />{formatStamp(day.closedAt)}</div> : null}
          {day.dirtyAfterClose ? <div className="seal faded">已改，可再次完成</div> : null}
        </div>
      </div>

      <div className="actions">
        <button type="button" className="btn" onClick={() => void finish(false)}>完成</button>
        {missing.length > 0 ? (
          <span className="quiet">还差：{missing.join('、')}。<button type="button" className="texty" onClick={() => void finish(true)}>先这样</button></span>
        ) : null}
      </div>

      <div className="week" aria-label="最近 7 天">
        {lastDays(today, 7).map((key) => {
          const closed = snap.days.some((item) => item.date === key && item.closedAt && !item.dirtyAfterClose)
          return (
            <button key={key} type="button" className={`${date === key ? 'view' : ''} ${closed ? 'on' : ''}`} onClick={() => setDate(key)} aria-label={`${formatCn(key)}${closed ? ' 已完成' : ''}`}>
              <i />
              {formatWeekday(key).slice(2)}
            </button>
          )
        })}
      </div>
      <p className="quiet">
        未处理 {inbox.length} 条 · <a href="#memo">备忘录</a>
        {' · '}
        在做的项目 {active.length} 个 · <a href="#projects">项目</a>
      </p>
    </>
  )

  async function choose(dest: Destination, extra?: { date?: string; projectId?: string }) {
    await run(async () => {
      await saveNextTry(date, nextTry)
      await setDestination(date, dest, extra)
    })
    setDestMode(null)
  }

  async function finish(force: boolean) {
    if (!force && missing.length > 0) return
    await run(async () => {
      await saveGoal(date, goal)
      await saveFinding(date, finding)
      await saveNextTry(date, nextTry)
      const result = await completeDay(date, force)
      if (!result.ok) throw new Error(`还差：${result.missing.join('、')}`)
    })
  }
}

function UnplacedRow({
  line,
  hours,
  project,
  onPlace,
  onDate,
  onLater,
}: {
  line: PlanLine
  hours: number[]
  project: string
  onPlace: (hour: number) => void
  onDate: (date: string) => void
  onLater: () => void
}) {
  const [hour, setHour] = useState(String(hours[0] ?? 9))
  const [when, setWhen] = useState('')
  return (
    <div className="place-row" draggable onDragStart={(event) => event.dataTransfer.setData('text/plain', line.id)}>
      <span>
        <b>{line.text}</b>
        {project ? <em className="tag"> {project}</em> : null}
        {line.fromDay ? <span className="from"> {formatCn(line.fromDay)}留下的</span> : null}
      </span>
      <select className="span-select" aria-label="放到哪一小时" value={hour} onChange={(event) => setHour(event.target.value)}>
        {hours.map((item) => <option key={item} value={item}>{item}:00</option>)}
      </select>
      <button type="button" className="texty" onClick={() => onPlace(Number(hour))}>放入</button>
      <input type="date" aria-label="改到哪一天" value={when} onChange={(event) => setWhen(event.target.value)} />
      <button type="button" className="texty" disabled={!when} onClick={() => onDate(when)}>改期</button>
      <button type="button" className="texty" onClick={onLater}>以后做</button>
    </div>
  )
}

function LineRow({
  line,
  hours,
  project,
  dropping,
  intoFinding,
  onDropping,
  onAskDrop,
  onCancelDrop,
  onSpan,
}: {
  line: PlanLine
  hours: number[]
  project: string
  dropping: boolean
  intoFinding: boolean
  onDropping: (value: boolean) => void
  onAskDrop: () => void
  onCancelDrop: () => void
  onSpan: (endHour: number | null) => void
}) {
  const { run } = useStore()
  const dropped = line.status === 'dropped'
  return (
    <div className="h fill">
      <div className="t">{line.startHour !== null ? formatSpan(line.startHour, line.endHour) : ''}</div>
      <div className={dropped ? 'c col-p dropped' : 'c col-p'}>
        {dropped ? line.text : (
          <input
            className="cell-input"
            aria-label="计划"
            defaultValue={line.text}
            onBlur={(event) => {
              if (event.target.value.trim() === line.text) return
              void run(() => patchLine(line.id, { text: event.target.value }))
            }}
          />
        )}
        {project ? <em className="tag">{project}</em> : null}
        {!dropped && line.text.trim() !== '缓冲' ? (
          <div className="actions">
            <select
              className="span-select"
              aria-label="结束时间"
              defaultValue={line.endHour ?? ''}
              onChange={(event) => onSpan(event.target.value ? Number(event.target.value) : null)}
            >
              <option value="">不跨小时</option>
              {hours.filter((hour) => line.startHour !== null && hour > line.startHour).map((hour) => (
                <option key={hour} value={hour}>到 {hour}:00</option>
              ))}
            </select>
            <button type="button" className="texty" onClick={onAskDrop}>放弃</button>
            <button type="button" className="texty" onClick={() => void run(() => deleteLine(line.id))}>删掉</button>
          </div>
        ) : null}
        {dropping ? (
          <div className="actions">
            <label className="quiet">
              <input type="checkbox" checked={intoFinding} onChange={(event) => onDropping(event.target.checked)} />
              把这句话写进今天的发现
            </label>
            <button type="button" className="texty" onClick={() => { void run(() => dropLine(line.id, intoFinding)); onCancelDrop() }}>确定放弃</button>
            <button type="button" className="texty" onClick={onCancelDrop}>取消</button>
          </div>
        ) : null}
      </div>
      <div className="c col-d">
        {dropped ? <span className="faint">已放弃</span> : (
          <textarea
            rows={2}
            aria-label="结果"
            placeholder="发生了什么"
            defaultValue={line.fact}
            onBlur={(event) => {
              if (event.target.value === line.fact) return
              void run(() => patchLine(line.id, { fact: event.target.value }))
            }}
          />
        )}
      </div>
      <div className="c col-c">
        {dropped ? null : (
          <textarea
            rows={2}
            aria-label="这一小时的发现"
            placeholder="发现"
            defaultValue={line.finding}
            onBlur={(event) => {
              if (event.target.value === line.finding) return
              void run(() => patchLine(line.id, { finding: event.target.value }))
            }}
          />
        )}
      </div>
      <div className="c col-a">
        {dropped ? null : (
          <textarea
            rows={2}
            aria-label="这一小时的下一回"
            placeholder="下一回试"
            defaultValue={line.nextTry}
            onBlur={(event) => {
              if (event.target.value === line.nextTry) return
              void run(() => patchLine(line.id, { nextTry: event.target.value }))
            }}
          />
        )}
      </div>
    </div>
  )
}
