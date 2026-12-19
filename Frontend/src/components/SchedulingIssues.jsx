import { Link } from 'react-router-dom'
import { AlertCircle, ArrowRight, CheckCircle2, Circle } from 'lucide-react'
import { groupIssues, setupChecklist } from '../utils/schedulingIssues.js'
import { plural } from '../utils/format'
import { ProgressBar } from './ui'

// Issues grouped by the setup page that fixes them; each group expands to its details and a link to that page.
export default function SchedulingIssues({ issues, tournamentId }) {
  if (!issues?.length) return null
  return (
    <div className="issue-groups">
      {groupIssues(issues).map(({ area, label, path, issues: items }, index) => (
        <details key={area} className="issue-group" open={index === 0}>
          <summary><strong>{label}</strong> <span className="muted">· {plural(items.length, 'issue')}</span></summary>
          <ul className="issue-list">
            {items.map(({ code, message, matchNumber }, item) => <li key={`${code}/${matchNumber}/${item}`}>{message}</li>)}
          </ul>
          {path && <Link className="text-link small" to={path(tournamentId)}>Open {label.toLowerCase()}</Link>}
        </details>
      ))}
    </div>
  )
}

const STATUS = {
  done: [CheckCircle2, 'Done'],
  attention: [AlertCircle, 'Needs attention'],
  unchecked: [Circle, 'Not checked yet'],
}

// Every setup page with its readiness status and a link; readiness is the server's { ready, issues } or null.
export function SetupChecklist({ readiness, tournamentId }) {
  const { steps, done } = setupChecklist(readiness)
  return (
    <div className="stack">
      <div>
        <div className="row-between small"><strong>Setup complete</strong><span className="num">{done} of {steps.length}</span></div>
        <div className="mt-sm"><ProgressBar value={(done / steps.length) * 100} label="Scheduling setup completed" /></div>
      </div>
      <ul className="link-list setup-checklist">
        {steps.map(({ area, label, path, count, status }) => {
          const [Icon, text] = STATUS[status]
          return (
            <li key={area} className={`setup-step setup-step-${status}`}>
              <Link to={path(tournamentId)}>
                <span className="setup-step-name"><Icon size={16} aria-hidden="true" /> {label}</span>
                <span className="small setup-step-status">{status === 'attention' ? plural(count, 'issue') : text} <ArrowRight size={14} /></span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
