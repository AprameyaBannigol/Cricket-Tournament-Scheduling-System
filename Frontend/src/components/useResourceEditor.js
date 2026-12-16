import { useRef, useState } from 'react'

// Form state for the "register / edit" dialogs on the Teams, Stadiums and Officials pages.
// `form` is null while the dialog is closed. `save(form, editingId)` does the actual saving.
export function useResourceEditor(blank, save, label) {
  const [form, setForm] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const submitting = useRef(false) // blocks a double click from saving twice

  function open(record = blank) {
    setForm(record)
    setEditingId(record.id ?? null)
    setError('')
    setSuccess('')
  }

  function close() {
    if (!submitting.current) setForm(null)
  }

  async function submit(event) {
    event.preventDefault()
    if (submitting.current) return
    if (!form.name.trim()) {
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
      setError(requestError.message || `Could not save the ${label.toLowerCase()}.`)
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return { form, setForm, editingId, saving, error, success, open, submit, close }
}
