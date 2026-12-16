import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Users } from 'lucide-react'
import { adminApi } from '../api/admin'
import { listTournaments } from '../api/tournaments'
import { teamApi } from '../api/tournamentResources'
import { loginRoles } from '../auth/roleNavigation'
import {
  Badge, EmptyState, Field, LoadingState, Notice, PageHeader, Panel, ScoreCell, Scoreboard,
} from '../components/ui'

const ROLES = ['ADMIN', 'ORGANIZER', 'TEAM_MANAGER', 'VIEWER']
const roleLabel = (role) => loginRoles.find((item) => item.role === role)?.label || role
const sameRoles = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())

export default function AdminDashboardPage() {
  const [data, setData] = useState(null)
  const [tournaments, setTournaments] = useState([])
  const [teams, setTeams] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState('')            // which form is currently saving
  const [message, setMessage] = useState(null)    // { tone, text } shown after an action
  const [newAccount, setNewAccount] = useState({ email: '', password: '', roles: ['VIEWER'] })
  const [organizerForm, setOrganizerForm] = useState({ userId: '', tournamentId: '' })
  const [managerForm, setManagerForm] = useState({ userId: '', teamId: '' })
  const [roleDrafts, setRoleDrafts] = useState({}) // userId -> roles ticked in the table

  const load = useCallback(async (signal) => {
    setLoading(true)
    setLoadError('')
    try {
      const [dashboard, tournamentList] = await Promise.all([adminApi.dashboard(signal), listTournaments(signal)])
      // Team-manager assignment needs every team, so load the teams of each tournament.
      const teamLists = await Promise.all(tournamentList.map((tournament) => teamApi.list(tournament.id, signal)))
      const allTeams = teamLists.flat().map((team) => ({
        ...team,
        tournamentName: tournamentList.find((tournament) => tournament.id === team.tournamentId)?.name ?? 'Tournament',
      }))
      setData(dashboard)
      setTournaments(tournamentList)
      setTeams(allTeams)
      setRoleDrafts(Object.fromEntries((dashboard.users ?? []).map((user) => [user.id, [...user.roles]])))
    } catch (error) {
      if (!signal?.aborted) setLoadError(error.message || 'Could not load the administration data.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  // Runs one admin request, shows the result and reloads the dashboard.
  async function runAction(key, request, successText) {
    setBusy(key)
    setMessage(null)
    try {
      await request()
      setMessage({ tone: 'success', text: successText })
      await load()
    } catch (error) {
      setMessage({ tone: 'error', text: error.message || 'The request failed. Try again.' })
    } finally {
      setBusy('')
    }
  }

  function toggleNewAccountRole(role) {
    setNewAccount((current) => ({
      ...current,
      roles: current.roles.includes(role) ? current.roles.filter((item) => item !== role) : [...current.roles, role],
    }))
  }

  function toggleDraftRole(userId, role) {
    setRoleDrafts((current) => {
      const selected = current[userId] ?? []
      const next = selected.includes(role) ? selected.filter((item) => item !== role) : [...selected, role]
      return { ...current, [userId]: next }
    })
  }

  function handleCreateAccount(event) {
    event.preventDefault()
    if (newAccount.roles.length === 0) {
      setMessage({ tone: 'error', text: 'Choose at least one role for the new account.' })
      return
    }
    runAction('create', async () => {
      await adminApi.createAccount(newAccount)
      setNewAccount({ email: '', password: '', roles: ['VIEWER'] })
    }, `Account created for ${newAccount.email}.`)
  }

  if (loading && !data) return <LoadingState message="Loading the admin dashboard…" />
  if (loadError && !data) {
    return (
      <Panel>
        <EmptyState title="Could not load the admin dashboard"
          actions={<button className="btn btn-primary" type="button" onClick={() => load()}>Try again</button>}>
          {loadError}
        </EmptyState>
      </Panel>
    )
  }

  const users = data?.users ?? []
  const organizers = users.filter((user) => user.roles.includes('ORGANIZER'))
  const managers = users.filter((user) => user.roles.includes('TEAM_MANAGER'))
  const totalUsers = data?.totalUsers ?? users.length

  return (
    <>
      <PageHeader
        title="Administration"
        description="Create accounts, give people roles and decide who manages which tournament or team."
        actions={
          <button className="btn btn-secondary" type="button" disabled={loading} onClick={() => load()}>
            <RefreshCw size={15} /> {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        }
      />

      <div className="stack">
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        {loadError && <Notice tone="error">{loadError}</Notice>}

        <Scoreboard label="Totals">
          <ScoreCell value={totalUsers ?? '—'} label="Accounts" />
          <ScoreCell value={data?.totalTournaments ?? '—'} label="Tournaments" />
          <ScoreCell value={data?.totalTeams ?? '—'} label="Teams" />
        </Scoreboard>

        <div className="split">
          <form className="panel" onSubmit={handleCreateAccount}>
            <div className="panel-header">
              <div>
                <h2 className="panel-title">New account</h2>
                <p className="panel-subtitle">Share the temporary password with the person privately.</p>
              </div>
            </div>
            <fieldset className="panel-body form-grid" disabled={busy === 'create'}>
              <Field label="Email">
                <input required type="email" autoComplete="off" value={newAccount.email}
                  onChange={(event) => setNewAccount({ ...newAccount, email: event.target.value })} />
              </Field>
              <Field label="Temporary password" hint="12 to 72 characters">
                <input required type="password" minLength="12" maxLength="72" autoComplete="new-password"
                  value={newAccount.password}
                  onChange={(event) => setNewAccount({ ...newAccount, password: event.target.value })} />
              </Field>
              <div className="form-wide">
                <p className="field-label">Roles</p>
                <div className="role-checks mt-sm">
                  {ROLES.map((role) => (
                    <label className="checkbox-inline" key={role}>
                      <input type="checkbox" checked={newAccount.roles.includes(role)} onChange={() => toggleNewAccountRole(role)} />
                      {roleLabel(role)}
                    </label>
                  ))}
                </div>
              </div>
            </fieldset>
            <div className="form-footer">
              <span />
              <button className="btn btn-primary" type="submit" disabled={busy === 'create'}>
                {busy === 'create' ? 'Creating…' : 'Create account'}
              </button>
            </div>
          </form>

          <Panel title="Accounts by role">
            <div className="stack-sm">
              {ROLES.map((role) => {
                const count = data?.usersByRole?.[role] ?? 0
                return (
                  <div className="bar-row" key={role}>
                    <span className="bar-label">{roleLabel(role)}</span>
                    <div className="bar-track"><div className="bar-fill" style={{ width: `${totalUsers ? (count / totalUsers) * 100 : 0}%` }} /></div>
                    <span className="bar-value">{count}</span>
                  </div>
                )
              })}
            </div>
            <p className="muted small mt">One account can hold several roles.</p>
          </Panel>
        </div>

        <div className="grid-2">
          <form className="panel" onSubmit={(event) => {
            event.preventDefault()
            runAction('organizer', () => adminApi.assignOrganizer(organizerForm.userId, organizerForm.tournamentId), 'Organizer assigned to the tournament.')
          }}>
            <div className="panel-header"><h2 className="panel-title">Assign an organizer</h2></div>
            <fieldset className="panel-body stack-sm" disabled={busy === 'organizer'}>
              <Field label="Organizer">
                <select required value={organizerForm.userId} onChange={(event) => setOrganizerForm({ ...organizerForm, userId: event.target.value })}>
                  <option value="">Select an organizer</option>
                  {organizers.map((user) => <option key={user.id} value={user.id}>{user.email}</option>)}
                </select>
              </Field>
              <Field label="Tournament">
                <select required value={organizerForm.tournamentId} onChange={(event) => setOrganizerForm({ ...organizerForm, tournamentId: event.target.value })}>
                  <option value="">Select a tournament</option>
                  {tournaments.map((tournament) => <option key={tournament.id} value={tournament.id}>{tournament.name}</option>)}
                </select>
              </Field>
              {(!organizers.length || !tournaments.length) && (
                <p className="field-hint">You need at least one organizer account and one tournament first.</p>
              )}
            </fieldset>
            <div className="form-footer">
              <span />
              <button className="btn btn-primary" type="submit" disabled={busy === 'organizer' || !organizers.length || !tournaments.length}>
                {busy === 'organizer' ? 'Saving…' : 'Assign organizer'}
              </button>
            </div>
          </form>

          <form className="panel" onSubmit={(event) => {
            event.preventDefault()
            runAction('manager', () => adminApi.assignTeamManager(managerForm.userId, managerForm.teamId), 'Team manager assigned to the team.')
          }}>
            <div className="panel-header"><h2 className="panel-title">Assign a team manager</h2></div>
            <fieldset className="panel-body stack-sm" disabled={busy === 'manager'}>
              <Field label="Team manager">
                <select required value={managerForm.userId} onChange={(event) => setManagerForm({ ...managerForm, userId: event.target.value })}>
                  <option value="">Select a team manager</option>
                  {managers.map((user) => <option key={user.id} value={user.id}>{user.email}</option>)}
                </select>
              </Field>
              <Field label="Team">
                <select required value={managerForm.teamId} onChange={(event) => setManagerForm({ ...managerForm, teamId: event.target.value })}>
                  <option value="">Select a team</option>
                  {teams.map((team) => <option key={team.id} value={team.id}>{team.name} ({team.tournamentName})</option>)}
                </select>
              </Field>
              {(!managers.length || !teams.length) && (
                <p className="field-hint">You need at least one team manager account and one registered team first.</p>
              )}
            </fieldset>
            <div className="form-footer">
              <span />
              <button className="btn btn-primary" type="submit" disabled={busy === 'manager' || !managers.length || !teams.length}>
                {busy === 'manager' ? 'Saving…' : 'Assign team manager'}
              </button>
            </div>
          </form>
        </div>

        <Panel title="Accounts" subtitle={`${users.length} registered`} flush>
          {users.length === 0 ? (
            <EmptyState icon={Users} title="No accounts yet">Create the first account above.</EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table table-stack">
                <thead>
                  <tr><th>Account</th><th>Status</th><th>Manages</th><th>Roles</th><th><span className="sr-only">Save</span></th></tr>
                </thead>
                <tbody>
                  {users.map((user) => {
                    const draft = roleDrafts[user.id] ?? []
                    const unchanged = sameRoles(draft, user.roles)
                    return (
                      <tr key={user.id}>
                        <td>
                          <span className="cell-main">{user.email}</span>
                          <span className="cell-sub">Account #{user.id}</span>
                        </td>
                        <td data-label="Status"><Badge tone={user.enabled ? 'success' : 'danger'}>{user.enabled ? 'Active' : 'Disabled'}</Badge></td>
                        <td data-label="Manages">
                          {user.tournaments?.map((item) => <span className="cell-sub" key={`t${item.tournamentId}`}>{item.name}</span>)}
                          {user.teams?.map((item) => <span className="cell-sub" key={`m${item.teamId}`}>{item.name} ({item.tournamentName})</span>)}
                          {!user.tournaments?.length && !user.teams?.length && <span className="muted">Nothing assigned</span>}
                        </td>
                        <td data-label="Roles">
                          <div className="role-checks">
                            {ROLES.map((role) => (
                              <label className="checkbox-inline" key={role}>
                                <input type="checkbox" checked={draft.includes(role)} onChange={() => toggleDraftRole(user.id, role)} />
                                {roleLabel(role)}
                              </label>
                            ))}
                          </div>
                        </td>
                        <td className="actions">
                          <button className="btn btn-secondary btn-sm" type="button"
                            disabled={busy === `roles-${user.id}` || draft.length === 0 || unchanged}
                            onClick={() => runAction(`roles-${user.id}`, () => adminApi.replaceRoles(user.id, draft), `Roles updated for ${user.email}.`)}>
                            {busy === `roles-${user.id}` ? 'Saving…' : 'Save roles'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </>
  )
}
