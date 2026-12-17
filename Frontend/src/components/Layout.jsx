import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  BarChart3, CalendarCheck, CalendarDays, ClipboardList, Clock3, CloudSun, Flag, GitBranch, LayoutDashboard,
  ListOrdered, LogIn, LogOut, MapPin, Menu, Route, Settings, ShieldCheck, SlidersHorizontal,
  Sparkles, Trophy, TriangleAlert, UserRound, Users, X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { loginRoles } from '../auth/roleNavigation'
import { scheduleWorkspacePath } from '../api/schedules'
import { BallMark } from './ui'

const ORGANIZERS = ['ADMIN', 'ORGANIZER']

// The sidebar menu. `roles` limits a link to those roles in the live workspace
// (the demo shows every link). `only` marks links that exist in just one mode.
const navGroups = [
  {
    title: 'Setup',
    links: [
      { to: '/setup/details', label: 'Tournament details', icon: ClipboardList, only: 'demo' },
      { to: '/teams', label: 'Teams', icon: Users, roles: ['ADMIN', 'ORGANIZER', 'TEAM_MANAGER'] },
      { to: '/stadiums', label: 'Stadiums', icon: MapPin, roles: ORGANIZERS },
      { to: '/officials', label: 'Officials', icon: ShieldCheck, roles: ORGANIZERS },
      { to: '/setup/match-config', label: 'Match rules', icon: Clock3, roles: ORGANIZERS },
      { to: '/availability', label: 'Availability', icon: CalendarCheck, roles: ORGANIZERS },
      { to: '/setup/constraints', label: 'Constraints', icon: SlidersHorizontal, roles: ORGANIZERS },
      { to: '/setup/travel-times', label: 'Travel times', icon: Route, roles: ORGANIZERS, only: 'live' },
    ],
  },
  {
    title: 'Matchday',
    links: [
      { to: '/schedule/generate', label: 'Generate schedule', icon: Sparkles, roles: ORGANIZERS },
      { to: '/schedule', label: 'Fixtures', icon: CalendarDays },
      { to: '/weather', label: 'Match weather', icon: CloudSun, only: 'live' },
      { to: '/versions', label: 'Schedule versions', icon: GitBranch },
      { to: '/results', label: 'Match results', icon: Flag, roles: ['ADMIN', 'ORGANIZER', 'TEAM_MANAGER'] },
      { to: '/schedule/conflicts', label: 'Conflicts', icon: TriangleAlert, only: 'demo' },
    ],
  },
  {
    title: 'Records',
    links: [
      { to: '/standings', label: 'Standings', icon: ListOrdered },
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
]

const roleLabels = Object.fromEntries(loginRoles.map(({ role, label }) => [role, label]))

export default function Layout({ demo, children }) {
  const { pathname } = useLocation()
  const isPublicPage = pathname === '/' || pathname.startsWith('/login')

  return isPublicPage
    ? <PublicLayout demo={demo}>{children}</PublicLayout>
    : <WorkspaceLayout demo={demo}>{children}</WorkspaceLayout>
}

// Each page fades in when the path changes. Query-string changes (like switching
// tournament) do not replay the animation because the key is only the pathname.
function PageTransition({ className, children }) {
  const { pathname } = useLocation()
  return (
    <motion.div key={pathname} className={className}
      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}>
      {children}
    </motion.div>
  )
}

function PublicLayout({ demo, children }) {
  const auth = useAuth()
  const firstDashboard = loginRoles.find(({ role }) => auth?.user?.roles?.includes(role))?.path

  return (
    <div className="public-shell">
      <header className="public-header">
        <Link className="brand" to="/"><BallMark /> TournamentHub</Link>
        <nav className="public-nav" aria-label="Main">
          <Link to="/tournaments">Tournaments</Link>
          <Link to="/standings">Standings</Link>
          <a href={demo ? '/' : '/demo'}>{demo ? 'Live workspace' : 'Try the demo'}</a>
          {demo
            ? <Link className="btn btn-primary btn-sm" to="/dashboard">Open demo dashboard</Link>
            : auth?.user
              ? <Link className="btn btn-primary btn-sm" to={firstDashboard || '/tournaments'}>Go to dashboard</Link>
              : <Link className="btn btn-primary btn-sm" to="/login">Log in</Link>}
        </nav>
      </header>
      <main className="public-main"><PageTransition>{children}</PageTransition></main>
      <footer className="public-footer">
        <div className="public-footer-inner">
          <Link className="brand" to="/"><BallMark size={20} /> TournamentHub</Link>
          <span>Fixtures, grounds and points tables for cricket tournaments.</span>
        </div>
      </footer>
    </div>
  )
}

function WorkspaceLayout({ demo, children }) {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const auth = useAuth()
  const user = auth?.user
  const roles = user?.roles ?? []
  const [menuOpen, setMenuOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  // Keep the selected tournament (and schedule version) when moving between live pages.
  const params = new URLSearchParams(search)
  const tournamentId = demo ? null : (pathname.match(/^\/tournaments\/(\d+)/)?.[1] ?? params.get('tournament'))
  const versionId = tournamentId ? params.get('version') : null

  // Close the mobile drawer with the Escape key.
  useEffect(() => {
    if (!menuOpen) return
    function handleKey(event) {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [menuOpen])

  function canSee(link) {
    if (link.only === 'demo' && !demo) return false
    if (link.only === 'live' && demo) return false
    if (demo || !link.roles) return true
    return link.roles.some((role) => roles.includes(role))
  }

  function linkTarget(link) {
    if (demo || !tournamentId) return link.to
    return scheduleWorkspacePath(link.to, tournamentId, link.to === '/schedule' ? versionId : null)
  }

  async function logOut() {
    setLogoutError('')
    try {
      await auth.logout()
      setMenuOpen(false)
      navigate('/login', { replace: true })
    } catch {
      setLogoutError('Could not log out. Check your connection and try again.')
    }
  }

  const dashboards = demo
    ? [{ path: '/dashboard', label: 'Dashboard' }]
    : loginRoles.filter(({ role }) => roles.includes(role))
        .map(({ path, label }) => ({ path, label: roles.length > 1 ? label : 'Dashboard' }))
  const showSettings = demo || Boolean(user)
  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`} aria-label="Workspace navigation">
        <Link className="brand" to="/" onClick={closeMenu}><BallMark /> TournamentHub</Link>

        <nav>
          <div className="nav-group">
            <p className="nav-group-title">Overview</p>
            {dashboards.map((item) => (
              <SidebarLink key={item.path} to={item.path} icon={LayoutDashboard} onClick={closeMenu}>
                {item.label}
              </SidebarLink>
            ))}
            <SidebarLink to="/tournaments" icon={Trophy} onClick={closeMenu}>Tournaments</SidebarLink>
          </div>

          {navGroups.map((group) => {
            const visibleLinks = group.links.filter(canSee)
            if (visibleLinks.length === 0) return null
            return (
              <div className="nav-group" key={group.title}>
                <p className="nav-group-title">{group.title}</p>
                {visibleLinks.map((link) => (
                  <SidebarLink key={link.to} to={linkTarget(link)} icon={link.icon} onClick={closeMenu}>
                    {link.label}
                  </SidebarLink>
                ))}
              </div>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          {showSettings && <SidebarLink to="/settings" icon={Settings} onClick={closeMenu}>Settings</SidebarLink>}
          <a className="nav-link" href={demo ? '/' : '/demo'}>
            <Sparkles size={17} /> {demo ? 'Switch to live workspace' : 'Open demo workspace'}
          </a>

          {demo && (
            <div className="account-card">
              <span className="account-initials">D</span>
              <span className="account-text"><strong>Demo workspace</strong><span>Saved in this browser</span></span>
            </div>
          )}
          {!demo && user && (
            <>
              <div className="account-card">
                <span className="account-initials" aria-hidden="true"><UserRound size={16} /></span>
                <span className="account-text">
                  <strong title={user.email}>{user.email}</strong>
                  <span>{roles.map((role) => roleLabels[role] || role).join(', ')}</span>
                </span>
              </div>
              <button className="btn btn-ghost btn-sm btn-block" type="button" onClick={logOut}>
                <LogOut size={15} /> Log out
              </button>
              {logoutError && <p className="field-error">{logoutError}</p>}
            </>
          )}
          {!demo && !user && !auth?.loading && (
            <Link className="btn btn-primary btn-block" to="/login" onClick={closeMenu}><LogIn size={16} /> Log in</Link>
          )}
        </div>
      </aside>

      <div className={`sidebar-backdrop ${menuOpen ? 'open' : ''}`} onClick={closeMenu} aria-hidden="true" />

      <div className="app-main">
        <div className="mobile-bar">
          <Link className="brand" to="/"><BallMark size={22} /> TournamentHub</Link>
          <button className="icon-btn" type="button" aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        <main className="page"><PageTransition className="page-flow">{children}</PageTransition></main>
      </div>
    </div>
  )
}

function SidebarLink({ to, icon: Icon, onClick, children }) {
  return (
    <NavLink to={to} end onClick={onClick} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
      <Icon size={17} aria-hidden="true" /> {children}
    </NavLink>
  )
}
