import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { loginRoles } from '../auth/roleNavigation'
import { useAuth } from '../context/AuthContext'
import { Notice, PageHeader, Panel } from '../components/ui'
import { getSavedTheme, saveTheme } from '../theme'

const themes = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Match my device' },
]

// The demo context saves its data under this localStorage key (see TournamentSetupContext.jsx).
const DEMO_STORAGE_KEY = 'tournamenthub-demo-v2'

// /settings. Only shows settings that actually work: the backend has no endpoints for
// changing a password, a profile or notifications, so those are listed as unavailable.
export default function SettingsPage({ demo = false }) {
  const [theme, setTheme] = useState(getSavedTheme)

  function chooseTheme(choice) {
    setTheme(choice)
    saveTheme(choice)
  }

  return (
    <>
      <PageHeader title="Settings" description="Your account and how TournamentHub looks on this device." />

      <div className="settings-column">
        {demo ? <DemoWorkspacePanel /> : <AccountPanel />}

        <Panel title="Appearance" subtitle="Saved in this browser.">
          <div className="theme-options" role="radiogroup" aria-label="Colour theme">
            {themes.map((option) => (
              <button key={option.value} type="button" role="radio" aria-checked={theme === option.value}
                className={`theme-option ${theme === option.value ? 'active' : ''}`}
                onClick={() => chooseTheme(option.value)}>
                <span className={`theme-preview ${option.value}`} aria-hidden="true" />
                <span>{option.label}</span>
              </button>
            ))}
          </div>
        </Panel>

        {!demo && (
          <Panel title="Not available yet">
            <p className="muted">
              The server does not support these yet, so they cannot be changed here:
            </p>
            <ul className="plain-list">
              <li>Changing your password or email address. Ask an administrator.</li>
              <li>Profile name and photo.</li>
              <li>Email or in-app notifications.</li>
            </ul>
          </Panel>
        )}
      </div>
    </>
  )
}

function AccountPanel() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const user = auth.user
  const userRoles = loginRoles.filter(({ role }) => user.roles?.includes(role))

  async function logOut() {
    setError('')
    setLoggingOut(true)
    try {
      await auth.logout()
      navigate('/login', { replace: true })
    } catch {
      setError('Could not log out. Check your connection and try again.')
      setLoggingOut(false)
    }
  }

  return (
    <Panel title="Account"
      footer={(
        <button className="btn btn-secondary" type="button" onClick={logOut} disabled={loggingOut}>
          <LogOut size={15} aria-hidden="true" /> {loggingOut ? 'Logging out…' : 'Log out'}
        </button>
      )}>
      <dl className="facts">
        <dt>Email</dt>
        <dd>{user.email}</dd>
        <dt>Roles</dt>
        <dd>{userRoles.length ? userRoles.map(({ label }) => label).join(', ') : 'No roles assigned'}</dd>
        {userRoles.length > 0 && (
          <>
            <dt>Dashboards</dt>
            <dd className="row">
              {userRoles.map(({ role, path, label }) => <Link key={role} className="text-link" to={path}>{label}</Link>)}
            </dd>
          </>
        )}
      </dl>
      <p className="muted small mt">Roles are assigned by an administrator.</p>
      {error && <Notice tone="error">{error}</Notice>}
    </Panel>
  )
}

function DemoWorkspacePanel() {
  function resetDemo() {
    if (!window.confirm('Reset the demo? Tournaments, teams, fixtures and results you changed will be replaced with the original sample data.')) return
    try {
      window.localStorage.removeItem(DEMO_STORAGE_KEY)
    } catch {
      // If storage is blocked, nothing was saved, so a reload already shows the sample data.
    }
    window.location.reload()
  }

  return (
    <Panel title="Demo workspace"
      footer={<button className="btn btn-danger" type="button" onClick={resetDemo}>Reset demo data</button>}>
      <p>
        The demo has no account. Everything you change is saved in this browser only and never sent to the server.
      </p>
      <p className="muted small mt">
        To use real tournaments, <a className="text-link" href="/login">log in to the live workspace</a>.
      </p>
    </Panel>
  )
}
