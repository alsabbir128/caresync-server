import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { fail, ok, readJson } from '@/lib/server/http'
import { serializeUser } from '@/lib/server/serializers'
import { profileSchema } from '@/lib/server/validation'
import type { DoctorDoc, UserDoc } from '@/lib/server/documents'

export async function PATCH(request: Request) {
  const session = await requireSession(request)
  if (session instanceof NextResponse) return session

  const body = await readJson<unknown>(request)
  if (!body) return fail('Invalid request body')

  const parsed = profileSchema.safeParse(body)
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? 'Please check your details', 422, {
      field: parsed.error.issues[0]?.path?.join('.'),
    })
  }

  const db = await getDb()
  const users = db.collection<UserDoc>(COLLECTIONS.users)
  const update: Record<string, unknown> = {
    name: parsed.data.name,
    updatedAt: new Date(),
  }
  if (parsed.data.phone !== undefined) update.phone = parsed.data.phone || null
  if (parsed.data.bio !== undefined) update.bio = parsed.data.bio || null
  if (parsed.data.image !== undefined) update.image = parsed.data.image?.trim() || null

  const updated = await users.findOneAndUpdate(
    { _id: new ObjectId(session.id) },
    { $set: update },
    { returnDocument: 'after' }
  )
  if (!updated) return fail('Account not found', 404)

  if (session.role === 'operator') {
    // Keep the public specialist profile in sync with the account name/avatar.
    const doctorUpdate: Record<string, unknown> = { name: updated.name, updatedAt: new Date() }
    if (updated.image !== undefined) doctorUpdate.image = updated.image
    await db.collection<DoctorDoc>(COLLECTIONS.doctors).updateOne({ userId: updated._id }, { $set: doctorUpdate })
  }

  return ok({ user: serializeUser(updated), message: 'Profile updated successfully.' })
}
