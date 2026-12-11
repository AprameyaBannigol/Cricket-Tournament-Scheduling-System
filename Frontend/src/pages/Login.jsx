import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, CalendarDays, ChevronLeft, Eye, Shield, Users } from 'lucide-react'
import { dashboardDestinationForRole, loginRoles, requiresRoleSessionSwitch, roleFromLoginPath } from '../auth/roleNavigation'
import { useAuth } from '../context/AuthContext'

const roleIcons = { ADMIN: Shield, ORGANIZER: CalendarDays, TEAM_MANAGER: Users, VIEWER: Eye }

export default function LoginPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const { role: rolePath } = useParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [switchingSession, setSwitchingSession] = useState(false)
  const [sessionError, setSessionError] = useState('')
  const selectedRole = roleFromLoginPath(rolePath)
  const activeRoles = auth?.user?.roles ?? []
  const existingSessionNeedsSwitch = Boolean(selectedRole && auth && !auth.loading && auth.user
    && requiresRoleSessionSwitch(activeRoles, selectedRole))

  useEffect(() => {
    if (rolePath && !selectedRole) navigate('/login', { replace: true })
  }, [navigate, rolePath, selectedRole])

  useEffect(() => {
    if (selectedRole && auth && !auth.loading && auth.user && !existingSessionNeedsSwitch) {
      const destination = dashboardDestinationForRole(selectedRole)
      if (destination) navigate(destination, { replace: true })
    }
  }, [auth, existingSessionNeedsSwitch, navigate, selectedRole])

  async function switchAccountRole() {
    setSwitchingSession(true)
    setSessionError('')
    try {
      await auth.logout()
    } catch (requestError) {
      setSessionError(requestError.message || 'Could not end the current session. Please retry.')
    } finally {
      setSwitchingSession(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (!auth) return
    setSubmitting(true)
    setError('')
    try {
      const account = await auth.login(email, password, selectedRole)
      if (!account.roles?.includes(selectedRole)) {
        throw new Error('This account is not assigned to the selected role. Choose an assigned role or contact an administrator.')
      }
      const destination = dashboardDestinationForRole(selectedRole)
      if (!destination) throw new Error('Choose one of the four available roles to continue.')
      navigate(destination, { replace: true })
    } catch (requestError) {
      setError(requestError.message || 'Login failed. Check your email and password, then try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={`workspace-page ${selectedRole ? 'narrow-page' : 'login-selection-page'}`}>
      {!selectedRole ? <section className="login-role-section">
        <span className="eyebrow">WELCOME TO CRICCRAFT</span>
        <h1>Choose your role</h1>
        <p>Select how you use CricCraft to continue to sign in.</p>
        <div className="login-role-grid">
          {loginRoles.map(({ role, description }) => {
            const Icon = roleIcons[role]
            return <Link className="login-role-card" to={`/login/${role.toLowerCase().replaceAll('_', '-')}`} key={role}>
              <span className="login-role-icon"><Icon size={18} strokeWidth={1.8} /></span>
              <span className="login-role-copy"><strong>{role}</strong><span>{description}</span></span>
              <ArrowRight className="login-role-arrow" size={16} />
            </Link>
          })}
        </div>
      </section> : auth?.loading ? <section className="simple-form-card"><p role="status">Checking your existing session…</p></section>
      : existingSessionNeedsSwitch ? <section className="simple-form-card">
        <span className="eyebrow">CURRENT SESSION</span>
        <h1>Switch to {selectedRole.replaceAll('_', ' ')}</h1>
        <p>You are signed in as {activeRoles.join(', ')}. End this session before signing in with another role.</p>
        {sessionError && <p className="form-message" role="alert">{sessionError}</p>}
        <button className="button button-primary button-full" type="button" onClick={switchAccountRole} disabled={switchingSession}>
          {switchingSession ? 'Signing out…' : 'Log out and continue'}
        </button>
      </section> : <section className="simple-form-card">
        <Link className="login-back-link" to="/login"><ChevronLeft size={15} /> Back to role selection</Link>
        <span className="eyebrow">{selectedRole.replaceAll('_', ' ')}</span>
        <h1>{loginRoles.find(({ role }) => role === selectedRole)?.label} login</h1>
        <p>Sign in with the account assigned to this role.</p>
        <form onSubmit={submit}>
          <label>Email address<input type="email" placeholder="you@club.org" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label>Password<input type="password" placeholder="Your password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          {error && <p className="form-message" role="alert">{error}</p>}
          {!auth && <p className="form-message" role="status">Sign in is available in the live workspace.</p>}
          <button className="button button-primary button-full" type="submit" disabled={!auth || submitting}>{submitting ? 'Signing in…' : 'Continue'} <ArrowRight size={16} /></button>
        </form>
        <p className="form-footnote">Accounts and role assignments are managed by an administrator.</p>
      </section>}
    </div>
  )
}
