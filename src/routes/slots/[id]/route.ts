import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { fail, ok, readJson } from '@/lib/server/http'
import { toSlot } from '@/lib/server/serializers'
import { slotUpdateSchema } from '@/lib/server/validation'
import type { DoctorDoc, SlotDoc } from '@/lib/server/documents'

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}
function currentHHMM() {
  return new Date().toISOString().slice(11, 16)
}

async function loadOwnedSlot(request: Request, id: string) {
  const session = await requireSession(request, ['operator'])
  if (session instanceof NextResponse) return { response: session }

  if (!ObjectId.isValid(id)) return { response: fail('Slot not found.', 404) }

  const db = await getDb()
  const doctor = await db
    .collection<DoctorDoc>(COLLECTIONS.doctors)
    .findOne({ userId: new ObjectId(session.id) })
  if (!doctor) return { response: fail('Specialist profile not found.', 404) }

  const slot = await db.collection<SlotDoc>(COLLECTIONS.slots).findOne({ _id: new ObjectId(id) })
  if (!slot) return { response: fail('Slot not found.', 404) }
  // Ownership is derived from the session, not from the request body.
  if (!slot.doctorId.equals(doctor._id)) {
    return { response: fail('You can only manage your own slots.', 403) }
  }

  return { doctor, slot, db }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const loaded = await loadOwnedSlot(request, id)
  if ('response' in loaded) return loaded.response
  const { slot, db } = loaded

  if (slot.status === 'booked') {
    return fail('This slot has a booked appointment. Cancel or complete the appointment before editing it.', 409)
  }

  const body = await readJson<unknown>(request)
  if (!body) return fail('Invalid request body')

  const parsed = slotUpdateSchema.safeParse(body)
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? 'Please check the slot details', 422, {
      field: parsed.error.issues[0]?.path?.join('.'),
    })
  }

  const { date, startTime, endTime, fee, mode } = parsed.data
  if (date < todayISO() || (date === todayISO() && startTime <= currentHHMM())) {
    return fail('Choose a future date and time for the slot.', 422, { field: 'startTime' })
  }

  const slots = db.collection<SlotDoc>(COLLECTIONS.slots)
  const overlap = await slots.findOne({
    _id: { $ne: slot._id },
    doctorId: slot.doctorId,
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

  const updated = await slots.findOneAndUpdate(
    { _id: slot._id, status: { $ne: 'booked' } },
    { $set: { date, startTime, endTime, fee, mode, updatedAt: new Date() } },
    { returnDocument: 'after' }
  )
  if (!updated) return fail('This slot was just booked and can no longer be edited.', 409)

  return ok({ slot: toSlot(updated), message: 'Slot updated.' })
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const loaded = await loadOwnedSlot(request, id)
  if ('response' in loaded) return loaded.response
  const { slot, db } = loaded

  if (slot.status === 'booked') {
    return fail('This slot has a booked appointment and cannot be removed.', 409)
  }

  await db.collection<SlotDoc>(COLLECTIONS.slots).deleteOne({ _id: slot._id, status: { $ne: 'booked' } })
  return ok({ message: 'Slot removed.' })
}
