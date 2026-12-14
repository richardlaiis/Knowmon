# Git sync: commit and push the vault

## Context

Users want to back up a vault to a git remote without leaving Knowmon: add a remote once, then commit (with their own message or an AI-generated one) and push with a button or a shortcut. Branches, pulling and merging are out of scope. The approach is to run the system `git` CLI from the main process. No new dependency is added and the DB schema doesn't change. The Markdown files stay the only source of truth, and git only snapshots them.

Decisions (user, 2026-12-14):

- Use the system `git` CLI through `child_process.execFile`, with no library. Authentication comes from the user's own git setup (SSH keys or a credential helper). Knowmon never stores tokens.
- Commit `.knowmon/events.jsonl` and `.knowmon/settings.json`, and ignore `.knowmon/index.db*`. The change count in the UI counts only files outside `.knowmon/`, so opening a note doesn't increase it.
- AI commit messages are in English: one imperative line.
- `Ctrl+Shift+C` opens the commit dialog. Inside it, `Ctrl+Enter` commits and `Ctrl+Shift+Enter` commits and pushes.
- Commit and push only. A rejected push (non-fast-forward) shows an error. There is no pull.

Step 0 after approval: copy this plan to `docs/plans/git-sync.md`.

## Contract (`src/shared/types.ts`), approved 2026-12-14

```ts
export type GitChangeKind = 'added' | 'modified' | 'deleted' | 'renamed'

export interface GitStatus {
  /** git could be run (`git --version` works) */
  available: boolean
  /** The vault root is itself the top level of a git repository */
  repo: boolean
  /** Set when the vault sits inside another repository: its top level (sync is refused) */
  parentRepo: string | null
  branch: string | null
  /** URL of `origin`, null when none */
  remote: string | null
  /** user.name / user.email as git resolves them for this repo; null when either is missing */
  identity: { name: string; email: string } | null
  /** Uncommitted changes outside `.knowmon/` (vault-relative paths) */
  changes: { path: string; kind: GitChangeKind }[]
  /** There are uncommitted changes anywhere, `.knowmon/` included (whether Commit is enabled) */
  dirty: boolean
  /** Commits not pushed yet; null when the branch has no upstream (never pushed) */
  ahead: number | null
}

export interface GitSetup {
  /** Sets or replaces `origin`; an empty string removes it */
  remote?: string
  /** Written to the repo's local config (`git config user.name/user.email`) */
  name?: string
  email?: string
}

// KnowmonAPI
git: {
  status(): Promise<GitStatus>
  /** `git init` when needed, adds the ignore lines to .gitignore, then applies the setup */
  setup(s: GitSetup): Promise<GitStatus>
  /** Stages everything (`git add -A`) and commits; throws when there is nothing to commit */
  commit(message: string): Promise<GitStatus>
  /** `git push -u origin HEAD` */
  push(): Promise<GitStatus>
  /** A one-line English message from the staged diff, made by the current chat provider */
  suggestMessage(): Promise<string>
}
```

Wiring follows the usual path: `shared/channels.ts` (`gitStatus`, `gitSetup`, `gitCommit`, `gitPush`, `gitSuggest`) → `main/ipc.ts` → `preload/index.ts` (+ `index.d.ts`) → renderer.

## Main process

### `src/main/git/index.ts` (new): the git runner and pure helpers

