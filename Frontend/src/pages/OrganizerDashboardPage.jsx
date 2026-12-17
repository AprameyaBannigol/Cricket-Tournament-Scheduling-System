import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, RefreshCw, Trophy } from 'lucide-react'
import { organizerApi } from '../api/organizer'
import { scheduleWorkspacePath as scoped } from '../api/schedules'
import SchedulingIssues from '../components/SchedulingIssues'
import {
  Badge, EmptyState, LoadingState, Notice, PageHeader, Panel, ProgressBar, ScoreCell, Scoreboard,
} from '../components/ui'
import { formatDateRange, formatDateTime, plural } from '../utils/format'

// Links for one tournament, grouped by the stage of the tournament they belong to.
function TournamentLinks({ id }) {
  const groups = [
    { title: 'Set up', links: [
      ['Teams', scoped('/teams', id)], ['Stadiums', scoped('/stadiums', id)], ['Officials', scoped('/officials', id)],
      ['Match rules', scoped('/setup/match-config', id)], ['Availability', scoped('/availability', id)],
      ['Constraints', scoped('/setup/constraints', id)], ['Travel times', scoped('/setup/travel-times', id)],
    ] },
    { title: 'Schedule', links: [
      ['Generate schedule', scoped('/schedule/generate', id)], ['Fixtures', scoped('/schedule', id)],
      ['Saved versions', scoped('/versions', id)],
    ] },
    { title: 'Results', links: [
      ['Match results', scoped('/results', id)], ['Standings', scoped('/standings', id)], ['Analytics', scoped('/analytics', id)],
    ] },
  ]
  return (
    <div className="link-columns">
      {groups.map((group) => (
        <div key={group.title}>
          <h4>{group.title}</h4>
          <ul className="link-list">
            {group.links.map(([label, to]) => <li key={label}><Link to={to}>{label} <ArrowRight size={14} /></Link></li>)}
          </ul>
        </div>
      ))}
    </div>
  )
}

function TournamentSheet({ tournament }) {
  const id = tournament.tournamentId
  const progress = Math.max(0, Math.min(100, Number(tournament.completionPercentage) || 0))
  const latest = tournament.latestScheduleVersion

  return (
    <Panel className="tournament-sheet"
      title={tournament.name}
      subtitle={formatDateRange(tournament.startDate, tournament.endDate)}
      actions={<>
        <Badge tone={tournament.schedulingReady ? 'success' : 'warning'}>
          {tournament.schedulingReady ? 'Ready to schedule' : 'Setup needed'}
        </Badge>
        <Link className="btn btn-secondary btn-sm" to={`/tournaments/${id}/edit`}>Edit details</Link>
      </>}>
      <div className="sheet-grid">
        <div className="stack">
          <div className="counts">
            <div className="count"><strong>{tournament.teams.length}</strong><span>Teams</span></div>
            <div className="count"><strong>{tournament.stadiums.length}</strong><span>Stadiums</span></div>
            <div className="count"><strong>{tournament.officials.length}</strong><span>Officials</span></div>
            <div className="count"><strong>{tournament.totalScheduledFixtures}</strong><span>Fixtures</span></div>
            <div className="count"><strong>{tournament.completedMatches}</strong><span>Played</span></div>
            <div className="count"><strong>{tournament.upcomingMatches}</strong><span>Upcoming</span></div>
          </div>

          <div>
            <div className="row-between small"><strong>Matches completed</strong><span className="num">{progress.toFixed(0)}%</span></div>
            <div className="mt-sm"><ProgressBar value={progress} label="Tournament completion" /></div>
          </div>

          {!tournament.schedulingReady && tournament.readinessIssues?.length > 0 && (
            <Notice tone="warning">
              Fix these before generating a schedule:
              <SchedulingIssues issues={tournament.readinessIssues} tournamentId={id} />
            </Notice>
          )}

          <div className="small">
            <strong>Latest saved schedule</strong>
            <p className="muted">
              {latest
                ? <>{latest.versionName}, {plural(latest.matchCount, 'fixture')}, saved {formatDateTime(latest.createdAt)}. <Link className="text-link" to={scoped('/versions', id)}>All versions</Link></>
                : 'No schedule saved yet.'}
            </p>
          </div>
        </div>

        <TournamentLinks id={id} />
      </div>
    </Panel>
  )
}

export default function OrganizerDashboardPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (signal) => {
    setLoading(true)
    setError('')
    try {
      setData(await organizerApi.dashboard(signal))
    } catch (requestError) {
      if (!signal?.aborted) setError(requestError.message || 'Could not load your tournaments.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  const tournaments = data?.tournaments ?? []
  const sum = (field) => tournaments.reduce((total, item) => total + (Number(item[field]) || 0), 0)

  return (
    <>
      <PageHeader
        title="Organizer dashboard"
        description="The tournaments you run, what still needs setting up, and how far each one has got."
        actions={<>
          <button className="btn btn-secondary" type="button" disabled={loading} onClick={() => load()}>
            <RefreshCw size={15} /> {loading && data ? 'Refreshing…' : 'Refresh'}
          </button>
          <Link className="btn btn-primary" to="/tournaments/create">Create tournament</Link>
        </>}
      />

      {loading && !data && <LoadingState message="Loading your tournaments…" />}

      {error && (
        <Panel>
          <EmptyState title="Could not load your tournaments"
            actions={<button className="btn btn-secondary" type="button" onClick={() => load()}>Try again</button>}>
            {error}
          </EmptyState>
        </Panel>
      )}

      {data && !error && tournaments.length === 0 && (
        <Panel>
          <EmptyState icon={Trophy} title="No tournaments assigned to you"
            actions={<Link className="btn btn-primary" to="/tournaments/create">Create a tournament</Link>}>
            Create one, or ask an administrator to assign you to an existing tournament.
          </EmptyState>
        </Panel>
      )}

      {tournaments.length > 0 && (
        <div className="stack">
          <Scoreboard label="Across your tournaments">
            <ScoreCell value={tournaments.length} label="Tournaments" />
            <ScoreCell value={tournaments.reduce((total, item) => total + item.teams.length, 0)} label="Teams" />
            <ScoreCell value={sum('totalScheduledFixtures')} label="Fixtures" />
            <ScoreCell value={sum('completedMatches')} label="Matches played" />
          </Scoreboard>
          {tournaments.map((tournament) => <TournamentSheet key={tournament.tournamentId} tournament={tournament} />)}
        </div>
      )}
    </>
  )
}
