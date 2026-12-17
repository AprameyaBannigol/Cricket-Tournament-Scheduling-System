import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, Trophy } from 'lucide-react'
import { listTournaments } from '../api/tournaments'
import { matchResultsApi } from '../api/matchResults'
import { statisticsApi } from '../api/statistics'
import { scheduleWorkspacePath as scoped } from '../api/schedules'
import { Badge, EmptyState, LoadingState, Notice, PageHeader, Panel, ScoreCell, Scoreboard } from '../components/ui'
import { formatDateRange, formatDateTime, humanize } from '../utils/format'

function TournamentCard({ item }) {
  const { tournament, matches, standings } = item
  const played = matches?.filter((match) => match.result) ?? []
  const recent = [...played].sort((a, b) => String(b.startTime).localeCompare(String(a.startTime))).slice(0, 4)
  const leader = standings?.[0]

  return (
    <Panel className="tournament-sheet"
      title={tournament.name}
      subtitle={formatDateRange(tournament.startDate, tournament.endDate)}
      actions={<Link className="btn btn-secondary btn-sm" to={`/tournaments/${tournament.id}`}>Details</Link>}>
      <div className="sheet-grid">
        <div className="stack">
          <div className="counts">
            <div className="count"><strong>{matches ? matches.length : '—'}</strong><span>Fixtures</span></div>
            <div className="count"><strong>{matches ? played.length : '—'}</strong><span>Played</span></div>
            <div className="count"><strong>{standings ? standings.length : '—'}</strong><span>Teams</span></div>
          </div>
          <p className="small">
            <span className="muted">Top of the table: </span>
            <strong>{!standings ? 'Unavailable' : leader && played.length ? leader.team : 'No results yet'}</strong>
          </p>
          <div className="row">
            <Link className="text-link" to={scoped('/schedule', tournament.id)}>Fixtures</Link>
            <Link className="text-link" to={scoped('/standings', tournament.id)}>Standings</Link>
            <Link className="text-link" to={scoped('/analytics', tournament.id)}>Analytics</Link>
          </div>
          {item.error && <Notice tone="warning">Some details could not be loaded: {item.error}</Notice>}
        </div>

        <div>
          <h4 className="small muted mb-sm">Latest results</h4>
          {recent.length === 0 ? (
            <p className="muted small">No results recorded yet.</p>
          ) : (
            <ul className="mini-list">
              {recent.map((match) => (
                <li key={match.fixtureId}>
                  <span>
                    <strong>{match.team1} v {match.team2}</strong>
                    <span className="cell-sub num">
                      {(match.result.team1Score != null || match.result.team2Score != null)
                        && `${score(match.result.team1Score, match.result.team1Wickets)} v ${score(match.result.team2Score, match.result.team2Wickets)}, `}
                      {formatDateTime(match.startTime)}
                    </span>
                  </span>
                  <Badge>{humanize(match.result.resultType)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  )
}

export default function ViewerDashboardPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (signal) => {
    setLoading(true)
    setError('')
    try {
      const tournaments = await listTournaments(signal)
      // For each tournament load its matches and standings. allSettled keeps one failed
      // request from hiding the other tournaments.
      const items = await Promise.all(tournaments.map(async (tournament) => {
        const [matches, standings] = await Promise.allSettled([
          matchResultsApi.list(tournament.id, signal),
          statisticsApi.standings(tournament.id, signal),
        ])
        const problems = [matches, standings].filter((result) => result.status === 'rejected')
        return {
          tournament,
          matches: matches.status === 'fulfilled' ? matches.value : null,
          standings: standings.status === 'fulfilled' ? standings.value : null,
          error: problems.map((result) => result.reason?.message).filter(Boolean).join('; '),
        }
      }))
      if (!signal?.aborted) setData(items)
    } catch (requestError) {
      if (!signal?.aborted) setError(requestError.message || 'Could not load tournaments.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  const items = data ?? []
  const anyMatchesMissing = items.some((item) => item.matches === null)
  const totalFixtures = items.reduce((total, item) => total + (item.matches?.length ?? 0), 0)
  const totalPlayed = items.reduce((total, item) => total + (item.matches?.filter((match) => match.result).length ?? 0), 0)

  return (
    <>
      <PageHeader
        title="Follow the cricket"
        description="Fixtures, results and standings for every tournament."
        actions={
          <button className="btn btn-secondary" type="button" disabled={loading} onClick={() => load()}>
            <RefreshCw size={15} /> {loading && data ? 'Refreshing…' : 'Refresh'}
          </button>
        }
      />

      {loading && !data && <LoadingState message="Loading tournaments…" />}

      {error && (
        <Panel>
          <EmptyState title="Could not load tournaments"
            actions={<button className="btn btn-secondary" type="button" onClick={() => load()}>Try again</button>}>
            {error}
          </EmptyState>
        </Panel>
      )}

      {data && !error && items.length === 0 && (
        <Panel><EmptyState icon={Trophy} title="No tournaments yet">Check back once an organizer has created one.</EmptyState></Panel>
      )}

      {items.length > 0 && (
        <div className="stack">
          <Scoreboard label="All tournaments">
            <ScoreCell value={items.length} label="Tournaments" />
            <ScoreCell value={anyMatchesMissing ? '—' : totalFixtures} label="Fixtures" />
            <ScoreCell value={anyMatchesMissing ? '—' : totalPlayed} label="Matches played" />
          </Scoreboard>
          {items.map((item) => <TournamentCard key={item.tournament.id} item={item} />)}
        </div>
      )}
    </>
  )
}

// One side of a score line; a team that did not bat shows a dash.
function score(runs, wickets) {
  return runs == null ? '–' : `${runs}/${wickets}`
}
