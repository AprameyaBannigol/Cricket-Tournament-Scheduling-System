import { useCallback, useEffect, useState } from 'react'

// Unlike useApiResource, this keeps the current data on screen while it refreshes.
export function useDashboard(fetchDashboard, fallbackError) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (signal) => {
    setLoading(true)
    setError('')
    try {
      const dashboard = await fetchDashboard(signal)
      if (!signal?.aborted) setData(dashboard)
    } catch (requestError) {
      if (!signal?.aborted) setError(requestError.message || fallbackError)
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [fetchDashboard, fallbackError])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  return { data, loading, error, refresh: () => load() }
}
