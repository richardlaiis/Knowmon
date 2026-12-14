import { describe, expect, it } from 'vitest'
import shortcutsDoc from '../../../../docs/user-guide/shortcuts.md?raw'
import { filterHelp, HELP_SECTIONS, rowCombos, rowKeys } from './help'

describe('help content', () => {
  const documented = new Set([...shortcutsDoc.matchAll(/`([^`]+)`/g)].map((m) => m[1]))

  it.each(
    HELP_SECTIONS.flatMap((s) =>
      s.rows.flatMap((r) =>
        rowCombos(r).map((c) => [c.combo, c.mac ? 'macOS' : 'default'] as const)
      )
    )
  )('%s (%s) is documented in docs/user-guide/shortcuts.md', (combo) => {
    expect(documented.has(combo)).toBe(true)
  })

  it('has unique section ids and no empty sections', () => {
    const ids = HELP_SECTIONS.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const s of HELP_SECTIONS) expect(s.rows.length).toBeGreaterThan(0)
  })
})

describe('rowKeys', () => {
  it('splits alternatives and keys; Ctrl becomes ⌘ on a Mac', () => {
    const row = { keys: 'F3 / Shift+F3', label: '' }
    expect(rowKeys(row, false)).toEqual([['F3'], ['Shift', 'F3']])
    expect(rowKeys({ keys: 'Ctrl+Shift+F', label: '' }, true)).toEqual([['⌘', 'Shift', 'F']])
  })

  it('uses the Mac override, where Cmd is ⌘ and Ctrl stays Ctrl', () => {
    expect(rowKeys({ keys: 'Ctrl+Y', mac: 'Cmd+Shift+Z', label: '' }, true)).toEqual([
      ['⌘', 'Shift', 'Z']
    ])
    expect(rowKeys({ keys: 'Ctrl+Tab', mac: 'Ctrl+Tab', label: '' }, true)).toEqual([
      ['Ctrl', 'Tab']
    ])
    expect(rowKeys({ keys: 'Ctrl+Y', mac: 'Cmd+Shift+Z', label: '' }, false)).toEqual([
      ['Ctrl', 'Y']
    ])
  })

  it('gives nothing for mouse rows', () => {
    expect(rowKeys({ label: 'Drag a tab' }, false)).toEqual([])
  })
})

describe('filterHelp', () => {
  it('returns everything for an empty filter', () => {
    expect(filterHelp(HELP_SECTIONS, '  ')).toHaveLength(HELP_SECTIONS.length)
  })

  it('keeps a whole section when its title matches', () => {
    const result = filterHelp(HELP_SECTIONS, 'GIT')
    expect(result.map((s) => s.id)).toEqual(['git'])
    expect(result[0].rows).toEqual(HELP_SECTIONS.find((s) => s.id === 'git')?.rows)
  })

  it('matches keys case-insensitively and keeps only matching rows', () => {
    const result = filterHelp(HELP_SECTIONS, 'ctrl+shift+f')
    expect(result).toHaveLength(1)
    expect(result[0].rows.map((r) => r.keys)).toEqual(['Ctrl+Shift+F'])
    expect(result[0].tips).toEqual([])
  })

  it('matches labels and tips', () => {
    const result = filterHelp(HELP_SECTIONS, 'ollama')
    expect(result.map((s) => s.id)).toEqual(['ai'])
    expect(result[0].tips).toHaveLength(1)
    expect(result[0].rows).toEqual([])
  })

  it('returns nothing when nothing matches', () => {
    expect(filterHelp(HELP_SECTIONS, 'zzz')).toEqual([])
  })
})
