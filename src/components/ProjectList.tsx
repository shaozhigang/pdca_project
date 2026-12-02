import { useState } from 'react'
import { createProject, noteProgress, setProjectStatus } from '../repo'
import { activeProjects, staleProjects } from '../select'
import { useStore } from '../store'

export function ProjectList() {
  const { snap, run } = useStore()
  const [title, setTitle] = useState('')
  const [progress, setProgress] = useState<Record<string, string>>({})
  const stale = staleProjects(snap.projects)
  const staleIds = new Set(stale.map((project) => project.id))
  const active = activeProjects(snap.projects).filter((project) => !staleIds.has(project.id))
  const paused = snap.projects.filter((project) => project.status === 'paused')
  const done = snap.projects.filter((project) => project.status === 'done')

  return (
    <>
      <h1>项目</h1>
      <p className="lead">这些一起往前走。今天要动哪一个，再拿去今天。</p>
      <form
        className="capture"
        onSubmit={(event) => {
          event.preventDefault()
          const name = title
          void run(async () => {
            const id = await createProject(name)
            location.hash = `project/${id}`
          })
          setTitle('')
        }}
      >
        <input className="line" aria-label="新项目的名字" placeholder="新开一个" value={title} onChange={(event) => setTitle(event.target.value)} />
        <button className="btn" type="submit">新开</button>
      </form>
      {stale.length > 0 ? (
        <div className="note">
          <p>该确认了。写一句进展，改重点，或先放着。</p>
          {stale.map((project) => (
            <form
              key={project.id}
              className="place-row"
              onSubmit={(event) => {
                event.preventDefault()
                const text = progress[project.id] ?? ''
                void run(() => noteProgress(project.id, text))
                setProgress((current) => ({ ...current, [project.id]: '' }))
              }}
            >
              <a href={`#project/${project.id}`}><b>{project.title}</b></a>
              <input
                className="line"
                aria-label={`${project.title}的进展`}
                placeholder="写一句进展"
                value={progress[project.id] ?? ''}
                onChange={(event) => setProgress((current) => ({ ...current, [project.id]: event.target.value }))}
              />
              <button className="texty" type="submit">记上</button>
              <button className="texty" type="button" onClick={() => void run(() => setProjectStatus(project.id, 'paused'))}>先放着</button>
            </form>
          ))}
        </div>
      ) : null}
      {active.length === 0 && stale.length === 0 ? <p className="quiet">一件事要跨很多天，就在这里开一个项目。今天仍然只拿几件过来。</p> : null}
      {active.map((project) => (
        <a className="item" key={project.id} href={`#project/${project.id}`}>
          <span>
            <b>{project.title}</b>
            <small>{project.nextTry.trim() ? `下一回 · ${project.nextTry}` : '还没有下一回'}</small>
          </span>
        </a>
      ))}
      {paused.length > 0 ? (
        <div className="folded">
          <h2>先放着 · {paused.length}</h2>
          {paused.map((project) => (
            <a className="item" key={project.id} href={`#project/${project.id}`}>
              <span>{project.title}<small>{project.nextTry.trim() || '先放着'}</small></span>
            </a>
          ))}
        </div>
      ) : null}
      {done.length > 0 ? (
        <div className="folded">
          <h2>做完了 · {done.length}</h2>
          {done.map((project) => (
            <a className="item" key={project.id} href={`#project/${project.id}`}>
              <span>{project.title}</span>
            </a>
          ))}
        </div>
      ) : null}
    </>
  )
}
