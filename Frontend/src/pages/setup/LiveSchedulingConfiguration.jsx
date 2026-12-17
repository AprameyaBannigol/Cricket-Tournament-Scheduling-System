import { useCallback, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import {
  matchConfigurationApi, matchConfigurationBody, schedulingAvailabilityApi,
  schedulingConstraintsApi, schedulingConstraintsBody,
} from '../../api/schedulingConfiguration'
import { teamApi, stadiumApi, officialApi } from '../../api/tournamentResources'
import { useApiResource } from '../../api/useApiResource'
import { scheduleWorkspacePath as scoped } from '../../api/schedules'
import { LiveTournamentSelection } from '../../components/LiveTournamentResources'
import TournamentRequestStatus from '../../components/TournamentRequestStatus'
import useSchedulingConfigurationSave from '../../components/useSchedulingConfigurationSave'
import { EmptyState, Field, Notice, PageHeader, Panel } from '../../components/ui'
import {
  matchConfigurationFieldNames, schedulingConstraintFieldNames, serverFieldErrors,
} from '../../utils/validation'
import { MatchConfigurationForm } from './MatchConfigPage'
import { AvailabilityConfigurationForm } from './AvailabilityConfigPage'
import { SchedulingConstraintsForm } from './ConstraintsPage'

// Turns a saved match configuration (from the API) into form values.
function matchFormValues(dto) {
  return {
    format: dto?.matchFormat ?? '',
    oversPerInnings: dto?.oversPerInnings ?? '',
    maxBowlerOvers: dto?.maxBowlerOvers ?? '',
    powerplayOvers: dto?.powerplayOvers == null ? '' : String(dto.powerplayOvers),
    inningsBreakMinutes: dto?.inningsBreakMinutes ?? '',
    matchDurationMinutes: dto?.matchDurationMinutes ?? '',
    minOversForDLS: dto?.minOversForDls ?? '',
    pointsForWin: dto?.pointsForWin ?? '',
    pointsForTie: dto?.pointsForTie ?? '',
    pointsForLoss: dto?.pointsForLoss ?? '',
    superOver: dto?.superOverEnabled ?? true,
  }
}

// Turns saved scheduling constraints (minutes from the API) into form values (hours).
function constraintFormValues(dto) {
  return {
    minRestHours: dto ? dto.minimumRecoveryMinutes / 60 : '',
    maxMatchesPerDayPerTeam: dto?.maxMatchesPerTeamPerDay ?? '',
    maxMatchesPerGroundPerDay: dto?.maxMatchesPerStadiumPerDay ?? '',
    travelBufferHours: dto ? dto.minimumTravelMinutes / 60 : '',
    travelConstraintEnabled: dto?.travelConstraintEnabled ?? false,
    noBackToBackNightMorning: dto?.nightToMorningRestriction ?? false,
    umpireClashPrevention: dto?.avoidOfficialBlackouts ?? true,
    avoidGroundBlackouts: dto?.avoidGroundBlackouts ?? true,
    reserveDayEnforcement: dto?.reserveDayEnforced ?? false,
  }
}

const editors = {
  match: {
    api: matchConfigurationApi, Form: MatchConfigurationForm, toBody: matchConfigurationBody, toForm: matchFormValues,
    subject: 'match rules', back: '/teams', next: '/stadiums', fieldNames: matchConfigurationFieldNames,
  },
  constraints: {
    api: schedulingConstraintsApi, Form: SchedulingConstraintsForm, toBody: schedulingConstraintsBody, toForm: constraintFormValues,
    subject: 'scheduling constraints', back: '/availability', next: '/schedule/generate',
    fieldNames: schedulingConstraintFieldNames,
  },
}

function SaveFeedback({ state, subject }) {
  if (state.error?.status === 404) {
    return <Notice tone="error">{state.error.message} <Link to="/tournaments">Back to tournaments</Link></Notice>
  }
  if (state.error) return <Notice tone="error">{state.error.message} Check the form and save again.</Notice>
  if (state.saved) return <Notice tone="success">{subject.charAt(0).toUpperCase() + subject.slice(1)} saved.</Notice>
  return null
}

// type: 'match' | 'availability' | 'constraints'
export default function LiveSchedulingConfiguration({ type }) {
  return (
    <LiveTournamentSelection>
      {({ activeTournament, selector }) => type === 'availability'
        ? <AvailabilityResources tournament={activeTournament} selector={selector} />
        : <ConfigurationEditor key={type} tournament={activeTournament} selector={selector} editor={editors[type]} />}
    </LiveTournamentSelection>
  )
}

function ConfigurationEditor({ tournament, selector, editor }) {
  const navigate = useNavigate()
  const { id } = tournament
  const { api, Form, toBody, toForm, subject, back, next, fieldNames } = editor
  const load = useCallback((signal) => api.get(id, signal), [api, id])
  const request = useApiResource(load)
  const save = useSchedulingConfigurationSave()

  if (request.loading || request.error) return <TournamentRequestStatus {...request} subject={subject} />

  const nothingSaved = request.data === null
  return (
    <Form live
      context={tournament.name}
      toolbar={<>{selector}{nothingSaved && <Notice>Nothing saved yet for this tournament. Fill in the form to set it up.</Notice>}</>}
      initial={toForm(request.data)}
      status={nothingSaved ? 'Not started' : 'Completed'}
      extraLinks={editor === editors.constraints && (
        <Link className="text-link small" to={scoped('/setup/travel-times', id)}>Set travel times between grounds</Link>
      )}
      saving={save.saving}
      feedback={<SaveFeedback state={save} subject={subject} />}
      fieldErrors={serverFieldErrors(save.error, fieldNames)}
      onBack={() => navigate(scoped(back, id))}
      onSave={(form) => save.submit(() => api.save(id, toBody(form)), () => navigate(scoped(next, id)))} />
  )
}

function AvailabilityResources({ tournament, selector }) {
  const { id } = tournament
  const load = useCallback(async (signal) => {
    const [teams, stadiums, officials] = await Promise.all([
      teamApi.list(id, signal), stadiumApi.list(id, signal), officialApi.list(id, signal),
    ])
    return { teams, stadiums, officials }
  }, [id])
  const request = useApiResource(load)
  const [resourceKey, setResourceKey] = useState('') // e.g. "stadiums/12"

  if (request.loading || request.error) return <TournamentRequestStatus {...request} subject="teams, grounds and officials" />

  const [type, resourceId] = resourceKey.split('/')
  const resource = request.data[type]?.find((record) => record.id === resourceId)
  const groupLabels = { teams: 'Teams', stadiums: 'Grounds', officials: 'Officials' }

  function picker(disabled = false) {
    return (
      <label className="tournament-picker">
        Set availability for
        <select value={resourceKey} disabled={disabled} onChange={(event) => setResourceKey(event.target.value)}>
          <option value="">Choose a team, ground or official</option>
          {Object.entries(request.data).map(([group, records]) => records.length > 0 && (
            <optgroup key={group} label={groupLabels[group]}>
              {records.map((record) => <option key={record.id} value={`${group}/${record.id}`}>{record.name}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
    )
  }

  if (!resource) {
    const hasRecords = Object.values(request.data).some((records) => records.length > 0)
    return (
      <>
        <PageHeader context={tournament.name} title="Availability"
          description="When each team, ground and official can play. Matches are only placed inside available windows." />
        <div className="page-toolbar">{selector}{hasRecords && picker()}</div>
        <Panel>
          <EmptyState title={hasRecords ? 'Choose who to set availability for' : 'Nothing to set availability for yet'}
            actions={<>
              <Link className="btn btn-secondary" to={scoped('/officials', id)}>Officials</Link>
              <Link className="btn btn-secondary" to={scoped('/setup/constraints', id)}>Constraints</Link>
            </>}>
            {hasRecords
              ? 'Pick a team, ground or official above to see and edit their playing windows.'
              : 'Register teams, grounds or officials first.'}
          </EmptyState>
        </Panel>
      </>
    )
  }

  return <ResourceAvailability key={resourceKey} tournament={tournament} selector={selector} type={type} resource={resource} picker={picker} />
}

function ResourceAvailability({ tournament, selector, type, resource, picker }) {
  const { id } = tournament
  const resourceId = resource.id
  const load = useCallback((signal) => schedulingAvailabilityApi.get(id, type, resourceId, signal), [id, type, resourceId])
  const request = useApiResource(load)

  if (request.loading || request.error) {
    return (
      <>
        <div className="page-toolbar">{selector}{picker()}</div>
        <TournamentRequestStatus {...request} subject="availability"
          notFoundTitle={request.error?.message?.startsWith('Resource') ? 'Not found in this tournament' : undefined} />
      </>
    )
  }

  return <AvailabilityEditor tournament={tournament} selector={selector} type={type} resource={resource}
    picker={picker} initialWindows={request.data.windows} />
}

function AvailabilityEditor({ tournament, selector, type, resource, picker, initialWindows }) {
  const navigate = useNavigate()
  const { id, startDate, endDate } = tournament
  const [draft, setDraft] = useState(initialWindows)          // windows being edited
  const [savedWindows, setSavedWindows] = useState(initialWindows)
  const [windowError, setWindowError] = useState('')
  const appliedSessions = useRef(null) // remembers which sessions were already turned into windows
  const save = useSchedulingConfigurationSave()
  const hasUnsavedChanges = draft !== savedWindows
  const allowNight = type !== 'stadiums' || resource.floodlights === true
  const hasDates = Boolean(startDate && endDate)

  function change(windows) {
    setDraft(windows)
    setWindowError('')
    save.reset()
  }

  // Reads the filled-in sessions from the form, e.g. [['09:30', '13:00'], ['14:30', '17:30']].
  function sessionDraft(slots) {
    const names = allowNight ? ['morning', 'afternoon', 'night'] : ['morning', 'afternoon']
    const sessions = names
      .map((name) => [slots[`${name}Start`], slots[`${name}End`]])
      .filter(([start, end]) => start || end)
    return { sessions, signature: JSON.stringify([slots.startDate, slots.endDate, sessions]) }
  }

  // Adds one AVAILABLE window per session per day in the chosen date range.
  function windowsWithSessions(slots, sessions) {
    if (!slots.startDate || !slots.endDate || slots.startDate > slots.endDate ||
        !hasDates || slots.startDate < startDate || slots.endDate > endDate) {
      throw new Error('Choose a date range inside the tournament dates.')
    }
    if (!sessions.length || sessions.some(([start, end]) => !start || !end || start >= end)) {
      throw new Error('Enter at least one session with a start time before its end time.')
    }
    const windows = [...draft]
    const date = new Date(`${slots.startDate}T00:00:00Z`)
    const lastDate = new Date(`${slots.endDate}T00:00:00Z`)
    while (date <= lastDate) {
      for (const [startTime, endTime] of sessions) {
        windows.push({ date: date.toISOString().slice(0, 10), startTime, endTime, status: 'AVAILABLE' })
      }
      date.setUTCDate(date.getUTCDate() + 1)
    }
    return windows
  }

  function addSessions(slots) {
    try {
      const { sessions, signature } = sessionDraft(slots)
      change(windowsWithSessions(slots, sessions))
      appliedSessions.current = signature
    } catch (error) {
      setWindowError(error.message)
    }
  }

  function updateWindow(index, patch) {
    change(draft.map((window, i) => (i === index ? { ...window, ...patch } : window)))
  }

  function saveWindows(slots, proceed) {
    setWindowError('')
    // If sessions were filled in but not added yet, add them now so they are not lost.
    const { sessions, signature } = sessionDraft(slots)
    let windowsToSave = draft
    if (sessions.length && signature !== appliedSessions.current) {
      try {
        windowsToSave = windowsWithSessions(slots, sessions)
      } catch (error) {
        setWindowError(error.message)
        return
      }
    }
    save.submit(() => schedulingAvailabilityApi.save(id, type, resource.id, windowsToSave), ({ windows }) => {
      appliedSessions.current = signature
      setSavedWindows(windows)
      setDraft(windows)
      if (proceed) navigate(scoped('/setup/constraints', id))
    })
  }

  return (
    <AvailabilityConfigurationForm
      live={{ startDate, endDate, allowNight, stadium: type === 'stadiums' }}
      context={tournament.name}
      toolbar={selector}
      initial={{
        morningStart: '', morningEnd: '', afternoonStart: '', afternoonEnd: '', nightStart: '', nightEnd: '',
        startDate, endDate,
      }}
      status={savedWindows.length ? 'Completed' : 'Not started'}
      saving={save.saving}
      onSave={saveWindows}
      onBack={() => navigate(scoped('/officials', id))}
      scopedControls={<>
        {picker(hasUnsavedChanges || save.saving)}
        {hasUnsavedChanges && (
          <button className="btn btn-secondary btn-sm" type="button" disabled={save.saving} onClick={() => change(savedWindows)}>
            Discard unsaved changes
          </button>
        )}
      </>}
      feedback={<div className="stack-sm">
        {!hasDates && <Notice tone="warning"><Link to={`/tournaments/${id}/edit`}>Set the tournament dates</Link> before adding windows.</Notice>}
        {windowError && <Notice tone="error">{windowError}</Notice>}
        <SaveFeedback state={save} subject="availability" />
      </div>}
      renderWindows={(slots) => (
        <div className="stack-sm">
          <div className="row-between">
            <div>
              <h3 className="form-subheading">Windows for {resource.name}</h3>
              <p className="muted small">{draft.length === 0 ? 'No windows yet.' : `${draft.length} windows.`} Blackouts block the whole period.</p>
            </div>
            <div className="row">
              <button className="btn btn-primary btn-sm" type="button" disabled={!hasDates} onClick={() => addSessions(slots)}>
                Add sessions to dates
              </button>
              <button className="btn btn-secondary btn-sm" type="button" disabled={!hasDates}
                onClick={() => change([...draft, { date: '', startTime: '', endTime: '', status: 'AVAILABLE' }])}>
                <Plus size={14} /> Window
              </button>
              <button className="btn btn-secondary btn-sm" type="button" disabled={!hasDates}
                onClick={() => change([...draft, { date: '', startTime: '00:00', endTime: '23:59:59', status: 'UNAVAILABLE' }])}>
                <Plus size={14} /> Full-day blackout
              </button>
            </div>
          </div>
          {draft.length > 0 && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Date</th><th>From</th><th>To</th><th>Type</th><th><span className="sr-only">Remove</span></th></tr></thead>
                <tbody>
                  {draft.map((window, index) => (
                    <tr key={index}>
                      <td><Field label={<span className="sr-only">Date</span>}>
                        <input type="date" min={startDate} max={endDate} required value={window.date}
                          onChange={(event) => updateWindow(index, { date: event.target.value })} />
                      </Field></td>
                      <td><Field label={<span className="sr-only">Start time</span>}>
                        <input type="time" step="1" required value={window.startTime}
                          onChange={(event) => updateWindow(index, { startTime: event.target.value })} />
                      </Field></td>
                      <td><Field label={<span className="sr-only">End time</span>}>
                        <input type="time" step="1" required value={window.endTime}
                          onChange={(event) => updateWindow(index, { endTime: event.target.value })} />
                      </Field></td>
                      <td><Field label={<span className="sr-only">Type</span>}>
                        <select value={window.status} onChange={(event) => updateWindow(index, { status: event.target.value })}>
                          <option value="AVAILABLE">Available</option>
                          <option value="UNAVAILABLE">Blackout</option>
                        </select>
                      </Field></td>
                      <td className="actions">
                        <button className="icon-btn danger" type="button" aria-label={`Remove window ${index + 1}`}
                          onClick={() => change(draft.filter((_, i) => i !== index))}><Trash2 size={16} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    />
  )
}
