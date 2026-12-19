import { scheduleWorkspacePath } from '../api/schedules.js'

const scoped = (path) => (id) => scheduleWorkspacePath(path, id)

// The setup pages schedule generation reads from, keyed by the `area` the server gives each issue.
export const SETUP_PAGES = [
  ['TOURNAMENT', 'Tournament dates', (id) => `/tournaments/${id}/edit`],
  ['TEAMS', 'Teams', scoped('/teams')],
  ['STADIUMS', 'Grounds', scoped('/stadiums')],
  ['OFFICIALS', 'Officials', scoped('/officials')],
  ['AVAILABILITY', 'Availability', scoped('/availability')],
  ['MATCH_RULES', 'Match rules', scoped('/setup/match-config')],
  ['CONSTRAINTS', 'Constraints', scoped('/setup/constraints')],
  ['TRAVEL_TIMES', 'Travel times', scoped('/setup/travel-times')],
]

// Groups issues by setup page, in setup order; issues without a page come last, unlinked.
export function groupIssues(issues = []) {
  const groups = SETUP_PAGES
    .map(([area, label, path]) => ({ area, label, path, issues: issues.filter((issue) => issue.area === area) }))
    .filter((group) => group.issues.length)
  const known = new Set(SETUP_PAGES.map(([area]) => area))
  const other = issues.filter((issue) => !known.has(issue.area))
  return other.length ? [...groups, { area: 'OTHER', label: 'Other', issues: other }] : groups
}

// Areas the server checks before anything else; when one is missing it stops, leaving the rest unchecked.
const FIRST_CHECKED = new Set(['TOURNAMENT', 'MATCH_RULES', 'CONSTRAINTS'])

// One row per setup page: 'done', 'attention' (has issues) or 'unchecked' (readiness not known yet).
export function setupChecklist(readiness) {
  const issues = readiness?.issues ?? []
  const stoppedEarly = issues.some((issue) => issue.code === 'MISSING_SETUP')
  const steps = SETUP_PAGES.map(([area, label, path]) => {
    const count = issues.filter((issue) => issue.area === area).length
    const checked = readiness != null && (!stoppedEarly || FIRST_CHECKED.has(area))
    return { area, label, path, count, status: count ? 'attention' : checked ? 'done' : 'unchecked' }
  })
  return { steps, done: steps.filter((step) => step.status === 'done').length }
}
