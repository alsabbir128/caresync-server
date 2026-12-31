import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { ok } from '@/lib/server/http'
import { safeCompare } from '@/lib/server/payments'
import { toPayment } from '@/lib/server/serializers'
import type { PaymentDoc } from '@/lib/server/documents'

/**
 * GET /api/payments/sandbox/:transactionId?token=SESSION_TOKEN
 * Returns a pending sandbox payment session only when the one-time session token matches.
 */
export async function GET(request: Request, { params }: { params: Promise<{ transactionId: string }> }) {
  const { transactionId } = await params
  const token = new URL(request.url).searchParams.get('token') ?? ''
  if (!token) return ok({ payment: null })

  const db = await getDb()
  const payment = await db
    .collection<PaymentDoc>(COLLECTIONS.payments)
    .findOne({ transactionId, gateway: 'sandbox' })

  if (!payment || !payment.gatewaySessionToken || !safeCompare(token, payment.gatewaySessionToken)) {
    return ok({ payment: null })
  }

  return ok({ payment: toPayment(payment) })
}
