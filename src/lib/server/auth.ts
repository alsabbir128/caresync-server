import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { ObjectId } from 'mongodb'
import { SignJWT, jwtVerify } from 'jose'
import { NextResponse } from './next-server'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import type { UserDoc } from '@/lib/server/documents'
import type { Role, SessionUser } from '@/lib/types'

export const SESSION_COOKIE = 'caresync_session'
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7

const globalForSecret = globalThis as typeof globalThis & {
  __caresyncSecret?: Promise<Uint8Array>
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10)
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash)
}

function decodeSecret(value: string) {
  return new TextEncoder().encode(value)
}

async function getJwtSecret(): Promise<Uint8Array> {
  const envSecret = process.env.JWT_SECRET
  if (envSecret && envSecret.length >= 16) {
    return decodeSecret(envSecret)
  }

  if (!globalForSecret.__caresyncSecret) {
    globalForSecret.__caresyncSecret = (async () => {
      const db = await getDb()
      const settings = db.collection(COLLECTIONS.settings)
      const existing = await settings.findOne<{ value: string }>({ _id: 'jwt_secret' as never })
      if (existing?.value) return decodeSecret(existing.value)

      const generated = randomBytes(48).toString('base64url')
      try {
        await settings.updateOne(
          { _id: 'jwt_secret' as never },
          { $setOnInsert: { value: generated, createdAt: new Date() } },
          { upsert: true }
        )
      } catch {
        // A concurrent request created it first; re-read below.
      }
      const stored = await settings.findOne<{ value: string }>({ _id: 'jwt_secret' as never })
      return decodeSecret(stored?.value ?? generated)
    })()
  }

  return globalForSecret.__caresyncSecret
}

export async function signSessionToken(user: Pick<UserDoc, '_id' | 'role' | 'name' | 'email'>) {
  const secret = await getJwtSecret()
  return new SignJWT({ role: user.role, name: user.name, email: user.email })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user._id.toString())
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secret)
}

export async function verifySessionToken(token: string) {
  try {
    const secret = await getJwtSecret()
    const { payload } = await jwtVerify(token, secret)
    if (!payload.sub) return null
    return {
      userId: payload.sub,
      role: payload.role as Role,
      name: String(payload.name ?? ''),
      email: String(payload.email ?? ''),
    }
  } catch {
    return null
  }
}

function sessionCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: 'none' as const,
    secure: true,
    path: '/',
    maxAge,
  }
}

export function withSessionCookie<T extends NextResponse>(response: T, token: string): T {
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(SESSION_TTL_SECONDS))
  return response
}

export function withClearedSessionCookie<T extends NextResponse>(response: T): T {
  response.cookies.set(SESSION_COOKIE, '', sessionCookieOptions(0))
  return response
}

export function toSessionUser(user: UserDoc): SessionUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    image: user.image ?? null,
    status: user.status,
  }
}

async function resolveUser(userId: string): Promise<SessionUser | null> {
  if (!ObjectId.isValid(userId)) return null
  const db = await getDb()
  const user = await db.collection<UserDoc>(COLLECTIONS.users).findOne({ _id: new ObjectId(userId) })
  if (!user || user.status !== 'active') return null
  return toSessionUser(user)
}

function extractToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization')
  if (authHeader?.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim()
  }
  const cookieHeader = request.headers.get('cookie')
  if (!cookieHeader) return null
  for (const chunk of cookieHeader.split(';')) {
    const [name, ...rest] = chunk.trim().split('=')
    if (name === SESSION_COOKIE) return decodeURIComponent(rest.join('='))
  }
  return null
}

/** Reads and re-validates the signed session from an API request (cookie or bearer token). */
export async function getSessionUserFromRequest(request: Request): Promise<SessionUser | null> {
  const token = extractToken(request)
  if (!token) return null
  const payload = await verifySessionToken(token)
  if (!payload) return null
  return resolveUser(payload.userId)
}

/**
 * Role-based API guard. Returns the fresh session user, or a 401/403 JSON response.
 * Roles and account status are always re-read from the database, never trusted from the token alone.
 */
export async function requireSession(request: Request, roles?: Role[]): Promise<SessionUser | NextResponse> {
  const user = await getSessionUserFromRequest(request)
  if (!user) {
    return NextResponse.json({ error: 'Authentication required. Please sign in to continue.' }, { status: 401 })
  }
  if (roles && roles.length > 0 && !roles.includes(user.role)) {
    return NextResponse.json(
      { error: 'You do not have permission to perform this action.' },
      { status: 403 }
    )
  }
  return user
}
