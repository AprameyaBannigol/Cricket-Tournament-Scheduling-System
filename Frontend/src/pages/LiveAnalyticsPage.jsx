import { useCallback } from 'react'
import { BarChart3, RefreshCw } from 'lucide-react'
import { statisticsApi } from '../api/statistics'
import { useApiResource } from '../api/useApiResource'
import { LiveTournamentSelection } from '../components/LiveTournamentResources'
import TournamentRequestStatus from '../components/TournamentRequestStatus'
import { EmptyState, PageHeader, Panel, ProgressBar, ScoreCell, Scoreboard } from '../components/ui'

export default function LiveAnalyticsPage() {
  return (
    <LiveTournamentSelection>
      {({ activeTournament, selector }) => <TournamentAnalytics tournament={activeTournament} selector={selector} />}
    </LiveTournamentSelection>
  )
}

function TournamentAnalytics({ tournament, selector }) {
  const load = useCallback((signal) => statisticsApi.analytics(tournament.id, signal), [tournament.id])
  const request = useApiResource(load)

  return (
    <>
      <PageHeader
        context={tournament.name}
        title="Analytics"
        description="Progress and team performance, from saved fixtures and results."
        actions={(
          <button className="btn btn-secondary" type="button" onClick={request.retry} disabled={request.loading}>
            <RefreshCw size={15} aria-hidden="true" /> Refresh
          </button>
        )}
      />
      <div className="page-toolbar">{selector}</div>
      {request.loading || request.error
        ? <TournamentRequestStatus {...request} subject="analytics" />
        : <AnalyticsReport data={request.data} />}
    </>
  )
}

function AnalyticsReport({ data }) {
  // Any field the server leaves out is treated as zero or empty.
  const distribution = data.resultDistribution ?? {}
  const teams = data.teamPerformance ?? []
  const grounds = data.stadiumUsage ?? []
  const totalFixtures = data.totalFixtures ?? 0
  const completion = Number(data.completionPercentage) || 0

  const results = [
    { label: 'Completed', count: distribution.completed ?? 0, color: 'var(--green)' },
    { label: 'Tied', count: distribution.tied ?? 0, color: 'var(--info)' },
    { label: 'Abandoned', count: distribution.abandoned ?? 0, color: 'var(--warning)' },
    { label: 'No result', count: distribution.noResult ?? 0, color: 'var(--ink-faint)' },
  ]
  const finished = results.reduce((sum, item) => sum + item.count, 0)
  const mostWins = Math.max(1, ...teams.map((team) => team.wins ?? 0))
  const busiestGround = Math.max(1, ...grounds.map((ground) => ground.fixtures ?? 0))

  return (
    <>
      <Scoreboard label="Tournament totals">
        <ScoreCell value={data.totalTeams ?? 0} label="Teams" />
        <ScoreCell value={totalFixtures} label="Fixtures" />
        <ScoreCell value={data.completedMatches ?? 0} label="Completed" />
        <ScoreCell value={data.pendingMatches ?? 0} label="Still to play" />
        <ScoreCell value={data.totalRuns ?? 0} label="Runs" />
        <ScoreCell value={data.totalWickets ?? 0} label="Wickets" />
      </Scoreboard>

      <Panel title="Progress" subtitle={`${completion.toFixed(1)}% of fixtures finished`}>
        <ProgressBar value={completion} label="Fixtures finished" />
        <p className="muted small mt">Completed, tied, abandoned and no-result matches all count as finished.</p>
      </Panel>

      <div className="grid-2">
        <Panel title="How matches finished" subtitle={`${finished} of ${totalFixtures} fixtures`}>
          {finished === 0 ? (
            <EmptyState icon={BarChart3} title="No results yet">Results appear here once scores are entered.</EmptyState>
          ) : (
            <>
              <div className="stacked-bar" role="img"
                aria-label={results.map((item) => `${item.label}: ${item.count}`).join(', ')}>
                {results.filter((item) => item.count > 0).map((item) => (
                  <span key={item.label} style={{ width: `${(item.count / finished) * 100}%`, background: item.color }} />
                ))}
              </div>
              <ul className="legend">
                {results.map((item) => (
                  <li key={item.label} className="legend-item">
                    <span className="legend-swatch" style={{ background: item.color }} aria-hidden="true" />
                    {item.label} <strong>{item.count}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        <Panel title="Wins by team" subtitle="Losses shown beside each bar">
          {teams.length === 0 ? (
            <EmptyState icon={BarChart3} title="No teams yet">Register teams to see their record.</EmptyState>
          ) : (
            <div className="stack-sm">
              {teams.map((team) => (
                <div className="bar-row" key={team.teamId}>
                  <span className="bar-label" title={team.team}>{team.team}</span>
                  <div className="bar-track"><div className="bar-fill" style={{ width: `${((team.wins ?? 0) / mostWins) * 100}%` }} /></div>
                  <span className="bar-value" aria-label={`${team.wins ?? 0} wins, ${team.losses ?? 0} losses`}>
                    {team.wins ?? 0}–{team.losses ?? 0}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Fixtures per ground">
        {grounds.length === 0 ? (
          <EmptyState icon={BarChart3} title="No grounds used yet">Grounds appear once a schedule has been generated.</EmptyState>
        ) : (
          <div className="stack-sm">
            {grounds.map((ground) => (
              <div className="bar-row" key={ground.stadiumId}>
                <span className="bar-label" title={ground.stadium}>{ground.stadium}</span>
                <div className="bar-track"><div className="bar-fill" style={{ width: `${((ground.fixtures ?? 0) / busiestGround) * 100}%` }} /></div>
                <span className="bar-value">{ground.fixtures ?? 0}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  )
}
