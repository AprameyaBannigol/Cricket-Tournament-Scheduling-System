export class ApiError extends Error {
  constructor(status, message, issues = [], fieldErrors = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.issues = issues
    // [{ field, message }] for each invalid request field, when the server names them.
    this.fieldErrors = fieldErrors
  }
}

// The CSRF token stays the same for the whole session cookie, so it is fetched once and reused
// instead of costing an extra round trip before every write. The server issues a new token
// when someone signs in or out, so those requests drop the cached one.
let csrfToken = null
const ROTATES_CSRF = ['/api/auth/login', '/api/auth/logout']

// Sends API requests with the session cookie and adds the CSRF token to writes.
export async function requestJson(path, { method = 'GET', body, signal } = {}) {
  const verb = method.toUpperCase()
  const isWrite = !['GET', 'HEAD', 'OPTIONS'].includes(verb)
  const cachedToken = isWrite ? csrfToken : null

  let response = await send(path, verb, body, signal, isWrite ? await ensureCsrfToken() : null)
  // A cached token can be stale (for example after the session expired on the server).
  // Fetch a fresh one and retry once; a real permission problem still ends in 403.
  if (response.status === 403 && cachedToken) {
    csrfToken = null
    response = await send(path, verb, body, signal, await ensureCsrfToken())
  }
  if (isWrite && ROTATES_CSRF.includes(path)) csrfToken = null

  const payload = await readBody(response, signal)
  if (!response.ok) {
    const problem = payload.json
    throw new ApiError(response.status,
      problem?.detail || problem?.message || `The server returned an error (${response.status}).`,
      Array.isArray(problem?.issues) ? problem.issues : [],
      Array.isArray(problem?.fieldErrors) ? problem.fieldErrors : [])
  }
  // Successful writes may have no body at all (204 No Content, or an empty 200).
  if (payload.empty) return null
  if (payload.json === undefined) throw new ApiError(response.status, 'The server returned an unreadable response.')
  return payload.json
}

async function send(path, method, body, signal, token) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers['X-XSRF-TOKEN'] = token
  try {
    return await fetch(path, {
      method,
      headers,
      signal,
      credentials: 'include',
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(0, 'Could not reach the tournament server. Check your connection and try again.')
  }
}

// Reads the body as text first, so an empty body is not mistaken for broken JSON.
// Returns { empty: true } for no body, { json } for JSON, and { json: undefined } otherwise.
async function readBody(response, signal) {
  if (response.status === 204 || response.status === 205) return { empty: true }
  let text
  try {
    text = await response.text()
  } catch (error) {
    if (signal?.aborted) throw error
    return { json: undefined }
  }
  if (text.trim() === '') return { empty: true }
  try {
    return { json: JSON.parse(text) }
  } catch {
    return { json: undefined }
  }
}

async function ensureCsrfToken() {
  if (csrfToken) return csrfToken
  try {
    const response = await fetch('/api/auth/csrf', { credentials: 'include', headers: { Accept: 'application/json' } })
    if (!response.ok) return null
    const payload = await response.json()
    csrfToken = payload.token || null
    return csrfToken
  } catch {
    return null
  }
}
