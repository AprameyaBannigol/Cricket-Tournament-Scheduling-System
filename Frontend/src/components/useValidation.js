import { useState } from 'react'
import { validate } from '../utils/validation.js'

// Checks a form against a rule set when it is submitted, then on every change after that,
// so a field stops being marked as soon as it is fixed. Typed values are never cleared.
// `errors` adds the server's field errors (shown until the next save); `problems` is this form's own.
export function useValidation(values, rules, serverErrors) {
  const [checked, setChecked] = useState(false)
  const problems = checked && rules && values ? validate(values, rules) : {}
  return {
    problems,
    errors: { ...serverErrors, ...problems },
    // Returns true when the form can be saved.
    check() {
      setChecked(true)
      return !rules || Object.keys(validate(values, rules)).length === 0
    },
    reset: () => setChecked(false),
  }
}
