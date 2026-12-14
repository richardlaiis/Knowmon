// Git sync UI: the status hook, the sidebar badge and the commit dialog (Ctrl+Shift+C).
// All git work happens in main; this only shows the status and calls window.api.git.
import { useEffect, useState } from 'react'
import { PROVIDER_LABELS } from '../../../shared/llm'
import type { GitStatus, LlmStatus } from '../../../shared/types'
import { CHANGE_LETTER, gitActions, gitBadge } from '../lib/git'
import { errorMessage } from '../lib/tree'
import type { GitStatusHandle } from './useGitStatus'

export function GitBadgeButton({
  status,
  onClick
}: {
  status: GitStatus | null
  onClick: () => void
}): React.JSX.Element | null {
  const badge = gitBadge(status)
  if (!badge) return null
  return (
    <button className="git-badge" onClick={onClick} title={`${badge.title} (Ctrl+Shift+C)`}>
      <span className={`status-dot ${badge.tone}`} aria-hidden="true" />
      {badge.label}
    </button>
  )
}

export interface GitDialogProps {
  git: GitStatusHandle
  llm: LlmStatus | null
  /** Writes unsaved editor content first, so the commit has it */
  flush: () => Promise<void>
  onClose: () => void
}

type Busy = 'setup' | 'commit' | 'push' | 'suggest' | null

