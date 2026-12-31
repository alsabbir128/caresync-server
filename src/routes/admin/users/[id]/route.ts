import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { fail, ok, readJson } from '@/lib/server/http'
import { serializeUser } from '@/lib/server/serializers'
import { adminUserActionSchema } from '@/lib/server/validation'
import type { DoctorDoc, UserDoc } from '@/lib/server/documents'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession(request, ['admin'])
  if (session instanceof NextResponse) return session

  const { id } = await params
  if (!ObjectId.isValid(id)) return fail('Account not found.', 404)
  if (id === session.id) return fail('You cannot change your own role or status.', 400)

  const body = await readJson<unknown>(request)
  if (!body) return fail('Invalid request body')
  const parsed = adminUserActionSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid action', 422)

  const db = await getDb()
  const users = db.collection<UserDoc>(COLLECTIONS.users)
  const doctors = db.collection<DoctorDoc>(COLLECTIONS.doctors)
  const target = await users.findOne({ _id: new ObjectId(id) })
  if (!target) return fail('Account not found.', 404)

  const { action, role } = parsed.data
  const now = new Date()
  const update: Record<string, unknown> = { updatedAt: now }
  let message = ''

  if (action === 'set-role') {
    if (!role) return fail('Choose a role to assign.', 422)
    if (role === 'operator') {
      return fail('Specialist accounts are created through doctor onboarding, not by role change.', 422)
    }
    if (target.role === 'operator') {
      return fail('Specialist accounts keep the operator role so their clinical records stay linked.', 409)
    }
    update.role = role
    message = `${target.name} is now ${role === 'admin' ? 'an administrator' : 'a patient'}.`
  } else if (action === 'suspend') {
    update.status = 'suspended'
    message = `${target.name} has been suspended.`
  } else {
    update.status = 'active'
    message = `${target.name} has been reactivated.`
  }

  const updated = await users.findOneAndUpdate(
    { _id: target._id },
    { $set: update },
    { returnDocument: 'after', projection: { passwordHash: 0 } }
  )
  if (!updated) return fail('Account not found.', 404)

  if (target.role === 'operator' && (action === 'suspend' || action === 'reactivate')) {
    await doctors.updateOne(
      { userId: target._id },
      { $set: { status: action === 'suspend' ? 'suspended' : 'active', updatedAt: now } }
    )
  }

  return ok({ user: serializeUser(updated), message })
}
