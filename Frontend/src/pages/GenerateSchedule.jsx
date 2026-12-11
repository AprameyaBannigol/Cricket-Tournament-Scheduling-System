import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, CircleHelp, MapPin, Shield, Users } from 'lucide-react'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import { isRoundRobin } from '../data/demoSchedule'

export default function GenerateSchedulePage() {
  const { tournaments: allTournaments, activeTournament, setActiveTournament, teams, stadiums, officials, availability, constraints, saveConstraints, generateSchedule } = useTournamentSetup()
  const [message, setMessage] = useState('')
  const [values, setValues] = useState({
    tournament: activeTournament?.id || '',
    start: activeTournament?.startDate || availability.startDate,
    end: activeTournament?.endDate || availability.endDate,
    duration: String(availability.matchDurationHours),
    rest: String(constraints.minimumRecoveryHours),
    travel: String(constraints.travelBufferHours),
  })
  const update = (key, value) => setValues((current) => ({ ...current, [key]: value }))
  const generate = (event) => {
    event.preventDefault()
    try {
      const count = generateSchedule(values.tournament, {
        startDate: values.start,
        endDate: values.end,
        duration: values.duration,
      })
      saveConstraints({
        ...constraints,
        minimumRecoveryHours: Number(values.rest),
        travelBufferHours: Number(values.travel),
      })
      setActiveTournament(values.tournament)
      setMessage(`Generated ${count} round-robin fixtures in local demo state. Venue, official and constraint assignments are illustrative, not backend-validated.`)
    } catch (error) {
      setMessage(error.message)
    }
  }
  const activeTeamCount = teams.filter((team) => team.tournamentId === values.tournament).length
  const selectedTournament = allTournaments.find((tournament) => tournament.id === values.tournament)
  const formatSupported = isRoundRobin(selectedTournament)
  const availableGroundCount = stadiums.filter((stadium) => stadium.availabilityStatus !== 'maintenance').length
  const availableOfficialCount = officials.filter((official) => official.available).length
  return (
    <div className="workspace-page">
      <div className="page-intro">
        <span className="eyebrow">SCHEDULING</span>
        <h1>Generate a schedule</h1>
        <p>Choose the inputs you want to use for fixture planning.</p>
      </div>
      <div className="demo-notice"><CircleHelp size={16} /><span><strong>Demonstration mode:</strong> fixtures are generated locally with a round-robin pairing rotation. Assignments are sample data; backend availability, recovery and travel checks are not represented.</span></div>
      <form className="content-panel scheduling-form" onSubmit={generate}>
        <div className="panel-heading"><div><span className="panel-kicker">PLANNING INPUTS</span><h2>Match and availability preferences</h2></div><span className="panel-tag">Not sent to server</span></div>
        <div className="form-grid">
          <label className="form-wide">Tournament<select required value={values.tournament} onChange={(event) => {
            const tournamentId = event.target.value
            const selected = allTournaments.find((tournament) => tournament.id === tournamentId)
            setValues((current) => ({ ...current, tournament: tournamentId, start: selected?.startDate || current.start, end: selected?.endDate || current.end }))
          }}><option value="">Select a tournament</option>{allTournaments.map((tournament) => <option key={tournament.id} value={tournament.id} disabled={!isRoundRobin(tournament)}>{tournament.name}{!isRoundRobin(tournament) ? ' · unsupported demo format' : ''}</option>)}</select></label>
          <label>Start date<input type="date" required value={values.start} onChange={(event) => update('start', event.target.value)} /></label>
          <label>End date<input type="date" required min={values.start || undefined} value={values.end} onChange={(event) => update('end', event.target.value)} /></label>
          <label>Match duration (hours)<input type="number" min="1" max="12" value={values.duration} onChange={(event) => update('duration', event.target.value)} /></label>
          <label>Minimum recovery (hours)<input type="number" min="0" max="168" value={values.rest} onChange={(event) => update('rest', event.target.value)} /></label>
          <label>Minimum travel buffer (hours)<input type="number" min="0" max="24" value={values.travel} onChange={(event) => update('travel', event.target.value)} /></label>
        </div>
        <div className="planning-checklist">
          <p>Availability to review</p>
          <Link to="/teams"><Users size={16} /> {activeTeamCount} registered teams <ArrowUpRight size={14} /></Link>
          <Link to="/stadiums"><MapPin size={16} /> {availableGroundCount} grounds marked available <ArrowUpRight size={14} /></Link>
          <Link to="/officials"><Shield size={16} /> {availableOfficialCount} available officials <ArrowUpRight size={14} /></Link>
        </div>
        <button className="button button-primary" type="submit" disabled={!formatSupported || activeTeamCount < 2 || availableGroundCount < 2 || availableOfficialCount < 2}>Generate sample schedule <ArrowRight size={16} /></button>
        {message && <p className="form-message" role="status">{message}</p>}
        {message.startsWith('Generated') && <Link className="text-link" to="/schedule">Open generated fixtures <ArrowRight size={16} /></Link>}
      </form>
    </div>
  )
}
