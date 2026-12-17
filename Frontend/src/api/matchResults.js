import { requestJson } from './client.js'
import { tournamentIdPath, tournamentPath } from './tournaments.js'

const base = (id) => `${tournamentPath(id)}/matches`
export const matchResultsApi = {
  list: (id, signal) => requestJson(base(id), { signal }),
  save: (id, fixtureId, result) => requestJson(`${base(id)}/${tournamentIdPath(fixtureId)}/result`, {
    method: 'PUT', body: result,
  }),
}
