import { useCallback, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { CloudSun, History } from 'lucide-react'
import { scheduleApi, scheduleWorkspacePath } from '../api/schedules'
import { useApiResource } from '../api/useApiResource'
import { LiveTournamentSelection } from '../components/LiveTournamentResources'
import TournamentRequestStatus from '../components/TournamentRequestStatus'
import useSchedulingConfigurationSave from '../components/useSchedulingConfigurationSave'
import { Badge, EmptyState, Field, Notice, PageHeader, Panel } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { formatDateRange, plural } from '../utils/format'
import { ScheduleFixtures } from './Schedule'

// What the signed-in user may open (matches the route guards in App.jsx).
function useScheduleAccess() {
  const roles = useAuth()?.user?.roles ?? []
  const has = (...names) => names.some((name) => roles.includes(name))
  return { canGenerate: has('ADMIN', 'ORGANIZER'), canEnterResults: has('ADMIN', 'ORGANIZER', 'TEAM_MANAGER') }
}

// The saved setup that schedule generation reads from.
const setupLinks = [
  ['/teams', 'Teams'],
  ['/stadiums', 'Grounds'],
  ['/officials', 'Officials'],
  ['/availability', 'Availability'],
  ['/setup/match-config', 'Match rules'],
  ['/setup/constraints', 'Constraints'],
  ['/setup/travel-times', 'Travel times'],
]

// Server timestamps look like "2026-11-03T09:30:00"; show them as "2026-11-03 09:30".
function formatSavedDate(date) {
  return date ? date.replace('T', ' ').slice(0, 16) : ''
}

function SchedulingIssues({ issues }) {
  if (!issues?.length) return null
  return (
    <ul className="issue-list">
      {issues.map(({ code, message, matchNumber }, index) => <li key={`${code}/${matchNumber}/${index}`}>{message}</li>)}
    </ul>
  )
}

// /schedule/generate
export function LiveGenerateSchedulePage() {
  return (
    <LiveTournamentSelection clearScheduleVersion>
      {({ activeTournament, selector }) => <GenerateScheduleForm tournament={activeTournament} selector={selector} />}
    </LiveTournamentSelection>
  )
}

function GenerateScheduleForm({ tournament, selector }) {
  const navigate = useNavigate()
  const { id } = tournament
  const [versionName, setVersionName] = useState('')
  const save = useSchedulingConfigurationSave()
  const load = useCallback((signal) => scheduleApi.readiness(id, signal), [id])
  const request = useApiResource(load)
  const ready = request.data?.ready === true

  function generate(event) {
    event.preventDefault()
    if (!ready || !versionName.trim()) return
    save.submit(() => scheduleApi.generate(id, versionName.trim()), ({ versionId }) => {
      navigate(scheduleWorkspacePath('/schedule', id, versionId), { state: { generatedVersionId: versionId } })
    })
  }

  return (
    <>
      <PageHeader
        context={tournament.name}
        title="Generate schedule"
        description="Builds round-robin fixtures from the saved setup and stores them as a new version."
        actions={<Link className="btn btn-secondary" to={scheduleWorkspacePath('/versions', id)}>Versions</Link>}
      />
      <div className="page-toolbar">{selector}</div>

      {request.loading || request.error ? <TournamentRequestStatus {...request} subject="scheduling readiness" /> : (
        <div className="split">
          <form className="panel" onSubmit={generate}>
            <div className="panel-header">
              <h2 className="panel-title">New version</h2>
              {ready ? <Badge tone="success">Ready</Badge> : <Badge tone="warning">Setup needed</Badge>}
            </div>
            <div className="panel-body stack">
              <dl className="facts">
                <dt>Tournament dates</dt><dd>{formatDateRange(tournament.startDate, tournament.endDate)}</dd>
              </dl>
              <Field label="Version name" hint="For example: First draft, or After venue change">
                <input required maxLength={100} value={versionName} disabled={save.saving || !ready}
                  onChange={(event) => setVersionName(event.target.value)} />
              </Field>

              {!ready && (
                <Notice tone="warning">
                  The schedule can't be generated yet.
                  <SchedulingIssues issues={request.data?.issues} />
                </Notice>
              )}
              {ready && (
                <p className="muted small">Each fixture has at least one possible slot. Generation now checks whether all of them fit together.</p>
              )}

              {save.error && (
                <Notice tone="error">
                  {save.error.message}
                  <SchedulingIssues issues={save.error.issues} />
                  {save.error.status === 404 && <Link className="text-link" to="/tournaments">Back to tournaments</Link>}
                  {/* A lost connection or a conflict may still have saved a version. */}
                  {(save.error.status === 0 || save.error.status === 409) && (
                    <Link className="text-link" to={scheduleWorkspacePath('/versions', id)}>Check saved versions</Link>
                  )}
                </Notice>
              )}
            </div>
            <div className="form-footer">
              <button className="btn btn-ghost" type="button" disabled={save.saving}
                onClick={() => { save.reset(); request.retry() }}>Check again</button>
              <button className="btn btn-primary" type="submit" disabled={!ready || !versionName.trim() || save.saving}>
                {save.saving ? 'Generating…' : 'Generate and save'}
              </button>
            </div>
          </form>

          <Panel title="Setup used for scheduling" subtitle="Change any of these before generating.">
            <ul className="link-list">
              <li><Link to={`/tournaments/${id}/edit`}>Tournament dates</Link></li>
              {setupLinks.map(([path, name]) => <li key={path}><Link to={scheduleWorkspacePath(path, id)}>{name}</Link></li>)}
            </ul>
          </Panel>
        </div>
      )}
    </>
  )
}

// /versions
export function LiveScheduleVersionsPage() {
  return (
    <LiveTournamentSelection clearScheduleVersion>
      {({ activeTournament, selector }) => <ScheduleVersionList tournament={activeTournament} selector={selector} />}
    </LiveTournamentSelection>
  )
}

function ScheduleVersionList({ tournament, selector, openLatest = false }) {
  const { id } = tournament
  const [query] = useSearchParams()
  const version = query.get('version')
  const { canGenerate } = useScheduleAccess()
  const load = useCallback((signal) => scheduleApi.list(id, signal), [id])
  const request = useApiResource(load)

  // /schedule without a version opens the newest saved version.
  if (openLatest && request.data?.length) {
    return <Navigate replace to={scheduleWorkspacePath('/schedule', id, request.data[0].versionId)} />
  }

  return (
    <>
      <PageHeader
        context={tournament.name}
        title={openLatest ? 'Fixtures' : 'Schedule versions'}
        description="Every generated schedule is saved as a read-only version."
        actions={<>
          {version && <Link className="btn btn-secondary" to={scheduleWorkspacePath('/schedule', id, version)}>Back to fixtures</Link>}
          {canGenerate && <Link className="btn btn-primary" to={scheduleWorkspacePath('/schedule/generate', id)}>Generate new version</Link>}
        </>}
      />
      <div className="page-toolbar">{selector}</div>

      {request.loading || request.error ? <TournamentRequestStatus {...request} subject="schedule versions" /> : (
        <Panel title="Versions" subtitle={plural(request.data.length, 'saved version')} flush>
          {request.data.length === 0 ? (
            <EmptyState icon={History} title="No schedule yet"
              actions={canGenerate && <Link className="btn btn-primary" to={scheduleWorkspacePath('/schedule/generate', id)}>Generate schedule</Link>}>
              {canGenerate ? 'Generate a schedule once the setup is complete.' : 'The organiser has not published a schedule yet.'}
            </EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table table-stack">
                <thead><tr><th>Version</th><th>Saved</th><th className="num">Fixtures</th><th><span className="sr-only">Open</span></th></tr></thead>
                <tbody>
                  {request.data.map((row, index) => (
                    <tr key={row.versionId}>
                      <td>
                        <span className="cell-main">{row.versionName}</span>
                        {index === 0 && <span className="cell-sub">Newest</span>}
                      </td>
                      <td data-label="Saved">{formatSavedDate(row.createdAt)}</td>
                      <td data-label="Fixtures" className="num">{row.matchCount}</td>
                      <td className="actions">
                        <Link className="btn btn-secondary btn-sm" to={scheduleWorkspacePath('/schedule', id, row.versionId)}>View fixtures</Link>
                      </td>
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

// /schedule?tournament=..&version=..
export function LiveSchedulePage() {
  const [query] = useSearchParams()
  const version = query.get('version')
  return (
    <LiveTournamentSelection clearScheduleVersion>
      {({ activeTournament, selector }) => version === null
        ? <ScheduleVersionList tournament={activeTournament} selector={selector} openLatest />
        : <SavedScheduleDetail key={version} tournament={activeTournament} selector={selector} version={version} />}
    </LiveTournamentSelection>
  )
}

function SavedScheduleDetail({ tournament, selector, version }) {
  const { id } = tournament
  const { state } = useLocation()
  const { canGenerate, canEnterResults } = useScheduleAccess()
  const load = useCallback((signal) => scheduleApi.get(id, version, signal), [id, version])
  const request = useApiResource(load)
  const schedule = request.data
  // The schedule response has team names only, so the team filter is built from the fixtures.
  const teams = schedule
    ? [...new Set(schedule.matches.flatMap(({ teamA, teamB }) => [teamA, teamB]))].sort().map((name) => ({ id: name, name }))
    : []

  return (
    <>
      <PageHeader
        context={tournament.name}
        title={schedule?.versionName ?? 'Fixtures'}
        description={schedule && `${plural(schedule.matchCount, 'fixture')}, saved ${formatSavedDate(schedule.createdAt)}. Times are local to the tournament (IST).`}
        actions={<>
          <Link className="btn btn-secondary" to={scheduleWorkspacePath('/versions', id, version)}>Versions</Link>
          {canEnterResults && <Link className="btn btn-secondary" to={scheduleWorkspacePath('/results', id)}>Results</Link>}
          <Link className="btn btn-secondary" to={scheduleWorkspacePath('/weather', id)}><CloudSun size={15} aria-hidden="true" /> Weather</Link>
          {canGenerate && <Link className="btn btn-primary" to={scheduleWorkspacePath('/schedule/generate', id)}>Generate new version</Link>}
        </>}
      />

      {request.loading || request.error ? (
        <>
          <div className="page-toolbar">{selector}</div>
          <TournamentRequestStatus {...request} subject="schedule version"
            notFoundTitle={request.error?.message?.startsWith('Tournament not found:') ? undefined : 'Schedule version not found'} />
        </>
      ) : (
        <>
          {state?.generatedVersionId === schedule.versionId && (
            <Notice tone="success">Schedule saved as {schedule.versionName}.</Notice>
          )}
          <ScheduleFixtures matches={schedule.matches} teams={teams} renderSelector={() => selector} />
        </>
      )}
    </>
  )
}
