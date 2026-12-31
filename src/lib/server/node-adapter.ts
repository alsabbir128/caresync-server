import { Readable } from 'node:stream'
import type { NextFunction, Request as ExpressRequest, Response as ExpressResponse } from 'express'

export type RouteContext = { params: Promise<Record<string, string>> }
export type WebHandler = (request: Request, context: RouteContext) => Promise<Response> | Response

function readBody(req: ExpressRequest): BodyInit | undefined {
  const method = req.method.toUpperCase()
  if (method === 'GET' || method === 'HEAD') return undefined

  const body = req.body
  if (body === undefined || body === null) return undefined
  if (Buffer.isBuffer(body)) return body.length > 0 ? new Uint8Array(body) : undefined
  if (typeof body === 'string') return body.length > 0 ? body : undefined
  // Some serverless runtimes hand over an already parsed body; re-serialise it in the original format.
  if (typeof body === 'object') {
    const contentType = (req.get('content-type') ?? '').toLowerCase()
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const params = new URLSearchParams()
      for (const [key, value] of Object.entries(body as Record<string, unknown>)) params.append(key, String(value))
      return params.toString()
    }
  }
  return JSON.stringify(body)
}

function requestUrl(req: ExpressRequest) {
  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim()
  const protocol = forwardedProto || req.protocol || 'http'
  const host = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host') || 'localhost'
  return `${protocol}://${host}${req.originalUrl}`
}

/**
 * Runs a Web-standard route handler (Request -> Response) inside Express.
 * Streaming bodies (the AI assistant) are piped straight through.
 */
export function toExpressHandler(handler: WebHandler) {
  return async (req: ExpressRequest, res: ExpressResponse, next: NextFunction) => {
    try {
      const headers = new Headers()
      for (const [key, value] of Object.entries(req.headers)) {
        if (value === undefined) continue
        if (Array.isArray(value)) value.forEach((item) => headers.append(key, item))
        else headers.set(key, value)
      }
      headers.delete('content-length')
      headers.delete('transfer-encoding')

      const body = readBody(req)
      const request = new Request(requestUrl(req), {
        method: req.method.toUpperCase(),
        headers,
        body,
      })

      const params: Record<string, string> = {}
      for (const [key, value] of Object.entries(req.params ?? {})) {
        if (typeof value === 'string') params[key] = value
      }

      const response = await handler(request, { params: Promise.resolve(params) })

      res.status(response.status)
      response.headers.forEach((value, key) => {
        if (key.toLowerCase() === 'set-cookie') return
        res.setHeader(key, value)
      })

      const queued =
        typeof (response as unknown as { getSetCookies?: () => string[] }).getSetCookies === 'function'
          ? (response as unknown as { getSetCookies: () => string[] }).getSetCookies()
          : []
      const cookies = [...response.headers.getSetCookie(), ...queued]
      if (cookies.length > 0) res.setHeader('set-cookie', cookies)

      if (!response.body) {
        res.end()
        return
      }

      const stream = Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0])
      stream.on('error', (error) => {
        console.log('[caresync-server] Response stream error:', (error as Error).message)
        res.destroy()
      })
      stream.pipe(res)
    } catch (error) {
      next(error)
    }
  }
}