export function GitDialog({ git, llm, flush, onClose }: GitDialogProps): React.JSX.Element {
  const s = git.status
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [remoteDraft, setRemoteDraft] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const { refresh } = git

  // Fresh status every time the dialog opens
  useEffect(() => refresh(), [refresh])

  const run = async (
    kind: Exclude<Busy, null>,
    work: () => Promise<string | null>
  ): Promise<void> => {
    setBusy(kind)
    setError(null)
    setDone(null)
    try {
      setDone(await work())
    } catch (e) {
      setError(errorMessage(e))
      refresh()
    } finally {
      setBusy(null)
    }
  }

  const setup = (change: { remote?: string; name?: string; email?: string }): Promise<void> =>
    run('setup', async () => {
      git.set(await window.api.git.setup(change))
      setRemoteDraft(null)
      return null
    })

  const commit = (andPush: boolean): Promise<void> =>
    run(andPush ? 'push' : 'commit', async () => {
      await flush()
      const after = await window.api.git.commit(message)
      git.set(after)
      setMessage('')
      if (!andPush) return 'Committed.'
      git.set(await window.api.git.push())
      return 'Committed and pushed.'
    })

  const push = (): Promise<void> =>
    run('push', async () => {
      git.set(await window.api.git.push())
      return 'Pushed.'
    })

  const suggest = (): Promise<void> =>
    run('suggest', async () => {
      await flush()
      setMessage(await window.api.git.suggestMessage())
      return null
    })

  const actions = gitActions(s, message, busy !== null)
  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      if (e.shiftKey ? actions.commitAndPush : actions.commit) void commit(e.shiftKey)
    }
  }

  const cloud =
    llm && llm.settings.provider !== 'ollama' ? PROVIDER_LABELS[llm.settings.provider] : null
  const aiReady = !!llm?.online

  const body = (): React.JSX.Element => {
    if (!s) return <p className="hint">Checking git…</p>
    if (!s.available)
      return (
        <p className="hint">
          git is not installed (or not on PATH). Install git, then reopen this dialog.
        </p>
      )
    if (s.parentRepo)
      return (
        <p className="hint">
          This vault is inside another git repository ({s.parentRepo}). Git sync only works when the
          vault folder is the repository itself.
        </p>
      )
    if (!s.repo) return setupForm()
    return repoView(s)
  }

  const remoteField = (initial: string): React.JSX.Element => (
    <label className="field wide">
      <span className="field-label">Remote</span>
      <span className="field-input">
        <input
          autoFocus
          value={remoteDraft ?? initial}
          placeholder="git@github.com:you/notes.git"
          spellCheck={false}
          onChange={(e) => setRemoteDraft(e.target.value)}
        />
      </span>
      <span className="field-help">
        An empty repository works best. Pushing uses your own git login (an SSH key or a credential
        helper); Knowmon never asks for or stores a password.
      </span>
    </label>
  )

  const setupForm = (): React.JSX.Element => (
    <form
      className="git-section"
      onSubmit={(e) => {
        e.preventDefault()
        void setup({ remote: (remoteDraft ?? '').trim() })
      }}
    >
      <p className="hint">
        Turns this vault into a git repository so you can commit and push your notes. The search
        index (.knowmon/index.db) is left out; editing history is included.
      </p>
      {remoteField('')}
      <div className="dialog-buttons">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="primary" disabled={busy !== null}>
          Enable git sync
        </button>
      </div>
    </form>
  )

  const repoView = (st: GitStatus): React.JSX.Element => (
    <>
      <div className="git-remote">
        {remoteDraft === null ? (
          <>
            <span className="git-remote-text" title={st.remote ?? ''}>
              {st.branch ?? 'detached'} → {st.remote ?? 'no remote'}
            </span>
            <button type="button" onClick={() => setRemoteDraft(st.remote ?? '')}>
              {st.remote ? 'Change…' : 'Add remote…'}
            </button>
          </>
        ) : (
          <form
            className="git-section"
            onSubmit={(e) => {
              e.preventDefault()
              void setup({ remote: remoteDraft.trim() })
            }}
          >
            {remoteField(st.remote ?? '')}
            <div className="dialog-buttons">
              <button type="button" onClick={() => setRemoteDraft(null)}>
                Cancel
              </button>
              <button type="submit" className="primary" disabled={busy !== null}>
                Save remote
              </button>
            </div>
          </form>
        )}
      </div>
      {!st.identity && (
        <form
          className="git-identity"
          onSubmit={(e) => {
            e.preventDefault()
            void setup({ name, email })
          }}
        >
          <span className="field-help">
            git needs a name and email for commits (saved in this vault only).
          </span>
          <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" disabled={busy !== null || !name.trim() || !email.trim()}>
            Save
          </button>
        </form>
      )}
      {st.changes.length > 0 ? (
        <ul className="git-changes">
          {st.changes.map((c) => (
            <li key={c.path} title={c.kind}>
              <span className={`git-kind ${c.kind}`}>{CHANGE_LETTER[c.kind]}</span>
              {c.path}
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">
          {st.dirty ? 'Only editing history changed.' : 'No changes to commit.'}
        </p>
      )}
      <textarea
        className="git-message"
        autoFocus={remoteDraft === null}
        rows={3}
        placeholder="Commit message (Ctrl+Enter to commit, Ctrl+Shift+Enter to commit and push)"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />
      <div className="git-ai">
        <button
          type="button"
          onClick={() => void suggest()}
          disabled={busy !== null || !st.dirty || !aiReady}
          title={
            aiReady ? 'Write a message from the changes' : (llm?.error ?? 'AI is not available')
          }
        >
          {busy === 'suggest' ? 'Generating…' : 'Generate with AI'}
        </button>
        {cloud && <span className="field-help">The changes are sent to {cloud}.</span>}
      </div>
      <div className="dialog-buttons">
        <button type="button" onClick={onClose}>
          Close
        </button>
        {actions.push && !st.dirty && (
          <button type="button" onClick={() => void push()}>
            {busy === 'push' ? 'Pushing…' : 'Push'}
          </button>
        )}
        <button type="button" onClick={() => void commit(false)} disabled={!actions.commit}>
          {busy === 'commit' ? 'Committing…' : 'Commit'}
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => void commit(true)}
          disabled={!actions.commitAndPush}
          title={st.remote ? undefined : 'Add a remote to push'}
        >
          {busy === 'push' && st.dirty ? 'Pushing…' : 'Commit & Push'}
        </button>
      </div>
    </>
  )

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="dialog git-dialog"
        role="dialog"
        aria-label="Git sync"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <h2>Git sync</h2>
        {body()}
        {error && <p className="error git-feedback">{error}</p>}
        {done && <p className="hint git-feedback">{done}</p>}
      </div>
    </div>
  )
}
