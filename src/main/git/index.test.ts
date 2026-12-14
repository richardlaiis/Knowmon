import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  commit,
  ensureIgnore,
  friendlyGitError,
  GitError,
  isValidRemote,
  parsePorcelain,
  push,
  runGit,
  setup,
  stagedDiff,
  status
} from '.'

describe('parsePorcelain', () => {
  it('reads kinds, untracked files and rename pairs', () => {
    const z = [
      ' M a.md',
      '?? new note.md',
      'D  gone.md',
      'R  to.md',
      'from.md',
      'A  added.md',
      ''
    ].join('\0')
    expect(parsePorcelain(z)).toEqual([
      { path: 'a.md', kind: 'modified' },
      { path: 'new note.md', kind: 'added' },
      { path: 'gone.md', kind: 'deleted' },
      { path: 'to.md', kind: 'renamed' },
      { path: 'added.md', kind: 'added' }
    ])
  })

  it('keeps non-ASCII paths as they are', () => {
    expect(parsePorcelain('?? 中文/筆記.md\0')).toEqual([{ path: '中文/筆記.md', kind: 'added' }])
  })

  it('returns nothing for empty output', () => {
    expect(parsePorcelain('')).toEqual([])
  })
})

describe('ensureIgnore', () => {
  it('creates the Knowmon lines for an empty file', () => {
    const text = ensureIgnore('')
    expect(text).toContain('.knowmon/index.db*\n')
    expect(text).toContain('.DS_Store')
  })

  it('appends only missing lines and keeps the user lines', () => {
    const text = ensureIgnore('drafts/\n.DS_Store')
    expect(text?.startsWith('drafts/\n.DS_Store\n')).toBe(true)
    expect(text?.match(/\.DS_Store/g)).toHaveLength(1)
    expect(text).toContain('.knowmon/index.db*')
  })

  it('returns null when nothing is missing', () => {
    expect(ensureIgnore(ensureIgnore('') ?? '')).toBeNull()
  })
})

describe('isValidRemote', () => {
  it.each([
    'git@github.com:me/notes.git',
    'https://github.com/me/notes.git',
    'ssh://git@host:22/notes.git',
    'file:///home/me/notes.git'
  ])('accepts %s', (url) => expect(isValidRemote(url)).toBe(true))

  it.each(['', '--upload-pack=evil', 'not a url', '/home/me/notes.git'])('rejects %s', (url) =>
    expect(isValidRemote(url)).toBe(false)
  )
})

