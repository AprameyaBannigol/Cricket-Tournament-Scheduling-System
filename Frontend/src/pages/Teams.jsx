import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, Pencil, Plus, Search, Trash2, Users } from 'lucide-react'
import { teamApi } from '../api/tournamentResources'
import LiveTournamentResources from '../components/LiveTournamentResources'
import { useResourceEditor } from '../components/useResourceEditor'
import { teamRules, teamFieldNames } from '../utils/validation'
import { useAuth } from '../context/AuthContext'
import { useTournamentSetup } from '../context/TournamentSetupContext'
import { EmptyState, Field, Modal, Notice, PageHeader, Panel, ScoreCell, Scoreboard, StatusBadge, ValidationSummary } from '../components/ui'

const blankTeam = { name: '', college: '', department: '', captain: '', squadSize: 15, pool: 'Pool A' }
const pools = ['Pool A', 'Pool B', 'Pool C', 'Pool D']

export default function TeamsPage() {
  return <LiveTournamentResources api={teamApi} subject="teams" View={TeamsView} />
}

export function DemoTeamsPage() {
  const { teams, tournaments, activeTournament, setActiveTournament, addTeam, updateTeam, removeTeam, updateStepStatus } = useTournamentSetup()
  const [searchParams] = useSearchParams()
  const requestedTournamentId = searchParams.get('tournament')

  // /teams?tournament=... (used after creating a demo tournament) selects that tournament.
  useEffect(() => {
    if (requestedTournamentId) setActiveTournament(requestedTournamentId)
  }, [requestedTournamentId, setActiveTournament])

  function save(form, editingId) {
    if (editingId) updateTeam(editingId, { ...form, squadSize: Number(form.squadSize) })
    else addTeam({ ...form, tournamentId: activeTournament?.id, status: 'Registered' })
    updateStepStatus('teams', 'Completed')
  }

  const selector = (
    <label className="tournament-picker">
      Tournament
      <select value={activeTournament?.id || ''} onChange={(event) => setActiveTournament(event.target.value)}>
        {tournaments.map((tournament) => <option key={tournament.id} value={tournament.id}>{tournament.name}</option>)}
      </select>
    </label>
  )

  return (
    <TeamsView key={activeTournament?.id} demo activeTournament={activeTournament} selector={selector}
      records={teams.filter((team) => team.tournamentId === activeTournament?.id)}
      save={save} removeTeam={removeTeam} />
  )
}

