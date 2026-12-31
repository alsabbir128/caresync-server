import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { fail, ok } from '@/lib/server/http'
import { toAppointment } from '@/lib/server/serializers'
import type { AppointmentDoc, DoctorDoc } from '@/lib/server/documents'

/**
 * GET /api/prescriptions/:id
 * Returns an appointment's digital prescription plus the issuing doctor's letterhead details.
 * Visible to the patient, the treating specialist and administrators only.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession(request)
  if (session instanceof NextResponse) return session

  const { id } = await params
  if (!ObjectId.isValid(id)) return fail('Prescription not found.', 404)

  const db = await getDb()
  const appointmentDoc = await db
    .collection<AppointmentDoc>(COLLECTIONS.appointments)
    .findOne({ _id: new ObjectId(id) })
  if (!appointmentDoc) return fail('Prescription not found.', 404)

  let authorized = appointmentDoc.patientId.toString() === session.id || session.role === 'admin'
  if (!authorized && session.role === 'operator') {
    const doctorDoc = await db
      .collection<DoctorDoc>(COLLECTIONS.doctors)
      .findOne({ userId: new ObjectId(session.id) })
    authorized = Boolean(doctorDoc && doctorDoc._id.equals(appointmentDoc.doctorId))
  }
  if (!authorized) return fail('You do not have access to this prescription.', 403)

  const doctor = await db.collection<DoctorDoc>(COLLECTIONS.doctors).findOne({ _id: appointmentDoc.doctorId })

  return ok({
    appointment: toAppointment(appointmentDoc),
    doctor: doctor
      ? {
          name: doctor.name,
          specialization: doctor.specialization,
          qualifications: doctor.qualifications,
          clinic: doctor.clinic,
          licenseNumber: doctor.licenseNumber,
        }
      : null,
  })
}
