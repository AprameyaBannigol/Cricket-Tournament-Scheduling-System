import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleCheck, MapPin, ShieldCheck, Users } from 'lucide-react'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import { Badge, EmptyState, Field, Notice, PageHeader, Panel } from '../components/ui'
import { formatDate } from '../utils/format'

function isRoundRobin(tournament) {
  return Boolean(tournament?.format?.toLowerCase().includes('round robin'))
}

// Demo schedule generator: builds round-robin fixtures in the browser.
export function DemoGenerateSchedulePage() {
  const {
    tournaments, activeTournament, setActiveTournament, teams, stadiums, officials,
    availability, constraints, saveConstraints, generateSchedule,
  } = useTournamentSetup()
  const [message, setMessage] = useState(null)
  const [values, setValues] = useState({
    tournament: activeTournament?.id || '',
    start: activeTournament?.startDate || availability.startDate,
    end: activeTournament?.endDate || availability.endDate,
    duration: String(availability.matchDurationHours),
    rest: String(constraints.minimumRecoveryHours),
    travel: String(constraints.travelBufferHours),
  })

  function update(key, value) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  function chooseTournament(tournamentId) {
    const selected = tournaments.find((tournament) => tournament.id === tournamentId)
    setValues((current) => ({
      ...current,
      tournament: tournamentId,
      start: selected?.startDate || current.start,
      end: selected?.endDate || current.end,
    }))
    setMessage(null)
  }

  function handleGenerate(event) {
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
      setMessage({ tone: 'success', text: `Generated ${count} fixtures and saved them as a new schedule version.` })
    } catch (error) {
      setMessage({ tone: 'error', text: error.message })
    }
  }

  const selectedTournament = tournaments.find((tournament) => tournament.id === values.tournament)
  const teamCount = teams.filter((team) => team.tournamentId === values.tournament).length
  const groundCount = stadiums.filter((stadium) => stadium.availabilityStatus !== 'maintenance').length
  const officialCount = officials.filter((official) => official.available).length

  // Each requirement the demo generator checks before it can run.
  const checks = [
    { ok: isRoundRobin(selectedTournament), text: 'Round-robin format', link: '/setup/details', icon: CircleCheck },
    { ok: teamCount >= 2, text: `${teamCount} teams registered (2 needed)`, link: '/teams', icon: Users },
    { ok: groundCount >= 2, text: `${groundCount} grounds available (2 needed)`, link: '/stadiums', icon: MapPin },
    { ok: officialCount >= 2, text: `${officialCount} officials available (2 needed)`, link: '/officials', icon: ShieldCheck },
  ]
  const ready = checks.every((check) => check.ok)

  return (
    <>
      <PageHeader
        title="Generate a schedule"
        description="Creates a single round-robin, places each match on a ground and assigns two officials."
        actions={<Link className="btn btn-secondary" to="/versions">Schedule versions</Link>}
      />

      <div className="split">
        <form className="panel" onSubmit={handleGenerate}>
          <div className="panel-header"><h2 className="panel-title">Schedule settings</h2></div>
          <div className="panel-body form-grid">
            <Field label="Tournament" className="form-wide">
              <select required value={values.tournament} onChange={(event) => chooseTournament(event.target.value)}>
                <option value="">Select a tournament</option>
                {tournaments.map((tournament) => (
                  <option key={tournament.id} value={tournament.id} disabled={!isRoundRobin(tournament)}>
                    {tournament.name}{isRoundRobin(tournament) ? '' : ' (format not supported in the demo)'}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="First match day">
              <input type="date" required value={values.start} onChange={(event) => update('start', event.target.value)} />
            </Field>
            <Field label="Last match day">
              <input type="date" required min={values.start || undefined} value={values.end}
                onChange={(event) => update('end', event.target.value)} />
            </Field>
            <Field label="Match length (hours)">
              <input type="number" min="1" max="12" value={values.duration} onChange={(event) => update('duration', event.target.value)} />
            </Field>
            <Field label="Team rest (hours)">
              <input type="number" min="0" max="168" value={values.rest} onChange={(event) => update('rest', event.target.value)} />
            </Field>
            <Field label="Travel buffer (hours)">
              <input type="number" min="0" max="24" value={values.travel} onChange={(event) => update('travel', event.target.value)} />
            </Field>
          </div>
          <div className="form-footer">
            <span className="muted small">Saving replaces this tournament’s current fixtures.</span>
            <button className="btn btn-primary" type="submit" disabled={!ready}>Generate fixtures</button>
          </div>
        </form>

        <div className="stack">
          <Panel title="Before generating">
            <ul className="mini-list">
              {checks.map((check) => (
                <li key={check.text}>
                  <Link className="text-link" to={check.link}>{check.text}</Link>
                  <Badge tone={check.ok ? 'success' : 'warning'}>{check.ok ? 'Ready' : 'Needed'}</Badge>
                </li>
              ))}
            </ul>
          </Panel>
          {message && (
            <Notice tone={message.tone}>
              {message.text}{' '}
              {message.tone === 'success' && <Link to="/schedule">Open the fixtures</Link>}
            </Notice>
          )}
          <Notice tone="demo">The demo places matches by simple rotation. The live scheduler also checks availability windows, rest and travel.</Notice>
        </div>
      </div>
    </>
  )
}

// Demo conflict list. These conflicts are sample cases created with the demo schedule.
export function ConflictResolutionPage() {
  const { activeTournament, conflicts, matches, resolveConflict } = useTournamentSetup()
  const tournamentMatchIds = new Set(matches.filter((match) => match.tournamentId === activeTournament?.id).map((match) => match.id))
  const tournamentConflicts = conflicts.filter((conflict) => tournamentMatchIds.has(conflict.matchId))
  const open = tournamentConflicts.filter((conflict) => !conflict.resolved)
  const resolved = tournamentConflicts.filter((conflict) => conflict.resolved)

  return (
    <>
      <PageHeader
        context={activeTournament?.name}
        title="Schedule conflicts"
        description="Fixtures that clash with a ground booking or an official’s availability."
        actions={<Link className="btn btn-secondary" to="/schedule">View fixtures</Link>}
      />

      <div className="stack">
        <Panel title={open.length ? `${open.length} to resolve` : 'Nothing to resolve'} flush>
          {open.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No open conflicts">
              Every fixture has a free ground and available officials.
            </EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table table-stack">
                <thead><tr><th>Problem</th><th>Match</th><th>Severity</th><th><span className="sr-only">Action</span></th></tr></thead>
                <tbody>
                  {open.map((conflict) => {
                    const match = matches.find((item) => item.id === conflict.matchId)
                    return (
                      <tr key={conflict.id}>
                        <td>
                          <span className="cell-main">{conflict.type}</span>
                          <span className="cell-sub">{conflict.message}</span>
                          <span className="cell-sub">Suggested: {conflict.suggestion}</span>
                        </td>
                        <td data-label="Match">
                          {match
                            ? <>{match.teamA} v {match.teamB}<span className="cell-sub">{formatDate(match.date)}, {match.time}</span></>
                            : <span className="muted">No longer scheduled</span>}
                        </td>
                        <td data-label="Severity"><Badge tone={conflict.severity === 'High' ? 'danger' : 'warning'}>{conflict.severity}</Badge></td>
                        <td className="actions">
                          <button className="btn btn-primary btn-sm" type="button" disabled={!match}
                            onClick={() => resolveConflict(conflict.id)}>Apply suggestion</button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {resolved.length > 0 && (
          <Panel title="Resolved">
            <ul className="mini-list">
              {resolved.map((conflict) => (
                <li key={conflict.id}><strong>{conflict.type}</strong><span className="muted">{conflict.resolution}</span></li>
              ))}
            </ul>
          </Panel>
        )}

        <Notice tone="demo">
          These are sample conflicts. Applying a suggestion updates the fixture in the demo schedule.{' '}
          <Link className="text-link" to="/results">Enter results</Link>
        </Notice>
      </div>
    </>
  )
}
