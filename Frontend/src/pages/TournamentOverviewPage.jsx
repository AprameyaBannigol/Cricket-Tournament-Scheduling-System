import { useCallback, useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, ChevronLeft, Pencil } from 'lucide-react'
import { getTournament } from '../api/tournaments'
import { useApiResource } from '../api/useApiResource'
import { useAuth } from '../context/AuthContext'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import TournamentRequestStatus from '../components/TournamentRequestStatus'
import { EmptyState, Notice, PageHeader, Panel, StatusBadge } from '../components/ui'
import { calculateStandings } from '../utils/demoStandings'
import { formatDate, formatDateRange, plural } from '../utils/format'
import StandingsTable from './StandingsTable'

export default function TournamentOverviewPage() {
  const { id } = useParams()
  const load = useCallback((signal) => getTournament(id, signal), [id])
  const request = useApiResource(load)
  const auth = useAuth()
  const roles = auth?.user?.roles ?? []
  const canManage = roles.includes('ADMIN') || roles.includes('ORGANIZER')
  const canSeeTeams = canManage || roles.includes('TEAM_MANAGER')
  const tournament = request.data

  if (!tournament) return <TournamentRequestStatus {...request} />

  const scoped = (path) => `${path}?tournament=${tournament.id}`

  return (
    <>
      <Link className="text-link small" to="/tournaments"><ChevronLeft size={15} /> All tournaments</Link>
      <PageHeader
        context={tournament.hostInstitution}
        title={tournament.name}
        description={formatDateRange(tournament.startDate, tournament.endDate)}
        actions={canManage && (
          <Link className="btn btn-primary" to={`/tournaments/${tournament.id}/edit`}><Pencil size={15} /> Edit details</Link>
        )}
      />

      <div className="split">
        <Panel title="Tournament details">
          <dl className="facts">
            <dt>Status</dt>
            <dd>{tournament.status ? <StatusBadge status={tournament.status} /> : tournament.statusCode || 'Not set'}</dd>
            <dt>Format</dt><dd>{tournament.format || 'Not set'}</dd>
            <dt>Starts</dt><dd>{formatDate(tournament.startDate) || 'Not set'}</dd>
            <dt>Ends</dt><dd>{formatDate(tournament.endDate) || 'Not set'}</dd>
            <dt>Edition</dt><dd>{tournament.edition || 'Not set'}</dd>
            <dt>Season</dt><dd>{tournament.season || 'Not set'}</dd>
            <dt>Match ball</dt><dd>{tournament.ballType || 'Not set'}</dd>
          </dl>
        </Panel>

        <div className="stack">
          {canManage && (
            <Panel title="Set up">
              <ul className="link-list">
                <li><Link to={scoped('/teams')}>Teams <ArrowRight size={15} /></Link></li>
                <li><Link to={scoped('/stadiums')}>Stadiums <ArrowRight size={15} /></Link></li>
                <li><Link to={scoped('/officials')}>Officials <ArrowRight size={15} /></Link></li>
                <li><Link to={scoped('/setup/match-config')}>Match rules <ArrowRight size={15} /></Link></li>
                <li><Link to={scoped('/availability')}>Availability <ArrowRight size={15} /></Link></li>
                <li><Link to={scoped('/schedule/generate')}>Generate schedule <ArrowRight size={15} /></Link></li>
              </ul>
            </Panel>
          )}
          <Panel title="Follow the tournament">
            <ul className="link-list">
              {canSeeTeams && !canManage && <li><Link to={scoped('/teams')}>Teams <ArrowRight size={15} /></Link></li>}
              <li><Link to={scoped('/schedule')}>Fixtures <ArrowRight size={15} /></Link></li>
              {canSeeTeams && <li><Link to={scoped('/results')}>Match results <ArrowRight size={15} /></Link></li>}
              <li><Link to={scoped('/standings')}>Standings <ArrowRight size={15} /></Link></li>
              <li><Link to={scoped('/analytics')}>Analytics <ArrowRight size={15} /></Link></li>
            </ul>
          </Panel>
        </div>
      </div>
    </>
  )
}

export function DemoTournamentOverviewPage() {
  const { id } = useParams()
  const { tournaments, matches, teams, matchConfig, setActiveTournament } = useTournamentSetup()
  const tournament = tournaments.find((item) => item.id === id)

  // Opening a tournament makes it the active one for the other demo pages.
  useEffect(() => {
    if (tournament?.id) setActiveTournament(tournament.id)
  }, [setActiveTournament, tournament?.id])

  if (!tournament) return <TournamentRequestStatus error={{ status: 404 }} />

  const tournamentTeams = teams.filter((team) => team.tournamentId === tournament.id)
  const tournamentMatches = matches.filter((match) => match.tournamentId === tournament.id)
  const standings = calculateStandings(tournamentTeams, tournamentMatches, matchConfig)
  const upcoming = tournamentMatches.filter((match) => match.status !== 'Completed').slice(0, 4)

  return (
    <>
      <Link className="text-link small" to="/tournaments"><ChevronLeft size={15} /> All tournaments</Link>
      <PageHeader
        context={tournament.location || tournament.hostInstitution}
        title={tournament.name}
        description={`${tournament.format}, ${formatDateRange(tournament.startDate, tournament.endDate)}`}
        actions={<>
          <Link className="btn btn-secondary" to="/schedule">Fixtures</Link>
          <Link className="btn btn-primary" to="/teams">Manage teams</Link>
        </>}
      />
      <Notice tone="demo">Sample tournament from the demo workspace.</Notice>

      <div className="split">
        <Panel title="Points table" subtitle={plural(tournamentTeams.length, 'team')} flush
          actions={<Link className="text-link" to="/standings">Full table</Link>}>
          {standings.length
            ? <StandingsTable rows={standings} />
            : <EmptyState title="No teams yet">Register teams to start the points table.</EmptyState>}
        </Panel>

        <Panel title="Coming up" actions={<Link className="text-link" to="/schedule">All fixtures</Link>}>
          {upcoming.length === 0 ? (
            <p className="muted">No upcoming fixtures. Generate a schedule to create them.</p>
          ) : (
            <ul className="mini-list">
              {upcoming.map((match) => (
                <li key={match.id}>
                  <span><strong>{match.teamA}</strong> v <strong>{match.teamB}</strong></span>
                  <span className="muted num">{formatDate(match.date, { day: 'numeric', month: 'short' })}, {match.time}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  )
}
