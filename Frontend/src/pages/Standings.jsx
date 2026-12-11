import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowRight, ArrowUpRight, CircleHelp } from 'lucide-react'
import StandingsTable from '../components/StandingsTable'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import { calculateStandings } from '../data/demoStandings'

export default function StandingsPage() {
  const { activeTournament, teams, matches: allMatches, matchConfig } = useTournamentSetup()
  const activeTeams = teams.filter((team) => team.tournamentId === activeTournament?.id)
  const matches = allMatches.filter((match) => match.tournamentId === activeTournament?.id)
  const standings = calculateStandings(activeTeams, matches, matchConfig)
  return (
    <div className="workspace-page">
      <div className="page-intro">
        <span className="eyebrow">TOURNAMENT TABLE · DEMO DATA</span>
        <h1>Standings</h1>
        <p>Cricket points table for {activeTournament?.name || 'the selected tournament'}.</p>
        <div className="page-actions">        <Link className="button button-secondary" to="/results">Enter match results <ArrowRight size={16} /></Link></div>
      </div>
      <div className="demo-notice"><CircleHelp size={16} /> Points and NRR are calculated from completed demo match results in this browser.</div>
      <section className="content-panel">
        <div className="panel-heading"><div><span className="panel-kicker">INTER-COLLEGIATE · {activeTournament?.format || 'T20'}</span><h2>Group standings</h2></div><span className="panel-tag">{matches.filter((match) => match.status === 'Completed').length} results</span></div>
        <StandingsTable full standings={standings} />
        <div className="standings-legend"><span><ArrowUpRight size={14} /> Points follow the saved demo match results</span><span><ArrowDownRight size={14} /> NRR uses entered runs and overs</span></div>
      </section>
    </div>
  )
}
