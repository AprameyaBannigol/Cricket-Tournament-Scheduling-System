import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, Trophy } from 'lucide-react'
import { statisticsApi } from '../api/statistics'
import { scheduleWorkspacePath } from '../api/schedules'
import { useApiResource } from '../api/useApiResource'
import { LiveTournamentSelection } from '../components/LiveTournamentResources'
import TournamentRequestStatus from '../components/TournamentRequestStatus'
import { EmptyState, PageHeader, Panel } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { plural } from '../utils/format'

export default function LiveStandingsPage() {
  return (
    <LiveTournamentSelection>
      {({ activeTournament, selector }) => <TournamentStandings tournament={activeTournament} selector={selector} />}
    </LiveTournamentSelection>
  )
}

function formatNetRunRate(value) {
  if (value == null) return '—'
  const number = Number(value)
  return `${number > 0 ? '+' : ''}${number.toFixed(3)}`
}

function TournamentStandings({ tournament, selector }) {
  const roles = useAuth()?.user?.roles ?? []
  // Viewers cannot open the results page (see App.jsx), so the link is only shown to the others.
  const canSeeResults = ['ADMIN', 'ORGANIZER', 'TEAM_MANAGER'].some((role) => roles.includes(role))
  const load = useCallback((signal) => statisticsApi.standings(tournament.id, signal), [tournament.id])
  const request = useApiResource(load)

  return (
    <>
      <PageHeader
        context={tournament.name}
        title="Standings"
        description="Points and net run rate, worked out from saved match results."
        actions={<>
          <button className="btn btn-secondary" type="button" onClick={request.retry} disabled={request.loading}>
            <RefreshCw size={15} aria-hidden="true" /> Refresh
          </button>
          {canSeeResults && <Link className="btn btn-secondary" to={scheduleWorkspacePath('/results', tournament.id)}>Results</Link>}
        </>}
      />
      <div className="page-toolbar">{selector}</div>

      {request.loading || request.error ? <TournamentRequestStatus {...request} subject="standings" /> : (
        <Panel title="Points table" subtitle={plural(request.data.length, 'team')} flush
          footer={(
            <p className="muted small">
              Teams are ordered by points, then net run rate, then name. Net run rate counts legal balls.
              An all-out innings counts as the full overs from the match rules; a shortened innings uses the overs recorded.
              Revised (DLS) targets are not stored, so no target adjustment is made. Without match rules,
              net run rate is not available for all-out innings.
            </p>
          )}>
          {request.data.length === 0 ? (
            <EmptyState icon={Trophy} title="No teams yet">Teams appear here once they are registered for the tournament.</EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Team</th>
                    <th className="num"><abbr title="Played">P</abbr></th>
                    <th className="num"><abbr title="Won">W</abbr></th>
                    <th className="num"><abbr title="Lost">L</abbr></th>
                    <th className="num"><abbr title="Tied">T</abbr></th>
                    <th className="num"><abbr title="No result">NR</abbr></th>
                    <th className="num"><abbr title="Net run rate">NRR</abbr></th>
                    <th className="num">Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {request.data.map((row, index) => (
                    <tr key={row.teamId} className={index === 1 && request.data.length > 2 ? 'cut-line' : ''}>
                      <td><span className={`rank ${row.position <= 2 ? 'qualified' : ''}`}>{row.position}</span></td>
                      <td className="cell-main">{row.team}</td>
                      <td className="num">{row.played}</td>
                      <td className="num">{row.won}</td>
                      <td className="num">{row.lost}</td>
                      <td className="num">{row.tied}</td>
                      <td className="num">{row.noResult}</td>
                      <td className="num">{formatNetRunRate(row.netRunRate)}</td>
                      <td className="num"><span className="plate">{Number(row.points).toFixed(0)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </>
  )
}
