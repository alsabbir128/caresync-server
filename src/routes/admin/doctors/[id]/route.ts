import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { fail, ok, readJson } from '@/lib/server/http'
import { toDoctorDetail } from '@/lib/server/serializers'
import { adminDoctorActionSchema } from '@/lib/server/validation'
import type { DoctorDoc, UserDoc } from '@/lib/server/documents'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession(request, ['admin'])
  if (session instanceof NextResponse) return session

  const { id } = await params
  if (!ObjectId.isValid(id)) return fail('Specialist not found.', 404)

  const body = await readJson<unknown>(request)
  if (!body) return fail('Invalid request body')
  const parsed = adminDoctorActionSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid action', 422)

  const db = await getDb()
  const doctors = db.collection<DoctorDoc>(COLLECTIONS.doctors)
  const users = db.collection<UserDoc>(COLLECTIONS.users)
  const doctor = await doctors.findOne({ _id: new ObjectId(id) })
  if (!doctor) return fail('Specialist not found.', 404)

  const { action, reason } = parsed.data
  const now = new Date()
  const update: Partial<DoctorDoc> & { updatedAt: Date } = { updatedAt: now }
  let message = ''
  let userUpdate: Record<string, unknown> | null = null

  switch (action) {
    case 'approve':
      if (doctor.verificationStatus === 'approved') return fail('This specialist is already approved.', 409)
      update.verificationStatus = 'approved'
      update.verified = true
      update.rejectionReason = null
      message = `${doctor.name} approved and now visible to patients.`
      break
    case 'reject':
      update.verificationStatus = 'rejected'
      update.verified = false
      update.rejectionReason = reason?.trim() || 'Submitted credentials could not be verified.'
      message = `${doctor.name}'s application was rejected.`
      break
    case 'verify':
      if (doctor.verificationStatus !== 'approved') {
        return fail('Approve the application before marking the specialist verified.', 409)
      }
      update.verified = true
      message = `${doctor.name} is now verified.`
      break
    case 'unverify':
      update.verified = false
      message = `Verification badge removed from ${doctor.name}.`
      break
    case 'suspend':
      update.status = 'suspended'
      userUpdate = { $set: { status: 'suspended', updatedAt: now } }
      message = `${doctor.name} has been suspended and can no longer sign in.`
      break
    case 'reactivate':
      update.status = 'active'
      userUpdate = { $set: { status: 'active', updatedAt: now } }
      message = `${doctor.name} has been reactivated.`
      break
  }

  const updated = await doctors.findOneAndUpdate(
    { _id: doctor._id },
    { $set: update },
    { returnDocument: 'after' }
  )
  if (userUpdate) {
    await users.updateOne({ _id: doctor.userId }, userUpdate)
  }

  return ok({
    doctor: toDoctorDetail(updated ?? doctor, [], []),
    message,
  })
}
