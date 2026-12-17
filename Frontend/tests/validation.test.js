import test from 'node:test'
import assert from 'node:assert/strict'
import {
  matchConfigurationRules, schedulingConstraintRules, serverFieldErrors, stadiumRules, teamRules,
  travelTimeRules, validate,
} from '../src/utils/validation.js'

const match = {
  format: 'T20', oversPerInnings: '20', maxBowlerOvers: '4', powerplayOvers: '1 to 6', inningsBreakMinutes: '15',
  matchDurationMinutes: '180', minOversForDLS: '', pointsForWin: '2', pointsForTie: '1', pointsForLoss: '0',
}

test('valid match rules pass, with DLS left empty or at the full innings', () => {
  assert.deepEqual(validate(match, matchConfigurationRules), {})
  assert.deepEqual(validate({ ...match, minOversForDLS: '20' }, matchConfigurationRules), {})
})

// Regression: 0 used to pass the form and fail the database check chk_match_config_dls.
test('zero minimum DLS overs is rejected with the correction', () => {
  assert.deepEqual(validate({ ...match, minOversForDLS: '0' }, matchConfigurationRules), {
    minOversForDLS: 'Minimum overs for DLS must be greater than zero. Leave empty if DLS is not used.',
  })
})

// Production check chk_powerplay_overs allows an empty powerplay or 1 to the overs per innings, never 0.
test('zero powerplay overs is rejected; empty or the full innings is accepted', () => {
  const message = 'Powerplay overs must be greater than zero. Leave empty if there is no powerplay.'
  assert.deepEqual(validate({ ...match, powerplayOvers: '0' }, matchConfigurationRules), { powerplayOvers: message })
  assert.deepEqual(validate({ ...match, powerplayOvers: '1 to 0' }, matchConfigurationRules), { powerplayOvers: message })
  assert.deepEqual(validate({ ...match, powerplayOvers: '' }, matchConfigurationRules), {})
  assert.deepEqual(validate({ ...match, powerplayOvers: '20' }, matchConfigurationRules), {})
})

test('every broken match rule is reported at once', () => {
  const errors = validate({
    ...match, maxBowlerOvers: '21', powerplayOvers: '1 to 25', inningsBreakMinutes: '-5',
    matchDurationMinutes: '0', pointsForLoss: '-1', pointsForWin: '2.555', minOversForDLS: '30',
  }, matchConfigurationRules)
  assert.deepEqual(errors, {
    maxBowlerOvers: 'Maximum overs per bowler cannot exceed overs per innings.',
    powerplayOvers: 'Powerplay overs cannot exceed overs per innings.',
    inningsBreakMinutes: 'Innings break cannot be negative.',
    matchDurationMinutes: 'Match duration must be greater than zero.',
    minOversForDLS: 'Minimum overs for DLS cannot exceed overs per innings.',
    pointsForWin: 'Points can have at most 2 decimal places.',
    pointsForLoss: 'Points awarded cannot be negative.',
  })
  assert.equal(validate({ ...match, inningsBreakMinutes: '180' }, matchConfigurationRules).inningsBreakMinutes,
    'Innings break must be shorter than the match duration.')
  assert.equal(validate({ ...match, oversPerInnings: '' }, matchConfigurationRules).oversPerInnings,
    'Enter the overs per innings.')
})

test('scheduling constraints need daily limits of at least 1 and sensible hours', () => {
  const rules = { minRestHours: '1.5', maxMatchesPerDayPerTeam: '1', maxMatchesPerGroundPerDay: '2', travelBufferHours: '0' }
  assert.deepEqual(validate(rules, schedulingConstraintRules), {})
  assert.deepEqual(validate({ ...rules, minRestHours: '-1', maxMatchesPerDayPerTeam: '0', maxMatchesPerGroundPerDay: '1.5',
    travelBufferHours: '40000000' }, schedulingConstraintRules), {
    minRestHours: 'Minimum rest cannot be negative.',
    maxMatchesPerDayPerTeam: 'Maximum matches per team per day must be at least 1.',
    maxMatchesPerGroundPerDay: 'Maximum matches per stadium per day must be a whole number.',
    travelBufferHours: 'Travel buffer must be at most 35,791,394 hours.',
  })
})

test('stadium coordinates are in range and come as a pair', () => {
  assert.deepEqual(validate({ name: 'Ground', latitude: '15.8', longitude: '74.5' }, stadiumRules), {})
  assert.deepEqual(validate({ name: ' ', latitude: '95', longitude: '', pitches: '0', capacity: '-1' }, stadiumRules), {
    name: 'Ground name is required.',
    capacity: 'Capacity cannot be negative.',
    pitches: 'Number of pitches must be at least 1.',
    latitude: 'Latitude must be between -90 and 90.',
    longitude: 'Enter the longitude too, or clear the latitude.',
  })
  assert.equal(validate({ name: 'G', latitude: '0', longitude: '-181' }, stadiumRules).longitude,
    'Longitude must be between -180 and 180.')
})

test('team and travel time fields follow the server limits', () => {
  assert.deepEqual(validate({ name: 'x'.repeat(256), squadSize: '0' }, teamRules), {
    name: 'Team name must be at most 255 characters.',
    squadSize: 'Squad size must be at least 1.',
  })
  assert.deepEqual(validate({ from: '1', to: '1', minutes: '-3' }, travelTimeRules), {
    to: 'Choose two different grounds.',
    minutes: 'Travel time cannot be negative.',
  })
})

test('server field errors are shown on the matching form fields', () => {
  const error = { fieldErrors: [
    { field: 'minOversForDls', message: 'Minimum overs for DLS must be greater than zero.' },
    { field: 'latitude', message: 'Latitude must be between -90 and 90.' },
    { field: 'latitude', message: 'Provide both latitude and longitude, or neither' },
  ] }
  assert.deepEqual(serverFieldErrors(error, { minOversForDls: 'minOversForDLS' }), {
    minOversForDLS: 'Minimum overs for DLS must be greater than zero.',
    latitude: 'Latitude must be between -90 and 90. Provide both latitude and longitude, or neither',
  })
  assert.deepEqual(serverFieldErrors(new Error('network')), {})
})
