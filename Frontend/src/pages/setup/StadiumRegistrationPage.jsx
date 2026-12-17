import { Link } from 'react-router-dom'
import { ArrowRight, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { stadiumApi } from '../../api/tournamentResources'
import LiveTournamentResources from '../../components/LiveTournamentResources'
import { useResourceEditor } from '../../components/useResourceEditor'
import { stadiumRules, stadiumFieldNames } from '../../utils/validation'
import { useTournamentSetup } from '../../context/TournamentSetupContext'
import { Badge, EmptyState, Field, Modal, Notice, PageHeader, Panel, StatusBadge, ValidationSummary } from '../../components/ui'

const blankGround = {
  name: '', shortName: '', type: 'Natural Turf', capacity: '5000', pitches: 1, curator: '',
  floodlights: true, availabilityStatus: 'available', availability: '09:00–18:00', blackoutDates: '',
  latitude: '', longitude: '',
}

export default function StadiumRegistrationPage() {
  return <LiveTournamentResources api={stadiumApi} subject="stadiums" View={StadiumsView} />
}

export function DemoStadiumRegistrationPage() {
  const { activeTournament, stadiums, addStadium, updateStadium, removeStadium, updateStepStatus } = useTournamentSetup()

  function save(form, editingId) {
    const ground = { ...form, capacity: Number(form.capacity).toLocaleString('en-US'), pitches: Number(form.pitches) }
    if (editingId) updateStadium(editingId, ground)
    else addStadium({ ...ground, status: form.availabilityStatus === 'maintenance' ? 'Maintenance' : 'Available' })
    updateStepStatus('stadiums', 'Completed')
  }

  return <StadiumsView demo activeTournament={activeTournament} records={stadiums} save={save} removeStadium={removeStadium} />
}

function statusText(status) {
  if (status === 'available') return 'Available'
  if (status === 'maintenance') return 'Maintenance'
  return status || ''
}

function StadiumsView({ demo = false, activeTournament, selector, records: stadiums, save, removeStadium }) {
  const editor = useResourceEditor(blankGround, save, 'Ground', demo ? undefined : { rules: stadiumRules, fieldNames: stadiumFieldNames })
  const { form, setForm } = editor
  const nextStepPath = demo ? '/officials' : `/officials?tournament=${activeTournament.id}`
  const editingStatus = stadiums.find(({ id }) => id === editor.editingId)?.availabilityStatus

  function openEditor(stadium) {
    // Demo capacities are stored as "8,000", so strip the commas for the number input.
    editor.open(demo ? { ...blankGround, ...stadium, capacity: String(stadium.capacity).replace(/,/g, '') } : stadium)
  }

  function confirmRemove(stadium) {
    if (window.confirm(`Remove ${stadium.name}?`)) removeStadium(stadium.id)
  }

  return (
    <>
      <PageHeader
        context={activeTournament?.name}
        title="Stadiums"
        description="Grounds available for this tournament, with pitch and floodlight details."
        actions={<button className="btn btn-primary" type="button" onClick={() => editor.open()}><Plus size={16} /> Register ground</button>}
      />

      <div className="stack">
        {selector && <div className="page-toolbar">{selector}</div>}
        {editor.success && <Notice tone="success">{editor.success}</Notice>}

        <Panel flush>
          {stadiums.length === 0 ? (
            <EmptyState icon={MapPin} title="No grounds registered"
              actions={<button className="btn btn-primary" type="button" onClick={() => editor.open()}>Register the first ground</button>}>
              At least two available grounds are needed to generate a schedule.
            </EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table table-stack">
                <thead>
                  <tr>
                    <th>Ground</th><th>Surface</th><th className="num">Capacity</th><th className="num">Pitches</th>
                    {demo && <th>Hours</th>}{demo && <th>Blackout dates</th>}
                    <th>Status</th><th><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {stadiums.map((stadium) => (
                    <tr key={stadium.id}>
                      <td>
                        <span className="cell-main">{stadium.name}</span>
                        <span className="cell-sub">
                          {stadium.floodlights ? 'Floodlit' : 'Day matches only'}{stadium.curator ? `, curator ${stadium.curator}` : ''}
                        </span>
                      </td>
                      <td data-label="Surface">{stadium.type || '—'}</td>
                      <td data-label="Capacity" className="num">{stadium.capacity?.toLocaleString('en-US') ?? '—'}</td>
                      <td data-label="Pitches" className="num">{stadium.pitches ?? '—'}</td>
                      {demo && <td data-label="Hours" className="num">{stadium.availability || 'Not set'}</td>}
                      {demo && <td data-label="Blackout dates">{stadium.blackoutDates || <span className="muted">None</span>}</td>}
                      <td data-label="Status">{stadium.availabilityStatus ? <StatusBadge status={statusText(stadium.availabilityStatus)} /> : <Badge>Not set</Badge>}</td>
                      <td className="actions">
                        <button className="icon-btn" type="button" aria-label={`Edit ${stadium.name}`} onClick={() => openEditor(stadium)}><Pencil size={16} /></button>
                        {removeStadium && (
                          <button className="icon-btn danger" type="button" aria-label={`Remove ${stadium.name}`} onClick={() => confirmRemove(stadium)}><Trash2 size={16} /></button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="panel-footer">
            <span className="muted small">
              {demo ? 'Next step: register match officials.' : 'Playing windows and blackout dates are set under Availability.'}
            </span>
            <Link className="btn btn-primary btn-sm" to={nextStepPath}>Officials <ArrowRight size={15} /></Link>
          </div>
        </Panel>

        {demo && <Notice tone="demo">Grounds are shared by every demo tournament and saved in this browser.</Notice>}
      </div>

      <Modal open={Boolean(form)} busy={editor.saving} onClose={editor.close}
        title={editor.editingId ? 'Edit ground' : 'Register a ground'}
        footer={<>
          <button className="btn btn-ghost" type="button" disabled={editor.saving} onClick={editor.close}>Cancel</button>
          <button className="btn btn-primary" type="submit" form="stadium-form" disabled={editor.saving}>
            {editor.saving ? 'Saving…' : editor.editingId ? 'Save changes' : 'Register ground'}
          </button>
        </>}>
        {form && (
          <form id="stadium-form" noValidate={!demo} onSubmit={editor.submit}>
            <fieldset className="form-grid" disabled={editor.saving}>
              <Field label="Ground name" error={editor.fieldErrors.name}>
                <input required autoFocus maxLength={255} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
              </Field>
              <Field label="Short name" error={editor.fieldErrors.shortName}>
                <input value={form.shortName ?? ''} onChange={(event) => setForm({ ...form, shortName: event.target.value })} />
              </Field>
              <Field label="Surface" error={editor.fieldErrors.type} hint="e.g. Natural turf, matting">
                <input value={form.type ?? ''} onChange={(event) => setForm({ ...form, type: event.target.value })} />
              </Field>
              <Field label="Curator" error={editor.fieldErrors.curator}>
                <input value={form.curator ?? ''} onChange={(event) => setForm({ ...form, curator: event.target.value })} />
              </Field>
              <Field label="Capacity" error={editor.fieldErrors.capacity}>
                <input type="number" min="0" max={2147483647} required={demo} value={form.capacity ?? ''}
                  onChange={(event) => setForm({ ...form, capacity: event.target.value })} />
              </Field>
              <Field label="Number of pitches" error={editor.fieldErrors.pitches}>
                <input type="number" min="1" max={2147483647} value={form.pitches ?? ''}
                  onChange={(event) => setForm({ ...form, pitches: event.target.value })} />
              </Field>
              <Field label="Status">
                <select value={form.availabilityStatus ?? ''} onChange={(event) => setForm({ ...form, availabilityStatus: event.target.value })}>
                  {!demo && <option value="">Not set</option>}
                  {!demo && editingStatus && !['available', 'maintenance'].includes(editingStatus) && <option>{editingStatus}</option>}
                  <option value="available">Available</option>
                  <option value="maintenance">Under maintenance</option>
                </select>
              </Field>
              <div className="field field-end">
                <label className="checkbox-inline">
                  <input type="checkbox" checked={Boolean(form.floodlights)} onChange={(event) => setForm({ ...form, floodlights: event.target.checked })} />
                  Has floodlights (night matches allowed)
                </label>
              </div>
              {!demo && (
                <>
                  <Field label="Latitude" error={editor.fieldErrors.latitude} hint="Optional, e.g. 15.8497">
                    <input type="number" step="any" min="-90" max="90" inputMode="decimal" value={form.latitude ?? ''}
                      onChange={(event) => setForm({ ...form, latitude: event.target.value })} />
                  </Field>
                  <Field label="Longitude" error={editor.fieldErrors.longitude} hint="Optional, e.g. 74.4977">
                    <input type="number" step="any" min="-180" max="180" inputMode="decimal" value={form.longitude ?? ''}
                      onChange={(event) => setForm({ ...form, longitude: event.target.value })} />
                  </Field>
                  <p className="field-hint form-wide">Add both latitude and longitude to show weather forecasts for this ground.</p>
                </>
              )}
              {demo && (
                <>
                  <Field label="Playing hours" hint="e.g. 09:00–18:00">
                    <input value={form.availability ?? ''} onChange={(event) => setForm({ ...form, availability: event.target.value })} />
                  </Field>
                  <Field label="Blackout dates" hint="Comma-separated, e.g. 2026-11-07">
                    <input value={form.blackoutDates ?? ''} onChange={(event) => setForm({ ...form, blackoutDates: event.target.value })} />
                  </Field>
                </>
              )}
            </fieldset>
            <ValidationSummary className="mt" errors={editor.validationErrors} />
            {editor.error && <div className="mt"><Notice tone="error">{editor.error}</Notice></div>}
          </form>
        )}
      </Modal>
    </>
  )
}
