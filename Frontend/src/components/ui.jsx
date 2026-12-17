// Small shared components used across pages.
// Styling lives in index.css; these components only add the right class names and markup.

import { cloneElement, isValidElement, useEffect, useId } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

// The cricket ball logo used in the sidebar, header and favicon.
export function BallMark({ size = 26 }) {
  return (
    <svg className="brand-ball" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="var(--ball)" />
      <path d="M9 5.5c4 5.5 4 15.5 0 21M23 5.5c-4 5.5-4 15.5 0 21" fill="none"
        stroke="#f3eee6" strokeWidth="1.6" strokeDasharray="2 1.6" />
    </svg>
  )
}

// Title area at the top of every page. `context` is a short line above the title,
// usually the tournament name.
export function PageHeader({ context, title, description, actions }) {
  return (
    <header className="page-header">
      <div className="page-header-text">
        {context && <p className="page-context">{context}</p>}
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  )
}

// A white section box with an optional heading row.
export function Panel({ title, subtitle, actions, footer, flush = false, className = '', children }) {
  return (
    <section className={`panel ${className}`}>
      {(title || actions) && (
        <div className="panel-header">
          <div>
            {title && <h2 className="panel-title">{title}</h2>}
            {subtitle && <p className="panel-subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="row">{actions}</div>}
        </div>
      )}
      <div className={flush ? 'panel-body-flush' : 'panel-body'}>{children}</div>
      {footer && <div className="panel-footer">{footer}</div>}
    </section>
  )
}

// tone: 'success' | 'warning' | 'danger' | 'info' | 'live' | 'neutral'
export function Badge({ tone = 'neutral', children }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

// Picks a badge colour from common status words used by the backend and the demo.
export function StatusBadge({ status }) {
  if (!status) return null
  const text = String(status).toLowerCase()
  let tone = 'neutral'
  if (['live', 'in progress', 'in_progress'].includes(text)) tone = 'live'
  else if (['completed', 'available', 'active', 'verified', 'ready'].includes(text)) tone = 'success'
  else if (['upcoming', 'scheduled', 'registered'].includes(text)) tone = 'info'
  else if (['maintenance', 'not ready', 'pending', 'tied'].includes(text)) tone = 'warning'
  else if (['abandoned', 'unavailable', 'inactive', 'disabled'].includes(text)) tone = 'danger'

  const label = text === 'live' || text === 'in_progress' ? 'In progress' : text.replaceAll('_', ' ')
  return <Badge tone={tone}>{label.charAt(0).toUpperCase() + label.slice(1)}</Badge>
}

// A coloured message box. tone: 'info' | 'success' | 'error' | 'warning' | 'demo'
export function Notice({ tone = 'info', children }) {
  const icons = { success: CheckCircle2, error: AlertCircle, warning: AlertCircle }
  const Icon = icons[tone] || Info
  return (
    <div className={`notice notice-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon size={17} aria-hidden="true" />
      <div>{children}</div>
    </div>
  )
}

// Wraps a form control with its label and an optional hint or error.
// The <label> element contains the input, so clicking the label focuses it.
export function Field({ label, hint, error, className = '', children }) {
  // A single input inside gets aria-invalid, so screen readers announce it and the red border applies.
  const control = error && isValidElement(children) ? cloneElement(children, { 'aria-invalid': true }) : children
  return (
    <label className={`field ${error ? 'field-invalid' : ''} ${className}`}>
      <span className="field-label">{label}</span>
      {control}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </label>
  )
}

// Lists every problem on a form that failed validation, next to the save button.
export function ValidationSummary({ errors, className = 'form-notice' }) {
  const messages = [...new Set(Object.values(errors ?? {}).filter(Boolean))]
  if (messages.length === 0) return null
  return (
    <div className={className}><Notice tone="error">
      {messages.length === 1 ? 'Correct the highlighted field and save again.' : `Correct the ${messages.length} highlighted fields and save again.`}
      <ul className="validation-list">{messages.map((message) => <li key={message}>{message}</li>)}</ul>
    </Notice></div>
  )
}

// The dark green scoreboard strip. Put <ScoreCell> items inside it.
export function Scoreboard({ label, children }) {
  return <div className="scoreboard" role="group" aria-label={label}>{children}</div>
}

export function ScoreCell({ value, label }) {
  const isText = typeof value === 'string' && !/^[\d.,+\-–·\s%]+$/.test(value)
  return (
    <div className="scoreboard-cell">
      <span className={`scoreboard-value ${isText ? 'is-text' : ''}`} title={String(value)}>{value}</span>
      <span className="scoreboard-label">{label}</span>
    </div>
  )
}

export function ProgressBar({ value, label }) {
  const percent = Math.max(0, Math.min(100, Number(value) || 0))
  return (
    <div className="progress" role="progressbar" aria-label={label}
      aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(percent)}>
      <div className="progress-bar" style={{ width: `${percent}%` }} />
    </div>
  )
}

// A row of buttons where exactly one is selected (used for filters and view switches).
// options is a list of { value, label }.
export function Segmented({ label, options, value, onChange }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button"
          className={option.value === value ? 'active' : ''}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, children, actions }) {
  return (
    <div className="empty-state">
      {Icon && <Icon size={28} aria-hidden="true" />}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  )
}

export function LoadingState({ message = 'Loading…' }) {
  return (
    <div className="loading-state" role="status">
      <span className="spinner" aria-hidden="true" />
      {message}
    </div>
  )
}

// A dialog that fades in and slides up. Closes on Escape, on the X button,
// or by clicking the dark backdrop. Set `busy` while saving so it cannot be closed mid-request.
export function Modal({ open, title, description, onClose, busy = false, footer, children }) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    function handleKey(event) {
      if (event.key === 'Escape' && !busy) onClose()
    }
    document.addEventListener('keydown', handleKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleKey)
      document.body.style.overflow = ''
    }
  }, [open, busy, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal-backdrop"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) onClose()
          }}>
          <motion.div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId}
            initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}>
            <div className="modal-header">
              <div>
                <h2 id={titleId}>{title}</h2>
                {description && <p>{description}</p>}
              </div>
              <button className="icon-btn" type="button" aria-label="Close" disabled={busy} onClick={onClose}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">{children}</div>
            {footer && <div className="modal-footer">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
