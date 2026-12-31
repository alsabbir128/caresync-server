import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { ok } from '@/lib/server/http'

/** GET /api/doctors/:id/viewer — whether the signed-in patient saved this doctor or can review them. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession(request, ['user'])
  if (session instanceof NextResponse) return session

  const { id } = await params
  if (!ObjectId.isValid(id)) return ok({ saved: false, canReview: false })

  const db = await getDb()
  const patientId = new ObjectId(session.id)
  const doctorId = new ObjectId(id)

  const [savedDoc, completed] = await Promise.all([
    db.collection(COLLECTIONS.savedSpecialists).findOne({ userId: patientId, doctorId }),
    db.collection(COLLECTIONS.appointments).findOne({ doctorId, patientId, status: 'completed' }),
  ])

  return ok({ saved: Boolean(savedDoc), canReview: Boolean(completed) })
}