- `runGit(cwd, args, opts)`: runs `execFile('git', args, { cwd, env, timeout, maxBuffer })` and returns `{ stdout, stderr }`, or throws a `GitError` with the stderr.
  - The environment is `GIT_TERMINAL_PROMPT=0`, `GIT_SSH_COMMAND='ssh -o BatchMode=yes'` (only if the user hasn't set it), `LC_ALL=C` (stable messages to match) and `GIT_OPTIONAL_LOCKS=0` for status. On macOS, `/opt/homebrew/bin` and `/usr/local/bin` are added to PATH, because apps launched from Finder get a minimal PATH. Without these settings, a credential or passphrase prompt would hang forever with no terminal.
  - Timeouts: 15 s for local commands, 60 s for push.
  - Every call passes `-c core.quotepath=false`.
- Pure functions, unit tested:
  - `parsePorcelain(z)` parses `git status --porcelain=v1 -z` (including rename pairs) into changes, and splits them into vault changes and `.knowmon/` changes.
  - `ensureIgnore(existing)` returns the `.gitignore` text with `.knowmon/index.db*`, `.DS_Store` and `Thumbs.db` appended if missing. It keeps the user's existing lines and returns null when nothing changes.
  - `friendlyGitError(stderr)` turns common failures into short English messages: non-fast-forward or rejected ("The remote has commits this vault doesn't have; Knowmon can't merge them. Push to an empty repository, or resolve it in a terminal."), authentication (`Permission denied (publickey)`, `Authentication failed`, `could not read Username`), `Host key verification failed` (with the tip to run `ssh -T` once in a terminal), host not found or offline, a missing identity, and "nothing to commit". Anything else shows the first stderr lines.
  - `isValidRemote(url)` accepts `https://…`, `ssh://…`, `git@host:path` and `file://` (for tests), and rejects option-like values that start with `-`.
- Operations (take the vault root):
  - `status(root)` runs `git --version`, then `rev-parse --show-toplevel`. The root counts as the repo only when the realpaths match. If another repo contains the vault, `parentRepo` is set and every other operation refuses, because committing would go into that outer repository. Then it reads `status --porcelain=v1 -z`, `rev-parse --abbrev-ref HEAD`, `remote get-url origin`, `config user.name/email` and `rev-list --count @{u}..HEAD` (a failure gives `ahead: null`). A new repo with no commits yet has an unborn HEAD, so that case is handled: the branch comes from `symbolic-ref --short HEAD`.
  - `setup(root, s)` runs `git init` when it isn't a repo yet (and isn't inside one), writes `.gitignore` through `ensureIgnore`, adds or changes `origin` with `remote add` / `remote set-url` (or `remote remove` for an empty string), and runs `config user.name/email` when those are given.
  - `commit(root, message)` trims the message and rejects an empty one, then runs `add -A` and `commit -m <message>`. Commit hooks and signing follow the user's git config as is.
  - `push(root)` runs `push -u origin HEAD`. With no `origin` it throws "Add a remote first".
  - `stagedDiff(root)` runs `add -A`, then `diff --cached --stat` plus `diff --cached --no-color -- . ':(exclude).knowmon'`, and cuts the result to a character limit.

### `Vault` (`src/main/vault/index.ts`)

- New public methods `gitStatus`, `gitSetup`, `gitCommit` and `gitStagedDiff` run inside `exclusive(...)`, so a commit never captures a file the app is halfway through writing.
- `gitPush` deliberately **doesn't** use the queue. It only reads `.git` and can take seconds over the network, and holding the queue that long would block saves. This is recorded in architecture.md as an exception, like the Embedder.
- `.git` and `.gitignore` are dot files: the watcher and IPC already ignore them, so nothing changes there.

### `LlmService.commitMessage(diff)` (`src/main/llm/service.ts`)

- It is a plain request with no streaming, through `chatTarget()` + `client.chat(...)` + `chatOptions(signal, undefined, 0.2, noop)`. The diff is cut to `min(budget().…, 12000)` characters. The prompt lives in a new pure module `src/main/llm/commitMessage.ts` (`buildCommitPrompt(stat, diff)` and `cleanCommitMessage(raw)`, which strips quotes and code fences and keeps the first non-empty line, at most 72 characters). The model is asked for one imperative English line that describes what changed in the notes.
- When no provider is available, it throws the usual clear error. Chat errors go through `onChatError` like the other features.

### IPC (`src/main/ipc.ts`)

There are five handlers. Arguments are validated as the existing handlers do: strings only, and `setup` takes only the known fields. `gitSuggest` = `vault.gitStagedDiff()` → `llm.commitMessage(...)`.

## Renderer

- **`components/GitDialog.tsx` (new)** has three states:
  1. git isn't installed: a short message.
  2. The vault is inside another repo: an explanation with that repo's path.
  3. Not set up yet: a remote URL field, plus name and email fields when the identity is missing, and an **Enable git sync** button.

  Once set up, the dialog shows:
  - The changed files list (the `kind` letter and the path, scrollable).
  - The message textarea.
  - A **Generate with AI** button. When the provider is a cloud one, a hint says "The diff is sent to {provider}". The button is disabled with a tooltip while the LLM is unavailable.
  - **Commit**, **Commit & Push**, and **Push** (shown when `ahead > 0` or there is no upstream).
  - A small "Remote…" line to change the remote.

  Errors appear inline. All text is rendered as React text, never HTML. `autosave.flush()` runs before commit and before generating a message.

