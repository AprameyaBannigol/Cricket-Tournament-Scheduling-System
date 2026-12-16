import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, History, MapPin, Pencil, Users } from 'lucide-react'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import { Badge, EmptyState, Notice, PageHeader, Panel, Segmented, StatusBadge } from '../components/ui'
import { formatDate, formatWeekday, plural } from '../utils/format'

const viewOptions = [
  { value: 'list', label: 'List' },
  { value: 'date', label: 'By date' },
  { value: 'team', label: 'By team' },
  { value: 'ground', label: 'By ground' },
]

// Demo: /schedule and /results (resultsMode turns on score entry wording).
export default function SchedulePage({ resultsMode = false }) {
  const { activeTournament, tournaments, setActiveTournament, teams: allTeams, matches: allMatches } = useTournamentSetup()
  const tournamentId = activeTournament?.id
  const matches = useMemo(() => allMatches.filter((match) => match.tournamentId === tournamentId), [allMatches, tournamentId])
  const teams = useMemo(() => allTeams.filter((team) => team.tournamentId === tournamentId), [allTeams, tournamentId])
  const played = matches.filter((match) => match.status === 'Completed').length

  return (
    <>
      <PageHeader
        context={activeTournament?.name}
        title={resultsMode ? 'Results' : 'Fixtures'}
        description={resultsMode
          ? `${played} of ${plural(matches.length, 'match', 'matches')} have a result. The points table updates as soon as a score is saved.`
          : 'Every fixture in the current schedule, with its ground and officials.'}
        actions={resultsMode
          ? <Link className="btn btn-secondary" to="/standings">Points table</Link>
          : <>
            <Link className="btn btn-secondary" to="/versions">Versions</Link>
            <Link className="btn btn-secondary" to="/schedule/conflicts">Conflicts</Link>
            <Link className="btn btn-primary" to="/schedule/generate">Generate schedule</Link>
          </>}
      />
      <Notice tone="demo">Demo data, saved in this browser only. Grounds and officials are not checked by the server.</Notice>
      <ScheduleFixtures matches={matches} teams={teams} demo resultsMode={resultsMode} renderSelector={(resetFilters) => (
        <label className="tournament-picker">
          <span>Tournament</span>
          <select value={tournamentId || ''} onChange={(event) => { setActiveTournament(event.target.value); resetFilters() }}>
            {tournaments.map((tournament) => <option key={tournament.id} value={tournament.id}>{tournament.name}</option>)}
          </select>
        </label>
      )} />
    </>
  )
}

