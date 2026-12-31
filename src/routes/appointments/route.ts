import { randomBytes } from 'node:crypto'
import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { created, fail, isDuplicateKeyError, ok, readJson } from '@/lib/server/http'
import { toAppointment } from '@/lib/server/serializers'
import { appointmentSchema } from '@/lib/server/validation'
import type { AppointmentDoc, DoctorDoc, SlotDoc, UserDoc } from '@/lib/server/documents'

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}
function currentHHMM() {
  return new Date().toISOString().slice(11, 16)
}
function makeBookingRef() {
  return `CS-${Date.now().toString(36).toUpperCase().slice(-5)}${randomBytes(2).toString('hex').toUpperCase()}`
}

export async function GET(request: Request) {
  const session = await requireSession(request)
  if (session instanceof NextResponse) return session

  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status')
  const db = await getDb()
  const appointments = db.collection<AppointmentDoc>(COLLECTIONS.appointments)

  const filter: Record<string, unknown> = {}
  if (status && ['pending', 'confirmed', 'in-progress', 'completed', 'cancelled'].includes(status)) {
    filter.status = status
  }

  if (session.role === 'user') {
    filter.patientId = new ObjectId(session.id)
  } else if (session.role === 'operator') {
    const doctor = await db
      .collection<DoctorDoc>(COLLECTIONS.doctors)
      .findOne({ userId: new ObjectId(session.id) })
    if (!doctor) return fail('Specialist profile not found.', 404)
    filter.doctorId = doctor._id
  }

  const docs = await appointments.find(filter).sort({ date: -1, startTime: -1 }).limit(300).toArray()
  return ok({ appointments: docs.map(toAppointment) })
}

export async function POST(request: Request) {
  const session = await requireSession(request, ['user'])
  if (session instanceof NextResponse) return session

  const body = await readJson<unknown>(request)
  if (!body) return fail('Invalid request body')

  const parsed = appointmentSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Choose a valid slot.', 422)

  if (!ObjectId.isValid(parsed.data.slotId)) return fail('Slot not found.', 404)
  const slotId = new ObjectId(parsed.data.slotId)

  const db = await getDb()
  const slots = db.collection<SlotDoc>(COLLECTIONS.slots)
  const appointments = db.collection<AppointmentDoc>(COLLECTIONS.appointments)

  const slot = await slots.findOne({ _id: slotId })
  if (!slot) return fail('This slot no longer exists. Please pick another time.', 404)
  if (slot.status !== 'open') {
    return fail('This slot has already been booked. Please choose another available time.', 409)
  }
  if (slot.date < todayISO() || (slot.date === todayISO() && slot.startTime <= currentHHMM())) {
    return fail('This slot is in the past. Please choose an upcoming time.', 422)
  }

  const doctor = await db.collection<DoctorDoc>(COLLECTIONS.doctors).findOne({ _id: slot.doctorId })
  if (!doctor || doctor.verificationStatus !== 'approved' || doctor.status !== 'active') {
    return fail('This specialist is not currently accepting appointments.', 409)
  }

  const patientId = new ObjectId(session.id)

  // A patient cannot hold two active appointments at the same time with any specialist.
  const clash = await appointments.findOne({
    patientId,
    status: { $in: ['pending', 'confirmed', 'in-progress'] },
    date: slot.date,
    startTime: { $lt: slot.endTime },
    endTime: { $gt: slot.startTime },
  })
  if (clash) {
    return fail(
      `You already have an appointment on ${slot.date} at ${slot.startTime} with ${clash.doctorName}. Cancel it before booking this slot.`,
      409
    )
  }

  // Atomic claim prevents two patients from booking the same slot concurrently.
  const claimed = await slots.findOneAndUpdate(
    { _id: slotId, status: 'open' },
    { $set: { status: 'booked', updatedAt: new Date() } },
    { returnDocument: 'after' }
  )
  if (!claimed) {
    return fail('This slot was just booked by another patient. Please choose another available time.', 409)
  }

  const user = await db.collection<UserDoc>(COLLECTIONS.users).findOne({ _id: patientId })
  const now = new Date()

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const appointment: AppointmentDoc = {
      _id: new ObjectId(),
      bookingRef: makeBookingRef(),
      doctorId: doctor._id,
      doctorName: doctor.name,
      doctorImage: doctor.image ?? null,
      doctorDepartment: doctor.department,
      doctorSpecialization: doctor.specialization,
      clinic: slot.clinic || doctor.clinic,
      patientId,
      patientName: user?.name ?? session.name,
      patientEmail: user?.email ?? session.email,
      patientPhone: user?.phone ?? null,
      slotId,
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      fee: slot.fee,
      mode: slot.mode,
      status: 'pending',
      paymentStatus: 'unpaid',
      symptoms: parsed.data.symptoms?.trim() || null,
      prescription: null,
      notesUrl: null,
      notesTitle: null,
      attended: null,
      attendedAt: null,
      transactionId: null,
      createdAt: now,
      updatedAt: now,
    }

    try {
      await appointments.insertOne(appointment)
      return created({
        appointment: toAppointment(appointment),
        message: 'Slot reserved. Complete the consultation fee to confirm your appointment.',
      })
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        const keyPattern = (error as { keyPattern?: Record<string, unknown> }).keyPattern ?? {}
        if ('bookingRef' in keyPattern) continue
        // Another active appointment already holds this slot, so the slot stays booked.
        return fail('This slot was just booked by another patient. Please choose another available time.', 409)
      }
      const active = await appointments.countDocuments({
        slotId,
        status: { $in: ['pending', 'confirmed', 'in-progress'] },
      })
      if (active === 0) {
        await slots.updateOne({ _id: slotId, status: 'booked' }, { $set: { status: 'open', updatedAt: new Date() } })
      }
      throw error
    }
  }

  return fail('We could not reserve this slot. Please try again.', 500)
}
