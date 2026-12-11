import { Link } from 'react-router-dom'
import { ArrowRight, CircleHelp, Shield } from 'lucide-react'
import { useTournamentSetup } from '../context/TournamentSetupContext'

export default function ConflictResolutionPage() {
  const { activeTournament, conflicts, matches, resolveConflict } = useTournamentSetup()
  const tournamentMatches = matches.filter((match) => match.tournamentId === activeTournament?.id)
  const tournamentMatchIds = new Set(tournamentMatches.map((match) => match.id))
  const tournamentConflicts = conflicts.filter((conflict) => tournamentMatchIds.has(conflict.matchId))
  const openConflicts = tournamentConflicts.filter((conflict) => !conflict.resolved)
  const resolvedConflicts = tournamentConflicts.filter((conflict) => conflict.resolved)
  return (
    <div className="workspace-page">
      <div className="page-intro">
        <span className="eyebrow">SCHEDULING · DEMO CASES</span>
        <h1>Schedule conflicts</h1>
        <p>Review and resolve the sample conflicts associated with the fixture draft.</p>
      </div>
      <div className="demo-notice"><CircleHelp size={16} /><span>These conflicts are intentionally seeded demonstration cases, not backend detection. Resolving one updates the local fixture shown in the schedule.</span></div>
      <section className="content-panel">
        <div className="panel-heading"><div><span className="panel-kicker">NEEDS ATTENTION</span><h2>{openConflicts.length} open conflict{openConflicts.length === 1 ? '' : 's'}</h2></div><div className="inline-links"><Link className="text-link" to="/schedule">Open fixtures <ArrowRight size={15} /></Link><Link className="text-link" to="/results">Enter results <ArrowRight size={15} /></Link></div></div>
        {openConflicts.length ? <div className="conflict-list">{openConflicts.map((conflict) => {
          const match = matches.find((item) => item.id === conflict.matchId)
          return <article className="conflict-row" key={conflict.id}>
            <div className="conflict-severity">{conflict.severity}</div>
            <div className="conflict-details">
              <span className="panel-kicker">{conflict.type}</span>
              <h3>{conflict.message}</h3>
              <p>{match ? `Match ${match.matchNumber}: ${match.teamA} vs ${match.teamB} · ${match.date} at ${match.time}` : 'The affected match is no longer in the active schedule.'}</p>
              <small>Suggested demo resolution: {conflict.suggestion}</small>
            </div>
            <button type="button" className="button button-primary" disabled={!match} onClick={() => resolveConflict(conflict.id)}>Apply sample resolution</button>
          </article>
        })}</div> : <div className="empty-inline"><Shield size={19} /><span>No open demo conflicts. Generate another sample schedule to seed a conflict case.</span></div>}
      </section>
      {resolvedConflicts.length > 0 && <section className="content-panel resolved-panel"><div className="panel-heading"><div><span className="panel-kicker">RESOLVED</span><h2>Resolution history</h2></div></div>{resolvedConflicts.map((conflict) => <div className="resolved-row" key={conflict.id}><strong>{conflict.type}</strong><span>{conflict.resolution}</span></div>)}</section>}
    </div>
  )
}
