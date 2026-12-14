import { describe, expect, it } from 'vitest'
import {
  clockTime,
  dayOffsetLabel,
  formatEventDate,
  formatSessionRange,
  sequenceLabel,
  sessionDayLabel,
  similarityLabel
} from './context'

const at = (y: number, m: number, d: number, h = 0, min = 0): number =>
  new Date(y, m - 1, d, h, min).getTime()
const NOW = at(2026, 12, 14, 18, 0)

describe('sessionDayLabel', () => {
  it('says Today and Yesterday by local date', () => {
    expect(sessionDayLabel(at(2026, 12, 14, 0, 5), NOW)).toBe('Today')
    expect(sessionDayLabel(at(2026, 12, 13, 23, 59), NOW)).toBe('Yesterday')
  })

  it('omits the year in the current year and shows it otherwise', () => {
    const thisYear = sessionDayLabel(at(2026, 10, 8, 9), NOW)
    expect(thisYear).not.toContain('2026')
    expect(thisYear).toBe(
      new Date(2026, 9, 8).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    )
    expect(sessionDayLabel(at(2025, 10, 8, 9), NOW)).toContain('2025')
  })
})

describe('formatSessionRange', () => {
  it('shows one date with a time range for a session within a day', () => {
    const start = at(2026, 12, 14, 14, 20)
    const end = at(2026, 12, 14, 15, 40)
    expect(formatSessionRange(start, end, NOW)).toBe(`Today ${clockTime(start)}–${clockTime(end)}`)
  })

  it('shows a single time when the session is one moment', () => {
    const t = at(2026, 12, 13, 9, 5)
    expect(formatSessionRange(t, t + 20_000, NOW)).toBe(`Yesterday ${clockTime(t)}`)
  })

  it('shows both dates for a session crossing midnight', () => {
    const start = at(2026, 12, 13, 23, 40)
    const end = at(2026, 12, 14, 0, 20)
    expect(formatSessionRange(start, end, NOW)).toBe(
      `Yesterday ${clockTime(start)} – Today ${clockTime(end)}`
    )
  })
})

describe('dayOffsetLabel', () => {
  it('describes the distance between two dates', () => {
    expect(dayOffsetLabel('2026-10-05', '2026-10-05')).toBe('same day')
    expect(dayOffsetLabel('2026-10-05', '2026-10-04')).toBe('1 day before')
    expect(dayOffsetLabel('2026-10-05', '2026-10-08')).toBe('3 days after')
    expect(dayOffsetLabel('2026-12-31', '2027-01-01')).toBe('1 day after')
  })
})

describe('formatEventDate', () => {
  it('includes the year and weekday', () => {
    expect(formatEventDate('2026-10-05')).toBe(
      new Date(2026, 9, 5).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      })
    )
  })
})

describe('sequenceLabel', () => {
  it('shows the date, or only the direction when the title is the date', () => {
    expect(sequenceLabel({ title: 'Atomic Habits', eventDate: '2026-10-07' }, 'next')).toBe(
      '2026-10-07 →'
    )
    expect(sequenceLabel({ title: '2026-10-09', eventDate: '2026-10-09' }, 'previous')).toBe(
      '← Previous'
    )
  })
})

describe('similarityLabel', () => {
  it('rounds to a whole percentage', () => {
    expect(similarityLabel(0.7849)).toBe('78% similar')
    expect(similarityLabel(1)).toBe('100% similar')
  })
})
