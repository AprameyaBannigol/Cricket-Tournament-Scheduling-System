import { useCallback } from 'react'
import { CalendarDays, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, MapPin, RefreshCw, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import { scheduleWorkspacePath } from '../api/schedules'
import { useApiResource } from '../api/useApiResource'
import { weatherApi } from '../api/weather'
import { LiveTournamentSelection } from '../components/LiveTournamentResources'
import TournamentRequestStatus from '../components/TournamentRequestStatus'

const riskLabels = { HIGH: 'High risk', MEDIUM: 'Medium risk', LOW: 'Low risk' }
const statusLabels = {
  NO_LOCATION: 'No ground location',
  OUT_OF_RANGE: 'Not forecast yet',
  UNAVAILABLE: 'Forecast unavailable',
}

export default function LiveWeatherPage() {
  return <LiveTournamentSelection>{({ activeTournament, selector }) =>
    <MatchWeather tournament={activeTournament} selector={selector} />
  }</LiveTournamentSelection>
}

function MatchWeather({ tournament, selector }) {
  const load = useCallback((signal) => weatherApi.matches(tournament.id, signal), [tournament.id])
  const request = useApiResource(load)
  if (request.loading || request.error) return <div className="workspace-page">
    <header className="page-intro"><h1>Match weather</h1>{selector}</header>
    <TournamentRequestStatus {...request} subject="match weather" />
  </div>

  const forecasts = request.data
  const count = (risk) => forecasts.filter((match) => match.summary?.rainRisk === risk).length
  const withoutForecast = forecasts.filter((match) => match.status !== 'AVAILABLE').length
  const missingLocation = forecasts.some((match) => match.status === 'NO_LOCATION')

  return <div className="workspace-page">
    <header className="page-intro">
      <span className="eyebrow">{tournament.name} · LATEST SCHEDULE</span>
      <h1>Match weather</h1>
      <p>Forecast conditions at each ground during its scheduled match hours.</p>
      {selector}
      <div className="page-actions">
        <Link className="button button-secondary" to={scheduleWorkspacePath('/schedule', tournament.id)}><CalendarDays size={16} /> Match schedule</Link>
        <button className="button button-secondary" type="button" onClick={request.retry}><RefreshCw size={15} /> Refresh</button>
      </div>
    </header>

    {forecasts.length > 0 && <div className="weather-summary" aria-label="Rain risk summary">
      <SummaryTile label="High rain risk" value={count('HIGH')} risk="HIGH" />
      <SummaryTile label="Medium rain risk" value={count('MEDIUM')} risk="MEDIUM" />
      <SummaryTile label="Low rain risk" value={count('LOW')} risk="LOW" />
      <SummaryTile label="No forecast yet" value={withoutForecast} />
    </div>}

    {missingLocation && <div className="demo-notice"><p>
      Some grounds have no latitude and longitude. <Link className="weather-inline-link" to={scheduleWorkspacePath('/stadiums', tournament.id)}>Add a location to each ground</Link> to see its forecast.
    </p></div>}

    <section className="content-panel data-table-panel">
      <div className="panel-heading">
        <div><span className="panel-kicker">FORECAST</span><h2>Scheduled matches</h2></div>
        <span className="panel-tag">{forecasts.length} {forecasts.length === 1 ? 'match' : 'matches'}</span>
      </div>
      {forecasts.length === 0
        ? <p className="empty-filter">No matches are scheduled yet. Generate a schedule to see match weather.</p>
        : <div className="table-scroll">
          <table className="dark-table data-table weather-table">
            <thead><tr><th>Match</th><th>Date and time</th><th>Ground</th><th>Conditions</th><th>Temperature</th><th>Rain chance</th><th>Rain</th><th>Wind</th><th>Risk</th></tr></thead>
            <tbody>{forecasts.map((match) => <WeatherRow key={match.matchId} match={match} />)}</tbody>
          </table>
        </div>}
      <div className="standings-legend">
        <span><CloudRain size={14} /> High risk: 70% or higher chance of rain, 5 mm or more, or thunderstorms. Medium risk: 40% or higher, or 1 mm or more.</span>
        <span>Forecasts cover today and the next 15 days, in tournament time (IST), and refresh every 30 minutes. Weather data by <a className="weather-inline-link" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a>.</span>
      </div>
    </section>
  </div>
}

function WeatherRow({ match }) {
  const [date, start] = match.startTime.split('T')
  const end = match.endTime.split('T')[1]
  const summary = match.summary
  return <tr>
    <td><strong>{match.team1}</strong> vs <strong>{match.team2}</strong></td>
    <td>{formatDate(date)}<br /><span className="weather-muted">{start.slice(0, 5)}–{end.slice(0, 5)}</span></td>
    <td><span className="weather-ground"><MapPin size={13} />{match.stadium}</span></td>
    {summary ? <>
      <td><span className="weather-ground"><ConditionIcon conditions={summary.conditions} />{summary.conditions}</span></td>
      <td>{range(summary.minTemperatureC, summary.maxTemperatureC, '°C')}</td>
      <td>{value(summary.maxPrecipitationProbability, '%')}</td>
      <td>{value(summary.totalPrecipitationMm, ' mm', 1)}</td>
      <td>{value(summary.maxWindSpeedKmh, ' km/h')}</td>
      <td><span className={`weather-risk risk-${summary.rainRisk.toLowerCase()}`}>{riskLabels[summary.rainRisk]}</span></td>
    </> : <td colSpan={6} className="weather-muted">
      <span className="weather-risk risk-none">{statusLabels[match.status] ?? match.status}</span> {match.message}
    </td>}
  </tr>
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

function SummaryTile({ label, value: total, risk }) {
  return <div className={`weather-summary-tile ${risk ? `risk-${risk.toLowerCase()}` : ''}`}>
    <span>{label}</span><strong>{total}</strong>
  </div>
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
