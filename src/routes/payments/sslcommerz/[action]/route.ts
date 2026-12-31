import { NextResponse } from '@/lib/server/next-server'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import {
  cancelPendingPayment,
  failPayment,
  settlePayment,
  sslcommerzConfigured,
  validateSslcommerzPayment,
} from '@/lib/server/payments'
import type { PaymentDoc } from '@/lib/server/documents'
import { publicOrigin } from '@/lib/server/origin'

async function readParams(request: Request): Promise<URLSearchParams> {
  const url = new URL(request.url)
  if (request.method === 'GET') return url.searchParams

  const contentType = request.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    try {
      const json = (await request.json()) as Record<string, unknown>
      return new URLSearchParams(Object.entries(json).map(([k, v]) => [k, String(v)]))
    } catch {
      return new URLSearchParams()
    }
  }
  const text = await request.text()
  return new URLSearchParams(text)
}

function redirect(origin: string, path: string) {
  return NextResponse.redirect(new URL(path, origin), 303)
}

async function handle(request: Request, action: string) {
  const origin = publicOrigin(request)
  const params = await readParams(request)
  const tranId = params.get('tran_id') ?? ''

  if (!['success', 'fail', 'cancel', 'ipn'].includes(action)) {
    return redirect(origin, '/payment/failed?reason=Unknown%20payment%20callback')
  }

  if (!sslcommerzConfigured()) {
    return redirect(origin, '/payment/failed?reason=SSLCommerz%20is%20not%20configured')
  }

  const db = await getDb()
  const payments = db.collection<PaymentDoc>(COLLECTIONS.payments)
  const payment = await payments.findOne({ transactionId: tranId, gateway: 'sslcommerz' })

  if (action === 'ipn') {
    if (payment && payment.status === 'pending') {
      const valId = params.get('val_id')
      if (valId && params.get('status') === 'VALID') {
        const validation = await validateSslcommerzPayment(valId)
        if (validation.ok && validation.tranId === payment.transactionId) {
          await settlePayment(payment._id, validation.amount, {
            gatewayValidationId: valId,
            cardType: validation.cardType,
          })
        }
      }
    }
    return NextResponse.json({ received: true })
  }

  if (!payment) {
    return redirect(origin, '/payment/failed?reason=Payment%20record%20not%20found')
  }

  if (action === 'fail') {
    await failPayment(payment._id)
    return redirect(
      origin,
      `/payment/failed?ref=${encodeURIComponent(payment.bookingRef)}&reason=${encodeURIComponent(
        'The bank declined the transaction. No money has been taken.'
      )}`
    )
  }

  if (action === 'cancel') {
    await cancelPendingPayment(payment._id)
    return redirect(
      origin,
      `/payment/failed?ref=${encodeURIComponent(payment.bookingRef)}&reason=${encodeURIComponent(
        'You cancelled the payment before it completed.'
      )}`
    )
  }

  if (payment.status === 'paid') {
    return redirect(origin, `/payment/success?ref=${encodeURIComponent(payment.bookingRef)}`)
  }

  const valId = params.get('val_id')
  if (!valId) {
    await failPayment(payment._id)
    return redirect(
      origin,
      `/payment/failed?ref=${encodeURIComponent(payment.bookingRef)}&reason=${encodeURIComponent(
        'The gateway did not return a validation reference.'
      )}`
    )
  }

  try {
    // Never trust the browser redirect on its own: confirm the transaction with SSLCommerz.
    const validation = await validateSslcommerzPayment(valId)
    if (!validation.ok || validation.tranId !== payment.transactionId) {
      await failPayment(payment._id)
      return redirect(
        origin,
        `/payment/failed?ref=${encodeURIComponent(payment.bookingRef)}&reason=${encodeURIComponent(
          'The payment could not be verified by the gateway.'
        )}`
      )
    }

    const result = await settlePayment(payment._id, validation.amount, {
      gatewayValidationId: valId,
      cardType: validation.cardType,
    })

    if (result.outcome === 'paid') {
      return redirect(origin, `/payment/success?ref=${encodeURIComponent(payment.bookingRef)}`)
    }
    return redirect(
      origin,
      `/payment/failed?ref=${encodeURIComponent(payment.bookingRef)}&reason=${encodeURIComponent(
        result.outcome === 'mismatch'
          ? 'The paid amount did not match the appointment fee.'
          : 'The payment session could not be completed.'
      )}`
    )
  } catch (error) {
    console.log('[v0] SSLCommerz validation error:', (error as Error).message)
    return redirect(
      origin,
      `/payment/failed?ref=${encodeURIComponent(payment.bookingRef)}&reason=${encodeURIComponent(
        'We could not confirm the payment with the gateway. If money was taken, it will be reconciled automatically.'
      )}`
    )
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params
  return handle(request, action)
}

export async function GET(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params
  return handle(request, action)
}