describe('friendlyGitError', () => {
  it('explains a rejected push', () => {
    const stderr =
      " ! [rejected]        main -> main (fetch first)\nerror: failed to push some refs to 'x'\nhint: Updates were rejected"
    expect(friendlyGitError(stderr)).toMatch(/can't merge/)
  })

  it('explains login failures', () => {
    expect(friendlyGitError('git@github.com: Permission denied (publickey).')).toMatch(/SSH key/)
    expect(
      friendlyGitError(
        "fatal: could not read Username for 'https://github.com': terminal prompts disabled"
      )
    ).toMatch(/credential helper/)
  })

  it('explains an untrusted host', () => {
    expect(friendlyGitError('Host key verification failed.')).toMatch(/ssh -T/)
  })

  it('falls back to the first lines without hints', () => {
    expect(friendlyGitError('fatal: something odd\nhint: try this\nmore')).toBe(
      'fatal: something odd\nmore'
    )
  })
})

const hasGit = spawnSync('git', ['--version']).status === 0

describe.skipIf(!hasGit)('git operations (real git)', { timeout: 30_000 }, () => {
  let tmp: string
  let vault: string
  let remoteDir: string
  let remoteUrl: string
  const saved: Record<string, string | undefined> = {}

  const write = (rel: string, content: string): void => {
    fs.mkdirSync(path.dirname(path.join(vault, rel)), { recursive: true })
    fs.writeFileSync(path.join(vault, rel), content)
  }
  const me = { name: 'Test User', email: 'test@example.com' }

  beforeAll(() => {
    // Keep the user's own git config (signing, hooks, default branch) out of the tests
    for (const k of ['GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM']) saved[k] = process.env[k]
    const emptyConfig = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), 'knowmon-gitcfg-')),
      'config'
    )
    fs.writeFileSync(emptyConfig, '')
    process.env.GIT_CONFIG_GLOBAL = emptyConfig
    process.env.GIT_CONFIG_NOSYSTEM = '1'
  })

  afterAll(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  })

  beforeEach(async () => {
    // The native realpath also expands Windows 8.3 short names (RUNNER~1), as git does
    tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'knowmon-git-')))
    vault = path.join(tmp, 'vault')
    remoteDir = path.join(tmp, 'remote.git')
    fs.mkdirSync(vault)
    fs.mkdirSync(remoteDir)
    await runGit(remoteDir, ['init', '--bare', '-q', '-b', 'main'])
    remoteUrl = pathToFileURL(remoteDir).href
    write('a.md', '# A\n')
    write('.knowmon/events.jsonl', '{"op":"create"}\n')
    write('.knowmon/index.db', 'binary index')
  })

  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  it('reports a plain folder as not a repository', async () => {
    const s = await status(vault)
    expect(s).toMatchObject({ available: true, repo: false, parentRepo: null, dirty: false })
  })

  it('sets up, commits and pushes; index.db is ignored but events.jsonl is committed', async () => {
    let s = await setup(vault, { remote: remoteUrl, ...me })
    expect(s).toMatchObject({ repo: true, remote: remoteUrl, identity: me, ahead: null })
    expect(s.changes.map((c) => c.path).sort()).toEqual(['.gitignore', 'a.md'])
    expect(s.dirty).toBe(true)

    await commit(vault, 'First notes')
    s = await status(vault)
    expect(s).toMatchObject({ dirty: false, changes: [], ahead: null })
    const files = (await runGit(vault, ['ls-files'])).trim().split('\n').sort()
    expect(files).toEqual(['.gitignore', '.knowmon/events.jsonl', 'a.md'])

    await push(vault)
    s = await status(vault)
    expect(s.ahead).toBe(0)
    expect((await runGit(remoteDir, ['log', '--format=%s'])).trim()).toBe('First notes')

    write('b.md', 'B')
    await commit(vault, 'Second')
    expect((await status(vault)).ahead).toBe(1)
  })

  it('counts only note changes, but Knowmon files still make the vault dirty', async () => {
    await setup(vault, me)
    await commit(vault, 'Start')
    fs.appendFileSync(path.join(vault, '.knowmon/events.jsonl'), '{"op":"open"}\n')
    const s = await status(vault)
    expect(s.changes).toEqual([])
    expect(s.dirty).toBe(true)
  })

  it('rejects an empty message and an empty commit', async () => {
    await setup(vault, me)
    await expect(commit(vault, '   ')).rejects.toThrow(/Enter a commit message/)
    await commit(vault, 'Start')
    await expect(commit(vault, 'Again')).rejects.toThrow(/Nothing to commit/)
  })

  it('reports a missing identity', async () => {
    const s = await setup(vault, {})
    expect(s.identity).toBeNull()
  })

  it('changes and removes the remote', async () => {
    await setup(vault, { remote: remoteUrl })
    expect((await setup(vault, { remote: 'git@example.com:me/notes.git' })).remote).toBe(
      'git@example.com:me/notes.git'
    )
    expect((await setup(vault, { remote: '' })).remote).toBeNull()
    await expect(setup(vault, { remote: '--upload-pack=x' })).rejects.toBeInstanceOf(GitError)
  })

  it('refuses a vault inside another repository', async () => {
    await runGit(tmp, ['init', '-q'])
    const s = await status(vault)
    expect(s.repo).toBe(false)
    expect(s.parentRepo).toBe(tmp)
    await expect(setup(vault, me)).rejects.toThrow(/inside another git repository/)
    await expect(commit(vault, 'x')).rejects.toThrow(/inside another git repository/)
  })

  it('asks for a remote before pushing', async () => {
    await setup(vault, me)
    await commit(vault, 'Start')
    await expect(push(vault)).rejects.toThrow(/Add a remote first/)
  })

  it('explains a push rejected because the remote has other commits', async () => {
    await setup(vault, { remote: remoteUrl, ...me })
    await commit(vault, 'Mine')
    // Someone else pushes first
    const other = path.join(tmp, 'other')
    await runGit(tmp, ['clone', '-q', remoteUrl, other])
    fs.writeFileSync(path.join(other, 'x.md'), 'x')
    await runGit(other, ['add', '-A'])
    await runGit(other, [
      '-c',
      'user.name=O',
      '-c',
      'user.email=o@x',
      'commit',
      '-q',
      '-m',
      'Theirs'
    ])
    await runGit(other, ['push', '-q', 'origin', 'HEAD:main'])
    await expect(push(vault)).rejects.toThrow(/can't merge/)
  })

  it('gives the staged diff of the notes only', async () => {
    await setup(vault, me)
    await commit(vault, 'Start')
    write('a.md', '# A\n\nA new paragraph about gardens.\n')
    fs.appendFileSync(path.join(vault, '.knowmon/events.jsonl'), '{"op":"edit"}\n')
    const d = await stagedDiff(vault, 10_000)
    expect(d.stat).toContain('a.md')
    expect(d.diff).toContain('gardens')
    expect(d.diff).not.toContain('events.jsonl')
    expect(d.cut).toBe(false)
    const short = await stagedDiff(vault, 20)
    expect(short.diff).toHaveLength(20)
    expect(short.cut).toBe(true)
  })
})
