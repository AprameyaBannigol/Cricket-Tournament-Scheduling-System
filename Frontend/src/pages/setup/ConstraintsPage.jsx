import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { useTournamentSetup } from '../../context/TournamentSetupContext'
import { Field, PageHeader, StatusBadge, ValidationSummary } from '../../components/ui'
import { useValidation } from '../../components/useValidation'
import { schedulingConstraintRules } from '../../utils/validation'

export default function ConstraintsPage() {
  const navigate = useNavigate()
  const { setupState, constraints, saveConstraints, updateStepStatus } = useTournamentSetup()

  const initial = {
    minRestHours: constraints.minimumRecoveryHours,
    maxMatchesPerDayPerTeam: constraints.maxMatchesPerTeamPerDay,
    maxMatchesPerGroundPerDay: constraints.maxMatchesPerGroundPerDay ?? 2,
    noBackToBackNightMorning: constraints.noBackToBackNightMorning ?? true,
    balancedHomeAway: constraints.balancedHomeAway ?? true,
    umpireClashPrevention: constraints.avoidOfficialBlackouts,
    travelBufferHours: constraints.travelBufferHours,
  }

  return (
    <SchedulingConstraintsForm initial={initial} status={setupState.stepStatus.constraints}
      context="Setup step 7 of 7"
      onBack={() => navigate('/availability')}
      onSave={(rules) => {
        saveConstraints({
          ...constraints,
          ...rules,
          minimumRecoveryHours: rules.minRestHours,
          maxMatchesPerTeamPerDay: rules.maxMatchesPerDayPerTeam,
          avoidOfficialBlackouts: rules.umpireClashPrevention,
        })
        updateStepStatus('constraints', 'Completed')
        navigate('/schedule/generate')
      }} />
  )
}

// One checkbox with a title and an explanation underneath.
function RuleCheckbox({ checked, onChange, title, children }) {
  return (
    <label className="check-row">
      <input type="checkbox" checked={Boolean(checked)} onChange={(event) => onChange(event.target.checked)} />
      <span><strong>{title}</strong><span>{children}</span></span>
    </label>
  )
}

// Shared by the demo page above and the live page (LiveSchedulingConfiguration).
export function SchedulingConstraintsForm({ initial, status, context, toolbar, extraLinks, onSave, onBack, live = false, saving, feedback, fieldErrors }) {
  const [rules, setRules] = useState(initial)
  const validation = useValidation(rules, live ? schedulingConstraintRules : null, fieldErrors)
  const { errors } = validation

  function set(key, value) {
    setRules({ ...rules, [key]: value })
  }

  // Live values stay as typed text (converted when saving); demo values are numbers.
  function setNumber(key, value) {
    set(key, live ? value : Number(value))
  }

  return (
    <>
      <PageHeader context={context} title="Scheduling constraints"
        description={live
          ? 'Rules the scheduler must follow when it places fixtures.'
          : 'Rest and limits used when generating demo fixtures.'}
        actions={status && <StatusBadge status={status === 'Completed' ? 'Saved' : status} />} />

      {toolbar && <div className="page-toolbar">{toolbar}</div>}

      <form className="panel" noValidate={live} onSubmit={(event) => { event.preventDefault(); if (validation.check()) onSave(rules) }}>
        <fieldset disabled={saving}>
          <div className="form-section">
            <div className="form-section-intro">
              <h3>Rest and limits</h3>
              <p>How much a team may play, and how long it rests between matches.</p>
            </div>
            <div className="form-grid">
              <Field label="Rest between a team’s matches (hours)" error={errors.minRestHours} hint="From the end of one match to the start of the next">
                <input type="number" required min={live ? 0 : 12} max={live ? undefined : 72} step={live ? 'any' : undefined}
                  value={rules.minRestHours} onChange={(event) => setNumber('minRestHours', event.target.value)} />
              </Field>
              <Field label="Most matches per team per day" error={errors.maxMatchesPerDayPerTeam}>
                <input type="number" required min="1" max={live ? undefined : 2}
                  value={rules.maxMatchesPerDayPerTeam} onChange={(event) => setNumber('maxMatchesPerDayPerTeam', event.target.value)} />
              </Field>
              <Field label="Most matches per ground per day" error={errors.maxMatchesPerGroundPerDay}>
                <input type="number" required min="1" max={live ? undefined : 3}
                  value={rules.maxMatchesPerGroundPerDay} onChange={(event) => setNumber('maxMatchesPerGroundPerDay', event.target.value)} />
              </Field>
            </div>
          </div>

          <div className="form-section">
            <div className="form-section-intro">
              <h3>Travel</h3>
              <p>
                {live
                  ? 'With travel checks on, every pair of grounds needs a travel time. The larger of that time and the minimum below is used.'
                  : 'Kept as a preference in the demo; travel between grounds is not mapped.'}
              </p>
            </div>
            <div className="stack-sm">
              {live && (
                <RuleCheckbox checked={rules.travelConstraintEnabled} onChange={(value) => set('travelConstraintEnabled', value)}
                  title="Check travel time between grounds">
                  A team will not be scheduled at a new ground before it could get there.
                </RuleCheckbox>
              )}
              <Field label="Minimum travel time (hours)" error={errors.travelBufferHours}>
                <input type="number" required={live} min="0" max={live ? undefined : 24} step={live ? 'any' : undefined}
                  value={rules.travelBufferHours} onChange={(event) => setNumber('travelBufferHours', event.target.value)} />
              </Field>
              {extraLinks}
            </div>
          </div>

          <div className="form-section">
            <div className="form-section-intro">
              <h3>Other rules</h3>
              <p>{live ? 'Switch individual checks on or off.' : 'Recorded as preferences for the demo.'}</p>
            </div>
            <div className="stack-sm">
              <RuleCheckbox checked={rules.noBackToBackNightMorning} onChange={(value) => set('noBackToBackNightMorning', value)}
                title="No morning match after a night match">
                {live
                  ? 'Saved with the constraints. The scheduler does not apply this rule yet.'
                  : 'A team that played under lights is not scheduled the next morning.'}
              </RuleCheckbox>
              <RuleCheckbox checked={rules.umpireClashPrevention} onChange={(value) => set('umpireClashPrevention', value)}
                title="Respect officials’ unavailable dates">
                Officials are not assigned on dates they marked as unavailable.
              </RuleCheckbox>
              {live && (
                <>
                  <RuleCheckbox checked={rules.avoidGroundBlackouts} onChange={(value) => set('avoidGroundBlackouts', value)}
                    title="Respect ground blackout dates">
                    Saved with the constraints. The scheduler does not apply this rule yet.
                  </RuleCheckbox>
                  <RuleCheckbox checked={rules.reserveDayEnforcement} onChange={(value) => set('reserveDayEnforcement', value)}
                    title="Keep a reserve day">
                    Saved with the constraints. The scheduler does not apply this rule yet.
                  </RuleCheckbox>
                </>
              )}
              {!live && (
                <RuleCheckbox checked={rules.balancedHomeAway} onChange={(value) => set('balancedHomeAway', value)}
                  title="Spread matches fairly across grounds">
                  Each team plays at a range of grounds.
                </RuleCheckbox>
              )}
            </div>
          </div>
        </fieldset>

        <ValidationSummary errors={validation.problems} />
        {feedback && <div className="form-notice">{feedback}</div>}

        <div className="form-footer">
          <button className="btn btn-ghost" type="button" onClick={onBack}><ChevronLeft size={16} /> Availability</button>
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save and go to schedule generation'}
          </button>
        </div>
      </form>
    </>
  )
}
