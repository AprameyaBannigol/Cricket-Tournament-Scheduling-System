import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Route } from 'lucide-react'
import { scheduleWorkspacePath, venueTravelApi } from '../../api/schedules'
import { stadiumApi } from '../../api/tournamentResources'
import { useApiResource } from '../../api/useApiResource'
import { LiveTournamentSelection } from '../../components/LiveTournamentResources'
import TournamentRequestStatus from '../../components/TournamentRequestStatus'
import useSchedulingConfigurationSave from '../../components/useSchedulingConfigurationSave'
import { Badge, EmptyState, Field, Notice, PageHeader, Panel } from '../../components/ui'
import { useValidation } from '../../components/useValidation'
import { serverFieldErrors, travelTimeFieldNames, travelTimeRules } from '../../utils/validation'

export default function VenueTravelTimesPage() {
  return (
    <LiveTournamentSelection>
      {({ activeTournament, selector }) => <TravelTimeSetup tournament={activeTournament} selector={selector} />}
    </LiveTournamentSelection>
  )
}

function TravelTimeSetup({ tournament, selector }) {
  const { id } = tournament
  const load = useCallback(async (signal) => {
    const [stadiums, travelTimes] = await Promise.all([stadiumApi.list(id, signal), venueTravelApi.list(id, signal)])
    return { stadiums, travelTimes }
  }, [id])
  const request = useApiResource(load)

  return (
    <>
      <PageHeader
        context={tournament.name}
        title="Travel times"
        description="Minutes needed to travel from one ground to another. Each direction is set separately."
        actions={<>
          <Link className="btn btn-secondary" to={scheduleWorkspacePath('/setup/constraints', id)}>Constraints</Link>
          <Link className="btn btn-primary" to={scheduleWorkspacePath('/schedule/generate', id)}>Generate schedule</Link>
        </>}
      />
      <div className="page-toolbar">{selector}</div>
      {request.loading || request.error
        ? <TournamentRequestStatus {...request} subject="travel times" />
        : <TravelTimeEditor id={id} initial={request.data} />}
    </>
  )
}

function TravelTimeEditor({ id, initial }) {
  const [form, setForm] = useState({ from: '', to: '', minutes: '' })
  const [travelTimes, setTravelTimes] = useState(initial.travelTimes)
  const save = useSchedulingConfigurationSave()
  const validation = useValidation(form, travelTimeRules, serverFieldErrors(save.error, travelTimeFieldNames))
  const { errors } = validation
  const stadiums = initial.stadiums
  const availableStadiums = stadiums.filter(({ availabilityStatus }) => availabilityStatus === 'available')
  const stadiumName = (value) => stadiums.find(({ id: stadiumId }) => stadiumId === String(value))?.name ?? `Ground ${value}`

  // Picks a pair and fills in its saved minutes, if any.
  function selectPair(from, to) {
    const existing = travelTimes.find((row) => String(row.fromStadiumId) === from && String(row.toStadiumId) === to)
    setForm({ from, to, minutes: existing?.travelMinutes ?? '' })
    save.reset()
    validation.reset()
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (!validation.check()) return
    save.submit(() => venueTravelApi.save(id, form.from, form.to, Number(form.minutes)), (saved) => {
      setTravelTimes((rows) => [
        ...rows.filter((row) => row.fromStadiumId !== saved.fromStadiumId || row.toStadiumId !== saved.toStadiumId),
        saved,
      ])
    })
  }

  function stadiumOptions(exclude) {
    return (
      <>
        <option value="">Select a ground</option>
        {stadiums.filter((stadium) => stadium.id !== exclude).map((stadium) => (
          <option key={stadium.id} value={stadium.id}>
            {stadium.name}{stadium.availabilityStatus === 'available' ? '' : ' (not available)'}
          </option>
        ))}
      </>
    )
  }

  // Pairs of available grounds that do not have a travel time yet.
  const configured = new Set(travelTimes.map((row) => `${row.fromStadiumId}/${row.toStadiumId}`))
  const missing = availableStadiums.flatMap((from) => availableStadiums
    .filter((to) => from.id !== to.id && !configured.has(`${from.id}/${to.id}`))
    .map((to) => ({ from, to })))

  if (stadiums.length < 2) {
    return (
      <Panel>
        <EmptyState icon={Route} title="Two grounds are needed"
          actions={<Link className="btn btn-primary" to={`/stadiums?tournament=${id}`}>Register grounds</Link>}>
          Travel times are set between pairs of grounds.
        </EmptyState>
      </Panel>
    )
  }

  return (
    <div className="split">
      <Panel title="Ground pairs" subtitle={missing.length ? `${missing.length} pairs still need a time` : 'Every pair of available grounds has a time'} flush>
        <div className="table-wrap">
          <table className="table table-stack">
            <thead><tr><th>From</th><th>To</th><th className="num">Minutes</th><th><span className="sr-only">Edit</span></th></tr></thead>
            <tbody>
              {missing.map(({ from, to }) => (
                <tr key={`missing-${from.id}/${to.id}`}>
                  <td><span className="cell-main">{from.name}</span></td>
                  <td data-label="To">{to.name}</td>
                  <td data-label="Minutes" className="num"><Badge tone="warning">Missing</Badge></td>
                  <td className="actions">
                    <button className="btn btn-secondary btn-sm" type="button" disabled={save.saving} onClick={() => selectPair(from.id, to.id)}>Set time</button>
                  </td>
                </tr>
              ))}
              {travelTimes.map(({ fromStadiumId: from, toStadiumId: to, travelMinutes }) => (
                <tr key={`${from}/${to}`}>
                  <td><span className="cell-main">{stadiumName(from)}</span></td>
                  <td data-label="To">{stadiumName(to)}</td>
                  <td data-label="Minutes" className="num">{travelMinutes}</td>
                  <td className="actions">
                    <button className="icon-btn" type="button" aria-label={`Edit travel time from ${stadiumName(from)} to ${stadiumName(to)}`}
                      disabled={save.saving} onClick={() => selectPair(String(from), String(to))}><Pencil size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <form className="panel" noValidate onSubmit={handleSubmit}>
        <div className="panel-header"><h2 className="panel-title">Set a travel time</h2></div>
        <fieldset className="panel-body stack-sm" disabled={save.saving}>
          <Field label="From" error={errors.from}>
            <select required value={form.from} onChange={(event) => selectPair(event.target.value, form.to)}>{stadiumOptions(form.to)}</select>
          </Field>
          <Field label="To" error={errors.to}>
            <select required value={form.to} onChange={(event) => selectPair(form.from, event.target.value)}>{stadiumOptions(form.from)}</select>
          </Field>
          <Field label="Travel time (minutes)" error={errors.minutes}>
            <input required type="number" min="0" max="2147483647" step="1" value={form.minutes}
              onChange={(event) => { save.reset(); setForm({ ...form, minutes: event.target.value }) }} />
          </Field>
          {save.error && <Notice tone="error">{save.error.message}</Notice>}
          {save.saved && <Notice tone="success">Travel time saved.</Notice>}
        </fieldset>
        <div className="form-footer">
          <span />
          <button className="btn btn-primary" type="submit" disabled={save.saving}>{save.saving ? 'Saving…' : 'Save travel time'}</button>
        </div>
      </form>
    </div>
  )
}
