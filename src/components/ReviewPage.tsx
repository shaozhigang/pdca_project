import { useState } from 'react'
import { formatCn } from '../dates'
import { bringNextToToday, setDestination } from '../repo'
import { projectName, reviewByTime, reviewForProject } from '../select'
import { useStore } from '../store'

export function ReviewPage() {
  const { snap, run } = useStore()
  const [byProject, setByProject] = useState(false)
  const entries = reviewByTime(snap)
  const projects = [...snap.projects].sort((a, b) => {
    if (a.status === b.status) return b.createdAt - a.createdAt
    if (a.status === 'active') return -1
    if (b.status === 'active') return 1
    return 0
  })

  return (
    <>
      <h1>复盘</h1>
      <div className="tabs">
        <button type="button" className={byProject ? '' : 'on'} onClick={() => setByProject(false)}>按时间</button>
        <button type="button" className={byProject ? 'on' : ''} onClick={() => setByProject(true)}>按项目</button>
      </div>
      {!byProject && entries.length === 0 ? <p className="quiet">晚上写下的发现，会出现在这里。</p> : null}
      {!byProject ? entries.map((entry) => (
        <article className="dayblock" key={entry.date}>
          <time>{formatCn(entry.date)}</time>
          {entry.finding.trim() ? <p className="find">{entry.finding}</p> : null}
          {entry.lineNotes.filter((note) => note.finding.trim()).map((note) => (
            <p className="find" key={`${note.text}-f`}>{note.text} · {note.finding}</p>
          ))}
          {entry.nextTry.trim() ? (
            <p className="next">
              下一回 · {entry.nextTry}
              {entry.projectIds.map((id) => <em className="tag" key={id}> {projectName(snap.projects, id)}</em>)}
            </p>
          ) : null}
          {entry.nextTry.trim() && !entry.destination ? (
            <button type="button" className="texty" onClick={() => void run(() => setDestination(entry.date, 'tomorrow'))}>放进明天</button>
          ) : null}
        </article>
      )) : null}
      {byProject ? projects.filter((project) => project.status !== 'done' || reviewForProject(snap, project.id).length > 0).map((project) => {
        const group = reviewForProject(snap, project.id)
        return (
          <article className="dayblock" key={project.id}>
            <b>{project.title}</b>
            {group.length === 0 ? <p className="quiet">还没有发现。</p> : null}
            {group.map((entry) => (
              <div key={entry.date}>
                {entry.finding.trim() ? <p className="find">{formatCn(entry.date)} · {entry.finding}</p> : null}
                {entry.lineNotes.filter((note) => note.projectId === project.id && note.finding.trim()).map((note) => (
                  <p className="find" key={`${entry.date}-${note.text}`}>{formatCn(entry.date)} · {note.finding}</p>
                ))}
              </div>
            ))}
            <p className="next">{project.nextTry.trim() ? `下一回 · ${project.nextTry}` : '还没有下一回'}</p>
            {project.nextTry.trim() ? (
              <button type="button" className="texty" onClick={() => { void run(() => bringNextToToday(project.id)); location.hash = 'today' }}>放进今天</button>
            ) : null}
          </article>
        )
      }) : null}
    </>
  )
}
