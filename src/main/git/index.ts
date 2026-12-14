// Git sync: commits and pushes the vault with the system git CLI (no library, no stored credentials).
// Only Vault calls these (inside its queue, except push); see the "Git sync" section of docs/architecture.md.
import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import type { GitChangeKind, GitSetup, GitStatus } from '../../shared/types'

/** Local commands (status, add, commit) */
const LOCAL_TIMEOUT_MS = 15_000
/** Network commands (push) */
const PUSH_TIMEOUT_MS = 60_000
const MAX_BUFFER = 64 * 1024 * 1024
/** Lines Knowmon keeps in the vault's .gitignore (the index is rebuildable, the rest is OS clutter) */
export const IGNORE_LINES = ['.knowmon/index.db*', '.DS_Store', 'Thumbs.db']
const META_PREFIX = '.knowmon/'
/** Pathspec that leaves out Knowmon's own files (events and settings), for the AI's diff */
const NOTES_ONLY = ['--', '.', ':(exclude).knowmon']

export class GitError extends Error {
  constructor(
    message: string,
    readonly stderr = ''
  ) {
    super(message)
    this.name = 'GitError'
  }
}

interface RunOptions {
  timeout?: number
  /** Extra environment variables for this call */
  env?: Record<string, string>
}

/**
 * The environment for every git call: never wait for a prompt (there is no terminal to answer it),
 * English messages so friendlyGitError can match them, and on macOS the usual Homebrew paths,
 * because apps started from Finder get a minimal PATH.
 */
export function gitEnv(base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...base,
    GIT_TERMINAL_PROMPT: '0',
    GIT_OPTIONAL_LOCKS: '0',
    LC_ALL: 'C',
    LANGUAGE: 'C'
  }
  if (process.platform === 'darwin') {
    const extra = ['/opt/homebrew/bin', '/usr/local/bin']
    const parts = (env.PATH ?? '').split(path.delimiter).filter(Boolean)
    env.PATH = [...parts, ...extra.filter((p) => !parts.includes(p))].join(path.delimiter)
  }
  return env
}

/** Runs git in `cwd`; rejects with a GitError carrying git's stderr */
export function runGit(cwd: string, args: string[], opts: RunOptions = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      ['-c', 'core.quotepath=false', ...args],
      {
        cwd,
        env: { ...gitEnv(), ...opts.env },
        timeout: opts.timeout ?? LOCAL_TIMEOUT_MS,
        maxBuffer: MAX_BUFFER,
        encoding: 'utf8',
        windowsHide: true
      },
      (err, stdout, stderr) => {
        if (!err) return resolve(stdout)
        const e = err as NodeJS.ErrnoException & { killed?: boolean }
        if (e.code === 'ENOENT') return reject(new GitError(GIT_MISSING))
        if (e.killed) return reject(new GitError('git took too long and was stopped.', stderr))
        reject(new GitError(friendlyGitError(stderr || e.message), stderr))
      }
    )
  })
}

const GIT_MISSING = 'git is not installed (or not on PATH). Install git to use git sync.'

/** Short English messages for common git failures; anything else shows the first lines of git's output */
export function friendlyGitError(stderr: string): string {
  const s = stderr.trim()
  if (/non-fast-forward|\(fetch first\)|! \[rejected\]/i.test(s))
    return "The remote has commits this vault doesn't have, and Knowmon can't merge them. Push to an empty repository, or resolve it in a terminal."
  if (/Host key verification failed/i.test(s))
    return 'The remote host is not trusted yet. Connect once from a terminal (for example `ssh -T git@github.com`) and accept its key.'
  if (
    /Permission denied \(publickey|Authentication failed|could not read Username|could not read Password|terminal prompts disabled|Permission to .* denied|returned error: 403/i.test(
      s
    )
  )
    return 'The remote refused the login. Set up an SSH key or a git credential helper so git can push without asking for a password.'
  if (
    /Could not resolve host|unable to access|Connection (refused|timed out)|Network is unreachable/i.test(
      s
    )
  )
    return 'Could not reach the remote. Check the address and your connection.'
  if (/does not appear to be a git repository|Repository not found|returned error: 404/i.test(s))
    return 'The remote repository was not found. Check the remote address.'
  if (/Please tell me who you are|empty ident|unable to auto-detect email/i.test(s))
    return 'git needs your name and email for commits. Enter them in Git sync settings.'
  if (/nothing to commit/i.test(s)) return 'Nothing to commit.'
  if (/src refspec .* does not match any/i.test(s)) return 'Commit something before pushing.'
  const lines = s.split('\n').filter((l) => l.trim() && !/^hint:/i.test(l))
  return lines.slice(0, 3).join('\n') || 'git failed.'
}

export interface ParsedChange {
  path: string
  kind: GitChangeKind
}

/** Parses `git status --porcelain=v1 -z` (rename entries carry the old path as the next field) */
export function parsePorcelain(z: string): ParsedChange[] {
  const fields = z.split('\0')
  const out: ParsedChange[] = []
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i]
    if (f.length < 4) continue
    const xy = f.slice(0, 2)
    const file = f.slice(3)
    if (xy.includes('R') || xy.includes('C')) i++ // skip the original path
    out.push({ path: file, kind: changeKind(xy) })
  }
  return out
}

