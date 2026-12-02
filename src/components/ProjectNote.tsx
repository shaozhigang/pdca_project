import { useState } from 'react'
import { formatCn } from '../dates'
import { addProjectLine, bringNextToToday, deleteLine, moveLine, patchLine, saveProjectFields, setProjectStatus } from '../repo'
import { projectPlans, reviewForProject } from '../select'
import { useStore } from '../store'
import type { PlanLine } from '../types'

export function ProjectNote({ id }: { id: string }) {
  const { snap, run } = useStore()
  const project = snap.projects.find((item) => item.id === id)
  const [task, setTask] = useState('')
  const [taskDate, setTaskDate] = useState('')
  if (!project) {
    return <p className="quiet">没有这个项目。<a href="#projects">回到项目</a></p>
  }
  const plans = projectPlans(snap.lines, project.id)
  const blanks = Math.max(0, 3 - plans.length)
  const review = reviewForProject(snap, project.id).slice(0, 6)
  const focusesLeft = project.focuses.filter((item) => !item.trim()).length

  return (
    <>
      <p className="quiet"><a href="#projects">全部项目</a></p>
      <div className="date">项目笔记</div>
      <div className="book">
        <div className="booktop">
          <div className="bookmain">
            <div className="k">标题</div>
            <input
              className="line"
              aria-label="标题"
              defaultValue={project.title}
              key={`${project.id}-title`}
              onBlur={(event) => {
                if (event.target.value.trim() === project.title) return
                void run(() => saveProjectFields(project.id, { title: event.target.value }))
              }}
            />
            <div className="k">目标</div>
            <textarea
              rows={2}
              aria-label="目标"
              placeholder="做成什么样算结束"
              defaultValue={project.goal}
              key={`${project.id}-goal`}
              onBlur={(event) => {
                if (event.target.value === project.goal) return
                void run(() => saveProjectFields(project.id, { goal: event.target.value }))
              }}
            />
            <div className="k">下一回</div>
            <input
              className="line"
              aria-label="下一回"
              placeholder="下一次要试的动作"
              defaultValue={project.nextTry}
              key={`${project.id}-next`}
              onBlur={(event) => {
                if (event.target.value === project.nextTry) return
                void run(() => saveProjectFields(project.id, { nextTry: event.target.value }))
              }}
            />
          </div>
          <ol className="focus">
            {project.focuses.map((focus, index) => (
              <li key={index}>
                <em>{index + 1}</em>
                <input
                  className="cell-input"
                  aria-label={`重点 ${index + 1}`}
                  placeholder="重点"
                  defaultValue={focus}
                  key={`${project.id}-focus-${index}`}
                  onBlur={(event) => {
                    if (event.target.value === focus) return
                    const next: [string, string, string] = [project.focuses[0], project.focuses[1], project.focuses[2]]
                    next[index] = event.target.value
                    void run(() => saveProjectFields(project.id, { focuses: next }))
                  }}
                />
              </li>
            ))}
          </ol>
        </div>
        {focusesLeft > 0 ? <p className="hint" style={{ padding: '0 16px' }}>重点正好 3 个。还没写的空着就行，要换一条就改掉其中一条。</p> : null}
        <div className="pdca">
          <span />
          <b>计划</b>
          <b>结果</b>
          <b>发现</b>
          <b>下一回试</b>
        </div>
        {plans.map((line) => <ProjectLine key={line.id} line={line} />)}
        {Array.from({ length: blanks }, (_, index) => (
          <div className="pdca" key={`blank-${index}`}>
            <span className="faint">月 日</span>
            <span />
            <span />
            <span />
            <span />
          </div>
        ))}
      </div>
      <form
        className="actions"
        onSubmit={(event) => {
          event.preventDefault()
          const text = task
          const when = taskDate || null
          void run(() => addProjectLine(project.id, text, when))
          setTask('')
          setTaskDate('')
        }}
      >
        <input className="line" aria-label="加一件" placeholder="加一件" value={task} onChange={(event) => setTask(event.target.value)} />
        <input type="date" aria-label="哪一天" value={taskDate} onChange={(event) => setTaskDate(event.target.value)} />
        <button className="btn" type="submit">加上</button>
      </form>
      <p className="hint">纸上先给三行日期。写满之后，再加一天。</p>
      {review.length > 0 ? (
        <div className="folded">
          <h2>发现</h2>
          {review.map((entry) => (
            <article className="dayblock" key={entry.date}>
              <time>{formatCn(entry.date)}</time>
              {entry.finding.trim() ? <p className="find">{entry.finding}</p> : null}
              {entry.lineNotes.filter((note) => note.projectId === project.id && note.finding.trim()).map((note) => (
                <p className="find" key={note.text}>{note.text} · {note.finding}</p>
              ))}
            </article>
          ))}
        </div>
      ) : null}
      <div className="actions">
        <button
          type="button"
          className="btn"
          disabled={!project.nextTry.trim()}
          onClick={() => {
            void run(() => bringNextToToday(project.id))
            location.hash = 'today'
          }}
        >
          把下一回放进今天
        </button>
        {project.status === 'active' ? (
          <>
            <button type="button" className="texty" onClick={() => void run(() => setProjectStatus(project.id, 'paused'))}>先放着</button>
            <button type="button" className="texty" onClick={() => void run(() => setProjectStatus(project.id, 'done'))}>做完了</button>
          </>
        ) : (
          <button type="button" className="texty" onClick={() => void run(() => setProjectStatus(project.id, 'active'))}>重新打开</button>
        )}
      </div>
    </>
  )
}

function ProjectLine({ line }: { line: PlanLine }) {
  const { run } = useStore()
  return (
    <div className="pdca">
      <input
        type="date"
        aria-label="日期"
        defaultValue={line.date ?? ''}
        onBlur={(event) => {
          const value = event.target.value
          if (!value || value === line.date) return
          void run(() => moveLine(line.id, value, null, null, true))
        }}
      />
      <div>
        <input
          className="cell-input"
          aria-label="计划"
          defaultValue={line.text}
          onBlur={(event) => {
            if (event.target.value.trim() === line.text) return
            void run(() => patchLine(line.id, { text: event.target.value }))
          }}
        />
        {line.role === 'note' ? <span className="from">进展</span> : null}
        {line.startHour === null && line.date ? <span className="faint">待放入</span> : null}
        <button type="button" className="texty" onClick={() => void run(() => deleteLine(line.id))}>删掉</button>
      </div>
      <textarea rows={2} aria-label="结果" placeholder="发生了什么" defaultValue={line.fact} onBlur={(event) => {
        if (event.target.value === line.fact) return
        void run(() => patchLine(line.id, { fact: event.target.value }))
      }} />
      <textarea rows={2} aria-label="发现" placeholder="发现" defaultValue={line.finding} onBlur={(event) => {
        if (event.target.value === line.finding) return
        void run(() => patchLine(line.id, { finding: event.target.value }))
      }} />
      <textarea rows={2} aria-label="下一回试" placeholder="下一回试" defaultValue={line.nextTry} onBlur={(event) => {
        if (event.target.value === line.nextTry) return
        void run(() => patchLine(line.id, { nextTry: event.target.value }))
      }} />
    </div>
  )
}
