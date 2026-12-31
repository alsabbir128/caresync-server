import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { fail, ok, readJson } from '@/lib/server/http'
import { cancelPendingPayment, failPayment, safeCompare, settlePayment } from '@/lib/server/payments'
import { sandboxPaymentSchema } from '@/lib/server/validation'
import type { PaymentDoc } from '@/lib/server/documents'

/**
 * Sandbox gateway simulator. Used only when SSLCommerz credentials are not configured.
 * The outcome is verified server-side against a one-time session token stored with the payment,
 * so a browser redirect alone can never mark an appointment as paid.
 */
export async function POST(request: Request) {
  const body = await readJson<unknown>(request)
  if (!body) return fail('Invalid request body')

  const parsed = sandboxPaymentSchema.safeParse(body)
  if (!parsed.success) return fail('Invalid payment session.', 422)

  const db = await getDb()
  const payments = db.collection<PaymentDoc>(COLLECTIONS.payments)
  const payment = await payments.findOne({ transactionId: parsed.data.ref })

  if (!payment) return fail('Payment session not found.', 404)
  if (payment.gateway !== 'sandbox' || !payment.gatewaySessionToken) {
    return fail('This payment session cannot be completed in the sandbox.', 400)
  }
  if (!safeCompare(parsed.data.token, payment.gatewaySessionToken)) {
    return fail('Payment session expired or invalid. Please start the payment again.', 403)
  }

  if (parsed.data.outcome === 'success') {
    const result = await settlePayment(payment._id, payment.amount, {
      cardType: 'Sandbox Card',
      gatewayValidationId: `SANDBOX-${payment.transactionId}`,
    })
    if (result.outcome === 'paid') {
      return ok({
        redirectUrl: `/payment/success?ref=${encodeURIComponent(payment.bookingRef)}`,
        status: 'paid',
      })
    }
    if (result.outcome === 'cancelled') {
      return ok({
        redirectUrl: `/payment/failed?ref=${encodeURIComponent(payment.bookingRef)}&reason=${encodeURIComponent(
          'The appointment was cancelled before payment completed.'
        )}`,
        status: 'cancelled',
      })
    }
    return ok({
      redirectUrl: `/payment/failed?ref=${encodeURIComponent(payment.bookingRef)}&reason=${encodeURIComponent(
        'This payment session has already been processed.'
      )}`,
      status: 'processed',
    })
  }

  if (parsed.data.outcome === 'fail') {
    await failPayment(payment._id)
    return ok({
      redirectUrl: `/payment/failed?ref=${encodeURIComponent(payment.bookingRef)}&reason=${encodeURIComponent(
        'The payment was declined. No money has been taken.'
      )}`,
      status: 'failed',
    })
  }

  await cancelPendingPayment(payment._id)
  return ok({
    redirectUrl: `/payment/failed?ref=${encodeURIComponent(payment.bookingRef)}&reason=${encodeURIComponent(
      'You cancelled the payment before it completed.'
    )}`,
    status: 'cancelled',
  })
}
