import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { createTournament as createLiveTournament } from '../api/tournaments'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import { Field, Notice, PageHeader } from '../components/ui'
import { formatDateRange } from '../utils/format'

const stepTitles = [
  'Tournament details',
  'Teams',
  'Format',
  'Grounds',
  'Officials',
  'Scheduling preferences',
  'Review',
]

// Splits a textarea with one name per line into a list of names.
function namesFromLines(text) {
  return text.split('\n').map((name) => name.trim()).filter(Boolean)
}

export function DemoCreateTournamentPage() {
  const { createTournament, teams, activeTournament } = useTournamentSetup()
  const currentTeamNames = teams
    .filter((team) => team.tournamentId === activeTournament?.id)
    .map((team) => team.name)
    .join('\n')
  return <CreateTournamentPage createDemoTournament={createTournament} teamNames={currentTeamNames} />
}

// In the demo all seven steps are shown. The live server only stores details and format,
// so the live wizard uses steps 1, 3 and 7; teams, grounds and officials are added afterwards.
export default function CreateTournamentPage({ createDemoTournament, teamNames = '' }) {
  const navigate = useNavigate()
  const demo = Boolean(createDemoTournament)
  const steps = demo ? [0, 1, 2, 3, 4, 5, 6] : [0, 2, 6]
  const [stepIndex, setStepIndex] = useState(0)
  const step = steps[stepIndex]
  const isLastStep = stepIndex === steps.length - 1
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const [form, setForm] = useState({
    name: '',
    hostInstitution: '',
    startDate: demo ? '2026-11-01' : '',
    endDate: demo ? '2026-11-18' : '',
    teams: teamNames,
    format: 'T20 Round Robin',
    stadiums: '',
    officials: '',
    matchDuration: 4,
    recoveryHours: 24,
  })

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const invalidDates = Boolean(form.startDate && form.endDate && form.endDate < form.startDate)
  // The saved tournament needs both dates (the database requires them).
  const missingDates = !form.startDate || !form.endDate
  const canContinue = step !== 0 || (form.name.trim() && !missingDates && !invalidDates)

  async function finish() {
    if (submitting.current || !form.name.trim() || missingDates || invalidDates) return
    submitting.current = true
    setSaving(true)
    setError('')
    try {
      if (demo) {
        const tournamentId = createDemoTournament({
          ...form,
          name: form.name.trim(),
          teams: namesFromLines(form.teams),
          stadiums: namesFromLines(form.stadiums),
          officials: namesFromLines(form.officials),
        })
        navigate(`/teams?tournament=${tournamentId}`)
      } else {
        // The backend stores the chosen format in its `category` field.
        const tournament = await createLiveTournament({ ...form, category: form.format })
        navigate(`/tournaments/${tournament.id}`, { replace: true })
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Create a tournament"
        description={demo
          ? 'Work through each step. Everything is saved in this browser.'
          : 'Start with the essentials. Teams, grounds and officials are added once the tournament exists.'}
      />

      <div className="wizard">
        <ol className="steps" aria-label="Setup steps">
          {steps.map((stepId, index) => {
            const done = index < stepIndex
            return (
              <li key={stepId}>
                <button type="button" className={`step ${done ? 'done' : ''} ${index === stepIndex ? 'current' : ''}`}
                  disabled={saving || index > stepIndex} onClick={() => setStepIndex(index)}
                  aria-current={index === stepIndex ? 'step' : undefined}>
                  <span className="step-number">{done ? <Check size={14} /> : index + 1}</span>
                  <span className="step-text">{stepTitles[stepId]}</span>
                </button>
              </li>
            )
          })}
        </ol>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="panel-subtitle">Step {stepIndex + 1} of {steps.length}</p>
              <h2 className="panel-title">{stepTitles[step]}</h2>
            </div>
          </div>

          <div className="panel-body stack">
            {step === 0 && (
              <>
                <Field label="Tournament name">
                  <input value={form.name} onChange={(event) => update('name', event.target.value)}
                    placeholder="e.g. Inter-College T20 Cup 2026" required autoFocus maxLength={255} />
                </Field>
                <Field label="Host organisation" hint="The college, club or association running it">
                  <input maxLength={255} value={form.hostInstitution} onChange={(event) => update('hostInstitution', event.target.value)} />
                </Field>
                <div className="form-grid">
                  <Field label="Start date" hint="Both dates are required">
                    <input type="date" required value={form.startDate} onChange={(event) => update('startDate', event.target.value)} />
                  </Field>
                  <Field label="End date" error={invalidDates ? 'The end date must be on or after the start date.' : ''}>
                    <input type="date" required value={form.endDate} min={form.startDate || undefined}
                      onChange={(event) => update('endDate', event.target.value)} />
                  </Field>
                </div>
              </>
            )}

            {step === 1 && (
              <Field label="Team names" hint="One per line. You can add squads and captains on the Teams page later.">
                <textarea rows="8" value={form.teams} onChange={(event) => update('teams', event.target.value)}
                  placeholder={'Riverside CC\nNorthside XI\nValley Cricket Club'} />
              </Field>
            )}

            {step === 2 && (
              <>
                <Field label="Tournament format">
                  <select value={form.format} onChange={(event) => update('format', event.target.value)}>
                    <option>T20 Round Robin</option>
                    <option>50-Over Round Robin</option>
                  </select>
                </Field>
                <p className="muted small">Overs per innings and the points system are set later under Match rules.</p>
              </>
            )}

            {step === 3 && (
              <Field label="Grounds" hint="One per line. Full ground details go on the Stadiums page.">
                <textarea rows="5" value={form.stadiums} onChange={(event) => update('stadiums', event.target.value)} />
              </Field>
            )}

            {step === 4 && (
              <Field label="Officials" hint="One umpire or referee per line.">
                <textarea rows="5" value={form.officials} onChange={(event) => update('officials', event.target.value)} />
              </Field>
            )}

            {step === 5 && (
              <div className="form-grid">
                <Field label="Match length (hours)">
                  <input type="number" min="1" max="12" value={form.matchDuration}
                    onChange={(event) => update('matchDuration', event.target.value)} />
                </Field>
                <Field label="Rest between a team's matches (hours)">
                  <input type="number" min="0" max="168" value={form.recoveryHours}
                    onChange={(event) => update('recoveryHours', event.target.value)} />
                </Field>
              </div>
            )}

            {step === 6 && (
              <>
                <dl className="facts">
                  <dt>Name</dt><dd>{form.name || 'Not entered'}</dd>
                  <dt>Host</dt><dd>{form.hostInstitution || 'Not entered'}</dd>
                  <dt>Dates</dt><dd>{formatDateRange(form.startDate, form.endDate)}</dd>
                  <dt>Format</dt><dd>{form.format}</dd>
                  {demo && <><dt>Teams</dt><dd>{namesFromLines(form.teams).length} listed</dd></>}
                  {demo && <><dt>Grounds</dt><dd>{namesFromLines(form.stadiums).length} listed</dd></>}
                  {demo && <><dt>Officials</dt><dd>{namesFromLines(form.officials).length} listed</dd></>}
                </dl>
                {!demo && <p className="muted small">After saving you will be taken to the tournament, where you can add teams, grounds and officials.</p>}
              </>
            )}

            {error && <Notice tone="error">{error}</Notice>}
          </div>

          <div className="form-footer">
            {stepIndex === 0
              ? <Link className="btn btn-ghost" to="/tournaments">Cancel</Link>
              : <button className="btn btn-ghost" type="button" disabled={saving} onClick={() => setStepIndex(stepIndex - 1)}>
                  <ChevronLeft size={16} /> Back
                </button>}
            {isLastStep
              ? <button className="btn btn-primary" type="button" onClick={finish} disabled={saving || !form.name.trim()}>
                  {saving ? 'Creating…' : 'Create tournament'}
                </button>
              : <button className="btn btn-primary" type="button" disabled={!canContinue} onClick={() => setStepIndex(stepIndex + 1)}>
                  Continue <ChevronRight size={16} />
                </button>}
          </div>
        </section>
      </div>
    </>
  )
}
