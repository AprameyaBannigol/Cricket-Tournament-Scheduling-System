import { Routes, Route, Navigate, Outlet, Link, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import Layout from './components/Layout'
import ConflictResolutionPage from './pages/ConflictResolution'
import CreateTournamentPage, { DemoCreateTournamentPage } from './pages/CreateTournament'
import GenerateSchedulePage from './pages/GenerateSchedule'
import LandingPage, { DemoLandingPage } from './pages/Landing'
import LoginPage from './pages/Login'
import StandingsPage from './pages/Standings'
import TournamentOverviewPage, { DemoTournamentOverviewPage } from './pages/TournamentOverview'
import Dashboard from './pages/Dashboard'
import TournamentsPage, { DemoTournamentsPage } from './pages/Tournaments'
import TeamsPage, { DemoTeamsPage } from './pages/Teams'
import SchedulePage, { ScheduleVersionsPage } from './pages/Schedule'
import { LiveGenerateSchedulePage, LiveSchedulePage, LiveScheduleVersionsPage } from './pages/LiveSchedules'
import VenueTravelTimesPage from './pages/setup/VenueTravelTimesPage'
import LiveResultsPage from './pages/LiveResultsPage'
import AnalyticsPage from './pages/Analytics'
import LiveStandingsPage from './pages/LiveStandingsPage'
import LiveAnalyticsPage from './pages/LiveAnalyticsPage'
import SettingsPage from './pages/Settings'
import AdminDashboardPage from './pages/AdminDashboardPage'
import OrganizerDashboardPage from './pages/OrganizerDashboardPage'
import TeamManagerDashboardPage from './pages/TeamManagerDashboardPage'
import ViewerDashboardPage from './pages/ViewerDashboardPage'

import TournamentDetailsPage, { EditTournamentPage } from './pages/setup/TournamentDetailsPage'
import MatchConfigPage from './pages/setup/MatchConfigPage'
import StadiumRegistrationPage, { DemoStadiumRegistrationPage } from './pages/setup/StadiumRegistrationPage'
import OfficialsRegistrationPage, { DemoOfficialsRegistrationPage } from './pages/setup/OfficialsRegistrationPage'
import AvailabilityConfigPage from './pages/setup/AvailabilityConfigPage'
import ConstraintsPage from './pages/setup/ConstraintsPage'
import LiveSchedulingConfiguration from './pages/setup/LiveSchedulingConfiguration'
import { TournamentSetupProvider } from './context/TournamentSetupContext'

function DemoFeaturePage() {
  const { pathname } = useLocation()
  return (
    <div className="workspace-page">
      <section className="content-panel">
        <h1>Available in demo mode</h1>
        <p>This page uses the browser-local demo workspace.</p>
        <div className="page-actions">
          <a className="button button-primary" href={`/demo${pathname}`}>Open demo page</a>
          <Link className="button button-secondary" to="/tournaments">Back to tournaments</Link>
        </div>
      </section>
    </div>
  )
}

const managerRoles = ['ADMIN', 'ORGANIZER']

function SessionCheck() {
  return <div className="workspace-page"><p role="status">Checking your session…</p></div>
}

function LoginRedirect() {
  const { pathname, search } = useLocation()
  return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />
}

// The demo workspace has no AuthProvider, so its settings page stays open to everyone.
function RequireAuth({ children }) {
  const auth = useAuth()
  if (!auth) return children
  if (auth.loading) return <SessionCheck />
  return auth.user ? children : <LoginRedirect />
}

// Route guards improve navigation; Spring Security enforces permissions on API requests.
function RequireRoles({ roles, children }) {
  const auth = useAuth()
  if (auth?.loading) return <SessionCheck />
  if (!auth?.user) return <LoginRedirect />
  if (!auth.user.roles?.some((role) => roles.includes(role))) return <Navigate to="/tournaments" replace />
  return children
}

export default function App({ demo = false }) {
  const workspace = (
    <Layout demo={demo}>
      <Routes>
        <Route path="/" element={demo ? <DemoLandingPage /> : <LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/login/:role" element={<LoginPage />} />
        {!demo && <Route path="/admin" element={<RequireRoles roles={['ADMIN']}><AdminDashboardPage /></RequireRoles>} />}
        {!demo && <Route path="/organizer" element={<RequireRoles roles={managerRoles}><OrganizerDashboardPage /></RequireRoles>} />}
        {!demo && <Route path="/team-manager" element={<RequireRoles roles={['TEAM_MANAGER']}><TeamManagerDashboardPage /></RequireRoles>} />}
        {!demo && <Route path="/viewer" element={<RequireRoles roles={['VIEWER']}><ViewerDashboardPage /></RequireRoles>} />}

        <Route path="/tournaments" element={demo ? <DemoTournamentsPage /> : <TournamentsPage />} />
        <Route path="/tournaments/create" element={demo ? <DemoCreateTournamentPage /> : <RequireRoles roles={managerRoles}><CreateTournamentPage /></RequireRoles>} />
        <Route path="/tournaments/new" element={<Navigate to="/tournaments/create" replace />} />
        <Route path="/tournaments/:id" element={demo ? <DemoTournamentOverviewPage /> : <TournamentOverviewPage />} />
        {!demo && <Route path="/tournaments/:id/edit" element={<RequireRoles roles={managerRoles}><EditTournamentPage /></RequireRoles>} />}

        <Route path="/teams" element={demo ? <DemoTeamsPage /> : <RequireRoles roles={['ADMIN', 'ORGANIZER', 'TEAM_MANAGER']}><TeamsPage /></RequireRoles>} />
        <Route path="/stadiums" element={demo ? <DemoStadiumRegistrationPage /> : <RequireRoles roles={managerRoles}><StadiumRegistrationPage /></RequireRoles>} />
        <Route path="/officials" element={demo ? <DemoOfficialsRegistrationPage /> : <RequireRoles roles={managerRoles}><OfficialsRegistrationPage /></RequireRoles>} />

        <Route path="/setup/match-config" element={demo ? <MatchConfigPage /> : <RequireRoles roles={managerRoles}><LiveSchedulingConfiguration type="match" /></RequireRoles>} />
        <Route path="/matches" element={demo ? <MatchConfigPage /> : <RequireRoles roles={managerRoles}><LiveSchedulingConfiguration type="match" /></RequireRoles>} />
        <Route path="/availability" element={demo ? <AvailabilityConfigPage /> : <RequireRoles roles={managerRoles}><LiveSchedulingConfiguration type="availability" /></RequireRoles>} />
        <Route path="/setup/constraints" element={demo ? <ConstraintsPage /> : <RequireRoles roles={managerRoles}><LiveSchedulingConfiguration type="constraints" /></RequireRoles>} />
        <Route path="/generator" element={demo ? <ConstraintsPage /> : <RequireRoles roles={managerRoles}><LiveSchedulingConfiguration type="constraints" /></RequireRoles>} />

        <Route path="/schedule/generate" element={demo ? <GenerateSchedulePage /> : <RequireRoles roles={managerRoles}><LiveGenerateSchedulePage /></RequireRoles>} />
        <Route path="/schedule" element={demo ? <SchedulePage /> : <LiveSchedulePage />} />
        <Route path="/versions" element={demo ? <ScheduleVersionsPage /> : <LiveScheduleVersionsPage />} />
        {!demo && <Route path="/setup/travel-times" element={<RequireRoles roles={managerRoles}><VenueTravelTimesPage /></RequireRoles>} />}
        {!demo && <Route path="/results" element={<RequireRoles roles={['ADMIN', 'ORGANIZER', 'TEAM_MANAGER']}><LiveResultsPage /></RequireRoles>} />}

        <Route path="/standings" element={demo ? <StandingsPage /> : <LiveStandingsPage />} />
        <Route path="/analytics" element={demo ? <AnalyticsPage /> : <LiveAnalyticsPage />} />

        <Route element={demo ? <Outlet /> : <DemoFeaturePage />}>
          <Route path="/dashboard" element={<Dashboard />} />

          <Route path="/setup/details" element={<TournamentDetailsPage />} />

          <Route path="/schedule/conflicts" element={<ConflictResolutionPage />} />
          {demo && <Route path="/results" element={<SchedulePage />} />}
        </Route>

        <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
  return demo ? <TournamentSetupProvider>{workspace}</TournamentSetupProvider> : workspace
}
