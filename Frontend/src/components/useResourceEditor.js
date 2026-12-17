import { useRef, useState } from 'react'
import { serverFieldErrors } from '../utils/validation.js'
import { useValidation } from './useValidation.js'

// Form state for the "register / edit" dialogs on the Teams, Stadiums and Officials pages.
// `form` is null while the dialog is closed. `save(form, editingId)` does the actual saving.
// With `rules`, every field is checked before saving; `fieldNames` maps request fields named in
// server errors to form fields. Typed values stay in the form when saving fails.
export function useResourceEditor(blank, save, label, { rules, fieldNames } = {}) {
  const [form, setForm] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [serverErrors, setServerErrors] = useState({})
  const validation = useValidation(form, rules, serverErrors)
  const submitting = useRef(false) // blocks a double click from saving twice

  function open(record = blank) {
    setForm(record)
    setEditingId(record.id ?? null)
    setError('')
    setSuccess('')
    setServerErrors({})
    validation.reset()
  }

  function close() {
    if (!submitting.current) setForm(null)
  }

  async function submit(event) {
    event.preventDefault()
    if (submitting.current) return
    setServerErrors({})
    if (!validation.check()) return
    if (!rules && !form.name.trim()) {
      setError(`${label} name is required.`)
      return
    }
    submitting.current = true
    setSaving(true)
    setError('')
    try {
      await save(form, editingId)
      setSuccess(`${form.name.trim()} ${editingId ? 'updated' : 'registered'}.`)
      setForm(null)
    } catch (requestError) {
      setServerErrors(serverFieldErrors(requestError, fieldNames))
      setError(requestError.message || `Could not save the ${label.toLowerCase()}.`)
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return {
    form, setForm, editingId, saving, error, success,
    fieldErrors: validation.errors, validationErrors: validation.problems, open, submit, close,
  }
}
