import { useCallback } from 'react'
import { CalendarDays, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, MapPin, RefreshCw, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import { scheduleWorkspacePath } from '../api/schedules'
import { useApiResource } from '../api/useApiResource'
import { weatherApi } from '../api/weather'
import { LiveTournamentSelection } from '../components/LiveTournamentResources'
import TournamentRequestStatus from '../components/TournamentRequestStatus'
import { Badge, EmptyState, Notice, PageHeader, Panel, ScoreCell, Scoreboard } from '../components/ui'
import { plural } from '../utils/format'

const riskLabels = { HIGH: 'High risk', MEDIUM: 'Medium risk', LOW: 'Low risk' }
const riskTones = { HIGH: 'danger', MEDIUM: 'warning', LOW: 'success' }
const statusLabels = {
  NO_LOCATION: 'No ground location',
  OUT_OF_RANGE: 'Not forecast yet',
  UNAVAILABLE: 'Forecast unavailable',
}

export default function LiveWeatherPage() {
  return (
    <LiveTournamentSelection>
      {({ activeTournament, selector }) => <MatchWeather tournament={activeTournament} selector={selector} />}
    </LiveTournamentSelection>
  )
}

function MatchWeather({ tournament, selector }) {
  const load = useCallback((signal) => weatherApi.matches(tournament.id, signal), [tournament.id])
  const request = useApiResource(load)
  const forecasts = request.data ?? []
  const count = (risk) => forecasts.filter((match) => match.summary?.rainRisk === risk).length
  const withoutForecast = forecasts.filter((match) => match.status !== 'AVAILABLE').length
  const missingLocation = forecasts.some((match) => match.status === 'NO_LOCATION')

  return (
    <>
      <PageHeader
        context={tournament.name}
        title="Match weather"
        description="Forecast conditions at each ground during its scheduled match hours, for the latest schedule."
        actions={<>
          <button className="btn btn-secondary" type="button" onClick={request.retry} disabled={request.loading}>
            <RefreshCw size={15} aria-hidden="true" /> Refresh
          </button>
          <Link className="btn btn-secondary" to={scheduleWorkspacePath('/schedule', tournament.id)}>
            <CalendarDays size={15} aria-hidden="true" /> Fixtures
          </Link>
        </>}
      />
      <div className="page-toolbar">{selector}</div>

      {request.loading || request.error ? <TournamentRequestStatus {...request} subject="match weather" /> : (
        <div className="stack">
          {forecasts.length > 0 && (
            <Scoreboard label="Rain risk summary">
              <ScoreCell value={count('HIGH')} label="High rain risk" />
              <ScoreCell value={count('MEDIUM')} label="Medium rain risk" />
              <ScoreCell value={count('LOW')} label="Low rain risk" />
              <ScoreCell value={withoutForecast} label="No forecast yet" />
            </Scoreboard>
          )}

          {missingLocation && (
            <Notice tone="warning">
              Some grounds have no latitude and longitude.{' '}
              <Link className="text-link" to={scheduleWorkspacePath('/stadiums', tournament.id)}>Add a location to each ground</Link>{' '}
              to see its forecast.
            </Notice>
          )}

          <Panel title="Scheduled matches" subtitle={plural(forecasts.length, 'match', 'matches')} flush
            footer={(
              <p className="muted small">
                High risk: 70% or higher chance of rain, 5 mm or more, or thunderstorms. Medium risk: 40% or higher, or 1 mm or more.
                Forecasts cover today and the next 15 days, in tournament time (IST), and refresh every 30 minutes.
                Weather data by <a className="text-link" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a>.
              </p>
            )}>
            {forecasts.length === 0 ? (
              <EmptyState icon={CloudSun} title="No matches scheduled yet">
                Generate a schedule to see the forecast for each match.
              </EmptyState>
            ) : (
              <div className="table-wrap">
                <table className="table table-stack weather-table">
                  <thead>
                    <tr>
                      <th>Match</th><th>Date and time</th><th>Ground</th><th>Conditions</th>
                      <th className="num">Temperature</th><th className="num">Rain chance</th>
                      <th className="num">Rain</th><th className="num">Wind</th><th>Risk</th>
                    </tr>
                  </thead>
                  <tbody>{forecasts.map((match) => <WeatherRow key={match.matchId} match={match} />)}</tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}
    </>
  )
}

function WeatherRow({ match }) {
  const [date, start] = match.startTime.split('T')
  const end = match.endTime.split('T')[1]
  const summary = match.summary
  return (
    <tr>
      <td><span className="cell-main">{match.team1} v {match.team2}</span></td>
      <td data-label="Date and time">
        <span>{formatDate(date)}<span className="cell-sub">{start.slice(0, 5)}–{end.slice(0, 5)}</span></span>
      </td>
      <td data-label="Ground"><span className="icon-text"><MapPin size={14} aria-hidden="true" />{match.stadium}</span></td>
      {summary ? <>
        <td data-label="Conditions"><span className="icon-text"><ConditionIcon conditions={summary.conditions} />{summary.conditions}</span></td>
        <td data-label="Temperature" className="num">{range(summary.minTemperatureC, summary.maxTemperatureC, '°C')}</td>
        <td data-label="Rain chance" className="num">{value(summary.maxPrecipitationProbability, '%')}</td>
        <td data-label="Rain" className="num">{value(summary.totalPrecipitationMm, ' mm', 1)}</td>
        <td data-label="Wind" className="num">{value(summary.maxWindSpeedKmh, ' km/h')}</td>
        <td data-label="Risk"><Badge tone={riskTones[summary.rainRisk] ?? 'neutral'}>{riskLabels[summary.rainRisk] ?? summary.rainRisk}</Badge></td>
      </> : (
        <td data-label="Forecast" colSpan={6}>
          <span><Badge>{statusLabels[match.status] ?? match.status}</Badge> <span className="muted small">{match.message}</span></span>
        </td>
      )}
    </tr>
  )
}

const conditionIcons = {
  'Clear sky': Sun,
  'Partly cloudy': CloudSun,
  Fog: CloudFog,
  Drizzle: CloudDrizzle,
  Rain: CloudRain,
  'Rain showers': CloudRain,
  Snow: CloudSnow,
  'Snow showers': CloudSnow,
  Thunderstorm: CloudLightning,
}

function ConditionIcon({ conditions }) {
  const Icon = conditionIcons[conditions] ?? Cloud
  return <Icon size={14} aria-hidden="true" />
}

function formatDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

function value(number, unit, decimals = 0) {
  return number == null ? '—' : `${Number(number).toFixed(decimals)}${unit}`
}

function range(minimum, maximum, unit) {
  if (minimum == null || maximum == null) return '—'
  return Math.round(minimum) === Math.round(maximum)
    ? `${Math.round(maximum)}${unit}` : `${Math.round(minimum)}–${Math.round(maximum)}${unit}`
}
