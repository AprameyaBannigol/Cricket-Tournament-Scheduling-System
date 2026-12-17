import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { ClipboardList } from 'lucide-react'
import { matchResultsApi } from '../api/matchResults'
import { matchConfigurationApi } from '../api/schedulingConfiguration'
import { scheduleWorkspacePath } from '../api/schedules'
import { useApiResource } from '../api/useApiResource'
import { LiveTournamentSelection } from '../components/LiveTournamentResources'
import TournamentRequestStatus from '../components/TournamentRequestStatus'
import { Badge, EmptyState, Field, Modal, Notice, PageHeader, Panel } from '../components/ui'
import { formatDateTime, humanize, plural } from '../utils/format'

// Cricket overs: whole overs plus 0–5 balls, e.g. "19.4".
const oversPattern = '\\d+(\\.[0-5])?'

// Completed and tied matches need both innings; abandoned and no-result matches may have none.
const PLAYED_RESULTS = ['COMPLETED', 'TIED']

// One team's innings for the request. For an unplayed result, blank runs means the team did not bat.
function innings(form, key) {
  if (!PLAYED_RESULTS.includes(form.resultType) && String(form[`${key}Score`]).trim() === '') {
    return { [`${key}Score`]: null, [`${key}Wickets`]: null, [`${key}Overs`]: null }
  }
  return {
    [`${key}Score`]: Number(form[`${key}Score`]),
    [`${key}Wickets`]: Number(form[`${key}Wickets`]),
    [`${key}Overs`]: form[`${key}Overs`],
  }
}

export default function LiveResultsPage() {
  return (
    <LiveTournamentSelection>
      {({ activeTournament, selector }) => <TournamentResults tournament={activeTournament} selector={selector} />}
    </LiveTournamentSelection>
  )
}

