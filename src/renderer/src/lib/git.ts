// Git sync display logic (pure): the sidebar badge and which dialog buttons are enabled
import type { GitChangeKind, GitStatus } from '../../../shared/types'

export type GitTone = 'ok' | 'warn' | 'off'

export interface GitBadge {
  label: string
  tone: GitTone
  title: string
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`

/** The badge in the sidebar footer; null when the vault doesn't use git sync (nothing is shown) */
export function gitBadge(s: GitStatus | null): GitBadge | null {
  if (!s || !s.repo) return null
  const n = s.changes.length
  const parts: string[] = []
  if (n > 0) parts.push(plural(n, 'change'))
  if (s.remote && s.ahead !== null && s.ahead > 0) parts.push(`↑${s.ahead}`)
  if (parts.length > 0) {
    const details = [
      n > 0 ? plural(n, 'uncommitted change') : '',
      s.ahead !== null && s.ahead > 0 ? `${plural(s.ahead, 'commit')} not pushed` : ''
    ]
    return {
      label: parts.join(' · '),
      tone: 'warn',
      title: `Git sync: ${details.filter(Boolean).join(', ')}`
    }
  }
  if (!s.remote) return { label: 'No remote', tone: 'off', title: 'Git sync: add a remote to push' }
  if (s.ahead === null)
    return { label: 'Not pushed', tone: 'warn', title: 'Git sync: never pushed' }
  return { label: 'Synced', tone: 'ok', title: `Git sync: up to date with ${s.remote}` }
}

export interface GitActions {
  commit: boolean
  commitAndPush: boolean
  push: boolean
}

/** Which buttons can be used now (busy = a git or AI action is running) */
export function gitActions(s: GitStatus | null, message: string, busy: boolean): GitActions {
  if (!s || !s.repo || busy) return { commit: false, commitAndPush: false, push: false }
  const commit = s.dirty && message.trim() !== ''
  const remote = s.remote !== null
  return {
    commit,
    commitAndPush: commit && remote,
    push: remote && (s.ahead === null || s.ahead > 0)
  }
}

export const CHANGE_LETTER: Record<GitChangeKind, string> = {
  added: 'A',
  modified: 'M',
  deleted: 'D',
  renamed: 'R'
}
