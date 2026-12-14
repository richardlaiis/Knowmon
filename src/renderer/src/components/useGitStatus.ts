// The vault's git status for the sidebar badge and the git dialog
import { useCallback, useEffect, useRef, useState } from 'react'
import type { GitStatus } from '../../../shared/types'

/** Debounce for refreshing after edits and file changes */
const REFRESH_MS = 1000

export interface GitStatusHandle {
  status: GitStatus | null
  /** Replaces the status (with one returned by a git action) */
  set: (s: GitStatus) => void
  /** Reads the status again now */
  refresh: () => void
  /** Reads the status again after a short pause (for saves and file changes) */
  schedule: () => void
}

/** The vault's git status: read when the vault opens, on window focus, and after file changes */
export function useGitStatus(vault: string | null): GitStatusHandle {
  // The status is tagged with its vault, so a reply for the previous vault is never shown
  const [entry, setEntry] = useState<{ vault: string; status: GitStatus } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const current = useRef(vault)

  const refresh = useCallback(() => {
    const v = current.current
    if (!v) return
    window.api.git
      .status()
      .then((status) => current.current === v && setEntry({ vault: v, status }))
      .catch(() => {})
  }, [])

  const set = useCallback((status: GitStatus) => {
    const v = current.current
    if (v) setEntry({ vault: v, status })
  }, [])

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(refresh, REFRESH_MS)
  }, [refresh])

  useEffect(() => {
    current.current = vault
    if (!vault) return
    refresh()
    const off = window.api.vault.onChange(schedule)
    window.addEventListener('focus', refresh)
    return () => {
      off()
      window.removeEventListener('focus', refresh)
      if (timer.current) clearTimeout(timer.current)
    }
  }, [vault, refresh, schedule])

  const status = entry && entry.vault === vault ? entry.status : null
  return { status, set, refresh, schedule }
}
