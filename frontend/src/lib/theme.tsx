import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, tokens } from '../api/client'

export type ThemePref = 'system' | 'light' | 'dark'
const KEY = 'ns-theme'

interface ThemeCtx {
  pref: ThemePref
  resolved: 'light' | 'dark'
  setPref: (t: ThemePref, persistServer?: boolean) => void
  toggle: () => void
}

const Ctx = createContext<ThemeCtx | null>(null)

function initial(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark' || v === 'system') return v
  } catch { /* nada */ }
  return 'light'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(initial)
  const [sys, setSys] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const h = (e: MediaQueryListEvent) => setSys(e.matches)
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [])

  const resolved: 'light' | 'dark' = pref === 'system' ? (sys ? 'dark' : 'light') : pref

  useEffect(() => {
    document.documentElement.dataset.theme = resolved
    document.documentElement.style.colorScheme = resolved
  }, [resolved])

  const setPref = useCallback((t: ThemePref, persistServer = false) => {
    setPrefState(t)
    try { localStorage.setItem(KEY, t) } catch { /* nada */ }
    if (persistServer && tokens.access) {
      void api.put('/auth/me/profile', { theme: t }).catch(() => {})
    }
  }, [])

  const toggle = useCallback(() => {
    setPref(resolved === 'dark' ? 'light' : 'dark', true)
  }, [resolved, setPref])

  const value = useMemo(() => ({ pref, setPref, resolved, toggle }), [pref, setPref, resolved, toggle])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useTheme() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useTheme fuera de ThemeProvider')
  return c
}
