// Labels for the right panel's Hybrid links tab (HybridLinksPanel). Pure functions; dates use the local time zone like the rest of the time layer.
import { dayNumber, localDay } from '../../shared/time'

/** Sessions shown before "Show all" */
export const SESSIONS_SHOWN = 10

/** The date part of a session label: Today, Yesterday, a short date this year, or with the year otherwise */
export function sessionDayLabel(ts: number, now: number): string {
  const day = localDay(ts)
  const today = localDay(now)
  const apart = dayNumber(today) - dayNumber(day)
  if (apart === 0) return 'Today'
  if (apart === 1) return 'Yesterday'
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {})
  })
}

/** 24-hour HH:MM in local time */
export function clockTime(ts: number): string {
  return new Date(ts).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
}

/** "Today 14:20–15:40"; a single moment shows one time; a session crossing midnight shows both dates */
export function formatSessionRange(start: number, end: number, now: number): string {
  const from = `${sessionDayLabel(start, now)} ${clockTime(start)}`
  if (localDay(start) !== localDay(end))
    return `${from} – ${sessionDayLabel(end, now)} ${clockTime(end)}`
  if (clockTime(start) === clockTime(end)) return from
  return `${from}–${clockTime(end)}`
}

/** How far other is from base (both YYYY-MM-DD): "same day", "1 day before", "3 days after" */
export function dayOffsetLabel(base: string, other: string): string {
  const d = dayNumber(other) - dayNumber(base)
  if (d === 0) return 'same day'
  const n = Math.abs(d)
  return `${n} day${n === 1 ? '' : 's'} ${d < 0 ? 'before' : 'after'}`
}

/** An event date with its weekday, e.g. "Mon, Oct 5, 2026" (format follows the system locale) */
export function formatEventDate(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

/** The second line of a previous / next button: the date with an arrow, or just the direction when the title already is the date (journals) */
export function sequenceLabel(
  note: { title: string; eventDate: string | null },
  direction: 'previous' | 'next'
): string {
  const text =
    note.eventDate && note.title !== note.eventDate
      ? note.eventDate
      : direction === 'previous'
        ? 'Previous'
        : 'Next'
  return direction === 'previous' ? `← ${text}` : `${text} →`
}

/** "78% similar" */
export function similarityLabel(similarity: number): string {
  return `${Math.round(similarity * 100)}% similar`
}
