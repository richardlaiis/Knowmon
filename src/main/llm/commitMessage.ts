// The prompt for an AI-written git commit message (one English line) and the cleanup of the model's answer
import type { ChatMessage } from './ollama'

/** git's conventional limit for a commit subject line */
export const COMMIT_SUBJECT_MAX = 72
/** Characters of diff sent at most (the budget can lower it) */
export const COMMIT_DIFF_MAX = 12_000
/** Used when only Knowmon's own files (editing history, settings) changed: no need to ask a model */
export const HISTORY_ONLY_MESSAGE = 'Update editing history'

const SYSTEM = [
  'You write git commit messages for a personal Markdown notes vault.',
  '- Answer with exactly one line in English, in the imperative mood (for example "Add notes on ..." or "Update reading list").',
  `- At most ${COMMIT_SUBJECT_MAX} characters. No quotes, no Markdown, no trailing period, no prefix like "feat:".`,
  '- Describe what changed in the notes (topics, files added or removed), not how git works.',
  '- If many unrelated notes changed, summarize the main ones.'
].join('\n')

export function buildCommitPrompt(stat: string, diff: string, cut: boolean): ChatMessage[] {
  const user = [
    'Files changed:',
    stat || '(none)',
    '',
    cut ? 'Diff (cut short):' : 'Diff:',
    diff || '(binary or empty changes only)',
    '',
    'Write the one-line commit message now.'
  ].join('\n')
  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: user }
  ]
}

/** The first meaningful line of the model's answer, without quotes, fences, labels or a trailing period */
export function cleanCommitMessage(raw: string): string {
  const line =
    raw
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l !== '' && !l.startsWith('```')) ?? ''
  let msg = line
    .replace(/^(commit message|message|subject)\s*:\s*/i, '')
    .replace(/^[-*]\s+/, '')
    .replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '')
    .replace(/\.$/, '')
    .trim()
  if (msg.length > COMMIT_SUBJECT_MAX) {
    const cut = msg.slice(0, COMMIT_SUBJECT_MAX)
    const space = cut.lastIndexOf(' ')
    msg = (space > 40 ? cut.slice(0, space) : cut).trim()
  }
  return msg
}
