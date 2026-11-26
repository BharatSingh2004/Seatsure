// Small fetch wrapper. Cookies carry the JWTs, so we never touch tokens in JS
// (they are httpOnly). On a 401 we try ONE silent refresh, then retry.
const BASE = '/api/v1'

export class ApiError extends Error {
  constructor(status, error) {
    super(error?.message || 'Request failed')
    this.status = status
    this.code = error?.code
    this.details = error?.details
  }
}

async function raw(path, { method = 'GET', body, headers } = {}) {
  return fetch(BASE + path, {
    method,
    credentials: 'include',
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  })
}

let refreshing = null
async function tryRefresh() {
  refreshing ??= raw('/auth/refresh', { method: 'POST' }).finally(() => { refreshing = null })
  return (await refreshing).ok
}

export async function api(path, opts = {}) {
  let res = await raw(path, opts)
  if (res.status === 401 && !path.startsWith('/auth/') && (await tryRefresh())) {
    res = await raw(path, opts)
  }
  if (res.status === 204) return null
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, json.error)
  return json
}

export function toQuery(params) {
  const q = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => { if (v !== '' && v != null) q.set(k, v) })
  const s = q.toString()
  return s ? `?${s}` : ''
}

export const fmtDate = (d) =>
  new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
export const fmtMoney = (n) => (Number(n) === 0 ? 'Free' : `₹${Number(n).toLocaleString('en-IN')}`)
