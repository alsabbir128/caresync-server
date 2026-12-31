import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { getSessionUserFromRequest } from '@/lib/server/auth'
import { ok } from '@/lib/server/http'
import { serializeUser } from '@/lib/server/serializers'
import type { DoctorDoc, UserDoc } from '@/lib/server/documents'
import { ObjectId } from 'mongodb'

export async function GET(request: Request) {
  const session = await getSessionUserFromRequest(request)
  if (!session || !ObjectId.isValid(session.id)) {
    return ok({ user: null })
  }

  const db = await getDb()
  const user = await db.collection<UserDoc>(COLLECTIONS.users).findOne({ _id: new ObjectId(session.id) })
  if (!user) return ok({ user: null })

  const doctor =
    user.role === 'operator'
      ? await db.collection<DoctorDoc>(COLLECTIONS.doctors).findOne({ userId: user._id })
      : null

  return ok({
    user: serializeUser(user),
    doctor: doctor
      ? {
          id: doctor._id.toString(),
          department: doctor.department,
          verificationStatus: doctor.verificationStatus,
          verified: doctor.verified,
        }
      : null,
  })
}
