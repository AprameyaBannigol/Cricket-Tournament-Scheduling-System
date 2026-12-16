import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CalendarDays, ChevronLeft, Eye, Shield, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { dashboardDestinationForRole, loginRoles, requiresRoleSessionSwitch, roleFromLoginPath } from '../auth/roleNavigation'
import { Field, LoadingState, Notice } from '../components/ui'

const roleIcons = { ADMIN: Shield, ORGANIZER: CalendarDays, TEAM_MANAGER: Users, VIEWER: Eye }

// Only follow ?next= when it points inside this app (never to another website).
function safeNextPath(value) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : null
}

export default function LoginPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const { role: rolePath } = useParams()
  const [searchParams] = useSearchParams()
  const nextPath = safeNextPath(searchParams.get('next'))
  const nextQuery = nextPath ? `?next=${encodeURIComponent(nextPath)}` : ''

  const selectedRole = roleFromLoginPath(rolePath)
  const selectedRoleInfo = loginRoles.find(({ role }) => role === selectedRole)
  const activeRoles = auth?.user?.roles ?? []
  const needsSessionSwitch = Boolean(selectedRole && auth && !auth.loading && auth.user
    && requiresRoleSessionSwitch(activeRoles, selectedRole))

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [switching, setSwitching] = useState(false)

  // An unknown role in the address (e.g. /login/captain) goes back to role selection.
  useEffect(() => {
    if (rolePath && !selectedRole) navigate('/login', { replace: true })
  }, [navigate, rolePath, selectedRole])

  // Already signed in with exactly this role: skip the form.
  useEffect(() => {
    if (selectedRole && auth && !auth.loading && auth.user && !needsSessionSwitch) {
      navigate(nextPath || dashboardDestinationForRole(selectedRole), { replace: true })
    }
  }, [auth, needsSessionSwitch, navigate, nextPath, selectedRole])

  async function endCurrentSession() {
    setSwitching(true)
    setError('')
    try {
      await auth.logout()
    } catch (requestError) {
      setError(requestError.message || 'Could not end the current session. Try again.')
    } finally {
      setSwitching(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!auth || submitting) return
    setSubmitting(true)
    setError('')
    try {
      // AuthContext.login rejects accounts that do not have the selected role.
      await auth.login(email, password, selectedRole)
      navigate(nextPath || dashboardDestinationForRole(selectedRole), { replace: true })
    } catch (requestError) {
      setError(requestError.message || 'Login failed. Check your email and password and try again.')
      setSubmitting(false)
    }
  }

  if (!selectedRole) {
    return (
      <div className="login-layout">
        <h1>Log in to TournamentHub</h1>
        <p className="page-description">Choose the role your account was given. You can only open the pages that role allows.</p>
        {auth?.error && <div className="mt"><Notice tone="error">{auth.error}</Notice></div>}
        <div className="role-grid">
          {loginRoles.map(({ role, label, description }) => {
            const Icon = roleIcons[role]
            return (
              <Link className="role-card" key={role} to={`/login/${role.toLowerCase().replaceAll('_', '-')}${nextQuery}`}>
                <span className="role-card-icon"><Icon size={19} /></span>
                <span><strong>{label}</strong><span>{description}</span></span>
              </Link>
            )
          })}
        </div>
        <p className="page-description small mt-lg">
          Accounts and roles are created by an administrator. Just looking around? <a className="text-link" href="/demo">Open the demo</a>.
        </p>
      </div>
    )
  }

  return (
    <div className="login-layout">
      <div className="login-card">
        <Link className="text-link small" to={`/login${nextQuery}`}><ChevronLeft size={15} /> Choose a different role</Link>

        {auth?.loading && <LoadingState message="Checking your session…" />}

        {!auth?.loading && needsSessionSwitch && (
          <>
            <h1>Switch to {selectedRoleInfo.label.toLowerCase()}</h1>
            <p className="muted">
              You are signed in as {activeRoles.map((role) => loginRoles.find((item) => item.role === role)?.label || role).join(', ')}.
              Log out first to sign in with a different role.
            </p>
            {error && <div className="mt"><Notice tone="error">{error}</Notice></div>}
            <button className="btn btn-primary btn-block mt-lg" type="button"
              onClick={endCurrentSession} disabled={switching}>
              {switching ? 'Logging out…' : 'Log out and continue'}
            </button>
          </>
        )}

        {!auth?.loading && !needsSessionSwitch && (
          <>
            <h1>{selectedRoleInfo.label}</h1>
            <p className="muted">Sign in with the account assigned to this role.</p>
            <form onSubmit={handleSubmit}>
              <Field label="Email address">
                <input type="email" autoComplete="username" required autoFocus
                  value={email} onChange={(event) => setEmail(event.target.value)} />
              </Field>
              <Field label="Password">
                <input type="password" autoComplete="current-password" required
                  value={password} onChange={(event) => setPassword(event.target.value)} />
              </Field>
              {error && <Notice tone="error">{error}</Notice>}
              {!auth && <Notice>Signing in is only available in the live workspace.</Notice>}
              <button className="btn btn-primary btn-block" type="submit" disabled={!auth || submitting}>
                {submitting ? 'Signing in…' : 'Log in'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
