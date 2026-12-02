import { useEffect, useState } from 'react'
import { addMemo, markGuideSeen } from '../repo'
import { useStore } from '../store'
import { GuidePage } from './GuidePage'
import { MemoPage } from './MemoPage'
import { ProjectList } from './ProjectList'
import { ProjectNote } from './ProjectNote'
import { ReviewPage } from './ReviewPage'
import { Today } from './Today'

function useHash(): string {
  const [hash, setHash] = useState(() => location.hash.replace(/^#/, ''))
  useEffect(() => {
    const onChange = () => setHash(location.hash.replace(/^#/, ''))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [hash])
  return hash
}

function tabOf(hash: string): string {
  if (hash.startsWith('project')) return 'projects'
  if (hash.startsWith('memo')) return 'memo'
  if (hash.startsWith('review')) return 'review'
  if (hash.startsWith('guide')) return 'guide'
  return 'today'
}

export function Shell() {
  const hash = useHash()
  const { ready, snap, error, run } = useStore()
  const tab = tabOf(hash)
  const projectId = hash.startsWith('project/') ? decodeURIComponent(hash.slice('project/'.length)) : ''

  useEffect(() => {
    if (!ready || snap.settings.seenGuide || location.hash) return
    location.hash = 'guide'
  }, [ready, snap.settings.seenGuide])

  useEffect(() => {
    if (!ready || snap.settings.seenGuide) return
    if (hash.startsWith('guide') || hash === '') return
    void run(() => markGuideSeen())
  }, [ready, hash, run, snap.settings.seenGuide])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (event.key !== '/') return
      event.preventDefault()
      document.getElementById('capture')?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const wide = tab === 'today' || hash.startsWith('project/')
  const holdForGuide = ready && !snap.settings.seenGuide && hash === ''

  return (
    <>
      <header className="top">
        <a className="logo" href="#today">环记</a>
        <nav className="nav">
          <a href="#today" className={tab === 'today' ? 'on' : ''}>今天</a>
          <a href="#memo" className={tab === 'memo' ? 'on' : ''}>备忘录</a>
          <a href="#projects" className={tab === 'projects' ? 'on' : ''}>项目</a>
          <a href="#review" className={tab === 'review' ? 'on' : ''}>复盘</a>
        </nav>
        <form
          className="capture"
          onSubmit={(event) => {
            event.preventDefault()
            const form = event.currentTarget
            const input = form.elements.namedItem('text') as HTMLInputElement
            const text = input.value
            if (!text.trim()) return
            void run(() => addMemo(text))
            input.value = ''
          }}
        >
          <input id="capture" name="text" className="line" placeholder="记一句" aria-label="记一句" autoComplete="off" />
          <button className="btn" type="submit">收下</button>
        </form>
        <a className={tab === 'guide' ? 'texty how on' : 'texty how'} href="#guide">怎么用</a>
      </header>
      {error ? <p className="banner" role="status">{error}</p> : null}
      <main className={wide ? 'main wide' : 'main'}>
        {!ready || holdForGuide ? <p className="quiet">正在打开今天…</p> : null}
        {ready && !holdForGuide && tab === 'today' ? <Today /> : null}
        {ready && !holdForGuide && tab === 'memo' ? <MemoPage /> : null}
        {ready && !holdForGuide && hash === 'projects' ? <ProjectList /> : null}
        {ready && !holdForGuide && projectId ? <ProjectNote id={projectId} /> : null}
        {ready && !holdForGuide && tab === 'review' ? <ReviewPage /> : null}
        {ready && !holdForGuide && tab === 'guide' ? <GuidePage /> : null}
      </main>
    </>
  )
}
