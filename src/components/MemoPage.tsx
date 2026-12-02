import { useState } from 'react'
import { formatWhen, todayKey } from '../dates'
import { deleteMemo, editMemo } from '../repo'
import { inboxMemos, laterMemos, processedMemos } from '../select'
import { useStore } from '../store'
import type { Memo } from '../types'
import { MemoActions } from './MemoActions'

export function MemoPage() {
  const { snap } = useStore()
  const [tab, setTab] = useState<'inbox' | 'later'>('inbox')
  const [open, setOpen] = useState<string | null>(null)
  const [showOld, setShowOld] = useState(false)
  const today = todayKey()
  const inbox = inboxMemos(snap.memos)
  const later = laterMemos(snap.memos)
  const old = processedMemos(snap.memos)
  const list = tab === 'inbox' ? inbox : later
  const current = list.some((memo) => memo.id === open) ? open : list[0]?.id

  return (
    <>
      <h1>备忘录</h1>
      <p className="lead">{tab === 'inbox' ? '先记下来。要不要做，看这一条的时候再决定。' : '这些先不占今天。想做的时候再拿一条出来。'}</p>
      <div className="tabs">
        <button type="button" className={tab === 'inbox' ? 'on' : ''} onClick={() => setTab('inbox')}>未处理 · {inbox.length}</button>
        <button type="button" className={tab === 'later' ? 'on' : ''} onClick={() => setTab('later')}>先放着 · {later.length}</button>
      </div>
      {list.length === 0 ? <p className="quiet">想到一句，写在顶上那一行。先不要决定做不做。</p> : null}
      {list.map((memo) =>
        memo.id === current ? (
          <OpenMemo key={memo.id} memo={memo} today={today} />
        ) : (
          <button key={memo.id} type="button" className="item" onClick={() => setOpen(memo.id)}>
            <span>{memo.text}<small>{formatWhen(memo.createdAt, today)}</small></span>
          </button>
        ),
      )}
      {old.length > 0 ? (
        <div className="folded">
          <button type="button" className="texty" onClick={() => setShowOld((value) => !value)}>已经处理 · {old.length}</button>
          {showOld ? old.map((memo) => (
            <div className="item" key={memo.id}>
              <span>
                <b>{memo.text}</b>
                <small>{memo.status === 'dropped' ? '不用了' : memo.route === 'project' ? '放进项目' : '今天做'}</small>
              </span>
            </div>
          )) : null}
        </div>
      ) : null}
    </>
  )
}

function OpenMemo({ memo, today }: { memo: Memo; today: string }) {
  const { run } = useStore()
  const [text, setText] = useState(memo.text)
  const [editing, setEditing] = useState(false)
  return (
    <div className="open">
      {editing ? (
        <input className="line" aria-label="修改原文" value={text} onChange={(event) => setText(event.target.value)} />
      ) : <b>{memo.text}</b>}
      <p className="meta">{formatWhen(memo.createdAt, today)}</p>
      <div className="actions">
        {editing ? (
          <button type="button" className="texty" onClick={() => { void run(() => editMemo(memo.id, text)); setEditing(false) }}>保存修改</button>
        ) : (
          <button type="button" className="texty" onClick={() => setEditing(true)}>改一句</button>
        )}
        {memo.status === 'inbox' ? (
          <button type="button" className="texty" onClick={() => void run(() => deleteMemo(memo.id))}>删掉</button>
        ) : null}
      </div>
      <MemoActions memo={memo} />
    </div>
  )
}
