import { requestJson } from './client.js'
import { tournamentIdPath, tournamentsPath } from './tournaments.js'

const base = (id) => `${tournamentsPath}/${tournamentIdPath(id)}`

// Forecasts come from the backend, which calls Open-Meteo and caches results per stadium.
export const weatherApi = {
  async matches(id, signal) {
    const forecasts = await requestJson(`${base(id)}/matches/weather`, { signal })
    if (!Array.isArray(forecasts)) throw new Error('The server returned an invalid weather forecast list.')
    return forecasts
  },
  stadium: (id, stadiumId, date, signal) => {
    const query = date ? `?${new URLSearchParams({ date })}` : ''
    return requestJson(`${base(id)}/stadiums/${tournamentIdPath(stadiumId)}/weather${query}`, { signal })
  },
}
