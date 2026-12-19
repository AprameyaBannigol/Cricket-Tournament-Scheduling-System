import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { useTournamentSetup } from '../../context/TournamentSetupContext'
import { Field, PageHeader, StatusBadge, ValidationSummary } from '../../components/ui'
import { useValidation } from '../../components/useValidation'
import { matchConfigurationRules } from '../../utils/validation'

export default function MatchConfigPage() {
  const navigate = useNavigate()
  const { setupState, matchConfig, saveMatchConfig, updateStepStatus } = useTournamentSetup()

  const initial = {
    format: matchConfig.format,
    oversPerInnings: matchConfig.oversPerInnings,
    maxBowlerOvers: matchConfig.maxBowlerOvers,
    powerplayOvers: matchConfig.powerplayOvers || '1 to 6',
    inningsBreakMinutes: matchConfig.inningsBreakMinutes || 15,
    matchDurationMinutes: matchConfig.matchDurationMinutes || 180,
    minOversForDLS: matchConfig.minOversForDLS || 5,
    pointsForWin: matchConfig.pointsForWin,
    pointsForTie: matchConfig.pointsForTie,
    pointsForLoss: matchConfig.pointsForLoss,
    superOver: matchConfig.superOver ?? true,
  }

  return (
    <MatchConfigurationForm initial={initial} status={setupState.stepStatus.matches}
      context="Setup step 3 of 7"
      onBack={() => navigate('/teams')}
      onSave={(config) => {
        saveMatchConfig(config)
        updateStepStatus('matches', 'Completed')
        navigate('/stadiums')
      }} />
  )
}

// Shared by the demo page above and the live page (LiveSchedulingConfiguration).
// In the live version numbers are kept as typed strings and converted when saving.
export function MatchConfigurationForm({ initial, status, context, toolbar, onSave, onBack, live = false, saving, feedback, fieldErrors }) {
  const [config, setConfig] = useState(initial)
  // The live form checks the same rules as the server before saving; the demo keeps its old behaviour.
  const validation = useValidation(config, live ? matchConfigurationRules : null, fieldErrors)
  const { errors } = validation

  // Updates one field. Demo values are stored as numbers, live values as text.
  function setNumber(key, value) {
    setConfig({ ...config, [key]: live ? value : Number(value) })
  }

  return (
    <>
      <PageHeader context={context} title="Match rules"
        description="Playing conditions and the points system used for every match in this tournament."
        actions={status && <StatusBadge status={status === 'Completed' ? 'Saved' : status} />} />

      {toolbar && <div className="page-toolbar">{toolbar}</div>}

      <form className="panel" noValidate={live} onSubmit={(event) => { event.preventDefault(); if (validation.check()) onSave(config) }}>
        <fieldset disabled={saving}>
          <div className="form-section">
            <div className="form-section-intro">
              <h3>Format and overs</h3>
              <p>The match format and how many overs each side and each bowler may bowl.</p>
            </div>
            <div className="form-grid">
              <Field label="Match format" error={errors.format}>
                <select required={live} value={config.format} onChange={(event) => setConfig({ ...config, format: event.target.value })}>
                  {live && <option value="" disabled>Select a format</option>}
                  {live && config.format && !['T20', 'OneDay', 'T10'].includes(config.format) && <option>{config.format}</option>}
                  <option value="T20">T20 (20 overs)</option>
                  <option value="OneDay">One Day (50 overs)</option>
                  <option value="T10">T10 (10 overs)</option>
                </select>
              </Field>
              <Field label="Overs per innings" error={errors.oversPerInnings}>
                <input type="number" min="1" required value={config.oversPerInnings} onChange={(event) => setNumber('oversPerInnings', event.target.value)} />
              </Field>
              <Field label="Most overs per bowler" error={errors.maxBowlerOvers}>
                <input type="number" min="1" required value={config.maxBowlerOvers} onChange={(event) => setNumber('maxBowlerOvers', event.target.value)} />
              </Field>
              <Field label="Powerplay" error={errors.powerplayOvers} hint="A number of overs, or a range such as 1 to 6">
                <input value={config.powerplayOvers} onChange={(event) => setConfig({ ...config, powerplayOvers: event.target.value })} />
              </Field>
            </div>
          </div>

          <div className="form-section">
            <div className="form-section-intro">
              <h3>Timing</h3>
              <p>The scheduler reserves this much time for each match when placing fixtures.</p>
            </div>
            <div className="form-grid">
              <Field label="Innings break (minutes)" error={errors.inningsBreakMinutes}>
                <input type="number" min="0" required={live} value={config.inningsBreakMinutes} onChange={(event) => setNumber('inningsBreakMinutes', event.target.value)} />
              </Field>
              <Field label="Time per match (minutes)" error={errors.matchDurationMinutes} hint="Including the innings break">
                <input type="number" min="1" required={live} value={config.matchDurationMinutes} onChange={(event) => setNumber('matchDurationMinutes', event.target.value)} />
              </Field>
            </div>
          </div>

          <div className="form-section">
            <div className="form-section-intro">
              <h3>Points and rain rules</h3>
              <p>Points awarded for each result, which build the standings table.</p>
            </div>
            <div className="form-grid-3">
              <Field label="Win" error={errors.pointsForWin}>
                <input type="number" min="0" step={live ? 0.01 : undefined} required={live} value={config.pointsForWin} onChange={(event) => setNumber('pointsForWin', event.target.value)} />
              </Field>
              <Field label="Tie or no result" error={errors.pointsForTie}>
                <input type="number" min="0" step={live ? 0.01 : undefined} required={live} value={config.pointsForTie} onChange={(event) => setNumber('pointsForTie', event.target.value)} />
              </Field>
              <Field label="Loss" error={errors.pointsForLoss}>
                <input type="number" min="0" step={live ? 0.01 : undefined} required={live} value={config.pointsForLoss} onChange={(event) => setNumber('pointsForLoss', event.target.value)} />
              </Field>
              <Field label="Minimum overs for DLS" error={errors.minOversForDLS} hint="Leave empty if not used">
                <input type="number" min="1" value={config.minOversForDLS} onChange={(event) => setNumber('minOversForDLS', event.target.value)} />
              </Field>
              {live && (
                <div className="field form-wide">
                  <label className="checkbox-inline">
                    <input type="checkbox" checked={config.superOver} onChange={(event) => setConfig({ ...config, superOver: event.target.checked })} />
                    Decide tied matches with a super over
                  </label>
                </div>
              )}
            </div>
          </div>
        </fieldset>

        <ValidationSummary errors={validation.problems} />
        {feedback && <div className="form-notice">{feedback}</div>}

        <div className="form-footer">
          <button className="btn btn-ghost" type="button" onClick={onBack}><ChevronLeft size={16} /> Teams</button>
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save and continue to stadiums'}
          </button>
        </div>
      </form>
    </>
  )
}
