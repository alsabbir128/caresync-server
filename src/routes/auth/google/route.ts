import { randomBytes } from 'node:crypto'
import { NextResponse } from '@/lib/server/next-server'
import { OAUTH_STATE_COOKIE } from '@/lib/server/oauth'
import { publicOrigin } from '@/lib/server/origin'

export async function GET(request: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  const origin = publicOrigin(request)

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL('/login?oauth=unavailable', origin))
  }

  const state = randomBytes(24).toString('base64url')
  const redirectUri = `${origin}/api/auth/google/callback`
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  authUrl.searchParams.set('client_id', clientId)
  authUrl.searchParams.set('redirect_uri', redirectUri)
  authUrl.searchParams.set('response_type', 'code')
  authUrl.searchParams.set('scope', 'openid email profile')
  authUrl.searchParams.set('state', state)
  authUrl.searchParams.set('prompt', 'select_account')

  const response = NextResponse.redirect(authUrl)
  response.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: true,
    path: '/',
    maxAge: 600,
  })
  return response
}
