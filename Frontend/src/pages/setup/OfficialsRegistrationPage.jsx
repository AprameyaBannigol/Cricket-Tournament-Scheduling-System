import { Link } from 'react-router-dom'
import { ArrowRight, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { officialApi } from '../../api/tournamentResources'
import LiveTournamentResources from '../../components/LiveTournamentResources'
import { useResourceEditor } from '../../components/useResourceEditor'
import { officialRules, officialFieldNames } from '../../utils/validation'
import { useTournamentSetup } from '../../context/TournamentSetupContext'
import { Badge, EmptyState, Field, Modal, Notice, PageHeader, Panel, ValidationSummary } from '../../components/ui'
import { humanize } from '../../utils/format'

const blankOfficial = { name: '', role: 'On-field Umpire', cert: 'State Panel', available: true, matches: 0, blackoutDates: '' }

// [code saved by the backend, label shown to people]
const officialRoles = [
  ['UMPIRE', 'On-field Umpire'],
  ['THIRD_UMPIRE', 'Third Umpire'],
  ['REFEREE', 'Match Referee'],
  ['SCORER', 'Official Scorer'],
]

export default function OfficialsRegistrationPage() {
  return <LiveTournamentResources api={officialApi} subject="officials" View={OfficialsView} />
}

export function DemoOfficialsRegistrationPage() {
  const { activeTournament, officials, addOfficial, updateOfficial, removeOfficial, updateStepStatus } = useTournamentSetup()

  function save(form, editingId) {
    if (editingId) updateOfficial(editingId, { ...form, matches: Number(form.matches) })
    else addOfficial({ ...form, matches: Number(form.matches) })
    updateStepStatus('officials', 'Completed')
  }

  return <OfficialsView demo activeTournament={activeTournament} records={officials} save={save} removeOfficial={removeOfficial} />
}

function OfficialsView({ demo = false, activeTournament, selector, records: officials, save, removeOfficial }) {
  const blank = demo ? blankOfficial : { ...blankOfficial, role: 'UMPIRE' }
  const editor = useResourceEditor(blank, save, 'Official', demo ? undefined : { rules: officialRules, fieldNames: officialFieldNames })
  const { form, setForm } = editor
  // The demo stores the readable label; the live API stores the code.
  const roleOptions = demo ? officialRoles.map(([, label]) => [label, label]) : officialRoles
  const roleName = (role) => roleOptions.find(([code]) => code === role)?.[1] || humanize(role) || '—'
  const editingRole = officials.find(({ id }) => id === editor.editingId)?.role
  const nextStepPath = demo ? '/availability' : `/availability?tournament=${activeTournament.id}`

  function confirmRemove(official) {
    if (window.confirm(`Remove ${official.name}?`)) removeOfficial(official.id)
  }

  return (
    <>
      <PageHeader
        context={activeTournament?.name}
        title="Officials"
        description="Umpires, referees and scorers who can be assigned to matches."
        actions={<button className="btn btn-primary" type="button" onClick={() => editor.open()}><Plus size={16} /> Register official</button>}
      />

      <div className="stack">
        {selector && <div className="page-toolbar">{selector}</div>}
        {editor.success && <Notice tone="success">{editor.success}</Notice>}

        <Panel flush>
          {officials.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No officials registered"
              actions={<button className="btn btn-primary" type="button" onClick={() => editor.open()}>Register the first official</button>}>
              Each match needs officials, so register at least two before scheduling.
            </EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table table-stack">
                <thead>
                  <tr>
                    <th>Official</th><th>Role</th>
                    {demo && <th className="num">Matches</th>}{demo && <th>Unavailable on</th>}
                    <th>Status</th><th><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {officials.map((official) => (
                    <tr key={official.id}>
                      <td>
                        <span className="cell-main">{official.name}</span>
                        <span className="cell-sub">{official.cert || 'No qualification listed'}</span>
                      </td>
                      <td data-label="Role">{roleName(official.role)}</td>
                      {demo && <td data-label="Matches" className="num">{official.matches}</td>}
                      {demo && <td data-label="Unavailable on">{official.blackoutDates || <span className="muted">No dates</span>}</td>}
                      <td data-label="Status">
                        {official.available
                          ? <Badge tone="success">Available</Badge>
                          : <Badge tone="danger">{demo ? 'Unavailable' : humanize(official.status) || 'Inactive'}</Badge>}
                      </td>
                      <td className="actions">
                        <button className="icon-btn" type="button" aria-label={`Edit ${official.name}`}
                          onClick={() => editor.open(demo ? { ...blankOfficial, ...official } : official)}><Pencil size={16} /></button>
                        {removeOfficial && (
                          <button className="icon-btn danger" type="button" aria-label={`Remove ${official.name}`} onClick={() => confirmRemove(official)}><Trash2 size={16} /></button>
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
              {demo ? 'Next step: set playing windows and rest rules.' : 'Unavailable dates for each official are set under Availability.'}
            </span>
            <Link className="btn btn-primary btn-sm" to={nextStepPath}>Availability <ArrowRight size={15} /></Link>
          </div>
        </Panel>

        {demo && <Notice tone="demo">Officials are shared by every demo tournament and saved in this browser.</Notice>}
      </div>

      <Modal open={Boolean(form)} busy={editor.saving} onClose={editor.close}
        title={editor.editingId ? 'Edit official' : 'Register an official'}
        footer={<>
          <button className="btn btn-ghost" type="button" disabled={editor.saving} onClick={editor.close}>Cancel</button>
          <button className="btn btn-primary" type="submit" form="official-form" disabled={editor.saving}>
            {editor.saving ? 'Saving…' : editor.editingId ? 'Save changes' : 'Register official'}
          </button>
        </>}>
        {form && (
          <form id="official-form" noValidate={!demo} onSubmit={editor.submit}>
            <fieldset className="form-grid" disabled={editor.saving}>
              <Field label="Full name" error={editor.fieldErrors.name} className="form-wide">
                <input required autoFocus maxLength={255} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
              </Field>
              <Field label="Role" error={editor.fieldErrors.role}>
                <select required value={form.role ?? ''} onChange={(event) => setForm({ ...form, role: event.target.value })}>
                  <option value="" disabled>Select a role</option>
                  {editingRole && !roleOptions.some(([code]) => code === editingRole) && <option>{editingRole}</option>}
                  {roleOptions.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
              </Field>
              <Field label="Qualification" error={editor.fieldErrors.cert} hint="e.g. State panel, Level 2">
                <input value={form.cert ?? ''} onChange={(event) => setForm({ ...form, cert: event.target.value })} />
              </Field>
              {demo && (
                <>
                  <Field label="Matches already assigned">
                    <input type="number" min="0" value={form.matches} onChange={(event) => setForm({ ...form, matches: event.target.value })} />
                  </Field>
                  <Field label="Unavailable dates" hint="Comma-separated, e.g. 2026-11-03">
                    <input value={form.blackoutDates} onChange={(event) => setForm({ ...form, blackoutDates: event.target.value })} />
                  </Field>
                </>
              )}
              <div className="form-wide">
                <label className="checkbox-inline">
                  <input type="checkbox" checked={form.available} onChange={(event) => setForm({ ...form, available: event.target.checked })} />
                  Available to be assigned to matches
                </label>
              </div>
            </fieldset>
            <ValidationSummary className="mt" errors={editor.validationErrors} />
            {editor.error && <div className="mt"><Notice tone="error">{editor.error}</Notice></div>}
          </form>
        )}
      </Modal>
    </>
  )
}
