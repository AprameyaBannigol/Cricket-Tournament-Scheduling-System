import { useCallback, useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, RefreshCw, Users } from 'lucide-react'
import { adminApi } from '../api/admin'
import { loginRoles } from '../auth/roleNavigation'
import { MIN_LENGTH, PASSPHRASE_LENGTH, passwordProblems, passwordStrength } from '../auth/passwordPolicy'
import { useAuth } from '../context/AuthContext'
import {
  Badge, EmptyState, Field, LoadingState, Modal, Notice, PageHeader, Panel, ScoreCell, Scoreboard,
} from '../components/ui'

const ROLES = ['ADMIN', 'ORGANIZER', 'TEAM_MANAGER', 'VIEWER']
const roleLabel = (role) => loginRoles.find((item) => item.role === role)?.label || role
const sameRoles = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())
// A native reset clears the browser's "user has interacted" flag, so emptied required fields
// are not shown in red (:user-invalid) after a successful submit. React state is reset right after.
const clearTouched = (form) => form?.reset()
const assignmentCount = (user) => (user?.tournaments?.length ?? 0) + (user?.teams?.length ?? 0)

export default function AdminDashboardPage() {
  const { user: signedIn } = useAuth()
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
  const [showPassword, setShowPassword] = useState(false)
  const [passwordTouched, setPasswordTouched] = useState(false)
  // The account dialog that is open: { kind: 'roles' | 'password' | 'assignments' | 'deactivate' | 'delete', userId }
  const [dialog, setDialog] = useState(null)
  const [dialogError, setDialogError] = useState('')
  const [roleDraft, setRoleDraft] = useState([])
  const [reset, setReset] = useState({ password: '', visible: false, touched: false })
  const actionRunning = useRef(false)              // blocks a second click before React re-renders

  // One request: the dashboard also returns every tournament and team for the assignment forms.
  const load = useCallback(async (signal) => {
    setLoading(true)
    setLoadError('')
    try {
      const dashboard = await adminApi.dashboard(signal)
      setData(dashboard)
      setTournaments((dashboard.tournaments ?? []).map((item) => ({ id: String(item.tournamentId), name: item.name })))
      setTeams((dashboard.teams ?? []).map((item) => ({
        id: String(item.teamId), name: item.name, tournamentName: item.tournamentName,
      })))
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

  // Runs one admin request at a time, shows the result and reloads the dashboard (one request).
  // Returns true when the request succeeded. `scope` says where the message appears: 'top' for the
  // forms at the top of the page, 'accounts' for actions in the Accounts table, so it is shown near them.
  // While a dialog is open, a failure is shown inside the dialog and the dialog stays open.
  async function runAction(key, request, successText, scope = 'top') {
    if (actionRunning.current) return false
    actionRunning.current = true
    setBusy(key)
    setMessage(null)
    setDialogError('')
    try {
      await request()
      setMessage({ tone: 'success', text: successText, scope })
    } catch (error) {
      const text = error.message || 'The request failed. Try again.'
      if (dialog) setDialogError(text)
      else setMessage({ tone: 'error', text, scope })
      return false
    } finally {
      actionRunning.current = false
      setBusy('')
    }
    await load()
    return true
  }

  function toggleNewAccountRole(role) {
    setNewAccount((current) => ({
      ...current,
      roles: current.roles.includes(role) ? current.roles.filter((item) => item !== role) : [...current.roles, role],
    }))
  }

  function openDialog(kind, user) {
    if (busy) return
    setDialogError('')
    setMessage(null)
    if (kind === 'roles') setRoleDraft([...user.roles])
    if (kind === 'password') setReset({ password: '', visible: false, touched: false })
    setDialog({ kind, userId: user.id })
  }

  function closeDialog() {
    if (busy) return
    setDialog(null)
    setDialogError('')
  }

  function toggleRoleDraft(role) {
    setRoleDraft((current) => (current.includes(role) ? current.filter((item) => item !== role) : [...current, role]))
  }

  async function handleSaveRoles(event) {
    event.preventDefault()
    const user = dialogUser
    if (await runAction(`roles-${user.id}`, () => adminApi.replaceRoles(user.id, roleDraft),
      `Roles for ${user.email} are now: ${roleDraft.map(roleLabel).join(', ')}.`, 'accounts')) setDialog(null)
  }

  async function handleResetPassword(event) {
    event.preventDefault()
    const user = dialogUser
    setReset((current) => ({ ...current, touched: true }))
    const problems = passwordProblems(reset.password, user.email)
    if (problems.length) {
      setDialogError(`Choose a stronger password. ${problems.join(' ')}`)
      return
    }
    const self = user.id === signedIn?.id
    const done = await runAction(`password-${user.id}`, () => adminApi.resetPassword(user.id, reset.password),
      self
        ? 'Your password was reset. You stay signed in here; your other sessions were signed out.'
        : `Password reset for ${user.email}. They were signed out everywhere; share the new password with them privately.`,
      'accounts')
    if (done) {
      setDialog(null)
      setReset({ password: '', visible: false, touched: false })
    }
  }

  async function handleDeactivate() {
    const user = dialogUser
    if (await runAction(`status-${user.id}`, () => adminApi.setEnabled(user.id, false),
      `${user.email} is deactivated and was signed out. Their roles and assignments are kept for when you reactivate them.`,
      'accounts')) setDialog(null)
  }

  function handleReactivate(user) {
    runAction(`status-${user.id}`, () => adminApi.setEnabled(user.id, true), `${user.email} can sign in again.`, 'accounts')
  }

  async function handleDelete() {
    const user = dialogUser
    if (await runAction(`delete-${user.id}`, () => adminApi.deleteAccount(user.id),
      `${user.email} was deleted. Tournaments, teams and match history are unchanged.`, 'accounts')) setDialog(null)
  }

  // The dialog stays open, so several assignments can be removed in a row.
  function handleUnassign(user, item) {
    const isTeam = item.teamId != null
    const name = isTeam ? `${item.name} (${item.tournamentName})` : item.name
    runAction(isTeam ? `team-${user.id}-${item.teamId}` : `tournament-${user.id}-${item.tournamentId}`,
      () => (isTeam ? adminApi.unassignTeam(user.id, item.teamId) : adminApi.unassignTournament(user.id, item.tournamentId)),
      `${user.email} no longer manages ${name}.`, 'accounts')
  }

  async function handleCreateAccount(event) {
    event.preventDefault()
    const form = event.currentTarget
    const email = newAccount.email.trim()
    setPasswordTouched(true)
    if (newAccount.roles.length === 0) {
      setMessage({ tone: 'error', text: 'Choose at least one role for the new account.' })
      return
    }
    const problems = passwordProblems(newAccount.password, email)
    if (problems.length) {
      setMessage({ tone: 'error', text: `Choose a stronger password. ${problems.join(' ')}` })
      return
    }
    const roles = newAccount.roles.map(roleLabel).join(', ')
    const created = await runAction('create', () => adminApi.createAccount({ ...newAccount, email }),
      `Account created for ${email} (${roles}).`)
    if (created) {
      clearTouched(form)
      setNewAccount({ email: '', password: '', roles: ['VIEWER'] })
      setPasswordTouched(false)
      setShowPassword(false)
    }
  }

  async function handleAssignOrganizer(event) {
    event.preventDefault()
    const form = event.currentTarget
    const user = users.find((item) => String(item.id) === organizerForm.userId)
    const tournament = tournaments.find((item) => item.id === organizerForm.tournamentId)
    const done = await runAction('organizer',
      () => adminApi.assignOrganizer(organizerForm.userId, organizerForm.tournamentId),
      `${user?.email ?? 'The organizer'} now manages ${tournament?.name ?? 'the tournament'}.`)
    if (done) {
      clearTouched(form)
      setOrganizerForm({ userId: '', tournamentId: '' })
    }
  }

  async function handleAssignManager(event) {
    event.preventDefault()
    const form = event.currentTarget
    const user = users.find((item) => String(item.id) === managerForm.userId)
    const team = teams.find((item) => item.id === managerForm.teamId)
    const done = await runAction('manager',
      () => adminApi.assignTeamManager(managerForm.userId, managerForm.teamId),
      `${user?.email ?? 'The team manager'} now manages ${team ? `${team.name} (${team.tournamentName})` : 'the team'}.`)
    if (done) {
      clearTouched(form)
      setManagerForm({ userId: '', teamId: '' })
    }
  }

  const users = data?.users ?? []
  const organizers = users.filter((user) => user.roles.includes('ORGANIZER'))
  const managers = users.filter((user) => user.roles.includes('TEAM_MANAGER'))
  const totalUsers = data?.totalUsers ?? users.length
  const problems = passwordProblems(newAccount.password, newAccount.email)
  const strength = passwordStrength(newAccount.password, newAccount.email)
  const anyBusy = busy !== ''
  // Looked up again after every reload, so an open dialog always shows the saved state.
  const dialogUser = dialog ? users.find((user) => user.id === dialog.userId) : null
  const activeAdmins = users.filter((user) => user.enabled && user.roles.includes('ADMIN')).length
  // Mirrors the server rules (the server has the final say): never your own account, never the last active admin.
  const protectedReason = (user) => {
    if (user.id === signedIn?.id) return 'You can\'t deactivate or delete your own account.'
    if (user.enabled && user.roles.includes('ADMIN') && activeAdmins <= 1) return 'At least one active administrator must remain.'
    return ''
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

  return (
    <>
      <PageHeader
        title="Administration"
        description="Create accounts, give people roles and decide who manages which tournament or team."
        actions={
          <button className="btn btn-secondary" type="button" disabled={loading || anyBusy} onClick={() => load()}>
            <RefreshCw size={15} /> {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        }
      />

      <div className="stack">
        {message && message.scope !== 'accounts' && <Notice tone={message.tone}>{message.text}</Notice>}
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
                <p className="panel-subtitle">Share the password with the person privately.</p>
              </div>
            </div>
            <fieldset className="panel-body form-grid" disabled={busy === 'create'}>
              <Field label="Email">
                <input required type="email" autoComplete="off" maxLength="320" value={newAccount.email}
                  onChange={(event) => setNewAccount({ ...newAccount, email: event.target.value })} />
              </Field>
              <PasswordField
                value={newAccount.password}
                visible={showPassword}
                onToggle={() => setShowPassword((current) => !current)}
                onChange={(password) => setNewAccount({ ...newAccount, password })}
                onBlur={() => setPasswordTouched(true)}
                problems={problems}
                strength={strength}
                showProblems={passwordTouched || newAccount.password.length >= MIN_LENGTH}
              />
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
              <button className="btn btn-primary" type="submit" disabled={anyBusy}>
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
          <form className="panel" onSubmit={handleAssignOrganizer}>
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
              <button className="btn btn-primary" type="submit" disabled={anyBusy || !organizers.length || !tournaments.length}>
                {busy === 'organizer' ? 'Saving…' : 'Assign organizer'}
              </button>
            </div>
          </form>

          <form className="panel" onSubmit={handleAssignManager}>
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
              <button className="btn btn-primary" type="submit" disabled={anyBusy || !managers.length || !teams.length}>
                {busy === 'manager' ? 'Saving…' : 'Assign team manager'}
              </button>
            </div>
          </form>
        </div>

        <Panel title="Accounts" subtitle={`${users.length} registered`} flush>
          {message?.scope === 'accounts' && <div className="panel-notice"><Notice tone={message.tone}>{message.text}</Notice></div>}
          {users.length === 0 ? (
            <EmptyState icon={Users} title="No accounts yet">Create the first account above.</EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table table-stack accounts-table">
                <thead>
                  <tr><th>Account</th><th>Status</th><th>Manages</th><th>Roles</th><th className="actions">Actions</th></tr>
                </thead>
                <tbody>
                  {users.map((user) => {
                    const self = user.id === signedIn?.id
                    const locked = protectedReason(user)
                    return (
                      <tr key={user.id}>
                        <td>
                          <span className="cell-main">{user.email}</span>
                          <span className="cell-sub">Account #{user.id}{self ? ' · You' : ''}</span>
                        </td>
                        <td data-label="Status"><Badge tone={user.enabled ? 'success' : 'danger'}>{user.enabled ? 'Active' : 'Deactivated'}</Badge></td>
                        <td data-label="Manages">
                          {user.tournaments?.map((item) => <span className="cell-sub" key={`t${item.tournamentId}`}>{item.name}</span>)}
                          {user.teams?.map((item) => <span className="cell-sub" key={`m${item.teamId}`}>{item.name} ({item.tournamentName})</span>)}
                          {!assignmentCount(user) && <span className="muted">Nothing assigned</span>}
                        </td>
                        <td data-label="Roles">
                          <div className="badge-list">
                            {ROLES.filter((role) => user.roles.includes(role)).map((role) => <Badge key={role}>{roleLabel(role)}</Badge>)}
                          </div>
                        </td>
                        <td className="actions" data-label="Actions">
                          <div className="row-actions">
                            <button className="btn btn-secondary btn-sm" type="button" disabled={anyBusy}
                              onClick={() => openDialog('roles', user)}>Edit roles</button>
                            <button className="btn btn-secondary btn-sm" type="button" disabled={anyBusy}
                              onClick={() => openDialog('password', user)}>Reset password</button>
                            <button className="btn btn-secondary btn-sm" type="button" disabled={anyBusy || !assignmentCount(user)}
                              title={assignmentCount(user) ? undefined : 'Nothing assigned'}
                              onClick={() => openDialog('assignments', user)}>Unassign</button>
                            {user.enabled ? (
                              <button className="btn btn-secondary btn-sm" type="button" disabled={anyBusy || Boolean(locked)}
                                title={locked || undefined} onClick={() => openDialog('deactivate', user)}>Deactivate</button>
                            ) : (
                              <button className="btn btn-secondary btn-sm" type="button" disabled={anyBusy}
                                onClick={() => handleReactivate(user)}>
                                {busy === `status-${user.id}` ? 'Reactivating…' : 'Reactivate'}
                              </button>
                            )}
                            <button className="btn btn-danger btn-sm" type="button" disabled={anyBusy || Boolean(locked)}
                              title={locked || undefined} onClick={() => openDialog('delete', user)}>Delete</button>
                          </div>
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

      <AccountDialogs
        dialog={dialog} user={dialogUser} self={dialogUser?.id === signedIn?.id} busy={busy} error={dialogError}
        onClose={closeDialog}
        roleDraft={roleDraft} onToggleRole={toggleRoleDraft} onSaveRoles={handleSaveRoles}
        reset={reset} setReset={setReset} onResetPassword={handleResetPassword}
        onUnassign={handleUnassign} onDeactivate={handleDeactivate} onDelete={handleDelete}
        onSwitchToDeactivate={() => { setDialogError(''); setDialog((current) => ({ ...current, kind: 'deactivate' })) }}
      />
    </>
  )
}

// The dialogs opened from the Actions column. `user` is the latest saved copy of the account.
function AccountDialogs({
  dialog, user, self, busy, error, onClose, roleDraft, onToggleRole, onSaveRoles, reset, setReset, onResetPassword,
  onUnassign, onDeactivate, onDelete, onSwitchToDeactivate,
}) {
  const kind = user ? dialog?.kind : null
  const saving = busy !== ''
  const errorNotice = error ? <Notice tone="error">{error}</Notice> : null
  const tournaments = user?.tournaments ?? []
  const teams = user?.teams ?? []
  const assignmentNames = [...tournaments.map((item) => item.name), ...teams.map((item) => `${item.name} (${item.tournamentName})`)]
  const keepsUnusedAssignments = (tournaments.length > 0 && !roleDraft.includes('ORGANIZER'))
    || (teams.length > 0 && !roleDraft.includes('TEAM_MANAGER'))
  const resetProblems = user ? passwordProblems(reset.password, user.email) : []
  const cancel = <button className="btn btn-ghost" type="button" onClick={onClose} disabled={saving}>Cancel</button>

  return (
    <>
      <Modal open={kind === 'roles'} busy={saving} onClose={onClose} title="Edit roles" description={user?.email}
        footer={<>
          {cancel}
          <button className="btn btn-primary" type="submit" form="roles-form"
            disabled={saving || roleDraft.length === 0 || sameRoles(roleDraft, user?.roles ?? [])}>
            {saving ? 'Saving…' : 'Save roles'}
          </button>
        </>}>
        <form id="roles-form" className="stack-sm" onSubmit={onSaveRoles}>
          {errorNotice}
          <div className="role-checks">
            {ROLES.map((role) => (
              <label className="checkbox-inline" key={role}>
                <input type="checkbox" checked={roleDraft.includes(role)} onChange={() => onToggleRole(role)}
                  disabled={self && role === 'ADMIN' && user?.roles.includes('ADMIN')} />
                {roleLabel(role)}
              </label>
            ))}
          </div>
          {self && <p className="field-hint">You can&apos;t remove Administrator from your own account.</p>}
          {roleDraft.length === 0 && <p className="field-hint">Choose at least one role.</p>}
          {keepsUnusedAssignments && (
            <p className="field-hint">
              Their tournament or team assignments are kept but give no access without the matching role. Use Unassign to remove them.
            </p>
          )}
          <p className="field-hint">If they are signed in with a role you remove, they are signed out at their next request.</p>
        </form>
      </Modal>

      <Modal open={kind === 'password'} busy={saving} onClose={onClose} title="Reset password" description={user?.email}
        footer={<>
          {cancel}
          <button className="btn btn-primary" type="submit" form="reset-password-form" disabled={saving}>
            {saving ? 'Resetting…' : 'Reset password'}
          </button>
        </>}>
        <form id="reset-password-form" className="stack-sm" onSubmit={onResetPassword}>
          {errorNotice}
          <PasswordField
            id="reset-password" label="New password"
            value={reset.password}
            visible={reset.visible}
            onToggle={() => setReset((current) => ({ ...current, visible: !current.visible }))}
            onChange={(password) => setReset((current) => ({ ...current, password }))}
            onBlur={() => setReset((current) => ({ ...current, touched: true }))}
            problems={resetProblems}
            strength={user ? passwordStrength(reset.password, user.email) : 0}
            showProblems={reset.touched || reset.password.length >= MIN_LENGTH}
          />
          <p className="field-hint">
            {self
              ? 'You stay signed in here. Your other sessions are signed out.'
              : 'They are signed out everywhere and must sign in with the new password. Share it with them privately.'}
          </p>
        </form>
      </Modal>

      <Modal open={kind === 'assignments'} busy={saving} onClose={onClose} title="Unassign" description={user?.email}
        footer={<button className="btn btn-secondary" type="button" onClick={onClose} disabled={saving}>Done</button>}>
        <div className="stack-sm">
          {errorNotice}
          {tournaments.length + teams.length === 0 ? (
            <p className="muted">Nothing assigned.</p>
          ) : (
            <ul className="assignment-list">
              {tournaments.map((item) => {
                const key = `tournament-${user.id}-${item.tournamentId}`
                return (
                  <li key={key}>
                    <span><span className="cell-main">{item.name}</span><span className="cell-sub">Tournament organizer</span></span>
                    <button className="btn btn-secondary btn-sm" type="button" disabled={saving} onClick={() => onUnassign(user, item)}>
                      {busy === key ? 'Removing…' : 'Unassign'}
                    </button>
                  </li>
                )
              })}
              {teams.map((item) => {
                const key = `team-${user.id}-${item.teamId}`
                return (
                  <li key={key}>
                    <span><span className="cell-main">{item.name}</span><span className="cell-sub">Team manager · {item.tournamentName}</span></span>
                    <button className="btn btn-secondary btn-sm" type="button" disabled={saving} onClick={() => onUnassign(user, item)}>
                      {busy === key ? 'Removing…' : 'Unassign'}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="field-hint">Unassigning removes only the link. The tournament, its teams and match history are not changed.</p>
        </div>
      </Modal>

      <Modal open={kind === 'deactivate'} busy={saving} onClose={onClose} title="Deactivate account" description={user?.email}
        footer={<>
          {cancel}
          <button className="btn btn-danger" type="button" disabled={saving} onClick={onDeactivate}>
            {saving ? 'Deactivating…' : 'Deactivate'}
          </button>
        </>}>
        <div className="stack-sm">
          {errorNotice}
          <p>They are signed out at their next request and can&apos;t sign in until you reactivate the account.</p>
          <p className="muted">Their roles and assignments are kept, so reactivating restores the same access.</p>
        </div>
      </Modal>

      <Modal open={kind === 'delete'} busy={saving} onClose={onClose} title="Delete account" description={user?.email}
        footer={<>
          {cancel}
          {user?.enabled && (
            <button className="btn btn-secondary" type="button" disabled={saving} onClick={onSwitchToDeactivate}>Deactivate instead</button>
          )}
          <button className="btn btn-danger" type="button" disabled={saving} onClick={onDelete}>
            {saving ? 'Deleting…' : 'Delete account'}
          </button>
        </>}>
        <div className="stack-sm">
          {errorNotice}
          <p>This permanently removes the account and its roles, and signs them out. It can&apos;t be undone.</p>
          {assignmentNames.length > 0 && (
            <>
              <p>These assignments are removed too:</p>
              <ul className="plain-list">{assignmentNames.map((name) => <li key={name}>{name}</li>)}</ul>
            </>
          )}
          <p className="muted">Tournaments, teams, fixtures and results are not affected. To keep the account for later, deactivate it instead.</p>
        </div>
      </Modal>
    </>
  )
}

const strengthLabels = ['Too weak', 'Acceptable', 'Good', 'Strong']

// Password input with a show/hide toggle, a strength meter and the rules it still breaks.
// The same rules run on the server (PasswordPolicy.java), which has the final say.
function PasswordField({
  id = 'new-account-password', label = 'Password', value, visible, onToggle, onChange, onBlur, problems, strength, showProblems,
}) {
  const hasValue = value.length > 0
  const helpId = `${id}-help`
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      <div className="password-input">
        <input id={id} required type={visible ? 'text' : 'password'} autoComplete="new-password"
          spellCheck="false" autoCapitalize="off" value={value} aria-describedby={helpId}
          aria-invalid={showProblems && problems.length > 0 ? 'true' : undefined}
          onChange={(event) => onChange(event.target.value)} onBlur={onBlur} />
        <button type="button" className="password-toggle" onClick={onToggle}
          aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}>
          {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
      </div>
      <div id={helpId} className="stack-xs">
        {hasValue && (
          <div className={`password-meter strength-${strength}`} aria-live="polite">
            <span className="password-meter-bars" aria-hidden="true"><span /><span /><span /></span>
            <span className="password-meter-label">{strengthLabels[strength]}</span>
          </div>
        )}
        {hasValue && showProblems && problems.length > 0 ? (
          <ul className="password-rules">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
        ) : (
          <span className="field-hint">
            At least {MIN_LENGTH} characters. Mix letters, numbers and symbols, or use a passphrase of {PASSPHRASE_LENGTH}+ characters.
          </span>
        )}
      </div>
    </div>
  )
}
