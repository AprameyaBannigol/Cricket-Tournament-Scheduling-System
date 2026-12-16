import { Link } from 'react-router-dom'
import { EmptyState, LoadingState, Panel } from './ui'

// Shown while a page's data is loading, or when loading failed.
// A 404 from the server means the tournament (or record) does not exist.
export default function TournamentRequestStatus({
  loading, error, retry, subject = 'tournament', notFoundTitle = 'Tournament not found',
}) {
  if (loading) return <LoadingState message={`Loading ${subject}…`} />

  const notFound = error?.status === 404
  return (
    <Panel>
      <EmptyState
        title={notFound ? notFoundTitle : `Could not load ${subject}`}
        actions={<>
          {!notFound && retry && <button className="btn btn-primary" type="button" onClick={retry}>Try again</button>}
          <Link className="btn btn-secondary" to="/tournaments">Back to tournaments</Link>
        </>}>
        {notFound ? 'It may have been removed, or the link is incorrect.' : error?.message}
      </EmptyState>
    </Panel>
  )
}
