import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import { calculateStandings } from '../utils/demoStandings'

// The order an organizer works through. Shown on the live landing page's scoreboard.
const setupOrder = [
  { title: 'Tournament details', detail: 'Name, dates, host and format' },
  { title: 'Teams', detail: 'Squads, captains and groups' },
  { title: 'Grounds and officials', detail: 'Stadiums, pitches, umpires and referees' },
  { title: 'Match rules and availability', detail: 'Overs, points, playing windows and rest rules' },
  { title: 'Fixtures', detail: 'Generate a schedule and save it as a version' },
  { title: 'Results and table', detail: 'Enter scores; standings update from them' },
]

export function DemoLandingPage() {
  const { activeTournament, teams, matches, matchConfig } = useTournamentSetup()
  const tournamentTeams = teams.filter((team) => team.tournamentId === activeTournament?.id)
  const tournamentMatches = matches.filter((match) => match.tournamentId === activeTournament?.id)
  const standings = calculateStandings(tournamentTeams, tournamentMatches, matchConfig)
  const played = tournamentMatches.filter((match) => match.status === 'Completed').length

  return (
    <LandingPage board={
      <div className="hero-board">
        <div className="hero-board-header">
          <h2>{activeTournament?.name || 'Sample tournament'}</h2>
          <span>{played} of {tournamentMatches.length} played</span>
        </div>
        {standings.length === 0 ? (
          <p className="board-footnote">This sample tournament has no teams yet.</p>
        ) : (
          <ol className="board-rows">
            {standings.slice(0, 5).map((row, index) => (
              <li className="board-row" key={row.team}>
                <span className="board-row-number">{index + 1}</span>
                <span><strong>{row.team}</strong><small>Played {row.played}, won {row.won}, NRR {row.nrr}</small></span>
                <span className="board-figure">{row.points}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="board-footnote">Points table from the demo workspace. It updates as you enter results.</p>
      </div>
    } />
  )
}

export default function LandingPage({ board }) {
  return (
    <>
      <section className="landing-hero">
        <div>
          <h1>Run your cricket tournament from the first fixture to the final table.</h1>
          <p className="lead">
            Register teams and grounds, generate a fair schedule, record results and keep the points
            table up to date. One place for organizers, team managers and supporters.
          </p>
          <div className="page-actions">
            <Link className="btn btn-primary" to="/tournaments/create">Create a tournament</Link>
            <Link className="btn btn-secondary" to="/tournaments">Browse tournaments</Link>
          </div>
        </div>

        {board || (
          <div className="hero-board">
            <div className="hero-board-header">
              <h2>How a tournament comes together</h2>
              <span>Six steps</span>
            </div>
            <ol className="board-rows">
              {setupOrder.map((step, index) => (
                <li className="board-row" key={step.title}>
                  <span className="board-row-number">{index + 1}</span>
                  <span><strong>{step.title}</strong><small>{step.detail}</small></span>
                  <span />
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <section className="feature-band">
        <h2>Built around how a cricket tournament actually runs</h2>
        <div className="feature-grid">
          <div className="feature">
            <h3>Before the first ball</h3>
            <p>Keep teams, grounds, umpires and playing rules together, and check that everything needed for scheduling is in place.</p>
            <Link className="text-link" to="/teams">Manage teams <ArrowRight size={15} /></Link>
          </div>
          <div className="feature">
            <h3>On matchday</h3>
            <p>See every fixture by date, team or ground, with officials and pitch assignments listed beside each match.</p>
            <Link className="text-link" to="/schedule">View fixtures <ArrowRight size={15} /></Link>
          </div>
          <div className="feature">
            <h3>After stumps</h3>
            <p>Enter the result and the points table, net run rate and tournament analytics update from it.</p>
            <Link className="text-link" to="/standings">See standings <ArrowRight size={15} /></Link>
          </div>
        </div>
      </section>
    </>
  )
}
