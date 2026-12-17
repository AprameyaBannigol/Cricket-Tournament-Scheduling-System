// Form rules that mirror the backend request checks, so people see every problem before saving.
// The server still checks everything; its field errors are shown the same way (see serverFieldErrors).
//
// A rule set maps a form field to one test or a list of tests. A test gets (value, allValues) and
// returns a message, or '' when the value is fine. Only the first failing test per field is shown.

const MAX_INT = 2147483647
// Hours are saved as whole minutes in an integer column, so this is the largest value that fits.
const MAX_HOURS = Math.floor(MAX_INT / 60)

export const isBlank = (value) => value === null || value === undefined || String(value).trim() === ''

export const required = (message) => (value) => (isBlank(value) ? message : '')

export const maxLength = (label, limit = 255) => (value) =>
  !isBlank(value) && String(value).length > limit ? `${label} must be at most ${limit} characters.` : ''

// Checks a number field. Empty values pass; combine with required() when the field is needed.
export function number(label, { min, max, whole = false, decimals, minMessage, maxMessage } = {}) {
  return (value) => {
    if (isBlank(value)) return ''
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return `${label} must be a number.`
    if (whole && !Number.isInteger(parsed)) return `${label} must be a whole number.`
    if (decimals !== undefined && !new RegExp(`^-?\\d+(\\.\\d{0,${decimals}})?$`).test(String(value).trim())) {
      return `${label} can have at most ${decimals} decimal places.`
    }
    if (min !== undefined && parsed < min) return minMessage ?? `${label} must be at least ${min}.`
    if (max !== undefined && parsed > max) return maxMessage ?? `${label} must be at most ${max}.`
    return ''
  }
}

const wholeNumber = (label, options) => number(label, { whole: true, max: MAX_INT, ...options })

// "value cannot exceed other field" when both are filled in.
const atMost = (otherField, message) => (value, values) =>
  !isBlank(value) && !isBlank(values[otherField]) && Number(value) > Number(values[otherField]) ? message : ''

// Returns { field: message } for every field that breaks a rule.
export function validate(values, rules) {
  const errors = {}
  for (const [field, tests] of Object.entries(rules)) {
    for (const test of [tests].flat()) {
      const message = test(values?.[field], values ?? {})
      if (message) {
        errors[field] = message
        break
      }
    }
  }
  return errors
}

// Field errors the server returned ({ field, message } list on ApiError), keyed by form field.
// `names` maps a request field to the form field when they differ, e.g. { teamName: 'name' }.
export function serverFieldErrors(error, names = {}) {
  const errors = {}
  for (const { field, message } of error?.fieldErrors ?? []) {
    const key = names[field] ?? field
    errors[key] = errors[key] ? `${errors[key]} ${message}` : message
  }
  return errors
}

// A powerplay is a number of overs or a range such as "1 to 6"; the saved value is the last over.
export const POWERPLAY_PATTERN = /^(?:1\s*(?:to|[-–])\s*)?(\d+)$/

const powerplay = (value, values) => {
  if (isBlank(value)) return ''
  const match = POWERPLAY_PATTERN.exec(String(value).trim())
  if (!match) return 'Enter a powerplay over count or a range such as 1 to 6.'
  // Matches the database check chk_powerplay_overs: empty, or at least one over.
  if (Number(match[1]) < 1) return 'Powerplay overs must be greater than zero. Leave empty if there is no powerplay.'
  return !isBlank(values.oversPerInnings) && Number(match[1]) > Number(values.oversPerInnings)
    ? 'Powerplay overs cannot exceed overs per innings.' : ''
}

const points = (label) => [
  required(`Enter the points for ${label}.`),
  number('Points', { min: 0, decimals: 2, minMessage: 'Points awarded cannot be negative.' }),
]

export const matchConfigurationRules = {
  format: required('Choose a match format.'),
  oversPerInnings: [
    required('Enter the overs per innings.'),
    wholeNumber('Overs per innings', { min: 1, minMessage: 'Overs per innings must be greater than zero.' }),
  ],
  maxBowlerOvers: [
    required('Enter the maximum overs per bowler.'),
    wholeNumber('Maximum overs per bowler', { min: 1, minMessage: 'Maximum overs per bowler must be greater than zero.' }),
    atMost('oversPerInnings', 'Maximum overs per bowler cannot exceed overs per innings.'),
  ],
  powerplayOvers: powerplay,
  inningsBreakMinutes: [
    required('Enter the innings break in minutes.'),
    wholeNumber('Innings break', { min: 0, minMessage: 'Innings break cannot be negative.' }),
    (value, values) => !isBlank(value) && !isBlank(values.matchDurationMinutes)
      && Number(value) >= Number(values.matchDurationMinutes)
      ? 'Innings break must be shorter than the match duration.' : '',
  ],
  matchDurationMinutes: [
    required('Enter the match duration in minutes.'),
    wholeNumber('Match duration', { min: 1, minMessage: 'Match duration must be greater than zero.' }),
  ],
  pointsForWin: points('a win'),
  pointsForTie: points('a tie or no result'),
  pointsForLoss: points('a loss'),
  minOversForDLS: [
    wholeNumber('Minimum overs for DLS', {
      min: 1, minMessage: 'Minimum overs for DLS must be greater than zero. Leave empty if DLS is not used.',
    }),
    atMost('oversPerInnings', 'Minimum overs for DLS cannot exceed overs per innings.'),
  ],
}

