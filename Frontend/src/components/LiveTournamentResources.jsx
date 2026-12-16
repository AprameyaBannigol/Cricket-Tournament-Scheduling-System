import { Fragment, useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Trophy } from 'lucide-react'
import { listTournaments } from '../api/tournaments'
import { useApiResource } from '../api/useApiResource'
import TournamentRequestStatus from './TournamentRequestStatus'
import { EmptyState, Panel } from './ui'

// Loads one tournament's records (teams, stadiums or officials) and renders `View` with them.
export default function LiveTournamentResources({ api, subject, View }) {
  return (
    <LiveTournamentSelection>
      {({ activeTournament, selector }) => (
        <ResourceCollection api={api} subject={subject} View={View} activeTournament={activeTournament} selector={selector} />
      )}
    </LiveTournamentSelection>
  )
}

// Loads the tournament list and works out which tournament is selected from ?tournament=
// (or the first one). Calls children({ activeTournament, selector }) where `selector`
// is a dropdown the page can place in its header.
export function LiveTournamentSelection({ children, clearScheduleVersion = false }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const tournaments = useApiResource(listTournaments)
  const requestedId = searchParams.get('tournament')
  const activeTournament = requestedId === null
    ? tournaments.data?.[0]
    : tournaments.data?.find(({ id }) => id === requestedId.replace(/^0+/, ''))

  if (tournaments.loading || tournaments.error) {
    return <TournamentRequestStatus {...tournaments} subject="tournaments" />
  }

  if (!activeTournament && requestedId === null) {
    return (
      <Panel>
        <EmptyState icon={Trophy} title="No tournaments yet"
          actions={<Link className="btn btn-primary" to="/tournaments/create">Create a tournament</Link>}>
          This page needs a tournament to work with.
        </EmptyState>
      </Panel>
    )
  }

  function chooseTournament(id) {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous)
      next.set('tournament', id)
      // A schedule version belongs to one tournament, so forget it when switching.
      if (clearScheduleVersion) next.delete('version')
      return next
    })
  }

  const selector = (
    <label className="tournament-picker">
      Tournament
      <select value={activeTournament?.id ?? ''} onChange={(event) => chooseTournament(event.target.value)}>
        {!activeTournament && <option value="" disabled>Select a tournament</option>}
        {tournaments.data.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  )

  if (!activeTournament) {
    return (
      <>
        <div className="page-toolbar">{selector}</div>
        <TournamentRequestStatus error={{ status: 404 }} />
      </>
    )
  }

  // The key resets the page's state when a different tournament is chosen.
  return <Fragment key={activeTournament.id}>{children({ activeTournament, selector })}</Fragment>
}

function ResourceCollection({ api, subject, View, activeTournament, selector }) {
  const id = activeTournament.id
  const load = useCallback((signal) => api.list(id, signal), [api, id])
  const request = useApiResource(load)

  if (request.loading || request.error) {
    return (
      <>
        <div className="page-toolbar">{selector}</div>
        <TournamentRequestStatus {...request} subject={subject} />
      </>
    )
  }
  return <LoadedCollection api={api} View={View} activeTournament={activeTournament} selector={selector} initialRecords={request.data} />
}

// Keeps the loaded records in state so a create or edit shows up without reloading the list.
function LoadedCollection({ api, View, activeTournament, selector, initialRecords }) {
  const [records, setRecords] = useState(initialRecords)

  async function save(form, editingId) {
    const id = activeTournament.id
    const saved = editingId ? await api.update(id, form) : await api.create(id, form)
    setRecords((previous) => editingId
      ? previous.map((record) => (record.id === saved.id ? saved : record))
      : [...previous, saved])
  }

  return <View activeTournament={activeTournament} selector={selector} records={records} save={save} />
}
