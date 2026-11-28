import { clearSession, getUuid } from '../utils/token'

export class RequestError extends Error {
  constructor(readonly status: number, readonly body: string) {
    super(`${status}: ${body}`)
  }
}

export async function request<T>(url: string, options?: RequestInit, expectedUser?: string): Promise<T> {
  const res = await fetch(url, { ...options, credentials: 'include' })
  if (expectedUser && getUuid() !== expectedUser) throw new Error('Session changed')
  if (res.status === 401) {
    clearSession()
    window.location.href = '/login'
    throw new Error('Unauthorized')
  }
  if (!res.ok) {
    throw new RequestError(res.status, await res.text())
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

export async function requestForUser<T>(url: string, userUuid: string, options?: RequestInit): Promise<T> {
  if (getUuid() !== userUuid) throw new Error('Session changed')
  const headers = new Headers(options?.headers)
  headers.set('X-MangaDB-User', userUuid)
  const result = await request<T>(url, { ...options, headers, cache: 'no-store' }, userUuid)
  if (getUuid() !== userUuid) throw new Error('Session changed')
  return result
}
