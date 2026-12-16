import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Search, Trash2, Trophy } from 'lucide-react'
import { listTournaments } from '../api/tournaments'
import { useApiResource } from '../api/useApiResource'
import { useAuth } from '../context/AuthContext'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import { EmptyState, LoadingState, Notice, PageHeader, Panel, Segmented, StatusBadge } from '../components/ui'
import { formatDateRange } from '../utils/format'

const statusFilters = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'In progress' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
]

export default function TournamentsPage() {
  const { data, loading, error, retry } = useApiResource(listTournaments)
  const auth = useAuth()
  const roles = auth?.user?.roles ?? []
  // Signed-out visitors see the button too; the create page asks them to log in.
  const canCreate = !auth?.user || roles.includes('ADMIN') || roles.includes('ORGANIZER')

  return <TournamentList tournaments={data ?? []} loading={loading} error={error} retry={retry} canCreate={canCreate} />
}

export function DemoTournamentsPage() {
  const { tournaments, teams, removeTournament } = useTournamentSetup()
  const withTeamCounts = tournaments.map((tournament) => ({
    ...tournament,
    teams: teams.filter((team) => team.tournamentId === tournament.id).length || tournament.teams,
  }))
  return <TournamentList tournaments={withTeamCounts} removeTournament={removeTournament} canCreate showTeams />
}

function TournamentList({ tournaments, loading, error, retry, removeTournament, canCreate, showTeams = false }) {
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [message, setMessage] = useState(null)

  function deleteTournament(tournament) {
    if (!window.confirm(`Delete "${tournament.name}" with its teams, fixtures, saved schedules and conflicts?`)) return
    try {
      removeTournament(tournament.id)
      setMessage({ tone: 'success', text: `Deleted ${tournament.name}.` })
    } catch (deleteError) {
      setMessage({ tone: 'error', text: deleteError.message || 'Could not delete this tournament.' })
    }
  }

  const query = search.trim().toLowerCase()
  const visible = tournaments.filter((tournament) => {
    const statusMatches = filter === 'all' || tournament.status === filter
    const text = `${tournament.name} ${tournament.format ?? ''} ${tournament.hostInstitution ?? ''}`.toLowerCase()
    return statusMatches && (!query || text.includes(query))
  })

  return (
    <>
      <PageHeader
        title="Tournaments"
        description="Every competition in this workspace. Open one to see its details, teams and fixtures."
        actions={canCreate && (
          <Link className="btn btn-primary" to="/tournaments/create"><Plus size={16} /> Create tournament</Link>
        )}
      />

      <div className="page-toolbar">
        <label className="search-input">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Search tournaments</span>
          <input type="search" placeholder="Search by name, format or host" value={search}
            onChange={(event) => setSearch(event.target.value)} />
        </label>
        <Segmented label="Filter by status" options={statusFilters} value={filter} onChange={setFilter} />
      </div>

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      <Panel flush>
        {loading && <LoadingState message="Loading tournaments…" />}

        {error && (
          <EmptyState title="Could not load tournaments"
            actions={<button className="btn btn-secondary" type="button" onClick={retry}>Try again</button>}>
            {error.message}
          </EmptyState>
        )}

        {!loading && !error && tournaments.length === 0 && (
          <EmptyState icon={Trophy} title="No tournaments yet"
            actions={canCreate && <Link className="btn btn-primary" to="/tournaments/create">Create the first one</Link>}>
            Once a tournament is created it will be listed here.
          </EmptyState>
        )}

        {!loading && !error && tournaments.length > 0 && visible.length === 0 && (
          <EmptyState title="No tournaments match"
            actions={<button className="btn btn-secondary" type="button" onClick={() => { setSearch(''); setFilter('all') }}>Clear search and filter</button>}>
            Try a different name or status.
          </EmptyState>
        )}

        {!loading && !error && visible.length > 0 && (
          <div className="table-wrap">
            <table className="table table-stack">
              <thead>
                <tr>
                  <th>Tournament</th>
                  <th>Format</th>
                  {showTeams && <th className="num">Teams</th>}
                  <th>Dates</th>
                  <th>Status</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((tournament) => (
                  <tr key={tournament.id}>
                    <td>
                      <Link className="tournament-name" to={`/tournaments/${tournament.id}`}>{tournament.name}</Link>
                      {tournament.hostInstitution && <span className="cell-sub">{tournament.hostInstitution}</span>}
                    </td>
                    <td data-label="Format">{tournament.format || '—'}</td>
                    {showTeams && <td data-label="Teams" className="num">{tournament.teams ?? '—'}</td>}
                    <td data-label="Dates">{formatDateRange(tournament.startDate, tournament.endDate)}</td>
                    <td data-label="Status">
                      {tournament.status ? <StatusBadge status={tournament.status} /> : <span className="muted">{tournament.statusCode || 'Not set'}</span>}
                    </td>
                    <td className="actions">
                      <Link className="btn btn-secondary btn-sm" to={`/tournaments/${tournament.id}`}>Open</Link>
                      {removeTournament && (
                        <button className="icon-btn danger" type="button" aria-label={`Delete ${tournament.name}`}
                          title="Delete tournament" onClick={() => deleteTournament(tournament)}>
                          <Trash2 size={16} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {!loading && !error && tournaments.length > 0 && (
        <p className="muted small mt" aria-live="polite">
          Showing {visible.length} of {tournaments.length} tournaments
        </p>
      )}
    </>
  )
}
