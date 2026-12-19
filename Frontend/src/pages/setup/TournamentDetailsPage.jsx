import { useCallback, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { getTournament, updateTournament as updateLiveTournament } from '../../api/tournaments'
import { useApiResource } from '../../api/useApiResource'
import TournamentRequestStatus from '../../components/TournamentRequestStatus'
import { Field, Notice, PageHeader, StatusBadge } from '../../components/ui'
import { serverFieldErrors } from '../../utils/validation'
import { useTournamentSetup } from '../../context/TournamentSetupContext'

// [value saved, label shown]
const demoCategories = [
  ['Inter-Collegiate T20', 'Inter-collegiate T20 (20 overs)'],
  ['University One-Day Cup', 'University one-day cup (50 overs)'],
  ['Zonal Leather Ball League', 'Zonal leather-ball league'],
  ['Inter-Departmental Knockout', 'Inter-departmental knockout'],
]
const liveCategories = [
  ['T20 Round Robin', 'T20 round robin'],
  ['50-Over Round Robin', '50-over round robin'],
  ...demoCategories,
]
const matchBalls = [
  ['White Kookaburra (Leather)', 'White Kookaburra (leather, day/night)'],
  ['Red SG Club (Leather)', 'Red SG Club (leather, day matches)'],
  ['Pink Kookaburra (Day/Night)', 'Pink Kookaburra (day/night)'],
]

// Demo setup step 1.
export default function TournamentDetailsPage() {
  const navigate = useNavigate()
  const { setupState, updateTournament, updateStepStatus } = useTournamentSetup()

  function save(form) {
    updateTournament(form)
    updateStepStatus('details', 'Completed')
    navigate('/teams')
  }

  return (
    <TournamentDetailsForm demo tournament={setupState.tournament} status={setupState.stepStatus.details}
      onSave={save} onBack={() => navigate('/dashboard')} backLabel="Dashboard" submitLabel="Save and continue to teams" />
  )
}

// Live: /tournaments/:id/edit
export function EditTournamentPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const load = useCallback((signal) => getTournament(id, signal), [id])
  const request = useApiResource(load)

  if (!request.data) return <TournamentRequestStatus {...request} />

  const tournament = request.data
  return (
    <TournamentDetailsForm key={tournament.id} tournament={tournament}
      onSave={async (form) => {
        // `form` still contains statusCode, so the current status is sent back unchanged.
        const saved = await updateLiveTournament(tournament.id, form)
        navigate(`/tournaments/${saved.id}`, { replace: true })
      }}
      onBack={() => navigate(`/tournaments/${tournament.id}`)} backLabel="Back" submitLabel="Save changes" />
  )
}

function TournamentDetailsForm({ demo = false, tournament, status, onSave, onBack, backLabel, submitLabel }) {
  const [form, setForm] = useState(tournament)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const submitting = useRef(false)
  const categories = demo ? demoCategories : liveCategories
  const invalidDates = Boolean(form.startDate && form.endDate && form.endDate < form.startDate)
  const missingDates = !form.startDate || !form.endDate

  function set(key, value) {
    setForm({ ...form, [key]: value })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting.current || !form.name.trim() || missingDates || invalidDates) return
    submitting.current = true
    setSaving(true)
    setError('')
    setFieldErrors({})
    try {
      await onSave(form)
    } catch (requestError) {
      setFieldErrors(serverFieldErrors(requestError))
      setError(requestError.status === 404 ? 'This tournament no longer exists.' : requestError.message)
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader
        context={demo ? 'Setup step 1 of 7' : tournament.name}
        title={demo ? 'Tournament details' : 'Edit tournament'}
        description="The basics shown on the tournament page and used for scheduling dates."
        actions={status && <StatusBadge status={status === 'Completed' ? 'Saved' : status} />}
      />

      <form className="panel" onSubmit={handleSubmit}>
        <fieldset disabled={saving}>
          <div className="form-section">
            <div className="form-section-intro">
              <h3>Name and host</h3>
              <p>How the tournament appears in lists and on its page.</p>
            </div>
            <div className="form-grid">
              <Field label="Tournament name" error={fieldErrors.name} className="form-wide">
                <input required maxLength={255} value={form.name} onChange={(event) => set('name', event.target.value)} />
              </Field>
              <Field label="Host institution" error={fieldErrors.hostInstitution} className="form-wide">
                <input required={demo} maxLength={255} value={form.hostInstitution} onChange={(event) => set('hostInstitution', event.target.value)} />
              </Field>
              <Field label="Edition" error={fieldErrors.edition} hint="e.g. Season 12">
                <input required={demo} maxLength={255} value={form.edition} onChange={(event) => set('edition', event.target.value)} />
              </Field>
              {!demo && (
                <Field label="Season" error={fieldErrors.season} hint="e.g. 2026 Spring">
                  <input maxLength={255} value={form.season} onChange={(event) => set('season', event.target.value)} />
                </Field>
              )}
            </div>
          </div>

          <div className="form-section">
            <div className="form-section-intro">
              <h3>Dates</h3>
              <p>Fixtures can only be scheduled between these dates.</p>
            </div>
            <div className="form-grid">
              <Field label="Start date" error={fieldErrors.startDate}>
                <input type="date" required value={form.startDate} onChange={(event) => set('startDate', event.target.value)} />
              </Field>
              <Field label="End date" error={invalidDates ? 'The end date must be on or after the start date.' : fieldErrors.endDate}>
                <input type="date" required min={form.startDate} value={form.endDate} onChange={(event) => set('endDate', event.target.value)} />
              </Field>
            </div>
          </div>

          <div className="form-section">
            <div className="form-section-intro">
              <h3>Competition</h3>
              <p>The competition type and the match ball being used.</p>
            </div>
            <div className="form-grid">
              <Field label="Category">
                <select value={form.category} onChange={(event) => set('category', event.target.value)}>
                  {!demo && <option value="">Not set</option>}
                  {!demo && tournament.category && !categories.some(([value]) => value === tournament.category) && (
                    <option value={tournament.category}>{tournament.category}</option>
                  )}
                  {categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </Field>
              <Field label="Match ball">
                <select value={form.ballType} onChange={(event) => set('ballType', event.target.value)}>
                  {!demo && <option value="">Not set</option>}
                  {!demo && tournament.ballType && !matchBalls.some(([value]) => value === tournament.ballType) && (
                    <option value={tournament.ballType}>{tournament.ballType}</option>
                  )}
                  {matchBalls.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </Field>
            </div>
          </div>
        </fieldset>

        {error && <div className="form-notice"><Notice tone="error">{error}</Notice></div>}

        <div className="form-footer">
          <button className="btn btn-ghost" type="button" onClick={onBack} disabled={saving}><ChevronLeft size={16} /> {backLabel}</button>
          <button className="btn btn-primary" type="submit" disabled={saving || !form.name.trim() || missingDates || invalidDates}>
            {saving ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </>
  )
}
