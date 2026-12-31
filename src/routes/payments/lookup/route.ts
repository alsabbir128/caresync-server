import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { ok } from '@/lib/server/http'
import { toAppointment, toPayment } from '@/lib/server/serializers'
import type { AppointmentDoc, PaymentDoc } from '@/lib/server/documents'

/**
 * GET /api/payments/lookup?ref=BOOKING_REF
 * Payment return pages resolve an appointment and its latest settled payment by booking reference.
 */
export async function GET(request: Request) {
  const ref = new URL(request.url).searchParams.get('ref')?.trim() ?? ''
  if (!ref) return ok({ appointment: null, payment: null })

  const db = await getDb()
  const appointmentDoc = await db.collection<AppointmentDoc>(COLLECTIONS.appointments).findOne({ bookingRef: ref })
  if (!appointmentDoc) return ok({ appointment: null, payment: null })

  const paidPayments = await db
    .collection<PaymentDoc>(COLLECTIONS.payments)
    .find({ bookingRef: ref, status: 'paid' })
    .sort({ paidAt: -1 })
    .limit(1)
    .toArray()

  return ok({
    appointment: toAppointment(appointmentDoc),
    payment: paidPayments[0] ? toPayment(paidPayments[0]) : null,
  })
}
