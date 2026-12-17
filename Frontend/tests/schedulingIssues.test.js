import assert from 'node:assert/strict'
import test from 'node:test'
import { groupIssues, setupChecklist, SETUP_PAGES } from '../src/utils/schedulingIssues.js'

test('groups readiness issues by setup page in setup order, with links', () => {
  const groups = groupIssues([
    { code: 'INVALID_INPUT', message: 'Add travel times for: A → B.', area: 'TRAVEL_TIMES' },
    { code: 'MISSING_SETUP', message: 'Set the start and end dates for Cup.', area: 'TOURNAMENT' },
    { code: 'INVALID_INPUT', message: 'Add availability for team Owls.', area: 'AVAILABILITY' },
    { code: 'INVALID_INPUT', message: 'Add availability for ground Main.', area: 'AVAILABILITY' },
    { code: 'SEARCH_LIMIT_REACHED', message: 'A search limit was reached.' },
  ])
  assert.deepEqual(groups.map((group) => [group.label, group.issues.length]),
    [['Tournament dates', 1], ['Availability', 2], ['Travel times', 1], ['Other', 1]])
  assert.equal(groups[0].path(7), '/tournaments/7/edit')
  assert.equal(groups[1].path(7), '/availability?tournament=7')
  assert.equal(groups[3].path, undefined)
})

test('every setup page the server can name has a link', () => {
  const areas = SETUP_PAGES.map(([area]) => area)
  assert.deepEqual(areas, ['TOURNAMENT', 'TEAMS', 'STADIUMS', 'OFFICIALS', 'AVAILABILITY', 'MATCH_RULES', 'CONSTRAINTS', 'TRAVEL_TIMES'])
  assert.deepEqual(groupIssues([]), [])
})

test('setup checklist marks done, needing attention and not yet checked steps', () => {
  const status = (readiness) => Object.fromEntries(setupChecklist(readiness).steps.map((step) => [step.area, step.status]))

  // Missing match rules stop the check, so later steps are not known yet.
  const early = setupChecklist({ ready: false, issues: [{ code: 'MISSING_SETUP', area: 'MATCH_RULES', message: 'Save the match rules.' }] })
  assert.equal(early.done, 2)
  assert.deepEqual(status({ ready: false, issues: [{ code: 'MISSING_SETUP', area: 'MATCH_RULES' }] }), {
    TOURNAMENT: 'done', TEAMS: 'unchecked', STADIUMS: 'unchecked', OFFICIALS: 'unchecked', AVAILABILITY: 'unchecked',
    MATCH_RULES: 'attention', CONSTRAINTS: 'done', TRAVEL_TIMES: 'unchecked',
  })

  const late = setupChecklist({ ready: false, issues: [{ code: 'INVALID_INPUT', area: 'TRAVEL_TIMES' }, { code: 'INVALID_INPUT', area: 'TRAVEL_TIMES' }] })
  assert.equal(late.done, 7)
  assert.equal(late.steps.find((step) => step.area === 'TRAVEL_TIMES').count, 2)

  assert.equal(setupChecklist({ ready: true, issues: [] }).done, 8)
  assert.equal(setupChecklist(null).done, 0)
})
