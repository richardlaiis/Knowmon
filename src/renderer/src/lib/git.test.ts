import { describe, expect, it } from 'vitest'
import type { GitStatus } from '../../../shared/types'
import { gitActions, gitBadge } from './git'

const base: GitStatus = {
  available: true,
  repo: true,
  parentRepo: null,
  branch: 'main',
  remote: 'git@example.com:me/notes.git',
  identity: { name: 'Me', email: 'me@example.com' },
  changes: [],
  dirty: false,
  ahead: 0
}
const changes = (n: number): GitStatus['changes'] =>
  Array.from({ length: n }, (_, i) => ({ path: `${i}.md`, kind: 'modified' as const }))

describe('gitBadge', () => {
  it('shows nothing when the vault does not use git, or the status is unknown', () => {
    expect(gitBadge(null)).toBeNull()
    expect(gitBadge({ ...base, repo: false })).toBeNull()
  })

  it('shows changes and unpushed commits', () => {
    expect(gitBadge({ ...base, changes: changes(1), dirty: true })).toMatchObject({
      label: '1 change',
      tone: 'warn',
      title: 'Git sync: 1 uncommitted change'
    })
    expect(gitBadge({ ...base, changes: changes(3), dirty: true, ahead: 2 })).toMatchObject({
      label: '3 changes · ↑2',
      title: 'Git sync: 3 uncommitted changes, 2 commits not pushed'
    })
  })

  it('treats changes to Knowmon files only as clean', () => {
    expect(gitBadge({ ...base, dirty: true })).toMatchObject({ label: 'Synced', tone: 'ok' })
  })

  it('says when there is no remote or nothing was pushed yet', () => {
    expect(gitBadge({ ...base, remote: null, ahead: null })).toMatchObject({ label: 'No remote' })
    expect(gitBadge({ ...base, ahead: null })).toMatchObject({ label: 'Not pushed', tone: 'warn' })
  })
})

describe('gitActions', () => {
  it('needs changes and a message to commit, and a remote to push', () => {
    const dirty = { ...base, dirty: true }
    expect(gitActions(dirty, '', false)).toEqual({
      commit: false,
      commitAndPush: false,
      push: false
    })
    expect(gitActions(dirty, 'Add notes', false)).toEqual({
      commit: true,
      commitAndPush: true,
      push: false
    })
    expect(gitActions({ ...dirty, remote: null }, 'Add notes', false)).toEqual({
      commit: true,
      commitAndPush: false,
      push: false
    })
  })

  it('offers push when commits are waiting or nothing was pushed yet', () => {
    expect(gitActions({ ...base, ahead: 2 }, '', false).push).toBe(true)
    expect(gitActions({ ...base, ahead: null }, '', false).push).toBe(true)
  })

  it('disables everything while busy or outside a repository', () => {
    const none = { commit: false, commitAndPush: false, push: false }
    expect(gitActions({ ...base, dirty: true, ahead: 1 }, 'x', true)).toEqual(none)
    expect(gitActions({ ...base, repo: false }, 'x', false)).toEqual(none)
    expect(gitActions(null, 'x', false)).toEqual(none)
  })
})
