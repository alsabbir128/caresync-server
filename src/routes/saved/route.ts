import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { fail, ok, readJson } from '@/lib/server/http'
import { getSavedSpecialists } from '@/lib/server/queries'
import type { DoctorDoc } from '@/lib/server/documents'

export async function GET(request: Request) {
  const session = await requireSession(request)
  if (session instanceof NextResponse) return session
  const doctors = await getSavedSpecialists(new ObjectId(session.id))
  return ok({ specialists: doctors })
}

export async function POST(request: Request) {
  const session = await requireSession(request)
  if (session instanceof NextResponse) return session

  const body = await readJson<{ doctorId?: string }>(request)
  const doctorId = body?.doctorId
  if (!doctorId || !ObjectId.isValid(doctorId)) return fail('A valid specialist id is required.', 422)

  const db = await getDb()
  const doctor = await db
    .collection<DoctorDoc>(COLLECTIONS.doctors)
    .findOne({ _id: new ObjectId(doctorId), verificationStatus: 'approved', status: 'active' })
  if (!doctor) return fail('Specialist not found.', 404)

  try {
    await db.collection(COLLECTIONS.savedSpecialists).updateOne(
      { userId: new ObjectId(session.id), doctorId: doctor._id },
      { $setOnInsert: { userId: new ObjectId(session.id), doctorId: doctor._id, createdAt: new Date() } },
      { upsert: true }
    )
  } catch {
    // Saving twice is idempotent.
  }

  return ok({ saved: true, message: `${doctor.name} saved to your list.` })
}

export async function DELETE(request: Request) {
  const session = await requireSession(request)
  if (session instanceof NextResponse) return session

  const { searchParams } = new URL(request.url)
  const doctorId = searchParams.get('doctorId')
  if (!doctorId || !ObjectId.isValid(doctorId)) return fail('A valid specialist id is required.', 422)

  const db = await getDb()
  await db.collection(COLLECTIONS.savedSpecialists).deleteOne({
    userId: new ObjectId(session.id),
    doctorId: new ObjectId(doctorId),
  })

  return ok({ saved: false, message: 'Removed from your saved specialists.' })
}
