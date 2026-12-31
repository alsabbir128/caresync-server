import { timingSafeEqual } from 'node:crypto'
import { ObjectId, type WithId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import type { AppointmentDoc, PaymentDoc } from '@/lib/server/documents'

export function sslcommerzConfigured() {
  return Boolean(process.env.SSLCZ_STORE_ID && process.env.SSLCZ_STORE_PASSWD)
}

export function sslcommerzIsSandbox() {
  return process.env.SSLCZ_IS_SANDBOX !== 'false'
}

function sslcommerzBase() {
  return sslcommerzIsSandbox()
    ? 'https://sandbox.sslcommerz.com'
    : 'https://securepay.sslcommerz.com'
}

export function safeCompare(a: string, b: string) {
  const bufferA = Buffer.from(a)
  const bufferB = Buffer.from(b)
  if (bufferA.length !== bufferB.length) return false
  return timingSafeEqual(bufferA, bufferB)
}

interface InitiateParams {
  payment: WithId<PaymentDoc>
  appointment: WithId<AppointmentDoc>
  origin: string
}

interface InitiateResult {
  redirectUrl: string
  gateway: 'sslcommerz' | 'sandbox'
}

export async function initiatePayment({ payment, appointment, origin }: InitiateParams): Promise<InitiateResult> {
  const returnBase = `${origin}/api/payments/sslcommerz`

  if (!sslcommerzConfigured()) {
    const token = payment.gatewaySessionToken ?? ''
    return {
      redirectUrl: `/payment/sandbox/${payment.transactionId}?token=${encodeURIComponent(token)}`,
      gateway: 'sandbox',
    }
  }

  const storeId = process.env.SSLCZ_STORE_ID as string
  const storePasswd = process.env.SSLCZ_STORE_PASSWD as string

  const body = new URLSearchParams({
    store_id: storeId,
    store_passwd: storePasswd,
    total_amount: String(payment.amount),
    currency: payment.currency,
    tran_id: payment.transactionId,
    success_url: `${returnBase}/success`,
    fail_url: `${returnBase}/fail`,
    cancel_url: `${returnBase}/cancel`,
    ipn_url: `${returnBase}/ipn`,
    cus_name: appointment.patientName.slice(0, 50),
    cus_email: appointment.patientEmail,
    cus_add1: appointment.clinic || 'Dhaka',
    cus_city: 'Dhaka',
    cus_country: 'Bangladesh',
    cus_phone: appointment.patientPhone || '01700000000',
    shipping_method: 'NO',
    product_name: `Consultation - ${appointment.doctorName}`.slice(0, 100),
    product_category: 'Healthcare',
    product_profile: 'non-physical-goods',
    num_of_item: '1',
    value_a: appointment.bookingRef,
  })

  const response = await fetch(`${sslcommerzBase()}/gwprocess/v4/api.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    cache: 'no-store',
  })

  const data = (await response.json()) as {
    status?: string
    GatewayPageURL?: string
    failedreason?: string
  }

  if (!response.ok || data.status !== 'SUCCESS' || !data.GatewayPageURL) {
    throw new Error(data.failedreason || 'Payment gateway did not return a checkout URL')
  }

  return { redirectUrl: data.GatewayPageURL, gateway: 'sslcommerz' }
}

export async function validateSslcommerzPayment(valId: string) {
  const storeId = process.env.SSLCZ_STORE_ID as string
  const storePasswd = process.env.SSLCZ_STORE_PASSWD as string
  const url = new URL(`${sslcommerzBase()}/validator/api/validationserverAPI.php`)
  url.searchParams.set('val_id', valId)
  url.searchParams.set('store_id', storeId)
  url.searchParams.set('store_passwd', storePasswd)
  url.searchParams.set('format', 'json')

  const response = await fetch(url, { cache: 'no-store' })
  const data = (await response.json()) as {
    status?: string
    amount?: string
    currency?: string
    tran_id?: string
    card_type?: string
  }
  return {
    ok: response.ok && (data.status === 'VALID' || data.status === 'VALIDATED'),
    amount: Number(data.amount ?? 0),
    currency: data.currency ?? '',
    tranId: data.tran_id ?? '',
    cardType: data.card_type ?? null,
  }
}

export interface SettleDetails {
  gatewayValidationId?: string | null
  cardType?: string | null
}

/**
 * Atomically settles a pending payment and promotes the appointment from pending to confirmed.
 * Safe against duplicate callbacks: only the first transition from `pending` wins.
 */
export async function settlePayment(
  paymentId: ObjectId,
  paidAmount: number,
  details: SettleDetails
): Promise<{ outcome: 'paid' | 'mismatch' | 'not-pending' | 'cancelled'; payment?: WithId<PaymentDoc> }> {
  const db = await getDb()
  const payments = db.collection<PaymentDoc>(COLLECTIONS.payments)
  const appointments = db.collection<AppointmentDoc>(COLLECTIONS.appointments)

  const existing = await payments.findOne({ _id: paymentId })
  if (!existing) return { outcome: 'not-pending' }
  if (existing.status === 'paid') return { outcome: 'paid', payment: existing }
  if (existing.status !== 'pending') return { outcome: 'not-pending', payment: existing }

  // The charged amount must match the server-side payment record before anything is settled.
  if (Math.round(paidAmount) !== Math.round(existing.amount)) {
    await payments.updateOne(
      { _id: existing._id, status: 'pending' },
      { $set: { status: 'failed' } }
    )
    return { outcome: 'mismatch' }
  }

  const now = new Date()
  const settled = await payments.findOneAndUpdate(
    { _id: existing._id, status: 'pending' },
    {
      $set: {
        status: 'paid',
        paidAt: now,
        gatewayValidationId: details.gatewayValidationId ?? existing.gatewayValidationId ?? null,
        cardType: details.cardType ?? existing.cardType ?? null,
      },
    },
    { returnDocument: 'after' }
  )

  if (!settled) {
    const latest = await payments.findOne({ _id: existing._id })
    return latest?.status === 'paid' ? { outcome: 'paid', payment: latest } : { outcome: 'not-pending' }
  }

  const appointmentUpdate = await appointments.findOneAndUpdate(
    { _id: settled.appointmentId, status: { $ne: 'cancelled' } },
    [
      {
        $set: {
          paymentStatus: 'paid',
          transactionId: settled.transactionId,
          updatedAt: now,
          status: { $cond: [{ $eq: ['$status', 'pending'] }, 'confirmed', '$status'] },
        },
      },
    ],
    { returnDocument: 'after' }
  )

  if (!appointmentUpdate) {
    // The appointment was cancelled while payment was in flight; reverse the settlement.
    await payments.updateOne({ _id: settled._id }, { $set: { status: 'refunded' } })
    return { outcome: 'cancelled', payment: settled }
  }

  return { outcome: 'paid', payment: settled }
}

export async function failPayment(paymentId: ObjectId) {
  const db = await getDb()
  const payments = db.collection<PaymentDoc>(COLLECTIONS.payments)
  const appointments = db.collection<AppointmentDoc>(COLLECTIONS.appointments)

  const updated = await payments.findOneAndUpdate(
    { _id: paymentId, status: 'pending' },
    { $set: { status: 'failed' } },
    { returnDocument: 'after' }
  )

  if (updated) {
    await appointments.updateOne(
      { _id: updated.appointmentId, paymentStatus: 'pending' },
      { $set: { paymentStatus: 'unpaid', updatedAt: new Date() } }
    )
  }
  return updated
}

export async function cancelPendingPayment(paymentId: ObjectId) {
  const db = await getDb()
  const payments = db.collection<PaymentDoc>(COLLECTIONS.payments)
  const appointments = db.collection<AppointmentDoc>(COLLECTIONS.appointments)

  const updated = await payments.findOneAndUpdate(
    { _id: paymentId, status: 'pending' },
    { $set: { status: 'cancelled' } },
    { returnDocument: 'after' }
  )

  if (updated) {
    await appointments.updateOne(
      { _id: updated.appointmentId, paymentStatus: 'pending' },
      { $set: { paymentStatus: 'unpaid', updatedAt: new Date() } }
    )
  }
  return updated
}
