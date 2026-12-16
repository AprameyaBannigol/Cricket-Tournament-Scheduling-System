import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { useTournamentSetup } from '../../context/TournamentSetupContext'
import { Field, PageHeader, StatusBadge } from '../../components/ui'

export default function AvailabilityConfigPage() {
  const navigate = useNavigate()
  const { setupState, availability, saveAvailability, updateStepStatus } = useTournamentSetup()

  return (
    <AvailabilityConfigurationForm initial={availability} status={setupState.stepStatus.availability}
      context="Setup step 6 of 7"
      onBack={() => navigate('/officials')}
      onSave={(slots) => {
        saveAvailability(slots)
        updateStepStatus('availability', 'Completed')
        navigate('/setup/constraints')
      }} />
  )
}

const sessions = [
  { key: 'morning', label: 'Morning' },
  { key: 'afternoon', label: 'Afternoon' },
  { key: 'night', label: 'Night (floodlit)' },
]

// Shared by the demo page and the live page.
// In live mode, `live` holds { startDate, endDate, allowNight, stadium } for the selected
// team/stadium/official, `scopedControls` is the resource picker and `renderWindows`
// draws the list of dated windows. The demo has neither and keeps simple preferences instead.
export function AvailabilityConfigurationForm({
  initial, status, context, toolbar, onSave, onBack, live, saving, renderWindows, scopedControls, feedback,
}) {
  const [slots, setSlots] = useState(initial)
  const nightDisabled = Boolean(live && !live.allowNight)

  function handleSubmit(event) {
    event.preventDefault()
    // The live page has two submit buttons; the one with value="stay" saves without moving on.
    const proceed = event.nativeEvent.submitter?.value !== 'stay'
    onSave(slots, proceed)
  }

  return (
    <>
      <PageHeader context={context} title="Availability"
        description={live
          ? 'When each team, ground and official can play. Matches are only placed inside available windows.'
          : 'Daily playing sessions and rest preferences for the tournament.'}
        actions={status && <StatusBadge status={status === 'Completed' ? 'Saved' : status} />} />

      {toolbar && <div className="page-toolbar">{toolbar}</div>}

      <form className="panel" onSubmit={handleSubmit}>
        {scopedControls && <div className="panel-header">{scopedControls}</div>}

        <fieldset disabled={saving}>
          <div className="form-section">
            <div className="form-section-intro">
              <h3>Daily sessions</h3>
              <p>
                {live
                  ? 'Fill in the sessions to add, choose the dates below, then use “Add sessions to dates”.'
                  : 'The time windows matches can be played in each day.'}
                {nightDisabled && ' This ground has no floodlights, so night sessions are off.'}
              </p>
            </div>
            <div className="form-grid-3">
              {sessions.map((session) => {
                const disabled = session.key === 'night' && nightDisabled
                return (
                  <div className="stack-sm" key={session.key}>
                    <strong className="small">{session.label}</strong>
                    <Field label="Starts">
                      <input type="time" disabled={disabled} value={slots[`${session.key}Start`]}
                        onChange={(event) => setSlots({ ...slots, [`${session.key}Start`]: event.target.value })} />
                    </Field>
                    <Field label="Ends">
                      <input type="time" disabled={disabled} value={slots[`${session.key}End`]}
                        onChange={(event) => setSlots({ ...slots, [`${session.key}End`]: event.target.value })} />
                    </Field>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="form-section">
            <div className="form-section-intro">
              <h3>Dates</h3>
              <p>{live ? 'The sessions above are added for every day in this range.' : 'The first and last day of play.'}</p>
            </div>
            <div className="form-grid">
              <Field label={live ? 'From' : 'Tournament starts'}>
                <input type="date" min={live?.startDate} max={live?.endDate} required={!live}
                  value={slots.startDate} onChange={(event) => setSlots({ ...slots, startDate: event.target.value })} />
              </Field>
              <Field label={live ? 'Until' : 'Tournament ends'}>
                <input type="date" min={slots.startDate} max={live?.endDate} required={!live}
                  value={slots.endDate} onChange={(event) => setSlots({ ...slots, endDate: event.target.value })} />
              </Field>
            </div>
          </div>

          {!live && (
            <div className="form-section">
              <div className="form-section-intro">
                <h3>Rest and reserve days</h3>
                <p>The demo fixture generator skips the weekly rest day. The other values are kept as preferences.</p>
              </div>
              <div className="form-grid">
                <Field label="Weekly rest day">
                  <select value={slots.weeklyRestDay} onChange={(event) => setSlots({ ...slots, weeklyRestDay: event.target.value })}>
                    <option value="">No rest day</option>
                    {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => <option key={day}>{day}</option>)}
                  </select>
                </Field>
                <Field label="Reserve day for washed-out matches">
                  <input type="date" value={slots.reserveDay} onChange={(event) => setSlots({ ...slots, reserveDay: event.target.value })} />
                </Field>
                <Field label="Team recovery (hours)">
                  <input type="number" min="0" max="168" value={slots.teamRecoveryHours}
                    onChange={(event) => setSlots({ ...slots, teamRecoveryHours: Number(event.target.value) })} />
                </Field>
                <Field label="Pitch rest between matches (hours)">
                  <input type="number" min="0" value={slots.pitchRestHours}
                    onChange={(event) => setSlots({ ...slots, pitchRestHours: Number(event.target.value) })} />
                </Field>
              </div>
            </div>
          )}

          {renderWindows && <div className="form-section form-section-full">{renderWindows(slots)}</div>}
        </fieldset>

        {feedback && <div className="form-notice">{feedback}</div>}

        <div className="form-footer">
          <button className="btn btn-ghost" type="button" onClick={onBack}><ChevronLeft size={16} /> Officials</button>
          <div className="row">
            {live && <button className="btn btn-secondary" type="submit" value="stay" disabled={saving}>Save</button>}
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save and continue to constraints'}
            </button>
          </div>
        </div>
      </form>
    </>
  )
}