function TeamsView({ demo = false, activeTournament, selector, records: teams, save, removeTeam }) {
  const auth = useAuth()
  const roles = auth?.user?.roles ?? []
  const isOrganizer = demo || roles.includes('ADMIN') || roles.includes('ORGANIZER')
  const nextStepPath = demo ? '/setup/match-config' : `/setup/match-config?tournament=${activeTournament.id}`

  const [query, setQuery] = useState('')
  const editor = useResourceEditor(blankTeam, save, 'Team', demo ? undefined : { rules: teamRules, fieldNames: teamFieldNames })
  const { form, setForm } = editor

  const visibleTeams = teams.filter((team) =>
    `${team.name} ${team.college ?? ''} ${team.pool ?? ''} ${team.captain ?? ''}`.toLowerCase().includes(query.toLowerCase()))
  const poolCount = new Set(teams.map((team) => team.pool).filter(Boolean)).size
  const editingPool = teams.find(({ id }) => id === editor.editingId)?.pool

  function confirmRemove(team) {
    if (window.confirm(`Remove ${team.name} from this tournament?`)) removeTeam(team.id)
  }

  return (
    <>
      <PageHeader
        context={activeTournament?.name}
        title="Teams"
        description="Registered sides with their captains, squad sizes and groups."
        actions={<button className="btn btn-primary" type="button" onClick={() => editor.open()}><Plus size={16} /> Register team</button>}
      />

      <div className="stack">
        <div className="page-toolbar">
          {selector}
          <label className="search-input">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Search teams</span>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search teams, captains or groups" />
          </label>
        </div>

        {editor.success && <Notice tone="success">{editor.success}</Notice>}

        <Scoreboard label="Team summary">
          <ScoreCell value={teams.length} label="Teams registered" />
          <ScoreCell value={poolCount} label="Groups used" />
          <ScoreCell value={teams.reduce((total, team) => total + (Number(team.squadSize) || 0), 0)} label="Players in squads" />
        </Scoreboard>

        <Panel flush>
          {teams.length === 0 ? (
            <EmptyState icon={Users} title="No teams registered"
              actions={<button className="btn btn-primary" type="button" onClick={() => editor.open()}>Register the first team</button>}>
              Teams need to be registered before a schedule can be generated.
            </EmptyState>
          ) : visibleTeams.length === 0 ? (
            <EmptyState title="No teams match your search" />
          ) : (
            <div className="table-wrap">
              <table className="table table-stack">
                <thead>
                  <tr><th>Team</th><th>Captain</th><th className="num">Squad</th><th>Group</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr>
                </thead>
                <tbody>
                  {visibleTeams.map((team) => (
                    <tr key={team.id}>
                      <td>
                        <span className="cell-main">{team.name}</span>
                        <span className="cell-sub">{[team.college, team.department].filter(Boolean).join(', ') || 'No institution'}</span>
                      </td>
                      <td data-label="Captain">{team.captain || <span className="muted">Not named</span>}</td>
                      <td data-label="Squad" className="num">{team.squadSize ?? '—'}</td>
                      <td data-label="Group">{team.pool || <span className="muted">None</span>}</td>
                      <td data-label="Status">{team.status ? <StatusBadge status={team.status} /> : <span className="muted">—</span>}</td>
                      <td className="actions">
                        <button className="icon-btn" type="button" aria-label={`Edit ${team.name}`} onClick={() => editor.open(team)}>
                          <Pencil size={16} />
                        </button>
                        {removeTeam && (
                          <button className="icon-btn danger" type="button" aria-label={`Remove ${team.name}`} onClick={() => confirmRemove(team)}>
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
          {isOrganizer && (
            <div className="panel-footer">
              <span className="muted small">Next step: set the overs and points system.</span>
              <Link className="btn btn-primary btn-sm" to={nextStepPath}>Match rules <ArrowRight size={15} /></Link>
            </div>
          )}
        </Panel>

        {demo && <Notice tone="demo">Changes are saved in this browser and stay after a refresh.</Notice>}
      </div>

      <Modal open={Boolean(form)} busy={editor.saving} onClose={editor.close}
        title={editor.editingId ? 'Edit team' : 'Register a team'}
        description={activeTournament?.name}
        footer={<>
          <button className="btn btn-ghost" type="button" disabled={editor.saving} onClick={editor.close}>Cancel</button>
          <button className="btn btn-primary" type="submit" form="team-form" disabled={editor.saving}>
            {editor.saving ? 'Saving…' : editor.editingId ? 'Save changes' : 'Register team'}
          </button>
        </>}>
        {form && (
          <form id="team-form" noValidate={!demo} onSubmit={editor.submit}>
            <fieldset className="form-grid" disabled={editor.saving}>
              <Field label="Team name" error={editor.fieldErrors.name} className="form-wide">
                <input required autoFocus maxLength={255} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
              </Field>
              <Field label="Institution or club" error={editor.fieldErrors.college}>
                <input required={demo} value={form.college ?? ''} onChange={(event) => setForm({ ...form, college: event.target.value })} />
              </Field>
              <Field label="Department or side" error={editor.fieldErrors.department}>
                <input value={form.department ?? ''} onChange={(event) => setForm({ ...form, department: event.target.value })} placeholder="e.g. First XI" />
              </Field>
              <Field label="Captain" error={editor.fieldErrors.captain}>
                <input value={form.captain ?? ''} onChange={(event) => setForm({ ...form, captain: event.target.value })} />
              </Field>
              <Field label="Squad size" error={editor.fieldErrors.squadSize} hint={demo ? '11 to 25 players' : undefined}>
                <input type="number" min={demo ? 11 : 1} max={demo ? 25 : 2147483647} value={form.squadSize ?? ''}
                  onChange={(event) => setForm({ ...form, squadSize: event.target.value })} />
              </Field>
              <Field label="Group" error={editor.fieldErrors.pool}>
                <select value={form.pool ?? ''} onChange={(event) => setForm({ ...form, pool: event.target.value })}>
                  {!demo && <option value="">No group</option>}
                  {editingPool && !pools.includes(editingPool) && <option>{editingPool}</option>}
                  {pools.map((pool) => <option key={pool}>{pool}</option>)}
                </select>
              </Field>
            </fieldset>
            <ValidationSummary className="mt" errors={editor.validationErrors} />
            {editor.error && <div className="mt"><Notice tone="error">{editor.error}</Notice></div>}
          </form>
        )}
      </Modal>
    </>
  )
}
