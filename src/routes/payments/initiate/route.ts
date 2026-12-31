import { randomBytes } from 'node:crypto'
import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { fail, ok, readJson } from '@/lib/server/http'
import { initiatePayment, sslcommerzConfigured } from '@/lib/server/payments'
import type { AppointmentDoc, PaymentDoc } from '@/lib/server/documents'

export async function POST(request: Request) {
  const session = await requireSession(request, ['user'])
  if (session instanceof NextResponse) return session

  const body = await readJson<{ appointmentId?: string }>(request)
  const appointmentId = body?.appointmentId
  if (!appointmentId || !ObjectId.isValid(appointmentId)) {
    return fail('A valid appointment is required to start payment.')
  }

  const db = await getDb()
  const appointments = db.collection<AppointmentDoc>(COLLECTIONS.appointments)
  const payments = db.collection<PaymentDoc>(COLLECTIONS.payments)

  const appointment = await appointments.findOne({ _id: new ObjectId(appointmentId) })
  if (!appointment) return fail('Appointment not found.', 404)
  if (appointment.patientId.toString() !== session.id) {
    return fail('You can only pay for your own appointments.', 403)
  }
  if (appointment.status === 'cancelled') {
    return fail('This appointment was cancelled and can no longer be paid.', 409)
  }
  if (appointment.paymentStatus === 'paid') {
    return fail('This appointment is already paid.', 409)
  }
  if (appointment.status === 'completed') {
    return fail('Completed appointments cannot be paid online.', 409)
  }
  if (appointment.date < new Date().toISOString().slice(0, 10)) {
    return fail('The appointment date has passed. Please book a new slot.', 409)
  }

  const transactionId = `CS${Date.now()}${randomBytes(3).toString('hex').toUpperCase()}`
  const gateway = sslcommerzConfigured() ? 'sslcommerz' : 'sandbox'
  const sandboxToken = gateway === 'sandbox' ? randomBytes(24).toString('hex') : null

  const now = new Date()
  const payment: PaymentDoc = {
    _id: new ObjectId(),
    appointmentId: appointment._id,
    bookingRef: appointment.bookingRef,
    userId: appointment.patientId,
    patientName: appointment.patientName,
    doctorName: appointment.doctorName,
    // Amount is always taken from the stored appointment, never from the client.
    amount: appointment.fee,
    currency: 'BDT',
    status: 'pending',
    gateway,
    transactionId,
    gatewaySessionToken: sandboxToken,
    gatewayValidationId: null,
    cardType: null,
    createdAt: now,
    paidAt: null,
  }

  // Supersede any earlier unfinished attempt so a stale checkout link can never settle this appointment.
  await payments.updateMany(
    { appointmentId: appointment._id, status: 'pending' },
    { $set: { status: 'cancelled' } }
  )

  await payments.insertOne(payment)
  await appointments.updateOne(
    { _id: appointment._id, status: { $ne: 'cancelled' }, paymentStatus: { $ne: 'paid' } },
    { $set: { paymentStatus: 'pending', transactionId, updatedAt: now } }
  )

  try {
    const origin = new URL(request.url).origin
    const result = await initiatePayment({
      payment: { ...payment, _id: payment._id } as never,
      appointment,
      origin,
    })
    return ok({ redirectUrl: result.redirectUrl, gateway: result.gateway, transactionId })
  } catch (error) {
    console.log('[v0] Payment initiation failed:', (error as Error).message)
    await payments.updateOne({ _id: payment._id }, { $set: { status: 'failed' } })
    await appointments.updateOne(
      { _id: appointment._id, paymentStatus: 'pending' },
      { $set: { paymentStatus: 'unpaid', updatedAt: new Date() } }
    )
    return fail(
      'We could not reach the payment gateway. Please try again in a moment or choose a different slot.',
      502
    )
  }
}
