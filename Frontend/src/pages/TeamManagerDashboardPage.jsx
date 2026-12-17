import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, Users } from 'lucide-react'
import { teamManagerApi } from '../api/teamManager'
import { scheduleWorkspacePath as scoped } from '../api/schedules'
import {
  Badge, EmptyState, LoadingState, PageHeader, Panel, ScoreCell, Scoreboard, StatusBadge,
} from '../components/ui'
import { formatDateRange, formatDateTime, humanize } from '../utils/format'

function isUpcoming(match) {
  return !match.result && match.startTime && new Date(match.startTime).getTime() > Date.now()
}

// Abandoned and no-result matches may have no score for one or both teams.
function scoreLine(result) {
  const side = (score, wickets, overs) => score == null ? '–' : `${score}/${wickets} (${overs})`
  if (result.team1Score == null && result.team2Score == null) return ''
  return `${side(result.team1Score, result.team1Wickets, result.team1Overs)} v ${side(result.team2Score, result.team2Wickets, result.team2Overs)}`
}

function TeamSheet({ team }) {
  const record = team.performance
  // Unplayed matches first (in date order), then results.
  const fixtures = [...team.matches].sort((a, b) => {
    if (Boolean(a.result) !== Boolean(b.result)) return a.result ? 1 : -1
    return String(a.startTime).localeCompare(String(b.startTime))
  })

  return (
    <Panel className="tournament-sheet" flush
      title={team.teamName}
      subtitle={`${team.tournamentName}, ${formatDateRange(team.tournamentStartDate, team.tournamentEndDate)}`}
      actions={<>
        {team.status && <StatusBadge status={team.status} />}
        <Link className="btn btn-secondary btn-sm" to={scoped('/teams', team.tournamentId)}>Team details</Link>
      </>}>
      <div className="panel-body stack">
        {(team.captain || team.coach) && (
          <p className="muted small">
            {team.captain && <>Captain <strong>{team.captain}</strong></>}
            {team.captain && team.coach && ', '}
            {team.coach && <>coach <strong>{team.coach}</strong></>}
          </p>
        )}
        <div className="record-line">
          <span><b>{record?.played ?? 0}</b>played</span>
          <span><b>{record?.won ?? 0}</b>won</span>
          <span><b>{record?.lost ?? 0}</b>lost</span>
          <span><b>{record?.points ?? 0}</b>points</span>
          <span><b>{record?.netRunRate ?? '—'}</b>net run rate</span>
        </div>
      </div>

      {fixtures.length === 0 ? (
        <EmptyState title="No fixtures yet">Fixtures appear here once the organizer saves a schedule.</EmptyState>
      ) : (
        <div className="table-wrap">
          <table className="table table-stack">
            <thead><tr><th>Match</th><th>When</th><th>Ground</th><th>Result</th></tr></thead>
            <tbody>
              {fixtures.map((match) => (
                <tr key={match.fixtureId}>
                  <td><span className="cell-main">{match.team1} v {match.team2}</span></td>
                  <td data-label="When" className="num">{formatDateTime(match.startTime)}</td>
                  <td data-label="Ground">{match.stadium || 'Not set'}</td>
                  <td data-label="Result">
                    {match.result
                      ? <>{humanize(match.result.resultType)}<span className="cell-sub num">{scoreLine(match.result)}</span></>
                      : <Badge tone={isUpcoming(match) ? 'info' : 'warning'}>{isUpcoming(match) ? 'Upcoming' : 'Result pending'}</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="panel-footer">
        <span className="muted small">For the whole tournament:</span>
        <div className="row">
          <Link className="text-link" to={scoped('/results', team.tournamentId)}>Results</Link>
          <Link className="text-link" to={scoped('/standings', team.tournamentId)}>Standings</Link>
          <Link className="text-link" to={scoped('/analytics', team.tournamentId)}>Analytics</Link>
        </div>
      </div>
    </Panel>
  )
}

export default function TeamManagerDashboardPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (signal) => {
    setLoading(true)
    setError('')
    try {
      setData(await teamManagerApi.dashboard(signal))
    } catch (requestError) {
      if (!signal?.aborted) setError(requestError.message || 'Could not load your teams.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  const teams = data?.teams ?? []
  const allMatches = teams.flatMap((team) => team.matches)

  return (
    <>
      <PageHeader
        title="Team manager dashboard"
        description="Your teams, their next fixtures and their results so far."
        actions={
          <button className="btn btn-secondary" type="button" disabled={loading} onClick={() => load()}>
            <RefreshCw size={15} /> {loading && data ? 'Refreshing…' : 'Refresh'}
          </button>
        }
      />

      {loading && !data && <LoadingState message="Loading your teams…" />}

      {error && (
        <Panel>
          <EmptyState title="Could not load your teams"
            actions={<button className="btn btn-secondary" type="button" onClick={() => load()}>Try again</button>}>
            {error}
          </EmptyState>
        </Panel>
      )}

      {data && !error && teams.length === 0 && (
        <Panel>
          <EmptyState icon={Users} title="No team assigned to you yet">
            Ask an administrator to assign your account to a team.
          </EmptyState>
        </Panel>
      )}

      {teams.length > 0 && (
        <div className="stack">
          <Scoreboard label="Your teams">
            <ScoreCell value={teams.length} label="Teams" />
            <ScoreCell value={new Set(teams.map((team) => team.tournamentId)).size} label="Tournaments" />
            <ScoreCell value={allMatches.filter(isUpcoming).length} label="Upcoming" />
            <ScoreCell value={allMatches.filter((match) => match.result).length} label="Played" />
          </Scoreboard>
          {teams.map((team) => <TeamSheet key={team.teamId} team={team} />)}
        </div>
      )}
    </>
  )
}
