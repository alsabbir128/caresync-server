/**
 * Origin of the CareSync web client. Browser-facing redirects (OAuth, payment callbacks)
 * point here because the API runs on its own domain in the client/server split.
 */
export function publicOrigin(request?: Request): string {
  const configured = process.env.CLIENT_URL?.split(',')[0]?.trim()
  if (configured) return configured.replace(/\/+$/, '')

  if (request) {
    const url = new URL(request.url)
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
      return `${url.protocol}//${url.hostname}:3000`
    }
    return url.origin
  }

  return 'http://localhost:3000'
}
