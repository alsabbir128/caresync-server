import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { fail, ok } from '@/lib/server/http'
import { getOperatorAnalytics } from '@/lib/server/queries'
import type { DoctorDoc } from '@/lib/server/documents'

/** Operator-only analytics endpoint (Challenge 1: MongoDB aggregation pipeline). */
export async function GET(request: Request) {
  const session = await requireSession(request, ['operator'])
  if (session instanceof NextResponse) return session

  const db = await getDb()
  const doctor = await db
    .collection<DoctorDoc>(COLLECTIONS.doctors)
    .findOne({ userId: new ObjectId(session.id) })
  if (!doctor) return fail('Specialist profile not found.', 404)

  const analytics = await getOperatorAnalytics(doctor._id)
  return ok({
    analytics,
    doctor: {
      id: doctor._id.toString(),
      name: doctor.name,
      image: doctor.image ?? null,
      department: doctor.department,
      verificationStatus: doctor.verificationStatus,
      verified: doctor.verified,
      rejectionReason: doctor.rejectionReason ?? null,
      status: doctor.status,
    },
  })
}
