import { Link } from 'react-router-dom'
import { ListOrdered } from 'lucide-react'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import { EmptyState, Notice, PageHeader, Panel, ScoreCell, Scoreboard } from '../components/ui'
import { calculateStandings } from '../utils/demoStandings'
import StandingsTable from './StandingsTable'

// Demo standings, calculated in the browser from the demo match results.
export default function StandingsPage() {
  const { activeTournament, teams, matches, matchConfig } = useTournamentSetup()
  const tournamentTeams = teams.filter((team) => team.tournamentId === activeTournament?.id)
  const tournamentMatches = matches.filter((match) => match.tournamentId === activeTournament?.id)
  const standings = calculateStandings(tournamentTeams, tournamentMatches, matchConfig)
  const played = tournamentMatches.filter((match) => match.status === 'Completed').length
  const leader = played > 0 ? standings[0] : null

  return (
    <>
      <PageHeader
        context={activeTournament?.name}
        title="Standings"
        description="Win, tie and loss points come from Match rules. Net run rate decides ties on points."
        actions={<Link className="btn btn-secondary" to="/results">Enter results</Link>}
      />

      <div className="stack">
        <Scoreboard label="Table summary">
          <ScoreCell value={tournamentTeams.length} label="Teams" />
          <ScoreCell value={`${played}/${tournamentMatches.length}`} label="Matches played" />
          <ScoreCell value={leader ? leader.team : '—'} label="Top of the table" />
        </Scoreboard>

        <Panel title="Points table" flush>
          {standings.length
            ? <StandingsTable rows={standings} full />
            : <EmptyState icon={ListOrdered} title="No teams registered"
                actions={<Link className="btn btn-primary" to="/teams">Register teams</Link>}>
                The table appears once the tournament has teams.
              </EmptyState>}
        </Panel>

        <Notice tone="demo">
          Calculated in your browser from the demo results. The top two teams are marked as qualifying.
        </Notice>
      </div>
    </>
  )
}