function TournamentResults({ tournament, selector }) {
  const { id } = tournament
  const load = useCallback(async (signal) => {
    const [matches, configuration] = await Promise.all([
      matchResultsApi.list(id, signal),
      matchConfigurationApi.get(id, signal),
    ])
    return { matches, oversLimit: configuration?.oversPerInnings ?? null }
  }, [id])
  const request = useApiResource(load)

  // Rows saved on this page, keyed by "tournamentId/fixtureId". They are shown over the loaded
  // list, so saving one result does not reload (and blank out) the whole table.
  const [savedRows, setSavedRows] = useState({})
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const header = (
    <PageHeader
      context={tournament.name}
      title="Results"
      description="Enter the score for each scheduled match. Standings and analytics are calculated from these results."
      actions={<>
        <Link className="btn btn-secondary" to={scheduleWorkspacePath('/schedule', id)}>Fixtures</Link>
        <Link className="btn btn-secondary" to={scheduleWorkspacePath('/standings', id)}>Standings</Link>
      </>}
    />
  )

  if (request.loading || request.error) {
    return (
      <>
        {header}
        <div className="page-toolbar">{selector}</div>
        <TournamentRequestStatus {...request} subject="matches" />
      </>
    )
  }

  const oversLimit = request.data.oversLimit
  const rows = request.data.matches.map((row) => savedRows[`${id}/${row.fixtureId}`] ?? row)
  const entered = rows.filter((row) => row.result).length

  function openEditor(row) {
    setSelected(row)
    setForm(resultForm(row, oversLimit))
    setError('')
    setMessage('')
  }

  function closeEditor() {
    if (saving) return
    setSelected(null)
    setForm(null)
  }

  function set(key, value) {
    setForm({ ...form, [key]: value })
  }

  async function save(event) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const saved = await matchResultsApi.save(id, selected.fixtureId, {
        resultType: form.resultType,
        ...innings(form, 'team1'),
        ...innings(form, 'team2'),
        remarks: form.remarks || null,
      })
      setSavedRows((rowsById) => ({ ...rowsById, [`${id}/${selected.fixtureId}`]: { ...selected, ...saved } }))
      setMessage(`Result saved for ${selected.team1} v ${selected.team2}.`)
      setSelected(null)
      setForm(null)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {header}
      <div className="page-toolbar">{selector}</div>

      {message && <Notice tone="success">{message}</Notice>}
      {oversLimit == null && (
        <Notice tone="warning">
          Results need the overs per innings from the match rules.{' '}
          <Link className="text-link" to={scheduleWorkspacePath('/setup/match-config', id)}>Set match rules</Link>
        </Notice>
      )}

      <Panel title="Matches" subtitle={`${entered} of ${plural(rows.length, 'result')} entered`} flush>
        {rows.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No scheduled matches">
            Matches appear here once a schedule has been generated.
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table table-stack">
              <thead>
                <tr><th>Match</th><th>Starts</th><th>Ground</th><th>Result</th><th><span className="sr-only">Action</span></th></tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.fixtureId}>
                    <td>
                      <span className="cell-main">{row.team1} v {row.team2}</span>
                      <span className="cell-sub">Match {row.matchNumber}, round {row.round}</span>
                    </td>
                    <td data-label="Starts">{formatDateTime(row.startTime)}</td>
                    <td data-label="Ground">{row.stadium || '—'}</td>
                    <td data-label="Result">{row.result ? resultLabel(row.result) : <Badge>{row.resultOpen ? 'Not entered' : 'Not started'}</Badge>}</td>
                    <td className="actions">
                      <button className="btn btn-secondary btn-sm" type="button" disabled={oversLimit == null || !row.resultOpen}
                        title={row.resultOpen ? undefined : 'Results can be entered once the match has started'}
                        onClick={() => openEditor(row)}>
                        {row.result ? 'Edit result' : 'Enter result'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Modal
        open={Boolean(selected && form)}
        title={selected ? `${selected.team1} v ${selected.team2}` : ''}
        description={selected && [`Match ${selected.matchNumber}`, formatDateTime(selected.startTime), selected.stadium].filter(Boolean).join(', ')}
        onClose={closeEditor}
        busy={saving}
        footer={<>
          <button className="btn btn-ghost" type="button" onClick={closeEditor} disabled={saving}>Cancel</button>
          <button className="btn btn-primary" type="submit" form="result-form" disabled={saving}>
            {saving ? 'Saving…' : selected?.result ? 'Update result' : 'Save result'}
          </button>
        </>}
      >
        {selected && form && (
          <form id="result-form" className="stack" onSubmit={save}>
            <fieldset className="stack" disabled={saving}>
              <Field label="Result">
                <select required value={form.resultType} onChange={(event) => set('resultType', event.target.value)}>
                  <option value="COMPLETED">Completed</option>
                  <option value="TIED">Tied</option>
                  <option value="ABANDONED">Abandoned</option>
                  <option value="NO_RESULT">No result</option>
                </select>
              </Field>
              {[['team1', selected.team1], ['team2', selected.team2]].map(([key, teamName]) => {
                const played = PLAYED_RESULTS.includes(form.resultType)
                // Wickets and overs are needed once runs are given, or always for a played match.
                const needsInnings = played || String(form[`${key}Score`]).trim() !== ''
                return (
                <div key={key}>
                  <h3 className="form-subheading">{teamName}</h3>
                  <div className="form-grid form-grid-3">
                    <Field label="Runs" hint={played ? undefined : 'Leave empty if this team did not bat'}>
                      <input required={played} type="number" min="0" value={form[`${key}Score`]} onChange={(event) => set(`${key}Score`, event.target.value)} />
                    </Field>
                    <Field label="Wickets">
                      <input required={needsInnings} type="number" min="0" max="10" value={form[`${key}Wickets`]} onChange={(event) => set(`${key}Wickets`, event.target.value)} />
                    </Field>
                    <Field label="Overs" hint={`Up to ${oversLimit}.0`}>
                      <input required={needsInnings} inputMode="decimal" pattern={oversPattern} title="Overs and balls, for example 19.4"
                        value={form[`${key}Overs`]} onChange={(event) => set(`${key}Overs`, event.target.value)} />
                    </Field>
                  </div>
                </div>
                )
              })}
              <Field label="Remarks" hint="Optional, for example a rain reduction">
                <textarea maxLength="1000" rows="3" value={form.remarks} onChange={(event) => set('remarks', event.target.value)} />
              </Field>
            </fieldset>
            {error && <Notice tone="error">{error}</Notice>}
          </form>
        )}
      </Modal>
    </>
  )
}

function resultForm(row, oversLimit) {
  const result = row.result
  return {
    resultType: result?.resultType ?? 'COMPLETED',
    team1Score: result?.team1Score ?? '',
    team1Wickets: result?.team1Wickets ?? 0,
    team1Overs: result?.team1Overs ?? `${oversLimit}.0`,
    team2Score: result?.team2Score ?? '',
    team2Wickets: result?.team2Wickets ?? 0,
    team2Overs: result?.team2Overs ?? `${oversLimit}.0`,
    remarks: result?.remarks ?? '',
  }
}

function resultLabel(result) {
  if (result.winner) return `${result.winner} won by ${result.winningMargin} runs`
  return humanize(result.resultType)
}