// Shared by the demo schedule and the live schedule page (LiveSchedules.jsx).
export function ScheduleFixtures({ matches, teams, demo = false, resultsMode = false, renderSelector }) {
  const [view, setView] = useState('list')
  const [teamFilter, setTeamFilter] = useState('')
  const [groundFilter, setGroundFilter] = useState('')
  const [openResultId, setOpenResultId] = useState(null)

  const grounds = [...new Set(matches.map((match) => match.stadium))].filter(Boolean)
  const filtered = matches.filter((match) => {
    const hasTeam = !teamFilter || match.teamA === teamFilter || match.teamB === teamFilter
    const atGround = !groundFilter || match.stadium === groundFilter
    return hasTeam && atGround
  })
  const groups = groupFixtures(filtered, view, teamFilter)

  return (
    <>
      <div className="page-toolbar">
        <Segmented label="Group fixtures" options={viewOptions} value={view} onChange={setView} />
        {renderSelector?.(() => { setTeamFilter(''); setGroundFilter('') })}
        <label className="tournament-picker">
          <span>Team</span>
          <select value={teamFilter} onChange={(event) => setTeamFilter(event.target.value)}>
            <option value="">All teams</option>
            {teams.map((team) => <option key={team.id} value={team.name}>{team.name}</option>)}
          </select>
        </label>
        <label className="tournament-picker">
          <span>Ground</span>
          <select value={groundFilter} onChange={(event) => setGroundFilter(event.target.value)}>
            <option value="">All grounds</option>
            {grounds.map((ground) => <option key={ground} value={ground}>{ground}</option>)}
          </select>
        </label>
      </div>

      {filtered.length === 0 ? (
        <Panel>
          <EmptyState icon={CalendarDays} title={matches.length ? 'No fixtures match these filters' : 'No fixtures yet'}
            actions={!matches.length && demo && <Link className="btn btn-primary" to="/schedule/generate">Generate schedule</Link>}>
            {matches.length ? 'Choose a different team or ground.' : 'Fixtures appear here once a schedule has been generated.'}
          </EmptyState>
        </Panel>
      ) : (
        <div className="fixture-groups">
          {groups.map(([title, fixtures]) => (
            <section key={title}>
              {view !== 'list' && (
                <h2 className="fixture-group-title">{title} <span>{plural(fixtures.length, 'match', 'matches')}</span></h2>
              )}
              <div className="fixture-list">
                {fixtures.map((match) => demo ? (
                  <DemoFixture key={`${title}-${match.id}`} match={match} resultsMode={resultsMode}
                    open={openResultId === match.id}
                    onToggle={() => setOpenResultId(openResultId === match.id ? null : match.id)} />
                ) : <FixtureCard key={`${title}-${match.id}`} match={match} />)}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  )
}

// Returns [[groupTitle, fixtures], ...] for the selected view.
function groupFixtures(matches, view, teamFilter) {
  if (view === 'list') return [['All fixtures', matches]]

  const groups = new Map()
  function add(key, match) {
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(match)
  }

  matches.forEach((match) => {
    if (view === 'date') add(formatWeekday(match.date), match)
    if (view === 'ground') add(match.stadium || 'Ground not set', match)
    if (view === 'team') {
      // Without a team filter, each match is listed under both teams.
      if (teamFilter) add(teamFilter, match)
      else { add(match.teamA, match); add(match.teamB, match) }
    }
  })

  const entries = [...groups.entries()]
  if (view !== 'date') entries.sort(([a], [b]) => a.localeCompare(b))
  return entries
}

function FixtureCard({ match, showScore = false, action, children }) {
  // Live times look like "10:00–13:30"; demo times are just the start time.
  const [start, end] = String(match.time || '').split('–')
  return (
    <article className="fixture-card">
      <div className="fixture-when">
        <span className="fixture-time">{start || '—'}</span>
        <span className="fixture-date">{formatDate(match.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
      </div>
      <div>
        <div className="fixture-teams">{match.teamA}<span className="versus">v</span>{match.teamB}</div>
        <div className="fixture-meta">
          <span>Match {match.matchNumber}{match.round ? `, ${match.round.toLowerCase()}` : ''}</span>
          <span><MapPin size={14} aria-hidden="true" />{match.stadium || 'Ground not set'}{match.pitch ? `, ${match.pitch.toLowerCase()}` : ''}</span>
          {end && <span>Ends {end}</span>}
          <span><Users size={14} aria-hidden="true" />{match.officials?.length ? match.officials.join(', ') : 'Officials not assigned'}</span>
        </div>
        {showScore && match.status === 'Completed' && (
          <p className="fixture-score">
            {match.teamA} {match.scoreA} ({match.oversA}) — {match.teamB} {match.scoreB} ({match.oversB})
            {match.winner && (match.winner === 'Tie' ? '. Match tied.' : `. ${match.winner} won.`)}
          </p>
        )}
      </div>
      <div className="fixture-side">
        <StatusBadge status={match.status} />
        {action}
      </div>
      {children && <div className="fixture-extra">{children}</div>}
    </article>
  )
}

function DemoFixture({ match, resultsMode, open, onToggle }) {
  const { enterMatchResult } = useTournamentSetup()
  const [scoreA, setScoreA] = useState(match.scoreA ?? '')
  const [scoreB, setScoreB] = useState(match.scoreB ?? '')
  const [oversA, setOversA] = useState(match.oversA || '20.0')
  const [oversB, setOversB] = useState(match.oversB || '20.0')
  const [error, setError] = useState('')
  const completed = match.status === 'Completed'

  function saveResult(event) {
    event.preventDefault()
    try {
      // The context checks the scores and overs and throws a readable message if they are wrong.
      enterMatchResult(match.id, scoreA, scoreB, oversA, oversB)
      setError('')
      onToggle()
    } catch (validationError) {
      setError(validationError.message)
    }
  }

  return (
    <FixtureCard match={match} showScore action={(resultsMode || completed) && (
      <button className="btn btn-secondary btn-sm" type="button" aria-expanded={open} onClick={onToggle}>
        <Pencil size={14} aria-hidden="true" /> {completed ? 'Edit result' : 'Enter result'}
      </button>
    )}>
      {open && (
        <form className="result-form" onSubmit={saveResult}>
          <label className="field">
            <span className="field-label">{match.teamA} runs</span>
            <input className="input" type="number" min="0" max="999" required value={scoreA} onChange={(event) => setScoreA(event.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">Overs</span>
            <input className="input" inputMode="decimal" aria-label={`${match.teamA} overs`} value={oversA} onChange={(event) => setOversA(event.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">{match.teamB} runs</span>
            <input className="input" type="number" min="0" max="999" required value={scoreB} onChange={(event) => setScoreB(event.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">Overs</span>
            <input className="input" inputMode="decimal" aria-label={`${match.teamB} overs`} value={oversB} onChange={(event) => setOversB(event.target.value)} />
          </label>
          <button className="btn btn-primary" type="submit">Save result</button>
          {error && <div className="inline-form-error"><Notice tone="error">{error}</Notice></div>}
        </form>
      )}
    </FixtureCard>
  )
}

// Demo: /versions
export function ScheduleVersionsPage() {
  const { activeTournament, scheduleVersions: allVersions, restoreScheduleVersion, matches } = useTournamentSetup()
  const [restoredLabel, setRestoredLabel] = useState('')
  const tournamentId = activeTournament?.id
  const versions = allVersions.filter((version) => (version.tournamentId || version.matches[0]?.tournamentId) === tournamentId)
  const activeIds = new Set(matches.filter((match) => match.tournamentId === tournamentId).map((match) => match.id))

  // A version is current when its fixtures are exactly the ones in use now.
  // (Previously the newest version was always marked current, even after restoring an older one.)
  function isCurrent(version) {
    return version.matches.length === activeIds.size && version.matches.every((match) => activeIds.has(match.id))
  }

  return (
    <>
      <PageHeader
        context={activeTournament?.name}
        title="Schedule versions"
        description="Each generated schedule is kept as a version. Restoring one replaces the current fixtures."
        actions={<>
          <Link className="btn btn-secondary" to="/schedule">Fixtures</Link>
          <Link className="btn btn-primary" to="/schedule/generate">Generate new version</Link>
        </>}
      />
      <Notice tone="demo">Demo data, saved in this browser only.</Notice>
      {restoredLabel && <Notice tone="success">{restoredLabel} is now the current schedule.</Notice>}

      <Panel title="Versions" subtitle={`${plural(activeIds.size, 'fixture')} in the current schedule`} flush>
        {versions.length === 0 ? (
          <EmptyState icon={History} title="No versions yet"
            actions={<Link className="btn btn-primary" to="/schedule/generate">Generate schedule</Link>}>
            A version is saved every time a schedule is generated.
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table table-stack">
              <thead><tr><th>Version</th><th>Created</th><th className="num">Fixtures</th><th><span className="sr-only">Action</span></th></tr></thead>
              <tbody>
                {versions.map((version) => {
                  const current = isCurrent(version)
                  return (
                    <tr key={version.id}>
                      <td><span className="cell-main">{version.label}</span></td>
                      <td data-label="Created">{new Date(version.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                      <td data-label="Fixtures" className="num">{version.matchCount}</td>
                      <td className="actions">
                        {current ? <Badge tone="success">Current</Badge> : (
                          <button className="btn btn-secondary btn-sm" type="button"
                            onClick={() => { restoreScheduleVersion(version.id); setRestoredLabel(version.label) }}>
                            Restore
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  )
}
