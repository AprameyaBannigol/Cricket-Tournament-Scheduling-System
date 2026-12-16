import { useEffect, useState } from 'react'

// Runs `load(signal)` and returns { loading, data, error, retry }.
// `load` must be wrapped in useCallback by the caller; a new `load` starts a new request.
// The previous request is aborted when `load` changes or the component unmounts.
export function useApiResource(load) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ load, attempt, data })
      },
      (error) => {
        if (!controller.signal.aborted) setResult({ load, attempt, error })
      },
    )
    return () => controller.abort()
  }, [load, attempt])

  // The stored result only counts if it came from the current `load` and attempt;
  // otherwise a newer request is still running, so we report loading.
  const current = result?.load === load && result.attempt === attempt ? result : null
  return {
    loading: !current,
    data: current?.data,
    error: current?.error,
    retry: () => setAttempt((previous) => previous + 1),
  }
}
