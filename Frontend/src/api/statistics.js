import { requestJson } from './client.js'
import { tournamentPath as base } from './tournaments.js'

export const statisticsApi = {
  standings: (id, signal) => requestJson(`${base(id)}/standings`, { signal }),
  analytics: (id, signal) => requestJson(`${base(id)}/analytics`, { signal }),
}
