import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { ok } from '@/lib/server/http'
import { toAppointment, toPayment } from '@/lib/server/serializers'
import type { AppointmentDoc, PaymentDoc } from '@/lib/server/documents'

/** Returns the signed-in patient's payment attempts, each joined with its appointment for receipts. */
export async function GET(request: Request) {
  const session = await requireSession(request, ['user'])
  if (session instanceof NextResponse) return session

  const db = await getDb()
  const paymentDocs = await db
    .collection<PaymentDoc>(COLLECTIONS.payments)
    .find({ userId: new ObjectId(session.id) })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray()

  const appointmentIds = [...new Set(paymentDocs.map((p) => p.appointmentId.toString()))]
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id))

  const appointmentDocs = appointmentIds.length
    ? await db
        .collection<AppointmentDoc>(COLLECTIONS.appointments)
        .find({ _id: { $in: appointmentIds } })
        .toArray()
    : []
  const appointmentMap = new Map(appointmentDocs.map((a) => [a._id.toString(), toAppointment(a)]))

  return ok({
    payments: paymentDocs.map((doc) => {
      const payment = toPayment(doc)
      return { ...payment, appointment: appointmentMap.get(payment.appointmentId) ?? null }
    }),
  })
}
