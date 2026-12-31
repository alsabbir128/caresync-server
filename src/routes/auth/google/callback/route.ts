import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { signSessionToken, withSessionCookie } from '@/lib/server/auth'
import { OAUTH_STATE_COOKIE } from '@/lib/server/oauth'
import { publicOrigin } from '@/lib/server/origin'
import type { UserDoc } from '@/lib/server/documents'
import type { Role } from '@/lib/types'

interface GoogleTokenResponse {
  access_token?: string
  id_token?: string
  error?: string
}

interface GoogleProfile {
  sub?: string
  email?: string
  email_verified?: boolean
  name?: string
  picture?: string
}

function dashboardFor(role: Role) {
  if (role === 'admin') return '/dashboard/admin'
  if (role === 'operator') return '/dashboard/operator'
  return '/dashboard/patient'
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const origin = publicOrigin(request)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const storedState = request.headers
    .get('cookie')
    ?.split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${OAUTH_STATE_COOKIE}=`))
    ?.slice(OAUTH_STATE_COOKIE.length + 1)

  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL('/login?oauth=unavailable', origin))
  }

  if (!code || !state || !storedState || state !== storedState) {
    const response = NextResponse.redirect(new URL('/login?oauth=invalid_state', origin))
    response.cookies.set(OAUTH_STATE_COOKIE, '', { path: '/', maxAge: 0 })
    return response
  }

  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: 'authorization_code',
      }),
    })
    const tokens = (await tokenResponse.json()) as GoogleTokenResponse
    if (!tokenResponse.ok || !tokens.access_token) {
      throw new Error(tokens.error ?? 'Token exchange failed')
    }

    const profileResponse = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    })
    const profile = (await profileResponse.json()) as GoogleProfile
    if (!profile.email || !profile.email_verified) {
      throw new Error('Google account email is not verified')
    }

    const db = await getDb()
    const users = db.collection<UserDoc>(COLLECTIONS.users)
    const email = profile.email.toLowerCase()
    let user = await users.findOne({ email })
    const now = new Date()

    if (!user) {
      const newUser: UserDoc = {
        _id: new ObjectId(),
        name: profile.name?.trim() || email.split('@')[0],
        email,
        passwordHash: '',
        role: 'user',
        image: profile.picture ?? null,
        phone: null,
        bio: null,
        provider: 'google',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      }
      try {
        await users.insertOne(newUser)
        user = newUser
      } catch {
        user = await users.findOne({ email })
      }
    }

    if (!user) throw new Error('Could not create account')
    if (user.status !== 'active') {
      return NextResponse.redirect(new URL('/login?oauth=suspended', origin))
    }

    if (!user.image && profile.picture) {
      await users.updateOne({ _id: user._id }, { $set: { image: profile.picture, updatedAt: now } })
      user.image = profile.picture
    }

    const token = await signSessionToken(user)
    const response = NextResponse.redirect(new URL(dashboardFor(user.role), origin))
    response.cookies.set(OAUTH_STATE_COOKIE, '', { path: '/', maxAge: 0 })
    return withSessionCookie(response, token)
  } catch (error) {
    console.log('[v0] Google OAuth error:', (error as Error).message)
    return NextResponse.redirect(new URL('/login?oauth=failed', origin))
  }
}