export const matchConfigurationFieldNames = { matchFormat: 'format', minOversForDls: 'minOversForDLS', superOverEnabled: 'superOver' }

const hours = (label, requiredMessage) => [
  required(requiredMessage),
  number(label, {
    min: 0, max: MAX_HOURS,
    minMessage: `${label} cannot be negative.`,
    maxMessage: `${label} must be at most ${MAX_HOURS.toLocaleString('en-US')} hours.`,
  }),
]

const dailyLimit = (label) => [
  required(`Enter the ${label.toLowerCase()}.`),
  wholeNumber(label, { min: 1, minMessage: `${label} must be at least 1.` }),
]

export const schedulingConstraintRules = {
  minRestHours: hours('Minimum rest', "Enter the minimum rest between a team's matches."),
  maxMatchesPerDayPerTeam: dailyLimit('Maximum matches per team per day'),
  maxMatchesPerGroundPerDay: dailyLimit('Maximum matches per stadium per day'),
  travelBufferHours: hours('Travel buffer', 'Enter the travel buffer.'),
}

export const schedulingConstraintFieldNames = {
  minimumRecoveryMinutes: 'minRestHours',
  maxMatchesPerTeamPerDay: 'maxMatchesPerDayPerTeam',
  maxMatchesPerStadiumPerDay: 'maxMatchesPerGroundPerDay',
  minimumTravelMinutes: 'travelBufferHours',
}

const coordinate = (label, limit, other, otherLabel) => [
  number(label, { min: -limit, max: limit, minMessage: `${label} must be between -${limit} and ${limit}.`,
    maxMessage: `${label} must be between -${limit} and ${limit}.` }),
  (value, values) => isBlank(value) && !isBlank(values[other])
    ? `Enter the ${label.toLowerCase()} too, or clear the ${otherLabel.toLowerCase()}.` : '',
]

export const stadiumRules = {
  name: [required('Ground name is required.'), maxLength('Ground name')],
  shortName: maxLength('Short name'),
  type: maxLength('Surface'),
  curator: maxLength('Curator'),
  capacity: wholeNumber('Capacity', { min: 0, minMessage: 'Capacity cannot be negative.' }),
  pitches: wholeNumber('Number of pitches', { min: 1, minMessage: 'Number of pitches must be at least 1.' }),
  latitude: coordinate('Latitude', 90, 'longitude', 'Longitude'),
  longitude: coordinate('Longitude', 180, 'latitude', 'Latitude'),
}

export const stadiumFieldNames = { groundType: 'type', numberOfPitches: 'pitches' }

export const teamRules = {
  name: [required('Team name is required.'), maxLength('Team name')],
  college: maxLength('Institution or club'),
  department: maxLength('Department or side'),
  captain: maxLength('Captain'),
  coach: maxLength('Coach'),
  pool: maxLength('Pool'),
  squadSize: wholeNumber('Squad size', { min: 1, minMessage: 'Squad size must be at least 1.' }),
}

export const teamFieldNames = { teamName: 'name' }

export const officialRules = {
  name: [required('Official name is required.'), maxLength('Full name')],
  role: [required('Choose the official’s role.'), maxLength('Role')],
  cert: maxLength('Qualification'),
}

export const officialFieldNames = { qualification: 'cert' }

export const travelTimeRules = {
  from: required('Choose the ground teams travel from.'),
  to: [
    required('Choose the ground teams travel to.'),
    (value, values) => !isBlank(value) && String(value) === String(values.from)
      ? 'Choose two different grounds.' : '',
  ],
  minutes: [
    required('Enter the travel time in minutes.'),
    wholeNumber('Travel time', { min: 0, minMessage: 'Travel time cannot be negative.' }),
  ],
}

export const travelTimeFieldNames = { travelMinutes: 'minutes' }
