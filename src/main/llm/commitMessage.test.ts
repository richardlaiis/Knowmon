import { describe, expect, it } from 'vitest'
import { buildCommitPrompt, cleanCommitMessage, COMMIT_SUBJECT_MAX } from './commitMessage'

describe('buildCommitPrompt', () => {
  it('sends the stat and the diff, and says when the diff was cut', () => {
    const [system, user] = buildCommitPrompt(' a.md | 2 +-', '+gardens', true)
    expect(system.role).toBe('system')
    expect(system.content).toMatch(/one line in English/)
    expect(user.content).toContain(' a.md | 2 +-')
    expect(user.content).toContain('+gardens')
    expect(user.content).toContain('Diff (cut short):')
  })

  it('handles binary-only changes', () => {
    expect(buildCommitPrompt(' img.png | Bin', '', false)[1].content).toContain('binary or empty')
  })
})

describe('cleanCommitMessage', () => {
  it('keeps the first line and removes quotes and a trailing period', () => {
    expect(cleanCommitMessage('"Add notes on gardening."\n\nMore text')).toBe(
      'Add notes on gardening'
    )
  })

  it('skips code fences, labels and bullets', () => {
    expect(cleanCommitMessage('```\nCommit message: Update reading list\n```')).toBe(
      'Update reading list'
    )
    expect(cleanCommitMessage('- Rename meeting notes')).toBe('Rename meeting notes')
  })

  it('drops a thinking block', () => {
    expect(cleanCommitMessage('<think>hmm</think>\nAdd recipe')).toBe('Add recipe')
  })

  it('shortens long lines at a word boundary', () => {
    const long = 'Add ' + 'very '.repeat(30) + 'long notes'
    const msg = cleanCommitMessage(long)
    expect(msg.length).toBeLessThanOrEqual(COMMIT_SUBJECT_MAX)
    expect(msg.endsWith(' ')).toBe(false)
    expect(long.startsWith(msg)).toBe(true)
  })

  it('returns an empty string for an empty answer', () => {
    expect(cleanCommitMessage('  \n ')).toBe('')
  })
})
