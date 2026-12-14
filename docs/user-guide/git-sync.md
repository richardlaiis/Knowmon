# Git sync

Knowmon can keep your vault in a git repository and push it to a remote (GitHub, GitLab, your own server…), so your notes are backed up with full history. It handles the everyday part, **commit and push**, with a couple of clicks or `Ctrl+Shift+C`. Branches, pulling and merging are left to git itself.

## What you need

- **git installed** on your computer (`git --version` in a terminal should work).
- **An empty repository** on the remote. On GitHub, don't tick "Add a README" when creating it: Knowmon only pushes, so the remote must not have commits your vault doesn't have.
- **A way for git to log in without asking**, because Knowmon never asks for or stores a password:
  - **SSH** (recommended): an SSH key added to your account, and a remote such as `git@github.com:you/notes.git`. Connect once from a terminal (`ssh -T git@github.com`) to trust the host. If your key has a passphrase, load it into your SSH agent.
  - **HTTPS**: a git credential helper that already has your token, for example Git Credential Manager or `gh auth setup-git`.

## Setting up

1. Open **Settings (gear at the bottom left) → Git sync…**.
2. Paste the remote address and click **Enable git sync**. You can leave it empty and add a remote later.
3. If git doesn't know your name and email yet, the dialog asks for them. They're saved for this vault only.

Knowmon runs `git init` in the vault folder and adds this to `.gitignore`:

```gitignore
.knowmon/index.db*
```

The search index is left out because Knowmon rebuilds it from your notes. Your editing history (`.knowmon/events.jsonl`) and vault settings are committed, so the time-based links survive a restore.

If the vault folder is already a git repository, Knowmon uses it as is. If the vault is a folder _inside_ another repository, git sync is turned off for it, so your notes never end up in someone else's repository by accident.

## Committing and pushing

Open the dialog with `Ctrl+Shift+C`, or click the git badge at the bottom of the sidebar. It shows **3 changes**, **↑2** (commits not pushed yet) or **Synced**.

- The list shows the changed notes and files (A added, M modified, D deleted, R renamed).
- Type a message, or click **Generate with AI** to have the current chat model write one line in English. If you use a cloud provider, the changes are sent to it for this.
- **Commit** (`Ctrl+Enter`) saves a snapshot of everything. **Commit & Push** (`Ctrl+Shift+Enter`) also uploads it. **Push** appears when there are commits waiting to be uploaded.

Opening a note adds a line to your editing history, but that alone doesn't count as a change in the badge. It is still included in your next commit.

## When something goes wrong

| Message                                        | What to do                                                                                                                                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The remote has commits this vault doesn't have | Someone (or another computer) pushed first, or the remote was created with a README. Your commit is safe locally. Pull and merge in a terminal (`git pull`), or push to an empty repository. |
| The remote refused the login                   | Set up an SSH key or a credential helper (see above), then try again.                                                                                                                        |
| The remote host is not trusted yet             | Run `ssh -T git@github.com` (with your host) once in a terminal and accept the key.                                                                                                          |
| git is not installed                           | Install git and restart Knowmon.                                                                                                                                                             |

Using the same vault on several computers needs pulling, which Knowmon doesn't do. Run `git pull` in a terminal before you start writing on the other computer.
