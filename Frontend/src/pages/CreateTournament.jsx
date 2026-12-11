import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, CircleHelp } from 'lucide-react'
import { createTournament as createLiveTournament } from '../api/tournaments'
import ReviewRow from '../components/ReviewRow'
import { useTournamentSetup } from '../context/TournamentSetupContext'

const workflowSteps = [
  'Tournament details',
  'Register teams',
  'Choose format',
  'Add grounds',
  'Add officials',
  'Scheduling preferences',
  'Review',
]

const splitNames = (value) => value.split('\n').map((name) => name.trim()).filter(Boolean)

export function DemoCreateTournamentPage() {
  const { createTournament, teams, activeTournament } = useTournamentSetup()
  return (
    <CreateTournamentPage
      createDemoTournament={createTournament}
      teamNames={teams.filter((team) => team.tournamentId === activeTournament?.id).map((team) => team.name).join('\n')}
    />
  )
}

export default function CreateTournamentPage({ createDemoTournament, teamNames = '' }) {
  const navigate = useNavigate()
  const demo = Boolean(createDemoTournament)
  const steps = demo ? workflowSteps.map((_, index) => index) : [0, 2, 6]
  const [stepIndex, setStepIndex] = useState(0)
  const step = steps[stepIndex]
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

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const invalidDates = form.startDate && form.endDate && form.endDate < form.startDate
  const complete = async () => {
    if (submitting.current || !form.name.trim() || invalidDates) return
    submitting.current = true
    setSaving(true)
    setError('')
    try {
      if (demo) {
        const tournamentId = createDemoTournament({
          ...form,
          name: form.name.trim(),
          teams: splitNames(form.teams),
          stadiums: splitNames(form.stadiums),
          officials: splitNames(form.officials),
        })
        navigate(`/teams?tournament=${tournamentId}`)
      } else {
        const tournament = await createLiveTournament({
          ...form,
          category: form.format,
        })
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
    <div className="workspace-page create-workspace">
      <div className="page-intro">
        <span className="eyebrow">TOURNAMENT SETUP</span>
        <h1>Create your tournament</h1>
        <p>Build a cricket tournament setup one step at a time.</p>
      </div>
      {demo && <div className="demo-notice"><CircleHelp size={16} /><span>Demonstration mode: tournament and registration data are saved in this browser.</span></div>}
      <div className="wizard-layout">
        <nav className="wizard-steps" aria-label="Tournament setup progress">
          {steps.map((stepId, index) => (
            <button type="button" className={`wizard-step ${stepIndex === index ? 'current' : ''} ${stepIndex > index ? 'complete' : ''}`} key={stepId} onClick={() => setStepIndex(index)} disabled={saving || index > stepIndex} aria-current={stepIndex === index ? 'step' : undefined}>
              <span>{stepIndex > index ? <Check size={13} /> : index + 1}</span>{workflowSteps[stepId]}
            </button>
          ))}
        </nav>
        <section className="wizard-card">
          <div className="wizard-card-heading">
            <div><span className="panel-kicker">STEP {stepIndex + 1} OF {steps.length}</span><h2>{workflowSteps[step]}</h2></div>
            <span className="muted">{Math.round(((stepIndex + 1) / steps.length) * 100)}% complete</span>
          </div>
          <div className="wizard-fields">
            {step === 0 && <>
              <label>Tournament name<input value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="e.g. City Cricket Cup 2026" required autoFocus /></label>
              <label>Host organization<input value={form.hostInstitution} onChange={(event) => update('hostInstitution', event.target.value)} placeholder="Club, school or association" /></label>
              <div className="form-grid">
                <label>Start date<input type="date" value={form.startDate} onChange={(event) => update('startDate', event.target.value)} /></label>
                <label>End date<input type="date" value={form.endDate} onChange={(event) => update('endDate', event.target.value)} min={form.startDate || undefined} /></label>
              </div>
              {invalidDates && <p className="form-message" role="alert">End date must be on or after the start date.</p>}
            </>}
            {step === 1 && <><label>Team names, one per line<textarea rows="7" value={form.teams} onChange={(event) => update('teams', event.target.value)} placeholder={'Riverside CC\nNorthside XI\nValley Cricket Club'} /></label><p className="field-note">Team registration and roster management are available on the Teams page. This list is a setup note only.</p></>}
            {step === 2 && <><label>Tournament format<select value={form.format} onChange={(event) => update('format', event.target.value)}><option>T20 Round Robin</option><option>50-Over Round Robin</option></select></label>{demo && <p className="field-note">The local sample fixture generator supports round-robin formats. Configure overs and points in Match Configuration.</p>}</>}
            {step === 3 && <><label>Grounds to consider<textarea rows="5" value={form.stadiums} onChange={(event) => update('stadiums', event.target.value)} placeholder="Add ground names or manage them on the Stadiums page" /></label><Link className="text-link" to="/stadiums">Open stadium management <ArrowUpRight size={15} /></Link></>}
            {step === 4 && <><label>Officials to consider<textarea rows="5" value={form.officials} onChange={(event) => update('officials', event.target.value)} placeholder="Add umpire or match-official names" /></label><Link className="text-link" to="/officials">Open officials management <ArrowUpRight size={15} /></Link></>}
            {step === 5 && <><div className="form-grid"><label>Match duration (hours)<input type="number" min="1" max="12" value={form.matchDuration} onChange={(event) => update('matchDuration', event.target.value)} /></label><label>Minimum recovery (hours)<input type="number" min="0" max="168" value={form.recoveryHours} onChange={(event) => update('recoveryHours', event.target.value)} /></label></div><p className="demo-notice"><CircleHelp size={16} /> These preferences are captured for planning only; the current frontend has no allocation or constraint-validation API.</p></>}
            {step === 6 && <div className="review-list">
              <ReviewRow label="Tournament" value={form.name || 'Not provided'} />
              <ReviewRow label="Host" value={form.hostInstitution || 'Not provided'} />
              <ReviewRow label="Dates" value={form.startDate && form.endDate ? `${form.startDate} — ${form.endDate}` : 'Not provided'} />
              {demo && <ReviewRow label="Teams" value={form.teams.split('\n').filter(Boolean).length ? `${form.teams.split('\n').filter(Boolean).length} listed` : 'None listed'} />}
              <ReviewRow label="Format" value={form.format} />
              {demo && <ReviewRow label="Grounds / officials" value={`${form.stadiums.split('\n').filter(Boolean).length} / ${form.officials.split('\n').filter(Boolean).length} listed`} />}
              {!demo && <p className="field-note">Save the tournament before registering teams, grounds and officials.</p>}
            </div>}
          </div>
          {error && <p className="form-message" role="alert">{error}</p>}
          <div className="wizard-actions">
            <button className="button button-quiet" type="button" disabled={saving} onClick={() => stepIndex === 0 ? navigate('/') : setStepIndex(stepIndex - 1)}><ChevronLeft size={16} /> {stepIndex === 0 ? 'Cancel' : 'Back'}</button>
            {stepIndex < steps.length - 1
              ? <button className="button button-primary" type="button" onClick={() => setStepIndex(stepIndex + 1)} disabled={step === 0 && (!form.name.trim() || Boolean(invalidDates))}>Continue <ChevronRight size={16} /></button>
              : <button className="button button-primary" type="button" onClick={complete} disabled={saving || !form.name.trim()}>{saving ? 'Saving…' : 'Finish setup'} <Check size={16} /></button>}
          </div>
        </section>
      </div>
    </div>
  )
}
