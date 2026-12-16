import { Link } from 'react-router-dom'
import { BarChart3 } from 'lucide-react'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import { EmptyState, Notice, PageHeader, Panel, ProgressBar, ScoreCell, Scoreboard } from '../components/ui'
import { calculateStandings } from '../utils/demoStandings'
import { formatDate } from '../utils/format'

// Demo: /analytics. Everything is calculated from the demo data saved in this browser.
export default function AnalyticsPage() {
  const { activeTournament, teams: allTeams, matches: allMatches, matchConfig } = useTournamentSetup()
  const tournamentId = activeTournament?.id
  const teams = allTeams.filter((team) => team.tournamentId === tournamentId)
  const matches = allMatches.filter((match) => match.tournamentId === tournamentId)
  const completed = matches.filter((match) => match.status === 'Completed')
  const standings = calculateStandings(teams, matches, matchConfig)

  const totalRuns = completed.reduce((sum, match) => sum + Number(match.scoreA || 0) + Number(match.scoreB || 0), 0)
  const percentDone = matches.length ? (completed.length / matches.length) * 100 : 0

  // Highest combined score in a single match.
  const highestScoring = completed.reduce((best, match) => {
    const runs = Number(match.scoreA || 0) + Number(match.scoreB || 0)
    return !best || runs > best.runs ? { match, runs } : best
  }, null)

  const perGround = countBy(matches, (match) => match.stadium || 'Ground not set')
  const perMonth = countBy(matches, (match) => match.date?.slice(0, 7))
    .sort(([a], [b]) => a.localeCompare(b))
  const mostWins = Math.max(1, ...standings.map((row) => row.won))
  const busiestGround = Math.max(1, ...perGround.map(([, count]) => count))
  const busiestMonth = Math.max(1, ...perMonth.map(([, count]) => count))

  return (
    <>
      <PageHeader
        context={activeTournament?.name}
        title="Analytics"
        description="Progress and team performance for the selected demo tournament."
        actions={<Link className="btn btn-secondary" to="/results">Enter results</Link>}
      />
      <Notice tone="demo">Calculated from the demo data saved in this browser.</Notice>

      <Scoreboard label="Tournament totals">
        <ScoreCell value={teams.length} label="Teams" />
        <ScoreCell value={matches.length} label="Fixtures" />
        <ScoreCell value={completed.length} label="Completed" />
        <ScoreCell value={totalRuns} label="Runs" />
      </Scoreboard>

      {matches.length === 0 ? (
        <Panel>
          <EmptyState icon={BarChart3} title="No fixtures yet"
            actions={<Link className="btn btn-primary" to="/schedule/generate">Generate schedule</Link>}>
            Analytics are built from the schedule and the results entered for it.
          </EmptyState>
        </Panel>
      ) : (
        <>
          <Panel title="Progress" subtitle={`${completed.length} of ${matches.length} fixtures have a result`}>
            <ProgressBar value={percentDone} label="Fixtures with a result" />
            {highestScoring && (
              <p className="muted small mt">
                Highest-scoring match so far: {highestScoring.match.teamA} {highestScoring.match.scoreA} v {highestScoring.match.teamB} {highestScoring.match.scoreB} ({highestScoring.runs} runs).
              </p>
            )}
          </Panel>

          <div className="grid-2">
            <Panel title="Wins by team" subtitle="Losses shown beside each bar">
              <div className="stack-sm">
                {standings.map((row) => (
                  <div className="bar-row" key={row.team}>
                    <span className="bar-label" title={row.team}>{row.team}</span>
                    <div className="bar-track"><div className="bar-fill" style={{ width: `${(row.won / mostWins) * 100}%` }} /></div>
                    <span className="bar-value" aria-label={`${row.won} wins, ${row.lost} losses`}>{row.won}–{row.lost}</span>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel title="Fixtures per ground">
              <div className="stack-sm">
                {perGround.map(([ground, count]) => (
                  <div className="bar-row" key={ground}>
                    <span className="bar-label" title={ground}>{ground}</span>
                    <div className="bar-track"><div className="bar-fill" style={{ width: `${(count / busiestGround) * 100}%` }} /></div>
                    <span className="bar-value">{count}</span>
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          <Panel title="Fixtures per month">
            <div className="stack-sm">
              {perMonth.map(([month, count]) => (
                <div className="bar-row" key={month}>
                  <span className="bar-label">{formatDate(`${month}-01`, { month: 'long', year: 'numeric' })}</span>
                  <div className="bar-track"><div className="bar-fill" style={{ width: `${(count / busiestMonth) * 100}%` }} /></div>
                  <span className="bar-value">{count}</span>
                </div>
              ))}
            </div>
          </Panel>
        </>
      )}
    </>
  )
}

// Returns [[key, count], ...], largest count first.
function countBy(items, keyFor) {
  const counts = new Map()
  items.forEach((item) => {
    const key = keyFor(item)
    if (key) counts.set(key, (counts.get(key) || 0) + 1)
  })
  return [...counts.entries()].sort((a, b) => b[1] - a[1])
}
