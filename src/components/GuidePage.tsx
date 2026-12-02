import { useEffect, useState } from 'react'
import { exportData, importData, saveDayHours } from '../repo'
import { useStore } from '../store'
import { download, toReadable } from '../text'

export function GuidePage() {
  const { snap, run } = useStore()
  const [start, setStart] = useState(String(snap.settings.dayStart))
  const [end, setEnd] = useState(String(snap.settings.dayEnd))

  useEffect(() => {
    setStart(String(snap.settings.dayStart))
    setEnd(String(snap.settings.dayEnd))
  }, [snap.settings.dayStart, snap.settings.dayEnd])

  return (
    <>
      <h1>使用指南</h1>
      <p className="lead">一个循环。每天用今天这一页。一件事要跨很多天，再开项目。写满时间尺不是目标。</p>
      <h2>第一天</h2>
      <div className="step"><em>1</em><div>在顶上写下冒出来的一句，点收下。先不要安排时间。句子会进<a href="#memo">备忘录</a>。</div></div>
      <div className="step"><em>2</em><div>决定今天做的，点「今天做」。它先出现在<a href="#today">今天</a>的待放入，再放进某个小时。</div></div>
      <div className="step"><em>3</em><div>做完之后，在结果里写一句。只写发生了什么。</div></div>
      <div className="step"><em>4</em><div>晚上写下发现，和下一回要试的动作。下一回放进明天、某一天、某个项目，或以后做。</div></div>
      <h2>两张纸怎么选</h2>
      <div className="step"><em>日</em><div><b>今天</b>　一天一张。备忘录进计划，结果写事实，原因写发现，办法写成下一回。空小时不用填。</div></div>
      <div className="step"><em>项</em><div><b>项目</b>　标题、目标、正好 3 个重点。下面按日期写，不按小时。今天只从项目里拿一两件过来。</div></div>
      <p className="point hint">目标达成那一页（已拿到的放左边，还没做的留右边）这次先不做。跨很多天的结果，先写在项目的目标上。</p>
      <h2>写的时候</h2>
      <p className="hint">两分钟能做完的事，做掉就行，不必占一个小时。</p>
      <p className="hint">下一回要写成一个动作，例如「明天上午先写成一张清单」，不要写「加强沟通」。</p>
      <h2>时间尺</h2>
      <form
        className="actions"
        onSubmit={(event) => {
          event.preventDefault()
          void run(() => saveDayHours(Number(start), Number(end)))
        }}
      >
        <label className="quiet">从
          <input className="line" style={{ width: 64 }} inputMode="numeric" aria-label="开始小时" value={start} onChange={(event) => setStart(event.target.value)} />
        </label>
        <label className="quiet">到
          <input className="line" style={{ width: 64 }} inputMode="numeric" aria-label="结束小时" value={end} onChange={(event) => setEnd(event.target.value)} />
        </label>
        <button className="btn" type="submit">保存</button>
      </form>
      <h2>备份</h2>
      <p className="hint">记录在这台电脑的浏览器里。换电脑之前，把备份带走。</p>
      <div className="actions">
        <button
          type="button"
          className="texty"
          onClick={() => {
            void run(async () => {
              const data = await exportData()
              download(`环记-${data.exportedAt.slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json')
            })
          }}
        >
          导出备份
        </button>
        <button
          type="button"
          className="texty"
          onClick={() => {
            void run(async () => {
              download(`环记-${new Date().toISOString().slice(0, 10)}.txt`, toReadable(snap), 'text/plain')
            })
          }}
        >
          导出可读文本
        </button>
        <label className="texty">
          导入备份
          <input
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              void file.text().then((raw) => {
                if (!window.confirm('导入会换掉这台电脑上现在的环记。继续吗？')) return
                void run(() => importData(raw))
              })
            }}
          />
        </label>
      </div>
      <div className="actions"><a className="btn" href="#today">从今天开始</a></div>
    </>
  )
}
