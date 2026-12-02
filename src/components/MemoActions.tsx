import { useState } from 'react'
import { dropMemo, holdMemo, memoToProject, memoToToday } from '../repo'
import { activeProjects } from '../select'
import { useStore } from '../store'
import type { Memo } from '../types'

export function MemoActions({ memo }: { memo: Memo }) {
  const { snap, run } = useStore()
  const projects = activeProjects(snap.projects)
  const [pick, setPick] = useState(false)
  const [chosen, setChosen] = useState(projects[0]?.id ?? '')
  const [name, setName] = useState('')

  return (
    <div>
      <div className="actions">
        <button type="button" className="texty" onClick={() => void run(() => holdMemo(memo.id))}>先放着</button>
        <button
          type="button"
          className="texty"
          onClick={() => {
            void run(() => memoToToday(memo.id))
            location.hash = 'today'
          }}
        >
          今天做
        </button>
        <button type="button" className="btn" onClick={() => setPick((open) => !open)}>放进项目</button>
        <button type="button" className="texty" onClick={() => void run(() => dropMemo(memo.id))}>不用了</button>
      </div>
      {pick ? (
        <div>
          {projects.map((project) => (
            <button
              key={project.id}
              type="button"
              className={chosen === project.id ? 'pick on' : 'pick'}
              onClick={() => setChosen(project.id)}
            >
              <span>
                <b>{project.title}</b>
                {project.nextTry.trim() ? <small>下一回 · {project.nextTry}</small> : null}
              </span>
            </button>
          ))}
          <label className="pair" style={{ marginTop: 8 }}>
            <span className="quiet">新开</span>
            <input className="line" value={name} placeholder="只写一个名字" aria-label="新项目的名字" onChange={(event) => setName(event.target.value)} />
          </label>
          <div className="actions">
            <button
              type="button"
              className="btn"
              disabled={!name.trim() && !chosen}
              onClick={() => {
                const title = name.trim()
                void run(async () => {
                  const id = await memoToProject(memo.id, title ? null : chosen, title)
                  location.hash = `project/${id}`
                })
              }}
            >
              放进去
            </button>
            <button type="button" className="texty" onClick={() => setPick(false)}>先不放</button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
