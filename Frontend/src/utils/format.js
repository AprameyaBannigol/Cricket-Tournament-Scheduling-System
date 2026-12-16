// Date and text helpers shared by several pages.
// Backend dates are plain "YYYY-MM-DD" values (no time zone), so they are read as UTC
// to avoid showing the previous day in time zones behind UTC.

export function formatDate(value, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!value) return ''
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })
}

export function formatDateRange(start, end) {
  if (!start && !end) return 'Dates not set'
  if (!start || !end) return formatDate(start || end)
  return `${formatDate(start)} – ${formatDate(end)}`
}

// "2026-11-03T09:30:00" -> "3 Nov 2026, 09:30". Times are shown exactly as the server sent them.
export function formatDateTime(value) {
  if (!value) return 'Not scheduled'
  const [date, time = ''] = String(value).split('T')
  return time ? `${formatDate(date)}, ${time.slice(0, 5)}` : formatDate(date)
}

export function formatWeekday(value) {
  return formatDate(value, { weekday: 'long', day: 'numeric', month: 'long' })
}

// "TEAM_MANAGER" -> "Team manager"
export function humanize(code) {
  if (!code) return ''
  const text = String(code).replaceAll('_', ' ').toLowerCase()
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function plural(count, word, pluralWord = `${word}s`) {
  return `${count} ${count === 1 ? word : pluralWord}`
}
