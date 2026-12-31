import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { fail, ok, readJson } from '@/lib/server/http'
import { toAppointment } from '@/lib/server/serializers'
import { appointmentUpdateSchema } from '@/lib/server/validation'
import type { AppointmentDoc, DoctorDoc, SlotDoc } from '@/lib/server/documents'

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

async function releaseSlot(appointment: AppointmentDoc) {
  if (appointment.date < todayISO()) return
  const db = await getDb()
  const active = await db.collection<AppointmentDoc>(COLLECTIONS.appointments).countDocuments({
    slotId: appointment.slotId,
    status: { $in: ['pending', 'confirmed', 'in-progress'] },
    _id: { $ne: appointment._id },
  })
  if (active === 0) {
    await db
      .collection<SlotDoc>(COLLECTIONS.slots)
      .updateOne({ _id: appointment.slotId, status: 'booked' }, { $set: { status: 'open', updatedAt: new Date() } })
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession(request)
  if (session instanceof NextResponse) return session

  const { id } = await params
  if (!ObjectId.isValid(id)) return fail('Appointment not found.', 404)

  const db = await getDb()
  const appointment = await db.collection<AppointmentDoc>(COLLECTIONS.appointments).findOne({ _id: new ObjectId(id) })
  if (!appointment) return fail('Appointment not found.', 404)

  const isOwner = appointment.patientId.toString() === session.id
  let isDoctor = false
  if (session.role === 'operator') {
    const doctor = await db
      .collection<DoctorDoc>(COLLECTIONS.doctors)
      .findOne({ userId: new ObjectId(session.id) })
    isDoctor = Boolean(doctor && appointment.doctorId.equals(doctor._id))
  }

  if (!isOwner && !isDoctor && session.role !== 'admin') {
    return fail('You do not have access to this appointment.', 403)
  }

  return ok({ appointment: toAppointment(appointment) })
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession(request)
  if (session instanceof NextResponse) return session

  const { id } = await params
  if (!ObjectId.isValid(id)) return fail('Appointment not found.', 404)

  const body = await readJson<unknown>(request)
  if (!body) return fail('Invalid request body')
  const parsed = appointmentUpdateSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid action', 422)
  const { action } = parsed.data

  const db = await getDb()
  const appointments = db.collection<AppointmentDoc>(COLLECTIONS.appointments)
  const appointment = await appointments.findOne({ _id: new ObjectId(id) })
  if (!appointment) return fail('Appointment not found.', 404)

  const now = new Date()
  const update: Record<string, unknown> = { updatedAt: now }
  let nextStatus: AppointmentDoc['status'] | null = null

  // ---- Patient permissions ----
  if (session.role === 'user') {
    if (appointment.patientId.toString() !== session.id) {
      return fail('You can only manage your own appointments.', 403)
    }
    if (action !== 'cancel') return fail('Patients can only cancel their own appointments.', 403)
    if (!['pending', 'confirmed'].includes(appointment.status)) {
      return fail('Only pending or confirmed appointments can be cancelled.', 409)
    }
    nextStatus = 'cancelled'
  }

  // ---- Operator permissions (derived from the signed session, not the request) ----
  if (session.role === 'operator') {
    const doctor = await db
      .collection<DoctorDoc>(COLLECTIONS.doctors)
      .findOne({ userId: new ObjectId(session.id) })
    if (!doctor || !appointment.doctorId.equals(doctor._id)) {
      return fail('You can only manage appointments booked in your own chamber.', 403)
    }

    if (action === 'confirm') {
      if (appointment.status !== 'pending') return fail('Only pending appointments can be confirmed.', 409)
      nextStatus = 'confirmed'
    } else if (action === 'start') {
      if (!['pending', 'confirmed'].includes(appointment.status)) {
        return fail('Only pending or confirmed appointments can be started.', 409)
      }
      nextStatus = 'in-progress'
    } else if (action === 'complete') {
      if (appointment.status !== 'in-progress') {
        return fail('Start the consultation before marking it complete.', 409)
      }
      nextStatus = 'completed'
    } else if (action === 'attend') {
      if (!['in-progress', 'completed'].includes(appointment.status)) {
        return fail('Attendance can be marked once the consultation has started.', 409)
      }
      update.attended = true
      update.attendedAt = now
    } else if (action === 'no-show') {
      if (!['pending', 'confirmed'].includes(appointment.status)) {
        return fail('A no-show can only be recorded for pending or confirmed appointments.', 409)
      }
      update.attended = false
      update.attendedAt = now
      nextStatus = 'cancelled'
    } else if (action === 'prescription') {
      if (!['in-progress', 'completed'].includes(appointment.status)) {
        return fail('A prescription can be issued once the consultation has started.', 409)
      }
      const prescription = parsed.data.prescription?.trim()
      if (!prescription || prescription.length < 5) return fail('Write a prescription before saving.', 422)
      update.prescription = prescription
      update.notesTitle = 'Digital prescription'
    } else if (action === 'notes') {
      const notesUrl = parsed.data.notesUrl?.trim() ?? ''
      if (!/^(https?:\/\/|\/)/i.test(notesUrl)) {
        return fail('Enter a valid link starting with https:// or a path starting with /.', 422)
      }
      update.notesUrl = notesUrl
      update.notesTitle = parsed.data.notesTitle?.trim() || 'Clinical note'
    } else {
      return fail('This action is not available to specialists.', 403)
    }
  }

  // ---- Admin permissions ----
  if (session.role === 'admin') {
    if (action !== 'cancel') return fail('Administrators can only cancel appointments from this view.', 403)
    if (appointment.status === 'completed' || appointment.status === 'cancelled') {
      return fail('Completed or already cancelled appointments cannot be cancelled.', 409)
    }
    nextStatus = 'cancelled'
  }

  if (nextStatus) update.status = nextStatus

  // Guard the transition with the status we validated against, so concurrent updates cannot skip states.
  const updated = await appointments.findOneAndUpdate(
    { _id: appointment._id, status: appointment.status },
    { $set: update },
    { returnDocument: 'after' }
  )
  if (!updated) {
    return fail('This appointment was updated by someone else. Refresh and try again.', 409)
  }

  if (updated.status === 'cancelled') {
    await releaseSlot(updated)
  }

  return ok({ appointment: toAppointment(updated), message: 'Appointment updated.' })
}