function changeKind(xy: string): GitChangeKind {
  if (xy === '??' || xy.includes('A')) return 'added'
  if (xy.includes('D')) return 'deleted'
  if (xy.includes('R') || xy.includes('C')) return 'renamed'
  return 'modified'
}

export const isMetaPath = (p: string): boolean => p === '.knowmon' || p.startsWith(META_PREFIX)

/** The .gitignore text with Knowmon's lines appended when missing; null when nothing needs to change */
export function ensureIgnore(existing: string): string | null {
  const have = new Set(existing.split(/\r?\n/).map((l) => l.trim()))
  const missing = IGNORE_LINES.filter((l) => !have.has(l))
  if (missing.length === 0) return null
  const base = existing === '' || existing.endsWith('\n') ? existing : `${existing}\n`
  const header = existing.includes('# Knowmon')
    ? []
    : ['# Knowmon (the index is rebuilt from the notes)']
  return `${base}${[...header, ...missing].join('\n')}\n`
}

/** A remote address git can use: https, ssh, git@host:path or file URLs; nothing that looks like an option */
export function isValidRemote(url: string): boolean {
  const u = url.trim()
  if (!u || u.startsWith('-') || /\s/.test(u)) return false
  return /^(https?|ssh|git|file):\/\/\S+$/i.test(u) || /^[\w.-]+@[\w.-]+:\S+$/.test(u)
}

async function tryGit(cwd: string, args: string[]): Promise<string | null> {
  try {
    return (await runGit(cwd, args)).trim()
  } catch {
    return null
  }
}

async function samePath(a: string, b: string): Promise<boolean> {
  const real = async (p: string): Promise<string> => {
    const r = path.resolve(await fs.realpath(p).catch(() => p))
    return process.platform === 'win32' || process.platform === 'darwin' ? r.toLowerCase() : r
  }
  return (await real(a)) === (await real(b))
}

interface RepoState {
  available: boolean
  repo: boolean
  parentRepo: string | null
}

async function repoState(root: string): Promise<RepoState> {
  try {
    await runGit(root, ['--version'])
  } catch {
    return { available: false, repo: false, parentRepo: null }
  }
  const top = await tryGit(root, ['rev-parse', '--show-toplevel'])
  if (!top) return { available: true, repo: false, parentRepo: null }
  if (await samePath(top, root)) return { available: true, repo: true, parentRepo: null }
  return { available: true, repo: false, parentRepo: path.resolve(top) }
}

/** Throws unless the vault root is itself a git repository */
async function requireRepo(root: string): Promise<void> {
  const s = await repoState(root)
  if (!s.available) throw new GitError(GIT_MISSING)
  if (s.parentRepo) throw new GitError(insideMessage(s.parentRepo))
  if (!s.repo) throw new GitError('Git sync is not set up for this vault yet.')
}

const insideMessage = (top: string): string =>
  `This vault is inside another git repository (${top}). Git sync only works when the vault folder is the repository itself.`

