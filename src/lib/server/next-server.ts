/**
 * Minimal stand-in for the small slice of `next/server` the route handlers use.
 * Handlers keep the standard Web `Request` / `Response` contract; this subclass only adds
 * `NextResponse.json`, `NextResponse.redirect` and the `response.cookies.set` helper.
 */

export type NextRequest = Request

export interface ResponseCookieOptions {
  httpOnly?: boolean
  sameSite?: 'lax' | 'strict' | 'none' | 'Lax' | 'Strict' | 'None'
  secure?: boolean
  path?: string
  maxAge?: number
  expires?: Date | number
}

interface CookieJar {
  set: (name: string, value: string, options?: ResponseCookieOptions) => void
  delete: (name: string) => void
}

function serializeCookie(name: string, value: string, options: ResponseCookieOptions = {}) {
  const sameSiteRaw = (options.sameSite ?? 'none').toString().toLowerCase()
  const sameSite = `${sameSiteRaw.charAt(0).toUpperCase()}${sameSiteRaw.slice(1)}`
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${options.path ?? '/'}`]

  if (options.maxAge !== undefined) parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`)
  if (options.expires !== undefined) parts.push(`Expires=${new Date(options.expires).toUTCString()}`)
  if (options.httpOnly !== false) parts.push('HttpOnly')
  if (options.secure !== false) parts.push('Secure')
  parts.push(`SameSite=${sameSite}`)
  return parts.join('; ')
}

export class NextResponse extends Response {
  private readonly cookieHeaders: string[] = []
  readonly cookies: CookieJar

  constructor(body?: BodyInit | null, init?: ResponseInit) {
    super(body, init)
    this.cookies = {
      set: (name, value, options) => {
        this.cookieHeaders.push(serializeCookie(name, value, options))
      },
      delete: (name) => {
        this.cookieHeaders.push(serializeCookie(name, '', { maxAge: 0 }))
      },
    }
  }

  /** Cookies queued through `response.cookies.set`, written by the Node adapter as Set-Cookie headers. */
  getSetCookies(): string[] {
    return this.cookieHeaders
  }

  static json(data: unknown, init: ResponseInit = {}) {
    const headers = new Headers(init.headers)
    if (!headers.has('content-type')) headers.set('content-type', 'application/json; charset=utf-8')
    return new NextResponse(JSON.stringify(data), { ...init, headers })
  }

  static redirect(input: string | URL, init?: number | ResponseInit) {
    const status = typeof init === 'number' ? init : (init?.status ?? 307)
    const headers = new Headers(typeof init === 'object' ? init?.headers : undefined)
    headers.set('location', String(input))
    return new NextResponse(null, { status, headers })
  }
}
