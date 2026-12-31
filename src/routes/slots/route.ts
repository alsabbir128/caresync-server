import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { created, fail, isDuplicateKeyError, ok, readJson } from '@/lib/server/http'
import { toSlot } from '@/lib/server/serializers'
import { slotSchema } from '@/lib/server/validation'
import { getDoctorSlots } from '@/lib/server/queries'
import type { DoctorDoc, SlotDoc } from '@/lib/server/documents'

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

function currentHHMM() {
  return new Date().toISOString().slice(11, 16)
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)

  if (searchParams.get('mine') === '1') {
    const session = await requireSession(request, ['operator'])
    if (session instanceof NextResponse) return session
    const db = await getDb()
    const doctor = await db
      .collection<DoctorDoc>(COLLECTIONS.doctors)
      .findOne({ userId: new ObjectId(session.id) })
    if (!doctor) return fail('Specialist profile not found.', 404)

    const slots = await db
      .collection<SlotDoc>(COLLECTIONS.slots)
      .find({ doctorId: doctor._id, date: { $gte: todayISO() } })
      .sort({ date: 1, startTime: 1 })
      .limit(200)
      .toArray()
    return ok({ slots: slots.map(toSlot) })
  }

  const doctorId = searchParams.get('doctorId')
  if (!doctorId) return fail('doctorId is required.')
  const slots = await getDoctorSlots(doctorId, false)
  return ok({ slots })
}

export async function POST(request: Request) {
  const session = await requireSession(request, ['operator'])
  if (session instanceof NextResponse) return session

  const body = await readJson<unknown>(request)
  if (!body) return fail('Invalid request body')

  const parsed = slotSchema.safeParse(body)
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? 'Please check the slot details', 422, {
      field: parsed.error.issues[0]?.path?.join('.'),
    })
  }

  const db = await getDb()
  const doctor = await db
    .collection<DoctorDoc>(COLLECTIONS.doctors)
    .findOne({ userId: new ObjectId(session.id) })
  if (!doctor) return fail('Specialist profile not found.', 404)
  if (doctor.verificationStatus !== 'approved' || doctor.status !== 'active') {
    return fail('Your profile must be approved before you can publish consultation slots.', 403)
  }

  const { date, startTime, endTime, fee, mode } = parsed.data
  if (date < todayISO() || (date === todayISO() && startTime <= currentHHMM())) {
    return fail('Choose a future date and time for the slot.', 422, { field: 'startTime' })
  }

  const slots = db.collection<SlotDoc>(COLLECTIONS.slots)

  // Prevent overlapping slots for the same specialist (e.g. 10:00-10:30 and 10:15-10:45).
  const overlap = await slots.findOne({
    doctorId: doctor._id,
    date,
    status: { $ne: 'closed' },
    startTime: { $lt: endTime },
    endTime: { $gt: startTime },
  })
  if (overlap) {
    return fail(
      `This slot overlaps with your existing ${overlap.startTime}–${overlap.endTime} slot on ${date}.`,
      409,
      { field: 'startTime' }
    )
  }

  const now = new Date()
  const slot: SlotDoc = {
    _id: new ObjectId(),
    doctorId: doctor._id,
    doctorName: doctor.name,
    clinic: doctor.clinic,
    date,
    startTime,
    endTime,
    fee,
    mode,
    status: 'open',
    createdAt: now,
    updatedAt: now,
  }

  try {
    await slots.insertOne(slot)
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return fail('You already have a slot starting at this time.', 409, { field: 'startTime' })
    }
    throw error
  }

  return created({ slot: toSlot(slot), message: 'Slot published and open for booking.' })
}