- **Sidebar footer badge**: a small git button next to the existing `LlmBadge`. It shows nothing when the vault isn't a repo (the dialog is still reachable from the settings menu), "● 3" for changes, "↑2" for unpushed commits, and a check mark when the vault is clean and pushed. Clicking it opens the dialog. The status refreshes when the vault opens, on window focus, after `vault.onChange` events (debounced 1 s), after an app save, and after each git action.
- **`SettingsMenu`**: a new "Git sync…" item opens the dialog, which is also where setup happens.
- **`App.tsx` global shortcuts**: `e.shiftKey && key === 'c'` opens the dialog. The dialog's own keydown handles `Ctrl+Enter` / `Ctrl+Shift+Enter`.
- Pure renderer logic goes in `lib/git.ts` (tested): the badge label and tone from a `GitStatus`, and which buttons are enabled.
- CSS follows the existing `.modal-backdrop` / `.dialog` styles.

## Docs

- `docs/architecture.md` gets a new "Git sync" section: CLI choice, environment and no prompts, the queue exception for push, the nested-repo refusal, and the ignore rules.
- `docs/user-guide/shortcuts.md`: add `Ctrl+Shift+C`, and document the dialog's `Ctrl+Enter` / `Ctrl+Shift+Enter`.
- A user-guide page `docs/user-guide/git-sync.md`: setup, SSH or credential helper requirements, "create an empty remote repo", and what a rejected push means.
- Also update `docs/roadmap.md`, `docs/dev-journal.md` (2026-12-14) and `docs/testing.md` (manual checklist).

## Tests (vitest)

- `src/main/git/index.test.ts`:
  - Pure helpers: `parsePorcelain`, `ensureIgnore`, `friendlyGitError`, `isValidRemote`.
  - Real git in temp dirs (`fs.mkdtemp` under `os.tmpdir()`, with `GIT_CONFIG_GLOBAL` pointed at an empty file so the user's config doesn't leak in). The bare repo is created with `git init --bare` and used as `file://` origin. The tests cover:
    - setup → status
    - commit → `ahead: null`
    - push → `ahead: 0`
    - a second commit → `ahead: 1`
    - `index.db` ignored but `events.jsonl` committed
    - `.knowmon`-only changes giving `changes: []` with `dirty: true`
    - an empty commit rejected
    - a vault inside a parent repo refused
    - a missing identity reported
    - a push rejected after the bare repo gets a foreign commit, which gives the friendly message
    - `stagedDiff` excluding `.knowmon`
  - These tests are skipped when `git` isn't on PATH (CI runners have it).
- `src/main/llm/commitMessage.test.ts`: the prompt includes the stat and the cut diff; `cleanCommitMessage` handles quotes, fences, multiple lines and length.
- `src/main/llm/service.test.ts`: `commitMessage` uses the fake client and returns the cleaned line.
- `src/main/vault` test: `gitCommit` waits for a pending `write` in the queue.
- `src/renderer/src/lib/git.test.ts`: badge and button states.

## Verification

1. `npx vitest run`, `npm run typecheck` and `npm run lint` all pass.
2. Manual check:
   - Setup and commit:
     - `cp -r test-vault ~/knowmon-test-vault`, run `npm run dev` and open that copy.
     - Under Settings → Git sync…, enter a remote (an empty GitHub repo over SSH, or `git init --bare ~/knowmon-remote.git` as `file://…`) and enable it.
     - Edit a note, press `Ctrl+Shift+C`, Generate with AI, then `Ctrl+Shift+Enter`.
     - `git -C ~/knowmon-remote.git log --stat` shows the commit, with `events.jsonl` and no `index.db`.
   - Badge: opening a note alone doesn't change the badge count.
   - Failure cases:
     - Push to a remote that has an extra commit: the friendly error appears.
     - Stop Ollama: Generate is disabled or explains why, and manual commit still works.
     - Open the in-repo `test-vault/` directly: the dialog says it's inside another repository and offers no init.
