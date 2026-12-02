import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { loadAll } from './repo'
import { DEFAULT_SETTINGS, type Snapshot } from './types'

interface StoreValue {
  ready: boolean
  snap: Snapshot
  error: string | null
  refresh: () => Promise<void>
  run: (fn: () => Promise<unknown>) => Promise<void>
}

const EMPTY: Snapshot = {
  memos: [],
  days: [],
  lines: [],
  projects: [],
  settings: DEFAULT_SETTINGS,
}

const StoreContext = createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [snap, setSnap] = useState<Snapshot>(EMPTY)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setSnap(await loadAll())
    setReady(true)
  }, [])

  useEffect(() => {
    void refresh().catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : '没有打开本地记录')
    })
  }, [refresh])

  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      try {
        setError(null)
        await fn()
        await refresh()
      } catch (reason: unknown) {
        setError(reason instanceof Error ? reason.message : '没有保存成功')
      }
    },
    [refresh],
  )

  const value = useMemo(() => ({ ready, snap, error, refresh, run }), [ready, snap, error, refresh, run])
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext)
  if (!value) throw new Error('store')
  return value
}
