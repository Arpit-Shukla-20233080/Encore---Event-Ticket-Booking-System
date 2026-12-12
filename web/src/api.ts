import type { Show } from '../../shared/contracts'
export type { Booking, Show, User } from '../../shared/contracts'
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function request(path: string, options: RequestInit = {}) {
  if (import.meta.env.MODE === 'pages') {
    const { demoFetch } = await import('../pages/transport.js')
    return demoFetch(path, options)
  }
  return fetch('/api' + path, {
    ...options,
    credentials: 'same-origin',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await request(path, options)
  if (res.status === 204) return undefined as T
  const data = await res.json()
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/'))
      window.dispatchEvent(new Event('encore:expired'))
    throw new ApiError(res.status, data.error?.message || 'The request could not be completed.')
  }
  return data as T
}
export const send = <T>(
  path: string,
  body: unknown,
  method = 'POST',
  headers?: Record<string, string>,
) => api<T>(path, { method, body: JSON.stringify(body), headers })
export const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Please try again.'
export const currency = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value)
export const dateLabel = (
  date: string,
  options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' },
) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', ...options }).format(new Date(date))
export const timeLabel = (date: string) =>
  dateLabel(date, { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()
export const unavailable = (show: Show, now: number) =>
  Date.parse(show.startsAt) <= now ? 'Event started' : show.seatsAvailable === 0 ? 'Sold out' : ''
