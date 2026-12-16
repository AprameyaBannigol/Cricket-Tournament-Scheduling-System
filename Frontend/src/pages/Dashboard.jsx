import { Link } from 'react-router-dom'
import { CalendarDays, Check, MapPin, Plus } from 'lucide-react'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import {
  Badge, EmptyState, Notice, PageHeader, Panel, ProgressBar, ScoreCell, Scoreboard, Segmented, StatusBadge,
} from '../components/ui'
import { formatDate, formatDateRange } from '../utils/format'

// Dashboard for the demo workspace. Live users get the dashboard for their role instead.
export default function Dashboard() {
  const {
    setupState, stats, steps, activePresetKey, loadPreset, activeTournament, tournaments, teams, matches, stadiums,
  } = useTournamentSetup()

  const tournamentTeams = teams.filter((team) => team.tournamentId === activeTournament?.id)
  const tournamentMatches = matches.filter((match) => match.tournamentId === activeTournament?.id)
  const completed = tournamentMatches.filter((match) => match.status === 'Completed')
  const upcoming = tournamentMatches.filter((match) => match.status !== 'Completed').slice(0, 5)

  return (
    <>
      <PageHeader
        context="Demo workspace"
        title={activeTournament?.name || 'Dashboard'}
        description={activeTournament
          ? `${activeTournament.format}, ${formatDateRange(activeTournament.startDate, activeTournament.endDate)}`
          : 'Create a tournament to get started.'}
        actions={<>
          <Link className="btn btn-secondary" to="/schedule/generate">Generate schedule</Link>
          <Link className="btn btn-primary" to="/tournaments/create"><Plus size={16} /> New tournament</Link>
        </>}
      />

      <div className="stack">
        <Scoreboard label="Tournament at a glance">
          <ScoreCell value={tournaments.length} label="Tournaments" />
          <ScoreCell value={tournamentTeams.length} label="Teams" />
          <ScoreCell value={tournamentMatches.length} label="Fixtures" />
          <ScoreCell value={completed.length} label="Results entered" />
        </Scoreboard>

        <Panel
          title="Setup checklist"
          subtitle={`${stats.completed} of ${stats.total} steps complete`}
          actions={
            <Segmented label="Checklist example" value={activePresetKey === 'newEmpty' ? 'newEmpty' : 'inProgress'}
              onChange={loadPreset}
              options={[{ value: 'inProgress', label: 'Sample progress' }, { value: 'newEmpty', label: 'Fresh start' }]} />
          }>
          <div className="stack">
            <ProgressBar value={stats.percent} label="Setup progress" />
            <ol className="steps grid-2">
              {steps.map((step, index) => {
                const status = setupState.stepStatus[step.id] || 'Not Started'
                const done = status === 'Completed'
                return (
                  <li key={step.id}>
                    <Link className={`step ${done ? 'done' : ''}`} to={step.path}>
                      <span className="step-number">{done ? <Check size={14} /> : index + 1}</span>
                      <span className="step-text">
                        {step.title}
                        <span className="cell-sub">{step.description}</span>
                      </span>
                      {status === 'In Progress' && <Badge tone="warning">In progress</Badge>}
                    </Link>
                  </li>
                )
              })}
            </ol>
            {!stats.isReady && stats.missingItems.length > 0 && (
              <Notice tone="warning">
                Still to do before scheduling:
                <ul>{stats.missingItems.map((item) => <li key={item.step}><strong>{item.step}:</strong> {item.issue}</li>)}</ul>
              </Notice>
            )}
          </div>
        </Panel>

        <div className="split">
          <Panel title="Upcoming fixtures" flush actions={<Link className="text-link" to="/schedule">All fixtures</Link>}>
            {upcoming.length === 0 ? (
              <EmptyState icon={CalendarDays} title="No fixtures yet"
                actions={<Link className="btn btn-primary" to="/schedule/generate">Generate a schedule</Link>}>
                Generate a schedule to see the next matches here.
              </EmptyState>
            ) : (
              <div className="table-wrap">
                <table className="table table-stack">
                  <thead><tr><th>Match</th><th>When</th><th>Ground</th><th>Status</th></tr></thead>
                  <tbody>
                    {upcoming.map((match) => (
                      <tr key={match.id}>
                        <td>
                          <span className="cell-main">{match.teamA} v {match.teamB}</span>
                          <span className="cell-sub">Match {match.matchNumber}</span>
                        </td>
                        <td data-label="When" className="num">{formatDate(match.date, { day: 'numeric', month: 'short' })}, {match.time}</td>
                        <td data-label="Ground">{match.stadium}</td>
                        <td data-label="Status"><StatusBadge status={match.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Grounds" actions={<Link className="text-link" to="/stadiums">Manage</Link>}>
            {stadiums.length === 0 ? (
              <EmptyState icon={MapPin} title="No grounds registered" />
            ) : (
              <ul className="mini-list">
                {stadiums.map((stadium) => (
                  <li key={stadium.id}>
                    <span>
                      <strong>{stadium.name}</strong>
                      <span className="cell-sub">{stadium.type}{stadium.floodlights ? ', floodlit' : ''}</span>
                    </span>
                    <StatusBadge status={stadium.availabilityStatus === 'maintenance' ? 'Maintenance' : 'Available'} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <Notice tone="demo">Everything in the demo is saved in this browser only. You can reset it from Settings.</Notice>
      </div>
    </>
  )
}