export async function status(root: string): Promise<GitStatus> {
  const s = await repoState(root)
  const base: GitStatus = {
    ...s,
    branch: null,
    remote: null,
    identity: null,
    changes: [],
    dirty: false,
    ahead: null
  }
  if (!s.repo) return base
  const [porcelain, branch, remote, name, email, ahead] = await Promise.all([
    runGit(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all']),
    tryGit(root, ['symbolic-ref', '--short', '-q', 'HEAD']),
    tryGit(root, ['remote', 'get-url', 'origin']),
    tryGit(root, ['config', 'user.name']),
    tryGit(root, ['config', 'user.email']),
    tryGit(root, ['rev-list', '--count', '@{u}..HEAD'])
  ])
  const all = parsePorcelain(porcelain)
  const count = ahead === null ? NaN : Number(ahead)
  return {
    ...base,
    branch: branch || null,
    remote: remote || null,
    identity: name && email ? { name, email } : null,
    changes: all.filter((c) => !isMetaPath(c.path)),
    dirty: all.length > 0,
    ahead: Number.isFinite(count) ? count : null
  }
}

async function writeIgnore(root: string): Promise<void> {
  const file = path.join(root, '.gitignore')
  const existing = await fs.readFile(file, 'utf8').catch(() => '')
  const next = ensureIgnore(existing)
  if (next !== null) await fs.writeFile(file, next, 'utf8')
}

const cleanField = (v: unknown): string | undefined =>
  typeof v === 'string' ? v.replace(/[\r\n]+/g, ' ').trim() : undefined

/** Turns git on for the vault (init + .gitignore) and applies the remote and identity given */
export async function setup(root: string, s: GitSetup): Promise<GitStatus> {
  const remote = cleanField(s.remote)
  const name = cleanField(s.name)
  const email = cleanField(s.email)
  if (remote && !isValidRemote(remote))
    throw new GitError(
      'That doesn\'t look like a git remote address (for example "git@github.com:you/notes.git" or "https://…").'
    )
  const state = await repoState(root)
  if (!state.available) throw new GitError(GIT_MISSING)
  if (state.parentRepo) throw new GitError(insideMessage(state.parentRepo))
  if (!state.repo) {
    const defaultBranch = await tryGit(root, ['config', '--get', 'init.defaultBranch'])
    await runGit(root, defaultBranch ? ['init'] : ['init', '-b', 'main'])
  }
  await writeIgnore(root)
  if (remote !== undefined) {
    const current = await tryGit(root, ['remote', 'get-url', 'origin'])
    if (remote === '') {
      if (current !== null) await runGit(root, ['remote', 'remove', 'origin'])
    } else if (current === null) {
      await runGit(root, ['remote', 'add', 'origin', remote])
    } else if (current !== remote) {
      await runGit(root, ['remote', 'set-url', 'origin', remote])
    }
  }
  if (name) await runGit(root, ['config', 'user.name', name])
  if (email) await runGit(root, ['config', 'user.email', email])
  return status(root)
}

/** Stages everything and commits; throws when the message is empty or nothing changed */
export async function commit(root: string, message: string): Promise<void> {
  const msg = message.trim()
  if (!msg) throw new GitError('Enter a commit message.')
  await requireRepo(root)
  await writeIgnore(root)
  await runGit(root, ['add', '-A'])
  // `diff --cached --quiet` exits with 1 when something is staged
  const staged = await runGit(root, ['diff', '--cached', '--quiet']).then(
    () => false,
    () => true
  )
  if (!staged) throw new GitError('Nothing to commit.')
  await runGit(root, ['commit', '-q', '-m', msg])
}

/** `git push -u origin HEAD`; ssh never asks for anything (BatchMode) unless the user configured their own ssh command */
export async function push(root: string): Promise<void> {
  await requireRepo(root)
  if ((await tryGit(root, ['remote', 'get-url', 'origin'])) === null)
    throw new GitError('Add a remote first.')
  const ownSsh =
    !!process.env.GIT_SSH_COMMAND ||
    !!process.env.GIT_SSH ||
    !!(await tryGit(root, ['config', '--get', 'core.sshCommand']))
  await runGit(root, ['push', '-u', 'origin', 'HEAD'], {
    timeout: PUSH_TIMEOUT_MS,
    env: ownSsh ? {} : { GIT_SSH_COMMAND: 'ssh -o BatchMode=yes' }
  })
}

export interface StagedDiff {
  /** `git diff --stat` of the notes (Knowmon's own files left out) */
  stat: string
  /** The diff text, cut to the limit */
  diff: string
  /** The diff was longer than the limit */
  cut: boolean
}

/** Stages everything and returns the staged diff of the notes, for an AI commit message */
export async function stagedDiff(root: string, limit: number): Promise<StagedDiff> {
  await requireRepo(root)
  await writeIgnore(root)
  await runGit(root, ['add', '-A'])
  const [stat, diff] = await Promise.all([
    runGit(root, ['diff', '--cached', '--stat=100', ...NOTES_ONLY]),
    runGit(root, ['diff', '--cached', '--no-color', '--no-ext-diff', ...NOTES_ONLY])
  ])
  const cut = diff.length > limit
  return { stat: stat.trim(), diff: cut ? diff.slice(0, limit) : diff, cut }
}
