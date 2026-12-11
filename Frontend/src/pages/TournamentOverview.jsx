import { useCallback, useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, CalendarDays, CircleHelp, Trophy } from 'lucide-react'
import { getTournament } from '../api/tournaments'
import { useApiResource } from '../api/useApiResource'
import ReviewRow from '../components/ReviewRow'
import StandingsTable from '../components/StandingsTable'
import TournamentRequestStatus from '../components/TournamentRequestStatus'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import { calculateStandings } from '../data/demoStandings'

export default function TournamentOverviewPage() {
  const { id } = useParams()
  const load = useCallback((signal) => getTournament(id, signal), [id])
  const request = useApiResource(load)
  const tournament = request.data

  return (
    <div className="workspace-page">
      {tournament ? <>
        <div className="page-intro tournament-intro">
          <span className="eyebrow">TOURNAMENT</span>
          <h1>{tournament.name}</h1>
          <p>{[tournament.format, tournament.hostInstitution].filter(Boolean).join(' · ')}</p>
          <div className="page-actions">
            <Link className="button button-primary" to={`/tournaments/${tournament.id}/edit`}>Edit tournament <ArrowRight size={16} /></Link>
            <Link className="button button-secondary" to={`/teams?tournament=${tournament.id}`}>Teams</Link>
            <Link className="button button-secondary" to={`/stadiums?tournament=${tournament.id}`}>Stadiums</Link>
            <Link className="button button-secondary" to={`/officials?tournament=${tournament.id}`}>Officials</Link>
            <Link className="button button-secondary" to={`/schedule?tournament=${tournament.id}`}>Schedule</Link>
            <Link className="button button-secondary" to="/tournaments">Back to tournaments</Link>
          </div>
        </div>
        <section className="content-panel">
          <div className="panel-heading"><h2>Tournament details</h2></div>
          <div className="review-list">
            <ReviewRow label="Status" value={tournament.statusCode || 'Not set'} />
            <ReviewRow label="Start date" value={tournament.startDate || 'Not set'} />
            <ReviewRow label="End date" value={tournament.endDate || 'Not set'} />
            <ReviewRow label="Edition" value={tournament.edition || 'Not set'} />
            <ReviewRow label="Season" value={tournament.season || 'Not set'} />
            <ReviewRow label="Ball type" value={tournament.ballType || 'Not set'} />
          </div>
        </section>
      </> : <TournamentRequestStatus {...request} />}
    </div>
  )
}

export function DemoTournamentOverviewPage() {
  const { id } = useParams()
  const { tournaments: allTournaments, matches: allMatches, teams, matchConfig, setActiveTournament } = useTournamentSetup()
  const tournament = allTournaments.find((item) => item.id === id)
  const tournamentTeams = teams.filter((team) => team.tournamentId === tournament?.id)
  const teamNames = tournamentTeams.map((team) => team.name)
  const matches = allMatches.filter((match) => match.tournamentId === tournament?.id)
  const standings = calculateStandings(tournamentTeams, matches, matchConfig)

  useEffect(() => {
    if (tournament?.id) setActiveTournament(tournament.id)
  }, [setActiveTournament, tournament?.id])

  if (!tournament) return (
    <div className="workspace-page"><TournamentRequestStatus error={{ status: 404 }} /></div>
  )

  return (
    <div className="workspace-page">
      <div className="page-intro tournament-intro">
        <span className="eyebrow">PUBLIC TOURNAMENT · SAMPLE DATA</span>
        <h1>{tournament.name}</h1>
        <p>{tournament.format} · {tournament.location} · {tournament.startDate} — {tournament.endDate}</p>
        <div className="page-actions">
          <Link className="button button-secondary" to="/schedule">Fixtures <CalendarDays size={16} /></Link>
          <Link className="button button-secondary" to="/standings">Standings <Trophy size={16} /></Link>
        </div>
      </div>
      <div className="demo-notice"><CircleHelp size={16} /> This public preview uses demonstration data and is not connected to a live tournament feed.</div>
      <div className="overview-grid">
        <section className="content-panel">
          <div className="panel-heading"><div><span className="panel-kicker">TOURNAMENT TABLE</span><h2>Standings</h2></div><Link className="text-link" to="/standings">Full table <ArrowRight size={15} /></Link></div>
          <StandingsTable standings={standings} />
        </section>
        <section className="content-panel">
          <div className="panel-heading"><div><span className="panel-kicker">UP NEXT</span><h2>Fixtures</h2></div><Link className="text-link" to="/schedule">All fixtures <ArrowRight size={15} /></Link></div>
          <div className="mini-fixtures">{matches.filter((match) => !teamNames.length || (teamNames.includes(match.teamA) && teamNames.includes(match.teamB))).slice(0, 3).map((match) => <div className="mini-fixture" key={match.id}><span>Match {match.matchNumber} · {match.round}</span><strong>{match.teamA} <i>vs</i> {match.teamB}</strong><small>{match.date} · {match.time}</small></div>)}</div>
        </section>
      </div>
      <p className="field-note">Public view for {tournament?.name} · Sample content</p>
    </div>
  )
}
