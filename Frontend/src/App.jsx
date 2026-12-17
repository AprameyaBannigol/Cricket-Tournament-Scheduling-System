import { Routes, Route, Navigate, Outlet, Link, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { TournamentSetupProvider } from './context/TournamentSetupContext'
import { loginRoles } from './auth/roleNavigation'
import Layout from './components/Layout'
import { EmptyState, LoadingState, Panel } from './components/ui'

import LandingPage, { DemoLandingPage } from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import Dashboard from './pages/Dashboard'
import AdminDashboardPage from './pages/AdminDashboardPage'
import OrganizerDashboardPage from './pages/OrganizerDashboardPage'
import TeamManagerDashboardPage from './pages/TeamManagerDashboardPage'
import ViewerDashboardPage from './pages/ViewerDashboardPage'
import TournamentsPage, { DemoTournamentsPage } from './pages/Tournaments'
import CreateTournamentPage, { DemoCreateTournamentPage } from './pages/CreateTournamentPage'
import TournamentOverviewPage, { DemoTournamentOverviewPage } from './pages/TournamentOverviewPage'
import TeamsPage, { DemoTeamsPage } from './pages/Teams'
import SchedulePage, { ScheduleVersionsPage } from './pages/Schedule'
import { LiveGenerateSchedulePage, LiveSchedulePage, LiveScheduleVersionsPage } from './pages/LiveSchedules'
import { DemoGenerateSchedulePage, ConflictResolutionPage } from './pages/DemoScheduling'
import LiveResultsPage from './pages/LiveResultsPage'
import StandingsPage from './pages/StandingsPage'
import LiveStandingsPage from './pages/LiveStandingsPage'
import AnalyticsPage from './pages/Analytics'
import LiveAnalyticsPage from './pages/LiveAnalyticsPage'
import LiveWeatherPage from './pages/LiveWeatherPage'
import SettingsPage from './pages/Settings'

import TournamentDetailsPage, { EditTournamentPage } from './pages/setup/TournamentDetailsPage'
import MatchConfigPage from './pages/setup/MatchConfigPage'
import StadiumRegistrationPage, { DemoStadiumRegistrationPage } from './pages/setup/StadiumRegistrationPage'
import OfficialsRegistrationPage, { DemoOfficialsRegistrationPage } from './pages/setup/OfficialsRegistrationPage'
import AvailabilityConfigPage from './pages/setup/AvailabilityConfigPage'
import ConstraintsPage from './pages/setup/ConstraintsPage'
import LiveSchedulingConfiguration from './pages/setup/LiveSchedulingConfiguration'
import VenueTravelTimesPage from './pages/setup/VenueTravelTimesPage'

const ORGANIZERS = ['ADMIN', 'ORGANIZER']

// Shown in the live workspace for pages that only exist in the demo.
function DemoOnlyPage() {
  const { pathname } = useLocation()
  return (
    <Panel>
      <EmptyState title="This page is part of the demo"
        actions={<>
          <a className="btn btn-primary" href={`/demo${pathname}`}>Open it in the demo</a>
          <Link className="btn btn-secondary" to="/tournaments">Back to tournaments</Link>
        </>}>
        The live server does not offer this feature yet. The demo version runs entirely in your browser.
      </EmptyState>
    </Panel>
  )
}

// Route guard: sends signed-out users to the login page and users without a
// required role to the tournament list. Without `roles`, any signed-in user may enter.
// The backend still checks every API request; this only keeps navigation sensible.
function RequireRoles({ roles, children }) {
  const auth = useAuth()
  const location = useLocation()

  if (!auth) return children // demo mode has no accounts
  if (auth.loading) return <LoadingState message="Checking your session…" />
  if (!auth.user) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  if (roles && !auth.user.roles?.some((role) => roles.includes(role))) {
    return <Navigate to="/tournaments" replace />
  }
  return children
}

// Live /dashboard sends each user to the dashboard for their first role.
function DashboardRedirect() {
  const auth = useAuth()
  if (auth.loading) return <LoadingState message="Checking your session…" />
  if (!auth.user) return <Navigate to="/login?next=%2Fdashboard" replace />
  const destination = loginRoles.find(({ role }) => auth.user.roles?.includes(role))?.path
  return <Navigate to={destination || '/tournaments'} replace />
}

export default function App({ demo = false }) {
  // Many routes show a browser-only demo page in demo mode and an API-backed page otherwise.
  const pick = (demoPage, livePage) => (demo ? demoPage : livePage)

  const routes = (
    <Layout demo={demo}>
      <Routes>
        <Route path="/" element={pick(<DemoLandingPage />, <LandingPage />)} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/login/:role" element={<LoginPage />} />
        <Route path="/dashboard" element={pick(<Dashboard />, <DashboardRedirect />)} />

        {!demo && <>
          <Route path="/admin" element={<RequireRoles roles={['ADMIN']}><AdminDashboardPage /></RequireRoles>} />
          <Route path="/organizer" element={<RequireRoles roles={ORGANIZERS}><OrganizerDashboardPage /></RequireRoles>} />
          <Route path="/team-manager" element={<RequireRoles roles={['TEAM_MANAGER']}><TeamManagerDashboardPage /></RequireRoles>} />
          <Route path="/viewer" element={<RequireRoles roles={['VIEWER']}><ViewerDashboardPage /></RequireRoles>} />
          <Route path="/tournaments/:id/edit" element={<RequireRoles roles={ORGANIZERS}><EditTournamentPage /></RequireRoles>} />
          <Route path="/setup/travel-times" element={<RequireRoles roles={ORGANIZERS}><VenueTravelTimesPage /></RequireRoles>} />
          <Route path="/weather" element={<LiveWeatherPage />} />
        </>}

        <Route path="/tournaments" element={pick(<DemoTournamentsPage />, <TournamentsPage />)} />
        <Route path="/tournaments/create" element={pick(<DemoCreateTournamentPage />,
          <RequireRoles roles={ORGANIZERS}><CreateTournamentPage /></RequireRoles>)} />
        <Route path="/tournaments/new" element={<Navigate to="/tournaments/create" replace />} />
        <Route path="/tournaments/:id" element={pick(<DemoTournamentOverviewPage />, <TournamentOverviewPage />)} />

        <Route path="/teams" element={pick(<DemoTeamsPage />,
          <RequireRoles roles={['ADMIN', 'ORGANIZER', 'TEAM_MANAGER']}><TeamsPage /></RequireRoles>)} />
        <Route path="/stadiums" element={pick(<DemoStadiumRegistrationPage />,
          <RequireRoles roles={ORGANIZERS}><StadiumRegistrationPage /></RequireRoles>)} />
        <Route path="/officials" element={pick(<DemoOfficialsRegistrationPage />,
          <RequireRoles roles={ORGANIZERS}><OfficialsRegistrationPage /></RequireRoles>)} />

        {/* /matches and /generator are older addresses kept so saved links still work */}
        {['/setup/match-config', '/matches'].map((path) => (
          <Route key={path} path={path} element={pick(<MatchConfigPage />,
            <RequireRoles roles={ORGANIZERS}><LiveSchedulingConfiguration type="match" /></RequireRoles>)} />
        ))}
        <Route path="/availability" element={pick(<AvailabilityConfigPage />,
          <RequireRoles roles={ORGANIZERS}><LiveSchedulingConfiguration type="availability" /></RequireRoles>)} />
        {['/setup/constraints', '/generator'].map((path) => (
          <Route key={path} path={path} element={pick(<ConstraintsPage />,
            <RequireRoles roles={ORGANIZERS}><LiveSchedulingConfiguration type="constraints" /></RequireRoles>)} />
        ))}

        <Route path="/schedule/generate" element={pick(<DemoGenerateSchedulePage />,
          <RequireRoles roles={ORGANIZERS}><LiveGenerateSchedulePage /></RequireRoles>)} />
        <Route path="/schedule" element={pick(<SchedulePage />, <LiveSchedulePage />)} />
        <Route path="/versions" element={pick(<ScheduleVersionsPage />, <LiveScheduleVersionsPage />)} />
        <Route path="/results" element={pick(<SchedulePage resultsMode />,
          <RequireRoles roles={['ADMIN', 'ORGANIZER', 'TEAM_MANAGER']}><LiveResultsPage /></RequireRoles>)} />
        <Route path="/standings" element={pick(<StandingsPage />, <LiveStandingsPage />)} />
        <Route path="/analytics" element={pick(<AnalyticsPage />, <LiveAnalyticsPage />)} />

        {/* Pages that only exist in the demo */}
        <Route element={demo ? <Outlet /> : <DemoOnlyPage />}>
          <Route path="/setup/details" element={<TournamentDetailsPage />} />
          <Route path="/schedule/conflicts" element={<ConflictResolutionPage />} />
        </Route>

        <Route path="/settings" element={<RequireRoles><SettingsPage demo={demo} /></RequireRoles>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )

  return demo ? <TournamentSetupProvider>{routes}</TournamentSetupProvider> : routes
}
