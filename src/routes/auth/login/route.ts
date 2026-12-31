import { NextResponse } from '@/lib/server/next-server'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { signSessionToken, verifyPassword, withSessionCookie } from '@/lib/server/auth'
import { fail, readJson } from '@/lib/server/http'
import { serializeUser } from '@/lib/server/serializers'
import { loginSchema } from '@/lib/server/validation'
import type { UserDoc } from '@/lib/server/documents'
import type { DoctorDoc } from '@/lib/server/documents'

export async function POST(request: Request) {
  const body = await readJson<unknown>(request)
  if (!body) return fail('Invalid request body')

  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? 'Enter your email and password', 422)
  }

  const db = await getDb()
  const user = await db.collection<UserDoc>(COLLECTIONS.users).findOne({ email: parsed.data.email })
  if (!user || !user.passwordHash) {
    return fail('Invalid email or password.', 401)
  }

  const passwordOk = await verifyPassword(parsed.data.password, user.passwordHash)
  if (!passwordOk) {
    return fail('Invalid email or password.', 401)
  }

  if (user.status !== 'active') {
    return fail('Your account has been suspended. Please contact support.', 403)
  }

  let doctorStatus: string | null = null
  if (user.role === 'operator') {
    const doctor = await db.collection<DoctorDoc>(COLLECTIONS.doctors).findOne({ userId: user._id })
    doctorStatus = doctor?.verificationStatus ?? null
  }

  const token = await signSessionToken(user)
  const response = NextResponse.json({
    user: serializeUser(user),
    doctorStatus,
    message: 'Signed in successfully.',
  })
  return withSessionCookie(response, token)
}
